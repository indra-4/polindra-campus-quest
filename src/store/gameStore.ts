import { create } from 'zustand';
import { CAMPUS_COLLECTIBLES } from '../data/collectibles';
import { ORIENTATION_QUESTS } from '../data/quests';
import type { BuildingFeature, RouteMode, RouteResult } from '../types/campus';
import {
  logGameEvent,
  syncPlayerProfileRemote,
  toggleBlockedSegmentRemote,
} from '../utils/api';
import { triggerCelebrationBurst } from '../utils/particles';

export type ControlMode = 'virtual' | 'gps';
export type JoystickStyle = 'analog' | 'dpad';
export type TimeOfDay = 'morning' | 'afternoon' | 'night';

export const LEVEL_XP_STEP = 150;
const STORAGE_KEY = 'polindra-campus-quest-progress-v1';

// Jalan depan di antara Musola (108.28226, -6.40850) dan Gedung Direktorat/BAAK (108.28166, -6.40830).
export const INITIAL_PLAYER_COORDS: [number, number] = [108.28196, -6.40845];

interface PersistedRpgProgress {
  playerName: string;
  playerAvatar: string;
  xp: number;
  points: number;
  earnedBadges: string[];
  completedQuestIds: string[];
  collectedItemIds: string[];
  completedAt: string | null;
  runDurationSeconds: number | null;
}

const DEFAULT_PROGRESS: PersistedRpgProgress = {
  playerName: 'Mahasiswa Baru',
  playerAvatar: '🧑‍🎓',
  xp: 0,
  points: 0,
  earnedBadges: [],
  completedQuestIds: [],
  collectedItemIds: [],
  completedAt: null,
  runDurationSeconds: null,
};

function computeLevel(xp: number): number {
  return Math.floor(xp / LEVEL_XP_STEP) + 1;
}

function getNextActiveQuestId(completedQuestIds: string[]): string | null {
  const completedSet = new Set(completedQuestIds);
  const next = ORIENTATION_QUESTS.find((q) => !completedSet.has(q.id));
  return next ? next.id : null;
}

function loadPersistedProgress(): PersistedRpgProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PersistedRpgProgress>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim()
          : DEFAULT_PROGRESS.playerName,
      playerAvatar:
        typeof parsed.playerAvatar === 'string' && parsed.playerAvatar.trim()
          ? parsed.playerAvatar
          : DEFAULT_PROGRESS.playerAvatar,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 0,
      points: typeof parsed.points === 'number' && parsed.points >= 0 ? parsed.points : 0,
      earnedBadges: Array.isArray(parsed.earnedBadges)
        ? parsed.earnedBadges.filter((b): b is string => typeof b === 'string')
        : [],
      completedQuestIds: Array.isArray(parsed.completedQuestIds)
        ? parsed.completedQuestIds.filter((id): id is string => typeof id === 'string')
        : [],
      collectedItemIds: Array.isArray(parsed.collectedItemIds)
        ? parsed.collectedItemIds.filter((id): id is string => typeof id === 'string')
        : [],
      completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null,
      runDurationSeconds:
        typeof parsed.runDurationSeconds === 'number' ? parsed.runDurationSeconds : null,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function savePersistedProgress(progress: PersistedRpgProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Abaikan bila storage penuh atau diblokir browser.
  }
}

const initialProgress = loadPersistedProgress();

interface GameState {
  playerCoords: [number, number];
  controlMode: ControlMode;
  joystickStyle: JoystickStyle;
  followPlayer: boolean;
  nearbyBuilding: BuildingFeature | null;
  gpsError: string | null;

  routeMode: RouteMode;
  destinationBuildingId: string | null;
  activeRoute: RouteResult | null;
  routeError: string | null;
  blockedSegmentIds: string[];
  blockedSegmentReasons: Record<string, string>;
  renovationMode: boolean;
  isAutoWalking: boolean;

  playerName: string;
  playerAvatar: string;
  xp: number;
  level: number;
  points: number;
  earnedBadges: string[];
  completedQuestIds: string[];
  collectedItemIds: string[];
  lastCollectedNotice: string | null;
  activeQuestId: string | null;
  completedAt: string | null;
  runStartedAt: number | null;
  runDurationSeconds: number | null;
  timeOfDay: TimeOfDay;
  activeQuestModalId: string | null;
  showCertificateModal: boolean;
  isPaused: boolean;

