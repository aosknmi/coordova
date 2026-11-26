import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { degToRad } from './angleMath.ts';
import { formatFixedClean } from './inputParsers.ts';
import { reportTypeLabel } from './reportGenerator.ts';
import type { HorizontalCurveResult } from './horizontalCurveMath.ts';
import { LevellingUnit, type LevellingResult } from './levellingMath.ts';
import {
  SettingOutOrientationMode,
  SettingOutTurnDirection,
} from './settingOutMath.ts';
import {
  GeneratedSurveyReport,
  ReportDiagramData,
  ReportTable,
  ReportType,
  SettingOutReportDiagramData,
} from './types.ts';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const NAVY: [number, number, number] = [16, 43, 70];
const TEAL: [number, number, number] = [32, 184, 154];
const TEAL_DARK: [number, number, number] = [24, 152, 127];
const CHARCOAL: [number, number, number] = [37, 43, 51];
const LIGHT_GREY: [number, number, number] = [243, 245, 247];
const BORDER_GREY: [number, number, number] = [214, 222, 232];
const ROSE: [number, number, number] = [190, 18, 60];

const WINANSI_PUNCT_ALLOWLIST = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

export function toWinAnsiText(raw: string): string {
  const mapped = raw
    .replace(/Δ/g, 'Delta')
    .replace(/Σ(?=[A-Za-z])/g, 'Sum ')
    .replace(/Σ/g, 'Sum')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta')
    .replace(/φ/g, 'phi')
    .replace(/σ/g, 'sigma')
    .replace(/λ/g, 'lambda')
    .replace(/√/g, 'sqrt')
    .replace(/′/g, "'")
    .replace(/″/g, '"')
    .replace(/−/g, '-')
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≈/g, '~')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/∞/g, 'Inf')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/₅/g, '5')
    .replace(/₆/g, '6')
    .replace(/₇/g, '7')
    .replace(/₈/g, '8')
    .replace(/₉/g, '9')
    .replace(/ᵢ/g, 'i')
    .replace(/⁰/g, '0')
    .replace(/¹/g, '1')
    .replace(/⁴/g, '4')
    .replace(/⁵/g, '5')
    .replace(/⁶/g, '6')
    .replace(/⁷/g, '7')
    .replace(/⁸/g, '8')
    .replace(/⁹/g, '9');

  let out = '';
  for (const ch of mapped) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      cp === 0x09 ||
      cp === 0x0a ||
      cp === 0x0d ||
      (cp >= 0x20 && cp <= 0x7e) ||
      (cp >= 0xa0 && cp <= 0xff) ||
      WINANSI_PUNCT_ALLOWLIST.has(cp)
    ) {
      out += ch;
    } else {
      out += '?';
    }
  }
  return out;
}

function drawSectionHeading(
  doc: JsPdfWithAutoTable,
  code: string,
  title: string,
  y: number,
  margin: number,
  pageWidth: number
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text(toWinAnsiText(`${code}. ${title}`), margin, y);
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.6);
  doc.line(margin, y + 2.2, pageWidth - margin, y + 2.2);
  return y + 8;
}

function ensureSpace(doc: JsPdfWithAutoTable, currentY: number, needed: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + needed > pageHeight - 20) {
    doc.addPage('a4', 'portrait');
    return 24;
  }
  return currentY;
}

function drawLevellingProfilePdfDiagram(
  doc: JsPdfWithAutoTable,
  result: LevellingResult,
  margin: number,
  boxTop: number,
  boxW: number,
  boxH: number
): void {
  const unitSym = result.unit === LevellingUnit.FEET ? 'ft' : 'm';
  const plottedPoints = result.points.filter(
    (pt): pt is typeof pt & { cumulativeDistance: number } =>
      typeof pt.cumulativeDistance === 'number' && Number.isFinite(pt.cumulativeDistance)
  );

  if (plottedPoints.length < 2) {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.4);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.rect(margin + 8, boxTop + 10, boxW - 16, boxH - 20);
    doc.setLineDashPattern([], 0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...NAVY);
    doc.text(
      'Longitudinal Levelling Profile Unavailable',
      margin + boxW / 2,
      boxTop + boxH / 2 - 4,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Fewer than 2 ground points have valid cumulative chainages. Missing chainages are never fabricated.',
      margin + boxW / 2,
      boxTop + boxH / 2 + 4,
      { align: 'center' }
    );
    return;
  }

  const adjByIndex = new Map<number, number>();
  if (result.adjustment) {
    for (const ap of result.adjustment.points) {
      adjByIndex.set(ap.pointIndex, ap.adjustedRl);
    }
  }

  const padLeft = 22;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 18;
  const plotW = boxW - padLeft - padRight;
  const plotH = boxH - padTop - padBottom;
  const plotLeft = margin + padLeft;
  const plotBottom = boxTop + padTop + plotH;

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

  const toPdfX = (dist: number) => plotLeft + ((dist - minX) / xSpan) * plotW;
  const toPdfY = (rl: number) => plotBottom - ((rl - minY) / ySpan) * plotH;

  // Horizontal RL gridlines and Y ticks
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * ySpan);
  for (const val of yTicks) {
    const gy = toPdfY(val);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(plotLeft, gy, plotLeft + plotW, gy);

    doc.setFont('courier', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(formatFixedClean(val, 2), plotLeft - 2, gy + 1, { align: 'right' });
  }

  // Plot axes
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.line(plotLeft, boxTop + padTop, plotLeft, plotBottom);
  doc.line(plotLeft, plotBottom, plotLeft + plotW, plotBottom);

  // Unadjusted RL profile polyline
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.85);
  for (let i = 0; i < plottedPoints.length - 1; i++) {
    const p1 = plottedPoints[i];
    const p2 = plottedPoints[i + 1];
    doc.line(toPdfX(p1.cumulativeDistance), toPdfY(p1.reducedLevel), toPdfX(p2.cumulativeDistance), toPdfY(p2.reducedLevel));
  }

  // Adjusted RL overlay polyline (dashed teal)
  if (result.adjustment) {
    doc.setDrawColor(...TEAL);
    doc.setLineWidth(0.75);
    doc.setLineDashPattern([2.2, 1.4], 0);
    for (let i = 0; i < plottedPoints.length - 1; i++) {
      const p1 = plottedPoints[i];
      const p2 = plottedPoints[i + 1];
      const rl1 = adjByIndex.get(p1.pointIndex) ?? p1.reducedLevel;
      const rl2 = adjByIndex.get(p2.pointIndex) ?? p2.reducedLevel;
      doc.line(toPdfX(p1.cumulativeDistance), toPdfY(rl1), toPdfX(p2.cumulativeDistance), toPdfY(rl2));
    }
    doc.setLineDashPattern([], 0);
  }

  // Station vertical drop lines, markers, and sparse/clean labels
  const labelStride = plottedPoints.length > 14 ? Math.ceil(plottedPoints.length / 10) : 1;
  plottedPoints.forEach((pt, idx) => {
    const cx = toPdfX(pt.cumulativeDistance);
    const cy = toPdfY(pt.reducedLevel);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(cx, cy, cx, plotBottom);
    doc.setLineDashPattern([], 0);

    if (pt.isStartingBenchmark || pt.isClosingPoint) {
      doc.setFillColor(...NAVY);
      doc.setDrawColor(...NAVY);
    } else if (pt.isTurningPoint) {
      doc.setFillColor(...TEAL);
      doc.setDrawColor(...TEAL_DARK);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...NAVY);
    }
    doc.setLineWidth(0.45);
    doc.circle(cx, cy, pt.isTurningPoint || pt.isStartingBenchmark || pt.isClosingPoint ? 1.3 : 1.0, 'FD');

    const showLabel = idx === 0 || idx === plottedPoints.length - 1 || idx % labelStride === 0;
    if (showLabel) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...NAVY);
      doc.text(toWinAnsiText(pt.pointId), cx, cy - 2.3, { align: 'center' });

      doc.setFont('courier', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(100, 116, 139);
      doc.text(formatFixedClean(pt.cumulativeDistance, 1), cx, plotBottom + 4.2, { align: 'center' });
    }
  });

  // Axis titles & legend
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(toWinAnsiText(`RL (${unitSym})`), margin + 3, boxTop + padTop + 4);
  doc.text(
    toWinAnsiText(`Chainage (${unitSym}: ${formatFixedClean(minX, 2)} to ${formatFixedClean(maxX, 2)})`),
    plotLeft + plotW / 2,
    boxTop + boxH - 5.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    result.adjustment
      ? 'Legend: Solid Navy = Unadjusted RL  |  Dashed Teal = Adjusted RL  |  Teal Dots = Turning Points'
      : 'Legend: Solid Navy = Unadjusted RL  |  Navy Dots = Start/Close  |  Teal Dots = Turning Points',
    margin + boxW / 2,
    boxTop + boxH - 1.8,
    { align: 'center' }
  );
}

