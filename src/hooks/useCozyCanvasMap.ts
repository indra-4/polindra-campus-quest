import { distance, point } from '@turf/turf';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CAMPUS_COLLECTIBLES } from '../data/collectibles';
import { useGameStore } from '../store/gameStore';
import type { BuildingFeature, BuildingProperties, PathSegmentFeature } from '../types/campus';
import { buildRoadGraph, computeAStarRoute, type RoadGraph } from '../utils/astar';
import { loadCampusData } from '../utils/campusData';
import { buildTreeDecorations, findBuildingEntranceCoord } from '../utils/campusDecor';
import {
  canvasToLngLat,
  createCampusProjection,
  INITIAL_CAMERA_BEARING,
  lngLatToCanvas,
  lngLatToLocalMeters,
  type Camera2D,
  type CampusProjection,
} from '../utils/canvasProjection';
import {
  buildQuestNpcAnchors,
  hitTestBuilding,
  hitTestPathSegment,
  renderCampusScene,
  type QuestNpcAnchor,
  type RenderedNpcHitbox,
} from '../utils/canvasRenderer';
import {
  consumePendingBursts,
  spawnBurstParticles,
  spawnDustPuff,
  updateAndDrawParticles,
  type Particle,
} from '../utils/particles';
import { playCollectSound } from '../utils/sound';

const MIN_ZOOM = 1.1;
const MAX_ZOOM = 4.6;
const DEFAULT_ZOOM_DESKTOP = 2.65;
const DEFAULT_ZOOM_MOBILE = 1.85;
const DRAG_THRESHOLD_PX = 8;

interface UseCozyCanvasMapOptions {
  onSelectBuilding: (building: BuildingProperties | null) => void;
}

