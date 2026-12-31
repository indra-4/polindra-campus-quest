import { distance, point } from '@turf/turf';
import type { BuildingFeature, PathSegmentFeature, RouteMode, RouteResult } from '../types/campus';

const DEFAULT_SNAP_TOLERANCE_METERS = 6;
const UNSHADED_PENALTY_MULTIPLIER = 2.2;
const WALK_SPEED_METERS_PER_SEC = 1.3;

export interface GraphNode {
  id: string;
  coord: [number, number];
}

export interface GraphEdge {
  from: string;
  to: string;
  distanceMeters: number;
  isShaded: boolean;
  isAccessible: boolean;
  isBlocked: boolean;
  segmentId: string;
}

export interface RoadGraph {
  nodes: Map<string, GraphNode>;
  adjacency: Map<string, GraphEdge[]>;
}

interface RawSegment {
  from: string;
  to: string;
  isShaded: boolean;
  isAccessible: boolean;
  isBlocked: boolean;
  segmentId: string;
}

function projectPointOntoSegment(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): { t: number; projected: [number, number]; distMeters: number } {
  // Proyeksi planar lokal di sekitar Polindra (sangat akurat untuk radius < 1 km).
  const cosLat = Math.cos((p[1] * Math.PI) / 180);
  const scaleLng = 111320 * cosLat;
  const scaleLat = 110574;

  const ax = a[0] * scaleLng;
  const ay = a[1] * scaleLat;
  const bx = b[0] * scaleLng;
  const by = b[1] * scaleLat;
  const px = p[0] * scaleLng;
  const py = p[1] * scaleLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return { t: 0, projected: a, distMeters: Math.hypot(px - ax, py - ay) };
  }

  const rawT = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const projX = ax + t * dx;
  const projY = ay + t * dy;

  return {
    t,
    projected: [projX / scaleLng, projY / scaleLat],
    distMeters: Math.hypot(px - projX, py - projY),
  };
}

function findOrCreateSnappedNode(
  nodes: Map<string, GraphNode>,
  coord: [number, number],
  snapToleranceMeters: number,
  counter: { value: number },
): string {
  const targetPoint = point(coord);
  let closestId: string | null = null;
  let closestDist = snapToleranceMeters;

  for (const node of nodes.values()) {
    const d = distance(targetPoint, point(node.coord), { units: 'meters' });
    if (d <= closestDist) {
      closestDist = d;
      closestId = node.id;
    }
  }

  if (closestId) {
    return closestId;
  }

  const id = `n-${counter.value++}`;
  nodes.set(id, { id, coord });
  return id;
}

/**
 * Membangun graf jalan tak-berarah dari fitur segmen LineString.
 * - Auto-Snap: menggabungkan node dengan jarak <= snapToleranceMeters.
 * - T-Junction Resolver: memecah segmen bila ada node lain <= snapToleranceMeters dari badan segmen.
 */
