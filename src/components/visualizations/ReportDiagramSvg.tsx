import React from 'react';
import {
  HorizontalCurveResult,
  LevellingResult,
  LevellingUnit,
  ReportDiagramData,
  SettingOutOrientationMode,
  SettingOutReportDiagramData,
  SettingOutTurnDirection,
  degToRad,
  formatDms,
  formatFixedClean,
} from '../../domain/surveying/index.ts';

interface ReportDiagramSvgProps {
  diagram: ReportDiagramData;
}

interface Pt2D {
  x: number;
  y: number;
}

const ReportHorizontalCurveDiagramCard: React.FC<{
  diagram: ReportDiagramData;
  curve: HorizontalCurveResult;
}> = ({ diagram, curve }) => {
  const width = 560;
  const height = 340;
  const pad = 48;

  const r = curve.radius;
  const deltaDeg = curve.intersectionAngleDegrees;
  const halfRad = curve.halfAngleRadians;
  const sinHalf = Math.sin(halfRad);
  const cosHalf = Math.cos(halfRad);

  const centerWorld: Pt2D = { x: 0, y: 0 };
  const pcWorld: Pt2D = { x: -r * sinHalf, y: r * cosHalf };
  const ptWorld: Pt2D = { x: r * sinHalf, y: r * cosHalf };
  const arcMidWorld: Pt2D = { x: 0, y: r };
  const chordMidWorld: Pt2D = { x: 0, y: r * cosHalf };

  const showTrueCenter = deltaDeg >= 20 && deltaDeg <= 145;
  const isPiClamped = curve.externalDistance > 1.75 * r;
  const piPlotY = isPiClamped ? r + 1.75 * r : r / cosHalf;
  const piWorld: Pt2D = { x: 0, y: piPlotY };

  const tanLeftLen = Math.hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y) || 1;
  const tanUnitLeft: Pt2D = {
    x: (piWorld.x - pcWorld.x) / tanLeftLen,
    y: (piWorld.y - pcWorld.y) / tanLeftLen,
  };
  const tanRightLen = Math.hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y) || 1;
  const tanUnitRight: Pt2D = {
    x: (ptWorld.x - piWorld.x) / tanRightLen,
    y: (ptWorld.y - piWorld.y) / tanRightLen,
  };

  const halfChord = r * sinHalf;
  const stubScale = Math.max(halfChord * 0.28, r * 0.08);
  const backTanStartWorld: Pt2D = {
    x: pcWorld.x - tanUnitLeft.x * stubScale,
    y: pcWorld.y - tanUnitLeft.y * stubScale,
  };
  const fwdTanEndWorld: Pt2D = {
    x: ptWorld.x + tanUnitRight.x * stubScale,
    y: ptWorld.y + tanUnitRight.y * stubScale,
  };
  const piProlongEndWorld: Pt2D = {
    x: piWorld.x + tanUnitLeft.x * stubScale * 0.95,
    y: piWorld.y + tanUnitLeft.y * stubScale * 0.95,
  };

  const boundsPoints: Pt2D[] = [
    pcWorld,
    ptWorld,
    arcMidWorld,
    piWorld,
    backTanStartWorld,
    fwdTanEndWorld,
    piProlongEndWorld,
  ];
  if (showTrueCenter) {
    boundsPoints.push(centerWorld);
  } else if (deltaDeg < 20) {
    const stubDrop = Math.max(halfChord * 0.65, curve.externalDistance * 1.4, 1e-6);
    boundsPoints.push({ x: 0, y: chordMidWorld.y - stubDrop });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of boundsPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const midWorldX = (minX + maxX) / 2;
  const midWorldY = (minY + maxY) / 2;

  const toSvg = (p: Pt2D): Pt2D => ({
    x: width / 2 + (p.x - midWorldX) * scale,
    y: height / 2 - (p.y - midWorldY) * scale,
  });

  const pcSvg = toSvg(pcWorld);
  const ptSvg = toSvg(ptWorld);
  const arcMidSvg = toSvg(arcMidWorld);
  const chordMidSvg = toSvg(chordMidWorld);
  const piSvg = toSvg(piWorld);
  const backTanStartSvg = toSvg(backTanStartWorld);
  const fwdTanEndSvg = toSvg(fwdTanEndWorld);
  const piProlongEndSvg = toSvg(piProlongEndWorld);
  const centerSvg = toSvg(centerWorld);

  const arcSamples = 48;
  const arcPathParts: string[] = [];
  for (let i = 0; i <= arcSamples; i += 1) {
    const theta = -halfRad + (2 * halfRad * i) / arcSamples;
    const pSvg = toSvg({ x: r * Math.sin(theta), y: r * Math.cos(theta) });
    arcPathParts.push(`${i === 0 ? 'M' : 'L'} ${pSvg.x.toFixed(2)} ${pSvg.y.toFixed(2)}`);
  }

  const radialFactor = showTrueCenter
    ? 1
    : Math.min(0.85, Math.max(halfChord * 0.55, curve.externalDistance * 1.2) / r);
  const radialLeftEndSvg = toSvg(
    showTrueCenter
      ? centerWorld
      : { x: pcWorld.x * (1 - radialFactor), y: pcWorld.y * (1 - radialFactor) }
  );
  const radialRightEndSvg = toSvg(
    showTrueCenter
      ? centerWorld
      : { x: ptWorld.x * (1 - radialFactor), y: ptWorld.y * (1 - radialFactor) }
  );

  const centerArcRadiusPx = Math.min(
    42,
    Math.max(20, Math.hypot(pcSvg.x - centerSvg.x, pcSvg.y - centerSvg.y) * 0.24)
  );
  const centerArcParts: string[] = [];
  if (showTrueCenter) {
    for (let i = 0; i <= 24; i += 1) {
      const th = -halfRad + (2 * halfRad * i) / 24;
      const ax = centerSvg.x + centerArcRadiusPx * Math.sin(th);
      const ay = centerSvg.y - centerArcRadiusPx * Math.cos(th);
      centerArcParts.push(`${i === 0 ? 'M' : 'L'} ${ax.toFixed(2)} ${ay.toFixed(2)}`);
    }
  }

  const piArcRadiusPx = 26;
  const ang1 = Math.atan2(piProlongEndSvg.y - piSvg.y, piProlongEndSvg.x - piSvg.x);
  let ang2 = Math.atan2(ptSvg.y - piSvg.y, ptSvg.x - piSvg.x);
  while (ang2 - ang1 < -Math.PI) ang2 += Math.PI * 2;
  while (ang2 - ang1 > Math.PI) ang2 -= Math.PI * 2;
  const piArcParts: string[] = [];
  for (let i = 0; i <= 20; i += 1) {
    const a = ang1 + ((ang2 - ang1) * i) / 20;
    const px = piSvg.x + piArcRadiusPx * Math.cos(a);
    const py = piSvg.y + piArcRadiusPx * Math.sin(a);
    piArcParts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
  }
  const midDeflectAng = (ang1 + ang2) / 2;
  const piAngleLabelPos = {
    x: piSvg.x + (piArcRadiusPx + 15) * Math.cos(midDeflectAng),
    y: piSvg.y + (piArcRadiusPx + 13) * Math.sin(midDeflectAng),
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#102B46]">{diagram.title}</h4>
          <p className="text-xs text-slate-600">{diagram.subtitle}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#18987F] font-semibold">
          R = {formatFixedClean(curve.radius, 4)} m · Δ = {formatDms(curve.intersectionAngleDms, 2)}
        </div>
      </div>

      <div className="bg-[#F8FAFC] rounded-lg border border-slate-200/80 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[340px] select-none"
          role="img"
          aria-label={diagram.title}
        >
          <defs>
            <pattern id={`curveRepGrid-${diagram.title.length}`} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
          </defs>
          <rect width={width} height={height} fill={`url(#curveRepGrid-${diagram.title.length})`} />

          {/* Radial lines O -> PC & O -> PT */}
          <line x1={radialLeftEndSvg.x} y1={radialLeftEndSvg.y} x2={pcSvg.x} y2={pcSvg.y} stroke="#64748B" strokeWidth="1.25" strokeDasharray="4 3" />
          <line x1={radialRightEndSvg.x} y1={radialRightEndSvg.y} x2={ptSvg.x} y2={ptSvg.y} stroke="#64748B" strokeWidth="1.25" strokeDasharray="4 3" />

          {/* Center bisector */}
          <line
            x1={showTrueCenter ? centerSvg.x : chordMidSvg.x}
            y1={showTrueCenter ? centerSvg.y : chordMidSvg.y}
            x2={piSvg.x}
            y2={piSvg.y}
            stroke="#CBD5E1"
            strokeWidth="1.1"
            strokeDasharray="3 3"
          />

          {/* Central angle arc */}
          {showTrueCenter && (
            <>
              <path d={centerArcParts.join(' ')} fill="none" stroke="#18987F" strokeWidth="1.5" />
              <text
                x={centerSvg.x}
                y={centerSvg.y - centerArcRadiusPx - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#18987F"
              >
                Δ = {formatFixedClean(deltaDeg, 2)}°
              </text>
            </>
          )}

          {/* Deflection angle arc at PI */}
          <line x1={piSvg.x} y1={piSvg.y} x2={piProlongEndSvg.x} y2={piProlongEndSvg.y} stroke="#94A3B8" strokeWidth="1.25" strokeDasharray="4 3" />
          <path d={piArcParts.join(' ')} fill="none" stroke="#20B89A" strokeWidth="1.7" />
          <text
            x={piAngleLabelPos.x}
            y={piAngleLabelPos.y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="10"
            fontWeight="700"
            fill="#102B46"
          >
            Δ
          </text>

          {/* Tangents */}
          <line x1={backTanStartSvg.x} y1={backTanStartSvg.y} x2={piSvg.x} y2={piSvg.y} stroke="#102B46" strokeWidth="2" />
          <line x1={piSvg.x} y1={piSvg.y} x2={fwdTanEndSvg.x} y2={fwdTanEndSvg.y} stroke="#102B46" strokeWidth="2" />

          {/* Long Chord */}
          <line x1={pcSvg.x} y1={pcSvg.y} x2={ptSvg.x} y2={ptSvg.y} stroke="#334155" strokeWidth="1.4" strokeDasharray="6 4" />

          {/* Middle Ordinate M & External Distance E */}
          {arcMidSvg.y < chordMidSvg.y - 4 && (
            <line x1={chordMidSvg.x} y1={chordMidSvg.y} x2={arcMidSvg.x} y2={arcMidSvg.y} stroke="#0284C7" strokeWidth="2" />
          )}
          {piSvg.y < arcMidSvg.y - 4 && (
            <line x1={arcMidSvg.x} y1={arcMidSvg.y} x2={piSvg.x} y2={piSvg.y} stroke="#D97706" strokeWidth="2" />
          )}

          {/* Curve Arc */}
          <path d={arcPathParts.join(' ')} fill="none" stroke="#20B89A" strokeWidth="3.2" strokeLinecap="round" />

          {/* Geometric Labels */}
          <text x={(pcSvg.x + piSvg.x) / 2 - 12} y={(pcSvg.y + piSvg.y) / 2 - 6} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#102B46">
            T = {formatFixedClean(curve.tangentLength, 4)} m
          </text>
          <text x={(pcSvg.x + radialLeftEndSvg.x) / 2 - 12} y={(pcSvg.y + radialLeftEndSvg.y) / 2 + 4} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#475569">
            R = {formatFixedClean(curve.radius, 4)} m
          </text>
          <text x={chordMidSvg.x} y={chordMidSvg.y + 15} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
            LC = {formatFixedClean(curve.longChord, 4)} m
          </text>
          <text x={arcMidSvg.x + 12} y={arcMidSvg.y - 7} textAnchor="start" fontSize="9.5" fontWeight="700" fill="#18987F">
            L = {formatFixedClean(curve.curveLength, 4)} m
          </text>
          {piSvg.y < arcMidSvg.y - 16 && (
            <text x={piSvg.x - 8} y={(arcMidSvg.y + piSvg.y) / 2} textAnchor="end" dominantBaseline="middle" fontSize="9" fontWeight="700" fill="#B45309">
              E = {formatFixedClean(curve.externalDistance, 4)}
            </text>
          )}
          {arcMidSvg.y < chordMidSvg.y - 16 && (
            <text x={chordMidSvg.x - 8} y={(chordMidSvg.y + arcMidSvg.y) / 2} textAnchor="end" dominantBaseline="middle" fontSize="9" fontWeight="700" fill="#0369A1">
              M = {formatFixedClean(curve.middleOrdinate, 4)}
            </text>
          )}

          {/* Stations */}
          {showTrueCenter && (
            <g>
              <circle cx={centerSvg.x} cy={centerSvg.y} r="3.5" fill="#475569" />
              <text x={centerSvg.x} y={centerSvg.y + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#475569">
                O (Center)
              </text>
            </g>
          )}
          <g>
            <circle cx={pcSvg.x} cy={pcSvg.y} r="4.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="1.5" />
            <text x={pcSvg.x - 9} y={pcSvg.y + 4} textAnchor="end" fontSize="10.5" fontWeight="800" fill="#102B46">
              PC
            </text>
          </g>
          <g>
            <circle cx={ptSvg.x} cy={ptSvg.y} r="4.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="1.5" />
            <text x={ptSvg.x + 9} y={ptSvg.y + 4} textAnchor="start" fontSize="10.5" fontWeight="800" fill="#102B46">
              PT
            </text>
          </g>
          <g>
            <polygon points={`${piSvg.x},${piSvg.y - 6} ${piSvg.x - 5.5},${piSvg.y + 4.5} ${piSvg.x + 5.5},${piSvg.y + 4.5}`} fill="#102B46" stroke="#FFFFFF" strokeWidth="1.2" />
            <text x={piSvg.x - 9} y={piSvg.y - 8} textAnchor="end" fontSize="10.5" fontWeight="800" fill="#102B46">
              {isPiClamped ? 'PI (clamped)' : 'PI'}
            </text>
          </g>
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#20B89A] inline-block" /> Curve Arc (L)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#102B46] inline-block" /> Tangents (T)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 border-t border-dashed border-slate-700 inline-block" /> Long Chord (LC)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#D97706] inline-block" /> External (E)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#0284C7] inline-block" /> Mid. Ordinate (M)
        </span>
      </div>

      <p className="text-[11px] text-slate-500 italic">{diagram.disclaimer}</p>
    </div>
  );
};

const ReportLevellingProfileCard: React.FC<{
  diagram: ReportDiagramData;
  result: LevellingResult;
}> = ({ diagram, result }) => {
  const width = 680;
  const height = 270;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 28;
  const padBottom = 46;

  const unitSym = result.unit === LevellingUnit.FEET ? 'ft' : 'm';
  const plottedPoints = result.points.filter(
    (pt): pt is typeof pt & { cumulativeDistance: number } =>
      typeof pt.cumulativeDistance === 'number' && Number.isFinite(pt.cumulativeDistance)
  );

  if (plottedPoints.length < 2) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#102B46]">{diagram.title}</h4>
            <p className="text-xs text-slate-600">{diagram.subtitle}</p>
          </div>
          <span className="text-xs font-mono text-slate-400">Profile unavailable</span>
        </div>
        <div className="rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center text-xs text-slate-600">
          Fewer than 2 ground points have valid cumulative chainages or sight distances. Missing chainages are never fabricated.
        </div>
        <p className="text-[11px] text-slate-500 italic">{diagram.disclaimer}</p>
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
  const toSvgX = (dist: number) => padLeft + ((dist - minX) / xSpan) * plotW;
  const toSvgY = (rl: number) => padTop + plotH - ((rl - minY) / ySpan) * plotH;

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
  const labelStride = plottedPoints.length > 14 ? Math.ceil(plottedPoints.length / 10) : 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#102B46]">{diagram.title}</h4>
          <p className="text-xs text-slate-600">{diagram.subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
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

      <div className="bg-[#F8FAFC] rounded-lg border border-slate-200/80 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[290px] select-none"
          role="img"
          aria-label={diagram.title}
        >
          {yTicks.map((val, idx) => {
            const y = toSvgY(val);
            return (
              <g key={idx}>
                <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                <text x={padLeft - 8} y={y + 3.5} textAnchor="end" fontSize="10" fontFamily="monospace" fill="#64748B">
                  {formatFixedClean(val, 2)}
                </text>
              </g>
            );
          })}

          <line x1={padLeft} y1={padTop} x2={padLeft} y2={height - padBottom} stroke="#94A3B8" strokeWidth="1.25" />
          <line x1={padLeft} y1={height - padBottom} x2={width - padRight} y2={height - padBottom} stroke="#94A3B8" strokeWidth="1.25" />

          <polyline fill="none" stroke="#102B46" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" points={polyPoints} />
          {adjPolyPoints && (
            <polyline fill="none" stroke="#20B89A" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" points={adjPolyPoints} />
          )}

          {plottedPoints.map((pt, idx) => {
            const cx = toSvgX(pt.cumulativeDistance);
            const cy = toSvgY(pt.reducedLevel);
            const fillColor = pt.isStartingBenchmark || pt.isClosingPoint ? '#102B46' : pt.isTurningPoint ? '#20B89A' : '#FFFFFF';
            const strokeColor = pt.isTurningPoint ? '#18987F' : '#102B46';
            const showLabel = idx === 0 || idx === plottedPoints.length - 1 || idx % labelStride === 0;
            return (
              <g key={`${pt.pointId}-${idx}`}>
                <line x1={cx} y1={cy} x2={cx} y2={height - padBottom} stroke="#CBD5E1" strokeWidth="0.9" strokeDasharray="2 2" />
                <circle cx={cx} cy={cy} r={pt.isTurningPoint || pt.isStartingBenchmark || pt.isClosingPoint ? 4.5 : 3.5} fill={fillColor} stroke={strokeColor} strokeWidth="2" />
                {showLabel && (
                  <>
                    <text x={cx} y={cy - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="#102B46">
                      {pt.pointId}
                    </text>
                    <text x={cx} y={height - padBottom + 14} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#64748B">
                      {formatFixedClean(pt.cumulativeDistance, 1)}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          <text x={width / 2} y={height - 10} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#475569">
            Chainage / Distance ({unitSym}) — Range {formatFixedClean(minX, 3)} to {formatFixedClean(maxX, 3)} {unitSym}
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

      <p className="text-[11px] text-slate-500 italic">{diagram.disclaimer}</p>
    </div>
  );
};

const ReportSettingOutDiagramCard: React.FC<{
  diagram: ReportDiagramData;
  soData: SettingOutReportDiagramData;
}> = ({ diagram, soData }) => {
  const result = soData.result;
  const width = 560;
  const height = 350;
  const pad = 56;

  const stnWorld: Pt2D = { x: 0, y: 0 };
  const targetWorldRaw: Pt2D = { x: result.deltaE, y: result.deltaN };
  const isCoincident = result.isCoincidentZeroDistance;

  const targetSpan = Math.max(result.horizontalDistance, 1);
  let refRayEndWorld: Pt2D | null = null;
  let bsWorldVisual: Pt2D | null = null;

  if (result.orientationBearingDegrees !== null) {
    const refRad = degToRad(result.orientationBearingDegrees);
    const dirX = Math.sin(refRad);
    const dirY = Math.cos(refRad);

    if (
      result.orientationMode === SettingOutOrientationMode.BACKSIGHT_POINT &&
      result.backsightDistance !== null
    ) {
      const visualBsDist = isCoincident
        ? 100
        : Math.min(Math.max(result.backsightDistance, targetSpan * 0.45), targetSpan * 1.65);
      bsWorldVisual = { x: dirX * visualBsDist, y: dirY * visualBsDist };
      refRayEndWorld = bsWorldVisual;
    } else {
      const rayLen = isCoincident ? 100 : targetSpan * 0.85;
      refRayEndWorld = { x: dirX * rayLen, y: dirY * rayLen };
    }
  }

  const northRayLen = isCoincident ? 100 : targetSpan * 0.72;
  const northRayEndWorld: Pt2D = { x: 0, y: northRayLen };

  const bounds: Pt2D[] = [stnWorld, northRayEndWorld];
  if (!isCoincident) bounds.push(targetWorldRaw);
  if (refRayEndWorld) bounds.push(refRayEndWorld);
  if (bounds.length === 1) bounds.push({ x: 1, y: 1 }, { x: -1, y: -1 });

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

  const toSvg = (p: Pt2D): Pt2D => ({
    x: width / 2 + (p.x - midX) * scale,
    y: height / 2 - (p.y - midY) * scale,
  });

  const stnSvg = toSvg(stnWorld);
  const targetSvg = toSvg(targetWorldRaw);
  const northEndSvg = toSvg(northRayEndWorld);
  const refEndSvg = refRayEndWorld ? toSvg(refRayEndWorld) : null;
  const bsSvg = bsWorldVisual ? toSvg(bsWorldVisual) : null;

  const buildClockwiseArc = (
    center: Pt2D,
    radius: number,
    startBearingDeg: number,
    sweepDeg: number
  ): { path: string; midPoint: Pt2D } | null => {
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
          return buildClockwiseArc(
            stnSvg,
            Math.min(54, Math.max(30, targetVecPxLen * 0.42)),
            startBearing,
            result.turn.shortestTurnDegrees
          );
        })()
      : null;

  const targetMidSvg: Pt2D = {
    x: (stnSvg.x + targetSvg.x) / 2,
    y: (stnSvg.y + targetSvg.y) / 2,
  };

  const headerStat =
    result.targetBearingDegrees !== null && result.targetBearingDms !== null
      ? `D = ${formatFixedClean(result.horizontalDistance, 4)} m · WCB ${formatDms(
          result.targetBearingDms,
          2
        )}`
      : `D = ${formatFixedClean(result.horizontalDistance, 4)} m · Bearing undefined`;

  const gridId = `soRepGrid-${diagram.title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}-${
    result.station.stationId.length
  }`;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#102B46]">{diagram.title}</h4>
          <p className="text-xs text-slate-600">{diagram.subtitle}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#18987F] font-semibold">
          {headerStat}
        </div>
      </div>

      <div className="bg-[#F8FAFC] rounded-lg border border-slate-200/80 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[340px] select-none"
          role="img"
          aria-label={diagram.title}
        >
          <defs>
            <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
            <marker
              id={`${gridId}-arrow`}
              markerWidth="8"
              markerHeight="8"
              refX="6.5"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 Z" fill="#20B89A" />
            </marker>
            <marker
              id={`${gridId}-refArrow`}
              markerWidth="7"
              markerHeight="7"
              refX="5.5"
              refY="3.5"
              orient="auto"
            >
              <path d="M 0 1 L 6 3.5 L 0 6 Z" fill="#64748B" />
            </marker>
          </defs>

          <rect width={width} height={height} fill={`url(#${gridId})`} />

          {/* North Arrow */}
          <g transform={`translate(${width - 32}, 32)`}>
            <circle cx="0" cy="0" r="15" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="0" y1="8" x2="0" y2="-8" stroke="#102B46" strokeWidth="1.5" />
            <polygon points="0,-11 -3.5,-4 3.5,-4" fill="#102B46" />
            <text
              x="0"
              y="18"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#102B46"
              fontFamily="JetBrains Mono, monospace"
            >
              N
            </text>
          </g>

          {/* Grid North 0° Ray */}
          <line
            x1={stnSvg.x}
            y1={stnSvg.y}
            x2={stnSvg.x}
            y2={Math.min(northEndSvg.y, stnSvg.y - 40)}
            stroke="#94A3B8"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <text
            x={stnSvg.x}
            y={Math.min(northEndSvg.y, stnSvg.y - 40) - 6}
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
                strokeWidth="1.75"
                strokeDasharray="6 4"
                markerEnd={bsSvg ? undefined : `url(#${gridId}-refArrow)`}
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
            <path d={wcbArc.path} fill="none" stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="2 2" />
          )}

          {/* Horizontal Turn Arc */}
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
                  : result.turn.shortestTurnDirection === SettingOutTurnDirection.COUNTERCLOCKWISE
                  ? 'L '
                  : ''}
                {formatFixedClean(result.turn.shortestTurnDegrees, 2)}°
              </text>
            </g>
          )}

          {/* Main Stakeout Vector or Coincident Marker */}
          {!isCoincident ? (
            <g>
              <line
                x1={stnSvg.x}
                y1={stnSvg.y}
                x2={targetSvg.x}
                y2={targetSvg.y}
                stroke="#102B46"
                strokeWidth="2.5"
                markerEnd={`url(#${gridId}-arrow)`}
              />
              <rect
                x={targetMidSvg.x - 54}
                y={targetMidSvg.y - 21}
                width="108"
                height="18"
                rx="4"
                fill="#FFFFFF"
                fillOpacity="0.92"
                stroke="#CBD5E1"
                strokeWidth="0.8"
              />
              <text
                x={targetMidSvg.x}
                y={targetMidSvg.y - 9}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="#102B46"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatFixedClean(result.horizontalDistance, 4)} m
              </text>
              <circle cx={targetSvg.x} cy={targetSvg.y} r="5.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="2" />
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
                fontSize="10"
                fontWeight="700"
                fill="#B45309"
              >
                Coincident ({result.station.stationId} = {result.target.pointId} · D = 0 m)
              </text>
            </g>
          )}

          {/* Occupied Station Marker */}
          <circle cx={stnSvg.x} cy={stnSvg.y} r="5.5" fill="#102B46" stroke="#FFFFFF" strokeWidth="2" />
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

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#102B46] inline-block" />
            {result.station.stationId} (E {formatFixedClean(result.station.easting, 4)}, N{' '}
            {formatFixedClean(result.station.northing, 4)})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#20B89A] inline-block" />
            {result.target.pointId} (E {formatFixedClean(result.target.easting, 4)}, N{' '}
            {formatFixedClean(result.target.northing, 4)})
          </span>
          {result.turn && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#D97706] inline-block" /> Turn Arc
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 italic">{diagram.disclaimer}</p>
      </div>
    </div>
  );
};

export const ReportDiagramSvg: React.FC<ReportDiagramSvgProps> = ({ diagram }) => {
  if (diagram.horizontalCurveGeometry) {
    return (
      <ReportHorizontalCurveDiagramCard
        diagram={diagram}
        curve={diagram.horizontalCurveGeometry}
      />
    );
  }

  if (diagram.levellingResult) {
    return (
      <ReportLevellingProfileCard
        diagram={diagram}
        result={diagram.levellingResult}
      />
    );
  }

  if (diagram.settingOutDiagram) {
    return (
      <ReportSettingOutDiagramCard
        diagram={diagram}
        soData={diagram.settingOutDiagram}
      />
    );
  }

  const width = 560;
  const height = 300;
  const pad = 42;

  const allPts = [
    ...diagram.unadjustedPoints,
    ...diagram.adjustedPoints,
    ...(diagram.targetControlPoint ? [diagram.targetControlPoint] : []),
  ];

  if (allPts.length < 2) {
    return null;
  }

  const minE = Math.min(...allPts.map((p) => p.easting));
  const maxE = Math.max(...allPts.map((p) => p.easting));
  const minN = Math.min(...allPts.map((p) => p.northing));
  const maxN = Math.max(...allPts.map((p) => p.northing));

  const spanE = Math.max(maxE - minE, 1e-3);
  const spanN = Math.max(maxN - minN, 1e-3);
  const scale = Math.min((width - pad * 2) / spanE, (height - pad * 2) / spanN);
  const centerE = (minE + maxE) / 2;
  const centerN = (minN + maxN) / 2;

  const toSvg = (e: number, n: number) => ({
    x: width / 2 + (e - centerE) * scale,
    y: height / 2 - (n - centerN) * scale,
  });

  const rawSvg = diagram.unadjustedPoints.map((p) => ({ ...p, ...toSvg(p.easting, p.northing) }));
  const adjSvg = diagram.adjustedPoints.map((p) => ({ ...p, ...toSvg(p.easting, p.northing) }));
  const primarySvg = diagram.hasAdjustmentOverlay && adjSvg.length >= 2 ? adjSvg : rawSvg;

  const targetSvg = diagram.targetControlPoint
    ? toSvg(diagram.targetControlPoint.easting, diagram.targetControlPoint.northing)
    : null;
  const rawEndSvg = rawSvg[rawSvg.length - 1];

  // Schematic scale bar (~80px)
  const rawBarMetres = 80 / scale;
  const scaleBarMetres =
    rawBarMetres >= 1 ? Math.max(1, Math.round(rawBarMetres)) : Number(rawBarMetres.toFixed(2));
  const scaleBarPx = Math.min(130, Math.max(24, scaleBarMetres * scale));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#102B46]">{diagram.title}</h4>
          <p className="text-xs text-slate-600">{diagram.subtitle}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500">
          Schematic Bar ≈ {formatFixedClean(scaleBarMetres, 2)} m
        </div>
      </div>

      <div className="bg-[#F3F5F7] rounded-lg border border-slate-200/80 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[320px] select-none"
          role="img"
          aria-label={diagram.title}
        >
          <defs>
            <pattern id={`repGrid-${diagram.title.length}`} width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
          </defs>

          <rect width={width} height={height} fill={`url(#repGrid-${diagram.title.length})`} />

          {/* North Arrow */}
          <g transform={`translate(${width - 30}, 30)`}>
            <circle cx="0" cy="0" r="15" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="0" y1="8" x2="0" y2="-7" stroke="#102B46" strokeWidth="1.6" />
            <polygon points="0,-11 -3.5,-3.5 3.5,-3.5" fill="#102B46" />
            <text
              x="0"
              y="18"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#102B46"
              fontFamily="JetBrains Mono, monospace"
            >
              N
            </text>
          </g>

          {/* Unadjusted path (dashed if overlay exists, solid teal/navy if standalone) */}
          {rawSvg.length >= 2 && (
            <polyline
              points={rawSvg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={diagram.hasAdjustmentOverlay ? '#64748B' : '#102B46'}
              strokeWidth={diagram.hasAdjustmentOverlay ? '1.75' : '2.4'}
              strokeDasharray={diagram.hasAdjustmentOverlay ? '5 4' : undefined}
              strokeLinejoin="round"
            />
          )}

          {/* Misclosure vector */}
          {diagram.hasAdjustmentOverlay && targetSvg && rawEndSvg && (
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

          {/* Adjusted Path */}
          {diagram.hasAdjustmentOverlay && adjSvg.length >= 2 && (
            <polyline
              points={adjSvg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#102B46"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          )}

          {/* Station Nodes */}
          {primarySvg.map((pt, idx) => (
            <g key={`${pt.station}-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isStart || pt.isEnd ? 5.5 : 4}
                fill={pt.isStart ? '#102B46' : pt.isEnd ? '#20B89A' : '#FFFFFF'}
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
                {pt.isStart && idx === 0
                  ? `${pt.station} (Start)`
                  : pt.isEnd
                  ? `${pt.station} (End)`
                  : pt.station}
              </text>
            </g>
          ))}

          {/* Schematic Scale Bar */}
          <g transform={`translate(20, ${height - 20})`}>
            <line x1="0" y1="0" x2={scaleBarPx} y2="0" stroke="#102B46" strokeWidth="2" />
            <line x1="0" y1="-4" x2="0" y2="4" stroke="#102B46" strokeWidth="1.5" />
            <line x1={scaleBarPx} y1="-4" x2={scaleBarPx} y2="4" stroke="#102B46" strokeWidth="1.5" />
            <text
              x="0"
              y="-7"
              fontSize="8.5"
              fontWeight="600"
              fill="#252B33"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatFixedClean(scaleBarMetres, 2)} m (schematic)
            </text>
          </g>
        </svg>
      </div>

      <p className="text-[11px] text-slate-500 italic">{diagram.disclaimer}</p>
    </div>
  );
};
