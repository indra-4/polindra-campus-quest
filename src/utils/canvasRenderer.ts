import { booleanPointInPolygon, point, pointToLineDistance, polygon } from '@turf/turf';
import { CAMPUS_COLLECTIBLES } from '../data/collectibles';
import { ORIENTATION_QUESTS } from '../data/quests';
import type { TimeOfDay } from '../store/gameStore';
import type {
  BuildingFeature,
  PathSegmentFeature,
  QuestDefinition,
  RouteResult,
} from '../types/campus';
import {
  buildLapanganUpacaraCollection,
  FLAG_POLE_COORD,
  getBuildingRoofColor,
} from './campusDecor';
import {
  FENCE_BOUNDS,
  lngLatToCanvas,
  type Camera2D,
  type CampusProjection,
} from './canvasProjection';

export interface QuestNpcAnchor {
  quest: QuestDefinition;
  coord: [number, number];
}

export interface RenderedNpcHitbox {
  questId: string;
  screenX: number;
  screenY: number;
  radius: number;
}

export interface SceneRenderState {
  width: number;
  height: number;
  timeSec: number;
  projection: CampusProjection;
  camera: Camera2D;
  buildings: BuildingFeature[];
  pathSegments: PathSegmentFeature[];
  treeCoords: [number, number][];
  questNpcs: QuestNpcAnchor[];
  blockedSegmentIds: ReadonlySet<string>;
  activeRoute: RouteResult | null;
  playerCoords: [number, number];
  isMoving: boolean;
  playerFacingX: number;
  selectedBuildingId: string | null;
  activeQuestId: string | null;
  completedQuestIds: ReadonlySet<string>;
  collectedItemIds: ReadonlySet<string>;
  timeOfDay: TimeOfDay;
  renovationMode: boolean;
}

interface DrawableItem {
  sortY: number;
  draw: () => void;
}

const AMBIENT_JACKET_COLORS = [
  '#1e3a8a', // Jas almamater navy Polindra
  '#0284c7',
  '#0f766e',
  '#d97706',
  '#be123c',
  '#1e40af',
  '#4f46e5',
  '#059669',
];

const BENCH_COORDS: [number, number][] = [
  [108.28176, -6.40822],
  [108.28206, -6.40844],
  [108.28114, -6.40872],
  [108.28114, -6.40822],
  [108.28152, -6.40880],
];

const LAMP_COORDS: [number, number][] = [
  [108.28218, -6.40828],
  [108.28176, -6.40850],
  [108.28117, -6.40854],
  [108.28084, -6.40850],
  [108.28174, -6.40804],
  [108.28116, -6.40805],
];

const GATE_COORD: [number, number] = [108.28238, -6.40831];
const PARKING_CENTER: [number, number] = [108.28192, -6.40864];
const POND_CENTER: [number, number] = [108.28162, -6.40872];
const GAZEBO_CENTER: [number, number] = [108.28154, -6.40778];

const NEIGHBOR_HOUSES: Array<{
  lng: number;
  lat: number;
  w: number;
  h: number;
  roof: string;
}> = [
  // Deretan rumah warga / kosan di sisi timur seberang jalan raya (area bawah layar).
  { lng: 108.28286, lat: -6.40785, w: 18, h: 14, roof: '#b45309' },
  { lng: 108.28288, lat: -6.40822, w: 16, h: 13, roof: '#9a3412' },
  { lng: 108.28286, lat: -6.40862, w: 19, h: 15, roof: '#c2412d' },
  { lng: 108.28288, lat: -6.40905, w: 17, h: 14, roof: '#b45309' },
  { lng: 108.28286, lat: -6.40948, w: 18, h: 13, roof: '#7c2d12' },
  // Rumah warga sisi selatan (kiri layar).
  { lng: 108.28195, lat: -6.41008, w: 17, h: 14, roof: '#b45309' },
  { lng: 108.28145, lat: -6.41010, w: 19, h: 14, roof: '#9a3412' },
  { lng: 108.28095, lat: -6.41008, w: 16, h: 13, roof: '#c2412d' },
  { lng: 108.28045, lat: -6.41005, w: 18, h: 14, roof: '#b45309' },
  // Rumah warga sisi utara (kanan layar).
  { lng: 108.28192, lat: -6.40722, w: 18, h: 13, roof: '#9a3412' },
  { lng: 108.28135, lat: -6.40720, w: 19, h: 14, roof: '#b45309' },
  { lng: 108.28078, lat: -6.40722, w: 17, h: 13, roof: '#c2412d' },
  // Rumah warga sisi barat (belakang kampus / atas layar).
  { lng: 108.27992, lat: -6.40792, w: 16, h: 14, roof: '#b45309' },
  { lng: 108.27990, lat: -6.40848, w: 18, h: 15, roof: '#9a3412' },
  { lng: 108.27992, lat: -6.40905, w: 17, h: 14, roof: '#c2412d' },
  { lng: 108.27990, lat: -6.40958, w: 16, h: 13, roof: '#7c2d12' },
];

