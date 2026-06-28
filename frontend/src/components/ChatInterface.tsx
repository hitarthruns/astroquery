'use client';

import React, { useState, useRef, useEffect } from 'react';

interface Citation {
  id: string;
  document_name: string;
  content: string;
  page_number: number;
  vector_rank: number | null;
  fts_rank: number | null;
  rrf_score: number;
  rerank_score: number;
  ref_id: number;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
  loading?: boolean;
}

// Simple and safe custom Markdown renderer
function MiniMarkdown({ content }: { content: string }) {
  if (!content) return null;

  // Split into lines to parse lists and paragraphs
  const lines = content.split('\n');
  const elements = lines.map((line, idx) => {
    // 1. Check for Code Block (very simple toggle)
    if (line.startsWith('```')) {
      return null; // For simplicity in line-by-line, we just treat full blocks
    }

    // 2. Headings
    if (line.startsWith('### ')) {
      return <h4 key={idx} className="md-h4">{line.substring(4)}</h4>;
    }
    if (line.startsWith('## ')) {
      return <h3 key={idx} className="md-h3">{line.substring(3)}</h3>;
    }
    if (line.startsWith('# ')) {
      return <h2 key={idx} className="md-h2">{line.substring(2)}</h2>;
    }

    // 3. Bullet points
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return <li key={idx} className="md-li">{parseInlineStyles(line.substring(2))}</li>;
    }

    // 4. Standard Paragraph
    if (line.trim() === '') {
      return <div key={idx} className="md-spacing" />;
    }

    return <p key={idx} className="md-p">{parseInlineStyles(line)}</p>;
  });

  return <div className="markdown-body">{elements}</div>;
}

// Parse bold **text** and bracket citations [1]
function parseInlineStyles(text: string) {
  // Regex to split on bold boundaries
  const parts = text.split(/(\*\*.*?\*\*|\[\d+\])/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    
    // Citation match: [1]
    const citationMatch = part.match(/^\[(\d+)\]$/);
    if (citationMatch) {
      const num = citationMatch[1];
      return (
        <span key={i} className="inline-citation" title={`Scroll to Source [${num}]`}>
          [{num}]
        </span>
      );
    }
    
    return part;
  });
}

