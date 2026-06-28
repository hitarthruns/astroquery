'use client';

import React, { useState, useEffect, useCallback } from 'react';
import UploadZone from '@/components/UploadZone';
import DocumentList from '@/components/DocumentList';
import ChatInterface from '@/components/ChatInterface';
import TechnicalLibrary from '@/components/TechnicalLibrary';

interface Document {
  id: string;
  name: string;
  file_type: string;
  chunk_count: number;
  created_at: string;
}

export default function Home() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [activeTab, setActiveTab] = useState<'chat' | 'library'>('chat');

  const fetchDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/documents`);
      if (response.ok) {
        const data = await response.json();
        setDocuments(data);
      }
    } catch (error) {
      console.error('Error fetching indexed documents:', error);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  return (
    <main className="dashboard-container">
      {/* Ambient background particles and rotating moon */}
      <div className="starfield" aria-hidden="true" />
      <div className="celestial-container" aria-hidden="true">
        <div className="moon-sphere">
          <div className="moon-texture" />
          <div className="moon-shading" />
        </div>
      </div>

      {/* Sidebar Control Panel */}
      <aside className="dashboard-sidebar glass-panel">
        <div className="sidebar-brand">
          <img src="/logo.jpg" alt="AstroQuery Logo" className="astro-logo" />
          <div>
            <h1>AstroQuery</h1>
            <span className="brand-sub">HYBRID SEARCH SYSTEM</span>
          </div>
        </div>

        <UploadZone onUploadSuccess={fetchDocuments} />
        
        <DocumentList 
          documents={documents} 
          onDeleteSuccess={fetchDocuments} 
          loading={loadingDocs} 
        />
      </aside>

      {/* Main Mission Control Chat Area */}
      <section className="dashboard-main">
        <div className="dashboard-tabs">
          <button 
            className={`tab-btn ${activeTab === 'chat' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            Mission Query Control
          </button>
          <button 
            className={`tab-btn ${activeTab === 'library' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            Explore NASA Technical Library
          </button>
        </div>

        <div className="tab-content">
          {activeTab === 'chat' ? (
            <ChatInterface />
          ) : (
            <TechnicalLibrary 
              onIngestSuccess={fetchDocuments} 
              existingDocuments={documents} 
            />
          )}
        </div>
      </section>

      <style jsx>{`
        .dashboard-container {
          display: flex;
          gap: 20px;
          height: 100vh;
          width: 100vw;
          padding: 20px;
          overflow: hidden;
          position: relative;
        }

        .dashboard-sidebar {
          width: var(--sidebar-width);
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          flex-shrink: 0;
          height: 100%;
          z-index: 10;
        }

        .sidebar-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding-bottom: 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }

        .astro-logo {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          object-fit: cover;
          border: 1px solid rgba(6, 182, 212, 0.3);
          filter: drop-shadow(0 0 8px rgba(6, 182, 212, 0.4));
        }

        .sidebar-brand h1 {
          font-size: 1.2rem;
          font-weight: 700;
          color: var(--text-primary);
          line-height: 1.1;
        }

        .brand-sub {
          font-family: var(--font-display);
          font-size: 0.65rem;
          letter-spacing: 0.1em;
          color: var(--text-secondary);
        }

        .dashboard-main {
          flex: 1;
          height: 100%;
          min-width: 0;
          z-index: 10;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .dashboard-tabs {
          display: flex;
          gap: 10px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          padding-bottom: 10px;
        }

        .tab-btn {
          background: transparent;
          border: none;
          color: var(--text-secondary);
          font-family: var(--font-display);
          font-weight: 600;
          font-size: 0.85rem;
          padding: 8px 16px;
          border-radius: 6px;
          cursor: pointer;
          transition: background 0.2s, color 0.2s;
        }

        .tab-btn:hover {
          color: var(--text-primary);
          background: rgba(255, 255, 255, 0.03);
        }

        .active-tab {
          color: var(--accent-cyan) !important;
          background: rgba(6, 182, 212, 0.08) !important;
          border: 1px solid rgba(6, 182, 212, 0.2) !important;
        }

        .tab-content {
          flex: 1;
          height: calc(100% - 50px);
          min-height: 0;
        }

        /* Responsive Mobile Layout */
        @media (max-width: 1024px) {
          .dashboard-container {
            flex-direction: column;
            overflow-y: auto;
            height: 100vh;
            padding: 12px;
            gap: 16px;
          }
          
          .dashboard-sidebar {
            width: 100%;
            height: auto;
            flex-shrink: 0;
          }
          
          .dashboard-main {
            height: 650px;
            width: 100%;
            flex-shrink: 0;
          }
        }

        @media (max-width: 480px) {
          .dashboard-container {
            padding: 8px;
            gap: 12px;
          }
          .dashboard-main {
            height: 550px;
          }
        }
      `}</style>
    </main>
  );
}
