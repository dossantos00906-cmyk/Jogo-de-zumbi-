import type { RadarBlip } from '../game/types';

interface RadarProps {
  blips: RadarBlip[];
  playerAngle: number;
}

export function Radar({ blips, playerAngle }: RadarProps) {
  const size = 96;
  const center = size / 2;
  const radius = center - 5;

  return (
    <div
      className="relative rounded-full border border-white/15"
      style={{
        width: size,
        height: size,
        backgroundColor: 'rgba(13, 17, 23, 0.84)',
      }}
      aria-label="Radar tático"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        <circle cx={center} cy={center} r={radius * 0.65} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx={center} cy={center} r={radius * 0.32} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1={center} y1={5} x2={center} y2={size - 5} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
        <line x1={5} y1={center} x2={size - 5} y2={center} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

        {blips.map((b, i) => {
          const x = center + b.dx * radius;
          const y = center + b.dz * radius;
          if (b.kind === 'alpha') {
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={6.2} fill="none" stroke="#ff5a1f" strokeWidth="1.2" opacity="0.85" />
                <circle cx={x} cy={y} r={3.8} fill="#ff3b30" />
              </g>
            );
          }
          const fill =
            b.kind === 'pickup'
              ? '#22c55e'
              : b.kind === 'turret'
                ? '#38bdf8'
                : b.kind === 'spitter'
                  ? '#2dd4bf'
                  : b.kind === 'brute'
                    ? '#f59e0b'
                    : b.kind === 'exploder'
                      ? '#a3e635'
                      : '#ef4444';
          const r = b.kind === 'brute' ? 3.5 : b.kind === 'spitter' ? 2.7 : b.kind === 'pickup' ? 2.6 : 2.2;
          return <circle key={i} cx={x} cy={y} r={r} fill={fill} />;
        })}

        {/* Player arrow */}
        <g
          transform={`translate(${center}, ${center}) rotate(${(-playerAngle * 180) / Math.PI + 180})`}
        >
          <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#f8fafc" />
        </g>
      </svg>
    </div>
  );
}
