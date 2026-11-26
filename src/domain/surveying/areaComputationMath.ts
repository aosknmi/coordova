import { decimalToDms, normalizeWcb, radToDeg, wcbToQb } from './angleMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import { AREA_UNIT_DEFS, convertArea } from './unitConverter.ts';
import {
  AreaConvertUnit,
  AreaVertexInput,
  PolygonAreaInput,
  PolygonAreaResult,
  PolygonEdgeRow,
  PolygonOrientation,
  PolygonSelfIntersection,
  SurveyValidationError,
} from './types.ts';

const VERTEX_MATCH_TOLERANCE_M = 1e-6;
const ZERO_EDGE_TOLERANCE_M = 1e-9;
const DEGENERATE_AREA_TOLERANCE_SQM = 1e-8;

function sanitizeZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-13 ? 0 : value;
}

function validateFinite(value: number, label: string, field?: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new SurveyValidationError(`${label} must be a finite number.`, field);
  }
  return value;
}

function distance2d(a: AreaVertexInput, b: AreaVertexInput): number {
  return Math.hypot(b.easting - a.easting, b.northing - a.northing);
}

function cross2d(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function pointOnSegmentStrictOrTouch(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  tol = 1e-8
): boolean {
  const segLen = Math.hypot(bx - ax, by - ay);
  if (segLen <= tol) return false;
  const area2 = Math.abs(cross2d(ax, ay, bx, by, px, py));
  if (area2 > tol * segLen) return false;
  const minX = Math.min(ax, bx) - tol;
  const maxX = Math.max(ax, bx) + tol;
  const minY = Math.min(ay, by) - tol;
  const maxY = Math.max(ay, by) + tol;
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}

function detectSegmentPairIntersection(
  a1: AreaVertexInput,
  a2: AreaVertexInput,
  b1: AreaVertexInput,
  b2: AreaVertexInput,
  idxA: number,
  idxB: number,
  n: number
): PolygonSelfIntersection | null {
  const isAdjacent = (idxA + 1) % n === idxB || (idxB + 1) % n === idxA;
  const labelA = `${a1.pointId} → ${a2.pointId}`;
  const labelB = `${b1.pointId} → ${b2.pointId}`;

  if (isAdjacent) {
    // Check if adjacent segments fold directly back onto each other (180° hairpin overlap)
    const d1x = a2.easting - a1.easting;
    const d1y = a2.northing - a1.northing;
    const d2x = b2.easting - b1.easting;
    const d2y = b2.northing - b1.northing;
    const len1 = Math.hypot(d1x, d1y);
    const len2 = Math.hypot(d2x, d2y);
    if (len1 > 1e-9 && len2 > 1e-9) {
      const crossNorm = Math.abs(d1x * d2y - d1y * d2x) / (len1 * len2);
      const dotNorm = (d1x * d2x + d1y * d2y) / (len1 * len2);
      if (crossNorm < 1e-9 && dotNorm < -0.999999) {
        const shared = (idxA + 1) % n === idxB ? a2 : b2;
        return {
          edgeAIndex: idxA,
          edgeALabel: labelA,
          edgeBIndex: idxB,
          edgeBLabel: labelB,
          easting: shared.easting,
          northing: shared.northing,
          kind: 'COLLINEAR_OVERLAP',
          description: `Adjacent edges ${labelA} and ${labelB} fold directly back onto each other (180° reversal).`,
        };
      }
    }
    return null;
  }

  const p1x = a1.easting;
  const p1y = a1.northing;
  const p2x = a2.easting;
  const p2y = a2.northing;
  const q1x = b1.easting;
  const q1y = b1.northing;
  const q2x = b2.easting;
  const q2y = b2.northing;

  // Quick AABB reject
  if (
    Math.max(p1x, p2x) < Math.min(q1x, q2x) - 1e-8 ||
    Math.max(q1x, q2x) < Math.min(p1x, p2x) - 1e-8 ||
    Math.max(p1y, p2y) < Math.min(q1y, q2y) - 1e-8 ||
    Math.max(q1y, q2y) < Math.min(p1y, p2y) - 1e-8
  ) {
    return null;
  }

  const rX = p2x - p1x;
  const rY = p2y - p1y;
  const sX = q2x - q1x;
  const sY = q2y - q1y;
  const rxs = rX * sY - rY * sX;
  const qpx = q1x - p1x;
  const qpy = q1y - p1y;
  const qpxr = qpx * rY - qpy * rX;
  const scaleMag = Math.hypot(rX, rY) * Math.hypot(sX, sY);

  if (Math.abs(rxs) <= 1e-10 * scaleMag) {
    // Collinear or parallel
    if (Math.abs(qpxr) <= 1e-8 * Math.hypot(rX, rY)) {
      // Collinear overlap check
      const rDotR = rX * rX + rY * rY;
      if (rDotR > 1e-18) {
        const t0 = (qpx * rX + qpy * rY) / rDotR;
        const t1 = ((q2x - p1x) * rX + (q2y - p1y) * rY) / rDotR;
        const lo = Math.max(0, Math.min(t0, t1));
        const hi = Math.min(1, Math.max(t0, t1));
        if (hi - lo > 1e-7) {
          const midT = 0.5 * (lo + hi);
          return {
            edgeAIndex: idxA,
            edgeALabel: labelA,
            edgeBIndex: idxB,
            edgeBLabel: labelB,
            easting: p1x + midT * rX,
            northing: p1y + midT * rY,
            kind: 'COLLINEAR_OVERLAP',
            description: `Edges ${labelA} and ${labelB} overlap collinearly.`,
          };
        }
      }
    }
    return null;
  }

  const t = (qpx * sY - qpy * sX) / rxs;
  const u = qpxr / rxs;

  if (t > 1e-8 && t < 1 - 1e-8 && u > 1e-8 && u < 1 - 1e-8) {
    return {
      edgeAIndex: idxA,
      edgeALabel: labelA,
      edgeBIndex: idxB,
      edgeBLabel: labelB,
      easting: p1x + t * rX,
      northing: p1y + t * rY,
      kind: 'PROPER_CROSSING',
      description: `Edges ${labelA} and ${labelB} cross at (${formatFixedClean(p1x + t * rX, 3)}, ${formatFixedClean(p1y + t * rY, 3)}).`,
    };
  }

  // Check vertex-touching-interior of non-adjacent segment
  if (
    pointOnSegmentStrictOrTouch(q1x, q1y, p1x, p1y, p2x, p2y) ||
    pointOnSegmentStrictOrTouch(q2x, q2y, p1x, p1y, p2x, p2y) ||
    pointOnSegmentStrictOrTouch(p1x, p1y, q1x, q1y, q2x, q2y) ||
    pointOnSegmentStrictOrTouch(p2x, p2y, q1x, q1y, q2x, q2y)
  ) {
    const touchPt =
      pointOnSegmentStrictOrTouch(q1x, q1y, p1x, p1y, p2x, p2y)
        ? { x: q1x, y: q1y }
        : pointOnSegmentStrictOrTouch(q2x, q2y, p1x, p1y, p2x, p2y)
        ? { x: q2x, y: q2y }
        : pointOnSegmentStrictOrTouch(p1x, p1y, q1x, q1y, q2x, q2y)
        ? { x: p1x, y: p1y }
        : { x: p2x, y: p2y };

    return {
      edgeAIndex: idxA,
      edgeALabel: labelA,
      edgeBIndex: idxB,
      edgeBLabel: labelB,
      easting: touchPt.x,
      northing: touchPt.y,
      kind: 'VERTEX_ON_EDGE',
      description: `A vertex lies directly on non-adjacent edge (${labelA} touches ${labelB}).`,
    };
  }

  return null;
}

/**
 * Computes polygon area, perimeter, centroid, orientation, and full topological checks
 * using the centroid/origin-shifted coordinate (shoelace) method in Double precision.
 */
export function calculatePolygonArea(input: PolygonAreaInput): PolygonAreaResult {
  const parcelName = (input.parcelName ?? '').trim() || 'Polygon Parcel';
  const displayUnit = input.displayUnit ?? AreaConvertUnit.SQ_METRES;
  const rawList = input.vertices ?? [];

  if (rawList.length < 3) {
    throw new SurveyValidationError(
      `At least 3 polygon vertices are required (received ${rawList.length}).`,
      'vertices'
    );
  }

  const parsedRaw: AreaVertexInput[] = rawList.map((v, idx) => {
    const pointId = (v.pointId ?? '').trim() || `P${idx + 1}`;
    const easting = validateFinite(v.easting, `Vertex ${pointId} Easting`, 'vertices');
    const northing = validateFinite(v.northing, `Vertex ${pointId} Northing`, 'vertices');
    return { pointId, easting, northing };
  });

  // Handle optional explicit closing duplicate at end (final row == first vertex)
  let explicitClosingVertexStripped = false;
  let vertices = parsedRaw;
  if (
    parsedRaw.length >= 4 &&
    distance2d(parsedRaw[0], parsedRaw[parsedRaw.length - 1]) <= VERTEX_MATCH_TOLERANCE_M
  ) {
    explicitClosingVertexStripped = true;
    vertices = parsedRaw.slice(0, parsedRaw.length - 1);
  }

  if (vertices.length < 3) {
    throw new SurveyValidationError(
      'After removing the explicit closing repeat of Vertex 1, fewer than 3 unique vertices remain.',
      'vertices'
    );
  }

  // Validate duplicate vertices and zero-length sides
  const warnings: string[] = [];
  if (explicitClosingVertexStripped) {
    warnings.push(
      `Final vertex repeated starting vertex (${parsedRaw[0].pointId}); removed redundant closing row and applied automatic boundary closure.`
    );
  }

  for (let i = 0; i < vertices.length; i++) {
    const next = vertices[(i + 1) % vertices.length];
    if (distance2d(vertices[i], next) <= ZERO_EDGE_TOLERANCE_M) {
      throw new SurveyValidationError(
        `Duplicate adjacent vertices "${vertices[i].pointId}" and "${next.pointId}" create a zero-length boundary edge.`,
        'vertices'
      );
    }
  }

  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      if (distance2d(vertices[i], vertices[j]) <= VERTEX_MATCH_TOLERANCE_M) {
        throw new SurveyValidationError(
          `Duplicate coordinates detected between vertices "${vertices[i].pointId}" and "${vertices[j].pointId}" at (${formatFixedClean(
            vertices[i].easting,
            4
          )}, ${formatFixedClean(vertices[i].northing, 4)}).`,
          'vertices'
        );
      }
    }
  }

  const seenIds = new Set<string>();
  for (const v of vertices) {
    const key = v.pointId.toLowerCase();
    if (seenIds.has(key)) {
      warnings.push(`Duplicate vertex label "${v.pointId}" detected (coordinates are distinct).`);
    }
    seenIds.add(key);
  }

  // Origin shift to centroid of vertices avoids precision loss at large UTM coordinates (e.g. 500000 E, 8000000 N)
  const n = vertices.length;
  const refOriginE = vertices.reduce((acc, v) => acc + v.easting, 0) / n;
  const refOriginN = vertices.reduce((acc, v) => acc + v.northing, 0) / n;

  const edges: PolygonEdgeRow[] = [];
  let perimeterMetres = 0;
  let twiceSignedArea = 0;
  let cxSum = 0;
  let cySum = 0;

  let minE = Infinity;
  let maxE = -Infinity;
  let minN = Infinity;
  let maxN = -Infinity;

  for (let i = 0; i < n; i++) {
    const from = vertices[i];
    const to = vertices[(i + 1) % n];

    minE = Math.min(minE, from.easting);
    maxE = Math.max(maxE, from.easting);
    minN = Math.min(minN, from.northing);
    maxN = Math.max(maxN, from.northing);

    const dE = sanitizeZero(to.easting - from.easting);
    const dN = sanitizeZero(to.northing - from.northing);
    const lengthMetres = Math.hypot(dE, dN);
    perimeterMetres += lengthMetres;

    const wcbDegrees = normalizeWcb(radToDeg(Math.atan2(dE, dN)));
    const wcbDms = decimalToDms(wcbDegrees, 2);
    const qb = wcbToQb(wcbDegrees);

    const u1 = from.easting - refOriginE;
    const v1 = from.northing - refOriginN;
    const u2 = to.easting - refOriginE;
    const v2 = to.northing - refOriginN;

    const posProd = u1 * v2;
    const negProd = u2 * v1;
    const crossTerm = posProd - negProd;

    twiceSignedArea += crossTerm;
    cxSum += (u1 + u2) * crossTerm;
    cySum += (v1 + v2) * crossTerm;

    edges.push({
      edgeIndex: i,
      fromPointId: from.pointId,
      toPointId: to.pointId,
      fromEasting: from.easting,
      fromNorthing: from.northing,
      toEasting: to.easting,
      toNorthing: to.northing,
      deltaE: dE,
      deltaN: dN,
      lengthMetres,
      wcbDegrees,
      wcbDms,
      qb,
      shiftedProductPos: sanitizeZero(posProd),
      shiftedProductNeg: sanitizeZero(negProd),
      shiftedCrossTerm: sanitizeZero(crossTerm),
      isClosingEdge: i === n - 1,
    });
  }

  twiceSignedArea = sanitizeZero(twiceSignedArea);
  const signedAreaSqMetres = sanitizeZero(0.5 * twiceSignedArea);
  const absoluteAreaSqMetres = Math.abs(signedAreaSqMetres);

  let orientation: PolygonOrientation;
  let orientationDescription: string;
  if (absoluteAreaSqMetres <= DEGENERATE_AREA_TOLERANCE_SQM) {
    orientation = 'DEGENERATE';
    orientationDescription = 'Degenerate / Zero Enclosed Area';
  } else if (signedAreaSqMetres > 0) {
    orientation = 'ANTICLOCKWISE';
    orientationDescription = 'Anticlockwise (CCW · Positive Shoelace Sum)';
  } else {
    orientation = 'CLOCKWISE';
    orientationDescription = 'Clockwise (CW · Negative Shoelace Sum)';
  }

  // Self-intersection checks across all pairs of edges
  const selfIntersections: PolygonSelfIntersection[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const hit = detectSegmentPairIntersection(
        vertices[i],
        vertices[(i + 1) % n],
        vertices[j],
        vertices[(j + 1) % n],
        i,
        j,
        n
      );
      if (hit) {
        selfIntersections.push(hit);
      }
    }
  }
  const hasSelfIntersection = selfIntersections.length > 0;

  // Convexity check (consistent non-zero cross-product sign across corners)
  let posTurns = 0;
  let negTurns = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const c = vertices[(i + 2) % n];
    const turn = cross2d(a.easting, a.northing, b.easting, b.northing, c.easting, c.northing);
    if (turn > 1e-9) posTurns++;
    else if (turn < -1e-9) negTurns++;
  }
  const isConvex = !hasSelfIntersection && (posTurns === 0 || negTurns === 0) && posTurns + negTurns > 0;

  // Degeneracy detection (zero enclosed area OR thin collinear strip)
  const scaleRef = perimeterMetres * perimeterMetres;
  const isZeroArea = absoluteAreaSqMetres <= DEGENERATE_AREA_TOLERANCE_SQM;
  const isCollinearSliver = scaleRef > 0 && absoluteAreaSqMetres < 1e-10 * scaleRef;
  const isDegenerate = isZeroArea || isCollinearSliver;

  if (hasSelfIntersection) {
    warnings.push(
      `Self-intersecting polygon detected (${selfIntersections.length} intersection/overlap(s), e.g., ${selfIntersections[0].description}). Opposite-signed loops cancel out in the shoelace formula — computed area does NOT represent a valid simple parcel area.`
    );
  }
  if (isDegenerate) {
    warnings.push(
      'Degenerate polygon topology: vertices are collinear or enclose zero/negligible area (cannot form a valid land parcel).'
    );
  }

  const centroidEasting =
    !isDegenerate && Math.abs(twiceSignedArea) > 1e-12
      ? refOriginE + cxSum / (3 * twiceSignedArea)
      : null;
  const centroidNorthing =
    !isDegenerate && Math.abs(twiceSignedArea) > 1e-12
      ? refOriginN + cySum / (3 * twiceSignedArea)
      : null;

  const convertedRes = convertArea(
    absoluteAreaSqMetres,
    AreaConvertUnit.SQ_METRES,
    displayUnit
  );
  const absoluteAreaInDisplayUnit = convertedRes.outputValue;
  const signedAreaInDisplayUnit =
    signedAreaSqMetres < 0 ? -absoluteAreaInDisplayUnit : absoluteAreaInDisplayUnit;

  return {
    parcelName,
    vertexCount: n,
    vertices,
    explicitClosingVertexStripped,
    displayUnit,
    edges,
    perimeterMetres,
    twiceSignedAreaSqMetres: twiceSignedArea,
    signedAreaSqMetres,
    absoluteAreaSqMetres,
    signedAreaInDisplayUnit,
    absoluteAreaInDisplayUnit,
    convertedAreas: convertedRes.allUnits,
    orientation,
    orientationDescription,
    centroidEasting,
    centroidNorthing,
    referenceOriginEasting: refOriginE,
    referenceOriginNorthing: refOriginN,
    isConvex,
    hasSelfIntersection,
    selfIntersections,
    isDegenerate,
    isTopologyValid: !hasSelfIntersection && !isDegenerate,
    warnings,
    boundingBox: {
      minE,
      maxE,
      minN,
      maxN,
    },
  };
}

