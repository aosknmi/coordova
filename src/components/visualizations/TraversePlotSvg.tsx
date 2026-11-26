import React from 'react';
import { TraverseResult, formatFixedClean } from '../../domain/surveying/index.ts';

interface TraversePlotSvgProps {
  result: TraverseResult | null;
  coordinatePrecision?: number;
  distancePrecision?: number;
}

export const TraversePlotSvg: React.FC<TraversePlotSvgProps> = ({
  result,
  coordinatePrecision = 4,
  distancePrecision = 4,
}) => {
  const width = 440;
  const height = 320;
  const pad = 44;

  const points = result
    ? result.schedule.map((row) => ({
        station: row.station,
        e: row.easting,
        n: row.northing,
      }))
    : [];

  let minE = 0;
  let maxE = 1;
  let minN = 0;
  let maxN = 1;

  if (points.length > 0) {
    minE = Math.min(...points.map((p) => p.e));
    maxE = Math.max(...points.map((p) => p.e));
    minN = Math.min(...points.map((p) => p.n));
    maxN = Math.max(...points.map((p) => p.n));
  }

  const spanE = Math.max(maxE - minE, 1e-3);
  const spanN = Math.max(maxN - minN, 1e-3);
  const availW = width - pad * 2;
  const availH = height - pad * 2;
  const scale = Math.min(availW / spanE, availH / spanN);

  const centerE = (minE + maxE) / 2;
  const centerN = (minN + maxN) / 2;

  const toSvg = (e: number, n: number) => ({
    x: width / 2 + (e - centerE) * scale,
    y: height / 2 - (n - centerN) * scale,
  });

  const plotted = points.map((p) => ({
    ...p,
    ...toSvg(p.e, p.n),
  }));

  const polylinePoints = plotted.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">Traverse Network Plot</h3>
          <p className="text-xs text-slate-500">Proportional Easting / Northing station path</p>
        </div>
        {result && (
          <span className="text-xs font-mono tabular-nums text-[#18987F] font-semibold">
            {result.legs.length} {result.legs.length === 1 ? 'leg' : 'legs'}
          </span>
        )}
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden flex items-center justify-center">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[320px] select-none"
          role="img"
          aria-label="Traverse network plot showing sequential stations"
        >
          <defs>
            <pattern id="traverseGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
            <marker
              id="traverseArrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M 0 0.5 L 6.5 3.5 L 0 6.5 Z" fill="#20B89A" />
            </marker>
          </defs>

          <rect width={width} height={height} fill="url(#traverseGrid)" />

          {/* North Indicator */}
          <g transform={`translate(${width - 28}, 28)`}>
            <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="0" y1="8" x2="0" y2="-7" stroke="#102B46" strokeWidth="1.5" />
            <polygon points="0,-10 -3,-3 3,-3" fill="#102B46" />
            <text
              x="0"
              y="16"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#102B46"
              fontFamily="JetBrains Mono, monospace"
            >
              N
            </text>
          </g>

          {!result || plotted.length < 2 ? (
            <text
              x={width / 2}
              y={height / 2}
              textAnchor="middle"
              fontSize="12"
              fill="#64748B"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Calculate traverse legs to plot station geometry
            </text>
          ) : (
            <g>
              {/* Polyline path */}
              <polyline
                points={polylinePoints}
                fill="none"
                stroke="#102B46"
                strokeWidth="2.25"
                strokeLinejoin="round"
              />

              {/* Directional arrows per leg */}
              {plotted.slice(0, -1).map((pt, idx) => {
                const next = plotted[idx + 1];
                const midX = (pt.x + next.x) / 2;
                const midY = (pt.y + next.y) / 2;
                return (
                  <line
                    key={`leg-${idx}`}
                    x1={pt.x}
                    y1={pt.y}
                    x2={midX}
                    y2={midY}
                    stroke="#102B46"
                    strokeWidth="2.25"
                    markerEnd="url(#traverseArrow)"
                  />
                );
              })}

              {/* Station Nodes */}
              {plotted.map((pt, idx) => {
                const isStart = idx === 0;
                const isEnd = idx === plotted.length - 1;
                return (
                  <g key={`${pt.station}-${idx}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isStart || isEnd ? 5.5 : 4.5}
                      fill={isStart ? '#102B46' : isEnd ? '#20B89A' : '#FFFFFF'}
                      stroke={isStart ? '#FFFFFF' : '#102B46'}
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x + 8}
                      y={pt.y - 7}
                      fontSize="10"
                      fontWeight="700"
                      fill="#102B46"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.station}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {result && (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">Total Distance</div>
            <div className="text-[#102B46] font-semibold">
              {formatFixedClean(result.totalDistanceMetres, distancePrecision)} m
            </div>
          </div>
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">Σ Latitude (ΔN)</div>
            <div className="text-[#102B46] font-semibold">
              {formatFixedClean(result.sumLatitude, coordinatePrecision)} m
            </div>
          </div>
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">Σ Departure (ΔE)</div>
            <div className="text-[#102B46] font-semibold">
              {formatFixedClean(result.sumDeparture, coordinatePrecision)} m
            </div>
          </div>
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">
              {result.isClosedLoop ? 'Loop Misclosure' : 'End-to-Start Span'}
            </div>
            <div className="text-[#18987F] font-semibold">
              {formatFixedClean(result.closingMisclosure, coordinatePrecision)} m
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
