import React from 'react';
import {
  SettingOutOrientationMode,
  SettingOutResult,
  SettingOutTurnDirection,
  degToRad,
  formatDms,
  formatFixedClean,
} from '../../domain/surveying/index.ts';

interface SettingOutDiagramSvgProps {
  result: SettingOutResult | null;
  distancePrecision?: number;
  coordinatePrecision?: number;
}

interface Pt {
  x: number;
  y: number;
}

export const SettingOutDiagramSvg: React.FC<SettingOutDiagramSvgProps> = ({
  result,
  distancePrecision = 4,
  coordinatePrecision = 4,
}) => {
  const width = 540;
  const height = 370;
  const pad = 58;

  if (!result) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#102B46]">
              Setting-Out Geometry Schematic
            </h3>
            <p className="text-xs text-slate-500">
              North-up station, target vector, reference ray, and horizontal turn arc
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">Awaiting inputs</span>
        </div>
        <div className="bg-[#F8FAFC] rounded-xl border border-dashed border-slate-300 h-[280px] flex flex-col items-center justify-center px-6 text-center gap-2">
          <p className="text-xs text-slate-600 max-w-sm leading-relaxed">
            Enter occupied station and target coordinates or polar bearing and horizontal
            distance to display the setting-out schematic.
          </p>
          <p className="text-[11px] text-slate-500">
            Schematic diagram — not to scale · Mathematical guidance only
          </p>
        </div>
      </div>
    );
  }

  const stnWorld: Pt = { x: 0, y: 0 };
  const targetWorldRaw: Pt = { x: result.deltaE, y: result.deltaN };
  const isCoincident = result.isCoincidentZeroDistance;

  // Determine visual reference ray length & optional backsight point while keeping true azimuths exact.
  const targetSpan = Math.max(result.horizontalDistance, 1);
  let refRayEndWorld: Pt | null = null;
  let bsWorldVisual: Pt | null = null;

  if (result.orientationBearingDegrees !== null) {
    const refRad = degToRad(result.orientationBearingDegrees);
    const dirX = Math.sin(refRad);
    const dirY = Math.cos(refRad);

    if (
      result.orientationMode === SettingOutOrientationMode.BACKSIGHT_POINT &&
      result.backsightDistance !== null
    ) {
      const bsDist = result.backsightDistance;
      // Keep BS visually proportional when reasonable; clamp extreme scale ratios so turn arc stays legible.
      const visualBsDist = isCoincident
        ? 100
        : Math.min(Math.max(bsDist, targetSpan * 0.45), targetSpan * 1.65);
      bsWorldVisual = { x: dirX * visualBsDist, y: dirY * visualBsDist };
      refRayEndWorld = bsWorldVisual;
    } else {
      const rayLen = isCoincident ? 100 : targetSpan * 0.85;
      refRayEndWorld = { x: dirX * rayLen, y: dirY * rayLen };
    }
  }

  const northRayLen = isCoincident ? 100 : targetSpan * 0.72;
  const northRayEndWorld: Pt = { x: 0, y: northRayLen };

  const bounds: Pt[] = [stnWorld, northRayEndWorld];
  if (!isCoincident) {
    bounds.push(targetWorldRaw);
  }
  if (refRayEndWorld) {
    bounds.push(refRayEndWorld);
  }
  if (bounds.length === 1) {
    bounds.push({ x: 1, y: 1 }, { x: -1, y: -1 });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of bounds) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const toSvg = (p: Pt): Pt => ({
    x: width / 2 + (p.x - midX) * scale,
    y: height / 2 - (p.y - midY) * scale,
  });

  const stnSvg = toSvg(stnWorld);
  const targetSvg = toSvg(targetWorldRaw);
  const northEndSvg = toSvg(northRayEndWorld);
  const refEndSvg = refRayEndWorld ? toSvg(refRayEndWorld) : null;
  const bsSvg = bsWorldVisual ? toSvg(bsWorldVisual) : null;

  // Helper to build SVG clockwise arc from bearingA to bearingB around stnSvg
  const buildClockwiseArc = (
    center: Pt,
    radius: number,
    startBearingDeg: number,
    sweepDeg: number
  ): { path: string; midPoint: Pt } | null => {
    if (sweepDeg <= 0.25) return null;
    const steps = Math.max(12, Math.ceil((sweepDeg / 360) * 48));
    const pts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const deg = startBearingDeg + (sweepDeg * i) / steps;
      const rad = degToRad(deg);
      const ax = center.x + radius * Math.sin(rad);
      const ay = center.y - radius * Math.cos(rad);
      pts.push(`${i === 0 ? 'M' : 'L'} ${ax.toFixed(2)} ${ay.toFixed(2)}`);
    }
    const midRad = degToRad(startBearingDeg + sweepDeg / 2);
    return {
      path: pts.join(' '),
      midPoint: {
        x: center.x + (radius + 14) * Math.sin(midRad),
        y: center.y - (radius + 14) * Math.cos(midRad),
      },
    };
  };

  const targetVecPxLen = Math.hypot(targetSvg.x - stnSvg.x, targetSvg.y - stnSvg.y);
  const wcbArc =
    !isCoincident && result.targetBearingDegrees !== null
      ? buildClockwiseArc(
          stnSvg,
          Math.min(34, Math.max(20, targetVecPxLen * 0.28)),
          0,
          result.targetBearingDegrees
        )
      : null;

  const turnArc =
    !isCoincident &&
    result.turn !== null &&
    result.orientationBearingDegrees !== null &&
    !result.turn.isAlignedZero
      ? (() => {
          const isShortCcw =
            result.turn.shortestTurnDirection === SettingOutTurnDirection.COUNTERCLOCKWISE;
          const startBearing = isShortCcw
            ? result.turn.targetBearingDegrees
            : result.orientationBearingDegrees;
          const sweep = result.turn.shortestTurnDegrees;
          return buildClockwiseArc(
            stnSvg,
            Math.min(54, Math.max(30, targetVecPxLen * 0.42)),
            startBearing,
            sweep
          );
        })()
      : null;

  const targetMidSvg: Pt = {
    x: (stnSvg.x + targetSvg.x) / 2,
    y: (stnSvg.y + targetSvg.y) / 2,
  };

  const wcbHeaderText =
    result.targetBearingDegrees !== null && result.targetBearingDms !== null
      ? `WCB ${formatFixedClean(result.targetBearingDegrees, 2)}° (${formatDms(
          result.targetBearingDms,
          1
        )})`
      : 'Bearing undefined';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">
            Setting-Out Geometry Schematic
          </h3>
          <p className="text-xs text-slate-500">
            Schematic diagram — not to scale (North-up Easting / Northing)
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-[#18987F]">
          D = {formatFixedClean(result.horizontalDistance, distancePrecision)} m ·{' '}
          {wcbHeaderText}
        </span>
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[370px] select-none"
          role="img"
          aria-label="Setting-out schematic showing occupied station, target point, optional backsight or reference orientation ray, bearing, distance, and turn angle"
        >
          <defs>
            <pattern id="settingOutGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
            <marker
              id="settingOutTargetArrow"
              markerWidth="8"
              markerHeight="8"
              refX="6.5"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 Z" fill="#20B89A" />
            </marker>
            <marker
              id="settingOutRefArrow"
              markerWidth="7"
              markerHeight="7"
              refX="5.5"
              refY="3.5"
              orient="auto"
            >
              <path d="M 0 1 L 6 3.5 L 0 6 Z" fill="#64748B" />
            </marker>
          </defs>

          <rect width={width} height={height} fill="url(#settingOutGrid)" />

          {/* North Arrow Badge (Top Right) */}
          <g transform={`translate(${width - 34}, 34)`}>
            <circle cx="0" cy="0" r="16" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="0" y1="9" x2="0" y2="-9" stroke="#102B46" strokeWidth="1.5" />
            <polygon points="0,-11 -3.5,-4 3.5,-4" fill="#102B46" />
            <text
              x="0"
              y="18"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#102B46"
              fontFamily="JetBrains Mono, monospace"
            >
              N
            </text>
          </g>

          {/* Grid North Reference Ray from Station */}
          <line
            x1={stnSvg.x}
            y1={stnSvg.y}
            x2={northEndSvg.x}
            y2={Math.min(northEndSvg.y, stnSvg.y - 42)}
            stroke="#94A3B8"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <text
            x={stnSvg.x}
            y={Math.min(northEndSvg.y, stnSvg.y - 42) - 6}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill="#64748B"
            fontFamily="JetBrains Mono, monospace"
          >
            0° N
          </text>

          {/* Reference Orientation / Backsight Ray */}
          {refEndSvg && result.orientationBearingDegrees !== null && (
            <g>
              <line
                x1={stnSvg.x}
                y1={stnSvg.y}
                x2={refEndSvg.x}
                y2={refEndSvg.y}
                stroke="#64748B"
                strokeWidth="1.8"
                strokeDasharray="6 4"
                markerEnd={bsSvg ? undefined : 'url(#settingOutRefArrow)'}
              />
              {bsSvg && result.backsightPoint ? (
                <g>
                  <rect
                    x={bsSvg.x - 4.5}
                    y={bsSvg.y - 4.5}
                    width="9"
                    height="9"
                    rx="1.5"
                    fill="#475569"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <text
                    x={bsSvg.x + 10}
                    y={bsSvg.y - 6}
                    textAnchor="start"
                    fontSize="10"
                    fontWeight="700"
                    fill="#334155"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {result.backsightPoint.pointId} (BS)
                  </text>
                </g>
              ) : (
                <text
                  x={refEndSvg.x + (refEndSvg.x >= stnSvg.x ? 8 : -8)}
                  y={refEndSvg.y - 6}
                  textAnchor={refEndSvg.x >= stnSvg.x ? 'start' : 'end'}
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#475569"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Ref {formatFixedClean(result.orientationBearingDegrees, 2)}°
                </text>
              )}
            </g>
          )}

          {/* WCB Arc from North */}
          {wcbArc && result.targetBearingDegrees !== null && (
            <path
              d={wcbArc.path}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="1.4"
              strokeDasharray="2 2"
            />
          )}

          {/* Horizontal Turn Arc between Orientation Ray & Target Vector */}
          {turnArc && result.turn && (
            <g>
              <path d={turnArc.path} fill="none" stroke="#D97706" strokeWidth="2.1" />
              <text
                x={turnArc.midPoint.x}
                y={turnArc.midPoint.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="10"
                fontWeight="700"
                fill="#B45309"
                fontFamily="JetBrains Mono, monospace"
              >
                {result.turn.shortestTurnDirection === SettingOutTurnDirection.CLOCKWISE
                  ? 'R '
                  : result.turn.shortestTurnDirection ===
                    SettingOutTurnDirection.COUNTERCLOCKWISE
                  ? 'L '
                  : ''}
                {formatFixedClean(result.turn.shortestTurnDegrees, 2)}°
              </text>
            </g>
          )}

          {/* Main Stakeout Vector or Coincident Indicator */}
          {!isCoincident ? (
            <g>
              <line
                x1={stnSvg.x}
                y1={stnSvg.y}
                x2={targetSvg.x}
                y2={targetSvg.y}
                stroke="#102B46"
                strokeWidth="2.6"
                markerEnd="url(#settingOutTargetArrow)"
              />

              {/* Mid-vector distance & bearing label */}
              <g>
                <rect
                  x={targetMidSvg.x - 56}
                  y={targetMidSvg.y - 22}
                  width="112"
                  height="18"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.92"
                  stroke="#CBD5E1"
                  strokeWidth="0.8"
                />
                <text
                  x={targetMidSvg.x}
                  y={targetMidSvg.y - 10}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#102B46"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatFixedClean(result.horizontalDistance, distancePrecision)} m
                </text>
              </g>

              {/* Target Point Marker */}
              <circle
                cx={targetSvg.x}
                cy={targetSvg.y}
                r="6"
                fill="#20B89A"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <text
                x={targetSvg.x + (targetSvg.x >= stnSvg.x ? 10 : -10)}
                y={targetSvg.y + (targetSvg.y >= stnSvg.y ? 14 : -8)}
                textAnchor={targetSvg.x >= stnSvg.x ? 'start' : 'end'}
                fontSize="10.5"
                fontWeight="800"
                fill="#102B46"
                fontFamily="JetBrains Mono, monospace"
              >
                {result.target.pointId}
              </text>
            </g>
          ) : (
            <g>
              <circle
                cx={stnSvg.x}
                cy={stnSvg.y}
                r="14"
                fill="none"
                stroke="#D97706"
                strokeWidth="1.8"
                strokeDasharray="3 2"
              />
              <text
                x={stnSvg.x}
                y={stnSvg.y + 30}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#B45309"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Coincident ({result.station.stationId} = {result.target.pointId} · D = 0 m)
              </text>
            </g>
          )}

          {/* Occupied Station Marker */}
          <circle
            cx={stnSvg.x}
            cy={stnSvg.y}
            r="6"
            fill="#102B46"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <text
            x={stnSvg.x + (targetSvg.x >= stnSvg.x ? -10 : 10)}
            y={stnSvg.y + 15}
            textAnchor={targetSvg.x >= stnSvg.x ? 'end' : 'start'}
            fontSize="10.5"
            fontWeight="800"
            fill="#102B46"
            fontFamily="JetBrains Mono, monospace"
          >
            {result.station.stationId}
          </text>
        </svg>
      </div>

      {/* Legend & Coordinates Summary + Not-to-scale notice */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#102B46] inline-block" />{' '}
            {result.station.stationId} (E {formatFixedClean(result.station.easting, coordinatePrecision)}, N{' '}
            {formatFixedClean(result.station.northing, coordinatePrecision)})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#20B89A] inline-block" />{' '}
            {result.target.pointId} (E {formatFixedClean(result.target.easting, coordinatePrecision)}, N{' '}
            {formatFixedClean(result.target.northing, coordinatePrecision)})
          </span>
          {result.turn && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#D97706] inline-block" /> Turn Arc
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-500">
          Schematic diagram — not to scale
        </span>
      </div>
    </div>
  );
};