export interface ParsedAreaCsvVertex {
  pointId: string;
  easting: string;
  northing: string;
}

export function parseAreaVerticesCsv(rawText: string): ParsedAreaCsvVertex[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    throw new SurveyValidationError('Paste at least 3 vertex lines (PointID, Easting, Northing).', 'csv');
  }

  const vertices: ParsedAreaCsvVertex[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const parts = lines[idx].split(/[,;\t]+/).map((p) => p.trim());
    if (idx === 0) {
      const joined = parts.join(' ').toLowerCase();
      if (
        joined.includes('easting') ||
        joined.includes('northing') ||
        (joined.includes('point') && isNaN(Number(parts[1])))
      ) {
        continue;
      }
    }
    if (parts.length < 3) {
      throw new SurveyValidationError(
        `Line ${idx + 1}: Expected at least 3 columns (PointID, Easting, Northing).`,
        'csv'
      );
    }
    const e = Number(parts[1]);
    const n = Number(parts[2]);
    if (!Number.isFinite(e) || !Number.isFinite(n)) {
      throw new SurveyValidationError(
        `Line ${idx + 1}: Easting and Northing must be numeric.`,
        'csv'
      );
    }
    vertices.push({
      pointId: parts[0] || `P${vertices.length + 1}`,
      easting: parts[1],
      northing: parts[2],
    });
  }

  if (vertices.length < 3) {
    throw new SurveyValidationError('At least 3 valid vertex rows are required after header.', 'csv');
  }
  return vertices;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportPolygonAreaToCsv(result: PolygonAreaResult): string {
  const lines: string[] = [];
  lines.push('# COORDOVA — Precision in Every Coordinate.');
  lines.push(`# Parcel Name,${escapeCsvCell(result.parcelName)}`);
  lines.push(`# Vertex Count,${result.vertexCount}`);
  lines.push(`# Orientation,${escapeCsvCell(result.orientationDescription)}`);
  lines.push(`# Topology Valid,${result.isTopologyValid ? 'Yes' : 'WARNING — Topology Invalid'}`);
  if (result.warnings.length > 0) {
    lines.push(`# Warnings,${escapeCsvCell(result.warnings.join(' | '))}`);
  }
  lines.push('');
  lines.push('Summary Metric,Value,Units');
  lines.push(`Absolute Area,${formatFixedClean(result.absoluteAreaSqMetres, 4)},m²`);
  lines.push(`Signed Area,${formatFixedClean(result.signedAreaSqMetres, 4)},m²`);
  lines.push(`Double Signed Area (2A),${formatFixedClean(result.twiceSignedAreaSqMetres, 4)},m²`);
  lines.push(`Perimeter,${formatFixedClean(result.perimeterMetres, 4)},m`);
  lines.push(
    `Centroid Easting,${result.centroidEasting === null ? 'N/A' : formatFixedClean(result.centroidEasting, 4)},m`
  );
  lines.push(
    `Centroid Northing,${result.centroidNorthing === null ? 'N/A' : formatFixedClean(result.centroidNorthing, 4)},m`
  );

  lines.push('');
  lines.push('Area Unit,Symbol,Converted Absolute Area');
  (Object.keys(AREA_UNIT_DEFS) as AreaConvertUnit[]).forEach((u) => {
    const def = AREA_UNIT_DEFS[u];
    lines.push(
      `${escapeCsvCell(def.name)},${escapeCsvCell(def.symbol)},${formatFixedClean(
        result.convertedAreas[u],
        u === AreaConvertUnit.SQ_KILOMETRES || u === AreaConvertUnit.HECTARES || u === AreaConvertUnit.ACRES
          ? 6
          : 4
      )}`
    );
  });

  lines.push('');
  lines.push('# Boundary Edge & Shifted Shoelace Schedule');
  lines.push(
    'Edge,From,To,From E (m),From N (m),To E (m),To N (m),Delta E (m),Delta N (m),Length (m),WCB (deg),Shifted Cross (u1*v2 - u2*v1) (m²),Closing Edge'
  );
  for (const edge of result.edges) {
    lines.push(
      [
        String(edge.edgeIndex + 1),
        escapeCsvCell(edge.fromPointId),
        escapeCsvCell(edge.toPointId),
        formatFixedClean(edge.fromEasting, 4),
        formatFixedClean(edge.fromNorthing, 4),
        formatFixedClean(edge.toEasting, 4),
        formatFixedClean(edge.toNorthing, 4),
        formatFixedClean(edge.deltaE, 4),
        formatFixedClean(edge.deltaN, 4),
        formatFixedClean(edge.lengthMetres, 4),
        formatFixedClean(edge.wcbDegrees, 6),
        formatFixedClean(edge.shiftedCrossTerm, 4),
        edge.isClosingEdge ? 'Yes (Auto-Close)' : 'No',
      ].join(',')
    );
  }
  return lines.join('\n');
}