export function buildRoadGraph(
  segments: PathSegmentFeature[],
  snapToleranceMeters: number = DEFAULT_SNAP_TOLERANCE_METERS,
): RoadGraph {
  const nodes = new Map<string, GraphNode>();
  const counter = { value: 1 };
  let workingSegments: RawSegment[] = [];

  for (const seg of segments) {
    const [start, end] = seg.geometry.coordinates;
    if (!start || !end) continue;

    const fromId = findOrCreateSnappedNode(nodes, start, snapToleranceMeters, counter);
    const toId = findOrCreateSnappedNode(nodes, end, snapToleranceMeters, counter);
    if (fromId === toId) continue;

    workingSegments.push({
      from: fromId,
      to: toId,
      isShaded: seg.properties.is_shaded,
      isAccessible: seg.properties.is_accessible,
      isBlocked: seg.properties.is_blocked,
      segmentId: seg.properties.id,
    });
  }

  // T-Junction Resolver: pecah segmen ketika ujung garis lain berada <= 6 m dari tengah segmen.
  const maxPasses = 3;
  for (let pass = 0; pass < maxPasses; pass++) {
    let didSplit = false;
    const nextSegments: RawSegment[] = [];

    for (const seg of workingSegments) {
      const nodeA = nodes.get(seg.from);
      const nodeB = nodes.get(seg.to);
      if (!nodeA || !nodeB) continue;

      let bestNodeId: string | null = null;
      let bestDist = snapToleranceMeters;

      for (const node of nodes.values()) {
        if (node.id === seg.from || node.id === seg.to) continue;

        const { t, distMeters } = projectPointOntoSegment(node.coord, nodeA.coord, nodeB.coord);
        if (t > 0.01 && t < 0.99 && distMeters <= bestDist) {
          bestDist = distMeters;
          bestNodeId = node.id;
        }
      }

      if (bestNodeId) {
        didSplit = true;
        nextSegments.push(
          {
            from: seg.from,
            to: bestNodeId,
            isShaded: seg.isShaded,
            isAccessible: seg.isAccessible,
            isBlocked: seg.isBlocked,
            segmentId: seg.segmentId,
          },
          {
            from: bestNodeId,
            to: seg.to,
            isShaded: seg.isShaded,
            isAccessible: seg.isAccessible,
            isBlocked: seg.isBlocked,
            segmentId: seg.segmentId,
          },
        );
      } else {
        nextSegments.push(seg);
      }
    }

    workingSegments = nextSegments;
    if (!didSplit) break;
  }

  const adjacency = new Map<string, GraphEdge[]>();
  const ensureList = (id: string) => {
    let list = adjacency.get(id);
    if (!list) {
      list = [];
      adjacency.set(id, list);
    }
    return list;
  };

  const seenEdges = new Map<string, GraphEdge>();

  for (const seg of workingSegments) {
    if (seg.from === seg.to) continue;
    const nodeA = nodes.get(seg.from);
    const nodeB = nodes.get(seg.to);
    if (!nodeA || !nodeB) continue;

    const edgeKey = seg.from < seg.to ? `${seg.from}|${seg.to}` : `${seg.to}|${seg.from}`;
    const dist = distance(point(nodeA.coord), point(nodeB.coord), { units: 'meters' });
    if (dist < 0.5) continue;

    const existing = seenEdges.get(edgeKey);
    if (existing) {
      if (seg.isShaded) existing.isShaded = true;
      continue;
    }

    const forwardEdge: GraphEdge = {
      from: seg.from,
      to: seg.to,
      distanceMeters: dist,
      isShaded: seg.isShaded,
      isAccessible: seg.isAccessible,
      isBlocked: seg.isBlocked,
      segmentId: seg.segmentId,
    };
    seenEdges.set(edgeKey, forwardEdge);

    ensureList(seg.from).push(forwardEdge);
    ensureList(seg.to).push({
      ...forwardEdge,
      from: seg.to,
      to: seg.from,
    });
  }

  return { nodes, adjacency };
}

function findNearestNodeId(graph: RoadGraph, coord: [number, number]): string | null {
  const target = point(coord);
  let bestId: string | null = null;
  let bestDist = Infinity;

  for (const node of graph.nodes.values()) {
    const edges = graph.adjacency.get(node.id);
    if (!edges || edges.length === 0) continue;

    const d = distance(target, point(node.coord), { units: 'meters' });
    if (d < bestDist) {
      bestDist = d;
      bestId = node.id;
    }
  }

  return bestId;
}

function findNearestNodeToBuilding(
  graph: RoadGraph,
  building: BuildingFeature,
): string | null {
  const ring = building.geometry.coordinates[0] ?? [];
  const vertices = ring.length > 1 ? ring.slice(0, -1) : ring;
  if (vertices.length === 0) return null;

  // Titik referensi mencakup seluruh sudut + centroid gedung agar memilih pintu masuk terdekat.
  const [sumLng, sumLat] = vertices.reduce<[number, number]>(
    (acc, c) => [acc[0] + (c[0] ?? 0), acc[1] + (c[1] ?? 0)],
    [0, 0],
  );
  const refs: [number, number][] = [
    [sumLng / vertices.length, sumLat / vertices.length],
    ...vertices.map((c): [number, number] => [c[0] ?? 0, c[1] ?? 0]),
  ];

  let bestNodeId: string | null = null;
  let bestDist = Infinity;

  for (const node of graph.nodes.values()) {
    const edges = graph.adjacency.get(node.id);
    if (!edges || edges.length === 0) continue;

    const nodePoint = point(node.coord);
    for (const ref of refs) {
      const d = distance(nodePoint, point(ref), { units: 'meters' });
      if (d < bestDist) {
        bestDist = d;
        bestNodeId = node.id;
      }
    }
  }

  return bestNodeId;
}

