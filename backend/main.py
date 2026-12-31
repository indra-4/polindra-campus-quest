"""Backend FastAPI untuk Polindra Campus Quest — AI Guide SARA (RAG) & Analitik."""

from __future__ import annotations

import json
import os
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from supabase import Client, create_client

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
LOCAL_GEOJSON_PATH = BASE_DIR / "data" / "polindra_buildings.geojson"
ROOT_GEOJSON_PATH = PROJECT_ROOT / "public" / "data" / "polindra_buildings.geojson"
GEOJSON_PATH = LOCAL_GEOJSON_PATH if LOCAL_GEOJSON_PATH.exists() else ROOT_GEOJSON_PATH

load_dotenv(BASE_DIR / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_CHAT_MODEL = os.getenv("GEMINI_CHAT_MODEL", "gemini-2.5-flash").strip()
GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "").strip()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "polindra2026").strip()
raw_origins = os.getenv("ALLOWED_ORIGINS") or os.getenv("FRONTEND_ORIGINS") or "http://localhost:5173"
FRONTEND_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in raw_origins.split(",")
    if origin.strip()
]

EMBEDDING_DIM = 768

BUILDING_NAME_FALLBACKS: dict[str, str] = {
    "gedung-direktorat": "Gedung Direktorat / BAAK",
    "gedung-teknik-informatika": "Gedung Teknik Informatika",
    "gedung-kesehatan": "Gedung Kesehatan",
    "student-center": "Student Center",
    "musola": "Musola",
    "gedung-teknik-mesin": "Gedung Teknik Mesin",
    "gedung-teknik-tptu": "Gedung Teknik TPTU",
    "kantin-polindra": "Kantin Polindra",
}


def to_slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")


def load_buildings_catalog(path: Path = GEOJSON_PATH) -> dict[str, str]:
    """Membaca daftar gedung Polindra dari GeoJSON (id slug -> name)."""
    if not path.exists():
        return dict(BUILDING_NAME_FALLBACKS)

    data = json.loads(path.read_text(encoding="utf-8"))
    catalog: dict[str, str] = {}
    for idx, feat in enumerate(data.get("features", [])):
        geom = feat.get("geometry") or {}
        if geom.get("type") != "Polygon":
            continue
        props = feat.get("properties") or {}
        raw_id = str(props.get("id") or f"gedung-{idx + 1}")
        slug = to_slug(raw_id)
        name = str(props.get("name") or BUILDING_NAME_FALLBACKS.get(slug) or raw_id.replace("-", " "))
        catalog[slug] = name
    return catalog


BUILDINGS_CATALOG = load_buildings_catalog()

_genai_client: genai.Client | None = None
_supabase_client: Client | None = None


def get_genai_client() -> genai.Client:
    global _genai_client
    if _genai_client is not None:
        return _genai_client
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY belum dikonfigurasi di backend/.env.",
        )
    _genai_client = genai.Client(api_key=GEMINI_API_KEY)
    return _genai_client


def get_supabase_client() -> Client:
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(
            status_code=503,
            detail="SUPABASE_URL atau SUPABASE_KEY belum dikonfigurasi di backend/.env.",
        )
    _supabase_client = create_client(SUPABASE_URL, SUPABASE_KEY)
    return _supabase_client


def embed_text(text: str) -> list[float]:
    """Menghasilkan embedding 768-dimensi agar selalu cocok dengan kolom VECTOR(768)."""
    client = get_genai_client()
    response = client.models.embed_content(
        model=GEMINI_EMBED_MODEL,
        contents=text,
        config=types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIM),
    )
    if not response.embeddings or not response.embeddings[0].values:
        raise HTTPException(status_code=502, detail="Gagal membuat embedding dari Gemini.")
    values = list(response.embeddings[0].values)
    if len(values) != EMBEDDING_DIM:
        raise HTTPException(
            status_code=502,
            detail=f"Dimensi embedding tidak sesuai ({len(values)} != {EMBEDDING_DIM}).",
        )
    return values


