import { distance, point } from '@turf/turf';
import type {
  BuildingCategory,
  BuildingFeature,
  CampusData,
  PathSegmentFeature,
} from '../types/campus';

const BUILDINGS_GEOJSON_URL = '/data/polindra_buildings.geojson';
const PATHS_GEOJSON_URL = '/data/polindra_paths.geojson';

const CATEGORY_COLORS: Record<BuildingCategory, string> = {
  akademik: '#7DD3FC',
  layanan: '#C4B5FD',
  fasilitas: '#86EFAC',
};

const BUILDING_DEFAULTS: Record<
  string,
  { name: string; category: BuildingCategory; height: number; description: string }
> = {
  'gedung-direktorat': {
    name: 'Gedung Direktorat / BAAK',
    category: 'layanan',
    height: 16,
    description:
      'Pusat administrasi utama Polindra tempat layanan akademik, kemahasiswaan, registrasi, dan kantor pimpinan berada.',
  },
  'gedung-teknik-informatika': {
    name: 'Gedung Teknik Informatika',
    category: 'akademik',
    height: 16,
    description:
      'Area perkuliahan dan laboratorium komputer Jurusan Teknik Informatika untuk praktikum pemrograman, jaringan, dan AI.',
  },
  'gedung-kesehatan': {
    name: 'Gedung Kesehatan',
    category: 'akademik',
    height: 14,
    description:
      'Gedung kuliah dan laboratorium simulasi praktik keperawatan bagi mahasiswa jurusan kesehatan.',
  },
  'student-center': {
    name: 'Student Center',
    category: 'fasilitas',
    height: 12,
    description:
      'Gedung Student Center (GSC) sebagai pusat kegiatan mahasiswa, sekretariat UKM, dan tempat penyelenggaraan acara kampus.',
  },
  musola: {
    name: 'Musola',
    category: 'fasilitas',
    height: 7,
    description:
      'Tempat ibadah bagi mahasiswa, dosen, dan civitas akademika yang berada di dekat gerbang depan Polindra.',
  },
  'gedung-teknik-mesin': {
    name: 'Gedung Teknik Mesin',
    category: 'akademik',
    height: 15,
    description:
      'Area perkuliahan, workshop, dan praktikum manufaktur serta permesinan Jurusan Teknik Mesin.',
  },
  'gedung-teknik-tptu': {
    name: 'Gedung Teknik TPTU',
    category: 'akademik',
    height: 15,
    description:
      'Gedung praktik dan ruang kuliah Jurusan Teknik Pendingin dan Tata Udara (TPTU) Polindra.',
  },
  'kantin-polindra': {
    name: 'Kantin Polindra',
    category: 'fasilitas',
    height: 6,
    description:
      'Area makan dan bersantai mahasiswa dengan beragam pilihan makanan dan minuman di lingkungan kampus.',
  },
};

interface RawFeature {
  type?: string;
  id?: string | number;
  properties?: Record<string, unknown> | null;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  } | null;
}

interface RawFeatureCollection {
  type?: string;
  features?: RawFeature[];
}

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeCategory(raw: unknown, fallback: BuildingCategory): BuildingCategory {
  if (typeof raw !== 'string') return fallback;
  const lower = raw.toLowerCase();
  if (lower === 'akademik') return 'akademik';
  if (lower === 'layanan' || lower === 'administrasi') return 'layanan';
  if (lower === 'fasilitas' || lower === 'kemahasiswaan') return 'fasilitas';
  return fallback;
}

function defaultIsShaded(a: [number, number], b: [number, number]): boolean {
  const midLng = (a[0] + b[0]) / 2;
  const midLat = (a[1] + b[1]) / 2;
  // Koridor utara di belakang Direktorat dan jalur teduh area barat (TI/TPTU/Mesin).
  const isNorthCorridor = midLat > -6.40828 && midLng < 108.28209;
  const isWestTreeCorridor = midLng < 108.28095 && midLat > -6.4089;
  return isNorthCorridor || isWestTreeCorridor;
}

