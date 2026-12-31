import { useRef, useState, type PointerEvent } from 'react';
import { useGameStore } from '../store/gameStore';

interface DPadControlsProps {
  onDirectionChange: (x: number, y: number) => void;
}

interface DPadButtonProps {
  label: string;
  dx: number;
  dy: number;
  onDirectionChange: (x: number, y: number) => void;
  children: string;
}

function DPadButton({ label, dx, dy, onDirectionChange, children }: DPadButtonProps) {
  const handleDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    onDirectionChange(dx, dy);
  };

  const handleRelease = () => {
    onDirectionChange(0, 0);
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleRelease}
      onPointerCancel={handleRelease}
      onPointerLeave={handleRelease}
      className="flex h-10 w-10 touch-none select-none items-center justify-center rounded-lg border-2 border-[#9f7d55] bg-[#f7efde]/95 text-xs font-bold text-[#3b281c] shadow-[0_2px_0_rgba(90,62,38,0.35)] transition-colors active:translate-y-px active:bg-[#d49a3a] sm:h-11 sm:w-11"
    >
      {children}
    </button>
  );
}

const ANALOG_MAX_RADIUS = 38;
const ANALOG_HALF = 56; // separuh lebar/tinggi base 112px (h-28 w-28)

/**
 * Analog Joystick Dinamis (Floating):
 * - Bisa disentuh & diseret dari mana saja di zona kontrol kanan-bawah.
 * - Base analog otomatis muncul tepat di bawah jempol (dijaga agar tidak pernah keluar layar).
 * - Saat idle, tetap menampilkan bayangan analog kecil di pojok kanan bawah sebagai penanda.
 */
function FloatingAnalogJoystick({ onDirectionChange }: DPadControlsProps) {
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    // Jaga agar lingkaran analog selalu utuh di dalam layar HP apa pun.
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const clampedX = Math.max(ANALOG_HALF + 12, Math.min(vw - ANALOG_HALF - 12, e.clientX));
    const clampedY = Math.max(ANALOG_HALF + 12, Math.min(vh - ANALOG_HALF - 28, e.clientY));

    originRef.current = { x: clampedX, y: clampedY };
    setOrigin({ x: clampedX, y: clampedY });
    setKnobOffset({ x: 0, y: 0 });
    onDirectionChange(0, 0);
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !originRef.current) return;
    e.stopPropagation();

    const rawX = e.clientX - originRef.current.x;
    const rawY = e.clientY - originRef.current.y;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, ANALOG_MAX_RADIUS);
    const angle = dist > 0 ? Math.atan2(rawY, rawX) : 0;

    setKnobOffset({
      x: dist > 0 ? Math.cos(angle) * clamped : 0,
      y: dist > 0 ? Math.sin(angle) * clamped : 0,
    });

    const strength = clamped / ANALOG_MAX_RADIUS;
    if (strength < 0.14) {
      onDirectionChange(0, 0);
    } else {
      onDirectionChange(Math.cos(angle) * strength, -Math.sin(angle) * strength);
    }
  };

  const handleEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    originRef.current = null;
    setOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    onDirectionChange(0, 0);
  };

  return (
    <>
      {/* Zona sentuh luas transparan di area kanan-bawah & tengah-kanan agar analog bebas muncul di bawah jempol */}
      <div
        role="application"
        aria-label="Area sentuh analog joystick dinamis"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleEnd}
        onPointerCancel={handleEnd}
        className="fixed right-0 bottom-0 z-10 h-[44dvh] w-[55vw] touch-none select-none lg:h-[38dvh] lg:w-[28vw]"
        style={{ bottom: 'env(safe-area-inset-bottom, 0px)' }}
      />

      {/* Indikator idle yang selalu terlihat aman di atas tepi bawah HP */}
      {!origin && (
        <div
          aria-hidden="true"
          className="mobile-safe-analog-idle pointer-events-none fixed right-4 z-10 flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-[#6b4b33]/75 bg-[#3d2a1e]/25 backdrop-blur-[1px] lg:right-5"
        >
          <span className="pointer-events-none absolute top-1 text-[8px] font-bold text-[#f4e8cf]/80">
            ▲
          </span>
          <span className="pointer-events-none absolute bottom-1 text-[8px] font-bold text-[#f4e8cf]/80">
            ▼
          </span>
          <span className="pointer-events-none absolute left-1.5 text-[8px] font-bold text-[#f4e8cf]/80">
            ◀
          </span>
          <span className="pointer-events-none absolute right-1.5 text-[8px] font-bold text-[#f4e8cf]/80">
            ▶
          </span>
          <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#6b4b33]/80 bg-[#f4e8cf]/85 shadow-sm">
            <span className="text-[8px] font-bold tracking-wider text-[#5a3e26] uppercase">
              GESER
            </span>
          </div>
        </div>
      )}

      {/* Analog aktif yang muncul bebas tepat di posisi sentuhan jari */}
      {origin && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-30 flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#6b4b33] bg-[#3d2a1e]/40 shadow-lg backdrop-blur-[2px]"
          style={{
            left: `${origin.x - ANALOG_HALF}px`,
            top: `${origin.y - ANALOG_HALF}px`,
          }}
        >
          <span className="pointer-events-none absolute top-1.5 text-[9px] font-bold text-[#f4e8cf]/75">
            ▲
          </span>
          <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-bold text-[#f4e8cf]/75">
            ▼
          </span>
          <span className="pointer-events-none absolute left-2 text-[9px] font-bold text-[#f4e8cf]/75">
            ◀
          </span>
          <span className="pointer-events-none absolute right-2 text-[9px] font-bold text-[#f4e8cf]/75">
            ▶
          </span>

          <div
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#6b4b33] bg-[#e6c278] shadow-md"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          >
            <div className="h-5 w-5 rounded-full border border-[#9f7d55]/60 bg-[#f4e8cf]/85" />
          </div>
        </div>
      )}
    </>
  );
}

