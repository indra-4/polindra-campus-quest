-- Polindra Campus Quest — Supabase Schema (pgvector RAG + Analytics)
-- Jalankan seluruh skrip ini di SQL Editor Supabase.

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Profil & progres RPG pemain
CREATE TABLE IF NOT EXISTS public.player_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_name TEXT NOT NULL,
    level INT NOT NULL DEFAULT 1,
    xp INT NOT NULL DEFAULT 0,
    points INT NOT NULL DEFAULT 0,
    completed_quest_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    earned_badges JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Segmen jalan yang sedang ditutup / renovasi
CREATE TABLE IF NOT EXISTS public.map_blocked_segments (
    segment_id TEXT PRIMARY KEY,
    reason TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Knowledge base vektor untuk RAG AI Guide SARA (768 dimensi)
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
    id BIGSERIAL PRIMARY KEY,
    source_title TEXT NOT NULL,
    building_id TEXT,
    content_text TEXT NOT NULL,
    embedding VECTOR(768),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_building_id
    ON public.knowledge_chunks (building_id);

-- 4. Log interaksi pemain, pertanyaan SARA, dan analitik navigasi
CREATE TABLE IF NOT EXISTS public.interaction_logs (
    id BIGSERIAL PRIMARY KEY,
    player_name TEXT NOT NULL DEFAULT 'Mahasiswa Baru',
    event_type TEXT NOT NULL,
    target_building_id TEXT,
    route_mode TEXT,
    query_text TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interaction_logs_event_type
    ON public.interaction_logs (event_type);

CREATE INDEX IF NOT EXISTS idx_interaction_logs_created_at
    ON public.interaction_logs (created_at DESC);

-- 5. Fungsi RPC pencarian kemiripan vektor (cosine similarity)
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
    query_embedding VECTOR(768),
    match_threshold FLOAT DEFAULT 0.25,
    match_count INT DEFAULT 3
)
RETURNS TABLE (
    id BIGINT,
    source_title TEXT,
    building_id TEXT,
    content_text TEXT,
    similarity FLOAT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        kc.id,
        kc.source_title,
        kc.building_id,
        kc.content_text,
        1 - (kc.embedding <=> query_embedding) AS similarity
    FROM public.knowledge_chunks AS kc
    WHERE kc.embedding IS NOT NULL
      AND 1 - (kc.embedding <=> query_embedding) >= match_threshold
    ORDER BY kc.embedding <=> query_embedding ASC
    LIMIT match_count;
$$;

-- 6. Hak akses schema & tabel untuk service_role (backend FastAPI)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(VECTOR(768), FLOAT, INT) TO service_role;
