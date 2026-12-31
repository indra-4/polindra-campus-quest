import { distance, point } from '@turf/turf';
import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import { CAMPUS_BOUNDS, isCrossingFence } from '../utils/canvasProjection';
import { playStepSound } from '../utils/sound';
import { useGameStore } from '../store/gameStore';
import type { BuildingFeature } from '../types/campus';
import {
  findNearestBuildingWithinRadius,
  INTERACTION_RADIUS_METERS,
  isInsideAnyBuilding,
} from '../utils/campusGeometry';

const WALK_SPEED_METERS_PER_SEC = 18;
const AUTO_WALK_SPEED_METERS_PER_SEC = 16;
const MAX_FRAME_DELTA_SEC = 0.05;

interface UsePlayerMovementOptions {
  buildingsRef: MutableRefObject<BuildingFeature[]>;
  getBearing: () => number;
}

function clampToCampus(lng: number, lat: number): [number, number] {
  const clampedLng = Math.min(CAMPUS_BOUNDS.maxLng, Math.max(CAMPUS_BOUNDS.minLng, lng));
  const clampedLat = Math.min(CAMPUS_BOUNDS.maxLat, Math.max(CAMPUS_BOUNDS.minLat, lat));
  return [clampedLng, clampedLat];
}

function getGpsErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Izin lokasi ditolak. Aktifkan izin GPS atau beralih ke mode Virtual.';
    case err.POSITION_UNAVAILABLE:
      return 'Sinyal GPS tidak tersedia saat ini. Kamu bisa tetap jelajah lewat mode Virtual.';
    case err.TIMEOUT:
      return 'Waktu tunggu sinyal GPS habis. Coba lagi atau gunakan mode Virtual.';
    default:
      return 'Gagal membaca lokasi GPS. Gunakan mode Virtual untuk melanjutkan.';
  }
}