export function DPadControls({ onDirectionChange }: DPadControlsProps) {
  const joystickStyle = useGameStore((state) => state.joystickStyle);
  const setJoystickStyle = useGameStore((state) => state.setJoystickStyle);

  return (
    <>
      {joystickStyle === 'analog' && (
        <FloatingAnalogJoystick onDirectionChange={onDirectionChange} />
      )}

      <div
        aria-label="Kontrol gerak virtual"
        className="mobile-safe-right-controls fixed right-3 z-20 flex flex-col items-end gap-1.5 lg:right-4"
      >
        {joystickStyle === 'dpad' && (
          <div className="grid grid-cols-3 grid-rows-3 gap-1">
            <div />
            <DPadButton label="Jalan ke atas" dx={0} dy={1} onDirectionChange={onDirectionChange}>
              ▲
            </DPadButton>
            <div />

            <DPadButton label="Jalan ke kiri" dx={-1} dy={0} onDirectionChange={onDirectionChange}>
              ◀
            </DPadButton>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#6b4b33]/40 bg-[#3d2a1e]/20 text-[8px] font-bold tracking-wider text-[#3b281c] sm:h-11 sm:w-11 sm:text-[9px]">
              MOVE
            </div>
            <DPadButton label="Jalan ke kanan" dx={1} dy={0} onDirectionChange={onDirectionChange}>
              ▶
            </DPadButton>

            <div />
            <DPadButton label="Jalan ke bawah" dx={0} dy={-1} onDirectionChange={onDirectionChange}>
              ▼
            </DPadButton>
            <div />
          </div>
        )}

        {/* Toggle Analog / D-Pad diletakkan aman di atas tepi bawah agar selalu terlihat */}
        <div className="flex overflow-hidden rounded-lg border border-[#6b4b33] bg-[#3d2a1e]/95 p-0.5 text-[9px] font-bold tracking-wide text-[#dfcba3] uppercase shadow-sm">
          <button
            type="button"
            onClick={() => {
              onDirectionChange(0, 0);
              setJoystickStyle('analog');
            }}
            className={`rounded-md px-2 py-0.5 transition-colors ${
              joystickStyle === 'analog' ? 'bg-[#d49a3a] text-[#2c1b0e]' : 'hover:text-[#f8efda]'
            }`}
          >
            Analog
          </button>
          <button
            type="button"
            onClick={() => {
              onDirectionChange(0, 0);
              setJoystickStyle('dpad');
            }}
            className={`rounded-md px-2 py-0.5 transition-colors ${
              joystickStyle === 'dpad' ? 'bg-[#d49a3a] text-[#2c1b0e]' : 'hover:text-[#f8efda]'
            }`}
          >
            D-Pad
          </button>
        </div>
      </div>
    </>
  );
}
