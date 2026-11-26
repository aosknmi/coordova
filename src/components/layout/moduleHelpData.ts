import { ModuleHelpItem } from './ModuleShell.tsx';

export const MODULE_HELP_DATA: Record<number, ModuleHelpItem[]> = {
  1: [
    {
      label: 'Departure & Latitude',
      formula: 'ΔE = D × sin(WCB)    |    ΔN = D × cos(WCB)',
      detail:
        'Whole Circle Bearing (WCB) is measured clockwise from North (0°–360°). Angles are converted to radians before trigonometric evaluation.',
    },
    {
      label: 'Target Station Coordinates',
      formula: 'E_target = E_start + ΔE    |    N_target = N_start + ΔN',
      detail:
        'If Quadrantal Bearing (QB) is entered (0°–90°), it is first converted to WCB according to NE, SE, SW, or NW quadrant.',
    },
  ],
  2: [
    {
      label: 'WCB ↔ Quadrantal Bearing',
      formula: 'NE: θ   |   SE: 180° − θ   |   SW: θ − 180°   |   NW: 360° − θ',
      detail:
        'Quadrantal bearings always lie in [0°, 90°] measured East or West from North or South.',
    },
    {
      label: 'DMS ↔ Decimal & Normalization',
      formula: 'DD = ±(|D| + M/60 + S/3600)    |    WCB_norm = ((θ mod 360) + 360) mod 360',
      detail:
        'Minutes must be 0–59 and seconds 0–59.9999. Normalization wraps negative or >360° bearings onto [0°, 360°).',
    },
  ],
  3: [
    {
      label: 'Inverse Join (Distance)',
      formula: 'ΔE = E_B − E_A    |    ΔN = N_B − N_A    |    D = √(ΔE² + ΔN²)',
      detail:
        'Evaluated with Math.hypot(ΔE, ΔN) to avoid intermediate floating-point overflow on large grid coordinates.',
    },
    {
      label: 'Azimuth / Bearing (Point A → B)',
      formula: 'WCB = (atan2(ΔE, ΔN) × 180 / π + 360) mod 360',
      detail:
        'Clockwise from North; yields exact 0°, 90°, 180°, and 270° along cardinal grid axes.',
    },
  ],
  4: [
    {
      label: 'Sequential Propagation',
      formula: 'E_k = E_{k-1} + D_k sin(WCB_k)    |    N_k = N_{k-1} + D_k cos(WCB_k)',
      detail:
        'Each station coordinate becomes the starting coordinate for the next leg. All legs are converted to metres internally.',
    },
    {
      label: 'Closing Misclosure Diagnostic',
      formula: 'e = √((E_end − E_start)² + (N_end − N_start)²)',
      detail:
        'When the final station name matches the starting station, closing misclosure is reported for quality checking before Module 5 adjustment.',
    },
  ],
  5: [
    {
      label: 'Stage 1 — Angular Misclosure',
      formula: 'Closed: (n − 2)×180° (int) or (n + 2)×180° (ext)',
      detail:
        'Applied only when observed horizontal angles (and opening/closing azimuths for link traverses) are provided. Corrections are distributed equally or by 1/weight.',
    },
    {
      label: 'Stage 2 — Bowditch & Transit Rules',
      formula: 'Bowditch: c_i = −Misclosure × (L_i / ΣL)    |    Transit: cE_i = −eE × (|ΔE_i| / Σ|ΔE|)',
      detail:
        'Bowditch assumes equal angular and linear precision; Transit prioritizes angular precision when coordinates are aligned with cardinal axes.',
    },
  ],
  7: [
    {
      label: 'Exact International Definitions',
      formula: '1 ft = 0.3048 m   |   1 in = 25.4 mm   |   1 ha = 10,000 m²   |   1 ac = 4046.8564224 m²',
      detail:
        'All linear and area conversions pass through SI base units (metres / m²) using exact IEEE-754 double-precision constants.',
    },
    {
      label: 'Signed Angles vs Bearings',
      formula: '2π rad = 360° = 400 gon',
      detail:
        'Signed angles preserve negative signs (e.g., deflection angles or southern latitudes), while normalized bearings map onto [0°, 360°).',
    },
  ],
  9: [
    {
      label: '2D Helmert & Affine Models',
      formula: 'Helmert: E′ = a0 + a·u − b·v,  N′ = b0 + b·u + a·v   |   Affine: 6 independent parameters',
      detail:
        'Coordinates are centroid-shifted (u = E − Ē, v = N − N̄) before forming normal equations to preserve numerical conditioning on UTM grids.',
    },
    {
      label: 'Residuals & Planar RMSE',
      formula: 'v = Target − Computed    |    RMSE = √(Σ(vE² + vN²) / n)',
      detail:
        'Helmert requires ≥ 2 control points (DoF = 2n − 4); Affine requires ≥ 3 non-collinear control points (DoF = 2n − 6).',
    },
  ],
  10: [
    {
      label: 'Coordinate (Shoelace) Method',
      formula: '2A = Σ (u_i · v_{i+1} − u_{i+1} · v_i),   u = E − Ē,  v = N − N̄',
      detail:
        'Automatically closes the last vertex back to Vertex 1. Mean-origin shifting eliminates precision loss on 6–7 digit UTM coordinates.',
    },
    {
      label: 'Orientation & Topology Audit',
      formula: 'Signed Area > 0 ⇒ Anticlockwise (CCW)   |   Signed Area < 0 ⇒ Clockwise (CW)',
      detail:
        'Every non-adjacent boundary segment pair is checked for crossings, collinear overlaps, or vertex-on-edge contacts.',
    },
  ],
  11: [
    {
      label: 'Simple Circular Curve Elements',
      formula: 'T = R·tan(Δ/2)   |   L = π·R·Δ/180   |   LC = 2R·sin(Δ/2)',
      detail:
        'Radius R > 0 and intersection angle 0° < Δ < 180°. External distance E = R[sec(Δ/2) − 1] and Middle ordinate M = R[1 − cos(Δ/2)].',
    },
    {
      label: 'Station Chainage Relationships',
      formula: 'PC = PI − T   |   PT = PC + L   |   (PI + T) − PT = 2T − L',
      detail:
        'Curve path L between PC and PT is shorter than the two tangent legs 2T by the tangent excess (2T − L).',
    },
  ],
  12: [
    {
      label: 'Height of Instrument (HI) & Rise/Fall',
      formula: 'HI = RL_BM + BS,  RL = HI − IS/FS   |   Rise/Fall = Prev − Curr',
      detail:
        'At turning points, Reduced Level is computed from the previous setup FS and carried forward as the anchor for the next setup BS.',
    },
    {
      label: 'Arithmetic Checks & Closing Adjustment',
      formula: 'ΣBS − ΣFS = ΣRise − ΣFall = RL_last − RL_first   |   Error = Computed − Known',
      detail:
        'Adjustments (Proportional Distance or Equal Station) require a closed run with a known closing RL. Misclosure compliance is evaluated only when an allowable specification is supplied.',
    },
  ],
  13: [
    {
      label: 'Horizontal Stakeout (Inverse & Polar)',
      formula: 'D = hypot(ΔE, ΔN),  WCB = atan2(ΔE, ΔN)   |   E_t = E_s + D·sin(WCB),  N_t = N_s + D·cos(WCB)',
      detail:
        'Horizontal distance and Whole Circle Bearing (clockwise from North) are computed in IEEE-754 Double precision. Point elevations do not alter horizontal stakeout geometry.',
    },
    {
      label: 'Instrument Turn Angle & Orientation',
      formula: 'Turn_CW = (WCB_target − WCB_orientation) mod 360°   |   Turn_CCW = (360° − Turn_CW) mod 360°',
      detail:
        'Horizontal turn angles are computed only when a reference orientation bearing or backsight control point is explicitly supplied. Zero degrees is never assumed.',
    },
  ],
};
