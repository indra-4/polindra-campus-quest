export type BuildingCategory = 'akademik' | 'layanan' | 'fasilitas';

export type RouteMode = 'fastest' | 'shaded';

export interface BuildingProperties {
  id: string;
  name: string;
  category: BuildingCategory;
  height: number;
  color: string;
  description: string;
}

export interface BuildingFeature {
  type: 'Feature';
  id?: string | number;
  properties: BuildingProperties;
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface BuildingFeatureCollection {
  type: 'FeatureCollection';
  features: BuildingFeature[];
}

export interface PathSegmentProperties {
  id: string;
  is_shaded: boolean;
  is_accessible: boolean;
  is_blocked: boolean;
}

export interface PathSegmentFeature {
  type: 'Feature';
  id: number;
  properties: PathSegmentProperties;
  geometry: {
    type: 'LineString';
    coordinates: [[number, number], [number, number]];
  };
}

export interface PathSegmentCollection {
  type: 'FeatureCollection';
  features: PathSegmentFeature[];
}

export interface RouteResult {
  geojson: {
    type: 'Feature';
    properties: {
      mode: RouteMode;
    };
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
  };
  totalDistanceMeters: number;
  estimatedTimeSeconds: number;
  shadedPercentage: number;
  nodeIds: string[];
}

export interface CampusData {
  buildings: BuildingFeature[];
  buildingCollection: BuildingFeatureCollection;
  pathSegments: PathSegmentFeature[];
  pathCollection: PathSegmentCollection;
}

export interface QuestQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuestDefinition {
  id: string;
  order: number;
  targetBuildingId: string;
  title: string;
  npcName: string;
  npcRole: string;
  npcAvatarEmoji: string;
  dialogues: string[];
  quiz: QuestQuiz;
  xpReward: number;
  pointReward: number;
  badgeName: string;
}
