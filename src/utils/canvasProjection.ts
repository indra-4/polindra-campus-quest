import type { BuildingFeature } from '../types/campus';

export const CAMPUS_BOUNDS = {
  minLng: 108.2775,
  maxLng: 108.2855,
  minLat: -6.4122,
  maxLat: -6.4043,
} as const;

// Batas pagar keliling kampus Polindra (terbuka di celah Gerbang Depan timur).
export const FENCE_BOUNDS = {
  minLng: 108.28022,
  maxLng: 108.28246,
  minLat: -6.40972,
  maxLat: -6.40752,
  gateNorthLat: -6.40818,
  gateSouthLat: -6.40844,
} as const;

export function isCrossingFence(
  prev: [number, number],
  next: [number, number],
): boolean {
  const { minLng, maxLng, minLat, maxLat, gateNorthLat, gateSouthLat } = FENCE_BOUNDS;
  const padLng = 0.000018;
  const padLat = 0.000018;

  // Sisi utara & selatan (tertutup penuh).
  const crossedNorth =
    (prev[1] <= maxLat - padLat && next[1] > maxLat - padLat) ||
    (prev[1] >= maxLat + padLat && next[1] < maxLat + padLat);
  if (crossedNorth && next[0] >= minLng && next[0] <= maxLng) return true;

  const crossedSouth =
    (prev[1] >= minLat + padLat && next[1] < minLat + padLat) ||
    (prev[1] <= minLat - padLat && next[1] > minLat - padLat);
  if (crossedSouth && next[0] >= minLng && next[0] <= maxLng) return true;

  // Sisi barat (tertutup penuh).
  const crossedWest =
    (prev[0] >= minLng + padLng && next[0] < minLng + padLng) ||
    (prev[0] <= minLng - padLng && next[0] > minLng - padLng);
  if (crossedWest && next[1] >= minLat && next[1] <= maxLat) return true;

  // Sisi timur (terbuka hanya di celah Gerbang Depan Polindra).
  const crossedEast =
    (prev[0] <= maxLng - padLng && next[0] > maxLng - padLng) ||
    (prev[0] >= maxLng + padLng && next[0] < maxLng + padLng);
  if (crossedEast && next[1] >= minLat && next[1] <= maxLat) {
    const insideGate = next[1] <= gateNorthLat && next[1] >= gateSouthLat;
    if (!insideGate) return true;
  }

  return false;
}

export const INITIAL_CAMERA_BEARING = -90;
const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LNG_EQUATOR = 111320;

export interface CampusProjection {
  centerLng: number;
  centerLat: number;
  cosLat: number;
  metersPerDegLng: number;
}

export interface Camera2D {
  x: number;
  y: number;
  zoom: number;
}

export function createCampusProjection(buildings: BuildingFeature[]): CampusProjection {
  if (buildings.length === 0) {
    const centerLng = 108.2814;
    const centerLat = -6.40858;
    const cosLat = Math.cos((centerLat * Math.PI) / 180);
    return {
      centerLng,
      centerLat,
      cosLat,
      metersPerDegLng: METERS_PER_DEG_LNG_EQUATOR * cosLat,
    };
  }

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const b of buildings) {
    const ring = b.geometry.coordinates[0] ?? [];
    for (const c of ring) {
      const lng = c[0] ?? 0;
      const lat = c[1] ?? 0;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }

  const centerLng = (minLng + maxLng) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);

  return {
    centerLng,
    centerLat,
    cosLat,
    metersPerDegLng: METERS_PER_DEG_LNG_EQUATOR * cosLat,
  };
}

/**
 * Konversi koordinat geografis [lng, lat] ke dunia lokal 2D (meter),
 * diputar agar POV menghadap dari gerbang depan (timur -> barat):
 * - Bawah layar (+Y): timur (Musola & Direktorat)
 * - Atas layar (-Y): barat (TPTU, Teknik Mesin, TI)
 * - Kiri layar (-X): selatan (Student Center)
 * - Kanan layar (+X): utara (Kantin & TI)
 */
export function lngLatToLocalMeters(
  lng: number,
  lat: number,
  proj: CampusProjection,
): [number, number] {
  const eastMeters = (lng - proj.centerLng) * proj.metersPerDegLng;
  const northMeters = (lat - proj.centerLat) * METERS_PER_DEG_LAT;
  return [northMeters, eastMeters];
}

export function localMetersToLngLat(
  localX: number,
  localY: number,
  proj: CampusProjection,
): [number, number] {
  const northMeters = localX;
  const eastMeters = localY;
  return [
    proj.centerLng + eastMeters / proj.metersPerDegLng,
    proj.centerLat + northMeters / METERS_PER_DEG_LAT,
  ];
}

export function lngLatToCanvas(
  lng: number,
  lat: number,
  proj: CampusProjection,
  cam: Camera2D,
  viewportWidth: number,
  viewportHeight: number,
): [number, number] {
  const [lx, ly] = lngLatToLocalMeters(lng, lat, proj);
  return [
    (lx - cam.x) * cam.zoom + viewportWidth / 2,
    (ly - cam.y) * cam.zoom + viewportHeight / 2,
  ];
}

export function canvasToLngLat(
  screenX: number,
  screenY: number,
  proj: CampusProjection,
  cam: Camera2D,
  viewportWidth: number,
  viewportHeight: number,
): [number, number] {
  const lx = (screenX - viewportWidth / 2) / cam.zoom + cam.x;
  const ly = (screenY - viewportHeight / 2) / cam.zoom + cam.y;
  return localMetersToLngLat(lx, ly, proj);
}