export default function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hi I am NOVA, My job is to extract technical reports and mission logs to answer your questions in real time."
    }
  ]);
  const [input, setInput] = useState('');
  const [activeCitations, setActiveCitations] = useState<Citation[] | null>(null);
  const [citationsOpen, setCitationsOpen] = useState(false);
  const [currentCitationsIndex, setCurrentCitationsIndex] = useState<number | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userQuery = input.trim();
    setInput('');

    // Generate user message
    const userMsgId = Math.random().toString();
    const assistantMsgId = Math.random().toString();

    setMessages(prev => [
      ...prev,
      { id: userMsgId, role: 'user', text: userQuery },
      { id: assistantMsgId, role: 'assistant', text: '', citations: [], loading: true }
    ]);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: userQuery }),
      });

      if (!response.ok) {
        throw new Error('Failed to connect to search stream');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No body stream reader');

      const decoder = new TextDecoder('utf-8');
      let assistantText = '';
      let contextData: Citation[] = [];
      let buffer = '';

      // Read SSE stream
      while (true) {
        const { value, done } = await reader.read();
        
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            const lines = buffer.split('\n');
            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed.startsWith('data: ')) {
                const dataStr = trimmed.substring(6).trim();
                try {
                  const eventObj = JSON.parse(dataStr);
                  if (eventObj.event === 'context') {
                    contextData = eventObj.data;
                    setMessages(prev => 
                      prev.map(m => m.id === assistantMsgId ? { ...m, citations: contextData } : m)
                    );
                  } else if (eventObj.event === 'text') {
                    assistantText += eventObj.data;
                    setMessages(prev => 
                      prev.map(m => m.id === assistantMsgId ? { ...m, text: assistantText, loading: false } : m)
                    );
                  } else if (eventObj.event === 'error') {
                    assistantText += `\n\n[RAG Error: ${eventObj.data}]`;
                    setMessages(prev => 
                      prev.map(m => m.id === assistantMsgId ? { ...m, text: assistantText, loading: false } : m)
                    );
                  }
                } catch (err) {}
              }
            }
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.substring(6).trim();
            if (!dataStr) continue;

            try {
              const eventObj = JSON.parse(dataStr);
              
              if (eventObj.event === 'context') {
                contextData = eventObj.data;
                setMessages(prev => 
                  prev.map(m => m.id === assistantMsgId ? { ...m, citations: contextData } : m)
                );
              } else if (eventObj.event === 'text') {
                assistantText += eventObj.data;
                setMessages(prev => 
                  prev.map(m => m.id === assistantMsgId ? { ...m, text: assistantText, loading: false } : m)
                );
              } else if (eventObj.event === 'error') {
                assistantText += `\n\n[RAG Error: ${eventObj.data}]`;
                setMessages(prev => 
                  prev.map(m => m.id === assistantMsgId ? { ...m, text: assistantText, loading: false } : m)
                );
              } else if (eventObj.event === 'done') {
                // Done event
              }
            } catch (err) {
              // Ignore partial parsing errors
            }
          }
        }
      }

    } catch (error: any) {
      setMessages(prev => 
        prev.map(m => m.id === assistantMsgId ? { ...m, text: `Connection Failed: ${error.message}`, loading: false } : m)
      );
    }
  };

  const handleCitationClick = (citations: Citation[] | undefined, index: number) => {
    if (!citations || citations.length === 0) return;
    setActiveCitations(citations);
    setCurrentCitationsIndex(index);
    setCitationsOpen(true);
  };

  return (
    <div className="chat-layout">
      {/* Left Chat Screen */}
      <div className="chat-interface glass-panel">
        <div className="chat-header">
          <h2>Mission Query Telemetry</h2>
          <span className="live-badge">System Live</span>
        </div>

        <div className="messages-area">
          {messages.map((msg, index) => (
            <div key={msg.id} className={`message-bubble-wrapper ${msg.role === 'user' ? 'msg-user' : 'msg-ai'}`}>
              <div className="msg-avatar">
                {msg.role === 'user' ? 'USER' : 'NOVA'}
              </div>
              <div className="message-content-container">
                <div className="message-bubble">
                  {msg.loading ? (
                    <div className="telemetry-loading">
                      <div className="loading-bar"></div>
                      <span>Retrieving & Reranking Context...</span>
                    </div>
                  ) : (
                    <MiniMarkdown content={msg.text} />
                  )}
                </div>

                {msg.citations && msg.citations.length > 0 && (
                  <button 
                    className="view-citations-btn"
                    onClick={() => handleCitationClick(msg.citations, index)}
                  >
                    <svg className="sources-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    View Retrieved Sources ({msg.citations.length})
                  </button>
                )}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        <form onSubmit={handleSubmit} className="input-area">
          <input
            type="text"
            className="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything about the uploaded Astro reports..."
            disabled={messages[messages.length - 1]?.loading}
          />
          <button 
            type="submit" 
            className="telemetry-btn send-btn"
            disabled={!input.trim() || messages[messages.length - 1]?.loading}
          >
            Transmit
          </button>
        </form>
      </div>

      {/* Right Drawer / Context Viewer Panel */}
      {citationsOpen && activeCitations && (
        <div className="context-viewer glass-panel">
          <div className="context-header">
            <h3>Retrieved Context Chunks</h3>
            <button className="close-btn" onClick={() => setCitationsOpen(false)}>
              <svg className="close-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="context-scroll-area">
            {activeCitations.map((cit) => (
              <div key={cit.id} className="citation-card">
                <div className="citation-card-header">
                  <span className="cit-id">[{cit.ref_id}]</span>
                  <span className="cit-doc-name" title={cit.document_name}>{cit.document_name}</span>
                  <span className="cit-page">Page {cit.page_number}</span>
                </div>
                
                <p className="cit-content">"{cit.content}"</p>

                {/* Score Telemetry Panel */}
                <div className="telemetry-score-grid">
                  <div className="score-item">
                    <span className="score-lbl">Vector Rank</span>
                    <span className="score-val cyan-txt">{cit.vector_rank ? `#${cit.vector_rank}` : 'N/A'}</span>
                  </div>
                  <div className="score-item">
                    <span className="score-lbl">FTS Rank</span>
                    <span className="score-val violet-txt">{cit.fts_rank ? `#${cit.fts_rank}` : 'N/A'}</span>
                  </div>
                  <div className="score-item">
                    <span className="score-lbl">RRF Score</span>
                    <span className="score-val">{cit.rrf_score.toFixed(4)}</span>
                  </div>
                  <div className="score-item">
                    <span className="score-lbl">Reranker Score</span>
                    <span className="score-val green-txt">{cit.rerank_score.toFixed(2)}</span>
                  </div>
                </div>
                
                {/* Visual Telemetry Chart Bars */}
                <div className="score-visual-bars">
                  <div className="visual-bar-row">
                    <span>Relevance Confidence</span>
                    <div className="bar-bg">
                      {/* Map logit score to a percentage roughly */}
                      <div 
                        className="bar-fill" 
                        style={{ width: `${Math.max(10, Math.min(100, (cit.rerank_score + 4) * 15))}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <style jsx global>{`
        /* Markdown Specific Styling */
        .markdown-body {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .md-p {
          font-size: 0.9rem;
          line-height: 1.5;
          color: var(--text-primary);
        }
        .md-h2 {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--accent-cyan);
          margin-top: 10px;
        }
        .md-h3 {
          font-size: 1rem;
          font-weight: 600;
          color: var(--accent-violet);
          margin-top: 8px;
        }
        .md-h4 {
          font-size: 0.95rem;
          font-weight: 500;
          color: var(--text-primary);
          margin-top: 6px;
        }
        .md-li {
          font-size: 0.9rem;
          margin-left: 16px;
          list-style-type: square;
          color: var(--text-primary);
          line-height: 1.4;
        }
        .md-spacing {
          height: 8px;
        }
        
        .inline-citation {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(6, 182, 212, 0.15);
          color: var(--accent-cyan);
          border: 1px solid rgba(6, 182, 212, 0.3);
          font-size: 0.75rem;
          font-weight: 700;
          padding: 0 4px;
          border-radius: 4px;
          margin: 0 2px;
          cursor: pointer;
        }
        .inline-citation:hover {
          background: var(--accent-cyan);
          color: #000000;
        }
      `}</style>

      <style jsx>{`
        .chat-layout {
          display: flex;
          gap: 20px;
          height: calc(100vh - 110px);
          width: 100%;
        }

        .chat-interface {
          flex: 1;
          display: flex;
          flex-direction: column;
          padding: 20px;
          height: 100%;
        }

        .chat-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          padding-bottom: 12px;
          margin-bottom: 16px;
        }

        .chat-header h2 {
          font-size: 1.1rem;
          color: var(--text-primary);
          font-family: var(--font-display);
        }

        .live-badge {
          font-size: 0.7rem;
          font-family: var(--font-display);
          text-transform: uppercase;
          color: var(--success);
          border: 1px solid rgba(16, 185, 129, 0.2);
          background: rgba(16, 185, 129, 0.08);
          padding: 2px 8px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        
        .live-badge::before {
          content: '';
          width: 6px;
          height: 6px;
          background: var(--success);
          border-radius: 50%;
          display: inline-block;
          box-shadow: 0 0 8px var(--success);
        }

        .messages-area {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
          padding-right: 8px;
          margin-bottom: 16px;
        }

        .message-bubble-wrapper {
          display: flex;
          gap: 12px;
          animation: fadeIn 0.3s ease-out;
        }

        .msg-user {
          flex-direction: row-reverse;
        }

        .msg-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.65rem;
          font-weight: 700;
          font-family: var(--font-display);
          color: #f8fafc;
          flex-shrink: 0;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
        }

        .msg-user .msg-avatar {
          background: rgba(6, 182, 212, 0.2);
          border-color: rgba(6, 182, 212, 0.4);
          color: var(--accent-cyan);
        }

        .message-content-container {
          display: flex;
          flex-direction: column;
          max-width: 75%;
          gap: 6px;
        }

        .msg-user .message-content-container {
          align-items: flex-end;
        }

        .message-bubble {
          padding: 12px 16px;
          border-radius: 12px;
          background: rgba(8, 12, 24, 0.80);
          border: 1px solid rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        }

        .msg-user .message-bubble {
          background: rgba(6, 182, 212, 0.12);
          border-color: rgba(6, 182, 212, 0.28);
          box-shadow: 0 4px 20px rgba(6, 182, 212, 0.05);
        }

        .telemetry-loading {
          display: flex;
          align-items: center;
          gap: 12px;
          color: var(--accent-cyan);
          font-family: var(--font-display);
          font-size: 0.85rem;
        }

        .loading-bar {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(6, 182, 212, 0.2);
          border-top-color: var(--accent-cyan);
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .view-citations-btn {
          background: transparent;
          border: none;
          color: var(--accent-cyan);
          font-family: var(--font-display);
          font-size: 0.75rem;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 8px;
          border-radius: 4px;
          transition: background 0.2s;
        }

        .view-citations-btn:hover {
          background: rgba(6, 182, 212, 0.08);
        }

        .sources-icon {
          width: 14px;
          height: 14px;
        }

        /* Input Bar */
        .input-area {
          display: flex;
          gap: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.05);
          padding-top: 16px;
        }

        .chat-input {
          flex: 1;
          background: rgba(5, 8, 16, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #ffffff;
          padding: 12px 16px;
          border-radius: 8px;
          font-family: var(--font-body);
          font-size: 0.9rem;
          outline: none;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .chat-input:focus {
          border-color: var(--accent-cyan);
          box-shadow: 0 0 10px rgba(6, 182, 212, 0.25);
        }

        .send-btn {
          font-size: 0.85rem;
        }

        /* Context Drawer Panel (Right Side) */
        .context-viewer {
          width: 380px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          height: 100%;
          animation: fadeIn 0.3s ease-out;
        }

        .context-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          padding-bottom: 12px;
          margin-bottom: 16px;
        }

        .context-header h3 {
          font-size: 0.95rem;
          color: var(--text-primary);
        }

        .close-btn {
          background: transparent;
          border: none;
          color: var(--text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          border-radius: 4px;
        }

        .close-btn:hover {
          color: var(--text-primary);
          background: rgba(255, 255, 255, 0.05);
        }

        .close-icon {
          width: 18px;
          height: 18px;
        }

        .context-scroll-area {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .citation-card {
          padding: 12px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
        }

        .citation-card-header {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 8px;
          font-size: 0.75rem;
          font-family: var(--font-display);
        }

        .cit-id {
          color: var(--accent-cyan);
          font-weight: 700;
        }

        .cit-doc-name {
          color: var(--text-primary);
          font-weight: 500;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: 180px;
        }

        .cit-page {
          color: var(--text-muted);
          margin-left: auto;
        }

        .cit-content {
          font-size: 0.8rem;
          line-height: 1.4;
          color: var(--text-secondary);
          font-style: italic;
          margin-bottom: 12px;
          background: rgba(0, 0, 0, 0.1);
          padding: 8px;
          border-radius: 6px;
        }

        /* Telemetry score grid */
        .telemetry-score-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
          font-size: 0.7rem;
          font-family: var(--font-display);
          border-top: 1px solid rgba(255, 255, 255, 0.04);
          padding-top: 10px;
          margin-bottom: 8px;
        }

        .score-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .score-lbl {
          color: var(--text-muted);
          text-transform: uppercase;
        }

        .score-val {
          font-weight: 700;
          color: var(--text-primary);
        }

        .cyan-txt { color: var(--accent-cyan); }
        .violet-txt { color: var(--accent-violet); }
        .green-txt { color: var(--success); }

        .score-visual-bars {
          font-size: 0.7rem;
          color: var(--text-muted);
          font-family: var(--font-display);
        }

        .visual-bar-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .bar-bg {
          height: 6px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 3px;
          overflow: hidden;
        }

        .bar-fill {
          height: 100%;
          background: linear-gradient(90deg, var(--accent-cyan), var(--accent-violet));
          border-radius: 3px;
        }

        @media (max-width: 768px) {
          .chat-layout {
            flex-direction: column;
            height: 100%;
            position: relative;
          }
          
          .context-viewer {
            position: absolute;
            top: 0;
            right: 0;
            bottom: 0;
            width: 100%;
            z-index: 50;
            background: rgba(6, 10, 20, 0.98);
            border-left: 1px solid var(--panel-border);
            box-shadow: -10px 0 30px rgba(0, 0, 0, 0.6);
          }
          
          .message-content-container {
            max-width: 85%;
          }
        }
      `}</style>
    </div>
  );
}

