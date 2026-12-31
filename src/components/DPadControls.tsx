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
      className="flex h-10 w-10 touch-none select-none items-center justify-center rounded-lg border-2 border-[#9f7d55] bg-[#f7efde]/90 text-xs font-bold text-[#3b281c] shadow-[0_2px_0_rgba(90,62,38,0.35)] transition-colors active:translate-y-px active:bg-[#d49a3a] sm:h-11 sm:w-11"
    >
      {children}
    </button>
  );
}

const ANALOG_MAX_RADIUS = 38;

function AnalogJoystick({ onDirectionChange }: DPadControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, ANALOG_MAX_RADIUS);
    const angle = dist > 0 ? Math.atan2(rawY, rawX) : 0;

    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;
    setKnobOffset({ x: kx, y: ky });

    // Konversi ke arah layar (-1..1), +Y = atas (sehingga y dibalik).
    const strength = clamped / ANALOG_MAX_RADIUS;
    if (strength < 0.14) {
      onDirectionChange(0, 0);
    } else {
      onDirectionChange(Math.cos(angle) * strength, -Math.sin(angle) * strength);
    }
  };

  const handleDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    setActive(true);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onDirectionChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Joystick analog virtual"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      className="relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-[#6b4b33]/75 bg-[#3d2a1e]/30 shadow-inner backdrop-blur-[2px]"
    >
      <span className="pointer-events-none absolute top-1.5 text-[9px] font-bold text-[#f4e8cf]/65">
        ▲
      </span>
      <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-bold text-[#f4e8cf]/65">
        ▼
      </span>
      <span className="pointer-events-none absolute left-2 text-[9px] font-bold text-[#f4e8cf]/65">
        ◀
      </span>
      <span className="pointer-events-none absolute right-2 text-[9px] font-bold text-[#f4e8cf]/65">
        ▶
      </span>

      <div
        className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#6b4b33] shadow-md transition-colors ${
          active ? 'bg-[#e6c278]' : 'bg-[#f4e8cf]'
        }`}
        style={{
          transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
        }}
      >
        <div className="h-5 w-5 rounded-full border border-[#9f7d55]/50 bg-[#e6d5b8]" />
      </div>
    </div>
  );
}

export function DPadControls({ onDirectionChange }: DPadControlsProps) {
  const joystickStyle = useGameStore((state) => state.joystickStyle);
  const setJoystickStyle = useGameStore((state) => state.setJoystickStyle);

  return (
    <div
      aria-label="Kontrol gerak virtual"
      className="fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex flex-col items-end gap-1.5 lg:right-4 lg:bottom-[168px]"
    >
      <div className="flex overflow-hidden rounded-lg border border-[#6b4b33] bg-[#3d2a1e]/90 p-0.5 text-[9px] font-bold tracking-wide text-[#dfcba3] uppercase shadow-sm">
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

      {joystickStyle === 'analog' ? (
        <AnalogJoystick onDirectionChange={onDirectionChange} />
      ) : (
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
    </div>
  );
}
