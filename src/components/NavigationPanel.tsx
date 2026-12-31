import { useGameStore } from '../store/gameStore';
import type { BuildingFeature } from '../types/campus';
import { IconBarrier, IconBolt, IconCompass, IconLeaf, IconMinus, IconPlay } from './GameIcons';

interface NavigationPanelProps {
  buildings: BuildingFeature[];
  isOpen: boolean;
  onToggle: () => void;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} dtk`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}d` : `${mins} mnt`;
}

export function NavigationPanel({ buildings, isOpen, onToggle }: NavigationPanelProps) {
  const routeMode = useGameStore((state) => state.routeMode);
  const destinationBuildingId = useGameStore((state) => state.destinationBuildingId);
  const activeRoute = useGameStore((state) => state.activeRoute);
  const routeError = useGameStore((state) => state.routeError);
  const blockedSegmentIds = useGameStore((state) => state.blockedSegmentIds);
  const renovationMode = useGameStore((state) => state.renovationMode);
  const isAutoWalking = useGameStore((state) => state.isAutoWalking);

  const setRouteMode = useGameStore((state) => state.setRouteMode);
  const setDestinationBuildingId = useGameStore((state) => state.setDestinationBuildingId);
  const toggleRenovationMode = useGameStore((state) => state.toggleRenovationMode);
  const clearBlockedSegments = useGameStore((state) => state.clearBlockedSegments);
  const setIsAutoWalking = useGameStore((state) => state.setIsAutoWalking);

  const canAutoWalk = Boolean(activeRoute && activeRoute.geojson.geometry.coordinates.length >= 2);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label="Buka Navigasi A*"
        className="rpg-paper fixed top-[66px] left-3 z-10 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-transform active:translate-y-px lg:top-[82px] lg:left-4"
      >
        <IconCompass className="h-3.5 w-3.5 text-[#2c4f7c]" />
        <span>Rute A*</span>
        {activeRoute && (
          <span className="rounded bg-[#2c4f7c] px-1.5 py-px text-[10px] font-bold text-[#f7efde] tabular-nums">
            {activeRoute.totalDistanceMeters}m
          </span>
        )}
      </button>
    );
  }

  return (
    <section
      aria-label="Panel Navigasi Cerdas A*"
      className="rpg-paper animate-panel-in fixed top-[66px] left-3 z-20 w-[min(16.5rem,calc(100vw-1.5rem))] rounded-xl p-3 lg:top-[82px] lg:left-4 lg:w-64"
    >
      <div className="flex items-center justify-between border-b border-[#d6c09d] pb-2">
        <h2 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#3b281c] uppercase">
          <IconCompass className="h-4 w-4 text-[#2c4f7c]" />
          Navigasi A*
        </h2>
        <button
          type="button"
          onClick={onToggle}
          title="Perkecil panel"
          aria-label="Perkecil panel navigasi"
          className="rounded border border-[#c9ae86] bg-[#ede1c8] p-1 text-[#5a3e26] hover:bg-[#e2d2b2]"
        >
          <IconMinus className="h-3 w-3" />
        </button>
      </div>

      <div className="mt-2.5">
        <label htmlFor="destination-select" className="sr-only">
          Pilih gedung tujuan
        </label>
        <select
          id="destination-select"
          value={destinationBuildingId ?? ''}
          onChange={(e) => setDestinationBuildingId(e.target.value || null)}
          className="w-full rounded-lg border border-[#b79a72] bg-[#fbf6ea] px-2.5 py-1.5 text-xs font-semibold text-[#3b281c] outline-none focus:border-[#2c4f7c]"
        >
          <option value="">Pilih gedung tujuan...</option>
          {buildings.map((building) => (
            <option key={building.properties.id} value={building.properties.id}>
              {building.properties.name}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setRouteMode('fastest')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-bold transition-colors ${
            routeMode === 'fastest'
              ? 'border-[#1e3859] bg-[#2c4f7c] text-[#f7efde]'
              : 'border-[#c9ae86] bg-[#ede1c8] text-[#5a3e26] hover:bg-[#e3d3b4]'
          }`}
        >
          <IconBolt className="h-3.5 w-3.5" />
          Tercepat
        </button>
        <button
          type="button"
          onClick={() => setRouteMode('shaded')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-bold transition-colors ${
            routeMode === 'shaded'
              ? 'border-[#335732] bg-[#4e7d4b] text-[#f7efde]'
              : 'border-[#c9ae86] bg-[#ede1c8] text-[#5a3e26] hover:bg-[#e3d3b4]'
          }`}
        >
          <IconLeaf className="h-3.5 w-3.5" />
          Teduh
        </button>
      </div>

      {activeRoute && (
        <div className="rpg-inset mt-2.5 grid grid-cols-3 gap-1 rounded-lg px-2 py-2 text-center tabular-nums">
          <div>
            <p className="text-[9px] font-semibold tracking-wide text-[#7a5a3a] uppercase">Jarak</p>
            <p className="text-xs font-bold text-[#3b281c]">{activeRoute.totalDistanceMeters} m</p>
          </div>
          <div className="border-x border-[#d6c09d]">
            <p className="text-[9px] font-semibold tracking-wide text-[#7a5a3a] uppercase">Waktu</p>
            <p className="text-xs font-bold text-[#3b281c]">
              {formatDuration(activeRoute.estimatedTimeSeconds)}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-semibold tracking-wide text-[#7a5a3a] uppercase">Teduh</p>
            <p className="text-xs font-bold text-[#3c6a39]">{activeRoute.shadedPercentage}%</p>
          </div>
        </div>
      )}

      {routeError && (
        <p className="mt-2 rounded-lg border border-[#b2493b]/40 bg-[#f7e3df] px-2.5 py-1.5 text-[11px] font-semibold text-[#8c3227]">
          {routeError}
        </p>
      )}

      <div className="mt-2.5 flex flex-col gap-1.5">
        <button
          type="button"
          disabled={!canAutoWalk && !isAutoWalking}
          onClick={() => setIsAutoWalking(!isAutoWalking)}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-bold transition-colors ${
            isAutoWalking
              ? 'border-[#9d6f2a] bg-[#d49a3a] text-[#2c1b0e]'
              : canAutoWalk
                ? 'border-[#261911] bg-[#3d2a1e] text-[#f4e8cf] hover:bg-[#523827]'
                : 'cursor-not-allowed border-[#d6c09d] bg-[#e5d9c1] text-[#9b8568]'
          }`}
        >
          <IconPlay className="h-3.5 w-3.5" />
          {isAutoWalking ? 'Berhenti Jalan' : 'Jalan Otomatis'}
        </button>

        <button
          type="button"
          onClick={toggleRenovationMode}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-bold transition-colors ${
            renovationMode
              ? 'border-[#7c2920] bg-[#b2493b] text-[#fdf6f0]'
              : 'border-[#c9ae86] bg-[#ede1c8] text-[#5a3e26] hover:bg-[#e3d3b4]'
          }`}
        >
          <IconBarrier className="h-3.5 w-3.5" />
          {renovationMode ? 'Mode Renovasi: Aktif' : 'Simulasi Tutup Jalur'}
        </button>

        {renovationMode && (
          <p className="text-[10px] leading-snug text-[#6e5034]">
            Ketuk segmen jalan di peta untuk menutup atau membuka jalur.
          </p>
        )}

        {blockedSegmentIds.length > 0 && (
          <button
            type="button"
            onClick={clearBlockedSegments}
            className="w-full rounded py-1 text-[10px] font-bold text-[#99382b] hover:bg-[#b2493b]/10"
          >
            Buka {blockedSegmentIds.length} jalur ditutup
          </button>
        )}
      </div>
    </section>
  );
}
