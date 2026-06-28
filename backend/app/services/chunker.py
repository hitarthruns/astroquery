import re
import numpy as np
from typing import List, Dict

# Load a lightweight model for local sentence embeddings
# This is fast, runs on CPU, and avoids API calls during document ingestion
_model = None

def get_embedding_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        # Using a very lightweight and popular embedding model (80MB)
        _model = SentenceTransformer('all-MiniLM-L6-v2')
    return _model

def split_into_sentences(text: str) -> List[str]:
    """
    Split text into sentences using standard English punctuation patterns.
    """
    # Regex to split text by sentence endings (.!? followed by space)
    # Avoids splitting on common abbreviations like NASA, Dr., etc.
    sentence_end = re.compile(r'(?<!\w\.\w.)(?<![A-Z][a-z]\.)(?<=\.|\?|!)\s')
    sentences = sentence_end.split(text)
    return [s.strip() for s in sentences if s.strip()]

def cosine_similarity(v1, v2):
    """
    Computes cosine similarity between two vectors.
    """
    dot_product = np.dot(v1, v2)
    norm_v1 = np.linalg.norm(v1)
    norm_v2 = np.linalg.norm(v2)
    if norm_v1 == 0 or norm_v2 == 0:
        return 0.0
    return float(dot_product / (norm_v1 * norm_v2))

def chunk_document_semantically(
    pages: List[Dict], 
    target_chunk_size: int = 1000, 
    min_chunk_size: int = 200, 
    max_chunk_size: int = 1500
) -> List[Dict]:
    """
    Groups sentences into chunks by computing cosine similarity of sentence embeddings.
    Splits when similarity drops below a threshold (semantic shift).
    """
    model = get_embedding_model()
    chunks = []
    
    for page in pages:
        page_text = page["text"]
        page_num = page["page_number"]
        
        sentences = split_into_sentences(page_text)
        if not sentences:
            continue
            
        if len(sentences) <= 2:
            # Too short to split semantically
            chunks.append({
                "content": page_text,
                "metadata": {
                    "page_number": page_num,
                    "sentence_count": len(sentences),
                    "chunk_method": "full_page"
                }
            })
            continue
            
        # Get embeddings for all sentences on the page
        embeddings = model.encode(sentences, convert_to_numpy=True)
        
        # Calculate similarity between adjacent sentences
        similarities = []
        for i in range(len(sentences) - 1):
            sim = cosine_similarity(embeddings[i], embeddings[i+1])
            similarities.append(sim)
            
        # Threshold: set at the 25th percentile of similarities (the bottom 25% of connections)
        # or fallback to a default 0.6 similarity
        if similarities:
            threshold = np.percentile(similarities, 25)
            # Clip threshold between 0.5 and 0.75 to prevent extreme cases
            threshold = max(0.5, min(0.75, threshold))
        else:
            threshold = 0.6
            
        # Group sentences into chunks based on threshold
        current_chunk_sentences = [sentences[0]]
        current_len = len(sentences[0])
        
        for i in range(1, len(sentences)):
            sentence = sentences[i]
            sim_to_prev = similarities[i-1]
            
            # Decide to split if:
            # 1. Semantic similarity is below threshold
            # 2. OR adding this sentence exceeds maximum chunk size
            # 3. AND we have enough content in the current chunk
            should_split = (sim_to_prev < threshold and current_len >= min_chunk_size) or \
                           (current_len + len(sentence) > max_chunk_size and current_len >= min_chunk_size)
            
            if should_split:
                chunks.append({
                    "content": " ".join(current_chunk_sentences),
                    "metadata": {
                        "page_number": page_num,
                        "sentence_count": len(current_chunk_sentences),
                        "chunk_method": "semantic_split"
                    }
                })
                current_chunk_sentences = [sentence]
                current_len = len(sentence)
            else:
                current_chunk_sentences.append(sentence)
                current_len += len(sentence) + 1 # +1 for space
                
        # Append the last chunk
        if current_chunk_sentences:
            chunks.append({
                "content": " ".join(current_chunk_sentences),
                "metadata": {
                    "page_number": page_num,
                    "sentence_count": len(current_chunk_sentences),
                    "chunk_method": "semantic_split_final"
                }
            })
            
    return chunks
