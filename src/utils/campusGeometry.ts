import {
  booleanPointInPolygon,
  lineString,
  point,
  pointToLineDistance,
  polygon,
  polygonToLine,
} from '@turf/turf';
import type { BuildingFeature } from '../types/campus';

export const INTERACTION_RADIUS_METERS = 22;

function distanceToBoundary(
  playerPoint: ReturnType<typeof point>,
  boundary: ReturnType<typeof polygonToLine>,
): number {
  const features = boundary.type === 'Feature' ? [boundary] : boundary.features;
  let minDistance = Infinity;

  for (const feat of features) {
    const geom = feat.geometry;
    if (geom.type === 'LineString') {
      const dist = pointToLineDistance(playerPoint, lineString(geom.coordinates), {
        units: 'meters',
      });
      minDistance = Math.min(minDistance, dist);
    } else if (geom.type === 'MultiLineString') {
      for (const segment of geom.coordinates) {
        const dist = pointToLineDistance(playerPoint, lineString(segment), {
          units: 'meters',
        });
        minDistance = Math.min(minDistance, dist);
      }
    }
  }

  return minDistance;
}

export function isInsideAnyBuilding(
  coords: [number, number],
  buildings: BuildingFeature[],
): boolean {
  const playerPoint = point(coords);
  return buildings.some((building) =>
    booleanPointInPolygon(playerPoint, polygon(building.geometry.coordinates)),
  );
}

export function findNearestBuildingWithinRadius(
  coords: [number, number],
  buildings: BuildingFeature[],
  maxDistanceMeters: number = INTERACTION_RADIUS_METERS,
): BuildingFeature | null {
  const playerPoint = point(coords);
  let nearest: BuildingFeature | null = null;
  let nearestDistance = maxDistanceMeters;

  for (const building of buildings) {
    const poly = polygon(building.geometry.coordinates);
    const distanceMeters = booleanPointInPolygon(playerPoint, poly)
      ? 0
      : distanceToBoundary(playerPoint, polygonToLine(poly));

    if (distanceMeters <= nearestDistance) {
      nearestDistance = distanceMeters;
      nearest = building;
    }
  }

  return nearest;
}
