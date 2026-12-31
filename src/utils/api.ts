export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8000'
).replace(/\/+$/, '');

export interface SaraSource {
  source_title: string;
  building_id: string | null;
  similarity: number;
}

export interface SaraChatResponse {
  answer: string;
  recommended_building_id: string | null;
  recommended_building_name: string | null;
  sources: SaraSource[];
}

export interface InteractionLogPayload {
  player_name: string;
  event_type: string;
  target_building_id?: string | null;
  route_mode?: string | null;
  query_text?: string | null;
}

export interface BlockedSegmentRecord {
  segment_id: string;
  reason: string;
  is_active: boolean;
  updated_at?: string;
}

export interface BlockedSegmentsResponse {
  segments: BlockedSegmentRecord[];
  segment_ids: string[];
}

export interface KnowledgeDocumentSummary {
  source_title: string;
  building_id: string | null;
  building_name: string;
  chunk_count: number;
  preview: string;
  latest_created_at: string | null;
}

export interface AnalyticsSummaryResponse {
  total_logs: number;
  total_sara_questions: number;
  total_route_searches: number;
  top_buildings: Array<{
    building_id: string;
    building_name: string;
    count: number;
  }>;
  route_mode_counts: {
    fastest: number;
    shaded: number;
  };
  recent_sara_questions: Array<{
    player_name: string;
    query_text: string;
    target_building_id: string | null;
    building_name: string | null;
    created_at: string | null;
  }>;
}

export async function askSara(
  question: string,
  playerName: string,
): Promise<SaraChatResponse> {
  const response = await fetch(`${API_BASE_URL}/api/chat/sara`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, player_name: playerName }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return (await response.json()) as SaraChatResponse;
}

/**
 * Mengirim log analitik secara fire-and-forget agar tidak pernah memblokir gameplay offline.
 */
export function logGameEvent(payload: InteractionLogPayload): void {
  if (typeof fetch === 'undefined') return;
  fetch(`${API_BASE_URL}/api/logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Abaikan jika backend belum aktif atau offline.
  });
}

export async function fetchBlockedSegments(): Promise<BlockedSegmentsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/map/blocked-segments`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as BlockedSegmentsResponse;
}

export async function toggleBlockedSegmentRemote(
  segmentId: string,
  isActive: boolean,
  reason: string = 'Renovasi jalur kampus',
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/map/blocked-segments/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      segment_id: segmentId,
      reason,
      is_active: isActive,
    }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/api/admin/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return response.ok;
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummaryResponse> {
  const response = await fetch(`${API_BASE_URL}/api/analytics/summary`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as AnalyticsSummaryResponse;
}

export async function fetchKnowledgeDocuments(): Promise<{
  documents: KnowledgeDocumentSummary[];
  total_documents: number;
}> {
  const response = await fetch(`${API_BASE_URL}/api/admin/knowledge`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as {
    documents: KnowledgeDocumentSummary[];
    total_documents: number;
  };
}

export async function ingestKnowledgeDocument(payload: {
  source_title: string;
  building_id: string | null;
  content_text: string;
}): Promise<{ status: string; chunks_inserted: number }> {
  const response = await fetch(`${API_BASE_URL}/api/admin/ingest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as { status: string; chunks_inserted: number };
}

export async function deleteKnowledgeDocument(sourceTitle: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/knowledge/${encodeURIComponent(sourceTitle)}`,
    { method: 'DELETE' },
  );
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
}

export interface LeaderboardEntry {
  rank: number;
  player_name: string;
  level: number;
  xp: number;
  points: number;
  completed_count: number;
  badge_count: number;
  updated_at: string | null;
}

export function syncPlayerProfileRemote(payload: {
  player_name: string;
  level: number;
  xp: number;
  points: number;
  completed_quest_ids: string[];
  earned_badges: string[];
}): void {
  if (typeof fetch === 'undefined') return;
  fetch(`${API_BASE_URL}/api/profile/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Fallback aman jika backend belum aktif atau offline.
  });
}

export async function fetchLeaderboard(limit: number = 10): Promise<LeaderboardEntry[]> {
  const response = await fetch(`${API_BASE_URL}/api/leaderboard?limit=${limit}`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = (await response.json()) as { leaderboard: LeaderboardEntry[] };
  return data.leaderboard ?? [];
}
