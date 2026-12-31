import { useState } from 'react';
import { ORIENTATION_QUESTS } from '../data/quests';
import { useGameStore } from '../store/gameStore';
import {
  getAudioSettings,
  playClickSound,
  setBgmMuted,
  setBgmVolume,
  setSfxMuted,
  setSfxVolume,
} from '../utils/sound';

interface PauseMenuModalProps {
  onReturnHome: () => void;
}

export function PauseMenuModal({ onReturnHome }: PauseMenuModalProps) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings);

  const isPaused = useGameStore((state) => state.isPaused);
  const playerName = useGameStore((state) => state.playerName);
  const playerAvatar = useGameStore((state) => state.playerAvatar);
  const level = useGameStore((state) => state.level);
  const completedQuestIds = useGameStore((state) => state.completedQuestIds);
  const controlMode = useGameStore((state) => state.controlMode);
  const followPlayer = useGameStore((state) => state.followPlayer);

  const setIsPaused = useGameStore((state) => state.setIsPaused);
  const setControlMode = useGameStore((state) => state.setControlMode);
  const toggleFollowPlayer = useGameStore((state) => state.toggleFollowPlayer);
  const resetProgress = useGameStore((state) => state.resetProgress);

  if (!isPaused) return null;

  const handleResume = () => {
    playClickSound();
    setConfirmRestart(false);
    setIsPaused(false);
  };

  const handleRestart = () => {
    playClickSound();
    resetProgress();
    setConfirmRestart(false);
    setIsPaused(false);
  };

  const handleHome = () => {
    playClickSound();
    setConfirmRestart(false);
    setIsPaused(false);
    onReturnHome();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menu Jeda"
      className="no-print animate-fade-in fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
    >
      <div className="animate-modal-pop w-full max-w-xs rounded-3xl border-4 border-[#854d0e] bg-[#fffbeb] p-5 shadow-[0_8px_0_#2b180f,0_16px_32px_rgba(0,0,0,0.35)]">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#d97706] bg-[#fef3c7] px-3 py-0.5 text-[10px] font-black tracking-wider text-[#78350f] uppercase">
            ⏸ Dijeda
          </p>
          <h2 className="mt-1.5 text-lg font-black text-[#4a2c1d]">Permainan Dijeda</h2>
        </div>

        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-[#d97706]/50 bg-[#fef3c7] px-3 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#d97706] bg-white text-xl">
            {playerAvatar}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-black text-[#4a2c1d]">{playerName}</p>
            <p className="text-[10px] font-semibold text-[#78350f]">
              Lv.{level} • {completedQuestIds.length}/{ORIENTATION_QUESTS.length} Misi Selesai
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="space-y-1 rounded-xl border border-[#d97706]/30 bg-white px-3 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#4a2c1d]">Musik (BGM)</span>
              <button
                type="button"
                onClick={() => setAudio(setBgmMuted(!audio.bgmMuted))}
                className={`rounded-lg border-b-2 px-2.5 py-0.5 text-[10px] font-extrabold ${
                  audio.bgmMuted
                    ? 'border-slate-400 bg-slate-200 text-slate-600'
                    : 'border-[#047857] bg-[#10b981] text-white'
                }`}
              >
                {audio.bgmMuted ? '🔇 Mati' : '🎵 Aktif'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={audio.bgmMuted ? 0 : Math.round(audio.bgmVolume * 100)}
              onChange={(e) => setAudio(setBgmVolume(Number(e.target.value) / 100))}
              aria-label="Volume musik latar"
              className="w-full accent-[#b45309]"
            />
          </div>

          <div className="space-y-1 rounded-xl border border-[#d97706]/30 bg-white px-3 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#4a2c1d]">Efek Suara (SFX)</span>
              <button
                type="button"
                onClick={() => setAudio(setSfxMuted(!audio.sfxMuted))}
                className={`rounded-lg border-b-2 px-2.5 py-0.5 text-[10px] font-extrabold ${
                  audio.sfxMuted
                    ? 'border-slate-400 bg-slate-200 text-slate-600'
                    : 'border-[#047857] bg-[#10b981] text-white'
                }`}
              >
                {audio.sfxMuted ? '🔇 Mati' : '🔊 Aktif'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={audio.sfxMuted ? 0 : Math.round(audio.sfxVolume * 100)}
              onChange={(e) => setAudio(setSfxVolume(Number(e.target.value) / 100))}
              aria-label="Volume efek suara"
              className="w-full accent-[#b45309]"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#d97706]/30 bg-white px-3 py-1.5">
            <span className="text-[11px] font-bold text-[#4a2c1d]">Kontrol</span>
            <div className="flex overflow-hidden rounded-lg border border-[#d97706]">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setControlMode('virtual');
                }}
                className={`px-2 py-0.5 text-[10px] font-extrabold ${
                  controlMode === 'virtual'
                    ? 'bg-[#4a2c1d] text-[#fef3c7]'
                    : 'bg-white text-[#5c3d2e]'
                }`}
              >
                Virtual
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setControlMode('gps');
                }}
                className={`px-2 py-0.5 text-[10px] font-extrabold ${
                  controlMode === 'gps'
                    ? 'bg-[#059669] text-white'
                    : 'bg-white text-[#5c3d2e]'
                }`}
              >
                GPS
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#d97706]/30 bg-white px-3 py-1.5">
            <span className="text-[11px] font-bold text-[#4a2c1d]">Kamera</span>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                toggleFollowPlayer();
              }}
              className={`rounded-lg border-b-2 px-2.5 py-0.5 text-[10px] font-extrabold ${
                followPlayer
                  ? 'border-[#b45309] bg-[#facc15] text-[#451a03]'
                  : 'border-slate-400 bg-slate-200 text-slate-600'
              }`}
            >
              {followPlayer ? '🎯 Ikuti' : '✋ Bebas'}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleResume}
            className="w-full rounded-2xl border-2 border-[#b45309] border-b-4 bg-[#facc15] py-2.5 text-xs font-black text-[#451a03] transition-transform hover:bg-[#fde047] active:translate-y-0.5 active:border-b-2"
          >
            ▶ Lanjutkan Permainan
          </button>

          {!confirmRestart ? (
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setConfirmRestart(true);
              }}
              className="w-full rounded-2xl border-2 border-[#d97706] border-b-4 bg-[#fef3c7] py-2 text-xs font-extrabold text-[#4a2c1d] hover:bg-[#fde68a] active:translate-y-0.5 active:border-b-2"
            >
              🔄 Ulangi dari Awal
            </button>
          ) : (
            <div className="animate-panel-in rounded-xl border-2 border-red-300 bg-red-50 p-2 text-center">
              <p className="text-[10px] font-bold text-red-800">Reset semua progres & XP?</p>
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 rounded-lg border-b-2 border-red-700 bg-red-500 py-1 text-[11px] font-extrabold text-white"
                >
                  Ya, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestart(false)}
                  className="flex-1 rounded-lg border-b-2 border-slate-300 bg-white py-1 text-[11px] font-extrabold text-slate-700"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleHome}
            className="w-full rounded-2xl border-2 border-[#854d0e] border-b-4 bg-[#4a2c1d] py-2 text-xs font-extrabold text-[#fef3c7] hover:bg-[#5c3724] active:translate-y-0.5 active:border-b-2"
          >
            🏠 Kembali ke Menu Utama
          </button>
        </div>

        <p className="mt-2.5 text-center text-[10px] font-semibold text-[#78350f]">
          Tekan <kbd className="rounded bg-[#fef3c7] px-1 py-0.5 font-mono">Esc</kbd> atau{' '}
          <kbd className="rounded bg-[#fef3c7] px-1 py-0.5 font-mono">P</kbd> untuk lanjut
        </p>
      </div>
    </div>
  );
}
