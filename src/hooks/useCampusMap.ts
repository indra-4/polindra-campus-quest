import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type LngLatBoundsLike,
  type MapGeoJSONFeature,
  type MapMouseEvent,
} from 'maplibre-gl';
import { ORIENTATION_QUESTS } from '../data/quests';
import { useGameStore } from '../store/gameStore';
import type {
  BuildingCategory,
  BuildingFeature,
  BuildingFeatureCollection,
  BuildingProperties,
  PathSegmentCollection,
  PathSegmentFeature,
  RouteResult,
} from '../types/campus';
import { buildRoadGraph, computeAStarRoute, type RoadGraph } from '../utils/astar';
import { loadCampusData } from '../utils/campusData';
import {
  buildCampusGroundCollection,
  buildLapanganUpacaraCollection,
  buildTreeDecorations,
  findBuildingEntranceCoord,
  FLAG_POLE_COORD,
  getBuildingRoofColor,
} from '../utils/campusDecor';

const POLINDRA_CENTER: [number, number] = [108.28135, -6.40858];

export const CAMPUS_BOUNDS = {
  minLng: 108.2775,
  maxLng: 108.2855,
  minLat: -6.4122,
  maxLat: -6.4043,
} as const;

const CAMPUS_MAX_BOUNDS: LngLatBoundsLike = [
  [CAMPUS_BOUNDS.minLng, CAMPUS_BOUNDS.minLat],
  [CAMPUS_BOUNDS.maxLng, CAMPUS_BOUNDS.maxLat],
];

const BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const GROUND_SOURCE_ID = 'polindra-ground';
const COURTYARD_SOURCE_ID = 'polindra-courtyard';
const TREE_SHADOWS_SOURCE_ID = 'polindra-tree-shadows';
const TREE_TRUNKS_SOURCE_ID = 'polindra-tree-trunks';
const TREE_LOWER_SOURCE_ID = 'polindra-tree-lower';
const TREE_UPPER_SOURCE_ID = 'polindra-tree-upper';
const BUILDINGS_SOURCE_ID = 'polindra-buildings';
const LABELS_SOURCE_ID = 'polindra-buildings-labels';
const PATHS_SOURCE_ID = 'polindra-paths';
const BLOCKED_ICONS_SOURCE_ID = 'polindra-paths-blocked-icons';
const ROUTE_SOURCE_ID = 'polindra-route';

const GROUND_FILL_LAYER_ID = 'polindra-ground-fill';
const GROUND_BORDER_LAYER_ID = 'polindra-ground-border';
const COURTYARD_FILL_LAYER_ID = 'polindra-courtyard-fill';
const COURTYARD_BORDER_LAYER_ID = 'polindra-courtyard-border';
const COURTYARD_LABEL_LAYER_ID = 'polindra-courtyard-label';
const TREE_SHADOW_LAYER_ID = 'polindra-tree-shadow-layer';
const TREE_TRUNK_LAYER_ID = 'polindra-tree-trunk-layer';
const TREE_LOWER_LAYER_ID = 'polindra-tree-lower-layer';
const TREE_UPPER_LAYER_ID = 'polindra-tree-upper-layer';
const PATHS_CASING_LAYER_ID = 'polindra-paths-casing';
const PATHS_SURFACE_LAYER_ID = 'polindra-paths-surface';
const PATHS_SHADE_DASH_LAYER_ID = 'polindra-paths-shade-dash';
const PATHS_BLOCKED_CASING_LAYER_ID = 'polindra-paths-blocked-casing';
const PATHS_BLOCKED_LAYER_ID = 'polindra-paths-blocked';
const PATHS_BLOCKED_ICON_BG_LAYER_ID = 'polindra-paths-blocked-icon-bg';
const PATHS_BLOCKED_ICON_TEXT_LAYER_ID = 'polindra-paths-blocked-icon-text';
const PATHS_HIT_LAYER_ID = 'polindra-paths-hit';
const ROUTE_GLOW_LAYER_ID = 'polindra-route-glow';
const ROUTE_CORE_LAYER_ID = 'polindra-route-core';
const ROUTE_DASH_LAYER_ID = 'polindra-route-dash';
const OUTLINE_LAYER_ID = 'polindra-buildings-outline';
const EXTRUSION_LAYER_ID = 'polindra-buildings-3d';
const ROOF_LAYER_ID = 'polindra-buildings-roof';
const LABEL_LAYER_ID = 'polindra-buildings-labels';

