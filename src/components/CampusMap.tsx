import { useCallback, useEffect, useState } from 'react';
import { getQuestById } from '../data/quests';
import { useCozyCanvasMap } from '../hooks/useCozyCanvasMap';
import { usePlayerMovement } from '../hooks/usePlayerMovement';
import { useGameStore } from '../store/gameStore';
import type { BuildingProperties } from '../types/campus';
import { fetchBlockedSegments } from '../utils/api';
import {
  isAudioMuted,
  playClickSound,
  startBgm,
  stopBgm,
  toggleAudioMute,
} from '../utils/sound';
import { AdminDashboardModal } from './AdminDashboardModal';
import { BuildingInfoCard } from './BuildingInfoCard';
import { CertificateModal } from './CertificateModal';
import { DPadControls } from './DPadControls';
import {
  IconHand,
  IconHome,
  IconLock,
  IconMinus,
  IconMoon,
  IconPause,
  IconPlus,
  IconSun,
  IconSunset,
  IconTarget,
  IconTrophy,
  IconVolume,
  IconVolumeOff,
} from './GameIcons';
import { HomeScreen } from './HomeScreen';
import { LeaderboardModal } from './LeaderboardModal';
import { MiniMap } from './MiniMap';
import { NavigationPanel } from './NavigationPanel';
import { PauseMenuModal } from './PauseMenuModal';
import { PlayerProfilePill } from './PlayerProfilePill';
import { QuestDialogModal } from './QuestDialogModal';
import { QuestTrackerPanel } from './QuestTrackerPanel';
import { SaraChatWidget } from './SaraChatWidget';

const IS_DESKTOP_INIT = () => typeof window !== 'undefined' && window.innerWidth >= 1024;