const HEDGE_SPOTS: [number, number][] = [
  [108.28238, -6.40798],
  [108.28238, -6.40812],
  [108.28238, -6.40872],
  [108.28238, -6.40892],
  [108.28238, -6.40915],
  [108.28185, -6.40762],
  [108.28162, -6.40762],
  [108.28135, -6.40762],
  [108.28032, -6.40805],
  [108.28032, -6.40858],
  [108.28032, -6.40915],
];

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawGrassBackground(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { width, height, camera, projection } = state;
  ctx.fillStyle = '#86ce74';
  ctx.fillRect(0, 0, width, height);

  const tileMeters = 14;
  const tilePx = tileMeters * camera.zoom;
  if (tilePx < 10) return;

  const [originX, originY] = lngLatToCanvas(
    projection.centerLng,
    projection.centerLat,
    projection,
    camera,
    width,
    height,
  );

  const startCol = Math.floor(-originX / tilePx) - 1;
  const endCol = Math.ceil((width - originX) / tilePx) + 1;
  const startRow = Math.floor(-originY / tilePx) - 1;
  const endRow = Math.ceil((height - originY) / tilePx) + 1;

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const tx = originX + col * tilePx;
      const ty = originY + row * tilePx;
      if ((row + col) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 220, 0.08)';
        ctx.fillRect(tx, ty, tilePx, tilePx);
      }

      const hash = Math.abs(Math.sin(col * 127.1 + row * 311.7) * 43758.5453) % 1;
      if (hash > 0.68 && tilePx >= 18) {
        const fx = tx + ((hash * 7.3) % 1) * tilePx * 0.7 + tilePx * 0.15;
        const fy = ty + ((hash * 13.7) % 1) * tilePx * 0.7 + tilePx * 0.15;
        ctx.fillStyle = hash > 0.9 ? '#fef08a' : hash > 0.8 ? '#fffbeb' : '#fbcfe8';
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(1.8, 0.55 * camera.zoom), 0, Math.PI * 2);
        ctx.fill();
      } else if (hash < 0.24 && tilePx >= 16) {
        const gx = tx + tilePx * 0.45;
        const gy = ty + tilePx * 0.55;
        ctx.strokeStyle = 'rgba(48, 118, 52, 0.38)';
        ctx.lineWidth = Math.max(1.2, camera.zoom * 0.3);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 2.5, gy - 4.5);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 2.5, gy - 4);
        ctx.stroke();
      }
    }
  }
}