const DASH_ANIMATION_SEQUENCE: number[][] = [
  [0, 2, 3],
  [0.5, 2, 2.5],
  [1, 2, 2],
  [1.5, 2, 1.5],
  [2, 2, 1],
  [2.5, 2, 0.5],
  [0, 0.5, 2, 2.5],
  [0, 1, 2, 2],
  [0, 1.5, 2, 1.5],
  [0, 2, 2, 1],
  [0, 2.5, 2, 0.5],
];

const EMPTY_BLOCKED_ICONS_FC = {
  type: 'FeatureCollection' as const,
  features: [] as Array<{
    type: 'Feature';
    properties: { id: string };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }>,
};

const EMPTY_ROUTE_FC = {
  type: 'FeatureCollection' as const,
  features: [] as RouteResult['geojson'][],
};

function isBuildingCategory(value: unknown): value is BuildingCategory {
  return value === 'akademik' || value === 'layanan' || value === 'fasilitas';
}

interface UseCampusMapOptions {
  onSelectBuilding: (building: BuildingProperties | null) => void;
}

interface BuildingCentroidCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      name: string;
      height: number;
    };
    geometry: {
      type: 'Point';
      coordinates: [number, number];
    };
  }>;
}

function parseBuildingProperties(feature: MapGeoJSONFeature): BuildingProperties | null {
  const props = feature.properties;
  if (!props) return null;

  const height = Number(props.height);
  if (typeof props.id !== 'string' || typeof props.name !== 'string' || Number.isNaN(height)) {
    return null;
  }

  return {
    id: props.id,
    name: props.name,
    category: isBuildingCategory(props.category) ? props.category : 'fasilitas',
    height,
    color: typeof props.color === 'string' ? props.color : '#7DD3FC',
    description: typeof props.description === 'string' ? props.description : '',
  };
}

function computePolygonCentroids(data: BuildingFeatureCollection): BuildingCentroidCollection {
  return {
    type: 'FeatureCollection',
    features: data.features.map((feature) => {
      const ring = feature.geometry.coordinates[0] ?? [];
      const points = ring.length > 1 ? ring.slice(0, -1) : ring;
      const count = points.length || 1;
      const [sumLng, sumLat] = points.reduce<[number, number]>(
        (acc, coord) => [acc[0] + (coord[0] ?? 0), acc[1] + (coord[1] ?? 0)],
        [0, 0],
      );

      return {
        type: 'Feature',
        properties: {
          name: feature.properties.name,
          height: feature.properties.height,
        },
        geometry: {
          type: 'Point',
          coordinates: [sumLng / count, sumLat / count],
        },
      };
    }),
  };
}

function buildUpdatedPathsCollection(
  segments: PathSegmentFeature[],
  blockedIds: ReadonlySet<string>,
): PathSegmentCollection {
  return {
    type: 'FeatureCollection',
    features: segments.map((seg) => ({
      ...seg,
      properties: {
        ...seg.properties,
        is_blocked: seg.properties.is_blocked || blockedIds.has(seg.properties.id),
      },
    })),
  };
}

function buildBlockedIconsCollection(
  segments: PathSegmentFeature[],
  blockedIds: ReadonlySet<string>,
) {
  return {
    type: 'FeatureCollection' as const,
    features: segments
      .filter((seg) => seg.properties.is_blocked || blockedIds.has(seg.properties.id))
      .map((seg) => {
        const [a, b] = seg.geometry.coordinates;
        return {
          type: 'Feature' as const,
          properties: { id: seg.properties.id },
          geometry: {
            type: 'Point' as const,
            coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number],
          },
        };
      }),
  };
}