  setPlayerCoords: (coords: [number, number]) => void;
  setControlMode: (mode: ControlMode) => void;
  setJoystickStyle: (style: JoystickStyle) => void;
  setFollowPlayer: (follow: boolean) => void;
  toggleFollowPlayer: () => void;
  setNearbyBuilding: (building: BuildingFeature | null) => void;
  setGpsError: (message: string | null) => void;

  setRouteMode: (mode: RouteMode) => void;
  setDestinationBuildingId: (id: string | null) => void;
  setActiveRoute: (route: RouteResult | null) => void;
  setRouteError: (message: string | null) => void;
  toggleBlockedSegment: (segmentId: string, reason?: string) => void;
  setBlockedSegmentsFromServer: (
    segments: Array<{ segment_id: string; reason: string }>,
  ) => void;
  clearBlockedSegments: () => void;
  toggleRenovationMode: () => void;
  setIsAutoWalking: (walking: boolean) => void;

  setPlayerName: (name: string) => void;
  setPlayerAvatar: (avatar: string) => void;
  setTimeOfDay: (time: TimeOfDay) => void;
  cycleTimeOfDay: () => void;
  startOrientationTimer: () => void;
  collectItem: (itemId: string) => void;
  clearCollectedNotice: () => void;
  completeQuest: (questId: string) => void;
  openQuestModal: (questId: string) => void;
  closeQuestModal: () => void;
  openCertificateModal: () => void;
  closeCertificateModal: () => void;
  setIsPaused: (paused: boolean) => void;
  togglePaused: () => void;
  resetProgress: () => void;
}

const TIME_ORDER: TimeOfDay[] = ['morning', 'afternoon', 'night'];

