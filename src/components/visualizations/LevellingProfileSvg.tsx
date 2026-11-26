import React from 'react';
import {
  LevellingResult,
  LevellingUnit,
  formatFixedClean,
} from '../../domain/surveying/index.ts';

interface LevellingProfileSvgProps {
  result: LevellingResult | null;
  distancePrecision?: number;
}

export const LevellingProfileSvg: React.FC<LevellingProfileSvgProps> = ({
  result,
  distancePrecision = 3,
}) => {
  const width = 680;
  const height = 270;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 46;

  if (!result) {
    return null;
  }

  // Strictly plot ONLY ground points that have real cumulativeDistance / chainage
  const plottedPoints = result.points.filter(
    (pt): pt is typeof pt & { cumulativeDistance: number } =>
      typeof pt.cumulativeDistance === 'number' && Number.isFinite(pt.cumulativeDistance)
  );

  const unitSym = result.unit === LevellingUnit.FEET ? 'ft' : 'm';

  if (plottedPoints.length < 2) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#102B46]">
              Longitudinal Levelling Profile
            </h3>
            <p className="text-xs text-slate-500">
              Plotted strictly from actual point chainages and computed Reduced Levels
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">Profile unavailable</span>
        </div>
        <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center text-xs text-slate-600">
          Enter valid chainages or setup sight distances on at least 2 stations to render the elevation profile. Missing chainages are never fabricated.
        </div>
      </div>
    );
  }

  const adjByIndex = new Map<number, number>();
  if (result.adjustment) {
    for (const ap of result.adjustment.points) {
      adjByIndex.set(ap.pointIndex, ap.adjustedRl);
    }
  }

  const minX = Math.min(...plottedPoints.map((p) => p.cumulativeDistance));
  const maxX = Math.max(...plottedPoints.map((p) => p.cumulativeDistance));
  const xSpan = Math.max(maxX - minX, 1e-6);

  const allRls: number[] = [];
  for (const p of plottedPoints) {
    allRls.push(p.reducedLevel);
    const adj = adjByIndex.get(p.pointIndex);
    if (adj !== undefined) allRls.push(adj);
  }
  const rawMinY = Math.min(...allRls);
  const rawMaxY = Math.max(...allRls);
  const yRange = Math.max(rawMaxY - rawMinY, 0.5);
  const minY = rawMinY - yRange * 0.14;
  const maxY = rawMaxY + yRange * 0.14;
  const ySpan = Math.max(maxY - minY, 1e-6);

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toSvgX = (dist: number) =>
    padLeft + ((dist - minX) / xSpan) * plotW;
  const toSvgY = (rl: number) =>
    padTop + plotH - ((rl - minY) / ySpan) * plotH;

  const polyPoints = plottedPoints
    .map((p) => `${toSvgX(p.cumulativeDistance).toFixed(2)},${toSvgY(p.reducedLevel).toFixed(2)}`)
    .join(' ');

  const adjPolyPoints = result.adjustment
    ? plottedPoints
        .map((p) => {
          const adjRl = adjByIndex.get(p.pointIndex) ?? p.reducedLevel;
          return `${toSvgX(p.cumulativeDistance).toFixed(2)},${toSvgY(adjRl).toFixed(2)}`;
        })
        .join(' ')
    : null;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * ySpan);
  const omittedCount = result.points.length - plottedPoints.length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">
            Longitudinal Levelling Profile
          </h3>
          <p className="text-xs text-slate-500">
            Plotting {plottedPoints.length} of {result.points.length} stations with valid chainages
            {omittedCount > 0 ? ` (${omittedCount} without chainage omitted)` : ''}
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#102B46] inline-block" />
            Unadjusted RL
          </span>
          {adjPolyPoints && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-[#20B89A] inline-block" />
              Adjusted RL
            </span>
          )}
        </div>
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[280px] select-none"
          role="img"
          aria-label="Longitudinal levelling elevation profile plotted from actual point chainages and reduced levels"
        >
          {/* Horizontal elevation gridlines */}
          {yTicks.map((val, idx) => {
            const y = toSvgY(val);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="monospace"
                  fill="#64748B"
                >
                  {formatFixedClean(val, 2)}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={height - padBottom}
            stroke="#94A3B8"
            strokeWidth="1.25"
          />
          <line
            x1={padLeft}
            y1={height - padBottom}
            x2={width - padRight}
            y2={height - padBottom}
            stroke="#94A3B8"
            strokeWidth="1.25"
          />

          {/* Unadjusted elevation line */}
          <polyline
            fill="none"
            stroke="#102B46"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyPoints}
          />

          {/* Adjusted elevation line if applied */}
          {adjPolyPoints && (
            <polyline
              fill="none"
              stroke="#20B89A"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={adjPolyPoints}
            />
          )}

          {/* Station markers and chainage ticks */}
          {plottedPoints.map((pt, idx) => {
            const cx = toSvgX(pt.cumulativeDistance);
            const cy = toSvgY(pt.reducedLevel);
            const fillColor = pt.isStartingBenchmark || pt.isClosingPoint
              ? '#102B46'
              : pt.isTurningPoint
                ? '#20B89A'
                : '#FFFFFF';
            const strokeColor = pt.isTurningPoint ? '#18987F' : '#102B46';

            return (
              <g key={`${pt.pointId}-${idx}`}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx}
                  y2={height - padBottom}
                  stroke="#CBD5E1"
                  strokeWidth="0.9"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={pt.isTurningPoint || pt.isStartingBenchmark || pt.isClosingPoint ? 4.5 : 3.5}
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={cy - 9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#102B46"
                >
                  {pt.pointId}
                </text>
                <text
                  x={cx}
                  y={height - padBottom + 14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fill="#64748B"
                >
                  {formatFixedClean(pt.cumulativeDistance, 1)}
                </text>
              </g>
            );
          })}

          {/* Axis Labels */}
          <text
            x={width / 2}
            y={height - 10}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="600"
            fill="#475569"
          >
            Chainage / Distance ({unitSym}) — Range {formatFixedClean(minX, distancePrecision)} to {formatFixedClean(maxX, distancePrecision)} {unitSym}
          </text>
          <text
            x={16}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="600"
            fill="#475569"
            transform={`rotate(-90 16 ${padTop + plotH / 2})`}
          >
            Reduced Level ({unitSym})
          </text>
        </svg>
      </div>
    </div>
  );
};