function drawHorizontalCurvePdfDiagram(
  doc: JsPdfWithAutoTable,
  curve: HorizontalCurveResult,
  margin: number,
  boxTop: number,
  boxW: number,
  boxH: number
): void {
  const padX = 16;
  const padY = 12;

  const r = curve.radius;
  const deltaDeg = curve.intersectionAngleDegrees;
  const halfRad = curve.halfAngleRadians;
  const sinHalf = Math.sin(halfRad);
  const cosHalf = Math.cos(halfRad);

  const centerWorld = { x: 0, y: 0 };
  const pcWorld = { x: -r * sinHalf, y: r * cosHalf };
  const ptWorld = { x: r * sinHalf, y: r * cosHalf };
  const arcMidWorld = { x: 0, y: r };
  const chordMidWorld = { x: 0, y: r * cosHalf };

  const showTrueCenter = deltaDeg >= 20 && deltaDeg <= 145;
  const isPiClamped = curve.externalDistance > 1.75 * r;
  const piPlotY = isPiClamped ? r + 1.75 * r : r / cosHalf;
  const piWorld = { x: 0, y: piPlotY };

  const tanLeftLen = Math.hypot(piWorld.x - pcWorld.x, piWorld.y - pcWorld.y) || 1;
  const tanUnitLeft = {
    x: (piWorld.x - pcWorld.x) / tanLeftLen,
    y: (piWorld.y - pcWorld.y) / tanLeftLen,
  };
  const tanRightLen = Math.hypot(ptWorld.x - piWorld.x, ptWorld.y - piWorld.y) || 1;
  const tanUnitRight = {
    x: (ptWorld.x - piWorld.x) / tanRightLen,
    y: (ptWorld.y - piWorld.y) / tanRightLen,
  };

  const halfChord = r * sinHalf;
  const stubScale = Math.max(halfChord * 0.28, r * 0.08);
  const backTanStartWorld = {
    x: pcWorld.x - tanUnitLeft.x * stubScale,
    y: pcWorld.y - tanUnitLeft.y * stubScale,
  };
  const fwdTanEndWorld = {
    x: ptWorld.x + tanUnitRight.x * stubScale,
    y: ptWorld.y + tanUnitRight.y * stubScale,
  };
  const piProlongEndWorld = {
    x: piWorld.x + tanUnitLeft.x * stubScale * 0.95,
    y: piWorld.y + tanUnitLeft.y * stubScale * 0.95,
  };

  const bounds = [
    pcWorld,
    ptWorld,
    arcMidWorld,
    piWorld,
    backTanStartWorld,
    fwdTanEndWorld,
    piProlongEndWorld,
  ];
  if (showTrueCenter) {
    bounds.push(centerWorld);
  } else if (deltaDeg < 20) {
    const stubDrop = Math.max(halfChord * 0.65, curve.externalDistance * 1.4, 1e-6);
    bounds.push({ x: 0, y: chordMidWorld.y - stubDrop });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of bounds) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((boxW - padX * 2) / spanX, (boxH - padY * 2 - 8) / spanY);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const toPdf = (p: { x: number; y: number }) => ({
    x: margin + boxW / 2 + (p.x - midX) * scale,
    y: boxTop + (boxH - 6) / 2 - (p.y - midY) * scale,
  });

  // Subtle background engineering grid
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.18);
  for (let gx = margin + 12; gx < margin + boxW; gx += 12) {
    doc.line(gx, boxTop, gx, boxTop + boxH);
  }
  for (let gy = boxTop + 12; gy < boxTop + boxH; gy += 12) {
    doc.line(margin, gy, margin + boxW, gy);
  }

  const pcPdf = toPdf(pcWorld);
  const ptPdf = toPdf(ptWorld);
  const arcMidPdf = toPdf(arcMidWorld);
  const chordMidPdf = toPdf(chordMidWorld);
  const piPdf = toPdf(piWorld);
  const backStartPdf = toPdf(backTanStartWorld);
  const fwdEndPdf = toPdf(fwdTanEndWorld);
  const piProlongPdf = toPdf(piProlongEndWorld);
  const centerPdf = toPdf(centerWorld);

  const radialFactor = showTrueCenter
    ? 1
    : Math.min(0.85, Math.max(halfChord * 0.55, curve.externalDistance * 1.2) / r);
  const radialLeftEndPdf = toPdf(
    showTrueCenter
      ? centerWorld
      : { x: pcWorld.x * (1 - radialFactor), y: pcWorld.y * (1 - radialFactor) }
  );
  const radialRightEndPdf = toPdf(
    showTrueCenter
      ? centerWorld
      : { x: ptWorld.x * (1 - radialFactor), y: ptWorld.y * (1 - radialFactor) }
  );

  // Radial lines O -> PC & O -> PT
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.45);
  doc.setLineDashPattern([1.6, 1.2], 0);
  doc.line(radialLeftEndPdf.x, radialLeftEndPdf.y, pcPdf.x, pcPdf.y);
  doc.line(radialRightEndPdf.x, radialRightEndPdf.y, ptPdf.x, ptPdf.y);

  // Center bisector
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(
    showTrueCenter ? centerPdf.x : chordMidPdf.x,
    showTrueCenter ? centerPdf.y : chordMidPdf.y,
    piPdf.x,
    piPdf.y
  );

  // Prolongation line & deflection arc at PI
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(piPdf.x, piPdf.y, piProlongPdf.x, piProlongPdf.y);
  doc.setLineDashPattern([], 0);

  const centerArcRadius = Math.min(
    14,
    Math.max(7, Math.hypot(pcPdf.x - centerPdf.x, pcPdf.y - centerPdf.y) * 0.24)
  );
  if (showTrueCenter) {
    doc.setDrawColor(...TEAL_DARK);
    doc.setLineWidth(0.5);
    let prev = {
      x: centerPdf.x + centerArcRadius * Math.sin(-halfRad),
      y: centerPdf.y - centerArcRadius * Math.cos(-halfRad),
    };
    for (let i = 1; i <= 24; i += 1) {
      const th = -halfRad + (2 * halfRad * i) / 24;
      const cur = {
        x: centerPdf.x + centerArcRadius * Math.sin(th),
        y: centerPdf.y - centerArcRadius * Math.cos(th),
      };
      doc.line(prev.x, prev.y, cur.x, cur.y);
      prev = cur;
    }
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...TEAL_DARK);
    doc.text(
      `Delta = ${formatFixedClean(deltaDeg, 2)}°`,
      centerPdf.x,
      centerPdf.y - centerArcRadius - 2.2,
      { align: 'center' }
    );
  }

  // PI deflection angle arc
  const piArcRadius = 8.5;
  const ang1 = Math.atan2(piProlongPdf.y - piPdf.y, piProlongPdf.x - piPdf.x);
  let ang2 = Math.atan2(ptPdf.y - piPdf.y, ptPdf.x - piPdf.x);
  while (ang2 - ang1 < -Math.PI) ang2 += Math.PI * 2;
  while (ang2 - ang1 > Math.PI) ang2 -= Math.PI * 2;
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.55);
  let prevPi = {
    x: piPdf.x + piArcRadius * Math.cos(ang1),
    y: piPdf.y + piArcRadius * Math.sin(ang1),
  };
  for (let i = 1; i <= 20; i += 1) {
    const a = ang1 + ((ang2 - ang1) * i) / 20;
    const curPi = {
      x: piPdf.x + piArcRadius * Math.cos(a),
      y: piPdf.y + piArcRadius * Math.sin(a),
    };
    doc.line(prevPi.x, prevPi.y, curPi.x, curPi.y);
    prevPi = curPi;
  }
  const midDeflect = (ang1 + ang2) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...NAVY);
  doc.text(
    'Delta',
    piPdf.x + (piArcRadius + 4.8) * Math.cos(midDeflect),
    piPdf.y + (piArcRadius + 4.5) * Math.sin(midDeflect),
    { align: 'center' }
  );

  // Tangents
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.75);
  doc.line(backStartPdf.x, backStartPdf.y, piPdf.x, piPdf.y);
  doc.line(piPdf.x, piPdf.y, fwdEndPdf.x, fwdEndPdf.y);

  // Long chord (dashed)
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.5);
  doc.setLineDashPattern([2.2, 1.5], 0);
  doc.line(pcPdf.x, pcPdf.y, ptPdf.x, ptPdf.y);
  doc.setLineDashPattern([], 0);

  // Middle Ordinate M & External Distance E
  if (arcMidPdf.y < chordMidPdf.y - 1.5) {
    doc.setDrawColor(2, 132, 199);
    doc.setLineWidth(0.75);
    doc.line(chordMidPdf.x, chordMidPdf.y, arcMidPdf.x, arcMidPdf.y);
  }
  if (piPdf.y < arcMidPdf.y - 1.5) {
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.75);
    doc.line(arcMidPdf.x, arcMidPdf.y, piPdf.x, piPdf.y);
  }

  // Circular Curve Arc PC -> PT
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(1.2);
  const arcSamples = 48;
  let prevArc = toPdf({ x: r * Math.sin(-halfRad), y: r * Math.cos(-halfRad) });
  for (let i = 1; i <= arcSamples; i += 1) {
    const theta = -halfRad + (2 * halfRad * i) / arcSamples;
    const curArc = toPdf({ x: r * Math.sin(theta), y: r * Math.cos(theta) });
    doc.line(prevArc.x, prevArc.y, curArc.x, curArc.y);
    prevArc = curArc;
  }

  // Geometric dimension labels
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...NAVY);
  doc.text(
    `T = ${formatFixedClean(curve.tangentLength, 4)} m`,
    (pcPdf.x + piPdf.x) / 2 - 4,
    (pcPdf.y + piPdf.y) / 2 - 2,
    { align: 'right' }
  );
  doc.setTextColor(71, 85, 105);
  doc.text(
    `R = ${formatFixedClean(curve.radius, 4)} m`,
    (pcPdf.x + radialLeftEndPdf.x) / 2 - 4,
    (pcPdf.y + radialLeftEndPdf.y) / 2 + 1.5,
    { align: 'right' }
  );
  doc.setTextColor(51, 65, 85);
  doc.text(
    `LC = ${formatFixedClean(curve.longChord, 4)} m`,
    chordMidPdf.x,
    chordMidPdf.y + 4.8,
    { align: 'center' }
  );
  doc.setTextColor(...TEAL_DARK);
  doc.text(
    `L = ${formatFixedClean(curve.curveLength, 4)} m`,
    arcMidPdf.x + 4,
    arcMidPdf.y - 2.2,
    { align: 'left' }
  );
  if (piPdf.y < arcMidPdf.y - 6) {
    doc.setTextColor(180, 83, 9);
    doc.text(
      `E = ${formatFixedClean(curve.externalDistance, 4)}`,
      piPdf.x - 3,
      (arcMidPdf.y + piPdf.y) / 2,
      { align: 'right' }
    );
  }
  if (arcMidPdf.y < chordMidPdf.y - 6) {
    doc.setTextColor(3, 105, 161);
    doc.text(
      `M = ${formatFixedClean(curve.middleOrdinate, 4)}`,
      chordMidPdf.x - 3,
      (chordMidPdf.y + arcMidPdf.y) / 2,
      { align: 'right' }
    );
  }

  // Station nodes & labels
  if (showTrueCenter) {
    doc.setFillColor(71, 85, 105);
    doc.circle(centerPdf.x, centerPdf.y, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text('O (Center)', centerPdf.x, centerPdf.y + 4.5, { align: 'center' });
  }

  doc.setFillColor(...TEAL);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.45);
  doc.circle(pcPdf.x, pcPdf.y, 1.5, 'FD');
  doc.circle(ptPdf.x, ptPdf.y, 1.5, 'FD');

  doc.setFillColor(...NAVY);
  doc.triangle(piPdf.x, piPdf.y - 2, piPdf.x - 1.7, piPdf.y + 1.5, piPdf.x + 1.7, piPdf.y + 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...NAVY);
  doc.text('PC', pcPdf.x - 3, pcPdf.y + 1.2, { align: 'right' });
  doc.text('PT', ptPdf.x + 3, ptPdf.y + 1.2, { align: 'left' });
  doc.text(isPiClamped ? 'PI (clamped)' : 'PI', piPdf.x - 3, piPdf.y - 2.6, { align: 'right' });

  // Compact bottom legend bar inside diagram frame
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Legend: Teal Arc = L  |  Navy = Tangents T  |  Dashed = Long Chord LC  |  Amber = E  |  Blue = M',
    margin + boxW / 2,
    boxTop + boxH - 2.5,
    { align: 'center' }
  );
}

