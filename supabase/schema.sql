-- Enable pgvector extension
create extension if not exists vector;

-- Table for uploaded NASA documents
create table if not exists public.nasa_documents (
    id uuid default gen_random_uuid() primary key,
    name text not null,
    file_type text not null,
    storage_path text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table for document semantic chunks and embeddings
create table if not exists public.nasa_document_chunks (
    id uuid default gen_random_uuid() primary key,
    document_id uuid references public.nasa_documents(id) on delete cascade not null,
    content text not null,
    metadata jsonb default '{}'::jsonb not null,
    embedding vector(768), -- Gemini text-embedding-004 is 768 dimensions
    fts_tokens tsvector generated always as (to_tsvector('english', content)) stored
);

-- Indexes for performance
-- Cosine distance index for Vector Search (HNSW)
create index if not exists nasa_document_chunks_embedding_idx 
on public.nasa_document_chunks 
using hnsw (embedding vector_cosine_ops);

-- GIN index for Keyword Search (Full-Text Search)
create index if not exists nasa_document_chunks_fts_tokens_idx 
on public.nasa_document_chunks 
using gin (fts_tokens);

-- Reciprocal Rank Fusion (RRF) Hybrid Search Stored Function
create or replace function public.match_chunks (
    query_text text,
    query_embedding vector(768),
    match_count int default 10
)
returns table (
    id uuid,
    document_id uuid,
    document_name text,
    content text,
    metadata jsonb,
    vector_rank int,
    fts_rank int,
    rrf_score float
)
language plpgsql
security definer
as $$
begin
    return query
    with vector_matches as (
        select 
            c.id,
            row_number() over (order by c.embedding <=> query_embedding) as rank
        from public.nasa_document_chunks c
        order by c.embedding <=> query_embedding
        limit 50
    ),
    fts_matches as (
        select 
            c.id,
            row_number() over (order by ts_rank_cd(c.fts_tokens, websearch_to_tsquery('english', query_text)) desc) as rank
        from public.nasa_document_chunks c
        where c.fts_tokens @@ websearch_to_tsquery('english', query_text)
        order by ts_rank_cd(c.fts_tokens, websearch_to_tsquery('english', query_text)) desc
        limit 50
    )
    select 
        c.id,
        c.document_id,
        d.name as document_name,
        c.content,
        c.metadata,
        v.rank::int as vector_rank,
        f.rank::int as fts_rank,
        (coalesce(1.0 / (60.0 + v.rank), 0.0) + coalesce(1.0 / (60.0 + f.rank), 0.0))::float as rrf_score
    from public.nasa_document_chunks c
    join public.nasa_documents d on c.document_id = d.id
    left join vector_matches v on c.id = v.id
    left join fts_matches f on c.id = f.id
    where v.id is not null or f.id is not null
    order by rrf_score desc
    limit match_count;
end;
$$;