function drawPublicRoadAndRiceFields(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height } = state;

  // Petak sawah / kebun hijau Indramayu di luar batas barat & utara kampus agar area jauh tidak kosong.
  const fieldRects: Array<[number, number, number, number, string]> = [
    [108.2793, -6.4075, 108.27975, -6.4098, '#7ec86c'],
    [108.2801, -6.40645, 108.2824, -6.40702, '#92d374'],
    [108.2801, -6.41032, 108.2824, -6.41085, '#78c266'],
  ];
  for (const [lng1, lat1, lng2, lat2, color] of fieldRects) {
    const [x1, y1] = lngLatToCanvas(lng1, lat1, projection, camera, width, height);
    const [x2, y2] = lngLatToCanvas(lng2, lat2, projection, camera, width, height);
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(74, 124, 58, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rx, ry, rw, rh);
  }

  // Jalan raya utama di depan gerbang timur Polindra.
  const [rx1, ry1] = lngLatToCanvas(108.28262, -6.4109, projection, camera, width, height);
  const [rx2, ry2] = lngLatToCanvas(108.28262, -6.4064, projection, camera, width, height);
  const roadW = Math.max(18, 13 * camera.zoom);

  ctx.save();
  ctx.lineCap = 'butt';
  // Trotoar / bahu jalan.
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = roadW + 8;
  ctx.beginPath();
  ctx.moveTo(rx1, ry1);
  ctx.lineTo(rx2, ry2);
  ctx.stroke();

  // Aspal jalan raya.
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = roadW;
  ctx.beginPath();
  ctx.moveTo(rx1, ry1);
  ctx.lineTo(rx2, ry2);
  ctx.stroke();

  // Marka garis tengah putus-putus.
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(1.5, camera.zoom * 0.65);
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(rx1, ry1);
  ctx.lineTo(rx2, ry2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawCampusFence(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height } = state;
  const { minLng, maxLng, minLat, maxLat, gateNorthLat, gateSouthLat } = FENCE_BOUNDS;

  // Segmen pagar (sisi timur terbelah memberi celah di Gerbang Depan Polindra).
  const fenceRuns: Array<[[number, number], [number, number]]> = [
    [[minLng, maxLat], [maxLng, maxLat]], // Utara (kanan layar)
    [[minLng, minLat], [maxLng, minLat]], // Selatan (kiri layar)
    [[minLng, minLat], [minLng, maxLat]], // Barat (atas layar)
    [[maxLng, maxLat], [maxLng, gateNorthLat]], // Timur-Utara
    [[maxLng, gateSouthLat], [maxLng, minLat]], // Timur-Selatan
  ];

  ctx.save();
  for (const [start, end] of fenceRuns) {
    const [ax, ay] = lngLatToCanvas(start[0], start[1], projection, camera, width, height);
    const [bx, by] = lngLatToCanvas(end[0], end[1], projection, camera, width, height);
    const len = Math.hypot(bx - ax, by - ay);

    // Bayangan tipis pagar.
    ctx.strokeStyle = 'rgba(30, 50, 30, 0.22)';
    ctx.lineWidth = Math.max(4, 2.2 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(ax + 2, ay + 3);
    ctx.lineTo(bx + 2, by + 3);
    ctx.stroke();

    // Tembok bawah pagar krem.
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = Math.max(4, 2.2 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Tralis besi biru navy Polindra.
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = Math.max(2, 1.1 * camera.zoom);
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, ay - 2);
    ctx.lineTo(bx, by - 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pilar beton di sepanjang pagar.
    const pillarCount = Math.max(2, Math.round(len / Math.max(36, 20 * camera.zoom)));
    for (let i = 0; i <= pillarCount; i++) {
      const t = i / pillarCount;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      const ps = Math.max(4.5, 2.3 * camera.zoom);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.fillRect(px - ps / 2, py - ps * 0.9, ps, ps * 1.15);
      ctx.strokeRect(px - ps / 2, py - ps * 0.9, ps, ps * 1.15);
    }
  }
  ctx.restore();
}

function drawNeighborHouse(
  ctx: CanvasRenderingContext2D,
  house: (typeof NEIGHBOR_HOUSES)[number],
  state: SceneRenderState,
) {
  const { projection, camera, width, height } = state;
  const [cx, cy] = lngLatToCanvas(house.lng, house.lat, projection, camera, width, height);
  const w = Math.max(18, house.w * camera.zoom * 0.95);
  const h = Math.max(14, house.h * camera.zoom * 0.95);
  const wallH = Math.max(6, 4.2 * camera.zoom);

  ctx.save();
  // Bayangan.
  ctx.fillStyle = 'rgba(28, 52, 28, 0.22)';
  ctx.fillRect(cx - w / 2 + 4, cy - h / 2 + 5, w, h);

  // Dinding rumah warga.
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 1.2;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);

  // Atap genteng terakota.
  const grad = ctx.createLinearGradient(cx - w / 2, cy - h / 2 - wallH, cx + w / 2, cy + h / 2 - wallH);
  grad.addColorStop(0, shadeHex(house.roof, 1.18));
  grad.addColorStop(1, shadeHex(house.roof, 0.82));
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.2;
  drawRoundedRectPath(ctx, cx - w / 2 - 2, cy - h / 2 - wallH, w + 4, h, 3);
  ctx.fill();
  ctx.stroke();

  // Garis bubungan.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + 4, cy - wallH);
  ctx.lineTo(cx + w / 2 - 4, cy - wallH);
  ctx.stroke();
  ctx.restore();
}

function drawHedgeBush(
  ctx: CanvasRenderingContext2D,
  coord: [number, number],
  state: SceneRenderState,
) {
  const [hx, hy] = lngLatToCanvas(
    coord[0],
    coord[1],
    state.projection,
    state.camera,
    state.width,
    state.height,
  );
  const r = Math.max(5.5, 3.2 * state.camera.zoom);
  ctx.save();
  ctx.fillStyle = 'rgba(24, 52, 24, 0.22)';
  ctx.beginPath();
  ctx.ellipse(hx + 2, hy + 3, r * 1.6, r * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f8543';
  drawRoundedRectPath(ctx, hx - r * 1.4, hy - r * 0.7, r * 2.8, r * 1.25, r * 0.6);
  ctx.fill();
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(hx - r * 0.5, hy - r * 0.2, r * 0.45, 0, Math.PI * 2);
  ctx.arc(hx + r * 0.4, hy - r * 0.25, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGazebo(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const [gx, gy] = lngLatToCanvas(
    GAZEBO_CENTER[0],
    GAZEBO_CENTER[1],
    state.projection,
    state.camera,
    state.width,
    state.height,
  );
  const s = Math.max(15, 8.8 * state.camera.zoom);
  ctx.save();
  ctx.fillStyle = 'rgba(28, 52, 28, 0.25)';
  ctx.fillRect(gx - s / 2 + 3, gy - s / 2 + 4, s, s);

  // Lantai kayu gazebo.
  ctx.fillStyle = '#d6b48a';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.2;
  ctx.fillRect(gx - s / 2, gy - s / 2, s, s);
  ctx.strokeRect(gx - s / 2, gy - s / 2, s, s);

  // Atap limas gazebo.
  ctx.fillStyle = '#b45309';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(gx - s * 0.62, gy - s * 0.62 - 6);
  ctx.lineTo(gx + s * 0.62, gy - s * 0.62 - 6);
  ctx.lineTo(gx + s * 0.62, gy + s * 0.42 - 6);
  ctx.lineTo(gx - s * 0.62, gy + s * 0.42 - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(gx, gy - s * 0.1 - 6, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPond(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height, timeSec } = state;
  const [px, py] = lngLatToCanvas(
    POND_CENTER[0],
    POND_CENTER[1],
    projection,
    camera,
    width,
    height,
  );
  const rx = Math.max(18, 11 * camera.zoom);
  const ry = Math.max(12, 7.2 * camera.zoom);

  ctx.save();
  // Tepi batu.
  ctx.fillStyle = '#c4b89d';
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(px, py, rx + 3.5, ry + 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Air kolam biru sejuk.
  const waterGrad = ctx.createRadialGradient(px - rx * 0.2, py - ry * 0.2, 2, px, py, rx);
  waterGrad.addColorStop(0, '#7dd3fc');
  waterGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Riak air animasi.
  const ripple = (timeSec * 0.55) % 1;
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * (1 - ripple)})`;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(px - rx * 0.15, py, rx * 0.18 + ripple * rx * 0.5, ry * 0.18 + ripple * ry * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Daun teratai kecil.
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(px + rx * 0.35, py - ry * 0.18, Math.max(3, 1.8 * camera.zoom), 0.2, Math.PI * 1.9);
  ctx.lineTo(px + rx * 0.35, py - ry * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawParkingArea(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height } = state;
  const [px, py] = lngLatToCanvas(
    PARKING_CENTER[0],
    PARKING_CENTER[1],
    projection,
    camera,
    width,
    height,
  );
  const w = Math.max(34, 21 * camera.zoom);
  const h = Math.max(22, 13 * camera.zoom);

  ctx.save();
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  drawRoundedRectPath(ctx, px - w / 2, py - h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  // Garis slot parkir putih.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.2;
  const slots = 4;
  for (let i = 1; i < slots; i++) {
    const sx = px - w / 2 + (w / slots) * i;
    ctx.beginPath();
    ctx.moveTo(sx, py - h / 2 + 2);
    ctx.lineTo(sx, py + h / 2 - 2);
    ctx.stroke();
  }

  // Motor mini warna-warni.
  const bikeColors = ['#ef4444', '#1d4ed8', '#111827', '#f59e0b'];
  for (let i = 0; i < 3; i++) {
    const bx = px - w / 2 + (w / slots) * (i + 0.5);
    ctx.fillStyle = bikeColors[i]!;
    drawRoundedRectPath(ctx, bx - 3, py - 5, 6, 10, 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(bx - 1.5, py - 3, 3, 4);
  }

  ctx.font = '700 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.fillText('Parkir', px, py + h / 2 + 8);
  ctx.restore();
}

function drawCourtyardAndFlag(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height, timeSec } = state;
  const courtyard = buildLapanganUpacaraCollection().features[0];
  if (!courtyard) return;

  const ring = courtyard.geometry.coordinates[0] ?? [];
  if (ring.length < 3) return;

  ctx.save();
  ctx.beginPath();
  ring.forEach((coord, i) => {
    const [sx, sy] = lngLatToCanvas(coord[0]!, coord[1]!, projection, camera, width, height);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fillStyle = '#efe0be';
  ctx.fill();
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = Math.max(1.5, camera.zoom * 0.45);
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Pot bunga kecil di sudut lapangan.
  ring.slice(0, 4).forEach((coord) => {
    const [cx, cy] = lngLatToCanvas(coord[0]!, coord[1]!, projection, camera, width, height);
    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3.5, 1.8 * camera.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx - 1.5, cy - 1, Math.max(1.6, 0.7 * camera.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 1, Math.max(1.4, 0.65 * camera.zoom), 0, Math.PI * 2);
    ctx.fill();
  });

  // Tiang & bendera merah putih berkibar.
  const [fx, fy] = lngLatToCanvas(
    FLAG_POLE_COORD[0],
    FLAG_POLE_COORD[1],
    projection,
    camera,
    width,
    height,
  );
  const poleH = Math.max(24, 12 * camera.zoom);

  ctx.fillStyle = 'rgba(40, 65, 35, 0.25)';
  ctx.beginPath();
  ctx.ellipse(fx + 3, fy + 2, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(fx, fy, Math.max(3.5, 1.5 * camera.zoom), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(2, 0.8 * camera.zoom);
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx, fy - poleH);
  ctx.stroke();

  const wave = Math.sin(timeSec * 4.5) * 2.2;
  const flagW = Math.max(15, 7.2 * camera.zoom);
  const flagH = Math.max(9.5, 4.6 * camera.zoom);
  const topY = fy - poleH + 1;

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(fx + 1, topY);
  ctx.quadraticCurveTo(fx + flagW * 0.5, topY + wave, fx + flagW, topY + wave * 0.6);
  ctx.lineTo(fx + flagW, topY + flagH * 0.5 + wave * 0.6);
  ctx.quadraticCurveTo(fx + flagW * 0.5, topY + flagH * 0.5 + wave, fx + 1, topY + flagH * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(fx + 1, topY + flagH * 0.5);
  ctx.quadraticCurveTo(
    fx + flagW * 0.5,
    topY + flagH * 0.5 + wave,
    fx + flagW,
    topY + flagH * 0.5 + wave * 0.6,
  );
  ctx.lineTo(fx + flagW, topY + flagH + wave * 0.6);
  ctx.quadraticCurveTo(fx + flagW * 0.5, topY + flagH + wave, fx + 1, topY + flagH);
  ctx.closePath();
  ctx.fill();

  const labelText = 'Lapangan Upacara';
  ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 251, 235, 0.92)';
  const tw = ctx.measureText(labelText).width;
  drawRoundedRectPath(ctx, fx - tw / 2 - 5, fy + 8, tw + 10, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillText(labelText, fx, fy + 15);

  ctx.restore();
}

function drawPolindraGate(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { projection, camera, width, height } = state;
  const [gx, gy] = lngLatToCanvas(GATE_COORD[0], GATE_COORD[1], projection, camera, width, height);
  const span = Math.max(32, 19 * camera.zoom);
  const pillarW = Math.max(7, 3.8 * camera.zoom);
  const pillarH = Math.max(18, 10 * camera.zoom);

  ctx.save();
  // Dua pilar gerbang.
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 1.6;
  ctx.fillRect(gx - span / 2 - pillarW / 2, gy - pillarH, pillarW, pillarH);
  ctx.strokeRect(gx - span / 2 - pillarW / 2, gy - pillarH, pillarW, pillarH);
  ctx.fillRect(gx + span / 2 - pillarW / 2, gy - pillarH, pillarW, pillarH);
  ctx.strokeRect(gx + span / 2 - pillarW / 2, gy - pillarH, pillarW, pillarH);

  // Palang banner biru navy Polindra + aksen emas.
  ctx.fillStyle = '#1e3a8a';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.8;
  drawRoundedRectPath(ctx, gx - span / 2 - 6, gy - pillarH - 11, span + 12, 13, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = '900 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLINDRA', gx, gy - pillarH - 4.5);

  // Pos Satpam mini di sisi kiri gerbang.
  const sx = gx - span / 2 - 17;
  const sy = gy + 2;
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.fillRect(sx - 7, sy - 9, 14, 10);
  ctx.strokeRect(sx - 7, sy - 9, 14, 10);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(sx - 9, sy - 12, 18, 4);
  ctx.restore();
}

function drawBench(ctx: CanvasRenderingContext2D, coord: [number, number], state: SceneRenderState) {
  const [bx, by] = lngLatToCanvas(
    coord[0],
    coord[1],
    state.projection,
    state.camera,
    state.width,
    state.height,
  );
  ctx.save();
  ctx.fillStyle = 'rgba(30, 50, 30, 0.22)';
  ctx.fillRect(bx - 7, by + 1, 14, 4);
  ctx.fillStyle = '#92400e';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, bx - 7, by - 4, 14, 5, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawLampPost(
  ctx: CanvasRenderingContext2D,
  coord: [number, number],
  state: SceneRenderState,
) {
  const [lx, ly] = lngLatToCanvas(
    coord[0],
    coord[1],
    state.projection,
    state.camera,
    state.width,
    state.height,
  );
  const isNight = state.timeOfDay === 'night';
  const isAfternoon = state.timeOfDay === 'afternoon';
  const haloRadius = isNight ? 38 : isAfternoon ? 22 : 14;
  const haloAlpha = isNight ? 0.72 : isAfternoon ? 0.56 : 0.42;

  ctx.save();
  const glow = ctx.createRadialGradient(lx, ly - 14, 1, lx, ly - 14, haloRadius);
  glow.addColorStop(0, `rgba(254, 240, 138, ${haloAlpha})`);
  glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly - 14, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, ly);
  ctx.lineTo(lx, ly - 13);
  ctx.stroke();

  ctx.fillStyle = isNight ? '#fef9c3' : '#fef08a';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(lx, ly - 14, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCollectibleItem(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  emoji: string,
  timeSec: number,
  seed: number,
) {
  const bob = Math.sin(timeSec * 3.8 + seed) * 4;
  ctx.save();
  // Aura emas berdenyut di tanah.
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5 + seed);
  ctx.fillStyle = `rgba(250, 204, 21, ${0.22 + pulse * 0.2})`;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 11 + pulse * 4, 5.5 + pulse * 2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy - 10 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '13px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, sx, sy - 9.5 + bob);
  ctx.restore();
}

function drawTimeOfDayOverlay(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  if (state.timeOfDay === 'morning') return;

  ctx.save();
  if (state.timeOfDay === 'afternoon') {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fillRect(0, 0, state.width, state.height);
  } else {
    // Malam twilight yang tetap nyaman dibaca.
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillRect(0, 0, state.width, state.height);

    // Cahaya hangat ulang di atas overlay malam untuk setiap lampu taman.
    for (const coord of LAMP_COORDS) {
      const [lx, ly] = lngLatToCanvas(
        coord[0],
        coord[1],
        state.projection,
        state.camera,
        state.width,
        state.height,
      );
      const glow = ctx.createRadialGradient(lx, ly - 14, 2, lx, ly - 14, 46);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      glow.addColorStop(0.5, 'rgba(251, 191, 36, 0.18)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly - 14, 46, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRoads(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { pathSegments, blockedSegmentIds, projection, camera, width, height, renovationMode } =
    state;
  const casingWidth = Math.max(8, 7.6 * camera.zoom);
  const surfaceWidth = Math.max(5.5, 5.2 * camera.zoom);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of pathSegments) {
    const [a, b] = seg.geometry.coordinates;
    const [ax, ay] = lngLatToCanvas(a[0], a[1], projection, camera, width, height);
    const [bx, by] = lngLatToCanvas(b[0], b[1], projection, camera, width, height);
    const blocked = seg.properties.is_blocked || blockedSegmentIds.has(seg.properties.id);

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    if (blocked) {
      ctx.strokeStyle = 'rgba(127, 29, 29, 0.4)';
      ctx.lineWidth = casingWidth + 1;
    } else if (seg.properties.is_shaded) {
      ctx.strokeStyle = '#528a56';
      ctx.lineWidth = casingWidth + 1.5;
    } else {
      ctx.strokeStyle = '#c9b086';
      ctx.lineWidth = casingWidth;
    }
    ctx.stroke();
  }

  for (const seg of pathSegments) {
    const [a, b] = seg.geometry.coordinates;
    const [ax, ay] = lngLatToCanvas(a[0], a[1], projection, camera, width, height);
    const [bx, by] = lngLatToCanvas(b[0], b[1], projection, camera, width, height);
    const blocked = seg.properties.is_blocked || blockedSegmentIds.has(seg.properties.id);
    if (blocked) continue;

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = seg.properties.is_shaded ? '#eaf4e4' : '#f4e6c7';
    ctx.lineWidth = surfaceWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = seg.properties.is_shaded
      ? 'rgba(77, 124, 79, 0.35)'
      : 'rgba(180, 148, 102, 0.32)';
    ctx.lineWidth = Math.max(1.2, camera.zoom * 0.45);
    ctx.setLineDash([4, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (renovationMode) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.lineWidth = surfaceWidth + 8;
      ctx.stroke();
    }
  }

  for (const seg of pathSegments) {
    const blocked = seg.properties.is_blocked || blockedSegmentIds.has(seg.properties.id);
    if (!blocked) continue;

    const [a, b] = seg.geometry.coordinates;
    const [ax, ay] = lngLatToCanvas(a[0], a[1], projection, camera, width, height);
    const [bx, by] = lngLatToCanvas(b[0], b[1], projection, camera, width, height);

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(4.5, 3.8 * camera.zoom);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(4.5, 3.8 * camera.zoom);
    ctx.setLineDash([7, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕', mx, my + 0.5);
  }

  ctx.restore();
}

function drawActiveRoute(ctx: CanvasRenderingContext2D, state: SceneRenderState) {
  const { activeRoute, projection, camera, width, height, timeSec } = state;
  if (!activeRoute) return;

  const coords = activeRoute.geojson.geometry.coordinates;
  if (coords.length < 2) return;

  const isShaded = activeRoute.geojson.properties.mode === 'shaded';
  const glowColor = isShaded ? 'rgba(52, 211, 153, 0.45)' : 'rgba(34, 211, 238, 0.45)';
  const coreColor = isShaded ? '#059669' : '#0891b2';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  coords.forEach((coord, i) => {
    const [sx, sy] = lngLatToCanvas(coord[0], coord[1], projection, camera, width, height);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });

  ctx.strokeStyle = glowColor;
  ctx.lineWidth = Math.max(12, 7.2 * camera.zoom);
  ctx.stroke();

  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(4.5, 2.7 * camera.zoom);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, 1.1 * camera.zoom);
  ctx.setLineDash([7, 10]);
  ctx.lineDashOffset = -timeSec * 28;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawBuilding25D(
  ctx: CanvasRenderingContext2D,
  building: BuildingFeature,
  index: number,
  screenPts: [number, number][],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  wallDepthPx: number,
  isPlayerOccluded: boolean,
  state: SceneRenderState,
) {
  const { selectedBuildingId } = state;
  const { minX, maxX, minY, maxY } = bounds;
  const isSelected = selectedBuildingId === building.properties.id;
  const roofColor = getBuildingRoofColor(building.properties.id, index);
  const roofDark = shadeHex(roofColor, 0.8);
  const roofLight = shadeHex(roofColor, 1.14);

  ctx.save();
  // Saat karakter berjalan di belakang gedung, buat gedung semi-transparan agar karakter tetap terlihat!
  if (isPlayerOccluded) {
    ctx.globalAlpha = 0.44;
  }

  // Bayangan lembut di tanah.
  ctx.fillStyle = 'rgba(28, 56, 30, 0.25)';
  ctx.beginPath();
  screenPts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x + 7, y + 9);
    else ctx.lineTo(x + 7, y + 9);
  });
  ctx.closePath();
  ctx.fill();

  // Dinding depan 2.5D warna krem hangat.
  ctx.fillStyle = isSelected ? '#fef3c7' : '#f7f1e3';
  ctx.strokeStyle = isSelected ? '#d97706' : '#4a3525';
  ctx.lineWidth = isSelected ? 2.5 : 1.5;
  ctx.beginPath();
  screenPts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const facadeTopY = maxY - wallDepthPx;
  const facadeW = maxX - minX;
  if (facadeW > 26 && wallDepthPx > 8) {
    ctx.fillStyle = '#ece2cc';
    ctx.fillRect(minX + 1, facadeTopY, Math.max(0, facadeW - 2), wallDepthPx - 1);

    // Strip biru navy khas Polindra pada Direktorat & Gedung Teknik.
    if (building.properties.id === 'gedung-direktorat' || building.properties.category === 'akademik') {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(minX + 1, facadeTopY, Math.max(0, facadeW - 2), Math.max(2.5, wallDepthPx * 0.16));
    }

    // Pintu tengah.
    const doorW = Math.max(7, Math.min(13, facadeW * 0.16));
    const doorH = Math.max(7, Math.min(12, wallDepthPx * 0.65));
    const doorX = (minX + maxX) / 2 - doorW / 2;
    const doorY = maxY - doorH - 1;
    ctx.fillStyle = '#7c4a2b';
    ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(doorX + doorW - 2.5, doorY + doorH * 0.55, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Jendela.
    const winCount = Math.max(1, Math.min(3, Math.floor((facadeW - doorW - 20) / 20)));
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    for (let i = 0; i < winCount; i++) {
      const lx = minX + 8 + i * 16;
      if (lx + 9 < doorX - 3) {
        ctx.fillRect(lx, facadeTopY + 4, 8, Math.min(6.5, wallDepthPx * 0.36));
        ctx.strokeRect(lx, facadeTopY + 4, 8, Math.min(6.5, wallDepthPx * 0.36));
      }
      const rx = maxX - 16 - i * 16;
      if (rx > doorX + doorW + 3) {
        ctx.fillRect(rx, facadeTopY + 4, 8, Math.min(6.5, wallDepthPx * 0.36));
        ctx.strokeRect(rx, facadeTopY + 4, 8, Math.min(6.5, wallDepthPx * 0.36));
      }
    }
  }

  // Atap 2.5D.
  ctx.beginPath();
  screenPts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y - wallDepthPx);
    else ctx.lineTo(x, y - wallDepthPx);
  });
  ctx.closePath();

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2 - wallDepthPx;
  const grad = ctx.createLinearGradient(minX, minY - wallDepthPx, maxX, maxY - wallDepthPx);
  grad.addColorStop(0, isSelected ? '#fde047' : roofLight);
  grad.addColorStop(1, isSelected ? '#f59e0b' : roofDark);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#b45309' : '#3b2416';
  ctx.lineWidth = isSelected ? 2.6 : 1.7;
  ctx.stroke();

  // Kubah kecil untuk Musola.
  if (building.properties.id === 'musola') {
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, Math.max(7, Math.min(13, facadeW * 0.24)), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(minX + (maxX - minX) * 0.2, cy);
    ctx.lineTo(maxX - (maxX - minX) * 0.2, cy);
    ctx.stroke();
  }

  // Label kapsul nama gedung.
  const label = building.properties.name;
  ctx.font = '700 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxTextW = Math.max(54, Math.min(118, (maxX - minX) * 1.15));
  const words = label.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineH = 12;
  const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 36) + 12;
  const boxH = lines.length * lineH + 6;
  const boxX = cx - boxW / 2;
  const boxY = cy - boxH / 2;

  ctx.fillStyle = isSelected ? 'rgba(254, 243, 199, 0.96)' : 'rgba(255, 251, 235, 0.92)';
  ctx.strokeStyle = isSelected ? '#d97706' : 'rgba(30, 58, 138, 0.35)';
  ctx.lineWidth = 1.2;
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3b2416';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, cx, boxY + 3 + (i + 0.5) * lineH);
  });

  ctx.restore();
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  state: SceneRenderState,
  index: number,
) {
  const { camera, timeSec } = state;
  const r = Math.max(8, 5.2 * camera.zoom);
  const sway = Math.sin(timeSec * 1.6 + index * 1.3) * 0.9;

  ctx.save();
  ctx.fillStyle = 'rgba(30, 58, 30, 0.24)';
  ctx.beginPath();
  ctx.ellipse(sx + 3, sy + r * 0.48, r * 0.95, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#7c5233';
  ctx.fillRect(sx - r * 0.18, sy - r * 0.1, r * 0.36, r * 0.55);

  ctx.fillStyle = '#2f7a3d';
  ctx.beginPath();
  ctx.arc(sx + sway * 0.5, sy - r * 0.35, r * 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#48a453';
  ctx.beginPath();
  ctx.arc(sx - r * 0.22 + sway, sy - r * 0.55, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6fd06b';
  ctx.beginPath();
  ctx.arc(sx + r * 0.18 + sway, sy - r * 0.68, r * 0.42, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAmbientStudent(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  jacketColor: string,
  timeSec: number,
  seed: number,
) {
  const bob = Math.abs(Math.sin(timeSec * 7 + seed)) * -2.2;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 40, 20, 0.24)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 1.5, 6.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Badan mahasiswa.
  ctx.fillStyle = jacketColor;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  drawRoundedRectPath(ctx, sx - 5, sy - 10 + bob, 10, 9, 4);
  ctx.fill();
  ctx.stroke();

  // Kepala.
  ctx.fillStyle = '#fde6d2';
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx, sy - 14 + bob, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3b2416';
  ctx.beginPath();
  ctx.arc(sx, sy - 15.2 + bob, 5.6, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawQuestNpc(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  npc: QuestNpcAnchor,
  state: SceneRenderState,
): RenderedNpcHitbox {
  const { activeQuestId, completedQuestIds, timeSec } = state;
  const isDone = completedQuestIds.has(npc.quest.id);
  const isActive = activeQuestId === npc.quest.id;
  const bob = isActive ? Math.abs(Math.sin(timeSec * 4.2)) * -7 : Math.sin(timeSec * 2.2) * 1.5;

  ctx.save();
  ctx.fillStyle = 'rgba(30, 50, 30, 0.28)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = isDone ? '#059669' : '#d97706';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy - 10, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '15px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(npc.quest.npcAvatarEmoji, sx, sy - 9.5);

  const badgeY = sy - 33 + bob;
  ctx.fillStyle = isDone ? '#10b981' : '#facc15';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(sx, badgeY, isDone ? 9.5 : 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDone ? '#ffffff' : '#451a03';
  ctx.font = isDone ? '900 12px system-ui, sans-serif' : '900 15px system-ui, sans-serif';
  ctx.fillText(isDone ? '✓' : '!', sx, badgeY + 0.5);

  ctx.restore();

  return {
    questId: npc.quest.id,
    screenX: sx,
    screenY: sy - 14,
    radius: 24,
  };
}

function drawPlayerChibi(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  state: SceneRenderState,
) {
  const { timeSec, isMoving, playerFacingX } = state;
  const pulse = (timeSec % 1.6) / 1.6;
  const walkBounce = isMoving ? Math.abs(Math.sin(timeSec * 14)) * -5 : Math.sin(timeSec * 2.5) * -1;
  const stepLeg = isMoving ? Math.sin(timeSec * 14) * 3.5 : 0;

  ctx.save();
  ctx.strokeStyle = `rgba(14, 165, 233, ${0.55 * (1 - pulse)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 11 + pulse * 18, 6 + pulse * 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(20, 40, 20, 0.32)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyY = sy + walkBounce;
  const flip = playerFacingX < 0 ? -1 : 1;

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(sx - 4, bodyY + stepLeg * 0.4, 3.6, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(sx + 4, bodyY - stepLeg * 0.4, 3.6, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Jas almamater biru Polindra.
  ctx.fillStyle = '#1d4ed8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, sx - 9, bodyY - 16, 18, 15, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde6d2';
  ctx.strokeStyle = '#4a2c1d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sx, bodyY - 22, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3b2416';
  ctx.beginPath();
  ctx.arc(sx, bodyY - 24, 10.8, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(sx - 12, bodyY - 31);
  ctx.lineTo(sx, bodyY - 36);
  ctx.lineTo(sx + 12, bodyY - 31);
  ctx.lineTo(sx, bodyY - 27);
  ctx.closePath();
  ctx.fill();

  const eyeOffset = flip * 1.2;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(sx - 3.5 + eyeOffset, bodyY - 21.5, 1.4, 0, Math.PI * 2);
  ctx.arc(sx + 3.5 + eyeOffset, bodyY - 21.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  ctx.beginPath();
  ctx.arc(sx - 6 + eyeOffset, bodyY - 19, 1.9, 0, Math.PI * 2);
  ctx.arc(sx + 6 + eyeOffset, bodyY - 19, 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function renderCampusScene(
  ctx: CanvasRenderingContext2D,
  state: SceneRenderState,
): RenderedNpcHitbox[] {
  drawGrassBackground(ctx, state);
  drawPublicRoadAndRiceFields(ctx, state);
  drawCampusFence(ctx, state);
  drawCourtyardAndFlag(ctx, state);
  drawPond(ctx, state);
  drawParkingArea(ctx, state);
  drawGazebo(ctx, state);
  drawRoads(ctx, state);
  BENCH_COORDS.forEach((coord) => drawBench(ctx, coord, state));
  HEDGE_SPOTS.forEach((coord) => drawHedgeBush(ctx, coord, state));
  drawActiveRoute(ctx, state);
  drawPolindraGate(ctx, state);

  const [playerX, playerY] = lngLatToCanvas(
    state.playerCoords[0],
    state.playerCoords[1],
    state.projection,
    state.camera,
    state.width,
    state.height,
  );

  // Kumpulkan seluruh objek 2.5D untuk diurutkan berdasarkan posisi kaki (true Y-sorting).
  const drawables: DrawableItem[] = [];
  const hitboxes: RenderedNpcHitbox[] = [];

  NEIGHBOR_HOUSES.forEach((house) => {
    const [, hy] = lngLatToCanvas(
      house.lng,
      house.lat,
      state.projection,
      state.camera,
      state.width,
      state.height,
    );
    drawables.push({
      sortY: hy + 6,
      draw: () => drawNeighborHouse(ctx, house, state),
    });
  });

  state.buildings.forEach((building, index) => {
    const ring = building.geometry.coordinates[0] ?? [];
    const pts = ring.length > 1 ? ring.slice(0, -1) : ring;
    if (pts.length < 3) return;

    const screenPts = pts.map((c) =>
      lngLatToCanvas(c[0]!, c[1]!, state.projection, state.camera, state.width, state.height),
    );
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of screenPts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const wallDepthPx = Math.max(
      10,
      Math.min(24, building.properties.height * 0.55 * state.camera.zoom),
    );

    const isBehind =
      playerY < maxY &&
      playerY > minY - wallDepthPx - 14 &&
      playerX > minX - 14 &&
      playerX < maxX + 14;

    drawables.push({
      sortY: maxY,
      draw: () =>
        drawBuilding25D(
          ctx,
          building,
          index,
          screenPts,
          { minX, maxX, minY, maxY },
          wallDepthPx,
          isBehind,
          state,
        ),
    });
  });

  state.treeCoords.forEach((coord, idx) => {
    const [tx, ty] = lngLatToCanvas(
      coord[0],
      coord[1],
      state.projection,
      state.camera,
      state.width,
      state.height,
    );
    drawables.push({
      sortY: ty,
      draw: () => drawTree(ctx, tx, ty, state, idx),
    });
  });

  LAMP_COORDS.forEach((coord) => {
    const [, ly] = lngLatToCanvas(
      coord[0],
      coord[1],
      state.projection,
      state.camera,
      state.width,
      state.height,
    );
    drawables.push({
      sortY: ly,
      draw: () => drawLampPost(ctx, coord, state),
    });
  });

  // Mahasiswa NPC ambient berjalan santai di jaringan jalan kampus agar kampus hidup.
  const walkableSegs = state.pathSegments.filter(
    (s) => !s.properties.is_blocked && !state.blockedSegmentIds.has(s.properties.id),
  );
  const ambientCount = Math.min(8, walkableSegs.length);
  for (let i = 0; i < ambientCount; i++) {
    const seg = walkableSegs[(i * 3) % walkableSegs.length]!;
    const [a, b] = seg.geometry.coordinates;
    const speed = 0.08 + (i % 3) * 0.035;
    const phase = (state.timeSec * speed + i * 0.37) % 2;
    const t = phase <= 1 ? phase : 2 - phase;
    const lng = a[0] + (b[0] - a[0]) * t;
    const lat = a[1] + (b[1] - a[1]) * t;
    const [ax, ay] = lngLatToCanvas(lng, lat, state.projection, state.camera, state.width, state.height);
    const color = AMBIENT_JACKET_COLORS[i % AMBIENT_JACKET_COLORS.length]!;
    drawables.push({
      sortY: ay,
      draw: () => drawAmbientStudent(ctx, ax, ay, color, state.timeSec, i * 1.9),
    });
  }

  for (const npc of state.questNpcs) {
    const isDone = state.completedQuestIds.has(npc.quest.id);
    const isActive = state.activeQuestId === npc.quest.id;
    if (!isDone && !isActive) continue;

    const [nx, ny] = lngLatToCanvas(
      npc.coord[0],
      npc.coord[1],
      state.projection,
      state.camera,
      state.width,
      state.height,
    );
    drawables.push({
      sortY: ny + 4,
      draw: () => {
        hitboxes.push(drawQuestNpc(ctx, nx, ny, npc, state));
      },
    });
  }

  // Item koleksi / easter egg di koridor teduh.
  CAMPUS_COLLECTIBLES.forEach((item, idx) => {
    if (state.collectedItemIds.has(item.id)) return;
    const [ix, iy] = lngLatToCanvas(
      item.coord[0],
      item.coord[1],
      state.projection,
      state.camera,
      state.width,
      state.height,
    );
    drawables.push({
      sortY: iy,
      draw: () => drawCollectibleItem(ctx, ix, iy, item.emoji, state.timeSec, idx * 1.4),
    });
  });

  drawables.push({
    sortY: playerY,
    draw: () => drawPlayerChibi(ctx, playerX, playerY, state),
  });

  drawables.sort((a, b) => a.sortY - b.sortY);
  for (const item of drawables) {
    item.draw();
  }

  drawTimeOfDayOverlay(ctx, state);

  return hitboxes;
}

export function hitTestBuilding(
  lngLat: [number, number],
  buildings: BuildingFeature[],
): BuildingFeature | null {
  const pt = point(lngLat);
  for (const b of buildings) {
    if (booleanPointInPolygon(pt, polygon(b.geometry.coordinates))) {
      return b;
    }
  }
  return null;
}

export function hitTestPathSegment(
  lngLat: [number, number],
  segments: PathSegmentFeature[],
  maxDistanceMeters: number = 11,
): PathSegmentFeature | null {
  const pt = point(lngLat);
  let nearest: PathSegmentFeature | null = null;
  let nearestDist = maxDistanceMeters;

  for (const seg of segments) {
    const d = pointToLineDistance(pt, seg.geometry, { units: 'meters' });
    if (d <= nearestDist) {
      nearestDist = d;
      nearest = seg;
    }
  }

  return nearest;
}

export function buildQuestNpcAnchors(
  buildings: BuildingFeature[],
  pathSegments: PathSegmentFeature[],
  entranceFn: (b: BuildingFeature, p: PathSegmentFeature[]) => [number, number],
): QuestNpcAnchor[] {
  const anchors: QuestNpcAnchor[] = [];
  for (const quest of ORIENTATION_QUESTS) {
    const target = buildings.find((b) => b.properties.id === quest.targetBuildingId);
    if (!target) continue;
    anchors.push({
      quest,
      coord: entranceFn(target, pathSegments),
    });
  }
  return anchors;
}
