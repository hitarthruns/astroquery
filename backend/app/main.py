import os
import json
import uuid
import shutil
import tempfile
import requests
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

from app.services.supabase_service import get_supabase_client
from app.services.parser import extract_document_text
from app.services.chunker import chunk_document_semantically
from app.services.groq_service import generate_embedding, stream_answer
from app.services.retriever import retrieve_and_rerank

app = FastAPI(title="NASA RAG Backend")

# Configure CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure temp directory exists for parsing
TEMP_DIR = tempfile.gettempdir()

@app.get("/api/health")
def health_check():
    return {"status": "healthy"}

@app.post("/api/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Ingestion Endpoint:
    1. Saves file to local temp directory.
    2. Uploads file to Supabase Storage.
    3. Extracts text based on file format.
    4. Computes semantic chunks.
    5. Generates vector embeddings for chunks.
    6. Bulk inserts chunks into Supabase PostgreSQL.
    """
    supabase = get_supabase_client()
    filename = file.filename
    temp_path = os.path.join(TEMP_DIR, f"{uuid.uuid4()}_{filename}")
    
    try:
        # 1. Save file locally
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # 2. Upload file to Supabase Storage
        bucket_name = "nasa-reports"
        
        # Ensure bucket exists
        try:
            supabase.storage.create_bucket(bucket_name, {"public": False})
        except Exception:
            # Bucket likely already exists, ignore
            pass
            
        storage_path = f"reports/{uuid.uuid4()}_{filename}"
        with open(temp_path, "rb") as f:
            supabase.storage.from_(bucket_name).upload(storage_path, f)
            
        # 3. Extract text page-by-page
        pages = extract_document_text(temp_path, filename)
        if not pages:
            raise HTTPException(status_code=400, detail="No readable text found in document")
            
        # 4. Insert Document record in DB
        db_doc_res = supabase.table("nasa_documents").insert({
            "name": filename,
            "file_type": os.path.splitext(filename.lower())[1][1:],
            "storage_path": storage_path
        }).execute()
        
        if not db_doc_res.data:
            raise HTTPException(status_code=500, detail="Failed to save document metadata")
            
        doc_id = db_doc_res.data[0]["id"]
        
        # 5. Semantic Chunking
        chunks = chunk_document_semantically(pages)
        
        # 6. Generate embeddings and prepare database records
        chunk_records = []
        for idx, chunk in enumerate(chunks):
            content = chunk["content"]
            metadata = chunk["metadata"]
            metadata["chunk_index"] = idx
            
            # Generate embedding using sentence-transformers all-mpnet-base-v2
            embedding = generate_embedding(content)
            
            chunk_records.append({
                "document_id": doc_id,
                "content": content,
                "metadata": metadata,
                "embedding": embedding
            })
            
        # 7. Bulk insert into Supabase DB
        if chunk_records:
            supabase.table("nasa_document_chunks").insert(chunk_records).execute()
            
        return {
            "success": True,
            "document_id": doc_id,
            "filename": filename,
            "pages_parsed": len(pages),
            "chunks_created": len(chunk_records)
        }
        
    except Exception as e:
        # Cleanup doc from DB if failed mid-way
        # Cleanup temp file
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)

@app.get("/api/documents")
def list_documents():
    """
    Lists all uploaded NASA reports along with chunk statistics.
    """
    supabase = get_supabase_client()
    # Fetch docs
    docs_res = supabase.table("nasa_documents").select("*").order("created_at", desc=True).execute()
    docs = docs_res.data or []
    
    # Fetch chunk counts per document
    chunks_res = supabase.table("nasa_document_chunks").select("document_id").execute()
    chunk_counts = {}
    for c in (chunks_res.data or []):
        doc_id = c["document_id"]
        chunk_counts[doc_id] = chunk_counts.get(doc_id, 0) + 1
        
    for doc in docs:
        doc["chunk_count"] = chunk_counts.get(doc["id"], 0)
        
    return docs

@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: str):
    """
    Deletes document record. Supabase CASCADE constraint deletes its chunks/embeddings automatically.
    Deletes the raw file from storage as well.
    """
    supabase = get_supabase_client()
    
    # Fetch document first to get storage path
    doc_res = supabase.table("nasa_documents").select("storage_path").eq("id", doc_id).execute()
    if not doc_res.data:
        raise HTTPException(status_code=404, detail="Document not found")
        
    storage_path = doc_res.data[0]["storage_path"]
    
    # 1. Delete DB record (will cascade delete chunks)
    supabase.table("nasa_documents").delete().eq("id", doc_id).execute()
    
    # 2. Delete file from storage
    try:
        supabase.storage.from_("nasa-reports").remove([storage_path])
    except Exception:
        pass # Ignore storage deletion errors
        
    return {"success": True}

@app.post("/api/chat")
async def chat_query(data: dict):
    """
    Chat endpoint. Retrieves chunks, reranks, formats prompt, and streams answer.
    """
    query = data.get("query")
    if not query:
        raise HTTPException(status_code=400, detail="Missing query")
        
    supabase = get_supabase_client()
    
    # 1. Retrieve and Rerank top 5 chunks
    try:
        retrieved_chunks = retrieve_and_rerank(query, supabase, limit=5, candidate_limit=25)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Retrieval error: {str(e)}")
        
    # Helper function to generate stream events
    def sse_generator():
        # First event: Send retrieved context metadata for citations and visualizer
        context_metadata = []
        for rank, chunk in enumerate(retrieved_chunks):
            context_metadata.append({
                "id": chunk["id"],
                "document_name": chunk["document_name"],
                "content": chunk["content"],
                "page_number": chunk["metadata"].get("page_number", 1),
                "vector_rank": chunk.get("vector_rank"),
                "fts_rank": chunk.get("fts_rank"),
                "rrf_score": chunk.get("rrf_score"),
                "rerank_score": chunk.get("rerank_score"),
                "ref_id": rank + 1  # 1-indexed for citation
            })
            
        yield f"data: {json.dumps({'event': 'context', 'data': context_metadata})}\n\n"
        
        # Build prompt context
        context_str = ""
        for chunk in context_metadata:
            context_str += f"[{chunk['ref_id']}] Document: {chunk['document_name']}, Page: {chunk['page_number']}\nContent: {chunk['content']}\n\n"
            
        # 2. Synthesize prompt
        system_instruction = (
            "You are NOVA, an expert space and aerospace RAG assistant for AstroQuery. You answer user queries based ONLY on the "
            "provided reports. Provide detailed, scientific responses. "
            "IMPORTANT: Cite your sources using bracket numbers matching the context, e.g. [1], [2]. "
            "Always include the document name and page number when citing. If the context does not contain "
            "the answer, state that you cannot find it in the uploaded reports."
        )
        
        prompt = f"User Query: {query}\n\nProvided Context:\n{context_str}\n\nAnswer:"
        
        # 3. Stream from Groq
        try:
            for text_chunk in stream_answer(prompt, system_instruction):
                yield f"data: {json.dumps({'event': 'text', 'data': text_chunk})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'event': 'error', 'data': str(e)})}\n\n"
            
        yield f"data: {json.dumps({'event': 'done'})}\n\n"
        
    return StreamingResponse(sse_generator(), media_type="text/event-stream")


@app.get("/api/ntrs/search")
def ntrs_search(q: str):
    """
    Search NASA Technical Reports Server (NTRS) API and return formatted results
    """
    if not q:
        raise HTTPException(status_code=400, detail="Query parameter 'q' is required")
        
    url = "https://ntrs.nasa.gov/api/citations/search"
    api_key = os.environ.get("NASA_API_KEY")
    params = {"q": q, "limit": 20}
    if api_key:
        params["api_key"] = api_key
        
    try:
        r = requests.get(url, params=params, timeout=10)
        r.raise_for_status()
        data = r.json()
        raw_results = data.get("results", [])
        
        parsed_results = []
        for item in raw_results:
            downloads = item.get("downloads", [])
            pdf_url = None
            pdf_filename = None
            
            for dl in downloads:
                if dl.get("mimetype") == "application/pdf" or dl.get("name", "").lower().endswith(".pdf"):
                    pdf_path = dl.get("links", {}).get("pdf")
                    if pdf_path:
                        pdf_url = f"https://ntrs.nasa.gov{pdf_path}"
                        pdf_filename = dl.get("name")
                        break
            
            # Format author list
            authors_list = []
            author_affiliations = item.get("authorAffiliations", [])
            for auth in author_affiliations:
                name = auth.get("meta", {}).get("author", {}).get("name")
                if name:
                    authors_list.append(name)
            authors = ", ".join(authors_list) if authors_list else "Unknown Author"
            
            center = item.get("center", {}).get("name") or item.get("center", {}).get("code") or "NASA"
            
            parsed_results.append({
                "id": item.get("id"),
                "title": item.get("title") or "Untitled Document",
                "abstract": item.get("abstract") or "No abstract available.",
                "authors": authors,
                "center": center,
                "pdf_url": pdf_url,
                "pdf_filename": pdf_filename
            })
            
        return parsed_results
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"NASA NTRS API Error: {str(e)}")


class IngestRequest(BaseModel):
    pdf_url: str
    filename: str


@app.post("/api/ntrs/ingest")
async def ntrs_ingest(data: IngestRequest):
    """
    Download PDF directly from NASA NTRS, parse, chunk, embed, and insert into Supabase
    """
    pdf_url = data.pdf_url
    filename = data.filename
    
    if not pdf_url or not filename:
        raise HTTPException(status_code=400, detail="pdf_url and filename are required")
        
    supabase = get_supabase_client()
    
    # Define local temp path outside workspace
    temp_path = os.path.join(TEMP_DIR, f"{uuid.uuid4()}_{filename}")
    
    try:
        # 1. Download PDF directly from NASA NTRS
        api_key = os.environ.get("NASA_API_KEY")
        params = {}
        if api_key:
            params["api_key"] = api_key
            
        r = requests.get(pdf_url, params=params, stream=True, timeout=30)
        r.raise_for_status()
        
        with open(temp_path, "wb") as f:
            for chunk in r.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)
                    
        # 2. Upload file to Supabase Storage
        bucket_name = "nasa-reports"
        
        # Ensure bucket exists
        try:
            supabase.storage.create_bucket(bucket_name, {"public": False})
        except Exception:
            pass
            
        storage_path = f"reports/{uuid.uuid4()}_{filename}"
        with open(temp_path, "rb") as f:
            supabase.storage.from_(bucket_name).upload(storage_path, f)
            
        # 3. Extract text page-by-page
        pages = extract_document_text(temp_path, filename)
        if not pages:
            raise HTTPException(status_code=400, detail="No readable text found in document")
            
        # 4. Insert Document record in DB
        db_doc_res = supabase.table("nasa_documents").insert({
            "name": filename,
            "file_type": "pdf",
            "storage_path": storage_path
        }).execute()
        
        if not db_doc_res.data:
            raise HTTPException(status_code=500, detail="Failed to save document metadata")
            
        doc_id = db_doc_res.data[0]["id"]
        
        # 5. Semantic Chunking
        chunks = chunk_document_semantically(pages)
        
        # 6. Generate embeddings and prepare database records
        chunk_records = []
        for idx, chunk in enumerate(chunks):
            content = chunk["content"]
            metadata = chunk["metadata"]
            metadata["chunk_index"] = idx
            
            embedding = generate_embedding(content)
            
            chunk_records.append({
                "document_id": doc_id,
                "content": content,
                "metadata": metadata,
                "embedding": embedding
            })
            
        # 7. Bulk insert into Supabase DB
        if chunk_records:
            supabase.table("nasa_document_chunks").insert(chunk_records).execute()
            
        return {
            "success": True,
            "document_id": doc_id,
            "filename": filename,
            "pages_parsed": len(pages),
            "chunks_created": len(chunk_records)
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)