export function usePlayerMovement({ buildingsRef, getBearing }: UsePlayerMovementOptions) {
  const controlMode = useGameStore((state) => state.controlMode);
  const isAutoWalking = useGameStore((state) => state.isAutoWalking);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const dpadVectorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateNearbyBuilding = useCallback(
    (coords: [number, number]) => {
      const buildings = buildingsRef.current;
      if (buildings.length === 0) return;

      const nearest = findNearestBuildingWithinRadius(
        coords,
        buildings,
        INTERACTION_RADIUS_METERS,
      );
      const current = useGameStore.getState().nearbyBuilding;
      if (nearest?.properties.id !== current?.properties.id) {
        useGameStore.getState().setNearbyBuilding(nearest);
      }
    },
    [buildingsRef],
  );

  const setVirtualDirection = useCallback((x: number, y: number) => {
    dpadVectorRef.current = { x, y };
    if (x !== 0 || y !== 0) {
      if (useGameStore.getState().isAutoWalking) {
        useGameStore.getState().setIsAutoWalking(false);
      }
    }
  }, []);

  // Mode Virtual: keyboard WASD / Arrow Keys + D-Pad dengan collision & sliding.
  useEffect(() => {
    if (controlMode !== 'virtual') {
      pressedKeysRef.current.clear();
      dpadVectorRef.current = { x: 0, y: 0 };
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const curState = useGameStore.getState();
      if (curState.activeQuestModalId || curState.showCertificateModal || curState.isPaused) return;

      const key = e.key.toLowerCase();
      if (
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright'
      ) {
        e.preventDefault();
        pressedKeysRef.current.add(key);
        if (useGameStore.getState().isAutoWalking) {
          useGameStore.getState().setIsAutoWalking(false);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.key.toLowerCase());
    };

    const handleBlur = () => {
      pressedKeysRef.current.clear();
      dpadVectorRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA_SEC);
      lastTime = now;

      let screenX = dpadVectorRef.current.x;
      let screenY = dpadVectorRef.current.y;

      const keys = pressedKeysRef.current;
      if (keys.has('w') || keys.has('arrowup')) screenY += 1;
      if (keys.has('s') || keys.has('arrowdown')) screenY -= 1;
      if (keys.has('d') || keys.has('arrowright')) screenX += 1;
      if (keys.has('a') || keys.has('arrowleft')) screenX -= 1;

      if (screenX !== 0 || screenY !== 0) {
        const length = Math.hypot(screenX, screenY);
        const normX = screenX / length;
        const normY = screenY / length;

        const bearingRad = (getBearing() * Math.PI) / 180;
        const stepDist = WALK_SPEED_METERS_PER_SEC * dt;

        const eastMeters = (normY * Math.sin(bearingRad) + normX * Math.cos(bearingRad)) * stepDist;
        const northMeters =
          (normY * Math.cos(bearingRad) - normX * Math.sin(bearingRad)) * stepDist;

        const [curLng, curLat] = useGameStore.getState().playerCoords;
        const metersPerDegLat = 110574;
        const metersPerDegLng = 111320 * Math.cos((curLat * Math.PI) / 180);

        const nextLng = curLng + eastMeters / metersPerDegLng;
        const nextLat = curLat + northMeters / metersPerDegLat;
        const buildings = buildingsRef.current;

        const fullCandidate = clampToCampus(nextLng, nextLat);
        const curCoords: [number, number] = [curLng, curLat];
        let finalCoords: [number, number] | null = null;

        const isBlocked = (candidate: [number, number]) =>
          isInsideAnyBuilding(candidate, buildings) || isCrossingFence(curCoords, candidate);

        if (!isBlocked(fullCandidate)) {
          finalCoords = fullCandidate;
        } else {
          const lngOnly = clampToCampus(nextLng, curLat);
          const latOnly = clampToCampus(curLng, nextLat);
          if (!isBlocked(lngOnly)) {
            finalCoords = lngOnly;
          } else if (!isBlocked(latOnly)) {
            finalCoords = latOnly;
          }
        }

        if (finalCoords && (finalCoords[0] !== curLng || finalCoords[1] !== curLat)) {
          useGameStore.getState().setPlayerCoords(finalCoords);
          updateNearbyBuilding(finalCoords);
          playStepSound();
        }
      }

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [controlMode, buildingsRef, getBearing, updateNearbyBuilding]);

  // Animasi Jalan Otomatis mengikuti garis rute A*.
  useEffect(() => {
    if (!isAutoWalking) return;

    const route = useGameStore.getState().activeRoute;
    const coords = route?.geojson.geometry.coordinates ?? [];
    if (coords.length < 2) {
      useGameStore.getState().setIsAutoWalking(false);
      return;
    }

    let segmentIndex = 0;
    let progressMeters = 0;
    let frameId = 0;
    let lastTime = performance.now();

    // Mulai dari posisi titik awal rute agar mulus.
    const startPoint = coords[0];
    if (startPoint) {
      useGameStore.getState().setPlayerCoords(startPoint);
      updateNearbyBuilding(startPoint);
    }

    const animate = (now: number) => {
      if (!useGameStore.getState().isAutoWalking) return;

      const dt = Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA_SEC);
      lastTime = now;

      let remaining = AUTO_WALK_SPEED_METERS_PER_SEC * dt;

      while (remaining > 0 && segmentIndex < coords.length - 1) {
        const a = coords[segmentIndex];
        const b = coords[segmentIndex + 1];
        if (!a || !b) {
          segmentIndex += 1;
          continue;
        }

        const segLen = distance(point(a), point(b), { units: 'meters' });
        if (segLen < 0.05) {
          segmentIndex += 1;
          progressMeters = 0;
          continue;
        }

        const distLeftInSeg = segLen - progressMeters;
        if (remaining >= distLeftInSeg) {
          remaining -= distLeftInSeg;
          segmentIndex += 1;
          progressMeters = 0;
        } else {
          progressMeters += remaining;
          remaining = 0;
        }
      }

      if (segmentIndex >= coords.length - 1) {
        const lastCoord = coords[coords.length - 1];
        if (lastCoord) {
          useGameStore.getState().setPlayerCoords(lastCoord);
          updateNearbyBuilding(lastCoord);
        }
        useGameStore.getState().setIsAutoWalking(false);
        return;
      }

      const a = coords[segmentIndex]!;
      const b = coords[segmentIndex + 1]!;
      const segLen = distance(point(a), point(b), { units: 'meters' });
      const t = segLen > 0 ? progressMeters / segLen : 0;
      const interpolated: [number, number] = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
      ];

      useGameStore.getState().setPlayerCoords(interpolated);
      updateNearbyBuilding(interpolated);

      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [isAutoWalking, updateNearbyBuilding]);

  // Mode Live GPS: watchPosition dengan fallback pesan ramah.
  useEffect(() => {
    if (controlMode !== 'gps') return;

    if (!('geolocation' in navigator)) {
      useGameStore
        .getState()
        .setGpsError('Browser ini tidak mendukung fitur GPS. Gunakan mode Virtual.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords = clampToCampus(position.coords.longitude, position.coords.latitude);
        useGameStore.getState().setGpsError(null);
        useGameStore.getState().setPlayerCoords(coords);
        updateNearbyBuilding(coords);
      },
      (err) => {
        useGameStore.getState().setGpsError(getGpsErrorMessage(err));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [controlMode, updateNearbyBuilding]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      updateNearbyBuilding(useGameStore.getState().playerCoords);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [updateNearbyBuilding]);

  return { setVirtualDirection };
}
