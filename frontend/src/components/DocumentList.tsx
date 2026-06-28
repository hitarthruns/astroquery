'use client';

import React from 'react';

interface Document {
  id: string;
  name: string;
  file_type: string;
  chunk_count: number;
  created_at: string;
}

interface DocumentListProps {
  documents: Document[];
  onDeleteSuccess: () => void;
  loading: boolean;
}

export default function DocumentList({ documents, onDeleteSuccess, loading }: DocumentListProps) {
  
  const handleDelete = async (docId: string, docName: string) => {
    if (!confirm(`Are you sure you want to purge "${docName}" and all its index vectors?`)) {
      return;
    }

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/documents/${docId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete document');
      }

      onDeleteSuccess();
    } catch (err) {
      alert('Error deleting document from database');
    }
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString(undefined, { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      });
    } catch (_) {
      return dateString;
    }
  };

  const getFormatBadgeClass = (ext: string) => {
    switch (ext.toLowerCase()) {
      case 'pdf': return 'badge-pdf';
      case 'docx': return 'badge-docx';
      case 'csv': return 'badge-csv';
      default: return 'badge-txt';
    }
  };

  return (
    <div className="doc-list-container glass-panel">
      <div className="list-header">
        <h3>Indexed Telemetry Files</h3>
        <span className="doc-count">{documents.length} files</span>
      </div>

      <div className="list-scroll-area">
        {loading ? (
          <div className="list-loading">
            <div className="dot-bounce"></div>
            <div className="dot-bounce delay-1"></div>
            <div className="dot-bounce delay-2"></div>
          </div>
        ) : documents.length === 0 ? (
          <div className="empty-state">
            <svg className="empty-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p>No documents uploaded yet</p>
            <span className="empty-sub">Upload reports above to begin RAG indexing</span>
          </div>
        ) : (
          <div className="doc-grid">
            {documents.map((doc) => (
              <div key={doc.id} className="doc-card">
                <div className="doc-info">
                  <div className="doc-title-row">
                    <span className={`format-badge ${getFormatBadgeClass(doc.file_type)}`}>
                      {doc.file_type.toUpperCase()}
                    </span>
                    <span className="doc-name" title={doc.name}>
                      {doc.name}
                    </span>
                  </div>
                  <div className="doc-meta">
                    <span>{doc.chunk_count} semantic chunks</span>
                    <span className="meta-separator">•</span>
                    <span>{formatDate(doc.created_at)}</span>
                  </div>
                </div>
                <button 
                  className="delete-btn" 
                  onClick={() => handleDelete(doc.id, doc.name)}
                  aria-label="Delete document"
                >
                  <svg className="trash-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <style jsx>{`
        .doc-list-container {
          padding: 20px;
          height: calc(100vh - 350px);
          display: flex;
          flex-direction: column;
        }

        @media (max-width: 1024px) {
          .doc-list-container {
            height: 240px;
          }
        }


        .list-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
          padding-bottom: 10px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }

        .list-header h3 {
          font-size: 1rem;
          color: var(--text-primary);
        }

        .doc-count {
          font-size: 0.8rem;
          color: var(--accent-cyan);
          background: rgba(6, 182, 212, 0.1);
          padding: 2px 8px;
          border-radius: 12px;
          font-family: var(--font-display);
        }

        .list-scroll-area {
          flex: 1;
          overflow-y: auto;
          min-height: 150px;
        }

        /* Empty State */
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          color: var(--text-secondary);
          text-align: center;
          padding: 20px 0;
        }

        .empty-icon {
          width: 36px;
          height: 36px;
          color: var(--text-muted);
          margin-bottom: 8px;
        }

        .empty-sub {
          font-size: 0.75rem;
          color: var(--text-muted);
          margin-top: 4px;
        }

        /* Loading */
        .list-loading {
          display: flex;
          justify-content: center;
          align-items: center;
          height: 100%;
          gap: 6px;
        }

        .dot-bounce {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--accent-cyan);
          animation: bounce 1.4s ease-in-out infinite;
        }

        .delay-1 { animation-delay: 0.2s; }
        .delay-2 { animation-delay: 0.4s; }

        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }

        /* Grid list */
        .doc-grid {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .doc-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          transition: background 0.2s, border-color 0.2s;
        }

        .doc-card:hover {
          background: rgba(255, 255, 255, 0.04);
          border-color: rgba(255, 255, 255, 0.08);
        }

        .doc-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
          overflow: hidden;
          flex: 1;
        }

        .doc-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          overflow: hidden;
        }

        .doc-name {
          font-size: 0.85rem;
          font-weight: 500;
          color: var(--text-primary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .format-badge {
          font-family: var(--font-display);
          font-weight: 700;
          font-size: 0.65rem;
          padding: 2px 5px;
          border-radius: 4px;
          flex-shrink: 0;
        }

        .badge-pdf { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.3); }
        .badge-docx { background: rgba(139, 92, 246, 0.15); color: #d8b4fe; border: 1px solid rgba(139, 92, 246, 0.3); }
        .badge-csv { background: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.3); }
        .badge-txt { background: rgba(107, 114, 128, 0.15); color: #d1d5db; border: 1px solid rgba(107, 114, 128, 0.3); }

        .doc-meta {
          font-size: 0.75rem;
          color: var(--text-secondary);
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .meta-separator {
          color: var(--text-muted);
          font-size: 0.6rem;
        }

        .delete-btn {
          background: transparent;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          padding: 6px;
          border-radius: 4px;
          transition: color 0.2s, background 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-left: 8px;
        }

        .delete-btn:hover {
          color: var(--error);
          background: rgba(239, 68, 68, 0.1);
        }

        .trash-icon {
          width: 16px;
          height: 16px;
        }
      `}</style>
    </div>
  );
}
