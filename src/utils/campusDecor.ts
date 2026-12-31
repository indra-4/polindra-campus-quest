import { booleanPointInPolygon, distance, point, polygon, polygonToLine, pointToLineDistance } from '@turf/turf';
import type { BuildingFeature, PathSegmentFeature } from '../types/campus';

const ROOF_COLORS: Record<string, string> = {
  'gedung-direktorat': '#c2412d',
  'student-center': '#0f766e',
  'gedung-teknik-informatika': '#1d4ed8',
  'gedung-teknik-mesin': '#1e40af',
  'gedung-teknik-tptu': '#0284c7',
  'gedung-kesehatan': '#0d9488',
  musola: '#15803d',
  'kantin-polindra': '#d97706',
};

const ROOF_FALLBACK_COLORS = ['#e76f51', '#2a9d8f', '#3b82f6', '#8b5cf6', '#f59e0b'];

export function getBuildingRoofColor(buildingId: string, index: number = 0): string {
  return ROOF_COLORS[buildingId] ?? ROOF_FALLBACK_COLORS[index % ROOF_FALLBACK_COLORS.length]!;
}

/**
 * Mengembalikan koordinat titik pintu masuk (tepi gedung menghadap jalan terdekat),
 * digeser sedikit ke arah jalan agar marker quest tidak menutupi label nama atap.
 */
export function findBuildingEntranceCoord(
  building: BuildingFeature,
  pathSegments: PathSegmentFeature[],
): [number, number] {
  const ring = building.geometry.coordinates[0] ?? [];
  const vertices = ring.length > 1 ? ring.slice(0, -1) : ring;
  if (vertices.length === 0) return [108.2814, -6.4085];

  const [sumLng, sumLat] = vertices.reduce<[number, number]>(
    (acc, c) => [acc[0] + (c[0] ?? 0), acc[1] + (c[1] ?? 0)],
    [0, 0],
  );
  const centroid: [number, number] = [sumLng / vertices.length, sumLat / vertices.length];

  if (pathSegments.length === 0) return centroid;

  // Titik kandidat di setiap tengah sisi gedung.
  const edgeMidpoints: [number, number][] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]!;
    const b = vertices[(i + 1) % vertices.length]!;
    edgeMidpoints.push([(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2]);
  }

  let bestMidpoint = edgeMidpoints[0] ?? centroid;
  let bestRoadPoint: [number, number] = centroid;
  let bestDist = Infinity;

  for (const mid of edgeMidpoints) {
    const midPt = point(mid);
    for (const seg of pathSegments) {
      const [sa, sb] = seg.geometry.coordinates;
      const roadMid: [number, number] = [(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2];
      for (const candidateRoad of [sa, sb, roadMid]) {
        const d = distance(midPt, point(candidateRoad), { units: 'meters' });
        if (d < bestDist) {
          bestDist = d;
          bestMidpoint = mid;
          bestRoadPoint = candidateRoad;
        }
      }
    }
  }

  // Geser lebih dekat ke jalan agar NPC & ikon (! / ✓) tidak menutupi label atap gedung.
  const baseCoord: [number, number] = [
    bestMidpoint[0] + (bestRoadPoint[0] - bestMidpoint[0]) * 0.65,
    bestMidpoint[1] + (bestRoadPoint[1] - bestMidpoint[1]) * 0.65,
  ];

  // Penyesuaian kecil khusus Kantin Polindra & Gedung Direktorat/BAAK agar teks nama gedung selalu bersih.
  if (building.properties.id === 'kantin-polindra') {
    return [baseCoord[0] + 0.00008, baseCoord[1] - 0.00009];
  }
  if (building.properties.id === 'gedung-direktorat') {
    return [baseCoord[0] + 0.00005, baseCoord[1] + 0.00014];
  }

  return baseCoord;
}

function makeCirclePolygon(
  center: [number, number],
  radiusMeters: number,
  sides: number = 10,
): number[][][] {
  const metersPerDegLat = 110574;
  const metersPerDegLng = 111320 * Math.cos((center[1] * Math.PI) / 180);
  const ring: number[][] = [];

  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    ring.push([
      center[0] + (Math.cos(angle) * radiusMeters) / metersPerDegLng,
      center[1] + (Math.sin(angle) * radiusMeters) / metersPerDegLat,
    ]);
  }

  return [ring];
}

