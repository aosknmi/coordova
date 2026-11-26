import React from 'react';
import {
  HorizontalCurveResult,
  formatDms,
  formatFixedClean,
} from '../../domain/surveying/index.ts';

interface HorizontalCurvePlotSvgProps {
  result: HorizontalCurveResult | null;
  distancePrecision?: number;
}

interface Point2D {
  x: number;
  y: number;
}

export const HorizontalCurvePlotSvg: React.FC<HorizontalCurvePlotSvgProps> = ({
  result,
  distancePrecision = 4,
}) => {
  const width = 520;
  const height = 380;
  const pad = 52;

  if (!result) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#102B46]">
              Circular Curve Geometry Diagram
            </h3>
            <p className="text-xs text-slate-500">
              Proportional curve arc, tangents, long chord, radius, and intersection angle
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">Awaiting inputs</span>
        </div>
        <div className="bg-[#F8FAFC] rounded-xl border border-dashed border-slate-300 h-[280px] flex items-center justify-center px-6 text-center">
          <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
            Enter a valid curve radius (<span className="font-mono font-semibold text-[#102B46]">R &gt; 0</span>)
            and intersection angle (<span className="font-mono font-semibold text-[#102B46]">0° &lt; Δ &lt; 180°</span>)
            to render the proportional horizontal curve diagram.
          </p>
        </div>
      </div>
    );
  }

  const r = result.radius;
  const deltaDeg = result.intersectionAngleDegrees;
  const halfRad = result.halfAngleRadians;
  const sinHalf = Math.sin(halfRad);
  const cosHalf = Math.cos(halfRad);

  // World coordinates centered at circle center O(0, 0) with bisector pointing +Y (upward).
  // Arc spans from PC(-R sin α, R cos α) through ArcMid(0, R) to PT(+R sin α, R cos α).
  const centerWorld: Point2D = { x: 0, y: 0 };
  const pcWorld: Point2D = { x: -r * sinHalf, y: r * cosHalf };
  const ptWorld: Point2D = { x: r * sinHalf, y: r * cosHalf };
  const arcMidWorld: Point2D = { x: 0, y: r };
  const chordMidWorld: Point2D = { x: 0, y: r * cosHalf };

  // True intersection point PI sits at (0, R / cos(α)) = (0, R + E).
  const piTrueY = r / cosHalf;
  // Clamp extreme PI height for very wide angles (> 145°) so arc & chord stay legible,
  // and omit far-away center O from bounding box for very flat angles (< 20°).
  const showTrueCenter = deltaDeg >= 20 && deltaDeg <= 145;
  const isPiClamped = result.externalDistance > 1.75 * r;
  const piPlotY = isPiClamped ? r + 1.75 * r : piTrueY;
  const piWorld: Point2D = { x: 0, y: piPlotY };

  // Compute exact tangent vectors from PC -> PI and PT -> PI
  const tanDirLeftLen = Math.hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y) || 1;
  const tanUnitLeft: Point2D = {
    x: (piWorld.x - pcWorld.x) / tanDirLeftLen,
    y: (piWorld.y - pcWorld.y) / tanDirLeftLen,
  };
  const tanDirRightLen = Math.hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y) || 1;
  const tanUnitRight: Point2D = {
    x: (ptWorld.x - piWorld.x) / tanDirRightLen,
    y: (ptWorld.y - piWorld.y) / tanDirRightLen,
  };

  // Tangent extensions outside PC and PT (scaled relative to chord width)
  const halfChord = r * sinHalf;
  const stubScale = Math.max(halfChord * 0.28, r * 0.08);
  const backTanStartWorld: Point2D = {
    x: pcWorld.x - tanUnitLeft.x * stubScale,
    y: pcWorld.y - tanUnitLeft.y * stubScale,
  };
  const fwdTanEndWorld: Point2D = {
    x: ptWorld.x + tanUnitRight.x * stubScale,
    y: ptWorld.y + tanUnitRight.y * stubScale,
  };
  const piProlongEndWorld: Point2D = {
    x: piWorld.x + tanUnitLeft.x * stubScale * 0.95,
    y: piWorld.y + tanUnitLeft.y * stubScale * 0.95,
  };

  // Bounding box
  const boundsPoints: Point2D[] = [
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
    // Include short radial stubs below chord so R lines remain visible without shrinking arc
    const stubDrop = Math.max(halfChord * 0.65, result.externalDistance * 1.4, 1e-6);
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
  const availW = width - pad * 2;
  const availH = height - pad * 2;
  const scale = Math.min(availW / spanX, availH / spanY);

  const midWorldX = (minX + maxX) / 2;
  const midWorldY = (minY + maxY) / 2;

  const toSvg = (p: Point2D): Point2D => ({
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

  // Sample exact circular arc points (48 segments) for crisp geometry across all scales
  const arcSamples = 48;
  const arcPathParts: string[] = [];
  for (let i = 0; i <= arcSamples; i += 1) {
    const theta = -halfRad + (2 * halfRad * i) / arcSamples;
    const pSvg = toSvg({ x: r * Math.sin(theta), y: r * Math.cos(theta) });
    arcPathParts.push(`${i === 0 ? 'M' : 'L'} ${pSvg.x.toFixed(2)} ${pSvg.y.toFixed(2)}`);
  }
  const arcPath = arcPathParts.join(' ');

  // Radial lines (full to center O when visible, or truncated radial stubs when Δ < 20°)
  const centerSvg = toSvg(centerWorld);
  const radialLengthFactor = showTrueCenter
    ? 1
    : Math.min(0.85, (Math.max(halfChord * 0.55, result.externalDistance * 1.2)) / r);
  const radialLeftEndWorld: Point2D = showTrueCenter
    ? centerWorld
    : { x: pcWorld.x * (1 - radialLengthFactor), y: pcWorld.y * (1 - radialLengthFactor) };
  const radialRightEndWorld: Point2D = showTrueCenter
    ? centerWorld
    : { x: ptWorld.x * (1 - radialLengthFactor), y: ptWorld.y * (1 - radialLengthFactor) };
  const radialLeftEndSvg = toSvg(radialLeftEndWorld);
  const radialRightEndSvg = toSvg(radialRightEndWorld);

  // Central angle Δ arc near center O (when center O is plotted)
  const centerAngleArcRadiusPx = Math.min(
    46,
    Math.max(22, Math.hypot(pcSvg.x - centerSvg.x, pcSvg.y - centerSvg.y) * 0.24)
  );
  const centerArcParts: string[] = [];
  if (showTrueCenter) {
    const steps = 24;
    for (let i = 0; i <= steps; i += 1) {
      const th = -halfRad + (2 * halfRad * i) / steps;
      const ax = centerSvg.x + centerAngleArcRadiusPx * Math.sin(th);
      const ay = centerSvg.y - centerAngleArcRadiusPx * Math.cos(th);
      centerArcParts.push(`${i === 0 ? 'M' : 'L'} ${ax.toFixed(2)} ${ay.toFixed(2)}`);
    }
  }

  // Exterior intersection / deflection angle Δ arc at PI (between back tangent prolongation and forward tangent)
  const piAngleArcRadiusPx = 28;
  const piVec1 = {
    x: piProlongEndSvg.x - piSvg.x,
    y: piProlongEndSvg.y - piSvg.y,
  };
  const piVec2 = {
    x: ptSvg.x - piSvg.x,
    y: ptSvg.y - piSvg.y,
  };
  const ang1 = Math.atan2(piVec1.y, piVec1.x);
  let ang2 = Math.atan2(piVec2.y, piVec2.x);
  // Ensure shortest clockwise sweep from prolongation to forward tangent
  while (ang2 - ang1 < -Math.PI) ang2 += Math.PI * 2;
  while (ang2 - ang1 > Math.PI) ang2 -= Math.PI * 2;
  const piArcParts: string[] = [];
  const piArcSteps = 20;
  for (let i = 0; i <= piArcSteps; i += 1) {
    const a = ang1 + ((ang2 - ang1) * i) / piArcSteps;
    const px = piSvg.x + piAngleArcRadiusPx * Math.cos(a);
    const py = piSvg.y + piAngleArcRadiusPx * Math.sin(a);
    piArcParts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
  }
  const midDeflectAng = (ang1 + ang2) / 2;
  const piAngleLabelPos = {
    x: piSvg.x + (piAngleArcRadiusPx + 16) * Math.cos(midDeflectAng),
    y: piSvg.y + (piAngleArcRadiusPx + 14) * Math.sin(midDeflectAng),
  };

  // Label midpoints
  const leftTangentMid = {
    x: (pcSvg.x + piSvg.x) / 2 - 14,
    y: (pcSvg.y + piSvg.y) / 2 - 6,
  };
  const rightTangentMid = {
    x: (ptSvg.x + piSvg.x) / 2 + 14,
    y: (ptSvg.y + piSvg.y) / 2 - 6,
  };
  const leftRadiusMid = {
    x: (pcSvg.x + radialLeftEndSvg.x) / 2 - 14,
    y: (pcSvg.y + radialLeftEndSvg.y) / 2 + 4,
  };
  const eMidY = (arcMidSvg.y + piSvg.y) / 2;
  const mMidY = (chordMidSvg.y + arcMidSvg.y) / 2;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">
            Circular Curve Geometry Diagram
          </h3>
          <p className="text-xs text-slate-500">
            Proportional simple circular curve plotted from R and Δ
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-[#18987F]">
          R = {formatFixedClean(result.radius, distancePrecision)} m · Δ = {formatDms(result.intersectionAngleDms, 2)}
        </span>
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[380px] select-none"
          role="img"
          aria-label="Simple circular horizontal curve geometry diagram showing PI, PC, PT, radius, tangents, curve arc, long chord, external distance, middle ordinate, and intersection angle"
        >
          <defs>
            <pattern id="curvePlotGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
          </defs>

          <rect width={width} height={height} fill="url(#curvePlotGrid)" />

          {/* Radial lines O -> PC and O -> PT */}
          <line
            x1={radialLeftEndSvg.x}
            y1={radialLeftEndSvg.y}
            x2={pcSvg.x}
            y2={pcSvg.y}
            stroke="#64748B"
            strokeWidth="1.25"
            strokeDasharray="4 3"
          />
          <line
            x1={radialRightEndSvg.x}
            y1={radialRightEndSvg.y}
            x2={ptSvg.x}
            y2={ptSvg.y}
            stroke="#64748B"
            strokeWidth="1.25"
            strokeDasharray="4 3"
          />

          {/* Center bisector from O (or chord midpoint) to PI */}
          <line
            x1={showTrueCenter ? centerSvg.x : chordMidSvg.x}
            y1={showTrueCenter ? centerSvg.y : chordMidSvg.y}
            x2={piSvg.x}
            y2={piSvg.y}
            stroke="#CBD5E1"
            strokeWidth="1.1"
            strokeDasharray="3 3"
          />

          {/* Central angle Δ arc */}
          {showTrueCenter && (
            <>
              <path
                d={centerArcParts.join(' ')}
                fill="none"
                stroke="#18987F"
                strokeWidth="1.5"
              />
              <text
                x={centerSvg.x}
                y={centerSvg.y - centerAngleArcRadiusPx - 6}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#18987F"
              >
                Δ = {formatFixedClean(deltaDeg, 2)}°
              </text>
            </>
          )}

          {/* Back tangent prolongation past PI to show exterior deflection angle Δ */}
          <line
            x1={piSvg.x}
            y1={piSvg.y}
            x2={piProlongEndSvg.x}
            y2={piProlongEndSvg.y}
            stroke="#94A3B8"
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />
          <path
            d={piArcParts.join(' ')}
            fill="none"
            stroke="#20B89A"
            strokeWidth="1.75"
          />
          <text
            x={piAngleLabelPos.x}
            y={piAngleLabelPos.y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="10.5"
            fontWeight="700"
            fill="#102B46"
          >
            Δ
          </text>

          {/* Tangents: back tangent -> PC -> PI -> PT -> forward tangent */}
          <line
            x1={backTanStartSvg.x}
            y1={backTanStartSvg.y}
            x2={piSvg.x}
            y2={piSvg.y}
            stroke="#102B46"
            strokeWidth="2"
          />
          <line
            x1={piSvg.x}
            y1={piSvg.y}
            x2={fwdTanEndSvg.x}
            y2={fwdTanEndSvg.y}
            stroke="#102B46"
            strokeWidth="2"
          />

          {/* Long Chord PC <-> PT */}
          <line
            x1={pcSvg.x}
            y1={pcSvg.y}
            x2={ptSvg.x}
            y2={ptSvg.y}
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />

          {/* Middle Ordinate M (ChordMid -> ArcMid) */}
          {arcMidSvg.y < chordMidSvg.y - 4 && (
            <line
              x1={chordMidSvg.x}
              y1={chordMidSvg.y}
              x2={arcMidSvg.x}
              y2={arcMidSvg.y}
              stroke="#0284C7"
              strokeWidth="2"
            />
          )}

          {/* External Distance E (ArcMid -> PI) */}
          {piSvg.y < arcMidSvg.y - 4 && (
            <line
              x1={arcMidSvg.x}
              y1={arcMidSvg.y}
              x2={piSvg.x}
              y2={piSvg.y}
              stroke="#D97706"
              strokeWidth="2"
            />
          )}

          {/* Simple Circular Curve Arc PC -> PT */}
          <path
            d={arcPath}
            fill="none"
            stroke="#20B89A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Labels for T, R, LC, L, E, M */}
          <text
            x={leftTangentMid.x}
            y={leftTangentMid.y}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#102B46"
          >
            T = {formatFixedClean(result.tangentLength, distancePrecision)} m
          </text>
          {!isPiClamped && (
            <text
              x={rightTangentMid.x}
              y={rightTangentMid.y}
              textAnchor="start"
              fontSize="10"
              fontWeight="600"
              fill="#475569"
            >
              T
            </text>
          )}
          <text
            x={leftRadiusMid.x}
            y={leftRadiusMid.y}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#475569"
          >
            R = {formatFixedClean(result.radius, distancePrecision)} m
          </text>
          <text
            x={chordMidSvg.x}
            y={chordMidSvg.y + 15}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#334155"
          >
            LC = {formatFixedClean(result.longChord, distancePrecision)} m
          </text>
          <text
            x={arcMidSvg.x + 12}
            y={arcMidSvg.y - 7}
            textAnchor="start"
            fontSize="10"
            fontWeight="700"
            fill="#18987F"
          >
            L = {formatFixedClean(result.curveLength, distancePrecision)} m
          </text>

          {piSvg.y < arcMidSvg.y - 16 && (
            <text
              x={piSvg.x - 8}
              y={eMidY}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#B45309"
            >
              E = {formatFixedClean(result.externalDistance, distancePrecision)}
            </text>
          )}
          {arcMidSvg.y < chordMidSvg.y - 16 && (
            <text
              x={chordMidSvg.x - 8}
              y={mMidY}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#0369A1"
            >
              M = {formatFixedClean(result.middleOrdinate, distancePrecision)}
            </text>
          )}

          {/* Key Station Markers: O, PC, PT, PI */}
          {showTrueCenter && (
            <g>
              <circle cx={centerSvg.x} cy={centerSvg.y} r="3.5" fill="#475569" />
              <text
                x={centerSvg.x}
                y={centerSvg.y + 14}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#475569"
              >
                O (Center)
              </text>
            </g>
          )}

          <g>
            <circle cx={pcSvg.x} cy={pcSvg.y} r="4.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="1.5" />
            <text
              x={pcSvg.x - 10}
              y={pcSvg.y + 4}
              textAnchor="end"
              fontSize="11"
              fontWeight="800"
              fill="#102B46"
            >
              PC
            </text>
          </g>

          <g>
            <circle cx={ptSvg.x} cy={ptSvg.y} r="4.5" fill="#20B89A" stroke="#FFFFFF" strokeWidth="1.5" />
            <text
              x={ptSvg.x + 10}
              y={ptSvg.y + 4}
              textAnchor="start"
              fontSize="11"
              fontWeight="800"
              fill="#102B46"
            >
              PT
            </text>
          </g>

          <g>
            <polygon
              points={`${piSvg.x},${piSvg.y - 6} ${piSvg.x - 5.5},${piSvg.y + 4.5} ${piSvg.x + 5.5},${piSvg.y + 4.5}`}
              fill="#102B46"
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
            <text
              x={piSvg.x - 9}
              y={piSvg.y - 8}
              textAnchor="end"
              fontSize="11"
              fontWeight="800"
              fill="#102B46"
            >
              {isPiClamped ? 'PI (apex clamped)' : 'PI'}
            </text>
          </g>
        </svg>
      </div>

      {/* Technical Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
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
    </div>
  );
};
