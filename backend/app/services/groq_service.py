import os
from groq import Groq

from typing import List

_client = None
_embedding_model = None

def get_groq_client():
    global _client
    if _client is None:
        api_key = os.environ.get("GROQ_API_KEY")
        if not api_key:
            raise ValueError("GROQ_API_KEY environment variable is not set")
        _client = Groq(api_key=api_key)
    return _client

def get_embedding_model():
    global _embedding_model
    if _embedding_model is None:
        from sentence_transformers import SentenceTransformer
        # standard 768-dimensional model mapping to matches pgvector schema of vector(768)
        _embedding_model = SentenceTransformer("all-mpnet-base-v2")
    return _embedding_model

def generate_embedding(text: str) -> List[float]:
    """
    Generates a 768-dimensional vector embedding for the input text using sentence-transformers.
    """
    model = get_embedding_model()
    embedding = model.encode(text)
    return embedding.tolist()

def stream_answer(prompt: str, system_instruction: str = None):
    """
    Streams the generation response from Groq using Llama-3.3-70b-versatile.
    """
    client = get_groq_client()
    messages = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    messages.append({"role": "user", "content": prompt})
    
    stream = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        temperature=0.2,
        stream=True,
    )
    
    for chunk in stream:
        if chunk.choices and chunk.choices[0].delta.content is not None:
            yield chunk.choices[0].delta.content
