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
  startBgm,
} from '../utils/sound';

const AVATAR_OPTIONS = ['🧑‍🎓', '👩‍🎓', '👨‍💻', '👩‍🔬', '🧑‍🔧', '🌱'];

interface HomeScreenProps {
  onStartGame: () => void;
  onOpenAdmin: () => void;
  onOpenLeaderboard: () => void;
}

type HomeSubModal = 'profile' | 'settings' | null;

export function HomeScreen({ onStartGame, onOpenAdmin, onOpenLeaderboard }: HomeScreenProps) {
  const [subModal, setSubModal] = useState<HomeSubModal>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings);

  const playerName = useGameStore((state) => state.playerName);
  const playerAvatar = useGameStore((state) => state.playerAvatar);
  const level = useGameStore((state) => state.level);
  const xp = useGameStore((state) => state.xp);
  const points = useGameStore((state) => state.points);
  const earnedBadges = useGameStore((state) => state.earnedBadges);
  const completedQuestIds = useGameStore((state) => state.completedQuestIds);
  const controlMode = useGameStore((state) => state.controlMode);
  const followPlayer = useGameStore((state) => state.followPlayer);

  const setPlayerName = useGameStore((state) => state.setPlayerName);
  const setPlayerAvatar = useGameStore((state) => state.setPlayerAvatar);
  const setControlMode = useGameStore((state) => state.setControlMode);
  const toggleFollowPlayer = useGameStore((state) => state.toggleFollowPlayer);
  const openCertificateModal = useGameStore((state) => state.openCertificateModal);
  const resetProgress = useGameStore((state) => state.resetProgress);

  const hasProgress = completedQuestIds.length > 0 || xp > 0;
  const allCompleted = completedQuestIds.length >= ORIENTATION_QUESTS.length;

  const handlePlay = () => {
    startBgm();
    playClickSound();
    onStartGame();
  };

  const handleNewGame = () => {
    playClickSound();
    resetProgress();
    setConfirmReset(false);
    startBgm();
    onStartGame();
  };

  return (
    <div className="no-print animate-fade-in fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-[#1e3a8a]/35 via-[#4a2c1d]/30 to-[#1f3f1d]/55 p-4 backdrop-blur-[2px]">
      <div className="animate-modal-pop flex w-full max-w-sm flex-col items-center">
        {/* Emblem Judul Game */}
        <div className="animate-title-float mb-5 text-center">
          <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#facc15] bg-[#1e3a8a] px-3.5 py-1 text-[10px] font-black tracking-[0.16em] text-[#fef3c7] uppercase shadow-md">
            <span>🏫</span> Politeknik Negeri Indramayu
          </div>
          <h1
            className="text-3xl font-black tracking-tight text-[#fffbeb] sm:text-4xl"
            style={{
              textShadow: '0 4px 0 #4a2c1d, 0 8px 18px rgba(0,0,0,0.45)',
            }}
          >
            Polindra
            <span className="block text-[#fde047]">Campus Quest</span>
          </h1>
          <p
            className="mt-1.5 text-xs font-bold text-[#fef3c7]"
            style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}
          >
            Petualangan Orientasi Mahasiswa Baru
          </p>
        </div>

        {/* Kartu Menu Kayu & Perkamen */}
        <div className="w-full rounded-3xl border-4 border-[#854d0e] bg-[#fffbeb]/95 p-4 shadow-[0_8px_0_#2b180f,0_16px_32px_rgba(0,0,0,0.35)]">
          {/* Ringkasan Singkat Pemain */}
          <div className="mb-3.5 flex items-center gap-3 rounded-2xl border-2 border-[#d97706]/50 bg-[#fef3c7] px-3 py-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#d97706] bg-white text-2xl shadow-sm">
              {playerAvatar}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-black text-[#4a2c1d]">{playerName}</p>
                <span className="rounded bg-[#facc15] px-1.5 py-0.2 text-[10px] font-black text-[#451a03]">
                  Lv.{level}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-[#78350f]">
                {completedQuestIds.length}/{ORIENTATION_QUESTS.length} Misi • {xp} XP • {points} pts
              </p>
            </div>
          </div>

          {/* Tombol Utama */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handlePlay}
              className="animate-cta-pulse w-full rounded-2xl border-2 border-[#b45309] border-b-[5px] bg-[#facc15] px-4 py-3 text-sm font-black text-[#451a03] transition-transform hover:scale-[1.02] hover:bg-[#fde047] active:translate-y-0.5 active:border-b-2"
            >
              {hasProgress ? '▶ Lanjutkan Petualangan' : '▶ Mulai Orientasi'}
            </button>

            {hasProgress && !confirmReset && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setConfirmReset(true);
                }}
                className="w-full rounded-2xl border-2 border-[#d97706] border-b-4 bg-[#fef3c7] px-4 py-2 text-xs font-extrabold text-[#4a2c1d] transition-transform hover:bg-[#fde68a] active:translate-y-0.5 active:border-b-2"
              >
                🔄 Mulai Baru
              </button>
            )}

            {confirmReset && (
              <div className="animate-panel-in rounded-2xl border-2 border-red-300 bg-red-50 p-2.5 text-center">
                <p className="text-[11px] font-bold text-red-800">
                  Reset seluruh progres misi & XP?
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={handleNewGame}
                    className="flex-1 rounded-xl border-b-4 border-red-700 bg-red-500 py-1.5 text-xs font-extrabold text-white active:translate-y-0.5 active:border-b-2"
                  >
                    Ya, Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 rounded-xl border-b-4 border-slate-300 bg-white py-1.5 text-xs font-extrabold text-slate-700 active:translate-y-0.5 active:border-b-2"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSubModal('profile');
                }}
                className="rounded-2xl border-2 border-[#854d0e] border-b-4 bg-[#4a2c1d] px-2 py-2 text-[11px] font-extrabold text-[#fef3c7] transition-transform hover:bg-[#5c3724] active:translate-y-0.5 active:border-b-2"
              >
                🧑‍🎓 Profil
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onOpenLeaderboard();
                }}
                className="rounded-2xl border-2 border-[#854d0e] border-b-4 bg-[#4a2c1d] px-2 py-2 text-[11px] font-extrabold text-[#fef3c7] transition-transform hover:bg-[#5c3724] active:translate-y-0.5 active:border-b-2"
              >
                🏆 Rank
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSubModal('settings');
                }}
                className="rounded-2xl border-2 border-[#854d0e] border-b-4 bg-[#4a2c1d] px-2 py-2 text-[11px] font-extrabold text-[#fef3c7] transition-transform hover:bg-[#5c3724] active:translate-y-0.5 active:border-b-2"
              >
                ⚙️ Setelan
              </button>
            </div>

            {allCompleted && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  openCertificateModal();
                }}
                className="w-full rounded-2xl border-2 border-[#047857] border-b-4 bg-[#10b981] px-4 py-2 text-xs font-extrabold text-white transition-transform hover:bg-[#059669] active:translate-y-0.5 active:border-b-2"
              >
                🏆 Lihat Sertifikat Digital
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3 text-[10px] font-bold text-[#fef3c7]/90">
          <span>Gunakan WASD / D-Pad • Sentuh layar untuk jalan</span>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              onOpenAdmin();
            }}
            className="rounded-full border border-[#fef3c7]/40 bg-[#4a2c1d]/70 px-2 py-0.5 text-[10px] font-bold text-[#fde68a] hover:bg-[#4a2c1d]"
          >
            🔒 Admin
          </button>
        </div>
      </div>

      {/* Sub-Modal Profil */}
      {subModal === 'profile' && (
        <div className="animate-fade-in fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-modal-pop w-full max-w-sm rounded-3xl border-4 border-[#854d0e] bg-[#fffbeb] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#4a2c1d]">🧑‍🎓 Profil Mahasiswa</h2>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="rounded-lg px-2 py-1 text-xs font-black text-[#78350f] hover:bg-[#fef3c7]"
              >
                ✕
              </button>
            </div>

            <div className="mt-3">
              <label className="text-[11px] font-bold text-[#78350f]">Nama Pemain</label>
              <input
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="mt-1 w-full rounded-xl border-2 border-[#d97706] bg-white px-3 py-2 text-xs font-bold text-[#4a2c1d] outline-none"
              />
            </div>

            <div className="mt-3">
              <p className="text-[11px] font-bold text-[#78350f]">Pilih Avatar</p>
              <div className="mt-1.5 grid grid-cols-6 gap-1.5">
                {AVATAR_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setPlayerAvatar(emoji);
                    }}
                    className={`flex h-11 items-center justify-center rounded-xl border-2 text-xl transition-transform hover:scale-105 ${
                      playerAvatar === emoji
                        ? 'border-[#b45309] bg-[#fde047] shadow-sm'
                        : 'border-[#d6c29f] bg-white hover:bg-[#fef3c7]'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-bold text-[#78350f]">
                Lencana Terkumpul ({earnedBadges.length}/{ORIENTATION_QUESTS.length})
              </p>
              {earnedBadges.length === 0 ? (
                <p className="mt-1 rounded-xl border border-dashed border-[#d97706]/50 bg-[#fef3c7]/60 p-2.5 text-center text-[11px] text-[#78350f]">
                  Belum ada lencana. Selesaikan misi orientasi untuk mengumpulkannya!
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {earnedBadges.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-full border border-[#d97706] bg-[#fef3c7] px-2.5 py-0.5 text-[10px] font-bold text-[#4a2c1d]"
                    >
                      🏅 {badge}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSubModal(null);
              }}
              className="mt-4 w-full rounded-xl border-b-4 border-[#2b180f] bg-[#4a2c1d] py-2 text-xs font-extrabold text-[#fef3c7] active:translate-y-0.5 active:border-b-2"
            >
              Simpan & Tutup
            </button>
          </div>
        </div>
      )}

      {/* Sub-Modal Pengaturan */}
      {subModal === 'settings' && (
        <div className="animate-fade-in fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="animate-modal-pop w-full max-w-sm rounded-3xl border-4 border-[#854d0e] bg-[#fffbeb] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#4a2c1d]">⚙️ Pengaturan</h2>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="rounded-lg px-2 py-1 text-xs font-black text-[#78350f] hover:bg-[#fef3c7]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="space-y-1.5 rounded-xl border border-[#d97706]/40 bg-[#fef3c7]/70 px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4a2c1d]">Musik Latar (BGM)</span>
                  <button
                    type="button"
                    onClick={() => setAudio(setBgmMuted(!audio.bgmMuted))}
                    className={`rounded-lg border-b-2 px-2.5 py-0.5 text-[11px] font-extrabold ${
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

              <div className="space-y-1.5 rounded-xl border border-[#d97706]/40 bg-[#fef3c7]/70 px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4a2c1d]">Efek Suara (SFX)</span>
                  <button
                    type="button"
                    onClick={() => setAudio(setSfxMuted(!audio.sfxMuted))}
                    className={`rounded-lg border-b-2 px-2.5 py-0.5 text-[11px] font-extrabold ${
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

              <div className="flex items-center justify-between rounded-xl border border-[#d97706]/40 bg-[#fef3c7]/70 px-3 py-2.5">
                <span className="text-xs font-bold text-[#4a2c1d]">Mode Pergerakan</span>
                <div className="flex overflow-hidden rounded-lg border border-[#d97706]">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setControlMode('virtual');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-extrabold ${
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
                    className={`px-2.5 py-1 text-[11px] font-extrabold ${
                      controlMode === 'gps'
                        ? 'bg-[#059669] text-white'
                        : 'bg-white text-[#5c3d2e]'
                    }`}
                  >
                    GPS
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#d97706]/40 bg-[#fef3c7]/70 px-3 py-2.5">
                <span className="text-xs font-bold text-[#4a2c1d]">Kamera Ikuti Karakter</span>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    toggleFollowPlayer();
                  }}
                  className={`rounded-lg border-b-2 px-3 py-1 text-xs font-extrabold ${
                    followPlayer
                      ? 'border-[#b45309] bg-[#facc15] text-[#451a03]'
                      : 'border-slate-400 bg-slate-200 text-slate-600'
                  }`}
                >
                  {followPlayer ? 'Aktif' : 'Bebas'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSubModal(null);
              }}
              className="mt-4 w-full rounded-xl border-b-4 border-[#2b180f] bg-[#4a2c1d] py-2 text-xs font-extrabold text-[#fef3c7] active:translate-y-0.5 active:border-b-2"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