export function computeAStarRoute(
  graph: RoadGraph,
  startCoords: [number, number],
  targetBuilding: BuildingFeature,
  mode: RouteMode,
  blockedSegmentIds: ReadonlySet<string> = new Set(),
): RouteResult | null {
  const startNodeId = findNearestNodeId(graph, startCoords);
  const goalNodeId = findNearestNodeToBuilding(graph, targetBuilding);
  if (!startNodeId || !goalNodeId) return null;

  const goalNode = graph.nodes.get(goalNodeId);
  if (!goalNode) return null;

  if (startNodeId === goalNodeId) {
    const node = graph.nodes.get(startNodeId);
    if (!node) return null;
    return {
      geojson: {
        type: 'Feature',
        properties: { mode },
        geometry: {
          type: 'LineString',
          coordinates: [node.coord, node.coord],
        },
      },
      totalDistanceMeters: 0,
      estimatedTimeSeconds: 0,
      shadedPercentage: 100,
      nodeIds: [startNodeId],
    };
  }

  const openSet = new Set<string>([startNodeId]);
  const cameFrom = new Map<string, { prevNode: string; edge: GraphEdge }>();
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const fScore = new Map<string, number>([
    [
      startNodeId,
      distance(point(graph.nodes.get(startNodeId)!.coord), point(goalNode.coord), {
        units: 'meters',
      }),
    ],
  ]);

  while (openSet.size > 0) {
    let currentId: string | null = null;
    let lowestF = Infinity;

    for (const id of openSet) {
      const score = fScore.get(id) ?? Infinity;
      if (score < lowestF) {
        lowestF = score;
        currentId = id;
      }
    }

    if (!currentId) break;

    if (currentId === goalNodeId) {
      const nodeIds: string[] = [currentId];
      const coordinates: [number, number][] = [graph.nodes.get(currentId)!.coord];
      let totalDistanceMeters = 0;
      let shadedDistanceMeters = 0;

      let cursor = currentId;
      while (cameFrom.has(cursor)) {
        const step = cameFrom.get(cursor)!;
        totalDistanceMeters += step.edge.distanceMeters;
        if (step.edge.isShaded) {
          shadedDistanceMeters += step.edge.distanceMeters;
        }
        cursor = step.prevNode;
        nodeIds.push(cursor);
        coordinates.push(graph.nodes.get(cursor)!.coord);
      }

      nodeIds.reverse();
      coordinates.reverse();

      const shadedPercentage =
        totalDistanceMeters > 0
          ? Math.round((shadedDistanceMeters / totalDistanceMeters) * 100)
          : 0;

      return {
        geojson: {
          type: 'Feature',
          properties: { mode },
          geometry: {
            type: 'LineString',
            coordinates,
          },
        },
        totalDistanceMeters: Math.round(totalDistanceMeters),
        estimatedTimeSeconds: Math.round(totalDistanceMeters / WALK_SPEED_METERS_PER_SEC),
        shadedPercentage,
        nodeIds,
      };
    }

    openSet.delete(currentId);
    const currentG = gScore.get(currentId) ?? Infinity;
    const neighbors = graph.adjacency.get(currentId) ?? [];

    for (const edge of neighbors) {
      if (edge.isBlocked || !edge.isAccessible || blockedSegmentIds.has(edge.segmentId)) {
        continue;
      }

      const penalty = mode === 'shaded' && !edge.isShaded ? UNSHADED_PENALTY_MULTIPLIER : 1;
      const tentativeG = currentG + edge.distanceMeters * penalty;

      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, { prevNode: currentId, edge });
        gScore.set(edge.to, tentativeG);

        const neighborCoord = graph.nodes.get(edge.to)?.coord;
        const h = neighborCoord
          ? distance(point(neighborCoord), point(goalNode.coord), { units: 'meters' })
          : 0;
        fScore.set(edge.to, tentativeG + h);
        openSet.add(edge.to);
      }
    }
  }

  return null;
}
