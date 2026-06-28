import os
from app.services.groq_service import generate_embedding

# Lazy load Cross-Encoder model (approx. 80MB)
_cross_encoder = None

def get_cross_encoder():
    global _cross_encoder
    if _cross_encoder is None:
        from sentence_transformers import CrossEncoder
        # standard lightweight cross-encoder trained on MS MARCO passage ranking
        _cross_encoder = CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2')
    return _cross_encoder

def retrieve_and_rerank(
    query: str, 
    supabase_client, 
    limit: int = 5, 
    candidate_limit: int = 25
):
    """
    RAG Retrieval Pipeline:
    1. Embeds user query using sentence-transformers.
    2. Runs PostgreSQL Hybrid Search (pgvector + FTS) via Supabase RPC.
    3. Reranks candidate chunks locally using a Cross-Encoder model (if enabled).
    4. Returns the top K context chunks with scores.
    """
    # 1. Generate query vector embedding
    query_vector = generate_embedding(query)
    
    # 2. Call Supabase match_chunks RPC function
    # It returns vector ranks, keyword FTS ranks, and merged RRF score.
    response = supabase_client.rpc("match_chunks", {
        "query_text": query,
        "query_embedding": query_vector,
        "match_count": candidate_limit
    }).execute()
    
    candidates = response.data or []
    if not candidates:
        return []
        
    # Check if reranking is enabled via environment variables (default: False for speed)
    enable_reranking = os.environ.get("ENABLE_RERANKING", "false").lower() == "true"
    
    if enable_reranking:
        # 3. Cross-Encoder Reranking
        model = get_cross_encoder()
        pairs = [(query, c["content"]) for c in candidates]
        scores = model.predict(pairs)
        
        # Attach rerank score and return structures
        for idx, score in enumerate(scores):
            candidates[idx]["rerank_score"] = float(score)
            
        # Sort candidates by rerank_score descending
        candidates.sort(key=lambda x: x["rerank_score"], reverse=True)
    else:
        # Assign pseudo-rerank score based on RRF score for fast hybrid search response
        for idx, c in enumerate(candidates):
            # Scale RRF score (normally ~0.016 to ~0.033) to a visible range (0.5 to 1.0)
            rrf = c.get("rrf_score", 0.0)
            candidates[idx]["rerank_score"] = float(rrf * 30.0)
            
        # Already sorted by rrf_score descending in Supabase match_chunks
        pass
        
    # 4. Limit to top K results
    return candidates[:limit]
