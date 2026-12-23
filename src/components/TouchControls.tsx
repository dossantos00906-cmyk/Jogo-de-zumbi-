import { useRef, useState } from 'react';

interface TouchControlsProps {
  onMove: (x: number, z: number) => void;
  onAimFire: (x: number, z: number, firing: boolean) => void;
}

export function TouchControls({ onMove, onAimFire }: TouchControlsProps) {
  const moveOrigin = useRef<{ x: number; y: number } | null>(null);
  const aimOrigin = useRef<{ x: number; y: number } | null>(null);
  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0 });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0 });

  const clampPad = (dx: number, dy: number, maxR = 34) => {
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      return { x: (dx / dist) * maxR, y: (dy / dist) * maxR, nx: dx / dist, ny: dy / dist };
    }
    return { x: dx, y: dy, nx: dist > 4 ? dx / maxR : 0, ny: dist > 4 ? dy / maxR : 0 };
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex items-center justify-between px-5 sm:hidden">
      {/* Left virtual joystick: Move */}
      <div
        className="pointer-events-auto relative flex h-24 w-24 items-center justify-center rounded-full border border-white/20"
        style={{ backgroundColor: 'rgba(13, 17, 23, 0.6)' }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          moveOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          const c = clampPad(e.clientX - moveOrigin.current.x, e.clientY - moveOrigin.current.y);
          setMoveKnob({ x: c.x, y: c.y });
          onMove(c.nx, c.ny);
        }}
        onPointerMove={(e) => {
          if (!moveOrigin.current) return;
          const c = clampPad(e.clientX - moveOrigin.current.x, e.clientY - moveOrigin.current.y);
          setMoveKnob({ x: c.x, y: c.y });
          onMove(c.nx, c.ny);
        }}
        onPointerUp={() => {
          moveOrigin.current = null;
          setMoveKnob({ x: 0, y: 0 });
          onMove(0, 0);
        }}
        onPointerCancel={() => {
          moveOrigin.current = null;
          setMoveKnob({ x: 0, y: 0 });
          onMove(0, 0);
        }}
      >
        <div
          className="h-9 w-9 rounded-full bg-white/75"
          style={{ transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)` }}
        />
      </div>

      {/* Right virtual joystick: Aim & Fire */}
      <div
        className="pointer-events-auto relative flex h-24 w-24 items-center justify-center rounded-full border border-amber-400/40"
        style={{ backgroundColor: 'rgba(13, 17, 23, 0.6)' }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          aimOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          const c = clampPad(e.clientX - aimOrigin.current.x, e.clientY - aimOrigin.current.y);
          setAimKnob({ x: c.x, y: c.y });
          onAimFire(c.nx, c.ny, true);
        }}
        onPointerMove={(e) => {
          if (!aimOrigin.current) return;
          const c = clampPad(e.clientX - aimOrigin.current.x, e.clientY - aimOrigin.current.y);
          setAimKnob({ x: c.x, y: c.y });
          onAimFire(c.nx, c.ny, true);
        }}
        onPointerUp={() => {
          aimOrigin.current = null;
          setAimKnob({ x: 0, y: 0 });
          onAimFire(0, 0, false);
        }}
        onPointerCancel={() => {
          aimOrigin.current = null;
          setAimKnob({ x: 0, y: 0 });
          onAimFire(0, 0, false);
        }}
      >
        <div
          className="h-9 w-9 rounded-full bg-amber-400/85"
          style={{ transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)` }}
        />
      </div>
    </div>
  );
}