function createPlayerMarkerElement(): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'player-marker';
  root.setAttribute('aria-label', 'Avatar mahasiswa');

  const pulse = document.createElement('div');
  pulse.className = 'player-marker__pulse';

  const badge = document.createElement('div');
  badge.className = 'player-marker__badge';
  badge.textContent = '🧑‍🎓';

  root.appendChild(pulse);
  root.appendChild(badge);
  return root;
}

function updateQuestMarkerAppearance(
  innerEl: HTMLDivElement,
  badgeEl: HTMLDivElement,
  questId: string,
  activeQuestId: string | null,
  completedIds: ReadonlySet<string>,
) {
  if (completedIds.has(questId)) {
    innerEl.className = 'quest-marker-inner';
    badgeEl.className = 'quest-marker-badge quest-marker-badge--done';
    badgeEl.textContent = '✓';
    innerEl.setAttribute('aria-label', 'Quest selesai');
  } else if (activeQuestId === questId) {
    innerEl.className = 'quest-marker-inner quest-marker-inner--active';
    badgeEl.className = 'quest-marker-badge quest-marker-badge--active';
    badgeEl.textContent = '!';
    innerEl.setAttribute('aria-label', 'Klik untuk memulai quest');
  } else {
    innerEl.className = 'quest-marker-inner quest-marker-inner--hidden';
    badgeEl.textContent = '';
  }
}

