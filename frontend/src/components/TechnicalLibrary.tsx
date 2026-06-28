'use client';

import React, { useState } from 'react';

interface NtrsDoc {
  id: number;
  title: string;
  abstract: string;
  authors: string;
  center: string;
  pdf_url: string | null;
  pdf_filename: string | null;
}

interface Document {
  id: string;
  name: string;
  file_type: string;
  chunk_count: number;
  created_at: string;
}

interface TechnicalLibraryProps {
  onIngestSuccess: () => void;
  existingDocuments: Document[];
}

export default function TechnicalLibrary({ onIngestSuccess, existingDocuments }: TechnicalLibraryProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NtrsDoc[]>([]);
  const [searching, setSearching] = useState(false);
  const [ingestingId, setIngestingId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    setResults([]);
    setStatusMessage('');
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/ntrs/search?q=${encodeURIComponent(query)}`);
      if (response.ok) {
        const data = await response.json();
        setResults(data);
        if (data.length === 0) {
          setStatusMessage('No reports found matching your query.');
        }
      } else {
        setStatusMessage('Error searching NASA Technical Library.');
      }
    } catch (error) {
      console.error('Error querying NTRS:', error);
      setStatusMessage('Failed to connect to search telemetry.');
    } finally {
      setSearching(false);
    }
  };

  const handleIngest = async (doc: NtrsDoc) => {
    if (!doc.pdf_url || !doc.pdf_filename) return;

    setIngestingId(doc.id);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/ntrs/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pdf_url: doc.pdf_url,
          filename: doc.pdf_filename,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        // Success
        onIngestSuccess();
        alert(`Successfully ingested "${doc.pdf_filename}"!\nCreated ${data.chunks_created} semantic chunks.`);
      } else {
        const errorData = await response.json();
        alert(`Ingestion failed: ${errorData.detail || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error during NTRS ingestion:', error);
      alert('Network error during report ingestion.');
    } finally {
      setIngestingId(null);
    }
  };

  const isAlreadyIngested = (filename: string | null) => {
    if (!filename) return false;
    return existingDocuments.some(d => d.name.toLowerCase() === filename.toLowerCase());
  };

  return (
    <div className="library-container glass-panel">
      <div className="library-header">
        <h2>Explore NASA Technical Library</h2>
        <p className="library-subtitle">Query NTRS archives and ingest scientific literature directly into RAG database</p>
      </div>

      <form onSubmit={handleSearch} className="search-form">
        <input
          type="text"
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Apollo missions, lunar regolith, ion propulsion..."
          disabled={searching || ingestingId !== null}
        />
        <button
          type="submit"
          className="telemetry-btn search-btn"
          disabled={!query.trim() || searching || ingestingId !== null}
        >
          {searching ? 'Querying STI...' : 'Search Library'}
        </button>
      </form>

      {statusMessage && <div className="status-notification">{statusMessage}</div>}

      {ingestingId !== null && (
        <div className="ingestion-overlay">
          <div className="loader-box glass-panel">
            <div className="spinner"></div>
            <h3>Direct Ingestion Telemetry Active</h3>
            <p>Downloading, chunking, and embedding document from NASA NTRS...</p>
          </div>
        </div>
      )}

      <div className="results-scroll-area">
        {results.map((doc) => {
          const ingested = isAlreadyIngested(doc.pdf_filename);
          return (
            <div key={doc.id} className="report-card">
              <div className="card-top">
                <span className="center-badge">{doc.center}</span>
                <span className="doc-id">ID: {doc.id}</span>
                {doc.pdf_url ? (
                  <button
                    className={`ingest-action-btn ${ingested ? 'btn-ingested' : ''}`}
                    onClick={() => handleIngest(doc)}
                    disabled={ingested || ingestingId !== null}
                  >
                    {ingested ? '✓ Ingested' : '🚀 Ingest into RAG'}
                  </button>
                ) : (
                  <span className="no-pdf-badge">PDF Unavailable</span>
                )}
              </div>

              <h3 className="report-title">{doc.title}</h3>
              <p className="report-authors">Authors: {doc.authors}</p>
              <p className="report-abstract">{doc.abstract}</p>
            </div>
          );
        })}
      </div>

      <style jsx>{`
        .library-container {
          display: flex;
          flex-direction: column;
          padding: 20px;
          height: calc(100vh - 110px);
          width: 100%;
        }

        .library-header {
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          padding-bottom: 12px;
          margin-bottom: 16px;
        }

        .library-header h2 {
          font-size: 1.1rem;
          color: var(--text-primary);
          font-family: var(--font-display);
        }

        .library-subtitle {
          font-size: 0.8rem;
          color: var(--text-secondary);
          margin-top: 4px;
        }

        .search-form {
          display: flex;
          gap: 10px;
          margin-bottom: 16px;
        }

        .search-input {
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

        .search-input:focus {
          border-color: var(--accent-cyan);
          box-shadow: 0 0 10px rgba(6, 182, 212, 0.25);
        }

        .search-btn {
          font-size: 0.85rem;
          flex-shrink: 0;
        }

        .status-notification {
          font-size: 0.9rem;
          color: var(--accent-cyan);
          padding: 10px;
          text-align: center;
          background: rgba(6, 182, 212, 0.05);
          border: 1px solid rgba(6, 182, 212, 0.15);
          border-radius: 8px;
          margin-bottom: 16px;
        }

        .results-scroll-area {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
          padding-right: 8px;
        }

        .report-card {
          padding: 16px;
          border-radius: 10px;
          background: rgba(8, 12, 24, 0.8);
          border: 1px solid rgba(255, 255, 255, 0.08);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          transition: border-color var(--transition-speed), box-shadow var(--transition-speed);
        }

        .report-card:hover {
          border-color: rgba(6, 182, 212, 0.2);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        }

        .card-top {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
          font-size: 0.75rem;
          font-family: var(--font-display);
        }

        .center-badge {
          background: rgba(139, 92, 246, 0.15);
          color: var(--accent-violet);
          border: 1px solid rgba(139, 92, 246, 0.3);
          padding: 2px 8px;
          border-radius: 12px;
          font-weight: 600;
        }

        .doc-id {
          color: var(--text-muted);
        }

        .ingest-action-btn {
          margin-left: auto;
          background: linear-gradient(135deg, var(--accent-cyan), var(--accent-violet));
          color: #ffffff;
          border: none;
          font-family: var(--font-display);
          font-weight: 600;
          font-size: 0.75rem;
          padding: 6px 12px;
          border-radius: 6px;
          cursor: pointer;
          transition: transform 0.2s, box-shadow 0.2s;
        }

        .ingest-action-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 10px rgba(6, 182, 212, 0.3);
        }

        .btn-ingested {
          background: rgba(16, 185, 129, 0.08) !important;
          color: var(--success) !important;
          border: 1px solid rgba(16, 185, 129, 0.3) !important;
          cursor: not-allowed;
          transform: none !important;
          box-shadow: none !important;
        }

        .no-pdf-badge {
          margin-left: auto;
          background: rgba(255, 255, 255, 0.04);
          color: var(--text-muted);
          border: 1px solid rgba(255, 255, 255, 0.08);
          padding: 4px 10px;
          border-radius: 6px;
          font-weight: 500;
        }

        .report-title {
          font-size: 0.95rem;
          color: var(--text-primary);
          margin-bottom: 6px;
          line-height: 1.4;
        }

        .report-authors {
          font-size: 0.75rem;
          color: var(--accent-cyan);
          margin-bottom: 8px;
        }

        .report-abstract {
          font-size: 0.8rem;
          line-height: 1.5;
          color: var(--text-secondary);
        }

        /* Ingestion Overlay Loader */
        .ingestion-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(2, 4, 10, 0.85);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 100;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
        }

        .loader-box {
          padding: 30px 40px;
          text-align: center;
          max-width: 420px;
          background: rgba(6, 8, 16, 0.9);
          border: 1px solid rgba(6, 182, 212, 0.2);
          box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6);
        }

        .loader-box h3 {
          font-size: 1.05rem;
          color: var(--text-primary);
          margin: 16px 0 8px;
          font-family: var(--font-display);
        }

        .loader-box p {
          font-size: 0.8rem;
          color: var(--text-secondary);
          line-height: 1.4;
        }

        .spinner {
          width: 36px;
          height: 36px;
          border: 3px solid rgba(6, 182, 212, 0.15);
          border-top-color: var(--accent-cyan);
          border-radius: 50%;
          margin: 0 auto;
          animation: spin-spin 0.8s linear infinite;
        }

        @keyframes spin-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
