import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useGameStore } from '../store/gameStore';
import type { BuildingFeature } from '../types/campus';
import {
  deleteKnowledgeDocument,
  fetchAnalyticsSummary,
  fetchBlockedSegments,
  fetchKnowledgeDocuments,
  ingestKnowledgeDocument,
  toggleBlockedSegmentRemote,
  verifyAdminPassword,
  type AnalyticsSummaryResponse,
  type BlockedSegmentRecord,
  type KnowledgeDocumentSummary,
} from '../utils/api';

type AdminTab = 'analytics' | 'knowledge' | 'roads';

interface AdminDashboardModalProps {
  isOpen: boolean;
  buildings: BuildingFeature[];
  onClose: () => void;
}

function formatShortTime(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export function AdminDashboardModal({ isOpen, buildings, onClose }: AdminDashboardModalProps) {
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<KnowledgeDocumentSummary[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docBuildingId, setDocBuildingId] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docStatus, setDocStatus] = useState<string | null>(null);
  const [docSubmitting, setDocSubmitting] = useState(false);
  const [confirmDeleteTitle, setConfirmDeleteTitle] = useState<string | null>(null);

  const [blockedSegments, setBlockedSegments] = useState<BlockedSegmentRecord[]>([]);
  const [roadsLoading, setRoadsLoading] = useState(false);
  const [newSegId, setNewSegId] = useState('path-seg-1');
  const [newSegReason, setNewSegReason] = useState('Perbaikan paving & drainase');
  const [roadStatus, setRoadStatus] = useState<string | null>(null);

  const setBlockedSegmentsFromServer = useGameStore((state) => state.setBlockedSegmentsFromServer);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const data = await fetchAnalyticsSummary();
      setAnalytics(data);
    } catch {
      setAnalyticsError('Gagal memuat analitik. Pastikan backend FastAPI aktif.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const loadDocuments = useCallback(async () => {
    setDocsLoading(true);
    try {
      const data = await fetchKnowledgeDocuments();
      setDocuments(data.documents);
    } catch {
      setDocStatus('Gagal memuat daftar dokumen dari server.');
    } finally {
      setDocsLoading(false);
    }
  }, []);

  const loadBlockedRoads = useCallback(async () => {
    setRoadsLoading(true);
    try {
      const data = await fetchBlockedSegments();
      setBlockedSegments(data.segments);
      setBlockedSegmentsFromServer(data.segments);
    } catch {
      setRoadStatus('Gagal membaca data jalur renovasi dari server.');
    } finally {
      setRoadsLoading(false);
    }
  }, [setBlockedSegmentsFromServer]);

  useEffect(() => {
    if (!isOpen || !authenticated) return;
    if (activeTab === 'analytics') void loadAnalytics();
    if (activeTab === 'knowledge') void loadDocuments();
    if (activeTab === 'roads') void loadBlockedRoads();
  }, [isOpen, authenticated, activeTab, loadAnalytics, loadDocuments, loadBlockedRoads]);

  if (!isOpen) return null;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const ok = await verifyAdminPassword(password);
      if (ok) {
        setAuthenticated(true);
        setPassword('');
      } else {
        setAuthError('PIN / Password admin salah.');
      }
    } catch {
      setAuthError('Server FastAPI belum terhubung.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleIngest = async (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || docContent.trim().length < 10) {
      setDocStatus('Judul wajib diisi dan isi dokumen minimal 10 karakter.');
      return;
    }
    setDocSubmitting(true);
    setDocStatus(null);
    try {
      const res = await ingestKnowledgeDocument({
        source_title: docTitle.trim(),
        building_id: docBuildingId || null,
        content_text: docContent.trim(),
      });
      setDocStatus(`Berhasil menambahkan ${res.chunks_inserted} chunk ke otak AI SARA!`);
      setDocTitle('');
      setDocBuildingId('');
      setDocContent('');
      await loadDocuments();
    } catch {
      setDocStatus('Gagal menyimpan dokumen baru. Cek log backend FastAPI.');
    } finally {
      setDocSubmitting(false);
    }
  };

  const handleDeleteDoc = async (title: string) => {
    try {
      await deleteKnowledgeDocument(title);
      setConfirmDeleteTitle(null);
      setDocStatus(`Dokumen "${title}" berhasil dihapus.`);
      await loadDocuments();
    } catch {
      setDocStatus('Gagal menghapus dokumen.');
    }
  };

  const handleBlockRoad = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSegId.trim()) return;
    setRoadStatus(null);
    try {
      await toggleBlockedSegmentRemote(newSegId.trim(), true, newSegReason.trim() || 'Renovasi jalur');
      setRoadStatus(`Jalur ${newSegId.trim()} berhasil ditutup.`);
      await loadBlockedRoads();
    } catch {
      setRoadStatus('Gagal memperbarui status jalur.');
    }
  };

  const handleReopenRoad = async (segmentId: string) => {
    setRoadStatus(null);
    try {
      await toggleBlockedSegmentRemote(segmentId, false, 'Jalur dibuka kembali');
      setRoadStatus(`Jalur ${segmentId} sudah dibuka kembali.`);
      await loadBlockedRoads();
    } catch {
      setRoadStatus('Gagal membuka kembali jalur.');
    }
  };

  const totalRouteMode =
    (analytics?.route_mode_counts.fastest ?? 0) + (analytics?.route_mode_counts.shaded ?? 0);
  const fastestPct =
    totalRouteMode > 0
      ? Math.round(((analytics?.route_mode_counts.fastest ?? 0) / totalRouteMode) * 100)
      : 0;
  const shadedPct = totalRouteMode > 0 ? 100 - fastestPct : 0;
  const maxBuildingCount = Math.max(
    1,
    ...(analytics?.top_buildings.map((b) => b.count) ?? [1]),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dashboard Admin Kampus Polindra"
      className="no-print animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="animate-modal-pop flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-base text-slate-950">
              🔒
            </span>
            <div>
              <h2 className="text-sm font-bold">Dashboard Admin Kampus Polindra</h2>
              <p className="text-[11px] text-slate-300">
                Analitik interaksi, Knowledge Base AI SARA & Manajemen Jalur Renovasi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Dashboard Admin"
            className="shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20"
          >
            Tutup ✕
          </button>
        </div>

        {/* Body */}
        {!authenticated ? (
          <form onSubmit={handleLogin} className="mx-auto my-10 w-full max-w-sm px-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-2xl">
              🛡️
            </div>
            <h3 className="text-base font-bold text-slate-900">Masuk Panel Admin</h3>
            <p className="mt-1 text-xs text-slate-500">
              Masukkan PIN atau password admin untuk membuka dashboard.
            </p>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password admin..."
              className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            />
            {authError && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading || !password.trim()}
              className="mt-3 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {authLoading ? 'Memverifikasi...' : 'Masuk Dashboard'}
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 pt-2">
              {(
                [
                  ['analytics', '📊 Analitik Kampus'],
                  ['knowledge', '🧠 Otak AI SARA'],
                  ['roads', '🚧 Jalur Renovasi'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`shrink-0 border-b-2 px-3.5 py-2.5 text-xs font-bold transition-colors ${
                    activeTab === tabKey
                      ? 'border-sky-600 text-sky-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {/* TAB 1: ANALITIK */}
              {activeTab === 'analytics' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Ringkasan Aktivitas</h3>
                    <button
                      type="button"
                      onClick={() => void loadAnalytics()}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      ↻ Refresh
                    </button>
                  </div>

                  {analyticsError && (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {analyticsError}
                    </p>
                  )}

                  {analyticsLoading && !analytics ? (
                    <p className="text-xs text-slate-500">Memuat data analitik...</p>
                  ) : (
                    analytics && (
                      <>
                        {/* KPI Cards */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Total Interaksi</p>
                            <p className="mt-1 text-2xl font-extrabold text-slate-900">
                              {analytics.total_logs}
                            </p>
                          </div>
                          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                            <p className="text-xs font-medium text-sky-700">Pertanyaan ke SARA</p>
                            <p className="mt-1 text-2xl font-extrabold text-sky-900">
                              {analytics.total_sara_questions}
                            </p>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                            <p className="text-xs font-medium text-emerald-700">Pencarian Rute A*</p>
                            <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                              {analytics.total_route_searches}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          {/* Bar chart Top Buildings */}
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <h4 className="text-xs font-bold text-slate-900">
                              Gedung Paling Sering Dicari
                            </h4>
                            {analytics.top_buildings.length === 0 ? (
                              <p className="mt-3 text-xs text-slate-400">Belum ada data pencarian.</p>
                            ) : (
                              <div className="mt-3 space-y-2.5">
                                {analytics.top_buildings.map((item) => (
                                  <div key={item.building_id}>
                                    <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                                      <span className="truncate">{item.building_name}</span>
                                      <span>{item.count}</span>
                                    </div>
                                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className="h-full rounded-full bg-sky-500"
                                        style={{
                                          width: `${Math.round((item.count / maxBuildingCount) * 100)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Perbandingan mode rute */}
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <h4 className="text-xs font-bold text-slate-900">
                              Preferensi Mode Rute A*
                            </h4>
                            <div className="mt-4 flex h-5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="bg-cyan-500 transition-all"
                                style={{ width: `${fastestPct}%` }}
                              />
                              <div
                                className="bg-emerald-500 transition-all"
                                style={{ width: `${shadedPct}%` }}
                              />
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                              <div className="rounded-lg bg-cyan-50 p-2.5">
                                <p className="font-semibold text-cyan-800">⚡ Tercepat</p>
                                <p className="mt-0.5 text-lg font-extrabold text-cyan-950">
                                  {fastestPct}%{' '}
                                  <span className="text-[11px] font-medium text-cyan-700">
                                    ({analytics.route_mode_counts.fastest})
                                  </span>
                                </p>
                              </div>
                              <div className="rounded-lg bg-emerald-50 p-2.5">
                                <p className="font-semibold text-emerald-800">🌳 Teduh</p>
                                <p className="mt-0.5 text-lg font-extrabold text-emerald-950">
                                  {shadedPct}%{' '}
                                  <span className="text-[11px] font-medium text-emerald-700">
                                    ({analytics.route_mode_counts.shaded})
                                  </span>
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Tabel 10 pertanyaan terbaru */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <h4 className="text-xs font-bold text-slate-900">
                            10 Pertanyaan Terbaru ke SARA
                          </h4>
                          {analytics.recent_sara_questions.length === 0 ? (
                            <p className="mt-3 text-xs text-slate-400">
                              Belum ada pertanyaan yang tercatat.
                            </p>
                          ) : (
                            <div className="mt-2.5 overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                                    <th className="py-2 pr-3 font-semibold">Pemain</th>
                                    <th className="py-2 pr-3 font-semibold">Pertanyaan</th>
                                    <th className="py-2 pr-3 font-semibold">Rekomendasi Gedung</th>
                                    <th className="py-2 font-semibold">Waktu</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {analytics.recent_sara_questions.map((row, idx) => (
                                    <tr key={idx}>
                                      <td className="py-2 pr-3 font-semibold whitespace-nowrap text-slate-800">
                                        {row.player_name}
                                      </td>
                                      <td className="py-2 pr-3 text-slate-600">{row.query_text}</td>
                                      <td className="py-2 pr-3 whitespace-nowrap text-sky-700">
                                        {row.building_name || '-'}
                                      </td>
                                      <td className="py-2 whitespace-nowrap text-[11px] text-slate-400">
                                        {formatShortTime(row.created_at)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    )
                  )}
                </div>
              )}

              {/* TAB 2: KNOWLEDGE BASE */}
              {activeTab === 'knowledge' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                  <form
                    onSubmit={handleIngest}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Tambah Dokumen / SOP</h3>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600">
                        Judul Dokumen
                      </label>
                      <input
                        type="text"
                        required
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder="Contoh: Jadwal Lab Jaringan 2026"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600">
                        Gedung Terkait
                      </label>
                      <select
                        value={docBuildingId}
                        onChange={(e) => setDocBuildingId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500"
                      >
                        <option value="">Umum (Seluruh Kampus)</option>
                        {buildings.map((b) => (
                          <option key={b.properties.id} value={b.properties.id}>
                            {b.properties.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600">
                        Isi Pengetahuan
                      </label>
                      <textarea
                        rows={5}
                        required
                        value={docContent}
                        onChange={(e) => setDocContent(e.target.value)}
                        placeholder="Tulis informasi layanan, jam buka, persyaratan, atau aturan..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-500"
                      />
                    </div>
                    {docStatus && (
                      <p className="rounded-lg bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-800">
                        {docStatus}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={docSubmitting}
                      className="w-full rounded-xl bg-sky-600 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      {docSubmitting ? 'Menyimpan & Membuat Embedding...' : 'Simpan ke Otak SARA'}
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Dokumen Tersimpan ({documents.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadDocuments()}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        ↻ Refresh
                      </button>
                    </div>

                    {docsLoading ? (
                      <p className="mt-3 text-xs text-slate-500">Memuat dokumen...</p>
                    ) : documents.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-400">Belum ada dokumen tersimpan.</p>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {documents.map((doc) => (
                          <li
                            key={`${doc.source_title}-${doc.building_id ?? 'all'}`}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900">
                                  {doc.source_title}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800">
                                    {doc.building_name}
                                  </span>
                                  <span className="rounded bg-slate-200 px-1.5 py-0.5 font-semibold text-slate-700">
                                    {doc.chunk_count} chunk
                                  </span>
                                </div>
                              </div>

                              {confirmDeleteTitle === doc.source_title ? (
                                <div className="flex shrink-0 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteDoc(doc.source_title)}
                                    className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTitle(null)}
                                    className="rounded bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTitle(doc.source_title)}
                                  className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                              {doc.preview}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: JALUR RENOVASI */}
              {activeTab === 'roads' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                  <form
                    onSubmit={handleBlockRoad}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Tutup Segmen Jalan</h3>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600">
                        ID Segmen Jalan
                      </label>
                      <input
                        type="text"
                        required
                        value={newSegId}
                        onChange={(e) => setNewSegId(e.target.value)}
                        placeholder="path-seg-1"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600">
                        Alasan Penutupan
                      </label>
                      <input
                        type="text"
                        value={newSegReason}
                        onChange={(e) => setNewSegReason(e.target.value)}
                        placeholder="Perbaikan paving / renovasi gedung"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-sky-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Tips: Kamu juga bisa langsung mengklik segmen jalan di peta lewat mode{' '}
                      <strong>Simulasi Tutup Jalur</strong> — perubahannya otomatis tersinkron ke
                      Supabase!
                    </p>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-red-600 py-2 text-xs font-bold text-white hover:bg-red-700"
                    >
                      🚧 Tutup Jalur Ini
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Jalur Sedang Ditutup ({blockedSegments.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadBlockedRoads()}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        ↻ Refresh
                      </button>
                    </div>

                    {roadStatus && (
                      <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800">
                        {roadStatus}
                      </p>
                    )}

                    {roadsLoading ? (
                      <p className="mt-3 text-xs text-slate-500">Memuat status jalur...</p>
                    ) : blockedSegments.length === 0 ? (
                      <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
                        Semua jalur kampus Polindra saat ini terbuka dan dapat dilewati.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {blockedSegments.map((seg) => (
                          <li
                            key={seg.segment_id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-bold text-red-900">
                                {seg.segment_id}
                              </p>
                              <p className="text-[11px] text-red-700">{seg.reason}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleReopenRoad(seg.segment_id)}
                              className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              Buka Kembali
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