function drawSettingOutPdfDiagram(
  doc: JsPdfWithAutoTable,
  soData: SettingOutReportDiagramData,
  margin: number,
  boxTop: number,
  boxW: number,
  boxH: number
): void {
  const result = soData.result;
  const stnWorld = { x: 0, y: 0 };
  const targetWorldRaw = { x: result.deltaE, y: result.deltaN };
  const isCoincident = result.isCoincidentZeroDistance;

  const targetSpan = Math.max(result.horizontalDistance, 1);
  let refRayEndWorld: { x: number; y: number } | null = null;
  let bsWorldVisual: { x: number; y: number } | null = null;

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
  const northRayEndWorld = { x: 0, y: northRayLen };

  const bounds: Array<{ x: number; y: number }> = [stnWorld, northRayEndWorld];
  if (!isCoincident) bounds.push(targetWorldRaw);
  if (refRayEndWorld) bounds.push(refRayEndWorld);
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
  const padX = 20;
  const padY = 14;
  const scale = Math.min((boxW - padX * 2) / spanX, (boxH - padY * 2 - 8) / spanY);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const toPdf = (p: { x: number; y: number }) => ({
    x: margin + boxW / 2 + (p.x - midX) * scale,
    y: boxTop + (boxH - 6) / 2 - (p.y - midY) * scale,
  });

  // Subtle engineering background grid
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.18);
  for (let gx = margin + 12; gx < margin + boxW; gx += 12) {
    doc.line(gx, boxTop, gx, boxTop + boxH);
  }
  for (let gy = boxTop + 12; gy < boxTop + boxH; gy += 12) {
    doc.line(margin, gy, margin + boxW, gy);
  }

  // North Arrow Badge (Top Right)
  const naX = margin + boxW - 11;
  const naY = boxTop + 11;
  doc.setDrawColor(...NAVY);
  doc.setFillColor(255, 255, 255);
  doc.circle(naX, naY, 5.5, 'FD');
  doc.setLineWidth(0.55);
  doc.line(naX, naY + 3, naX, naY - 3);
  doc.setFillColor(...NAVY);
  doc.triangle(naX, naY - 4, naX - 1.4, naY - 1.2, naX + 1.4, naY - 1.2, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...NAVY);
  doc.text('N', naX, naY + 8.5, { align: 'center' });

  const stnPdf = toPdf(stnWorld);
  const targetPdf = toPdf(targetWorldRaw);
  const northEndPdf = toPdf(northRayEndWorld);
  const refEndPdf = refRayEndWorld ? toPdf(refRayEndWorld) : null;
  const bsPdf = bsWorldVisual ? toPdf(bsWorldVisual) : null;

  // Grid North 0° Ray from station
  const northTipY = Math.min(northEndPdf.y, stnPdf.y - 14);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(stnPdf.x, stnPdf.y, stnPdf.x, northTipY);
  doc.setLineDashPattern([], 0);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(100, 116, 139);
  doc.text('0° N', stnPdf.x, northTipY - 2, { align: 'center' });

  // Reference / Backsight Ray
  if (refEndPdf && result.orientationBearingDegrees !== null) {
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.6);
    doc.setLineDashPattern([2, 1.3], 0);
    doc.line(stnPdf.x, stnPdf.y, refEndPdf.x, refEndPdf.y);
    doc.setLineDashPattern([], 0);

    if (bsPdf && result.backsightPoint) {
      doc.setFillColor(71, 85, 105);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.45);
      doc.rect(bsPdf.x - 1.5, bsPdf.y - 1.5, 3, 3, 'FD');
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      doc.text(
        toWinAnsiText(`${result.backsightPoint.pointId} (BS)`),
        bsPdf.x + 3,
        bsPdf.y - 1.5
      );
    } else {
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Ref ${formatFixedClean(result.orientationBearingDegrees, 2)}°`,
        refEndPdf.x + (refEndPdf.x >= stnPdf.x ? 2.5 : -2.5),
        refEndPdf.y - 1.8,
        { align: refEndPdf.x >= stnPdf.x ? 'left' : 'right' }
      );
    }
  }

  const drawClockwisePdfArc = (
    radius: number,
    startDeg: number,
    sweepDeg: number
  ): { midX: number; midY: number } | null => {
    if (sweepDeg <= 0.25) return null;
    const steps = Math.max(12, Math.ceil((sweepDeg / 360) * 48));
    let prev = {
      x: stnPdf.x + radius * Math.sin(degToRad(startDeg)),
      y: stnPdf.y - radius * Math.cos(degToRad(startDeg)),
    };
    for (let i = 1; i <= steps; i += 1) {
      const deg = startDeg + (sweepDeg * i) / steps;
      const rad = degToRad(deg);
      const cur = {
        x: stnPdf.x + radius * Math.sin(rad),
        y: stnPdf.y - radius * Math.cos(rad),
      };
      doc.line(prev.x, prev.y, cur.x, cur.y);
      prev = cur;
    }
    const midRad = degToRad(startDeg + sweepDeg / 2);
    return {
      midX: stnPdf.x + (radius + 4.5) * Math.sin(midRad),
      midY: stnPdf.y - (radius + 4.5) * Math.cos(midRad),
    };
  };

  const targetVecLen = Math.hypot(targetPdf.x - stnPdf.x, targetPdf.y - stnPdf.y);

  // Dashed WCB arc from North
  if (!isCoincident && result.targetBearingDegrees !== null) {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.45);
    doc.setLineDashPattern([0.9, 0.9], 0);
    drawClockwisePdfArc(
      Math.min(11, Math.max(6.5, targetVecLen * 0.28)),
      0,
      result.targetBearingDegrees
    );
    doc.setLineDashPattern([], 0);
  }

  // Amber shortest horizontal turn arc
  if (
    !isCoincident &&
    result.turn !== null &&
    result.orientationBearingDegrees !== null &&
    !result.turn.isAlignedZero
  ) {
    const isShortCcw =
      result.turn.shortestTurnDirection === SettingOutTurnDirection.COUNTERCLOCKWISE;
    const startBearing = isShortCcw
      ? result.turn.targetBearingDegrees
      : result.orientationBearingDegrees;
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.7);
    const midPos = drawClockwisePdfArc(
      Math.min(17.5, Math.max(9.5, targetVecLen * 0.42)),
      startBearing,
      result.turn.shortestTurnDegrees
    );
    if (midPos) {
      const dirPrefix =
        result.turn.shortestTurnDirection === SettingOutTurnDirection.CLOCKWISE
          ? 'R '
          : result.turn.shortestTurnDirection === SettingOutTurnDirection.COUNTERCLOCKWISE
          ? 'L '
          : '';
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(180, 83, 9);
      doc.text(
        `${dirPrefix}${formatFixedClean(result.turn.shortestTurnDegrees, 2)}°`,
        midPos.midX,
        midPos.midY,
        { align: 'center' }
      );
    }
  }

  // Main Stakeout Vector or Coincident Ring
  if (!isCoincident) {
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.9);
    doc.line(stnPdf.x, stnPdf.y, targetPdf.x, targetPdf.y);

    // Mid-vector distance pill label
    const midVX = (stnPdf.x + targetPdf.x) / 2;
    const midVY = (stnPdf.y + targetPdf.y) / 2;
    const distLabel = `${formatFixedClean(result.horizontalDistance, 4)} m`;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(midVX - 15, midVY - 7.5, 30, 5.5, 1.2, 1.2, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...NAVY);
    doc.text(distLabel, midVX, midVY - 3.8, { align: 'center' });

    // Target marker (teal circle)
    doc.setFillColor(...TEAL);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.5);
    doc.circle(targetPdf.x, targetPdf.y, 1.9, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...NAVY);
    doc.text(
      toWinAnsiText(result.target.pointId),
      targetPdf.x + (targetPdf.x >= stnPdf.x ? 3 : -3),
      targetPdf.y + (targetPdf.y >= stnPdf.y ? 4.2 : -2.5),
      { align: targetPdf.x >= stnPdf.x ? 'left' : 'right' }
    );
  } else {
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.6);
    doc.setLineDashPattern([1.2, 0.9], 0);
    doc.circle(stnPdf.x, stnPdf.y, 4.5, 'S');
    doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(180, 83, 9);
    doc.text(
      toWinAnsiText(
        `Coincident (${result.station.stationId} = ${result.target.pointId} · D = 0 m)`
      ),
      stnPdf.x,
      stnPdf.y + 9.5,
      { align: 'center' }
    );
  }

  // Occupied Station marker (navy circle)
  doc.setFillColor(...NAVY);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.5);
  doc.circle(stnPdf.x, stnPdf.y, 1.9, 'FD');
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text(
    toWinAnsiText(result.station.stationId),
    stnPdf.x + (targetPdf.x >= stnPdf.x ? -3 : 3),
    stnPdf.y + 4.5,
    { align: targetPdf.x >= stnPdf.x ? 'right' : 'left' }
  );

  // Legend footer inside plot box
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    toWinAnsiText(
      `Station: ${result.station.stationId} | Target: ${result.target.pointId}${
        result.turn ? ' | Amber Arc = Shortest Turn' : ''
      } | Schematic diagram — not to scale`
    ),
    margin + boxW / 2,
    boxTop + boxH - 2.2,
    { align: 'center' }
  );
}

function drawDiagram(
  doc: JsPdfWithAutoTable,
  diagram: ReportDiagramData,
  margin: number,
  startY: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const boxW = pageWidth - margin * 2;
  const isHorizontalCurve = Boolean(diagram.horizontalCurveGeometry);
  const isLevelling = Boolean(diagram.levellingResult);
  const isSettingOut = Boolean(diagram.settingOutDiagram);
  const boxH = isHorizontalCurve ? 104 : isLevelling ? 98 : isSettingOut ? 102 : 92;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text(toWinAnsiText(diagram.title), margin, startY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...CHARCOAL);
  doc.text(toWinAnsiText(diagram.subtitle), margin, startY + 4.5);

  const boxTop = startY + 7;
  doc.setFillColor(...LIGHT_GREY);
  doc.setDrawColor(...BORDER_GREY);
  doc.setLineWidth(0.35);
  doc.rect(margin, boxTop, boxW, boxH, 'FD');

  const allPts = [
    ...diagram.unadjustedPoints,
    ...diagram.adjustedPoints,
    ...(diagram.targetControlPoint ? [diagram.targetControlPoint] : []),
  ];

  if (diagram.horizontalCurveGeometry) {
    drawHorizontalCurvePdfDiagram(doc, diagram.horizontalCurveGeometry, margin, boxTop, boxW, boxH);
  } else if (diagram.levellingResult) {
    drawLevellingProfilePdfDiagram(doc, diagram.levellingResult, margin, boxTop, boxW, boxH);
  } else if (diagram.settingOutDiagram) {
    drawSettingOutPdfDiagram(doc, diagram.settingOutDiagram, margin, boxTop, boxW, boxH);
  } else if (allPts.length >= 2) {
    const minE = Math.min(...allPts.map((p) => p.easting));
    const maxE = Math.max(...allPts.map((p) => p.easting));
    const minN = Math.min(...allPts.map((p) => p.northing));
    const maxN = Math.max(...allPts.map((p) => p.northing));

    const spanE = Math.max(maxE - minE, 1e-3);
    const spanN = Math.max(maxN - minN, 1e-3);
    const pad = 16;
    const scale = Math.min((boxW - pad * 2) / spanE, (boxH - pad * 2) / spanN); // px(mm) per metre
    const centerE = (minE + maxE) / 2;
    const centerN = (minN + maxN) / 2;

    const toPdf = (e: number, n: number) => ({
      x: margin + boxW / 2 + (e - centerE) * scale,
      y: boxTop + boxH / 2 - (n - centerN) * scale,
    });

    // Subtle coordinate grid lines
    doc.setDrawColor(225, 232, 240);
    doc.setLineWidth(0.2);
    for (let gx = margin + 15; gx < margin + boxW; gx += 15) {
      doc.line(gx, boxTop, gx, boxTop + boxH);
    }
    for (let gy = boxTop + 15; gy < boxTop + boxH; gy += 15) {
      doc.line(margin, gy, margin + boxW, gy);
    }

    // North Arrow (top-right inside plot)
    const naX = margin + boxW - 11;
    const naY = boxTop + 12;
    doc.setDrawColor(...NAVY);
    doc.setFillColor(255, 255, 255);
    doc.circle(naX, naY, 6, 'FD');
    doc.setLineWidth(0.6);
    doc.line(naX, naY + 3.5, naX, naY - 3.5);
    doc.setFillColor(...NAVY);
    doc.triangle(naX, naY - 4.5, naX - 1.5, naY - 1.5, naX + 1.5, naY - 1.5, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...NAVY);
    doc.text('N', naX, naY + 9.2, { align: 'center' });

    // Unadjusted legs (dashed grey)
    if (diagram.unadjustedPoints.length >= 2) {
      doc.setDrawColor(120, 134, 152);
      doc.setLineWidth(0.5);
      doc.setLineDashPattern([2, 1.5], 0);
      for (let i = 0; i < diagram.unadjustedPoints.length - 1; i++) {
        const p1 = toPdf(diagram.unadjustedPoints[i].easting, diagram.unadjustedPoints[i].northing);
        const p2 = toPdf(
          diagram.unadjustedPoints[i + 1].easting,
          diagram.unadjustedPoints[i + 1].northing
        );
        doc.line(p1.x, p1.y, p2.x, p2.y);
      }
      doc.setLineDashPattern([], 0);
    }

    // Linear misclosure vector if target control differs
    if (diagram.targetControlPoint && diagram.unadjustedPoints.length >= 2) {
      const lastRaw = diagram.unadjustedPoints[diagram.unadjustedPoints.length - 1];
      const pRawEnd = toPdf(lastRaw.easting, lastRaw.northing);
      const pTarget = toPdf(diagram.targetControlPoint.easting, diagram.targetControlPoint.northing);
      if (Math.hypot(pRawEnd.x - pTarget.x, pRawEnd.y - pTarget.y) > 0.3) {
        doc.setDrawColor(...ROSE);
        doc.setLineWidth(0.65);
        doc.line(pRawEnd.x, pRawEnd.y, pTarget.x, pTarget.y);
      }
    }

    // Adjusted path (solid navy) or primary path if no overlay
    const primaryPts = diagram.hasAdjustmentOverlay
      ? diagram.adjustedPoints
      : diagram.unadjustedPoints;

    if (primaryPts.length >= 2) {
      doc.setDrawColor(...NAVY);
      doc.setLineWidth(0.8);
      for (let i = 0; i < primaryPts.length - 1; i++) {
        const p1 = toPdf(primaryPts[i].easting, primaryPts[i].northing);
        const p2 = toPdf(primaryPts[i + 1].easting, primaryPts[i + 1].northing);
        doc.line(p1.x, p1.y, p2.x, p2.y);
      }

      // Station nodes and labels
      primaryPts.forEach((pt, idx) => {
        const pos = toPdf(pt.easting, pt.northing);
        if (pt.isStart) {
          doc.setFillColor(...NAVY);
        } else if (pt.isEnd) {
          doc.setFillColor(...TEAL);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.setDrawColor(...NAVY);
        doc.setLineWidth(0.5);
        doc.circle(pos.x, pos.y, pt.isStart || pt.isEnd ? 1.8 : 1.3, 'FD');

        doc.setFont('courier', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...NAVY);
        const label = toWinAnsiText(
          pt.isStart && idx === 0
            ? `${pt.station} (Start)`
            : pt.isEnd
            ? `${pt.station} (End)`
            : pt.station
        );
        doc.text(label, pos.x + 2.5, pos.y - 2);
      });
    }

    // Schematic scale bar (approx 30mm bar)
    const rawScaleMetres = 30 / scale;
    const barMetres = rawScaleMetres >= 1 ? Math.max(1, Math.round(rawScaleMetres)) : Number(rawScaleMetres.toFixed(2));
    const barMm = barMetres * scale;
    if (barMm > 5 && barMm < 70) {
      const sbX = margin + 8;
      const sbY = boxTop + boxH - 6;
      doc.setDrawColor(...NAVY);
      doc.setLineWidth(0.7);
      doc.line(sbX, sbY, sbX + barMm, sbY);
      doc.line(sbX, sbY - 1.5, sbX, sbY + 1.5);
      doc.line(sbX + barMm, sbY - 1.5, sbX + barMm, sbY + 1.5);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...CHARCOAL);
      doc.text(toWinAnsiText(`Schematic Bar ~ ${formatFixedClean(barMetres, 2)} m`), sbX, sbY - 2.5);
    }
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(toWinAnsiText(diagram.disclaimer), margin, boxTop + boxH + 4.5);

  return boxTop + boxH + 10;
}

function renderReportTable(
  doc: JsPdfWithAutoTable,
  table: ReportTable,
  margin: number,
  currentY: number,
  forceLandscape: boolean
): number {
  let y = currentY;
  if (forceLandscape) {
    doc.addPage('a4', 'landscape');
    y = 24;
  } else {
    y = ensureSpace(doc, y, 36);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(toWinAnsiText(table.caption), margin, y);

  autoTable(doc, {
    startY: y + 3,
    margin: { left: margin, right: margin, top: 22, bottom: 18 },
    head: [table.columns.map(toWinAnsiText)],
    body: table.rows.map((row) => row.map(toWinAnsiText)),
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      fontSize: forceLandscape ? 7.5 : 8,
      cellPadding: 2.2,
      textColor: CHARCOAL,
      lineColor: BORDER_GREY,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: forceLandscape ? 7.5 : 8,
    },
    alternateRowStyles: {
      fillColor: LIGHT_GREY,
    },
    didParseCell: (data) => {
      // Align numeric columns cleanly using monospace-friendly right alignment where applicable
      if (data.section === 'body' && data.column.index > 0) {
        const raw = String(data.cell.raw ?? '');
        if (/^[+-]?\d+(\.\d+)?$/.test(raw.trim())) {
          data.cell.styles.halign = 'right';
          data.cell.styles.font = 'courier';
        }
      }
    },
  });

  return (doc.lastAutoTable?.finalY ?? y + 24) + 8;
}

export function generateSurveyReportPdfBytes(report: GeneratedSurveyReport): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as JsPdfWithAutoTable;

  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // =========================================================================
  // SECTION A: COVER PAGE (Page 1 - A4 Portrait)
  // =========================================================================
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 62, 'F');
  doc.setFillColor(...TEAL);
  doc.rect(0, 62, pageWidth, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(255, 255, 255);
  doc.text('COORDOVA', margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(32, 184, 154);
  doc.text('Precision in Every Coordinate.', margin, 35);

  doc.setFontSize(9.5);
  doc.setTextColor(220, 230, 240);
  doc.text(toWinAnsiText(reportTypeLabel(report.reportType)), margin, 48);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...NAVY);
  const titleLines = doc.splitTextToSize(toWinAnsiText(report.reportTitle), pageWidth - margin * 2);
  doc.text(titleLines, margin, 84);

  const coverMetaStartY = 84 + titleLines.length * 8 + 8;
  autoTable(doc, {
    startY: coverMetaStartY,
    margin: { left: margin, right: margin },
    theme: 'plain',
    styles: {
      fontSize: 9.5,
      cellPadding: 3,
      textColor: CHARCOAL,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, cellWidth: 58 },
      1: { cellWidth: pageWidth - margin * 2 - 58 },
    },
    body: [
      ['Project Title', toWinAnsiText(report.metadata.projectTitle ?? 'Not specified')],
      ['Survey Location', toWinAnsiText(report.metadata.surveyLocation ?? 'Not specified')],
      ['State & Country', toWinAnsiText(report.metadata.stateAndCountry ?? 'Not specified')],
      ['Prepared By', toWinAnsiText(report.metadata.surveyorOrStudentName ?? 'Not specified')],
      ['Institution / Company', toWinAnsiText(report.metadata.institutionOrCompany ?? 'Not specified')],
      ['Client / Organization', toWinAnsiText(report.metadata.clientOrOrganization ?? 'Not specified')],
      ['Survey Date', toWinAnsiText(report.metadata.surveyDate ?? 'Not specified')],
      ['Report Generation Date', toWinAnsiText(report.metadata.reportPreparationDate)],
      ['Coordinate Reference System', toWinAnsiText(report.metadata.coordinateReferenceSystem ?? 'Not specified')],
      ['Measurement Units', toWinAnsiText(report.metadata.units)],
    ],
  });

  const traceStartY = (doc.lastAutoTable?.finalY ?? 180) + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text('Source Computation Traceability', margin, traceStartY);

  autoTable(doc, {
    startY: traceStartY + 3,
    margin: { left: margin, right: margin },
    head: [['Module Type', 'Computation Title', 'Source ID', 'Timestamp']],
    body: report.sourceTraceability.map((s) => [
      toWinAnsiText(s.computationType),
      toWinAnsiText(s.title),
      toWinAnsiText(s.computationId),
      toWinAnsiText(s.createdAt.slice(0, 19).replace('T', ' ')),
    ]),
    styles: { fontSize: 8, cellPadding: 2.2, textColor: CHARCOAL },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255] },
  });

  // =========================================================================
  // SECTION B & C: PROJECT INFORMATION & METHODOLOGY (Page 2+)
  // =========================================================================
  doc.addPage('a4', 'portrait');
  let y = 24;

  y = drawSectionHeading(doc, 'B', 'Project Information', y, margin, pageWidth);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Note: Project metadata below reflects user-entered values only; missing optional fields are marked Not specified.',
    margin,
    y
  );
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 22, bottom: 18 },
    head: [['Metadata Field', 'Value']],
    body: report.metadataRows.map((m) => [toWinAnsiText(m.field), toWinAnsiText(m.value)]),
    showHead: 'everyPage',
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: CHARCOAL },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: LIGHT_GREY },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 64 } },
  });
  y = (doc.lastAutoTable?.finalY ?? y + 40) + 10;

  y = ensureSpace(doc, y, 42);
  y = drawSectionHeading(doc, 'C', 'Computation Methodology', y, margin, pageWidth);
  report.methodologyItems.forEach((item) => {
    const cleanDetail = toWinAnsiText(item.detail);
    const lines = doc.splitTextToSize(cleanDetail, pageWidth - margin * 2);
    y = ensureSpace(doc, y, 10 + lines.length * 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(toWinAnsiText(item.title), margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...CHARCOAL);
    doc.text(lines, margin, y);
    y += lines.length * 4.2 + 4;
  });

  // =========================================================================
  // SECTION D: ORIGINAL SURVEY OBSERVATIONS
  // =========================================================================
  if (report.observationTables.length > 0) {
    y = ensureSpace(doc, y, 40);
    y = drawSectionHeading(doc, 'D', 'Original Survey Observations', y, margin, pageWidth);
    report.observationTables.forEach((t) => {
      y = renderReportTable(doc, t, margin, y, t.landscapeRecommended);
    });
  }

  // Ensure back on portrait for E if last table switched to landscape
  const curOrientation =
    doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight() ? 'landscape' : 'portrait';
  if (curOrientation === 'landscape') {
    doc.addPage('a4', 'portrait');
    y = 24;
  }

  // =========================================================================
  // SECTION E: COMPUTATION RESULTS
  // =========================================================================
  if (report.resultTables.length > 0) {
    y = ensureSpace(doc, y, 40);
    y = drawSectionHeading(
      doc,
      'E',
      'Computation Results (Unadjusted / Direct)',
      y,
      margin,
      doc.internal.pageSize.getWidth()
    );
    report.resultTables.forEach((t) => {
      y = renderReportTable(doc, t, margin, y, t.landscapeRecommended);
    });
  }

  // =========================================================================
  // SECTION F: TRAVERSE ADJUSTMENT RESULTS
  // =========================================================================
  if (report.adjustmentSummaryMetrics.length > 0 || report.adjustmentTables.length > 0) {
    if (doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight()) {
      doc.addPage('a4', 'portrait');
      y = 24;
    } else {
      y = ensureSpace(doc, y, 46);
    }
    const hasLevDiag = report.diagrams.some((d) => Boolean(d.levellingResult));
    const hasSoDiag = report.diagrams.some((d) => Boolean(d.settingOutDiagram));
    const sectionFTitle =
      report.reportType === ReportType.LEVELLING
        ? 'Levelling Checks & Adjustment'
        : report.reportType === ReportType.SETTING_OUT
        ? 'Field Stakeout Guidance'
        : hasLevDiag && hasSoDiag
        ? 'Adjustment, Closure & Field Guidance'
        : hasLevDiag
        ? 'Adjustment & Closure Results'
        : hasSoDiag
        ? 'Adjustment & Field Stakeout Guidance'
        : 'Traverse Adjustment Results';
    y = drawSectionHeading(
      doc,
      'F',
      sectionFTitle,
      y,
      margin,
      doc.internal.pageSize.getWidth()
    );

    if (report.adjustmentSummaryMetrics.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, top: 22, bottom: 18 },
        head: [['Adjustment / Check Metric', 'Computed Value']],
        body: report.adjustmentSummaryMetrics.map((m) => [
          toWinAnsiText(m.label),
          toWinAnsiText(m.value),
        ]),
        showHead: 'everyPage',
        theme: 'grid',
        styles: { fontSize: 8.5, cellPadding: 2.4, textColor: CHARCOAL },
        headStyles: { fillColor: TEAL_DARK, textColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: LIGHT_GREY },
      });
      y = (doc.lastAutoTable?.finalY ?? y + 30) + 8;
    }

    report.adjustmentTables.forEach((t) => {
      y = renderReportTable(doc, t, margin, y, t.landscapeRecommended);
    });
  }

  // =========================================================================
  // SECTION G: SURVEY / CURVE GEOMETRY / LEVELLING PROFILE / SETTING-OUT DIAGRAM
  // =========================================================================
  if (report.diagrams.length > 0) {
    doc.addPage('a4', 'portrait');
    y = 24;
    const hasCurve = report.diagrams.some((d) => Boolean(d.horizontalCurveGeometry));
    const hasLevelling = report.diagrams.some((d) => Boolean(d.levellingResult));
    const hasSettingOut = report.diagrams.some((d) => Boolean(d.settingOutDiagram));
    const sectionGTitle =
      report.reportType === ReportType.HORIZONTAL_CURVE
        ? 'Horizontal Curve Geometry Diagram'
        : report.reportType === ReportType.LEVELLING
        ? 'Longitudinal Levelling Profile'
        : report.reportType === ReportType.SETTING_OUT
        ? 'Setting-Out Schematic Diagram'
        : hasSettingOut
        ? 'Survey & Setting-Out Diagrams'
        : hasCurve && hasLevelling
        ? 'Survey, Curve & Levelling Profile Diagrams'
        : hasCurve
        ? 'Survey & Curve Geometry Diagrams'
        : hasLevelling
        ? 'Survey & Levelling Profile Diagrams'
        : 'Traverse Diagram & Closure Geometry';
    y = drawSectionHeading(
      doc,
      'G',
      sectionGTitle,
      y,
      margin,
      doc.internal.pageSize.getWidth()
    );
    report.diagrams.forEach((diag, idx) => {
      const neededHeight = diag.horizontalCurveGeometry
        ? 124
        : diag.settingOutDiagram
        ? 122
        : diag.levellingResult
        ? 118
        : 112;
      if (idx > 0 && y + neededHeight > pageHeight - 20) {
        doc.addPage('a4', 'portrait');
        y = 24;
      }
      y = drawDiagram(doc, diag, margin, y);
    });
  }

  // =========================================================================
  // SECTION H: CONCLUSION AND REMARKS
  // =========================================================================
  if (doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight()) {
    doc.addPage('a4', 'portrait');
    y = 24;
  } else {
    y = ensureSpace(doc, y, 48);
  }
  const curW = doc.internal.pageSize.getWidth();
  y = drawSectionHeading(doc, 'H', 'Conclusion and Remarks', y, margin, curW);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('Factual Computation Summary', margin, y);
  y += 5;

  report.factualSummaryPoints.forEach((pt) => {
    const lines = doc.splitTextToSize(toWinAnsiText(`• ${pt}`), curW - margin * 2);
    y = ensureSpace(doc, y, lines.length * 4.5 + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...CHARCOAL);
    doc.text(lines, margin, y);
    y += lines.length * 4.2 + 2.5;
  });

  if (report.warnings.length > 0) {
    y = ensureSpace(doc, y, 18);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...ROSE);
    doc.text('Data Integrity Notices & Warnings', margin, y);
    y += 5;
    report.warnings.forEach((w) => {
      const lines = doc.splitTextToSize(toWinAnsiText(`! ${w}`), curW - margin * 2);
      y = ensureSpace(doc, y, lines.length * 4.5 + 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(...ROSE);
      doc.text(lines, margin, y);
      y += lines.length * 4.2 + 2;
    });
  }

  y = ensureSpace(doc, y, 22);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('User Remarks & Field Observations', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...CHARCOAL);
  const remarkText =
    report.metadata.remarks && report.metadata.remarks.trim().length > 0
      ? report.metadata.remarks
      : 'No user remarks entered.';
  const remarkLines = doc.splitTextToSize(toWinAnsiText(remarkText), curW - margin * 2);
  doc.text(remarkLines, margin, y);

  // =========================================================================
  // GLOBAL HEADERS & FOOTERS + PAGE NUMBERING ON EVERY PAGE
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();

    if (p > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...NAVY);
      doc.text('COORDOVA · Precision in Every Coordinate.', margin, 11);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(toWinAnsiText(report.reportTitle), pw - margin, 11, { align: 'right' });
      doc.setDrawColor(...BORDER_GREY);
      doc.setLineWidth(0.3);
      doc.line(margin, 14, pw - margin, 14);
    }

    doc.setDrawColor(...BORDER_GREY);
    doc.setLineWidth(0.3);
    doc.line(margin, ph - 13, pw - margin, ph - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      toWinAnsiText(`Generated ${report.metadata.reportPreparationDate} · Offline Computation Record`),
      margin,
      ph - 8.5
    );
    doc.setFont('courier', 'bold');
    doc.text(`Page ${p} of ${totalPages}`, pw - margin, ph - 8.5, { align: 'right' });
  }

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}
