# AstroQuery 🚀
### Hybrid-Search RAG Platform for NASA Technical Reports & Mission logs

AstroQuery is a high-performance, citation-backed aerospace research platform that ingests NASA scientific reports, flight logs, and technical literature. It implements advanced Retrieval-Augmented Generation (RAG) paradigms including semantic sentence chunking, Reciprocal Rank Fusion (RRF) hybrid search, local Cross-Encoder reranking, and low-latency token streaming.

---

## 🌟 Key Features

*   **Multi-Format Document Ingestion**: Upload and index local research papers, flight logs, or technical data (PDF, DOCX, CSV, TXT, MD, LOG).
*   **Direct NASA NTRS Integration**: Query the official **NASA Technical Reports Server (NTRS) API** and ingest scientific publications directly into the RAG database with a single click.
*   **Semantic Sentence Chunking**: Dynamically computes segment boundaries using a local sentence embedding model (`all-MiniLM-L6-v2`) and cosine similarity thresholds, ensuring logical text integrity.
*   **Vector & Keyword Hybrid Search**: Combines semantic embeddings (vector similarity via pgvector + HNSW) and keyword indexing (Full-Text Search via GIN) inside a PostgreSQL database.
*   **Reciprocal Rank Fusion (RRF)**: Merges vector and text rankings to optimize search relevance and retrieve highly precise context.
*   **Local Cross-Encoder Reranking**: Locally computes query-context relevancy using `ms-marco-MiniLM-L-6-v2` to minimize noise and hallucination risks before synthesis.
*   **Token-Streaming SSE Telemetry**: Streams answers from **Llama 3.3 (70B)** with real-time citation highlights and relevance charts in a Next.js interface.

---

## 🏗️ Architecture & Data Flow

```
   [User File Upload] / [NASA NTRS API Import]
                           │
                           ▼
                  [FastAPI Backend]
                           │
    ┌──────────────────────┴──────────────────────┐
    ▼                                             ▼
[Supabase Storage (Raw File)]            [Document Parser]
                                                  │
                                                  ▼
                                      [Semantic Chunker] (MiniLM)
                                                  │
                                                  ▼
                                      [Vector Embedder] (all-mpnet)
                                                  │
                                                  ▼
                                     [PostgreSQL (pgvector)]
```

### Retrieval Cycle
1.  **User Input** $\rightarrow$ Vectorized via `all-mpnet-base-v2`.
2.  **Hybrid DB Search** $\rightarrow$ Custom PL/pgSQL function runs Vector search (HNSW) & Keyword search (GIN) concurrently.
3.  **Rank Fusion** $\rightarrow$ Reciprocal Rank Fusion combines outcomes.
4.  **Local Rerank** $\rightarrow$ MS-MARCO Cross-Encoder evaluates top candidate chunks.
5.  **Synthesis** $\rightarrow$ Groq Llama 3.3 Streams answer via Server-Sent Events (SSE) to Next.js.

---

## 🛠️ Technology Stack

*   **Frontend**: React, Next.js, TypeScript, CSS Variables (Space/Cosmic Glassmorphism).
*   **Backend**: FastAPI, Uvicorn, Python, PyTorch.
*   **Database & Storage**: Supabase, PostgreSQL, `pgvector` (HNSW indexing), Full-Text Search (GIN indexing).
*   **ML Frameworks**: HuggingFace `sentence-transformers` (`all-mpnet-base-v2`, `all-MiniLM-L6-v2`, `ms-marco-MiniLM-L-6-v2`).
*   **Inference**: Groq SDK (`llama-3.3-70b-versatile`).

---

## ⚡ Quick Start

### 1. Database Setup (Supabase / Postgres)
Enable the vector extension and create the schema by executing the scripts inside the [`supabase/schema.sql`](file:///c:/Users/HITARTH/Desktop/nasa/supabase/schema.sql) file in your database dashboard. This sets up:
*   `nasa_documents` (Metadata storage)
*   `nasa_document_chunks` (Content, vector embeddings, and full-text search indexes)
*   `match_chunks` (Stored function executing RRF Hybrid Search)

---

### 2. Backend Installation & Run
1.  Navigate to the backend directory:
    ```bash
    cd backend
    ```
2.  Create and activate a virtual environment:
    ```bash
    python -m venv .venv
    # Windows:
    .venv\Scripts\activate
    # macOS/Linux:
    source .venv/bin/activate
    ```
3.  Install dependencies:
    ```bash
    pip install -r requirements.txt
    ```
4.  Configure `.env` using environment templates:
    ```env
    GROQ_API_KEY=your_groq_key
    SUPABASE_URL=your_supabase_url
    SUPABASE_KEY=your_supabase_service_role_key
    DATABASE_URL=your_direct_postgres_url
    NASA_API_KEY=your_nasa_api_key_or_DEMO_KEY
    ENABLE_RERANKING=true
    ```
5.  Start the FastAPI application:
    ```bash
    uvicorn app.main:app --reload
    ```

---

### 3. Frontend Installation & Run
1.  Navigate to the frontend directory:
    ```bash
    cd ../frontend
    ```
2.  Install packages:
    ```bash
    npm install
    ```
3.  Configure `.env.local`:
    ```env
    NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
    ```
4.  Run the Next.js development server:
    ```bash
    npm run dev
    ```
5.  Open `http://localhost:3000` in your web browser.

---

## 🛡️ License

This project is licensed under the MIT License. Details can be found in the repository configurations.