export const useGameStore = create<GameState>((set) => ({
  playerCoords: INITIAL_PLAYER_COORDS,
  controlMode: 'virtual',
  joystickStyle: 'analog',
  followPlayer: true,
  nearbyBuilding: null,
  gpsError: null,

  routeMode: 'fastest',
  destinationBuildingId: null,
  activeRoute: null,
  routeError: null,
  blockedSegmentIds: [],
  blockedSegmentReasons: {},
  renovationMode: false,
  isAutoWalking: false,

  playerName: initialProgress.playerName,
  playerAvatar: initialProgress.playerAvatar,
  xp: initialProgress.xp,
  level: computeLevel(initialProgress.xp),
  points: initialProgress.points,
  earnedBadges: initialProgress.earnedBadges,
  completedQuestIds: initialProgress.completedQuestIds,
  collectedItemIds: initialProgress.collectedItemIds,
  lastCollectedNotice: null,
  activeQuestId: getNextActiveQuestId(initialProgress.completedQuestIds),
  completedAt: initialProgress.completedAt,
  runStartedAt: null,
  runDurationSeconds: initialProgress.runDurationSeconds,
  timeOfDay: 'morning',
  activeQuestModalId: null,
  showCertificateModal: false,
  isPaused: false,

  setPlayerCoords: (playerCoords) => set({ playerCoords }),
  setControlMode: (controlMode) => set({ controlMode, gpsError: null, isAutoWalking: false }),
  setJoystickStyle: (joystickStyle) => set({ joystickStyle }),
  setFollowPlayer: (followPlayer) => set({ followPlayer }),
  toggleFollowPlayer: () => set((state) => ({ followPlayer: !state.followPlayer })),
  setNearbyBuilding: (nearbyBuilding) => set({ nearbyBuilding }),
  setGpsError: (gpsError) => set({ gpsError }),

  setRouteMode: (routeMode) => set({ routeMode }),
  setDestinationBuildingId: (destinationBuildingId) =>
    set((state) => {
      if (destinationBuildingId) {
        logGameEvent({
          player_name: state.playerName,
          event_type: 'route_search',
          target_building_id: destinationBuildingId,
          route_mode: state.routeMode,
        });
      }
      return { destinationBuildingId, routeError: null, isAutoWalking: false };
    }),
  setActiveRoute: (activeRoute) => set({ activeRoute }),
  setRouteError: (routeError) => set({ routeError }),
  toggleBlockedSegment: (segmentId, reason = 'Simulasi renovasi jalur') =>
    set((state) => {
      const exists = state.blockedSegmentIds.includes(segmentId);
      const nextIsActive = !exists;
      const nextReasons = { ...state.blockedSegmentReasons };
      if (nextIsActive) {
        nextReasons[segmentId] = reason;
      } else {
        delete nextReasons[segmentId];
      }
      toggleBlockedSegmentRemote(segmentId, nextIsActive, reason).catch(() => {
        // Fallback aman jika backend offline.
      });
      return {
        blockedSegmentIds: exists
          ? state.blockedSegmentIds.filter((id) => id !== segmentId)
          : [...state.blockedSegmentIds, segmentId],
        blockedSegmentReasons: nextReasons,
      };
    }),
  setBlockedSegmentsFromServer: (segments) =>
    set(() => {
      const blockedSegmentIds: string[] = [];
      const blockedSegmentReasons: Record<string, string> = {};
      for (const seg of segments) {
        if (!seg.segment_id) continue;
        blockedSegmentIds.push(seg.segment_id);
        blockedSegmentReasons[seg.segment_id] = seg.reason || 'Renovasi jalur kampus';
      }
      return { blockedSegmentIds, blockedSegmentReasons };
    }),
  clearBlockedSegments: () =>
    set((state) => {
      for (const segId of state.blockedSegmentIds) {
        toggleBlockedSegmentRemote(segId, false, 'Jalur dibuka kembali').catch(() => {
          // Fallback aman jika backend offline.
        });
      }
      return { blockedSegmentIds: [], blockedSegmentReasons: {} };
    }),
  toggleRenovationMode: () => set((state) => ({ renovationMode: !state.renovationMode })),
  setIsAutoWalking: (isAutoWalking) => set({ isAutoWalking }),

  setPlayerName: (name) =>
    set((state) => {
      const cleaned = name.trim() || DEFAULT_PROGRESS.playerName;
      savePersistedProgress({
        playerName: cleaned,
        playerAvatar: state.playerAvatar,
        xp: state.xp,
        points: state.points,
        earnedBadges: state.earnedBadges,
        completedQuestIds: state.completedQuestIds,
        collectedItemIds: state.collectedItemIds,
        completedAt: state.completedAt,
        runDurationSeconds: state.runDurationSeconds,
      });
      return { playerName: cleaned };
    }),

  setPlayerAvatar: (playerAvatar) =>
    set((state) => {
      savePersistedProgress({
        playerName: state.playerName,
        playerAvatar,
        xp: state.xp,
        points: state.points,
        earnedBadges: state.earnedBadges,
        completedQuestIds: state.completedQuestIds,
        collectedItemIds: state.collectedItemIds,
        completedAt: state.completedAt,
        runDurationSeconds: state.runDurationSeconds,
      });
      return { playerAvatar };
    }),

  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  cycleTimeOfDay: () =>
    set((state) => {
      const idx = TIME_ORDER.indexOf(state.timeOfDay);
      return { timeOfDay: TIME_ORDER[(idx + 1) % TIME_ORDER.length]! };
    }),

  startOrientationTimer: () =>
    set((state) => {
      if (state.runStartedAt !== null || state.activeQuestId === null) return state;
      return { runStartedAt: Date.now() };
    }),

  collectItem: (itemId) =>
    set((state) => {
      if (state.collectedItemIds.includes(itemId)) return state;
      const item = CAMPUS_COLLECTIBLES.find((i) => i.id === itemId);
      if (!item) return state;

      const collectedItemIds = [...state.collectedItemIds, itemId];
      const xp = state.xp + item.xpBonus;
      const points = state.points + item.pointBonus;
      const level = computeLevel(xp);

      triggerCelebrationBurst('sparkle', 20);

      savePersistedProgress({
        playerName: state.playerName,
        playerAvatar: state.playerAvatar,
        xp,
        points,
        earnedBadges: state.earnedBadges,
        completedQuestIds: state.completedQuestIds,
        collectedItemIds,
        completedAt: state.completedAt,
        runDurationSeconds: state.runDurationSeconds,
      });

      syncPlayerProfileRemote({
        player_name: state.playerName,
        level,
        xp,
        points,
        completed_quest_ids: state.completedQuestIds,
        earned_badges: state.earnedBadges,
      });

      return {
        xp,
        level,
        points,
        collectedItemIds,
        lastCollectedNotice: `${item.emoji} ${item.name}! +${item.xpBonus} XP • +${item.pointBonus} pts`,
      };
    }),

  clearCollectedNotice: () => set({ lastCollectedNotice: null }),

  completeQuest: (questId) =>
    set((state) => {
      if (state.completedQuestIds.includes(questId)) {
        return state;
      }

      const quest = ORIENTATION_QUESTS.find((q) => q.id === questId);
      if (!quest) return state;

      const completedQuestIds = [...state.completedQuestIds, questId];
      const shadedBonus = state.routeMode === 'shaded' ? 25 : 0;
      const xp = state.xp + quest.xpReward + shadedBonus;
      const points = state.points + quest.pointReward + shadedBonus * 2;
      const level = computeLevel(xp);
      const earnedBadges = state.earnedBadges.includes(quest.badgeName)
        ? state.earnedBadges
        : [...state.earnedBadges, quest.badgeName];
      const activeQuestId = getNextActiveQuestId(completedQuestIds);
      const completedAt =
        activeQuestId === null ? new Date().toISOString() : state.completedAt;
      const runDurationSeconds =
        activeQuestId === null && state.runStartedAt !== null
          ? Math.max(1, Math.round((Date.now() - state.runStartedAt) / 1000))
          : state.runDurationSeconds;

      triggerCelebrationBurst('confetti', activeQuestId === null ? 48 : 28);

      savePersistedProgress({
        playerName: state.playerName,
        playerAvatar: state.playerAvatar,
        xp,
        points,
        earnedBadges,
        completedQuestIds,
        collectedItemIds: state.collectedItemIds,
        completedAt,
        runDurationSeconds,
      });

      logGameEvent({
        player_name: state.playerName,
        event_type: 'quest_complete',
        target_building_id: quest.targetBuildingId,
        route_mode: state.routeMode,
      });

      syncPlayerProfileRemote({
        player_name: state.playerName,
        level,
        xp,
        points,
        completed_quest_ids: completedQuestIds,
        earned_badges: earnedBadges,
      });

      return {
        xp,
        level,
        points,
        earnedBadges,
        completedQuestIds,
        activeQuestId,
        completedAt,
        runDurationSeconds,
      };
    }),

  openQuestModal: (activeQuestModalId) =>
    set({ activeQuestModalId, isAutoWalking: false }),
  closeQuestModal: () =>
    set((state) => {
      const allDone =
        state.activeQuestId === null && state.completedQuestIds.length === ORIENTATION_QUESTS.length;
      return {
        activeQuestModalId: null,
        showCertificateModal: allDone ? true : state.showCertificateModal,
      };
    }),
  openCertificateModal: () => set({ showCertificateModal: true }),
  closeCertificateModal: () => set({ showCertificateModal: false }),
  setIsPaused: (isPaused) => set({ isPaused, isAutoWalking: false }),
  togglePaused: () =>
    set((state) => ({ isPaused: !state.isPaused, isAutoWalking: false })),

  resetProgress: () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Abaikan bila storage tidak tersedia.
      }
    }
    set({
      xp: 0,
      level: 1,
      points: 0,
      earnedBadges: [],
      completedQuestIds: [],
      collectedItemIds: [],
      lastCollectedNotice: null,
      activeQuestId: ORIENTATION_QUESTS[0]?.id ?? null,
      completedAt: null,
      runStartedAt: Date.now(),
      runDurationSeconds: null,
      activeQuestModalId: null,
      showCertificateModal: false,
      isPaused: false,
      destinationBuildingId: null,
      activeRoute: null,
      routeError: null,
      isAutoWalking: false,
      playerCoords: INITIAL_PLAYER_COORDS,
    });
  },
}));
