import React from 'react';
import { Quadrant } from '../../domain/surveying/index.ts';

interface CompassRoseSvgProps {
  wcbDegrees: number | null;
  quadrant?: Quadrant;
  subtitle?: string;
}

export const CompassRoseSvg: React.FC<CompassRoseSvgProps> = ({
  wcbDegrees,
  quadrant,
  subtitle,
}) => {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const r = 96;

  const hasBearing = wcbDegrees !== null && Number.isFinite(wcbDegrees);
  const wcb = hasBearing ? wcbDegrees : 0;
  const rad = (wcb * Math.PI) / 180;

  const tipX = cx + (r - 10) * Math.sin(rad);
  const tipY = cy - (r - 10) * Math.cos(rad);

  const arcR = 42;
  const arcX = cx + arcR * Math.sin(rad);
  const arcY = cy - arcR * Math.cos(rad);
  const largeArc = wcb > 180 ? 1 : 0;

  const ticks = Array.from({ length: 12 }, (_, idx) => {
    const deg = idx * 30;
    const tRad = (deg * Math.PI) / 180;
    const inner = deg % 90 === 0 ? r - 10 : r - 6;
    return {
      deg,
      x1: cx + inner * Math.sin(tRad),
      y1: cy - inner * Math.cos(tRad),
      x2: cx + r * Math.sin(tRad),
      y2: cy - r * Math.cos(tRad),
    };
  });

  // Highlight active quadrant sector subtly
  const quadrantSectorPath = (() => {
    if (!hasBearing || !quadrant) return null;
    switch (quadrant) {
      case Quadrant.NE:
        return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`;
      case Quadrant.SE:
        return `M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 1 ${cx} ${cy + r} Z`;
      case Quadrant.SW:
        return `M ${cx} ${cy} L ${cx} ${cy + r} A ${r} ${r} 0 0 1 ${cx - r} ${cy} Z`;
      case Quadrant.NW:
        return `M ${cx} ${cy} L ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx} ${cy - r} Z`;
    }
  })();

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#102B46]">Azimuth Compass Dial</h3>
          <p className="text-xs text-slate-500">
            {subtitle ?? 'Whole Circle Bearing clockwise from North'}
          </p>
        </div>
        {hasBearing && (
          <span className="font-mono text-xs font-semibold text-[#102B46] tabular-nums">
            {wcb.toFixed(2)}°
          </span>
        )}
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 flex items-center justify-center py-2">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[260px] h-auto select-none"
          role="img"
          aria-label="Compass rose showing Whole Circle Bearing clockwise from North"
        >
          {/* Outer bezel */}
          <circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />

          {/* Quadrant Sector Tint */}
          {quadrantSectorPath && (
            <path d={quadrantSectorPath} fill="#20B89A" fillOpacity="0.08" />
          )}

          {/* Cardinal Axes */}
          <line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke="#E2E8F0" strokeWidth="1" />
          <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="#E2E8F0" strokeWidth="1" />

          {/* 30° Tick Marks */}
          {ticks.map((t) => (
            <line
              key={t.deg}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.deg % 90 === 0 ? '#102B46' : '#94A3B8'}
              strokeWidth={t.deg % 90 === 0 ? '1.75' : '1'}
            />
          ))}

          {/* Cardinal Labels */}
          <text
            x={cx}
            y={cy - r - 12}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#102B46"
            fontFamily="JetBrains Mono, monospace"
          >
            N 0°
          </text>
          <text
            x={cx + r + 18}
            y={cy + 4}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#475569"
            fontFamily="JetBrains Mono, monospace"
          >
            E 90°
          </text>
          <text
            x={cx}
            y={cy + r + 18}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#475569"
            fontFamily="JetBrains Mono, monospace"
          >
            S 180°
          </text>
          <text
            x={cx - r - 20}
            y={cy + 4}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#475569"
            fontFamily="JetBrains Mono, monospace"
          >
            W 270°
          </text>

          {hasBearing && (
            <g>
              {/* WCB Clockwise Arc */}
              {wcb > 0.5 && (
                <path
                  d={`M ${cx} ${cy - arcR} A ${arcR} ${arcR} 0 ${largeArc} 1 ${arcX} ${arcY}`}
                  fill="none"
                  stroke="#20B89A"
                  strokeWidth="2.5"
                />
              )}

              {/* Bearing Vector */}
              <line
                x1={cx}
                y1={cy}
                x2={tipX}
                y2={tipY}
                stroke="#102B46"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={tipX} cy={tipY} r="4.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="1.5" />
            </g>
          )}

          {/* Center Pivot */}
          <circle cx={cx} cy={cy} r="5" fill="#102B46" />
          <circle cx={cx} cy={cy} r="2" fill="#FFFFFF" />
        </svg>
      </div>
    </div>
  );
};