def chunk_text(text: str, max_chars: int = 400) -> list[str]:
    """Memecah teks panjang menjadi potongan ~400 karakter berdasarkan paragraf/kalimat."""
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    chunks: list[str] = []

    for para in paragraphs:
        if len(para) <= max_chars:
            chunks.append(para)
            continue

        sentences = re.split(r"(?<=[.!?])\s+", para)
        buffer = ""
        for sent in sentences:
            if not buffer:
                buffer = sent
            elif len(buffer) + 1 + len(sent) <= max_chars:
                buffer = f"{buffer} {sent}"
            else:
                chunks.append(buffer)
                buffer = sent

            while len(buffer) > max_chars:
                split_idx = buffer.rfind(" ", 0, max_chars)
                if split_idx <= 0:
                    split_idx = max_chars
                chunks.append(buffer[:split_idx].strip())
                buffer = buffer[split_idx:].strip()

        if buffer:
            chunks.append(buffer)

    return chunks


def log_interaction(
    player_name: str,
    event_type: str,
    target_building_id: str | None = None,
    route_mode: str | None = None,
    query_text: str | None = None,
) -> None:
    try:
        sb = get_supabase_client()
        sb.table("interaction_logs").insert(
            {
                "player_name": player_name,
                "event_type": event_type,
                "target_building_id": target_building_id,
                "route_mode": route_mode,
                "query_text": query_text,
            }
        ).execute()
    except Exception:
        # Kegagalan pencatatan analitik tidak boleh memblokir respons utama pengguna.
        pass


class ChatSaraRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    player_name: str = Field(default="Mahasiswa Baru", max_length=60)


class ChatSaraSource(BaseModel):
    source_title: str
    building_id: str | None = None
    similarity: float


class ChatSaraResponse(BaseModel):
    answer: str
    recommended_building_id: str | None = None
    recommended_building_name: str | None = None
    sources: list[ChatSaraSource] = Field(default_factory=list)


class IngestRequest(BaseModel):
    source_title: str = Field(..., min_length=2, max_length=160)
    building_id: str | None = None
    content_text: str = Field(..., min_length=10)


class InteractionLogRequest(BaseModel):
    player_name: str = Field(default="Mahasiswa Baru", max_length=60)
    event_type: str = Field(..., min_length=2, max_length=60)
    target_building_id: str | None = None
    route_mode: str | None = None
    query_text: str | None = Field(default=None, max_length=600)


class BlockedSegmentToggleRequest(BaseModel):
    segment_id: str = Field(..., min_length=1, max_length=120)
    reason: str = Field(default="Renovasi jalur kampus", max_length=240)
    is_active: bool


class AdminVerifyRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)


class ProfileSyncRequest(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=60)
    level: int = Field(default=1, ge=1)
    xp: int = Field(default=0, ge=0)
    points: int = Field(default=0, ge=0)
    completed_quest_ids: list[str] = Field(default_factory=list)
    earned_badges: list[str] = Field(default_factory=list)


app = FastAPI(
    title="Polindra Campus Quest API — AI Guide SARA",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root_status() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "Polindra Campus Quest API",
        "health_endpoint": "/api/health",
        "docs_endpoint": "/docs",
    }


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "buildings_loaded": len(BUILDINGS_CATALOG),
        "supabase_configured": bool(SUPABASE_URL and SUPABASE_KEY),
        "gemini_configured": bool(GEMINI_API_KEY),
    }