export function CampusMap() {
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingProperties | null>(null);
  const [navOpen, setNavOpen] = useState(IS_DESKTOP_INIT);
  const [questOpen, setQuestOpen] = useState(IS_DESKTOP_INIT);
  const [showHome, setShowHome] = useState(true);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted);

  const setBlockedSegmentsFromServer = useGameStore((state) => state.setBlockedSegmentsFromServer);
  const timeOfDay = useGameStore((state) => state.timeOfDay);
  const cycleTimeOfDay = useGameStore((state) => state.cycleTimeOfDay);
  const lastCollectedNotice = useGameStore((state) => state.lastCollectedNotice);
  const clearCollectedNotice = useGameStore((state) => state.clearCollectedNotice);
  const startOrientationTimer = useGameStore((state) => state.startOrientationTimer);

  useEffect(() => {
    if (!lastCollectedNotice) return;
    const t = window.setTimeout(clearCollectedNotice, 2600);
    return () => window.clearTimeout(t);
  }, [lastCollectedNotice, clearCollectedNotice]);

  // Sinkronkan jalur yang sedang ditutup/renovasi dari Supabase saat aplikasi dibuka.
  useEffect(() => {
    fetchBlockedSegments()
      .then((res) => {
        setBlockedSegmentsFromServer(res.segments);
      })
      .catch(() => {
        // Fallback aman jika backend belum dinyalakan.
      });
  }, [setBlockedSegmentsFromServer]);

  // Mulai musik latar santai pada interaksi pertama (aturan autoplay browser).
  useEffect(() => {
    const unlockAudio = () => {
      startBgm();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      stopBgm();
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted(toggleAudioMute());
  }, []);

  const controlMode = useGameStore((state) => state.controlMode);
  const followPlayer = useGameStore((state) => state.followPlayer);
  const nearbyBuilding = useGameStore((state) => state.nearbyBuilding);
  const gpsError = useGameStore((state) => state.gpsError);
  const activeQuestId = useGameStore((state) => state.activeQuestId);
  const activeQuestModalId = useGameStore((state) => state.activeQuestModalId);
  const showCertificateModal = useGameStore((state) => state.showCertificateModal);
  const isPaused = useGameStore((state) => state.isPaused);
  const setControlMode = useGameStore((state) => state.setControlMode);
  const toggleFollowPlayer = useGameStore((state) => state.toggleFollowPlayer);
  const openQuestModal = useGameStore((state) => state.openQuestModal);
  const togglePaused = useGameStore((state) => state.togglePaused);
  const setIsPaused = useGameStore((state) => state.setIsPaused);

  const activeQuest = getQuestById(activeQuestId);
  const isNearActiveQuest = Boolean(
    activeQuest && nearbyBuilding && nearbyBuilding.properties.id === activeQuest.targetBuildingId,
  );

  // Pada layar HP/tablet, buka satu panel saja agar Navigasi & Quest tidak saling menumpuk.
  const handleToggleNav = useCallback(() => {
    setNavOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1024) setQuestOpen(false);
      return next;
    });
  }, []);

  const handleToggleQuest = useCallback(() => {
    setQuestOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1024) setNavOpen(false);
      return next;
    });
  }, []);

  const handleSelectBuilding = useCallback((building: BuildingProperties | null) => {
    setSelectedBuilding(building);
  }, []);

  const {
    canvasRef,
    buildings,
    buildingsRef,
    pathSegmentsRef,
    projectionRef,
    cameraRef,
    error,
    zoomIn,
    zoomOut,
    clearSelectedBuilding,
    selectBuildingFeature,
    getBearing,
  } = useCozyCanvasMap({
    onSelectBuilding: handleSelectBuilding,
  });

  const { setVirtualDirection } = usePlayerMovement({
    buildingsRef,
    getBearing,
  });

  const handleInteractNearby = useCallback(() => {
    if (!nearbyBuilding) return;
    playClickSound();
    if (isNearActiveQuest && activeQuest) {
      openQuestModal(activeQuest.id);
    } else {
      selectBuildingFeature(nearbyBuilding);
    }
  }, [nearbyBuilding, isNearActiveQuest, activeQuest, openQuestModal, selectBuildingFeature]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if ((key === 'escape' || key === 'p') && !showHome && !activeQuestModalId && !showCertificateModal) {
        e.preventDefault();
        playClickSound();
        togglePaused();
        return;
      }

      if (
        key === 'e' &&
        !showHome &&
        !isPaused &&
        nearbyBuilding &&
        !activeQuestModalId &&
        !showCertificateModal
      ) {
        e.preventDefault();
        handleInteractNearby();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showHome, isPaused, nearbyBuilding, activeQuestModalId, showCertificateModal, handleInteractNearby, togglePaused]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#89cf77]">
      <canvas
        ref={canvasRef}
        className="no-print block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        aria-label="Peta 2D Cozy Kampus Polindra"
      />

      {showHome ? (
        <HomeScreen
          onStartGame={() => {
            startOrientationTimer();
            setShowHome(false);
          }}
          onOpenAdmin={() => setShowAdmin(true)}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
        />
      ) : (
        <>
          <header className="no-print rpg-wood animate-panel-in pointer-events-auto fixed top-3.5 left-4 z-10 hidden w-60 items-center justify-between gap-2 rounded-xl px-3 py-2 lg:flex">
            <div className="min-w-0">
              <h1 className="truncate text-xs font-bold tracking-wide text-[#f8efda] uppercase">
                Polindra Quest
              </h1>
              <p className="truncate text-[10px] text-[#dfcba3]">
                {controlMode === 'virtual' ? 'Orientasi Kampus' : 'Mode GPS Aktif'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setShowAdmin(true);
                }}
                title="Dashboard Admin Kampus"
                aria-label="Buka Dashboard Admin"
                className="rpg-btn-icon p-1.5"
              >
                <IconLock className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  togglePaused();
                }}
                title="Jeda Permainan (Esc / P)"
                aria-label="Jeda Permainan"
                className="rpg-btn-icon p-1.5"
              >
                <IconPause className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setIsPaused(false);
                  setShowHome(true);
                }}
                title="Kembali ke Menu Utama"
                aria-label="Kembali ke Menu Utama"
                className="rpg-btn-icon p-1.5"
              >
                <IconHome className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          <PlayerProfilePill />

          <div className="no-print">
            <NavigationPanel buildings={buildings} isOpen={navOpen} onToggle={handleToggleNav} />
          </div>

          <QuestTrackerPanel isOpen={questOpen} onToggle={handleToggleQuest} />

          <SaraChatWidget />

          {!selectedBuilding && (
            <MiniMap
              buildingsRef={buildingsRef}
              pathSegmentsRef={pathSegmentsRef}
              projectionRef={projectionRef}
              cameraRef={cameraRef}
            />
          )}

          {/* Dock kontrol bawah-kiri (mobile) / kanan-atas (desktop) — rapi, bebas emoji berlebihan */}
          <div className="no-print fixed bottom-4 left-3 z-10 flex max-w-[calc(100vw-160px)] flex-col items-start gap-1.5 lg:top-3.5 lg:right-4 lg:bottom-auto lg:left-auto lg:max-w-none lg:flex-row lg:items-center lg:gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {nearbyBuilding && !activeQuestModalId && !showCertificateModal && (
                <button
                  type="button"
                  onClick={handleInteractNearby}
                  aria-label={isNearActiveQuest ? 'Mulai Quest' : 'Interaksi dengan gedung'}
                  className={`animate-panel-in flex h-8 items-center gap-1.5 rounded-lg border-2 px-2.5 text-[11px] font-bold shadow-sm transition-transform active:translate-y-px lg:hidden ${
                    isNearActiveQuest
                      ? 'border-[#9d6f2a] bg-[#d49a3a] text-[#2c1b0e]'
                      : 'border-[#1e3859] bg-[#2c4f7c] text-[#f7efde]'
                  }`}
                >
                  <span className="rounded bg-black/15 px-1 font-mono text-[10px]">E</span>
                  <span className="max-w-[78px] truncate">
                    {isNearActiveQuest ? 'Quest' : 'Detail'}
                  </span>
                </button>
              )}

              <div
                role="group"
                aria-label="Mode pergerakan avatar"
                className="rpg-paper flex rounded-lg p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setControlMode('virtual')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase transition-colors lg:px-2.5 lg:py-1 ${
                    controlMode === 'virtual'
                      ? 'bg-[#3d2a1e] text-[#f4e8cf]'
                      : 'text-[#6e5034] hover:bg-[#ede1c8]'
                  }`}
                >
                  Virtual
                </button>
                <button
                  type="button"
                  onClick={() => setControlMode('gps')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase transition-colors lg:px-2.5 lg:py-1 ${
                    controlMode === 'gps'
                      ? 'bg-[#4e7d4b] text-[#f7efde]'
                      : 'text-[#6e5034] hover:bg-[#ede1c8]'
                  }`}
                >
                  GPS
                </button>
              </div>

              <button
                type="button"
                onClick={toggleFollowPlayer}
                title="Kunci kamera mengikuti avatar"
                className={`inline-flex items-center gap-1 rounded-lg border-2 px-2 py-1 text-[10px] font-bold tracking-wide whitespace-nowrap uppercase shadow-sm transition-colors lg:px-2.5 ${
                  followPlayer
                    ? 'border-[#9d6f2a] bg-[#d49a3a] text-[#2c1b0e]'
                    : 'border-[#9f7d55] bg-[#f7efde]/95 text-[#5a3e26] hover:bg-[#ede1c8]'
                }`}
              >
                {followPlayer ? (
                  <IconTarget className="h-3.5 w-3.5" />
                ) : (
                  <IconHand className="h-3.5 w-3.5" />
                )}
                <span>{followPlayer ? 'Ikuti' : 'Bebas'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="rpg-paper flex overflow-hidden rounded-lg">
                <button
                  type="button"
                  onClick={zoomOut}
                  aria-label="Perkecil peta"
                  className="inline-flex items-center justify-center px-2 py-1 text-[#3b281c] hover:bg-[#ede1c8]"
                >
                  <IconMinus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={zoomIn}
                  aria-label="Perbesar peta"
                  className="inline-flex items-center justify-center border-l border-[#c9ae86] px-2 py-1 text-[#3b281c] hover:bg-[#ede1c8]"
                >
                  <IconPlus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="rpg-wood flex items-center gap-0.5 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    cycleTimeOfDay();
                  }}
                  aria-label="Ubah waktu siang sore malam"
                  title="Ubah waktu kampus"
                  className="rpg-btn-icon p-1.5"
                >
                  {timeOfDay === 'morning' ? (
                    <IconSun className="h-3.5 w-3.5 text-[#e6c278]" />
                  ) : timeOfDay === 'afternoon' ? (
                    <IconSunset className="h-3.5 w-3.5 text-[#e09153]" />
                  ) : (
                    <IconMoon className="h-3.5 w-3.5 text-[#b8c7e0]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setShowLeaderboard(true);
                  }}
                  aria-label="Buka Leaderboard"
                  title="Leaderboard"
                  className="rpg-btn-icon p-1.5"
                >
                  <IconTrophy className="h-3.5 w-3.5 text-[#d49a3a]" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Nyalakan musik dan efek suara' : 'Matikan musik dan efek suara'}
                  title={muted ? 'Nyalakan audio' : 'Matikan audio'}
                  className="rpg-btn-icon p-1.5"
                >
                  {muted ? (
                    <IconVolumeOff className="h-3.5 w-3.5 text-[#c99b88]" />
                  ) : (
                    <IconVolume className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setShowAdmin(true);
                  }}
                  aria-label="Dashboard Admin"
                  title="Dashboard Admin"
                  className="rpg-btn-icon p-1.5 lg:hidden"
                >
                  <IconLock className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    togglePaused();
                  }}
                  aria-label="Jeda Permainan"
                  title="Jeda"
                  className="rpg-btn-icon p-1.5 lg:hidden"
                >
                  <IconPause className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setIsPaused(false);
                    setShowHome(true);
                  }}
                  aria-label="Menu Utama"
                  title="Menu Utama"
                  className="rpg-btn-icon p-1.5 lg:hidden"
                >
                  <IconHome className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {controlMode === 'virtual' && (
            <div className="no-print animate-panel-in">
              <DPadControls onDirectionChange={setVirtualDirection} />
            </div>
          )}

          {(error || gpsError) && (
            <div
              role="alert"
              className="no-print animate-panel-in fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-xl border-2 border-amber-400 bg-amber-50/95 px-4 py-2 text-xs font-semibold text-amber-900 shadow-md lg:bottom-4"
            >
              {error ?? gpsError}
            </div>
          )}

          {nearbyBuilding && !selectedBuilding && !activeQuestModalId && !showCertificateModal && (
            <button
              type="button"
              onClick={handleInteractNearby}
              className={`no-print animate-panel-in fixed bottom-6 left-1/2 z-10 hidden -translate-x-1/2 cursor-pointer rounded-lg border-2 px-4 py-2 text-xs font-bold whitespace-nowrap shadow-md transition-transform active:translate-y-px lg:block ${
                isNearActiveQuest
                  ? 'border-[#9d6f2a] bg-[#d49a3a] text-[#2c1b0e]'
                  : 'border-[#6b4b33] bg-[#3d2a1e] text-[#f4e8cf]'
              }`}
            >
              <kbd className="mr-1.5 rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px]">E</kbd>
              {isNearActiveQuest ? 'Mulai Quest di ' : 'Buka '}
              {nearbyBuilding.properties.name}
            </button>
          )}

          {selectedBuilding && !activeQuestModalId && (
            <div className="no-print">
              <BuildingInfoCard building={selectedBuilding} onClose={clearSelectedBuilding} />
            </div>
          )}

          {lastCollectedNotice && (
            <div
              role="status"
              className="no-print animate-modal-pop fixed top-[74px] left-1/2 z-30 -translate-x-1/2 rounded-full border-2 border-[#b45309] bg-[#facc15] px-4 py-1.5 text-xs font-black whitespace-nowrap text-[#451a03] shadow-lg"
            >
              {lastCollectedNotice}
            </div>
          )}

          <QuestDialogModal />
          <PauseMenuModal onReturnHome={() => setShowHome(true)} />
        </>
      )}

      <CertificateModal />
      <LeaderboardModal isOpen={showLeaderboard} onClose={() => setShowLeaderboard(false)} />
      <AdminDashboardModal
        isOpen={showAdmin}
        buildings={buildings}
        onClose={() => setShowAdmin(false)}
      />
    </div>
  );
}
