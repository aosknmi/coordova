import React from 'react';
import {
  AdjustmentMethod,
  TraverseAdjustmentResult,
  formatFixedClean,
} from '../../domain/surveying/index.ts';

interface AdjustmentPlotSvgProps {
  result: TraverseAdjustmentResult | null;
  coordinatePrecision?: number;
  distancePrecision?: number;
}

export const AdjustmentPlotSvg: React.FC<AdjustmentPlotSvgProps> = ({
  result,
  coordinatePrecision = 4,
  distancePrecision = 4,
}) => {
  const width = 460;
  const height = 320;
  const pad = 44;

  if (!result) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-[#102B46]">Closure &amp; Adjustment Plot</h3>
          <p className="text-xs text-slate-500">Unadjusted path vs. balanced control closure</p>
        </div>
        <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 h-[280px] flex items-center justify-center text-xs text-slate-500">
          Calculate traverse adjustment to visualize closure geometry
        </div>
      </div>
    );
  }

  // Reconstruct unadjusted path from effective WCB / original lat & dep
  const active = result.activeAdjustment;
  const rawPoints: Array<{ station: string; e: number; n: number }> = [
    { station: result.startStation, e: result.startEasting, n: result.startNorthing },
  ];
  let rawE = result.startEasting;
  let rawN = result.startNorthing;
  const sourceRows = result.bowditch.applicable ? result.bowditch.rows : active.rows;
  for (const row of sourceRows) {
    rawE += row.originalDeparture;
    rawN += row.originalLatitude;
    rawPoints.push({ station: row.toStation, e: rawE, n: rawN });
  }

  const adjPoints = active.applicable
    ? active.schedule.map((r) => ({
        station: r.station,
        e: r.adjustedEasting,
        n: r.adjustedNorthing,
      }))
    : [];

  const allPoints = [
    ...rawPoints,
    ...adjPoints,
    {
      station: result.targetEndStation,
      e: result.targetEndEasting,
      n: result.targetEndNorthing,
    },
  ];

  const minE = Math.min(...allPoints.map((p) => p.e));
  const maxE = Math.max(...allPoints.map((p) => p.e));
  const minN = Math.min(...allPoints.map((p) => p.n));
  const maxN = Math.max(...allPoints.map((p) => p.n));

  const spanE = Math.max(maxE - minE, 1e-3);
  const spanN = Math.max(maxN - minN, 1e-3);
  const scale = Math.min((width - pad * 2) / spanE, (height - pad * 2) / spanN);
  const centerE = (minE + maxE) / 2;
  const centerN = (minN + maxN) / 2;

  const toSvg = (e: number, n: number) => ({
    x: width / 2 + (e - centerE) * scale,
    y: height / 2 - (n - centerN) * scale,
  });

  const rawSvg = rawPoints.map((p) => ({ ...p, ...toSvg(p.e, p.n) }));
  const adjSvg = adjPoints.map((p) => ({ ...p, ...toSvg(p.e, p.n) }));
  const targetSvg = toSvg(result.targetEndEasting, result.targetEndNorthing);
  const rawEndSvg = rawSvg[rawSvg.length - 1];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">Closure &amp; Adjustment Plot</h3>
          <p className="text-xs text-slate-500">
            Dashed: unadjusted path · Solid:{' '}
            {result.selectedMethod === AdjustmentMethod.BOWDITCH ? 'Bowditch' : 'Transit'} adjusted
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-[#18987F]">
          {result.relativePrecision.formatted}
        </span>
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[320px] select-none"
          role="img"
          aria-label="Traverse adjustment plot showing unadjusted vs adjusted stations"
        >
          <defs>
            <pattern id="adjGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
          </defs>

          <rect width={width} height={height} fill="url(#adjGrid)" />

          {/* North Arrow */}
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

          {/* Unadjusted path */}
          {rawSvg.length >= 2 && (
            <polyline
              points={rawSvg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="1.75"
              strokeDasharray="5 4"
            />
          )}

          {/* Linear Misclosure Vector */}
          {rawEndSvg && (
            <line
              x1={rawEndSvg.x}
              y1={rawEndSvg.y}
              x2={targetSvg.x}
              y2={targetSvg.y}
              stroke="#BE123C"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
          )}

          {/* Adjusted path */}
          {adjSvg.length >= 2 && (
            <polyline
              points={adjSvg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#102B46"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}

          {/* Station Markers */}
          {(adjSvg.length > 0 ? adjSvg : rawSvg).map((pt, idx, arr) => {
            const isControl = idx === 0 || idx === arr.length - 1;
            return (
              <g key={`${pt.station}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isControl ? 5.5 : 4}
                  fill={idx === 0 ? '#102B46' : isControl ? '#20B89A' : '#FFFFFF'}
                  stroke="#102B46"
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
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
        <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
          <div className="text-[11px] text-slate-500 font-sans">Total Length (P)</div>
          <div className="font-semibold text-[#102B46]">
            {formatFixedClean(result.linearMisclosure.totalLengthMetres, distancePrecision)} m
          </div>
        </div>
        <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
          <div className="text-[11px] text-slate-500 font-sans">Linear Misclosure (e)</div>
          <div className="font-semibold text-[#102B46]">
            {formatFixedClean(result.linearMisclosure.linearMisclosure, coordinatePrecision)} m
          </div>
        </div>
        <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-slate-500 font-sans">Closure Residual</div>
          <div className="font-semibold text-[#18987F]">
            {active.applicable
              ? `${formatFixedClean(active.residualClosureError, 6)} m`
              : 'Not applied'}
          </div>
        </div>
      </div>
    </div>
  );
};