@app.post("/api/chat/sara", response_model=ChatSaraResponse)
def chat_sara(payload: ChatSaraRequest) -> ChatSaraResponse:
    query_embedding = embed_text(payload.question)
    sb = get_supabase_client()

    try:
        rpc_res = sb.rpc(
            "match_knowledge_chunks",
            {
                "query_embedding": query_embedding,
                "match_threshold": 0.25,
                "match_count": 3,
            },
        ).execute()
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membaca knowledge_chunks dari Supabase: {exc}",
        ) from exc

    matched_rows: list[dict[str, Any]] = list(rpc_res.data or [])

    if matched_rows:
        context_block = "\n\n".join(
            f"[{i + 1}] {row.get('source_title', 'Dokumen')} "
            f"(building_id: {row.get('building_id') or 'umum'}):\n"
            f"{row.get('content_text', '')}"
            for i, row in enumerate(matched_rows)
        )
    else:
        context_block = "(Tidak ada dokumen referensi yang cukup relevan ditemukan.)"

    buildings_list = "\n".join(
        f"- {slug}: {name}" for slug, name in BUILDINGS_CATALOG.items()
    )

    system_prompt = (
        "Kamu adalah SARA, asisten AI pemandu kampus Politeknik Negeri Indramayu (Polindra) "
        "di dalam game Polindra Campus Quest. Jawab dalam bahasa Indonesia yang ramah, "
        "singkat (2-4 kalimat), jelas, dan hanya berdasarkan konteks yang tersedia.\n"
        "Jika pertanyaan merujuk ke gedung atau layanan di kampus, pilih tepat satu "
        "`recommended_building_id` dari daftar gedung valid di bawah ini. Jika tidak ada "
        "gedung spesifik yang relevan, isi `recommended_building_id` dengan null.\n\n"
        "Daftar Gedung Valid Polindra:\n"
        f"{buildings_list}\n\n"
        "Kembalikan HANYA JSON valid dengan format:\n"
        '{"answer": "string", "recommended_building_id": "string atau null"}'
    )

    user_prompt = (
        f"Nama pemain: {payload.player_name}\n"
        f"Pertanyaan: {payload.question}\n\n"
        f"Konteks Dokumen Polindra:\n{context_block}"
    )

    client = get_genai_client()
    completion = client.models.generate_content(
        model=GEMINI_CHAT_MODEL,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            temperature=0.3,
        ),
    )

    raw_text = (completion.text or "").strip()
    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError:
        parsed = {"answer": raw_text or "Maaf, SARA sedang kesulitan menjawab.", "recommended_building_id": None}

    answer = str(parsed.get("answer") or "Maaf, SARA belum punya informasi itu.").strip()
    rec_id_raw = parsed.get("recommended_building_id")
    rec_id: str | None = None
    rec_name: str | None = None

    if isinstance(rec_id_raw, str) and rec_id_raw.strip():
        candidate = to_slug(rec_id_raw)
        if candidate in BUILDINGS_CATALOG:
            rec_id = candidate
            rec_name = BUILDINGS_CATALOG[candidate]

    sources = [
        ChatSaraSource(
            source_title=str(row.get("source_title", "Dokumen Polindra")),
            building_id=row.get("building_id"),
            similarity=round(float(row.get("similarity", 0.0)), 4),
        )
        for row in matched_rows
    ]

    log_interaction(
        player_name=payload.player_name,
        event_type="sara_chat",
        target_building_id=rec_id,
        query_text=payload.question,
    )

    return ChatSaraResponse(
        answer=answer,
        recommended_building_id=rec_id,
        recommended_building_name=rec_name,
        sources=sources,
    )


@app.post("/api/admin/ingest")
def ingest_knowledge(payload: IngestRequest) -> dict[str, Any]:
    building_id: str | None = None
    if payload.building_id and payload.building_id.strip():
        slug = to_slug(payload.building_id)
        if slug not in BUILDINGS_CATALOG:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"building_id '{payload.building_id}' tidak ada di GeoJSON. "
                    f"ID valid: {', '.join(BUILDINGS_CATALOG.keys())}"
                ),
            )
        building_id = slug

    chunks = chunk_text(payload.content_text, max_chars=400)
    if not chunks:
        raise HTTPException(status_code=400, detail="content_text tidak menghasilkan chunk.")

    sb = get_supabase_client()
    rows_to_insert: list[dict[str, Any]] = []
    for text_part in chunks:
        vector = embed_text(text_part)
        rows_to_insert.append(
            {
                "source_title": payload.source_title.strip(),
                "building_id": building_id,
                "content_text": text_part,
                "embedding": vector,
            }
        )

    sb.table("knowledge_chunks").insert(rows_to_insert).execute()

    return {
        "status": "ingested",
        "source_title": payload.source_title.strip(),
        "building_id": building_id,
        "chunks_inserted": len(rows_to_insert),
    }