function isClearSpot(
  coord: [number, number],
  buildings: BuildingFeature[],
  pathSegments: PathSegmentFeature[],
  placedTrees: [number, number][],
): boolean {
  const pt = point(coord);

  for (const b of buildings) {
    const poly = polygon(b.geometry.coordinates);
    if (booleanPointInPolygon(pt, poly)) return false;
    const boundary = polygonToLine(poly);
    const feat = boundary.type === 'Feature' ? boundary : boundary.features[0];
    if (feat && feat.geometry.type === 'LineString') {
      if (pointToLineDistance(pt, feat.geometry, { units: 'meters' }) < 4.5) return false;
    }
  }

  for (const seg of pathSegments) {
    if (pointToLineDistance(pt, seg.geometry, { units: 'meters' }) < 5.2) return false;
  }

  for (const existing of placedTrees) {
    if (distance(pt, point(existing), { units: 'meters' }) < 10) return false;
  }

  return true;
}

export function buildCampusGroundCollection() {
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { name: 'Area Rumput Polindra' },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [108.28005, -6.40995],
              [108.28285, -6.40995],
              [108.28285, -6.40735],
              [108.28005, -6.40735],
              [108.28005, -6.40995],
            ],
          ],
        },
      },
    ],
  };
}

export function buildLapanganUpacaraCollection() {
  // Kotak kecil di area halaman depan antara Gedung Direktorat dan Musola.
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { name: 'Lapangan Upacara' },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [108.28179, -6.40846],
              [108.28203, -6.40846],
              [108.28203, -6.40826],
              [108.28179, -6.40826],
              [108.28179, -6.40846],
            ],
          ],
        },
      },
    ],
  };
}

export const FLAG_POLE_COORD: [number, number] = [108.28191, -6.40836];

export function buildTreeDecorations(
  buildings: BuildingFeature[],
  pathSegments: PathSegmentFeature[],
) {
  const placed: [number, number][] = [];
  const metersPerDegLat = 110574;
  const metersPerDegLng = 111320 * Math.cos((-6.4085 * Math.PI) / 180);

  // Pohon di sisi jalur teduh.
  for (const seg of pathSegments) {
    if (!seg.properties.is_shaded) continue;
    const [a, b] = seg.geometry.coordinates;
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

    const dx = (b[0] - a[0]) * metersPerDegLng;
    const dy = (b[1] - a[1]) * metersPerDegLat;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (const side of [1, -1]) {
      const offsetMeters = 7.2 * side;
      const candidate: [number, number] = [
        mid[0] + (nx * offsetMeters) / metersPerDegLng,
        mid[1] + (ny * offsetMeters) / metersPerDegLat,
      ];
      if (isClearSpot(candidate, buildings, pathSegments, placed)) {
        placed.push(candidate);
      }
    }
  }

  // Pohon pemanis di sudut-sudut halaman rumput kampus.
  const cornerCandidates: [number, number][] = [
    [108.28024, -6.40755],
    [108.28032, -6.40788],
    [108.28025, -6.40865],
    [108.28028, -6.40928],
    [108.28035, -6.40968],
    [108.28108, -6.40972],
    [108.28228, -6.40962],
    [108.28258, -6.40932],
    [108.28262, -6.40892],
    [108.28265, -6.40798],
    [108.28258, -6.40762],
    [108.28215, -6.40755],
    [108.28155, -6.40758],
    [108.28128, -6.40762],
    [108.28235, -6.40886],
  ];

  for (const spot of cornerCandidates) {
    if (isClearSpot(spot, buildings, pathSegments, placed)) {
      placed.push(spot);
    }
  }

  return {
    shadows: {
      type: 'FeatureCollection' as const,
      features: placed.map((coord) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: {
          type: 'Point' as const,
          coordinates: coord,
        },
      })),
    },
    trunks: {
      type: 'FeatureCollection' as const,
      features: placed.map((coord) => ({
        type: 'Feature' as const,
        properties: { base: 0, height: 3.5 },
        geometry: {
          type: 'Polygon' as const,
          coordinates: makeCirclePolygon(coord, 0.75, 6),
        },
      })),
    },
    lowerCanopies: {
      type: 'FeatureCollection' as const,
      features: placed.map((coord) => ({
        type: 'Feature' as const,
        properties: { base: 3, height: 6.8 },
        geometry: {
          type: 'Polygon' as const,
          coordinates: makeCirclePolygon(coord, 4.1, 10),
        },
      })),
    },
    upperCanopies: {
      type: 'FeatureCollection' as const,
      features: placed.map((coord) => ({
        type: 'Feature' as const,
        properties: { base: 6.2, height: 9.4 },
        geometry: {
          type: 'Polygon' as const,
          coordinates: makeCirclePolygon(coord, 2.7, 9),
        },
      })),
    },
  };
}
