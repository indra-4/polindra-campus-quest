import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { playCertificateSound } from '../utils/sound';

export function CertificateModal() {
  const showCertificateModal = useGameStore((state) => state.showCertificateModal);
  const playerName = useGameStore((state) => state.playerName);
  const level = useGameStore((state) => state.level);
  const xp = useGameStore((state) => state.xp);
  const points = useGameStore((state) => state.points);
  const earnedBadges = useGameStore((state) => state.earnedBadges);
  const completedAt = useGameStore((state) => state.completedAt);
  const runDurationSeconds = useGameStore((state) => state.runDurationSeconds);
  const closeCertificateModal = useGameStore((state) => state.closeCertificateModal);
  const resetProgress = useGameStore((state) => state.resetProgress);

  useEffect(() => {
    if (showCertificateModal) {
      playCertificateSound();
    }
  }, [showCertificateModal]);

  if (!showCertificateModal) return null;

  const formattedDate = completedAt
    ? new Date(completedAt).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sertifikat Orientasi Digital Polindra"
      className="animate-fade-in fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        id="orientation-certificate"
        className="animate-modal-pop w-full max-w-xl overflow-hidden rounded-2xl border-4 border-double border-amber-400 bg-white p-6 text-center shadow-2xl"
      >
        <p className="text-[11px] font-bold tracking-[0.2em] text-sky-700 uppercase">
          Politeknik Negeri Indramayu
        </p>
        <h2 className="mt-1.5 text-xl font-extrabold text-slate-900">
          Sertifikat Orientasi Digital Polindra
        </h2>
        <div className="mx-auto my-3 h-0.5 w-24 bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400" />

        <p className="text-xs text-slate-500">Diberikan dengan bangga kepada:</p>
        <p className="mt-1 text-2xl font-black text-slate-900">{playerName}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Telah menyelesaikan seluruh misi eksplorasi kampus 3D <strong>Polindra Campus Quest</strong>{' '}
          pada tanggal {formattedDate}.
        </p>

        <div className="mt-4 flex justify-center gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2">
            <p className="text-[10px] font-semibold text-slate-500">Level</p>
            <p className="text-sm font-extrabold text-slate-900">Lv.{level}</p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2">
            <p className="text-[10px] font-semibold text-sky-700">Total XP</p>
            <p className="text-sm font-extrabold text-sky-900">{xp} XP</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2">
            <p className="text-[10px] font-semibold text-amber-700">Total Poin</p>
            <p className="text-sm font-extrabold text-amber-900">{points} pts</p>
          </div>
          {runDurationSeconds !== null && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2">
              <p className="text-[10px] font-semibold text-emerald-700">Durasi</p>
              <p className="text-sm font-extrabold text-emerald-900">
                {Math.floor(runDurationSeconds / 60)}m {runDurationSeconds % 60}d
              </p>
            </div>
          )}
        </div>

        <div className="mt-4">
          <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
            Lencana yang Diraih ({earnedBadges.length})
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {earnedBadges.map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900"
              >
                🏅 {badge}
              </span>
            ))}
          </div>
        </div>

        <div className="no-print mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700"
          >
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={resetProgress}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
          >
            Main Ulang
          </button>
          <button
            type="button"
            onClick={closeCertificateModal}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