@app.post("/api/logs")
def create_interaction_log(payload: InteractionLogRequest) -> dict[str, Any]:
    sb = get_supabase_client()
    target_id = to_slug(payload.target_building_id) if payload.target_building_id else None

    result = (
        sb.table("interaction_logs")
        .insert(
            {
                "player_name": payload.player_name,
                "event_type": payload.event_type,
                "target_building_id": target_id,
                "route_mode": payload.route_mode,
                "query_text": payload.query_text,
            }
        )
        .execute()
    )

    inserted = result.data[0] if result.data else {}
    return {"status": "logged", "id": inserted.get("id")}


@app.post("/api/admin/verify")
def verify_admin(payload: AdminVerifyRequest) -> dict[str, Any]:
    if payload.password.strip() != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="PIN/Password admin salah.")
    return {"ok": True}


@app.post("/api/profile/sync")
def sync_player_profile(payload: ProfileSyncRequest) -> dict[str, Any]:
    sb = get_supabase_client()
    cleaned_name = payload.player_name.strip() or "Mahasiswa Baru"
    now_iso = datetime.now(timezone.utc).isoformat()
    record = {
        "player_name": cleaned_name,
        "level": payload.level,
        "xp": payload.xp,
        "points": payload.points,
        "completed_quest_ids": payload.completed_quest_ids,
        "earned_badges": payload.earned_badges,
        "updated_at": now_iso,
    }
    try:
        existing = (
            sb.table("player_profiles")
            .select("id")
            .eq("player_name", cleaned_name)
            .limit(1)
            .execute()
        )
        if existing.data:
            profile_id = existing.data[0]["id"]
            sb.table("player_profiles").update(record).eq("id", profile_id).execute()
        else:
            sb.table("player_profiles").insert(record).execute()
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal menyinkronkan profil pemain: {exc}",
        ) from exc
    return {"status": "synced", "player_name": cleaned_name}


@app.get("/api/leaderboard")
def get_leaderboard(limit: int = 10) -> dict[str, Any]:
    safe_limit = max(1, min(limit, 50))
    sb = get_supabase_client()
    try:
        res = (
            sb.table("player_profiles")
            .select("player_name, level, xp, points, completed_quest_ids, earned_badges, updated_at")
            .order("points", desc=True)
            .order("xp", desc=True)
            .limit(safe_limit)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membaca leaderboard: {exc}",
        ) from exc

    entries = []
    for idx, row in enumerate(res.data or [], start=1):
        completed = row.get("completed_quest_ids") or []
        badges = row.get("earned_badges") or []
        entries.append(
            {
                "rank": idx,
                "player_name": row.get("player_name") or "Mahasiswa Baru",
                "level": int(row.get("level") or 1),
                "xp": int(row.get("xp") or 0),
                "points": int(row.get("points") or 0),
                "completed_count": len(completed) if isinstance(completed, list) else 0,
                "badge_count": len(badges) if isinstance(badges, list) else 0,
                "updated_at": row.get("updated_at"),
            }
        )
    return {"leaderboard": entries}


@app.get("/api/map/blocked-segments")
def get_blocked_segments() -> dict[str, Any]:
    sb = get_supabase_client()
    try:
        res = (
            sb.table("map_blocked_segments")
            .select("segment_id, reason, is_active, updated_at")
            .eq("is_active", True)
            .order("updated_at", desc=True)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membaca map_blocked_segments: {exc}",
        ) from exc

    rows: list[dict[str, Any]] = list(res.data or [])
    return {
        "segments": rows,
        "segment_ids": [str(r["segment_id"]) for r in rows if r.get("segment_id")],
    }


