import type { BuildingProperties } from '../types/campus';

interface BuildingInfoCardProps {
  building: BuildingProperties;
  onClose: () => void;
}

export function BuildingInfoCard({ building, onClose }: BuildingInfoCardProps) {
  return (
    <aside
      aria-label={`Informasi ${building.name}`}
      className="animate-panel-in fixed right-4 bottom-4 z-10 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-[#d97706] bg-[#fffbeb]/95 p-4 shadow-[0_4px_0_#92400e]/30 backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/15"
              style={{ backgroundColor: building.color }}
              aria-hidden="true"
            />
            <span className="truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 capitalize">
              {building.category}
            </span>
          </div>
          <h2 className="text-base leading-snug font-semibold text-slate-900">{building.name}</h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup informasi gedung"
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-5 w-5"
          >
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{building.description}</p>

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        <span>Tinggi bangunan</span>
        <span className="font-semibold text-slate-800">{building.height} meter</span>
      </div>
    </aside>
  );
}
