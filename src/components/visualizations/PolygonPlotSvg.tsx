import React from 'react';
import { PolygonAreaResult, formatFixedClean } from '../../domain/surveying/index.ts';

interface PolygonPlotSvgProps {
  result: PolygonAreaResult | null;
}

export const PolygonPlotSvg: React.FC<PolygonPlotSvgProps> = ({ result }) => {
  const width = 480;
  const height = 340;
  const pad = 48;

  const points = result?.vertices ?? [];

  let minE = 0;
  let maxE = 1;
  let minN = 0;
  let maxN = 1;

  if (points.length > 0) {
    minE = result!.boundingBox.minE;
    maxE = result!.boundingBox.maxE;
    minN = result!.boundingBox.minN;
    maxN = result!.boundingBox.maxN;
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

  const plotted = points.map((p, idx) => ({
    ...p,
    idx,
    ...toSvg(p.easting, p.northing),
  }));

  const centroidSvg =
    result && result.centroidEasting !== null && result.centroidNorthing !== null
      ? toSvg(result.centroidEasting, result.centroidNorthing)
      : null;

  const intersectionsSvg =
    result?.selfIntersections.map((hit) => ({
      ...hit,
      ...toSvg(hit.easting, hit.northing),
    })) ?? [];

  const polygonPointsAttr = plotted.map((p) => `${p.x},${p.y}`).join(' ');

  const rawBarMetres = points.length >= 2 ? 75 / scale : 10;
  const scaleBarMetres =
    rawBarMetres >= 1 ? Math.max(1, Math.round(rawBarMetres)) : Number(rawBarMetres.toFixed(2));
  const scaleBarPx =
    points.length >= 2 ? Math.min(120, Math.max(24, scaleBarMetres * scale)) : 60;

  const fillColor = result && !result.isTopologyValid ? '#F43F5E' : '#20B89A';
  const strokeColor = result && !result.isTopologyValid ? '#BE123C' : '#102B46';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#102B46]">Polygon Geometry &amp; Orientation Plot</h3>
          <p className="text-xs text-slate-500">
            Proportional Easting / Northing parcel plot with directional closure
          </p>
        </div>
        {result && (
          <span
            className={`text-xs font-mono tabular-nums font-semibold ${
              result.isTopologyValid ? 'text-[#18987F]' : 'text-rose-700'
            }`}
          >
            {result.vertexCount} vertices ·{' '}
            {result.orientation === 'ANTICLOCKWISE'
              ? 'CCW (+)'
              : result.orientation === 'CLOCKWISE'
                ? 'CW (−)'
                : 'Degenerate'}
          </span>
        )}
      </div>

      <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden flex items-center justify-center">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[360px] select-none"
          role="img"
          aria-label="Polygon geometry plot showing labeled vertices, edges, centroid, and north arrow"
        >
          <defs>
            <pattern id="areaPlotGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" strokeWidth="0.75" />
            </pattern>
            <marker
              id="areaEdgeArrow"
              markerWidth="7"
              markerHeight="7"
              refX="5.5"
              refY="3.5"
              orient="auto"
            >
              <path d="M 0 0.75 L 6 3.5 L 0 6.25 Z" fill="#20B89A" />
            </marker>
            <marker
              id="areaEdgeArrowInvalid"
              markerWidth="7"
              markerHeight="7"
              refX="5.5"
              refY="3.5"
              orient="auto"
            >
              <path d="M 0 0.75 L 6 3.5 L 0 6.25 Z" fill="#BE123C" />
            </marker>
          </defs>

          <rect width={width} height={height} fill="url(#areaPlotGrid)" />

          {/* North Indicator */}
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

          {!result || plotted.length < 3 ? (
            <text
              x={width / 2}
              y={height / 2}
              textAnchor="middle"
              fontSize="12"
              fill="#64748B"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Enter at least 3 valid polygon vertices to compute and plot area
            </text>
          ) : (
            <g>
              {/* Shaded polygon fill */}
              <polygon
                points={polygonPointsAttr}
                fill={fillColor}
                fillOpacity={result.isTopologyValid ? 0.14 : 0.12}
                stroke="none"
              />

              {/* Perimeter edges & directional mid-edge arrows */}
              {plotted.map((pt, idx) => {
                const next = plotted[(idx + 1) % plotted.length];
                const isClosing = idx === plotted.length - 1;
                const midX = (pt.x + next.x) / 2;
                const midY = (pt.y + next.y) / 2;
                return (
                  <g key={`edge-${idx}`}>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={next.x}
                      y2={next.y}
                      stroke={isClosing && result.isTopologyValid ? '#18987F' : strokeColor}
                      strokeWidth={isClosing ? '2.2' : '2.25'}
                      strokeDasharray={isClosing ? '6 4' : undefined}
                      strokeLinecap="round"
                    />
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={midX}
                      y2={midY}
                      stroke="transparent"
                      strokeWidth="1"
                      markerEnd={
                        result.isTopologyValid
                          ? 'url(#areaEdgeArrow)'
                          : 'url(#areaEdgeArrowInvalid)'
                      }
                    />
                  </g>
                );
              })}

              {/* Centroid Marker */}
              {centroidSvg && (
                <g transform={`translate(${centroidSvg.x}, ${centroidSvg.y})`}>
                  <line x1="-5" y1="0" x2="5" y2="0" stroke="#102B46" strokeWidth="1.4" />
                  <line x1="0" y1="-5" x2="0" y2="5" stroke="#102B46" strokeWidth="1.4" />
                  <circle cx="0" cy="0" r="2.8" fill="#20B89A" stroke="#102B46" strokeWidth="1.2" />
                  <text
                    x="7"
                    y="10"
                    fontSize="9"
                    fontWeight="700"
                    fill="#18987F"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    CG
                  </text>
                </g>
              )}

              {/* Self-Intersection Warning Crosses */}
              {intersectionsSvg.map((hit, idx) => (
                <g key={`hit-${idx}`} transform={`translate(${hit.x}, ${hit.y})`}>
                  <circle cx="0" cy="0" r="7.5" fill="#FFE4E6" stroke="#BE123C" strokeWidth="1.5" />
                  <line x1="-4" y1="-4" x2="4" y2="4" stroke="#BE123C" strokeWidth="2" />
                  <line x1="-4" y1="4" x2="4" y2="-4" stroke="#BE123C" strokeWidth="2" />
                </g>
              ))}

              {/* Vertex Nodes & Numbered Labels */}
              {plotted.map((pt, idx) => {
                const isStart = idx === 0;
                const labelOffsetX = pt.x > width - 85 ? -8 : 8;
                const textAnchor = pt.x > width - 85 ? 'end' : 'start';
                const labelOffsetY = pt.y < 36 ? 14 : -7;
                return (
                  <g key={`${pt.pointId}-${idx}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isStart ? 5.5 : 4.5}
                      fill={isStart ? '#102B46' : '#FFFFFF'}
                      stroke={strokeColor}
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x + labelOffsetX}
                      y={pt.y + labelOffsetY}
                      textAnchor={textAnchor}
                      fontSize="10"
                      fontWeight="700"
                      fill="#102B46"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {isStart ? `${pt.pointId} (Start)` : pt.pointId}
                    </text>
                  </g>
                );
              })}

              {/* Schematic Scale Bar */}
              <g transform={`translate(18, ${height - 18})`}>
                <line x1="0" y1="0" x2={scaleBarPx} y2="0" stroke="#102B46" strokeWidth="2" />
                <line x1="0" y1="-4" x2="0" y2="4" stroke="#102B46" strokeWidth="1.5" />
                <line
                  x1={scaleBarPx}
                  y1="-4"
                  x2={scaleBarPx}
                  y2="4"
                  stroke="#102B46"
                  strokeWidth="1.5"
                />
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
            </g>
          )}
        </svg>
      </div>

      {/* Concise Legend */}
      {result && plotted.length >= 3 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#102B46] inline-block" />
            <span>Start Vertex (P1)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-[#18987F] inline-block" />
            <span>Auto-Closing Leg</span>
          </span>
          {centroidSvg && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#20B89A] border border-[#102B46] inline-block" />
              <span>Centroid (CG)</span>
            </span>
          )}
          {intersectionsSvg.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-rose-700 font-semibold">
              <span>✕ Self-Intersection</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
};
