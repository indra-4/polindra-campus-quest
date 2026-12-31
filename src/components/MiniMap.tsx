import { useEffect, useRef, useState, type MouseEvent, type MutableRefObject } from 'react';
import { getQuestById } from '../data/quests';
import { useGameStore } from '../store/gameStore';
import type { BuildingFeature, PathSegmentFeature } from '../types/campus';
import { getBuildingRoofColor } from '../utils/campusDecor';
import {
  lngLatToLocalMeters,
  type Camera2D,
  type CampusProjection,
} from '../utils/canvasProjection';
import { playClickSound } from '../utils/sound';
import { IconClose, IconMap } from './GameIcons';

interface MiniMapProps {
  buildingsRef: MutableRefObject<BuildingFeature[]>;
  pathSegmentsRef: MutableRefObject<PathSegmentFeature[]>;
  projectionRef: MutableRefObject<CampusProjection>;
  cameraRef: MutableRefObject<Camera2D>;
}

const MINIMAP_EXTENT_X = 165;
const MINIMAP_EXTENT_Y = 175;

export function MiniMap({
  buildingsRef,
  pathSegmentsRef,
  projectionRef,
  cameraRef,
}: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768,
  );

  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;

    const toMini = (lng: number, lat: number, w: number, h: number): [number, number] => {
      const [lx, ly] = lngLatToLocalMeters(lng, lat, projectionRef.current);
      const nx = (lx + MINIMAP_EXTENT_X) / (MINIMAP_EXTENT_X * 2);
      const ny = (ly + MINIMAP_EXTENT_Y) / (MINIMAP_EXTENT_Y * 2);
      return [nx * w, ny * h];
    };

    const draw = () => {
      const w = canvas.clientWidth || 136;
      const h = canvas.clientHeight || 112;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Latar rumput minimap.
      ctx.fillStyle = '#8fd47b';
      ctx.fillRect(0, 0, w, h);

      // Jalan raya timur.
      const [rx1, ry1] = toMini(108.28262, -6.4106, w, h);
      const [rx2, ry2] = toMini(108.28262, -6.4066, w, h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(rx1, ry1);
      ctx.lineTo(rx2, ry2);
      ctx.stroke();

      // Pagar batas kampus.
      const [fx1, fy1] = toMini(108.28022, -6.40972, w, h);
      const [fx2, fy2] = toMini(108.28246, -6.40752, w, h);
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(
        Math.min(fx1, fx2),
        Math.min(fy1, fy2),
        Math.abs(fx2 - fx1),
        Math.abs(fy2 - fy1),
      );

      const state = useGameStore.getState();
      const blockedSet = new Set(state.blockedSegmentIds);

      // Jalan kampus.
      ctx.lineCap = 'round';
      for (const seg of pathSegmentsRef.current) {
        const [a, b] = seg.geometry.coordinates;
        const [ax, ay] = toMini(a[0], a[1], w, h);
        const [bx, by] = toMini(b[0], b[1], w, h);
        const isBlocked = seg.properties.is_blocked || blockedSet.has(seg.properties.id);
        ctx.strokeStyle = isBlocked ? '#ef4444' : '#f4e6c7';
        ctx.lineWidth = isBlocked ? 2.4 : 2.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Gedung kampus.
      buildingsRef.current.forEach((b, idx) => {
        const ring = b.geometry.coordinates[0] ?? [];
        if (ring.length < 3) return;
        ctx.beginPath();
        ring.forEach((c, i) => {
          const [bx, by] = toMini(c[0]!, c[1]!, w, h);
          if (i === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        });
        ctx.closePath();
        ctx.fillStyle = getBuildingRoofColor(b.properties.id, idx);
        ctx.fill();
        ctx.strokeStyle = '#3b2416';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      });

      // Rute aktif A*.
      if (state.activeRoute) {
        const coords = state.activeRoute.geojson.geometry.coordinates;
        if (coords.length >= 2) {
          ctx.strokeStyle =
            state.activeRoute.geojson.properties.mode === 'shaded' ? '#059669' : '#0891b2';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          coords.forEach((c, i) => {
            const [rx, ry] = toMini(c[0], c[1], w, h);
            if (i === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          });
          ctx.stroke();
        }
      }

      // Target quest aktif (!).
      const activeQuest = getQuestById(state.activeQuestId);
      if (activeQuest) {
        const target = buildingsRef.current.find(
          (b) => b.properties.id === activeQuest.targetBuildingId,
        );
        if (target) {
          const ring = target.geometry.coordinates[0] ?? [];
          const pts = ring.length > 1 ? ring.slice(0, -1) : ring;
          if (pts.length > 0) {
            const avgLng = pts.reduce((s, p) => s + (p[0] ?? 0), 0) / pts.length;
            const avgLat = pts.reduce((s, p) => s + (p[1] ?? 0), 0) / pts.length;
            const [qx, qy] = toMini(avgLng, avgLat, w, h);
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(qx, qy, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Titik pemain.
      const [px, py] = toMini(state.playerCoords[0], state.playerCoords[1], w, h);
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      frameId = requestAnimationFrame(draw);
    };

    frameId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameId);
  }, [collapsed, buildingsRef, pathSegmentsRef, projectionRef]);

  // Klik/tap area di MiniMap untuk langsung memindahkan kamera ke lokasi tersebut.
  const handleMiniMapClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const targetLocalX = nx * (MINIMAP_EXTENT_X * 2) - MINIMAP_EXTENT_X;
    const targetLocalY = ny * (MINIMAP_EXTENT_Y * 2) - MINIMAP_EXTENT_Y;

    useGameStore.getState().setFollowPlayer(false);
    cameraRef.current.x = targetLocalX;
    cameraRef.current.y = targetLocalY;
    playClickSound();
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label="Tampilkan Mini Map"
        className="no-print rpg-wood fixed top-[106px] left-3 z-10 flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold tracking-wide uppercase lg:top-auto lg:right-4 lg:bottom-4 lg:left-auto"
      >
        <IconMap className="h-3.5 w-3.5 text-[#d49a3a]" />
        <span>Map</span>
      </button>
    );
  }

  return (
    <div
      aria-label="Mini Map Kampus Polindra"
      className="no-print rpg-wood animate-panel-in fixed top-[106px] left-3 z-10 overflow-hidden rounded-xl p-1 lg:top-auto lg:right-4 lg:bottom-4 lg:left-auto"
    >
      <div className="mb-1 flex items-center justify-between px-1.5">
        <span className="inline-flex items-center gap-1 text-[9px] font-bold tracking-wider text-[#ecdcb9] uppercase">
          <IconMap className="h-3 w-3 text-[#d49a3a]" />
          Peta
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Sembunyikan Mini Map"
          className="rpg-btn-icon p-0.5"
        >
          <IconClose className="h-3 w-3" />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onClick={handleMiniMapClick}
        title="Ketuk untuk memindahkan kamera"
        className="block h-[94px] w-[116px] cursor-pointer rounded-lg border border-[#6b4b33] lg:h-[114px] lg:w-[144px]"
      />
    </div>
  );
}
