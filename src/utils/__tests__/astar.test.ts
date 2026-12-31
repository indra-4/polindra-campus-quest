import { describe, expect, it } from 'vitest';
import type { BuildingFeature, PathSegmentFeature } from '../../types/campus';
import { buildRoadGraph, computeAStarRoute } from '../astar';

function makeSegment(
  id: number,
  a: [number, number],
  b: [number, number],
  opts: Partial<{ is_shaded: boolean; is_accessible: boolean; is_blocked: boolean }> = {},
): PathSegmentFeature {
  return {
    type: 'Feature',
    id,
    properties: {
      id: `path-seg-${id}`,
      is_shaded: opts.is_shaded ?? false,
      is_accessible: opts.is_accessible ?? true,
      is_blocked: opts.is_blocked ?? false,
    },
    geometry: {
      type: 'LineString',
      coordinates: [a, b],
    },
  };
}

function makeBuilding(id: string, center: [number, number]): BuildingFeature {
  const d = 0.00005;
  const [lng, lat] = center;
  return {
    type: 'Feature',
    properties: {
      id,
      name: id,
      category: 'akademik',
      height: 12,
      color: '#7DD3FC',
      description: 'Gedung uji',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [lng - d, lat - d],
          [lng + d, lat - d],
          [lng + d, lat + d],
          [lng - d, lat + d],
          [lng - d, lat - d],
        ],
      ],
    },
  };
}

describe('A* Smart Pathfinding Engine', () => {
  it('menggabungkan node yang berjarak <= 6 meter (Auto-Snap)', () => {
    const seg1 = makeSegment(1, [108.2810, -6.4080], [108.2815, -6.4080]);
    // Ujung seg2 bergeser ~2.2 meter dari ujung seg1 (masih <= 6 meter).
    const seg2 = makeSegment(2, [108.28152, -6.4080], [108.2820, -6.4080]);

    const graph = buildRoadGraph([seg1, seg2], 6);
    expect(graph.nodes.size).toBe(3);

    const route = computeAStarRoute(
      graph,
      [108.2810, -6.4080],
      makeBuilding('target', [108.2820, -6.4080]),
      'fastest',
    );
    expect(route).not.toBeNull();
    expect(route!.nodeIds.length).toBe(3);
    expect(route!.totalDistanceMeters).toBeGreaterThan(100);
  });

  it('memecah segmen pada pertigaan (T-Junction Resolver)', () => {
    // Jalan utama horizontal lurus.
    const mainRoad = makeSegment(1, [108.2810, -6.4080], [108.2820, -6.4080]);
    // Cabang vertikal yang ujungnya tepat di tengah mainRoad (berjarak ~2 m dari garis).
    const branch = makeSegment(2, [108.2815, -6.40802], [108.2815, -6.4085]);

    const graph = buildRoadGraph([mainRoad, branch], 6);
    // Harus ada 4 node (2 ujung mainRoad + 1 simpul pertigaan + 1 ujung bawah branch).
    expect(graph.nodes.size).toBe(4);

    const route = computeAStarRoute(
      graph,
      [108.2810, -6.4080],
      makeBuilding('south-target', [108.2815, -6.4085]),
      'fastest',
    );
    expect(route).not.toBeNull();
    expect(route!.nodeIds.length).toBe(3);
  });

  it('memilih jalur berbeda pada mode fastest vs shaded', () => {
    const start: [number, number] = [108.2810, -6.4080];
    const end: [number, number] = [108.2820, -6.4080];

    // Jalur selatan lebih pendek tapi panas (is_shaded: false).
    const directHot = makeSegment(1, start, end, { is_shaded: false });

    // Jalur utara sedikit lebih panjang (~1.4x) namun teduh (is_shaded: true).
    const midNorth: [number, number] = [108.2815, -6.40765];
    const shade1 = makeSegment(2, start, midNorth, { is_shaded: true });
    const shade2 = makeSegment(3, midNorth, end, { is_shaded: true });

    const graph = buildRoadGraph([directHot, shade1, shade2], 6);
    const goal = makeBuilding('east-goal', end);

    const fastest = computeAStarRoute(graph, start, goal, 'fastest');
    const shaded = computeAStarRoute(graph, start, goal, 'shaded');

    expect(fastest).not.toBeNull();
    expect(shaded).not.toBeNull();
    expect(fastest!.shadedPercentage).toBe(0);
    expect(shaded!.shadedPercentage).toBe(100);
    expect(shaded!.totalDistanceMeters).toBeGreaterThan(fastest!.totalDistanceMeters);
  });

  it('mengalihkan rute saat segmen utama diblokir dan mengembalikan null bila tertutup semua', () => {
    const start: [number, number] = [108.2810, -6.4080];
    const end: [number, number] = [108.2820, -6.4080];
    const detourMid: [number, number] = [108.2815, -6.4076];

    const direct = makeSegment(1, start, end);
    const detour1 = makeSegment(2, start, detourMid);
    const detour2 = makeSegment(3, detourMid, end);

    const graph = buildRoadGraph([direct, detour1, detour2], 6);
    const goal = makeBuilding('goal', end);

    const rerouted = computeAStarRoute(graph, start, goal, 'fastest', new Set(['path-seg-1']));
    expect(rerouted).not.toBeNull();
    expect(rerouted!.nodeIds.length).toBe(3);

    const blockedAll = computeAStarRoute(
      graph,
      start,
      goal,
      'fastest',
      new Set(['path-seg-1', 'path-seg-2']),
    );
    expect(blockedAll).toBeNull();
  });

  it('menghitung estimasi waktu jalan kaki berdasarkan asumsi 1.3 m/detik', () => {
    const start: [number, number] = [108.2810, -6.4080];
    const end: [number, number] = [108.2823, -6.4080];
    const graph = buildRoadGraph([makeSegment(1, start, end)], 6);

    const route = computeAStarRoute(graph, start, makeBuilding('goal', end), 'fastest');
    expect(route).not.toBeNull();
    expect(route!.estimatedTimeSeconds).toBe(Math.round(route!.totalDistanceMeters / 1.3));
  });
});
