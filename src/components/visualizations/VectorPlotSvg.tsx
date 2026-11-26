import React from 'react';
import { formatFixedClean } from '../../domain/surveying/index.ts';

interface VectorPlotSvgProps {
  startLabel: string;
  endLabel: string;
  startEasting: number;
  startNorthing: number;
  endEasting: number;
  endNorthing: number;
  wcbDegrees: number;
  distance: number;
  departure: number;
  latitude: number;
  hasResult: boolean;
  coordinatePrecision?: number;
}

export const VectorPlotSvg: React.FC<VectorPlotSvgProps> = ({
  startLabel,
  endLabel,
  startEasting,
  startNorthing,
  endEasting,
  endNorthing,
  wcbDegrees,
  distance,
  departure,
  latitude,
  hasResult,
  coordinatePrecision = 4,
}) => {
  const size = 320;
  const pad = 54;
  const plotRadius = size / 2 - pad;
  const cx = size / 2;
  const cy = size / 2;

  // Map (deltaE, deltaN) onto SVG space centered around midpoint so vector is always legible
  const maxSpan = Math.max(Math.abs(departure), Math.abs(latitude), 1e-6);
  const scale = (plotRadius * 1.35) / maxSpan;

  const dx = hasResult ? departure * scale : 0;
  const dy = hasResult ? -latitude * scale : 0; // SVG +y is down, North is up (-y)

  const ax = cx - dx / 2;
  const ay = cy - dy / 2;
  const bx = cx + dx / 2;
  const by = cy + dy / 2;

  // Clockwise arc from North at Point A
  const arcRadius = 26;
  const wcbRad = (wcbDegrees * Math.PI) / 180;
  const arcEndX = ax + arcRadius * Math.sin(wcbRad);
  const arcEndY = ay - arcRadius * Math.cos(wcbRad);
  const largeArcFlag = wcbDegrees > 180 ? 1 : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#102B46]">Planar Vector Geometry</h3>
          <p className="text-xs text-slate-500">North-up surveying plane (Easting / Northing)</p>
        </div>
        {hasResult && (
          <span className="font-mono text-xs text-[#102B46] tabular-nums">
            WCB {wcbDegrees.toFixed(2)}°
          </span>
        )}
      </div>

      <div className="relative bg-[#F8FAFC] rounded-xl border border-slate-200/70 overflow-hidden flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[320px] h-auto select-none"
          role="img"
          aria-label="Surveying vector plot showing station coordinates, bearing, latitude, and departure"
        >
          <defs>
            <pattern id="surveyGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.75"
              />
            </pattern>
            <marker
              id="vectorArrow"
              markerWidth="8"
              markerHeight="8"
              refX="6.5"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 Z" fill="#20B89A" />
            </marker>
          </defs>

          <rect width={size} height={size} fill="url(#surveyGrid)" />

          {/* North Indicator Top Right */}
          <g transform={`translate(${size - 34}, 34)`}>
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

          {!hasResult ? (
            <g>
              <line
                x1={cx}
                y1={24}
                x2={cx}
                y2={size - 24}
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <line
                x1={24}
                y1={cy}
                x2={size - 24}
                y2={cy}
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <circle cx={cx} cy={cy} r="4" fill="#94A3B8" />
              <text
                x={cx}
                y={cy + 24}
                textAnchor="middle"
                fontSize="11"
                fill="#64748B"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Enter valid inputs and press Calculate
              </text>
            </g>
          ) : (
            <g>
              {/* North reference ray at Start Station */}
              <line
                x1={ax}
                y1={ay}
                x2={ax}
                y2={ay - 44}
                stroke="#94A3B8"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />
              <text
                x={ax}
                y={ay - 48}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#64748B"
                fontFamily="JetBrains Mono, monospace"
              >
                0° N
              </text>

              {/* WCB Clockwise Arc */}
              {distance > 0 && wcbDegrees > 0.5 && (
                <path
                  d={`M ${ax} ${ay - arcRadius} A ${arcRadius} ${arcRadius} 0 ${largeArcFlag} 1 ${arcEndX} ${arcEndY}`}
                  fill="none"
                  stroke="#20B89A"
                  strokeWidth="1.75"
                />
              )}

              {/* Departure (ΔE) and Latitude (ΔN) projection legs */}
              <line
                x1={ax}
                y1={ay}
                x2={bx}
                y2={ay}
                stroke="#94A3B8"
                strokeWidth="1.25"
                strokeDasharray="4 3"
              />
              <line
                x1={bx}
                y1={ay}
                x2={bx}
                y2={by}
                stroke="#94A3B8"
                strokeWidth="1.25"
                strokeDasharray="4 3"
              />

              {/* Main Vector Line */}
              {distance > 0 ? (
                <line
                  x1={ax}
                  y1={ay}
                  x2={bx}
                  y2={by}
                  stroke="#102B46"
                  strokeWidth="2.5"
                  markerEnd="url(#vectorArrow)"
                />
              ) : null}

              {/* Start Station Point */}
              <circle cx={ax} cy={ay} r="5.5" fill="#102B46" stroke="#FFFFFF" strokeWidth="2" />
              <text
                x={ax}
                y={ay + (dy >= 0 ? -12 : 16)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#102B46"
                fontFamily="JetBrains Mono, monospace"
              >
                {startLabel}
              </text>

              {/* End Station Point */}
              {distance > 0 && (
                <g>
                  <circle
                    cx={bx}
                    cy={by}
                    r="5.5"
                    fill="#20B89A"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <text
                    x={bx}
                    y={by + (dy >= 0 ? 16 : -12)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#102B46"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {endLabel}
                  </text>
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      {hasResult && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-slate-600">
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">Start ({startLabel})</div>
            <div className="text-[#102B46] font-medium truncate">
              E {formatFixedClean(startEasting, coordinatePrecision)}
            </div>
            <div className="text-[#102B46] font-medium truncate">
              N {formatFixedClean(startNorthing, coordinatePrecision)}
            </div>
          </div>
          <div className="bg-[#F8FAFC] rounded-lg px-2.5 py-2 border border-slate-200/60">
            <div className="text-[11px] text-slate-500 font-sans">End ({endLabel})</div>
            <div className="text-[#102B46] font-medium truncate">
              E {formatFixedClean(endEasting, coordinatePrecision)}
            </div>
            <div className="text-[#102B46] font-medium truncate">
              N {formatFixedClean(endNorthing, coordinatePrecision)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