export function useCozyCanvasMap({ onSelectBuilding }: UseCozyCanvasMapOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const buildingsRef = useRef<BuildingFeature[]>([]);
  const pathSegmentsRef = useRef<PathSegmentFeature[]>([]);
  const treeCoordsRef = useRef<[number, number][]>([]);
  const questNpcsRef = useRef<QuestNpcAnchor[]>([]);
  const graphRef = useRef<RoadGraph | null>(null);
  const projectionRef = useRef<CampusProjection>(createCampusProjection([]));
  const npcHitboxesRef = useRef<RenderedNpcHitbox[]>([]);
  const selectedBuildingIdRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelectBuilding);

  const cameraRef = useRef<Camera2D>({
    x: 0,
    y: 0,
    zoom:
      typeof window !== 'undefined' && window.innerWidth < 768
        ? DEFAULT_ZOOM_MOBILE
        : DEFAULT_ZOOM_DESKTOP,
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startCamX: number;
    startCamY: number;
  }>({
    active: false,
    moved: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startCamX: 0,
    startCamY: 0,
  });

  const lastPlayerRef = useRef<{ coords: [number, number]; movingUntil: number; facingX: number }>({
    coords: useGameStore.getState().playerCoords,
    movingUntil: 0,
    facingX: 1,
  });
  const particlesRef = useRef<Particle[]>([]);
  const lastDustAtRef = useRef(0);

  const [buildings, setBuildings] = useState<BuildingFeature[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectBuilding;
  }, [onSelectBuilding]);

  const recomputeRoute = useCallback(() => {
    const graph = graphRef.current;
    const state = useGameStore.getState();

    if (!graph || !state.destinationBuildingId) {
      state.setActiveRoute(null);
      state.setRouteError(null);
      return;
    }

    const target = buildingsRef.current.find(
      (b) => b.properties.id === state.destinationBuildingId,
    );
    if (!target) {
      state.setActiveRoute(null);
      return;
    }

    const route = computeAStarRoute(
      graph,
      state.playerCoords,
      target,
      state.routeMode,
      new Set(state.blockedSegmentIds),
    );

    if (!route) {
      state.setActiveRoute(null);
      state.setRouteError('Tidak ada rute tersedia — semua akses menuju gedung sedang ditutup.');
      if (state.isAutoWalking) state.setIsAutoWalking(false);
    } else {
      state.setActiveRoute(route);
      state.setRouteError(null);
    }
  }, []);

  // Load data kampus & bangun graf A* + dekorasi pohon + NPC.
  useEffect(() => {
    const abortController = new AbortController();

    loadCampusData(abortController.signal)
      .then((campus) => {
        if (abortController.signal.aborted) return;

        buildingsRef.current = campus.buildings;
        pathSegmentsRef.current = campus.pathSegments;
        graphRef.current = buildRoadGraph(campus.pathSegments);

        const proj = createCampusProjection(campus.buildings);
        projectionRef.current = proj;

        const trees = buildTreeDecorations(campus.buildings, campus.pathSegments);
        treeCoordsRef.current = trees.shadows.features.map(
          (f) => f.geometry.coordinates as [number, number],
        );

        questNpcsRef.current = buildQuestNpcAnchors(
          campus.buildings,
          campus.pathSegments,
          findBuildingEntranceCoord,
        );

        // Pusatkan kamera awal pada posisi pemain saat data siap.
        const [px, py] = lngLatToLocalMeters(
          useGameStore.getState().playerCoords[0],
          useGameStore.getState().playerCoords[1],
          proj,
        );
        cameraRef.current.x = px;
        cameraRef.current.y = py;

        setBuildings(campus.buildings);
        recomputeRoute();
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data kampus.');
      });

    return () => {
      abortController.abort();
    };
  }, [recomputeRoute]);

  // Subscribe ke perubahan rute & blokir segmen jalan.
  useEffect(() => {
    return useGameStore.subscribe((state, prevState) => {
      if (
        state.destinationBuildingId !== prevState.destinationBuildingId ||
        state.routeMode !== prevState.routeMode ||
        state.blockedSegmentIds !== prevState.blockedSegmentIds
      ) {
        recomputeRoute();
      }
    });
  }, [recomputeRoute]);

  // Main High-DPI 2D Canvas render loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewportW = canvas.clientWidth || window.innerWidth;
    let viewportH = canvas.clientHeight || window.innerHeight;

    const resize = () => {
      viewportW = canvas.clientWidth || window.innerWidth;
      viewportH = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewportW * dpr);
      canvas.height = Math.round(viewportH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let frameId = 0;
    let lastNow = performance.now();
    let elapsedSec = 0;

    const loop = (now: number) => {
      const dtSec = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      const state = useGameStore.getState();
      if (!state.isPaused) {
        elapsedSec += dtSec;
      }
      const timeSec = elapsedSec;
      const proj = projectionRef.current;
      const cam = cameraRef.current;

      // Deteksi pergerakan avatar untuk animasi langkah chibi, debu kaki, & koleksi item.
      const [curLng, curLat] = state.playerCoords;
      const [prevLng, prevLat] = lastPlayerRef.current.coords;
      if (curLng !== prevLng || curLat !== prevLat) {
        const [oldX] = lngLatToLocalMeters(prevLng, prevLat, proj);
        const [newX] = lngLatToLocalMeters(curLng, curLat, proj);
        if (Math.abs(newX - oldX) > 0.01) {
          lastPlayerRef.current.facingX = newX >= oldX ? 1 : -1;
        }
        lastPlayerRef.current.coords = [curLng, curLat];
        lastPlayerRef.current.movingUntil = now + 180;

        // Cek pengambilan item koleksi / easter egg kampus (radius 13 m).
        const playerPt = point(state.playerCoords);
        for (const item of CAMPUS_COLLECTIBLES) {
          if (state.collectedItemIds.includes(item.id)) continue;
          if (distance(playerPt, point(item.coord), { units: 'meters' }) <= 13) {
            state.collectItem(item.id);
            playCollectSound();
          }
        }
      }

      // Auto-follow kamera (lerp halus) saat user tidak sedang drag.
      if (state.followPlayer && !dragRef.current.active) {
        const [tx, ty] = lngLatToLocalMeters(curLng, curLat, proj);
        cam.x += (tx - cam.x) * 0.12;
        cam.y += (ty - cam.y) * 0.12;
      }

      const isMovingNow = !state.isPaused && now < lastPlayerRef.current.movingUntil;

      npcHitboxesRef.current = renderCampusScene(ctx, {
        width: viewportW,
        height: viewportH,
        timeSec,
        projection: proj,
        camera: cam,
        buildings: buildingsRef.current,
        pathSegments: pathSegmentsRef.current,
        treeCoords: treeCoordsRef.current,
        questNpcs: questNpcsRef.current,
        blockedSegmentIds: new Set(state.blockedSegmentIds),
        activeRoute: state.activeRoute,
        playerCoords: state.playerCoords,
        isMoving: isMovingNow,
        playerFacingX: lastPlayerRef.current.facingX,
        selectedBuildingId: selectedBuildingIdRef.current,
        activeQuestId: state.activeQuestId,
        completedQuestIds: new Set(state.completedQuestIds),
        collectedItemIds: new Set(state.collectedItemIds),
        timeOfDay: state.timeOfDay,
        renovationMode: state.renovationMode,
      });

      // Partikel debu kaki & ledakan bintang/konfeti.
      const [playerScreenX, playerScreenY] = lngLatToCanvas(
        curLng,
        curLat,
        proj,
        cam,
        viewportW,
        viewportH,
      );
      if (isMovingNow && now - lastDustAtRef.current > 110) {
        lastDustAtRef.current = now;
        spawnDustPuff(particlesRef.current, playerScreenX, playerScreenY + 2);
      }
      for (const burst of consumePendingBursts()) {
        spawnBurstParticles(
          particlesRef.current,
          playerScreenX,
          playerScreenY,
          burst.kind,
          burst.count,
        );
      }
      updateAndDrawParticles(ctx, particlesRef.current, state.isPaused ? 0 : dtSec);

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
    };
  }, []);

  // Mouse/Touch drag-pan, wheel zoom, dan tap/click hit-testing.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      canvas.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        moved: false,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startCamX: cameraRef.current.x,
        startCamY: cameraRef.current.y,
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        drag.moved = true;
        if (useGameStore.getState().followPlayer) {
          useGameStore.getState().setFollowPlayer(false);
        }
      }

      if (drag.moved) {
        cameraRef.current.x = drag.startCamX - dx / cameraRef.current.zoom;
        cameraRef.current.y = drag.startCamY - dy / cameraRef.current.zoom;
      }
    };

    const handleTap = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const state = useGameStore.getState();

      const lngLat = canvasToLngLat(
        sx,
        sy,
        projectionRef.current,
        cameraRef.current,
        rect.width,
        rect.height,
      );

      // 1. Mode Simulasi Tutup Jalur (Renovasi): toggle segmen jalan terdekat.
      if (state.renovationMode) {
        const seg = hitTestPathSegment(lngLat, pathSegmentsRef.current, 13);
        if (seg) {
          state.toggleBlockedSegment(seg.properties.id);
        }
        return;
      }

      // 2. Klik/Tap NPC Quest aktif (!).
      for (const hb of npcHitboxesRef.current) {
        if (Math.hypot(sx - hb.screenX, sy - hb.screenY) <= hb.radius) {
          if (state.activeQuestId === hb.questId) {
            state.openQuestModal(hb.questId);
            return;
          }
        }
      }

      // 3. Klik/Tap Gedung.
      const building = hitTestBuilding(lngLat, buildingsRef.current);
      if (building) {
        selectedBuildingIdRef.current = building.properties.id;
        onSelectRef.current(building.properties);
      } else {
        selectedBuildingIdRef.current = null;
        onSelectRef.current(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      const wasDrag = drag.moved;
      drag.active = false;
      drag.moved = false;
      drag.pointerId = -1;

      if (!wasDrag) {
        handleTap(e.clientX, e.clientY);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cameraRef.current.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cameraRef.current.zoom * factor));
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const zoomIn = useCallback(() => {
    cameraRef.current.zoom = Math.min(MAX_ZOOM, cameraRef.current.zoom * 1.2);
  }, []);

  const zoomOut = useCallback(() => {
    cameraRef.current.zoom = Math.max(MIN_ZOOM, cameraRef.current.zoom * 0.83);
  }, []);

  const clearSelectedBuilding = useCallback(() => {
    selectedBuildingIdRef.current = null;
    onSelectRef.current(null);
  }, []);

  const selectBuildingFeature = useCallback((feature: BuildingFeature) => {
    selectedBuildingIdRef.current = feature.properties.id;
    onSelectRef.current(feature.properties);
  }, []);

  const getBearing = useCallback(() => INITIAL_CAMERA_BEARING, []);

  return {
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
  };
}