export function useCampusMap({ onSelectBuilding }: UseCampusMapOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const flagMarkerRef = useRef<maplibregl.Marker | null>(null);
  const questMarkersRef = useRef<
    Array<{
      questId: string;
      marker: maplibregl.Marker;
      innerEl: HTMLDivElement;
      badgeEl: HTMLDivElement;
    }>
  >([]);
  const buildingsRef = useRef<BuildingFeature[]>([]);
  const pathSegmentsRef = useRef<PathSegmentFeature[]>([]);
  const graphRef = useRef<RoadGraph | null>(null);
  const selectedIdRef = useRef<string | number | null>(null);
  const onSelectRef = useRef(onSelectBuilding);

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

    const blockedSet = new Set(state.blockedSegmentIds);
    const route = computeAStarRoute(
      graph,
      state.playerCoords,
      target,
      state.routeMode,
      blockedSet,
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const abortController = new AbortController();

    const map = new maplibregl.Map({
      container,
      style: BASEMAP_STYLE_URL,
      center: POLINDRA_CENTER,
      zoom: 17.5,
      minZoom: 15.5,
      maxZoom: 20,
      pitch: 58,
      bearing: -90,
      maxBounds: CAMPUS_MAX_BOUNDS,
      attributionControl: { compact: true },
    });

    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    const initialCoords = useGameStore.getState().playerCoords;
    const playerMarker = new maplibregl.Marker({
      element: createPlayerMarkerElement(),
      anchor: 'center',
    })
      .setLngLat(initialCoords)
      .addTo(map);
    markerRef.current = playerMarker;

    let dashFrameId = 0;
    let dashStep = 0;
    let lastDashTick = 0;

    const stopDashAnimation = () => {
      if (dashFrameId !== 0) {
        cancelAnimationFrame(dashFrameId);
        dashFrameId = 0;
      }
    };

    const startDashAnimation = () => {
      if (dashFrameId !== 0) return;

      const animateDash = (now: number) => {
        if (!useGameStore.getState().activeRoute) {
          stopDashAnimation();
          return;
        }
        if (now - lastDashTick >= 90 && map.getLayer(ROUTE_DASH_LAYER_ID)) {
          lastDashTick = now;
          dashStep = (dashStep + 1) % DASH_ANIMATION_SEQUENCE.length;
          map.setPaintProperty(
            ROUTE_DASH_LAYER_ID,
            'line-dasharray',
            DASH_ANIMATION_SEQUENCE[dashStep],
          );
        }
        dashFrameId = requestAnimationFrame(animateDash);
      };

      dashFrameId = requestAnimationFrame(animateDash);
    };

    // Sinkronkan posisi avatar, status blokir jalan, dan rute A* tanpa re-init MapLibre.
    const unsubscribeStore = useGameStore.subscribe((state, prevState) => {
      if (state.playerCoords !== prevState.playerCoords) {
        playerMarker.setLngLat(state.playerCoords);
        if (state.followPlayer) {
          map.easeTo({
            center: state.playerCoords,
            duration: 150,
            easing: (t) => t,
          });
        }
      }

      if (state.blockedSegmentIds !== prevState.blockedSegmentIds) {
        const blockedSet = new Set(state.blockedSegmentIds);
        const pathSource = map.getSource(PATHS_SOURCE_ID) as GeoJSONSource | undefined;
        if (pathSource) {
          pathSource.setData(buildUpdatedPathsCollection(pathSegmentsRef.current, blockedSet));
        }
        const iconsSource = map.getSource(BLOCKED_ICONS_SOURCE_ID) as GeoJSONSource | undefined;
        if (iconsSource) {
          iconsSource.setData(buildBlockedIconsCollection(pathSegmentsRef.current, blockedSet));
        }
      }

      if (
        state.destinationBuildingId !== prevState.destinationBuildingId ||
        state.routeMode !== prevState.routeMode ||
        state.blockedSegmentIds !== prevState.blockedSegmentIds
      ) {
        recomputeRoute();
      }

      if (state.activeRoute !== prevState.activeRoute) {
        const routeSource = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;
        if (routeSource) {
          routeSource.setData(
            state.activeRoute
              ? {
                  type: 'FeatureCollection',
                  features: [state.activeRoute.geojson],
                }
              : EMPTY_ROUTE_FC,
          );
        }
        if (state.activeRoute) {
          startDashAnimation();
        } else {
          stopDashAnimation();
        }
      }

      if (
        state.activeQuestId !== prevState.activeQuestId ||
        state.completedQuestIds !== prevState.completedQuestIds
      ) {
        const completedSet = new Set(state.completedQuestIds);
        for (const entry of questMarkersRef.current) {
          updateQuestMarkerAppearance(
            entry.innerEl,
            entry.badgeEl,
            entry.questId,
            state.activeQuestId,
            completedSet,
          );
        }
      }
    });

    const clearSelection = () => {
      if (selectedIdRef.current !== null && map.getSource(BUILDINGS_SOURCE_ID)) {
        map.setFeatureState(
          { source: BUILDINGS_SOURCE_ID, id: selectedIdRef.current },
          { selected: false },
        );
        selectedIdRef.current = null;
      }
      onSelectRef.current(null);
    };

    const handleBuildingClick = (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
      // Saat mode renovasi aktif, jangan ganggu klik penutupan jalan.
      if (useGameStore.getState().renovationMode) return;

      const feature = e.features?.[0];
      if (!feature || feature.id === undefined) return;

      const parsed = parseBuildingProperties(feature);
      if (!parsed) return;

      if (selectedIdRef.current !== null && selectedIdRef.current !== feature.id) {
        map.setFeatureState(
          { source: BUILDINGS_SOURCE_ID, id: selectedIdRef.current },
          { selected: false },
        );
      }

      selectedIdRef.current = feature.id;
      map.setFeatureState({ source: BUILDINGS_SOURCE_ID, id: feature.id }, { selected: true });
      onSelectRef.current(parsed);
    };

    const handlePathClick = (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
      if (!useGameStore.getState().renovationMode) return;
      const feature = e.features?.[0];
      const segId = feature?.properties?.id;
      if (typeof segId !== 'string') return;
      useGameStore.getState().toggleBlockedSegment(segId);
    };

    const handleMapClick = (e: MapMouseEvent) => {
      if (useGameStore.getState().renovationMode) return;
      if (!map.getLayer(EXTRUSION_LAYER_ID)) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: [EXTRUSION_LAYER_ID] });
      if (hits.length === 0) {
        clearSelection();
      }
    };

    const handlePointerEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handlePointerLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('load', async () => {
      try {
        const campus = await loadCampusData(abortController.signal);
        if (abortController.signal.aborted) return;

        buildingsRef.current = campus.buildings;
        pathSegmentsRef.current = campus.pathSegments;
        graphRef.current = buildRoadGraph(campus.pathSegments);
        setBuildings(campus.buildings);

        // Tambahkan warna atap unik tiap gedung untuk efek diorama bertingkat.
        const decoratedBuildings = {
          type: 'FeatureCollection' as const,
          features: campus.buildings.map((b, idx) => ({
            ...b,
            properties: {
              ...b.properties,
              roofColor: getBuildingRoofColor(b.properties.id, idx),
              roofTopHeight: b.properties.height + 2,
            },
          })),
        };

        const trees = buildTreeDecorations(campus.buildings, campus.pathSegments);

        // Pencahayaan hangat terarah agar sisi gedung & pohon 3D tampak tegas dan berdimensi.
        map.setLight({
          anchor: 'viewport',
          color: '#fff7ed',
          intensity: 0.62,
          position: [1.5, 225, 36],
        });

        const initialBlockedSet = new Set(useGameStore.getState().blockedSegmentIds);

        map.addSource(GROUND_SOURCE_ID, {
          type: 'geojson',
          data: buildCampusGroundCollection(),
        });

        map.addSource(COURTYARD_SOURCE_ID, {
          type: 'geojson',
          data: buildLapanganUpacaraCollection(),
        });

        map.addSource(TREE_SHADOWS_SOURCE_ID, {
          type: 'geojson',
          data: trees.shadows,
        });

        map.addSource(TREE_TRUNKS_SOURCE_ID, {
          type: 'geojson',
          data: trees.trunks,
        });

        map.addSource(TREE_LOWER_SOURCE_ID, {
          type: 'geojson',
          data: trees.lowerCanopies,
        });

        map.addSource(TREE_UPPER_SOURCE_ID, {
          type: 'geojson',
          data: trees.upperCanopies,
        });

        map.addSource(PATHS_SOURCE_ID, {
          type: 'geojson',
          data: buildUpdatedPathsCollection(campus.pathSegments, initialBlockedSet),
        });

        map.addSource(BLOCKED_ICONS_SOURCE_ID, {
          type: 'geojson',
          data:
            initialBlockedSet.size > 0
              ? buildBlockedIconsCollection(campus.pathSegments, initialBlockedSet)
              : EMPTY_BLOCKED_ICONS_FC,
        });

        map.addSource(ROUTE_SOURCE_ID, {
          type: 'geojson',
          data: EMPTY_ROUTE_FC,
        });

        map.addSource(BUILDINGS_SOURCE_ID, {
          type: 'geojson',
          data: decoratedBuildings,
        });

        map.addSource(LABELS_SOURCE_ID, {
          type: 'geojson',
          data: computePolygonCentroids(campus.buildingCollection),
        });

        // 1. Gedung 3D Bertingkat: Dinding krem hangat + Atap warna-warni (Rooftop Cap).
        map.addLayer({
          id: OUTLINE_LAYER_ID,
          type: 'line',
          source: BUILDINGS_SOURCE_ID,
          paint: {
            'line-color': [
              'case',
              ['boolean', ['feature-state', 'selected'], false],
              '#b45309',
              'rgba(74, 44, 29, 0.35)',
            ],
            'line-width': [
              'case',
              ['boolean', ['feature-state', 'selected'], false],
              3.5,
              1.6,
            ],
          },
        });

        map.addLayer({
          id: EXTRUSION_LAYER_ID,
          type: 'fill-extrusion',
          source: BUILDINGS_SOURCE_ID,
          paint: {
            'fill-extrusion-color': [
              'case',
              ['boolean', ['feature-state', 'selected'], false],
              '#fde68a',
              '#faf0dc',
            ],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.99,
            'fill-extrusion-vertical-gradient': true,
          },
        });

        map.addLayer({
          id: ROOF_LAYER_ID,
          type: 'fill-extrusion',
          source: BUILDINGS_SOURCE_ID,
          paint: {
            'fill-extrusion-color': [
              'case',
              ['boolean', ['feature-state', 'selected'], false],
              '#f59e0b',
              ['get', 'roofColor'],
            ],
            'fill-extrusion-height': ['get', 'roofTopHeight'],
            'fill-extrusion-base': ['get', 'height'],
            'fill-extrusion-opacity': 0.99,
            'fill-extrusion-vertical-gradient': true,
          },
        });

        // 2. Area rumput kampus Polindra & Lapangan Upacara (DI BAWAH jalan & gedung via beforeId).
        map.addLayer(
          {
            id: GROUND_FILL_LAYER_ID,
            type: 'fill',
            source: GROUND_SOURCE_ID,
            paint: {
              'fill-color': '#9ae295',
              'fill-opacity': 0.9,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: GROUND_BORDER_LAYER_ID,
            type: 'line',
            source: GROUND_SOURCE_ID,
            paint: {
              'line-color': '#65b368',
              'line-width': 3,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: COURTYARD_FILL_LAYER_ID,
            type: 'fill',
            source: COURTYARD_SOURCE_ID,
            paint: {
              'fill-color': '#ede0c8',
              'fill-opacity': 0.95,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: COURTYARD_BORDER_LAYER_ID,
            type: 'line',
            source: COURTYARD_SOURCE_ID,
            paint: {
              'line-color': '#b08968',
              'line-width': 2,
              'line-dasharray': [2, 1.5],
            },
          },
          OUTLINE_LAYER_ID,
        );

        // 3. Jalan paving hangat ala game (pinggiran #d4be90 + permukaan #f3e5c3).
        map.addLayer(
          {
            id: PATHS_CASING_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            filter: ['!=', ['get', 'is_blocked'], true],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': ['case', ['get', 'is_shaded'], '#5f9e60', '#d4be90'],
              'line-width': ['case', ['get', 'is_shaded'], 12, 11],
              'line-opacity': 0.95,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: PATHS_SURFACE_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            filter: ['!=', ['get', 'is_blocked'], true],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': ['case', ['get', 'is_shaded'], '#eaf4e6', '#f3e5c3'],
              'line-width': 7,
              'line-opacity': 0.98,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: PATHS_SHADE_DASH_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            filter: ['all', ['!=', ['get', 'is_blocked'], true], ['==', ['get', 'is_shaded'], true]],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#4d7c4f',
              'line-width': 1.8,
              'line-dasharray': [1.6, 2.4],
              'line-opacity': 0.65,
            },
          },
          OUTLINE_LAYER_ID,
        );

        // Segmen jalan diblokir (casing merah lembut + garis merah putus-putus).
        map.addLayer(
          {
            id: PATHS_BLOCKED_CASING_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            filter: ['==', ['get', 'is_blocked'], true],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#7f1d1d',
              'line-width': 9,
              'line-opacity': 0.3,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: PATHS_BLOCKED_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            filter: ['==', ['get', 'is_blocked'], true],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#dc2626',
              'line-width': 5,
              'line-dasharray': [1.6, 1.4],
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: PATHS_HIT_LAYER_ID,
            type: 'line',
            source: PATHS_SOURCE_ID,
            paint: {
              'line-color': '#000000',
              'line-width': 26,
              'line-opacity': 0,
            },
          },
          OUTLINE_LAYER_ID,
        );

        // 4. Rute aktif A* glowing + garis alur putih animasi (di bawah gedung 3D).
        map.addLayer(
          {
            id: ROUTE_GLOW_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': ['case', ['==', ['get', 'mode'], 'shaded'], '#34d399', '#22d3ee'],
              'line-width': 14,
              'line-opacity': 0.42,
              'line-blur': 5,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: ROUTE_CORE_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': ['case', ['==', ['get', 'mode'], 'shaded'], '#059669', '#0891b2'],
              'line-width': 5.5,
              'line-opacity': 0.96,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer(
          {
            id: ROUTE_DASH_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#ffffff',
              'line-width': 2.5,
              'line-opacity': 0.92,
              'line-dasharray': [0, 2, 3],
            },
          },
          OUTLINE_LAYER_ID,
        );

        // 5. Dekorasi pepohonan 3D (bayangan tanah + batang + tajuk hijau bertingkat).
        map.addLayer(
          {
            id: TREE_SHADOW_LAYER_ID,
            type: 'circle',
            source: TREE_SHADOWS_SOURCE_ID,
            paint: {
              'circle-radius': 8,
              'circle-color': '#2f5d34',
              'circle-opacity': 0.24,
              'circle-blur': 0.6,
            },
          },
          OUTLINE_LAYER_ID,
        );

        map.addLayer({
          id: TREE_TRUNK_LAYER_ID,
          type: 'fill-extrusion',
          source: TREE_TRUNKS_SOURCE_ID,
          paint: {
            'fill-extrusion-color': '#7c5233',
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
          },
        });

        map.addLayer({
          id: TREE_LOWER_LAYER_ID,
          type: 'fill-extrusion',
          source: TREE_LOWER_SOURCE_ID,
          paint: {
            'fill-extrusion-color': '#3f8f46',
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': true,
          },
        });

        map.addLayer({
          id: TREE_UPPER_LAYER_ID,
          type: 'fill-extrusion',
          source: TREE_UPPER_SOURCE_ID,
          paint: {
            'fill-extrusion-color': '#5bb45e',
            'fill-extrusion-base': ['get', 'base'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-vertical-gradient': true,
          },
        });

        // Label Lapangan Upacara.
        map.addLayer({
          id: COURTYARD_LABEL_LAYER_ID,
          type: 'symbol',
          source: COURTYARD_SOURCE_ID,
          layout: {
            'text-field': 'Lapangan Upacara',
            'text-size': 9.5,
            'text-anchor': 'top',
            'text-offset': [0, 1.1],
            'text-allow-overlap': false,
          },
          paint: {
            'text-color': '#5c3d2e',
            'text-halo-color': '#fffbeb',
            'text-halo-width': 1.8,
          },
        });

        // Ikon silang peringatan merah di tengah setiap segmen jalan yang ditutup.
        map.addLayer({
          id: PATHS_BLOCKED_ICON_BG_LAYER_ID,
          type: 'circle',
          source: BLOCKED_ICONS_SOURCE_ID,
          paint: {
            'circle-radius': 9,
            'circle-color': '#dc2626',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
          },
        });

        map.addLayer({
          id: PATHS_BLOCKED_ICON_TEXT_LAYER_ID,
          type: 'symbol',
          source: BLOCKED_ICONS_SOURCE_ID,
          layout: {
            'text-field': '✕',
            'text-size': 11,
            'text-anchor': 'center',
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: {
            'text-color': '#ffffff',
          },
        });

        map.addLayer({
          id: LABEL_LAYER_ID,
          type: 'symbol',
          source: LABELS_SOURCE_ID,
          layout: {
            'text-field': ['get', 'name'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 15.5, 8.5, 17.5, 10, 19, 11.5],
            'text-anchor': 'center',
            'text-max-width': 7,
            'text-padding': 8,
            'text-allow-overlap': false,
            'text-ignore-placement': false,
          },
          paint: {
            'text-color': '#3b2416',
            'text-halo-color': '#fffbeb',
            'text-halo-width': 2.2,
          },
        });

        map.on('click', PATHS_HIT_LAYER_ID, handlePathClick);
        map.on('click', EXTRUSION_LAYER_ID, handleBuildingClick);
        map.on('click', handleMapClick);
        map.on('mouseenter', EXTRUSION_LAYER_ID, handlePointerEnter);
        map.on('mouseleave', EXTRUSION_LAYER_ID, handlePointerLeave);
        map.on('mouseenter', PATHS_HIT_LAYER_ID, handlePointerEnter);
        map.on('mouseleave', PATHS_HIT_LAYER_ID, handlePointerLeave);

        // Pasang ikon bendera merah putih di Lapangan Upacara.
        const flagOuter = document.createElement('div');
        flagOuter.className = 'flag-marker-anchor';
        const flagBadge = document.createElement('div');
        flagBadge.className = 'flag-marker-badge';
        flagBadge.textContent = '🇮🇩';
        flagOuter.appendChild(flagBadge);

        flagMarkerRef.current = new maplibregl.Marker({
          element: flagOuter,
          anchor: 'center',
        })
          .setLngLat(FLAG_POLE_COORD)
          .addTo(map);

        // Pasang marker Quest 2-lapis di tepi/pintu masuk gedung menghadap jalan terdekat.
        // outerEl WAJIB polos tanpa transform/animation agar koordinat MapLibre tidak tertimpa!
        const { activeQuestId, completedQuestIds } = useGameStore.getState();
        const completedSet = new Set(completedQuestIds);
        const createdMarkers: Array<{
          questId: string;
          marker: maplibregl.Marker;
          innerEl: HTMLDivElement;
          badgeEl: HTMLDivElement;
        }> = [];

        for (const quest of ORIENTATION_QUESTS) {
          const targetBuilding = campus.buildings.find(
            (b) => b.properties.id === quest.targetBuildingId,
          );
          if (!targetBuilding) continue;

          const outerEl = document.createElement('div');
          outerEl.className = 'quest-marker-anchor';

          const innerEl = document.createElement('div');
          innerEl.setAttribute('role', 'button');
          innerEl.setAttribute('tabindex', '0');
          innerEl.title = `Misi ${quest.order}: ${quest.title}`;

          const badgeEl = document.createElement('div');
          const npcEl = document.createElement('div');
          npcEl.className = 'quest-marker-npc';
          npcEl.textContent = quest.npcAvatarEmoji;

          innerEl.appendChild(badgeEl);
          innerEl.appendChild(npcEl);
          outerEl.appendChild(innerEl);

          innerEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const cur = useGameStore.getState();
            if (cur.activeQuestId === quest.id) {
              cur.openQuestModal(quest.id);
            }
          });

          updateQuestMarkerAppearance(innerEl, badgeEl, quest.id, activeQuestId, completedSet);

          const entranceCoord = findBuildingEntranceCoord(targetBuilding, campus.pathSegments);
          const marker = new maplibregl.Marker({
            element: outerEl,
            anchor: 'bottom',
            offset: [0, -4],
          })
            .setLngLat(entranceCoord)
            .addTo(map);

          createdMarkers.push({ questId: quest.id, marker, innerEl, badgeEl });
        }
        questMarkersRef.current = createdMarkers;

        recomputeRoute();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data kampus.');
      }
    });

    return () => {
      stopDashAnimation();
      unsubscribeStore();
      abortController.abort();
      for (const entry of questMarkersRef.current) {
        entry.marker.remove();
      }
      questMarkersRef.current = [];
      flagMarkerRef.current?.remove();
      flagMarkerRef.current = null;
      playerMarker.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
      selectedIdRef.current = null;
    };
  }, [recomputeRoute]);

  const clearSelectedBuilding = useCallback(() => {
    const map = mapRef.current;
    if (map && selectedIdRef.current !== null && map.getSource(BUILDINGS_SOURCE_ID)) {
      map.setFeatureState(
        { source: BUILDINGS_SOURCE_ID, id: selectedIdRef.current },
        { selected: false },
      );
      selectedIdRef.current = null;
    }
    onSelectRef.current(null);
  }, []);

  const selectBuildingFeature = useCallback((feature: BuildingFeature) => {
    const map = mapRef.current;
    if (map && feature.id !== undefined && map.getSource(BUILDINGS_SOURCE_ID)) {
      if (selectedIdRef.current !== null && selectedIdRef.current !== feature.id) {
        map.setFeatureState(
          { source: BUILDINGS_SOURCE_ID, id: selectedIdRef.current },
          { selected: false },
        );
      }
      selectedIdRef.current = feature.id;
      map.setFeatureState(
        { source: BUILDINGS_SOURCE_ID, id: feature.id },
        { selected: true },
      );
    }
    onSelectRef.current(feature.properties);
  }, []);

  const getBearing = useCallback(() => {
    return mapRef.current?.getBearing() ?? -90;
  }, []);

  return {
    containerRef,
    buildings,
    buildingsRef,
    error,
    clearSelectedBuilding,
    selectBuildingFeature,
    getBearing,
    recomputeRoute,
  };
}
