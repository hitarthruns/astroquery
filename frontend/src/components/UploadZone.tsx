'use client';

import React, { useState, useRef } from 'react';

interface UploadZoneProps {
  onUploadSuccess: () => void;
}

export default function UploadZone({ onUploadSuccess }: UploadZoneProps) {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStep, setUploadStep] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processFile = async (file: File) => {
    const validExtensions = ['.pdf', '.txt', '.docx', '.csv'];
    const fileExt = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    
    if (!validExtensions.includes(fileExt)) {
      setError(`Unsupported file format. Please upload PDF, TXT, DOCX, or CSV.`);
      return;
    }

    setUploading(true);
    setError(null);
    
    // Simulate telemetry processing stages for rich visual feedback
    const steps = [
      "Establishing connection to upload node...",
      "Parsing document content structure...",
      "Generating semantic text boundaries...",
      "Computing vector embeddings via Gemini...",
      "Writing records to Supabase pgvector..."
    ];

    let currentStep = 0;
    setUploadStep(steps[currentStep]);
    
    const interval = setInterval(() => {
      if (currentStep < steps.length - 1) {
        currentStep++;
        setUploadStep(steps[currentStep]);
      }
    }, 1500);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/upload`, {
        method: 'POST',
        body: formData,
      });

      clearInterval(interval);

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to upload document');
      }

      setUploadStep("Ingestion complete!");
      setTimeout(() => {
        setUploading(false);
        setUploadStep('');
        onUploadSuccess();
      }, 1000);

    } catch (err: any) {
      clearInterval(interval);
      setError(err.message || 'An error occurred during ingestion.');
      setUploading(false);
      setUploadStep('');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="upload-container">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden-file-input"
        onChange={handleChange}
        accept=".pdf,.txt,.docx,.csv"
      />
      
      <div 
        className={`upload-zone glass-panel ${dragActive ? 'drag-active' : ''} ${uploading ? 'uploading-state' : ''}`}
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
      >
        {uploading ? (
          <div className="upload-telemetry">
            <div className="radar-spinner">
              <div className="radar-sweep"></div>
              <div className="radar-dot"></div>
            </div>
            <p className="telemetry-status-text">{uploadStep}</p>
            <div className="telemetry-bar">
              <div className="telemetry-bar-fill"></div>
            </div>
          </div>
        ) : (
          <div className="upload-prompt">
            <svg className="upload-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="upload-title">Drag & Drop Astro Reports</p>
            <p className="upload-subtitle">PDF, TXT, DOCX, CSV supported</p>
            <button className="telemetry-btn upload-btn" onClick={onButtonClick}>
              Browse Files
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="upload-error glass-panel">
          <svg className="error-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      <style jsx>{`
        .upload-container {
          margin-bottom: 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        
        .hidden-file-input {
          display: none;
        }

        .upload-zone {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 30px;
          height: 200px;
          text-align: center;
          border-style: dashed;
          border-width: 2px;
          border-color: var(--panel-border);
          position: relative;
          cursor: pointer;
        }

        .drag-active {
          border-color: var(--accent-cyan);
          background: rgba(6, 182, 212, 0.05);
          box-shadow: 0 0 15px rgba(6, 182, 212, 0.1);
        }

        .uploading-state {
          border-color: var(--accent-violet);
          cursor: default;
        }

        .upload-prompt {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .upload-icon {
          width: 44px;
          height: 44px;
          color: var(--accent-cyan);
          opacity: 0.8;
          animation: float 3s ease-in-out infinite;
        }

        .upload-title {
          font-family: var(--font-display);
          font-weight: 500;
          font-size: 1.1rem;
          color: var(--text-primary);
        }

        .upload-subtitle {
          font-size: 0.85rem;
          color: var(--text-secondary);
          margin-bottom: 8px;
        }

        .upload-btn {
          font-size: 0.85rem;
          padding: 8px 16px;
        }

        /* Telemetry Ingestion Animation */
        .upload-telemetry {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          width: 100%;
        }

        .radar-spinner {
          position: relative;
          width: 50px;
          height: 50px;
          border-radius: 50%;
          border: 1px solid rgba(139, 92, 246, 0.2);
        }

        .radar-sweep {
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          border-top: 2px solid var(--accent-violet);
          border-left: 2px solid transparent;
          animation: spin 1.2s linear infinite;
        }

        .radar-dot {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--accent-cyan);
          box-shadow: 0 0 10px var(--accent-cyan);
        }

        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        .telemetry-status-text {
          font-family: var(--font-display);
          font-size: 0.9rem;
          color: var(--accent-cyan);
          text-shadow: 0 0 8px rgba(6, 182, 212, 0.3);
        }

        .telemetry-bar {
          width: 80%;
          max-width: 250px;
          height: 4px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 2px;
          overflow: hidden;
        }

        .telemetry-bar-fill {
          height: 100%;
          width: 70%; /* Indeterminate feel */
          background: linear-gradient(90deg, var(--accent-cyan), var(--accent-violet));
          border-radius: 2px;
          animation: slide-load 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }

        @keyframes slide-load {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(150%); }
        }

        .upload-error {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 16px;
          background: rgba(239, 68, 68, 0.1);
          border-color: rgba(239, 68, 68, 0.2);
          color: #fca5a5;
          font-size: 0.85rem;
          animation: fadeIn 0.3s ease-out;
        }

        .error-icon {
          width: 18px;
          height: 18px;
          color: var(--error);
          flex-shrink: 0;
        }
      `}</style>
    </div>
  );
}