@app.post("/api/map/blocked-segments/toggle")
def toggle_blocked_segment(payload: BlockedSegmentToggleRequest) -> dict[str, Any]:
    sb = get_supabase_client()
    record = {
        "segment_id": payload.segment_id.strip(),
        "reason": payload.reason.strip() or "Renovasi jalur kampus",
        "is_active": payload.is_active,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        res = (
            sb.table("map_blocked_segments")
            .upsert(record, on_conflict="segment_id")
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal menyimpan status blokir segmen: {exc}",
        ) from exc

    saved = res.data[0] if res.data else record
    return {"status": "updated", "segment": saved}


@app.get("/api/admin/knowledge")
def list_knowledge_documents() -> dict[str, Any]:
    sb = get_supabase_client()
    try:
        res = (
            sb.table("knowledge_chunks")
            .select("id, source_title, building_id, content_text, created_at")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membaca knowledge_chunks: {exc}",
        ) from exc

    grouped: dict[tuple[str, str | None], dict[str, Any]] = {}
    for row in res.data or []:
        title = str(row.get("source_title") or "Tanpa Judul")
        b_id = row.get("building_id") if isinstance(row.get("building_id"), str) else None
        key = (title, b_id)
        if key not in grouped:
            text_preview = str(row.get("content_text") or "").strip()
            if len(text_preview) > 140:
                text_preview = f"{text_preview[:137]}..."
            grouped[key] = {
                "source_title": title,
                "building_id": b_id,
                "building_name": BUILDINGS_CATALOG.get(b_id, "Umum") if b_id else "Umum",
                "chunk_count": 0,
                "preview": text_preview,
                "latest_created_at": row.get("created_at"),
            }
        grouped[key]["chunk_count"] += 1

    documents = sorted(
        grouped.values(),
        key=lambda d: str(d.get("latest_created_at") or ""),
        reverse=True,
    )
    return {"documents": documents, "total_documents": len(documents)}


@app.delete("/api/admin/knowledge/{source_title}")
def delete_knowledge_document(source_title: str) -> dict[str, Any]:
    cleaned = source_title.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="source_title tidak boleh kosong.")
    sb = get_supabase_client()
    try:
        sb.table("knowledge_chunks").delete().eq("source_title", cleaned).execute()
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal menghapus dokumen dari knowledge_chunks: {exc}",
        ) from exc
    return {"status": "deleted", "source_title": cleaned}


@app.get("/api/analytics/summary")
def analytics_summary() -> dict[str, Any]:
    sb = get_supabase_client()
    try:
        res = (
            sb.table("interaction_logs")
            .select("player_name, event_type, target_building_id, route_mode, query_text, created_at")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal membaca interaction_logs: {exc}",
        ) from exc

    rows: list[dict[str, Any]] = list(res.data or [])

    total_logs = len(rows)
    total_sara_questions = sum(1 for r in rows if r.get("event_type") == "sara_chat")
    total_route_searches = sum(1 for r in rows if r.get("event_type") == "route_search")

    building_counter: Counter[str] = Counter()
    route_counter: Counter[str] = Counter({"fastest": 0, "shaded": 0})
    recent_sara_questions: list[dict[str, Any]] = []

    for row in rows:
        b_id = row.get("target_building_id")
        if isinstance(b_id, str) and b_id.strip():
            building_counter[b_id] += 1

        mode = row.get("route_mode")
        if isinstance(mode, str) and mode in ("fastest", "shaded"):
            route_counter[mode] += 1

        if row.get("event_type") == "sara_chat" and len(recent_sara_questions) < 10:
            rec_id = b_id if isinstance(b_id, str) and b_id.strip() else None
            recent_sara_questions.append(
                {
                    "player_name": row.get("player_name") or "Mahasiswa Baru",
                    "query_text": row.get("query_text") or "",
                    "target_building_id": rec_id,
                    "building_name": BUILDINGS_CATALOG.get(rec_id, rec_id) if rec_id else None,
                    "created_at": row.get("created_at"),
                }
            )

    top_buildings = [
        {
            "building_id": b_id,
            "building_name": BUILDINGS_CATALOG.get(b_id, b_id),
            "count": count,
        }
        for b_id, count in building_counter.most_common(5)
    ]

    return {
        "total_logs": total_logs,
        "total_sara_questions": total_sara_questions,
        "total_route_searches": total_route_searches,
        "top_buildings": top_buildings,
        "route_mode_counts": {
            "fastest": route_counter["fastest"],
            "shaded": route_counter["shaded"],
        },
        "recent_sara_questions": recent_sara_questions,
    }
