import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { fetchLeaderboard, syncPlayerProfileRemote, type LeaderboardEntry } from '../utils/api';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LeaderboardModal({ isOpen, onClose }: LeaderboardModalProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playerName = useGameStore((state) => state.playerName);
  const level = useGameStore((state) => state.level);
  const xp = useGameStore((state) => state.xp);
  const points = useGameStore((state) => state.points);
  const completedQuestIds = useGameStore((state) => state.completedQuestIds);
  const earnedBadges = useGameStore((state) => state.earnedBadges);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Sinkronkan skor pemain terbaru sebelum mengambil peringkat.
      syncPlayerProfileRemote({
        player_name: playerName,
        level,
        xp,
        points,
        completed_quest_ids: completedQuestIds,
        earned_badges: earnedBadges,
      });
      const list = await fetchLeaderboard(10);
      setEntries(list);
    } catch {
      setError('Gagal memuat papan peringkat. Pastikan backend FastAPI aktif.');
    } finally {
      setLoading(false);
    }
  }, [playerName, level, xp, points, completedQuestIds, earnedBadges]);

  useEffect(() => {
    if (isOpen) {
      void loadBoard();
    }
  }, [isOpen, loadBoard]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Leaderboard Kampus Polindra"
      className="no-print animate-fade-in fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
    >
      <div className="animate-modal-pop flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-4 border-[#854d0e] bg-[#fffbeb] shadow-[0_8px_0_#2b180f,0_16px_32px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between border-b-2 border-[#854d0e] bg-[#4a2c1d] px-4 py-3 text-[#fef3c7]">
          <div className="flex items-center gap-2">
            <span className="text-lg">🏆</span>
            <div>
              <h2 className="text-sm font-black">Leaderboard Polindra</h2>
              <p className="text-[10px] text-[#fde68a]">Top 10 Skor Orientasi Mahasiswa</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Leaderboard"
            className="rounded-lg bg-[#6c3f26] px-2.5 py-1 text-xs font-black text-[#fef3c7] hover:bg-[#854d0e]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] font-bold text-[#78350f]">
              Skormu: <span className="text-[#4a2c1d]">{points} pts • {xp} XP</span>
            </p>
            <button
              type="button"
              onClick={() => void loadBoard()}
              className="rounded-lg border border-[#d97706] bg-white px-2.5 py-1 text-[10px] font-bold text-[#4a2c1d] hover:bg-[#fef3c7]"
            >
              ↻ Refresh
            </button>
          </div>

          {error && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-center text-xs font-medium text-amber-900">
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-6 text-center text-xs font-semibold text-[#78350f]">
              Memuat papan peringkat...
            </p>
          ) : entries.length === 0 && !error ? (
            <p className="rounded-xl border border-dashed border-[#d97706]/50 bg-[#fef3c7]/60 p-4 text-center text-xs text-[#78350f]">
              Belum ada pemain yang masuk leaderboard. Selesaikan misi atau ambil item kampus!
            </p>
          ) : (
            <ul className="space-y-2">
              {entries.map((entry) => {
                const isSelf = entry.player_name.toLowerCase() === playerName.toLowerCase();
                const medal =
                  entry.rank === 1
                    ? '🥇'
                    : entry.rank === 2
                      ? '🥈'
                      : entry.rank === 3
                        ? '🥉'
                        : `#${entry.rank}`;
                return (
                  <li
                    key={`${entry.rank}-${entry.player_name}`}
                    className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 ${
                      isSelf
                        ? 'border-[#f59e0b] bg-[#fef3c7]'
                        : 'border-[#d97706]/30 bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-7 text-center text-sm font-black text-[#4a2c1d]">
                        {medal}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#4a2c1d]">
                          {entry.player_name} {isSelf && '(Kamu)'}
                        </p>
                        <p className="text-[10px] font-semibold text-[#78350f]">
                          Lv.{entry.level} • {entry.completed_count}/5 Misi • 🏅 {entry.badge_count}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-black text-[#b45309]">{entry.points} pts</p>
                      <p className="text-[10px] font-semibold text-[#78350f]">{entry.xp} XP</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