function normalizeBuilding(raw: RawFeature, index: number): BuildingFeature | null {
  if (raw.geometry?.type !== 'Polygon' || !Array.isArray(raw.geometry.coordinates)) {
    return null;
  }

  const props = raw.properties ?? {};
  const rawId = typeof props.id === 'string' && props.id.trim() ? props.id : `gedung-${index + 1}`;
  const slug = toSlug(rawId);
  const preset = BUILDING_DEFAULTS[slug];

  const category = normalizeCategory(props.category, preset?.category ?? 'fasilitas');
  const height =
    typeof props.height === 'number' && !Number.isNaN(props.height)
      ? props.height
      : (preset?.height ?? 10);
  const name =
    typeof props.name === 'string' && props.name.trim()
      ? props.name
      : (preset?.name ?? rawId.replace(/-/g, ' '));
  const description =
    typeof props.description === 'string' && props.description.trim()
      ? props.description
      : (preset?.description ?? `Bangunan ${name} di area kampus Polindra.`);

  return {
    type: 'Feature',
    id: typeof raw.id === 'number' ? raw.id : index + 1,
    properties: {
      id: slug,
      name,
      category,
      height,
      color: CATEGORY_COLORS[category],
      description,
    },
    geometry: {
      type: 'Polygon',
      coordinates: raw.geometry.coordinates as number[][][],
    },
  };
}

function extractPathSegments(rawPaths: RawFeature[]): PathSegmentFeature[] {
  const segments: PathSegmentFeature[] = [];
  const seenPairs = new Set<string>();
  let numericId = 1;

  for (const raw of rawPaths) {
    if (raw.geometry?.type !== 'LineString' || !Array.isArray(raw.geometry.coordinates)) {
      continue;
    }

    const props = raw.properties ?? {};
    const coords = raw.geometry.coordinates as [number, number][];
    const hasShadedProp = typeof props.is_shaded === 'boolean';
    const isAccessible = typeof props.is_accessible === 'boolean' ? props.is_accessible : true;
    const isBlocked = typeof props.is_blocked === 'boolean' ? props.is_blocked : false;

    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      if (!a || !b) continue;

      // Lewati segmen duplikat yang sangat pendek (< 0.5 meter).
      if (distance(point(a), point(b), { units: 'meters' }) < 0.5) continue;

      const keyA = `${a[0].toFixed(6)},${a[1].toFixed(6)}`;
      const keyB = `${b[0].toFixed(6)},${b[1].toFixed(6)}`;
      const pairKey = keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const id = `path-seg-${numericId}`;
      segments.push({
        type: 'Feature',
        id: numericId,
        properties: {
          id,
          is_shaded: hasShadedProp ? (props.is_shaded as boolean) : defaultIsShaded(a, b),
          is_accessible: isAccessible,
          is_blocked: isBlocked,
        },
        geometry: {
          type: 'LineString',
          coordinates: [a, b],
        },
      });
      numericId += 1;
    }
  }

  return segments;
}

export async function loadCampusData(signal?: AbortSignal): Promise<CampusData> {
  const response = await fetch(BUILDINGS_GEOJSON_URL, { signal });
  if (!response.ok) {
    throw new Error(`Gagal memuat data kampus (HTTP ${response.status})`);
  }

  const rawPrimary = (await response.json()) as RawFeatureCollection;
  const primaryFeatures = Array.isArray(rawPrimary.features) ? rawPrimary.features : [];

  const buildings: BuildingFeature[] = [];
  const rawPaths: RawFeature[] = [];

  primaryFeatures.forEach((feat, idx) => {
    if (feat.geometry?.type === 'Polygon') {
      const normalized = normalizeBuilding(feat, idx);
      if (normalized) buildings.push(normalized);
    } else if (feat.geometry?.type === 'LineString') {
      rawPaths.push(feat);
    }
  });

  // Fallback: jika file terpisah polindra_paths.geojson ada, ikut gabungkan.
  if (rawPaths.length === 0) {
    try {
      const pathsRes = await fetch(PATHS_GEOJSON_URL, { signal });
      if (pathsRes.ok) {
        const rawPathsJson = (await pathsRes.json()) as RawFeatureCollection;
        if (Array.isArray(rawPathsJson.features)) {
          for (const feat of rawPathsJson.features) {
            if (feat.geometry?.type === 'LineString') rawPaths.push(feat);
          }
        }
      }
    } catch {
      // Abaikan jika file polindra_paths.geojson tidak ada.
    }
  }

  const pathSegments = extractPathSegments(rawPaths);

  return {
    buildings,
    buildingCollection: {
      type: 'FeatureCollection',
      features: buildings,
    },
    pathSegments,
    pathCollection: {
      type: 'FeatureCollection',
      features: pathSegments,
    },
  };
}
