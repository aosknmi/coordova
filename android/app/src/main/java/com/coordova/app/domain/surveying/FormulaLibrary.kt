package com.coordova.app.domain.surveying

enum class FormulaCategory(
    val title: String,
    val shortTitle: String,
    val description: String
) {
    BASIC_SURVEYING(
        title = "1. Basic Surveying",
        shortTitle = "Basic Surveying",
        description = "Plan scale ratios, measurement dispersion, standard error, and linear precision."
    ),
    CHAIN_DISTANCE(
        title = "2. Chain and Distance Measurement",
        shortTitle = "Chain & Distance",
        description = "Slope reductions and systematic steel-tape corrections (temperature, standardization)."
    ),
    BEARINGS_ANGLES(
        title = "3. Bearings and Angles",
        shortTitle = "Bearings & Angles",
        description = "Forward/back azimuths, WCB to QB quadrantal conversions, and DMS notation."
    ),
    COORDINATE_COMPUTATION(
        title = "4. Coordinate Computation",
        shortTitle = "Coordinates",
        description = "Forward rectangular coordinates (Lat/Dep) and inverse joins between stations."
    ),
    TRAVERSE_COMPUTATION(
        title = "5. Traverse Computation",
        shortTitle = "Traverse Comp.",
        description = "Polygon interior angle sums, azimuth propagation, and total linear misclosure."
    ),
    TRAVERSE_ADJUSTMENT(
        title = "6. Traverse Adjustment",
        shortTitle = "Traverse Adj.",
        description = "Bowditch (Compass), Transit, and inverse-weight angular balancing rules."
    ),
    LEVELLING(
        title = "7. Levelling",
        shortTitle = "Levelling",
        description = "Height of Instrument, Rise & Fall, Earth curvature/refraction, and reciprocal levelling."
    ),
    AREA_COMPUTATION(
        title = "8. Area Computation",
        shortTitle = "Area Comp.",
        description = "Coordinate (Shoelace) area, Trapezoidal Rule, and Simpson's 1/3 Rule."
    ),
    CURVES_SETTING_OUT(
        title = "9. Curves and Setting-Out",
        shortTitle = "Curves & Setting-Out",
        description = "Simple circular curve geometry and Rankine's tangential deflection angles."
    ),
    GEODESY_COORDINATE_SYSTEMS(
        title = "10. Geodesy and Coordinate Systems",
        shortTitle = "Geodesy & CRS",
        description = "Ellipsoidal meridian/prime-vertical radii of curvature and combined projection scale factor."
    ),
    PHOTOGRAMMETRY_GIS(
        title = "11. Photogrammetry and GIS Fundamentals",
        shortTitle = "Photogrammetry & GIS",
        description = "Vertical aerial photo scale, Ground Sample Distance (GSD), and radial relief displacement."
    )
}

enum class RelatedModule(val buttonLabel: String) {
    COORDINATE("Open Module 1: Coordinate Calculator"),
    BEARING("Open Module 2: Bearing Calculator"),
    DISTANCE("Open Module 3: Distance Calculator"),
    TRAVERSE("Open Module 4: Traverse Computation"),
    ADJUSTMENT("Open Module 5: Traverse Adjustment"),
    REPORTS("Open Module 6: Survey Reports"),
    CONVERTER("Open Module 7: Unit Converter")
}

data class FormulaVariable(
    val symbol: String,
    val name: String,
    val definition: String,
    val units: String
)

data class WorkedFormulaExample(
    val scenario: String,
    val steps: List<String>,
    val finalResult: String
)

data class SurveyFormula(
    val id: String,
    val title: String,
    val category: FormulaCategory,
    val expression: String,
    val variables: List<FormulaVariable>,
    val units: String,
    val whenToUse: String,
    val workedExample: WorkedFormulaExample,
    val assumptionsAndLimitations: String,
    val relatedModule: RelatedModule? = null,
    val keywords: List<String>
)

object FormulaLibrary {

    const val MAX_RECENT = 10

    val formulas: List<SurveyFormula> = listOf(
        // 1. Basic Surveying
        SurveyFormula(
            id = "basic-scale",
            title = "Map / Plan Representative Scale",
            category = FormulaCategory.BASIC_SURVEYING,
            expression = "D_map = D_ground / M    and    1 / M = D_map / D_ground",
            variables = listOf(
                FormulaVariable("D_map", "Plan Distance", "Distance measured on the map or drawing", "m (or mm)"),
                FormulaVariable("D_ground", "Ground Distance", "Corresponding horizontal distance on the ground", "m"),
                FormulaVariable("M", "Scale Denominator", "Representative fraction denominator (e.g., 2500 for 1:2500)", "Dimensionless")
            ),
            units = "Consistent linear units on both sides (typically converted to mm on plan and m on ground).",
            whenToUse = "Converting field horizontal distances to plotting lengths or scaling horizontal dimensions off an existing engineering plan.",
            workedExample = WorkedFormulaExample(
                scenario = "A boundary measures D_ground = 125.000 m horizontally. Find its length on a 1 : 2,500 survey plan.",
                steps = listOf(
                    "Divide horizontal ground length by M: D_map = 125.000 / 2500 = 0.0500 m.",
                    "Convert metres to millimetres: 0.0500 m × 1000 mm/m = 50.00 mm."
                ),
                finalResult = "D_map = 0.0500 m (50.00 mm)"
            ),
            assumptionsAndLimitations = "Applies strictly to horizontal distances on planar maps with negligible local scale distortion. Does not account for paper shrinkage.",
            relatedModule = RelatedModule.CONVERTER,
            keywords = listOf("scale", "representative fraction", "plan", "map", "denominator")
        ),
        SurveyFormula(
            id = "basic-std-dev",
            title = "Sample Standard Deviation & Standard Error of the Mean",
            category = FormulaCategory.BASIC_SURVEYING,
            expression = "s = √( Σ(v_i²) / (n − 1) )    and    σ_x̄ = s / √n",
            variables = listOf(
                FormulaVariable("v_i", "Residual", "Deviation of observation i from the sample mean (x_i − x̄)", "Same as measurement"),
                FormulaVariable("n", "Sample Count", "Total number of repeated independent observations (n ≥ 2)", "Count"),
                FormulaVariable("s", "Sample Standard Deviation", "Precision indicator for a single observation", "Same as measurement"),
                FormulaVariable("σ_x̄", "Standard Error of Mean", "Estimated uncertainty of the arithmetic mean x̄", "Same as measurement")
            ),
            units = "Linear units (m, mm) for distances or angular units (degrees, arcseconds) for directions.",
            whenToUse = "Evaluating precision of repeated EDM distance sets, multiple rounds of horizontal angles, or benchmark elevation sets.",
            workedExample = WorkedFormulaExample(
                scenario = "Four EDM baseline readings: 100.010, 100.014, 100.012, 100.016 m.",
                steps = listOf(
                    "Mean: x̄ = (100.010 + 100.014 + 100.012 + 100.016) / 4 = 100.013 m.",
                    "Residuals v_i = [-0.003, +0.001, -0.001, +0.003] m.",
                    "Sum of squared residuals: Σv_i² = 9e-6 + 1e-6 + 1e-6 + 9e-6 = 2.0 × 10⁻⁵ m².",
                    "Sample std. dev.: s = √(2.0 × 10⁻⁵ / (4 − 1)) = 0.002582 m (2.58 mm).",
                    "Standard error of mean: σ_x̄ = 0.002582 / √4 = 0.001291 m (1.29 mm)."
                ),
                finalResult = "s = ±2.58 mm, σ_x̄ = ±1.29 mm"
            ),
            assumptionsAndLimitations = "Assumes independent normally distributed random errors after systematic corrections and blunder removal.",
            keywords = listOf("precision", "standard deviation", "standard error", "residuals", "statistics")
        ),
        SurveyFormula(
            id = "basic-precision",
            title = "Relative Linear Precision Ratio",
            category = FormulaCategory.BASIC_SURVEYING,
            expression = "Relative Precision = 1 : ( P / e )    where    e = √( f_N² + f_E² )",
            variables = listOf(
                FormulaVariable("P", "Traverse Perimeter / Length", "Total horizontal distance of the traverse", "m"),
                FormulaVariable("f_N, f_E", "Northing & Easting Misclosures", "Closing errors in Latitude and Departure", "m"),
                FormulaVariable("e", "Linear Misclosure", "Resultant Euclidean closing error", "m")
            ),
            units = "P, f_N, f_E, and e must all share the same length unit (metres). Ratio is dimensionless.",
            whenToUse = "Grading traverse closure accuracy against project control specifications (e.g., 1 : 10,000 or 1 : 20,000).",
            workedExample = WorkedFormulaExample(
                scenario = "A closed traverse of perimeter P = 600.000 m closes with resultant error e = 0.040 m.",
                steps = listOf(
                    "Compute ratio denominator: P / e = 600.000 / 0.040 = 15,000.",
                    "Express as unit-numerator ratio 1 : D."
                ),
                finalResult = "Relative Precision = 1 : 15,000"
            ),
            assumptionsAndLimitations = "Undefined when e = 0 (exact zero misclosure); a high ratio does not detect systematic scale errors across an entire loop.",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("relative precision", "closure ratio", "misclosure", "accuracy class")
        ),

        // 2. Chain and Distance Measurement
        SurveyFormula(
            id = "chain-slope-angle",
            title = "Slope Distance to Horizontal Reduction (Slope Angle)",
            category = FormulaCategory.CHAIN_DISTANCE,
            expression = "D_H = D_S × cos(α)    and    Δh = D_S × sin(α)",
            variables = listOf(
                FormulaVariable("D_H", "Horizontal Distance", "Reduced planar distance between points", "m"),
                FormulaVariable("D_S", "Slope Distance", "Inclined EDM or taped distance along line of sight", "m"),
                FormulaVariable("α", "Vertical Slope Angle", "Angle above (+) or below (−) the horizontal plane", "Degrees or Radians"),
                FormulaVariable("Δh", "Vertical Height Difference", "Trigonometric elevation component", "m")
            ),
            units = "D_H, D_S, Δh in metres (or consistent linear unit).",
            whenToUse = "Reducing inclined total station, clinometer, or tape measurements to horizontal coordinates.",
            workedExample = WorkedFormulaExample(
                scenario = "Slope distance D_S = 150.000 m measured at vertical angle α = +10° 00' 00\".",
                steps = listOf(
                    "Convert α to radians or evaluate cos(10°) = 0.984807753.",
                    "D_H = 150.000 × 0.984807753 = 147.7212 m.",
                    "Δh = 150.000 × sin(10°) = 150.000 × 0.173648178 = +26.0472 m."
                ),
                finalResult = "D_H = 147.7212 m (Δh = +26.0472 m)"
            ),
            assumptionsAndLimitations = "If zenith angle z (measured from vertical) is observed instead of slope angle α, use D_H = D_S × sin(z). Assumes negligible curvature/refraction over short-to-medium shots.",
            relatedModule = RelatedModule.CONVERTER,
            keywords = listOf("slope distance", "horizontal reduction", "zenith", "cosine", "chain")
        ),
        SurveyFormula(
            id = "chain-slope-dh",
            title = "Slope Reduction from Elevation Difference",
            category = FormulaCategory.CHAIN_DISTANCE,
            expression = "D_H = √( D_S² − Δh² )",
            variables = listOf(
                FormulaVariable("D_H", "Horizontal Distance", "Reduced horizontal length", "m"),
                FormulaVariable("D_S", "Slope Distance", "Measured straight inclined length", "m"),
                FormulaVariable("Δh", "Elevation Difference", "Difference in elevation between endpoints", "m")
            ),
            units = "D_H, D_S, Δh all in identical linear units (m).",
            whenToUse = "Reducing taped slope lengths when station elevations are known from differential levelling rather than a vertical circle reading.",
            workedExample = WorkedFormulaExample(
                scenario = "Measured slope distance D_S = 100.000 m with elevation difference Δh = 6.000 m.",
                steps = listOf(
                    "D_S² = 100.000² = 10,000.000 m².",
                    "Δh² = 6.000² = 36.000 m².",
                    "D_H = √(10,000 − 36) = √9,964 = 99.8198 m."
                ),
                finalResult = "D_H = 99.8198 m"
            ),
            assumptionsAndLimitations = "Exact Pythagorean identity requiring |Δh| ≤ D_S. Avoid the approximation D_H ≈ D_S − Δh²/(2 D_S) on steep slopes because it underestimates higher-order terms.",
            keywords = listOf("pythagorean", "elevation difference", "slope correction", "taping")
        ),
        SurveyFormula(
            id = "chain-temperature",
            title = "Steel Tape Temperature Correction",
            category = FormulaCategory.CHAIN_DISTANCE,
            expression = "C_t = α × L × ( T_m − T_0 )",
            variables = listOf(
                FormulaVariable("C_t", "Temperature Correction", "Correction added algebraically to measured distance", "m"),
                FormulaVariable("α", "Thermal Expansion Coefficient", "Approx. 1.15 × 10⁻⁵ °C⁻¹ for carbon steel tape", "°C⁻¹"),
                FormulaVariable("L", "Measured Length", "Nominal length measured with tape", "m"),
                FormulaVariable("T_m", "Field Temperature", "Observed ambient/tape temperature during measurement", "°C"),
                FormulaVariable("T_0", "Standardization Temperature", "Calibration temperature of the tape (typically 20 °C)", "°C")
            ),
            units = "C_t and L in metres; T_m, T_0 in °C.",
            whenToUse = "Applying systematic thermal expansion corrections to precision steel-band taping.",
            workedExample = WorkedFormulaExample(
                scenario = "L = 100.000 m measured at T_m = 35 °C with a steel tape calibrated at T_0 = 20 °C (α = 1.15 × 10⁻⁵ /°C).",
                steps = listOf(
                    "ΔT = T_m − T_0 = 35 − 20 = +15 °C.",
                    "C_t = 1.15 × 10⁻⁵ × 100.000 × 15 = +0.01725 m.",
                    "Corrected length: L_corr = 100.000 + 0.01725 = 100.0173 m."
                ),
                finalResult = "C_t = +0.01725 m (+17.25 mm)"
            ),
            assumptionsAndLimitations = "Assumes uniform tape temperature along the entire span and linear thermal expansion; Invar tapes have much smaller α (~1 × 10⁻⁶ /°C).",
            keywords = listOf("temperature correction", "steel tape", "thermal expansion", "systematic error")
        ),
        SurveyFormula(
            id = "chain-standardization",
            title = "Tape Standardization (Absolute Length) Correction",
            category = FormulaCategory.CHAIN_DISTANCE,
            expression = "C_L = L × ( ( l′ − l ) / l )",
            variables = listOf(
                FormulaVariable("C_L", "Standardization Correction", "Correction added algebraically to measured length", "m"),
                FormulaVariable("L", "Measured Length", "Recorded total distance using the tape", "m"),
                FormulaVariable("l′", "Actual Calibrated Tape Length", "True distance between 0 and l graduations", "m"),
                FormulaVariable("l", "Nominal Tape Length", "Designated length of tape (e.g., 30 m or 50 m)", "m")
            ),
            units = "C_L, L, l′, and l in metres.",
            whenToUse = "Correcting distances measured with a tape whose true calibrated length differs from its nominal graduated length.",
            workedExample = WorkedFormulaExample(
                scenario = "A nominal 30.000 m tape calibrates at l′ = 30.006 m. A baseline measures L = 150.000 m.",
                steps = listOf(
                    "Error per tape length: l′ − l = 30.006 − 30.000 = +0.006 m.",
                    "C_L = 150.000 × (0.006 / 30.000) = 150.000 × 0.0002 = +0.0300 m.",
                    "Corrected distance: 150.000 + 0.0300 = 150.0300 m."
                ),
                finalResult = "C_L = +0.0300 m"
            ),
            assumptionsAndLimitations = "Sign rule: \"Too long, add; too short, subtract\" applies to measured distances (opposite sign applies when laying out/setting out a target distance).",
            keywords = listOf("standardization", "calibration", "tape correction", "too long add")
        ),

        // 3. Bearings and Angles
        SurveyFormula(
            id = "brg-back",
            title = "Forward and Back Whole Circle Bearing",
            category = FormulaCategory.BEARINGS_ANGLES,
            expression = "WCB_back = ( WCB_fwd + 180° ) mod 360°",
            variables = listOf(
                FormulaVariable("WCB_fwd", "Forward Bearing", "Clockwise angle from North at Station A toward Station B", "Degrees [0°, 360°)"),
                FormulaVariable("WCB_back", "Back Bearing", "Clockwise angle from North at Station B back toward Station A", "Degrees [0°, 360°)")
            ),
            units = "Degrees (0° to 360°).",
            whenToUse = "Reversing line direction during traverse computation, checking local magnetic attraction in compass surveys, or converting backsights.",
            workedExample = WorkedFormulaExample(
                scenario = "Line AB has forward WCB = 245° 15' 20\". Find the back bearing BA.",
                steps = listOf(
                    "Since 245° 15' 20\" ≥ 180°, subtract 180° (equivalent to adding 180° modulo 360°).",
                    "WCB_back = 245° 15' 20\" − 180° 00' 00\" = 65° 15' 20\"."
                ),
                finalResult = "WCB_BA = 65° 15' 20\""
            ),
            assumptionsAndLimitations = "Exact on a plane Cartesian grid. On geodetic ellipsoids over long lines (> 5 km), forward and back azimuths differ by meridian convergence (convergence correction required).",
            relatedModule = RelatedModule.BEARING,
            keywords = listOf("back bearing", "forward bearing", "azimuth", "180", "reverse")
        ),
        SurveyFormula(
            id = "brg-wcb-qb",
            title = "Whole Circle Bearing (WCB) to Quadrantal Bearing (QB)",
            category = FormulaCategory.BEARINGS_ANGLES,
            expression = "NE: N(θ)E | SE: S(180°−θ)E | SW: S(θ−180°)W | NW: N(360°−θ)W",
            variables = listOf(
                FormulaVariable("θ", "Whole Circle Bearing", "Bearing clockwise from North in [0°, 360°)", "Degrees"),
                FormulaVariable("QB", "Quadrantal Bearing", "Acute angle [0°, 90°] measured East or West from North or South", "Degrees")
            ),
            units = "Degrees or DMS.",
            whenToUse = "Converting North-clockwise field bearings into deed/cadastral quadrantal bearings (and vice versa).",
            workedExample = WorkedFormulaExample(
                scenario = "Convert WCB = 225° 00' 00\" to Quadrantal Bearing.",
                steps = listOf(
                    "225° lies strictly in the South-West quadrant (180° < θ < 270°).",
                    "Acute quadrant angle = θ − 180° = 225° − 180° = 45° 00' 00\".",
                    "Prefix S and suffix W: S 45° 00' 00\" W."
                ),
                finalResult = "S 45° 00' 00\" W"
            ),
            assumptionsAndLimitations = "Cardinal lines (0°, 90°, 180°, 270°) follow standard boundary convention (e.g., 90° → N 90° E, 180° → S 0° E).",
            relatedModule = RelatedModule.BEARING,
            keywords = listOf("wcb", "qb", "quadrantal", "reduced bearing", "azimuth conversion")
        ),
        SurveyFormula(
            id = "brg-dms-decimal",
            title = "Degrees, Minutes, Seconds (DMS) to Decimal Degrees",
            category = FormulaCategory.BEARINGS_ANGLES,
            expression = "θ_dec = sign × ( |D| + M / 60 + S / 3600 )",
            variables = listOf(
                FormulaVariable("D", "Degrees", "Whole integer degree component (carries sign for signed angles)", "Degrees (°)"),
                FormulaVariable("M", "Minutes", "Integer arcminutes (0 ≤ M ≤ 59)", "Arcminutes (')"),
                FormulaVariable("S", "Seconds", "Arcseconds (0 ≤ S < 60)", "Arcseconds (\")"),
                FormulaVariable("θ_dec", "Decimal Degrees", "Single floating-point degree value", "Degrees (°)")
            ),
            units = "Sexagesimal DMS converted to base-10 decimal degrees.",
            whenToUse = "Preparing observed total station/theodolite DMS readings for trigonometric computation.",
            workedExample = WorkedFormulaExample(
                scenario = "Convert 45° 30' 36\" into Decimal Degrees.",
                steps = listOf(
                    "M / 60 = 30 / 60 = 0.500000°.",
                    "S / 3600 = 36 / 3600 = 0.010000°.",
                    "θ_dec = 45 + 0.500000 + 0.010000 = 45.510000°."
                ),
                finalResult = "45.510000°"
            ),
            assumptionsAndLimitations = "Minutes and seconds must always be non-negative; for negative angles between 0° and −1° (e.g., −0° 30' 00\"), preserve the leading negative sign.",
            relatedModule = RelatedModule.BEARING,
            keywords = listOf("dms", "decimal degrees", "minutes", "seconds", "sexagesimal")
        ),

        // 4. Coordinate Computation
        SurveyFormula(
            id = "coord-lat-dep",
            title = "Latitude (ΔN) and Departure (ΔE)",
            category = FormulaCategory.COORDINATE_COMPUTATION,
            expression = "ΔN = D × cos(WCB)    and    ΔE = D × sin(WCB)",
            variables = listOf(
                FormulaVariable("ΔN", "Latitude", "North (+N) / South (−N) coordinate displacement", "m"),
                FormulaVariable("ΔE", "Departure", "East (+E) / West (−E) coordinate displacement", "m"),
                FormulaVariable("D", "Horizontal Distance", "Horizontal distance along survey leg (D ≥ 0)", "m"),
                FormulaVariable("WCB", "Whole Circle Bearing", "Bearing measured clockwise from Grid/True North", "Radians in trig calls")
            ),
            units = "ΔN, ΔE, and D in metres (or consistent planar unit); WCB in degrees converted to radians.",
            whenToUse = "Resolving every surveying polar vector (bearing & distance) into planar rectangular ΔE and ΔN components.",
            workedExample = WorkedFormulaExample(
                scenario = "Horizontal distance D = 100.000 m on WCB = 45° 00' 00\".",
                steps = listOf(
                    "Convert WCB to radians: 45° × π / 180° = π / 4 rad.",
                    "ΔE = 100.000 × sin(45°) = 100.000 × 0.70710678 = +70.7107 m.",
                    "ΔN = 100.000 × cos(45°) = 100.000 × 0.70710678 = +70.7107 m."
                ),
                finalResult = "ΔE = +70.7107 m, ΔN = +70.7107 m"
            ),
            assumptionsAndLimitations = "Planar rectangular surveying convention: +Northing aligns with WCB 0°, +Easting aligns with WCB 90° (do not swap sin and cos!).",
            relatedModule = RelatedModule.COORDINATE,
            keywords = listOf("latitude", "departure", "sin", "cos", "polar to rectangular")
        ),
        SurveyFormula(
            id = "coord-forward",
            title = "Forward Coordinate Propagation",
            category = FormulaCategory.COORDINATE_COMPUTATION,
            expression = "E_B = E_A + D × sin(WCB)    and    N_B = N_A + D × cos(WCB)",
            variables = listOf(
                FormulaVariable("E_A, N_A", "Starting Coordinates", "Known Easting and Northing of occupied station A", "m"),
                FormulaVariable("E_B, N_B", "Target Coordinates", "Computed Easting and Northing of target station B", "m"),
                FormulaVariable("D", "Horizontal Distance", "Horizontal leg length from A to B", "m"),
                FormulaVariable("WCB", "Whole Circle Bearing", "Clockwise angle from North from A to B", "Degrees / Radians")
            ),
            units = "Coordinates and distances in metres.",
            whenToUse = "Computing coordinates of new boundary beacons, control points, or setting-out targets from a known control station.",
            workedExample = WorkedFormulaExample(
                scenario = "Start A(500000.000, 800000.000) m, D = 100.000 m, WCB = 135°.",
                steps = listOf(
                    "ΔE = 100.000 × sin(135°) = +70.7107 m.",
                    "ΔN = 100.000 × cos(135°) = −70.7107 m.",
                    "E_B = 500000.000 + 70.7107 = 500070.7107 m.",
                    "N_B = 800000.000 − 70.7107 = 799929.2893 m."
                ),
                finalResult = "E_B = 500070.7107 m, N_B = 799929.2893 m"
            ),
            assumptionsAndLimitations = "Assumes flat planar grid coordinates; scale factor must already be applied to D if working on a projected map grid like UTM.",
            relatedModule = RelatedModule.COORDINATE,
            keywords = listOf("forward computation", "easting", "northing", "coordinates")
        ),
        SurveyFormula(
            id = "coord-inverse",
            title = "Inverse Coordinate Join (Distance & Bearing)",
            category = FormulaCategory.COORDINATE_COMPUTATION,
            expression = "D = √( (E_B − E_A)² + (N_B − N_A)² )    and    WCB = atan2( ΔE, ΔN ) mod 360°",
            variables = listOf(
                FormulaVariable("ΔE, ΔN", "Coordinate Differences", "ΔE = E_B − E_A and ΔN = N_B − N_A", "m"),
                FormulaVariable("D", "Grid Distance", "Euclidean planar distance from A to B", "m"),
                FormulaVariable("WCB", "Whole Circle Bearing", "Clockwise azimuth from North in [0°, 360°)", "Degrees")
            ),
            units = "Coordinates and D in metres; WCB in degrees/DMS.",
            whenToUse = "Finding the setting-out bearing and distance between two known coordinate monuments.",
            workedExample = WorkedFormulaExample(
                scenario = "Given A(500000.000, 800000.000) and B(500100.000, 800100.000).",
                steps = listOf(
                    "ΔE = 500100 − 500000 = +100.000 m; ΔN = 800100 − 800000 = +100.000 m.",
                    "D = √(100² + 100²) = √20,000 = 141.4214 m.",
                    "WCB = atan2(100, 100) × 180/π = 45.0000° (45° 00' 00\")."
                ),
                finalResult = "D = 141.4214 m, WCB = 45° 00' 00\""
            ),
            assumptionsAndLimitations = "Bearing is undefined when A and B are coincident (ΔE = 0 and ΔN = 0). Uses atan2(ΔE, ΔN) to resolve all four quadrants unambiguously.",
            relatedModule = RelatedModule.DISTANCE,
            keywords = listOf("inverse", "join", "atan2", "distance", "bearing from coordinates")
        ),

        // 5. Traverse Computation
        SurveyFormula(
            id = "trav-angle-sum",
            title = "Closed Traverse Theoretical Angle Sum",
            category = FormulaCategory.TRAVERSE_COMPUTATION,
            expression = "Σθ_interior = ( n − 2 ) × 180°    and    Σθ_exterior = ( n + 2 ) × 180°",
            variables = listOf(
                FormulaVariable("n", "Number of Vertices / Sides", "Count of stations in the closed polygon loop (n ≥ 3)", "Integer count"),
                FormulaVariable("Σθ_interior", "Sum of Interior Angles", "Exact Euclidean polygon sum", "Degrees"),
                FormulaVariable("Σθ_exterior", "Sum of Exterior Angles", "Theoretical exterior angle sum", "Degrees")
            ),
            units = "Degrees.",
            whenToUse = "Checking angular misclosure f_θ = Σθ_observed − Σθ_theoretical in a closed-loop polygon traverse.",
            workedExample = WorkedFormulaExample(
                scenario = "A 5-sided closed traverse (n = 5) has observed interior angles summing to 540° 01' 15\".",
                steps = listOf(
                    "Theoretical sum: (5 − 2) × 180° = 3 × 180° = 540° 00' 00\".",
                    "Angular misclosure: f_θ = 540° 01' 15\" − 540° 00' 00\" = +0° 01' 15\" (+75\").",
                    "Equal correction per station: c_i = −75\" / 5 = −15\"."
                ),
                finalResult = "Σθ_theoretical = 540° 00' 00\", f_θ = +75\""
            ),
            assumptionsAndLimitations = "Valid for non-self-intersecting simple planar polygons. Spherical excess must be added on very large geodetic loops (> 100 km²).",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("polygon", "interior angles", "angular misclosure", "closed traverse")
        ),
        SurveyFormula(
            id = "trav-bearing-prop",
            title = "Sequential Bearing Propagation (Angles to Right)",
            category = FormulaCategory.TRAVERSE_COMPUTATION,
            expression = "WCB_next = ( WCB_prev + 180° + θ_right ) mod 360°",
            variables = listOf(
                FormulaVariable("WCB_prev", "Previous Forward Bearing", "Forward WCB of incoming leg", "Degrees [0°, 360°)"),
                FormulaVariable("θ_right", "Clockwise Angle to Right", "Horizontal clockwise angle from backsight to foresight", "Degrees"),
                FormulaVariable("WCB_next", "Next Forward Bearing", "Computed forward WCB of outgoing leg", "Degrees [0°, 360°)")
            ),
            units = "Degrees (or DMS converted to decimal degrees).",
            whenToUse = "Computing sequential leg bearings through a traverse from balanced horizontal angles.",
            workedExample = WorkedFormulaExample(
                scenario = "Incoming leg AB has WCB = 90° 00' 00\". Clockwise angle to right at B from A to C is θ_B = 90° 00' 00\".",
                steps = listOf(
                    "Back bearing BA = (90° + 180°) mod 360° = 270°.",
                    "Add clockwise angle at B: 270° + 90° = 360°.",
                    "Normalize mod 360°: WCB_BC = 0° 00' 00\" (Due North)."
                ),
                finalResult = "WCB_BC = 0° 00' 00\""
            ),
            assumptionsAndLimitations = "Sign matters: for left deflection angles or counter-clockwise interior angles, replace +θ_right with −θ_left.",
            relatedModule = RelatedModule.TRAVERSE,
            keywords = listOf("bearing propagation", "angles to right", "backsight", "traverse legs")
        ),
        SurveyFormula(
            id = "trav-misclosure",
            title = "Traverse Linear Misclosure Components",
            category = FormulaCategory.TRAVERSE_COMPUTATION,
            expression = "f_N = ΣΔN − (N_end − N_start),   f_E = ΣΔE − (E_end − E_start),   e = √(f_N² + f_E²)",
            variables = listOf(
                FormulaVariable("f_N, f_E", "Latitude & Departure Misclosures", "Unadjusted coordinate closing discrepancies", "m"),
                FormulaVariable("ΣΔN, ΣΔE", "Summed Latitudes & Departures", "Algebraic sums of unadjusted leg components", "m"),
                FormulaVariable("e", "Linear Misclosure", "Total vector misclosure distance", "m")
            ),
            units = "Metres (m).",
            whenToUse = "Quantifying closure error before applying Bowditch or Transit Rule adjustments on Closed or Link traverses.",
            workedExample = WorkedFormulaExample(
                scenario = "A closed loop (expected ΔN = 0, ΔE = 0) sums to ΣΔN = −0.400 m and ΣΔE = +0.400 m.",
                steps = listOf(
                    "f_N = −0.400 − 0 = −0.400 m; f_E = +0.400 − 0 = +0.400 m.",
                    "e = √( (−0.400)² + 0.400² ) = √(0.16 + 0.16) = √0.32 = 0.5657 m."
                ),
                finalResult = "e = 0.5657 m (f_N = −0.400 m, f_E = +0.400 m)"
            ),
            assumptionsAndLimitations = "Positive misclosure (observed > control) produces negative corrections (C = −f). Does not apply to unanchored open traverses.",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("misclosure", "f_N", "f_E", "linear error", "closed loop", "link traverse")
        ),

        // 6. Traverse Adjustment
        SurveyFormula(
            id = "adj-bowditch",
            title = "Bowditch (Compass) Rule Linear Adjustment",
            category = FormulaCategory.TRAVERSE_ADJUSTMENT,
            expression = "C_ΔN,i = −f_N × ( L_i / ΣL )    and    C_ΔE,i = −f_E × ( L_i / ΣL )",
            variables = listOf(
                FormulaVariable("C_ΔN,i, C_ΔE,i", "Leg Corrections", "Corrections added to leg i Latitude and Departure", "m"),
                FormulaVariable("f_N, f_E", "Traverse Misclosures", "Linear misclosures in Latitude and Departure", "m"),
                FormulaVariable("L_i", "Leg Distance", "Horizontal length of traverse leg i", "m"),
                FormulaVariable("ΣL", "Total Perimeter / Length", "Sum of all traverse leg lengths (ΣL > 0)", "m")
            ),
            units = "Metres (m).",
            whenToUse = "Standard engineering traverse adjustment assuming comparable angular and distance measurement precision.",
            workedExample = WorkedFormulaExample(
                scenario = "Total length ΣL = 600.000 m, f_N = −0.400 m, f_E = +0.400 m, Leg 1 length L_1 = 150.000 m.",
                steps = listOf(
                    "Weight ratio: L_1 / ΣL = 150.000 / 600.000 = 0.25.",
                    "C_ΔN,1 = −(−0.400) × 0.25 = +0.1000 m.",
                    "C_ΔE,1 = −(+0.400) × 0.25 = −0.1000 m."
                ),
                finalResult = "C_ΔN,1 = +0.1000 m, C_ΔE,1 = −0.1000 m"
            ),
            assumptionsAndLimitations = "Requires ΣL > 0. Changes both bearings and lengths slightly across adjusted stations; not a substitute for least-squares adjustment on complex networks.",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("bowditch", "compass rule", "traverse adjustment", "corrections")
        ),
        SurveyFormula(
            id = "adj-transit",
            title = "Transit Rule Linear Adjustment",
            category = FormulaCategory.TRAVERSE_ADJUSTMENT,
            expression = "C_ΔN,i = −f_N × ( |ΔN_i| / Σ|ΔN| )    and    C_ΔE,i = −f_E × ( |ΔE_i| / Σ|ΔE| )",
            variables = listOf(
                FormulaVariable("C_ΔN,i, C_ΔE,i", "Leg Corrections", "Corrections added to leg i Latitude and Departure", "m"),
                FormulaVariable("|ΔN_i|, |ΔE_i|", "Absolute Components", "Magnitude of leg i unadjusted Latitude and Departure", "m"),
                FormulaVariable("Σ|ΔN|, Σ|ΔE|", "Component Magnitude Sums", "Sums of absolute Latitudes and absolute Departures across all legs", "m")
            ),
            units = "Metres (m).",
            whenToUse = "Adjusting traverses where horizontal angles are measured with significantly higher precision than distances.",
            workedExample = WorkedFormulaExample(
                scenario = "f_N = −0.400 m, leg |ΔN_1| = 100.000 m, and Σ|ΔN| = 200.400 m.",
                steps = listOf(
                    "Magnitude share: 100.000 / 200.400 = 0.499002.",
                    "C_ΔN,1 = −(−0.400) × 0.499002 = +0.1996 m."
                ),
                finalResult = "C_ΔN,1 = +0.1996 m"
            ),
            assumptionsAndLimitations = "Undefined if Σ|ΔN| = 0 with non-zero f_N (e.g., purely East-West baseline), or Σ|ΔE| = 0 with non-zero f_E. Orientation-dependent.",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("transit rule", "traverse adjustment", "latitude", "departure")
        ),
        SurveyFormula(
            id = "adj-weighted-angle",
            title = "Inverse-Weight Angular Misclosure Distribution",
            category = FormulaCategory.TRAVERSE_ADJUSTMENT,
            expression = "c_i = −f_θ × ( (1 / w_i) / Σ(1 / w_k) )",
            variables = listOf(
                FormulaVariable("c_i", "Angle Correction", "Correction added to observed angle i", "Degrees or Arcseconds"),
                FormulaVariable("f_θ", "Angular Misclosure", "Σθ_observed − Σθ_theoretical", "Same as c_i"),
                FormulaVariable("w_i", "Observation Weight", "Relative precision weight (w_i > 0; higher w means more reliable)", "Dimensionless")
            ),
            units = "Degrees, arcminutes, or arcseconds.",
            whenToUse = "Distributing angular misclosure when angles were measured with varying numbers of rounds or precision weights.",
            workedExample = WorkedFormulaExample(
                scenario = "Three angles have f_θ = +0.06° with weights w = [1, 2, 2].",
                steps = listOf(
                    "Inverse weights: 1/w = [1.0, 0.5, 0.5]; sum Σ(1/w) = 2.0.",
                    "c_1 = −0.06° × (1.0 / 2.0) = −0.0300°.",
                    "c_2 = c_3 = −0.06° × (0.5 / 2.0) = −0.0150°.",
                    "Check sum: −0.030 + (−0.015) + (−0.015) = −0.060° = −f_θ."
                ),
                finalResult = "c = [−0.030°, −0.015°, −0.015°]"
            ),
            assumptionsAndLimitations = "Requires strictly positive weights (w_i > 0) supplied for every observed angle; reduces to equal correction c_i = −f_θ / n when all weights are equal.",
            relatedModule = RelatedModule.ADJUSTMENT,
            keywords = listOf("weighted", "angular correction", "inverse weight", "balancing")
        ),

        // 7. Levelling
        SurveyFormula(
            id = "lvl-hi",
            title = "Height of Instrument (Collimation) Method",
            category = FormulaCategory.LEVELLING,
            expression = "HI = RL_BM + BS    and    RL_point = HI − IS (or FS)",
            variables = listOf(
                FormulaVariable("HI", "Height of Instrument", "Elevation of the horizontal collimation plane", "m"),
                FormulaVariable("RL_BM", "Benchmark Reduced Level", "Known elevation of backsight station", "m"),
                FormulaVariable("BS, IS, FS", "Staff Readings", "Backsight, Intermediate Sight, and Foresight vertical staff readings", "m"),
                FormulaVariable("RL_point", "Point Reduced Level", "Calculated elevation of target station", "m")
            ),
            units = "Metres (m) above datum.",
            whenToUse = "Rapid elevation computation during levelling runs with many intermediate sights from each setup (e.g., cross-sections, setting out).",
            workedExample = WorkedFormulaExample(
                scenario = "Benchmark RL = 100.500 m, BS = 1.425 m, followed by FS = 2.115 m onto TP-1.",
                steps = listOf(
                    "HI = 100.500 + 1.425 = 101.925 m.",
                    "RL_TP1 = 101.925 − 2.115 = 99.810 m.",
                    "Arithmetic check: ΣBS − ΣFS = 1.425 − 2.115 = −0.690 m = 99.810 − 100.500."
                ),
                finalResult = "HI = 101.925 m, RL_TP1 = 99.810 m"
            ),
            assumptionsAndLimitations = "Verify page reduction with ΣBS − ΣFS = RL_last − RL_first. Note that HI check does not automatically verify intermediate sight arithmetic unless summed individually.",
            keywords = listOf("levelling", "height of instrument", "collimation", "backsight", "foresight", "reduced level")
        ),
        SurveyFormula(
            id = "lvl-rise-fall",
            title = "Rise and Fall Levelling Reduction",
            category = FormulaCategory.LEVELLING,
            expression = "Δh = Reading_prev − Reading_next    and    RL_next = RL_prev + Δh",
            variables = listOf(
                FormulaVariable("Reading_prev", "Previous Staff Reading", "BS or previous IS from the same instrument setup", "m"),
                FormulaVariable("Reading_next", "Next Staff Reading", "Subsequent IS or FS from the same instrument setup", "m"),
                FormulaVariable("Δh", "Rise (+) or Fall (−)", "Elevation change between consecutive points", "m"),
                FormulaVariable("RL", "Reduced Level", "Elevation relative to height datum", "m")
            ),
            units = "Metres (m).",
            whenToUse = "Differential bench-mark runs requiring an explicit arithmetic check on every single intermediate and change point.",
            workedExample = WorkedFormulaExample(
                scenario = "From a single setup: Station A reading = 2.340 m (RL_A = 50.000 m), Station B reading = 1.810 m.",
                steps = listOf(
                    "Δh = 2.340 − 1.810 = +0.530 m (Rise of 0.530 m).",
                    "RL_B = 50.000 + 0.530 = 50.530 m.",
                    "Complete check: ΣBS − ΣFS = ΣRise − ΣFall = RL_last − RL_first."
                ),
                finalResult = "Rise = +0.530 m, RL_B = 50.530 m"
            ),
            assumptionsAndLimitations = "Requires equal backsight and foresight lengths to cancel collimation, Earth curvature, and symmetric refraction errors.",
            keywords = listOf("rise and fall", "levelling", "reduced level", "benchmark")
        ),
        SurveyFormula(
            id = "lvl-curv-ref",
            title = "Combined Earth Curvature and Atmospheric Refraction",
            category = FormulaCategory.LEVELLING,
            expression = "c_cr = −(1 − k) × D² / (2R) ≈ −0.0675 × D_km²",
            variables = listOf(
                FormulaVariable("c_cr", "Combined Correction to Staff", "Correction applied to an observed staff reading (negative)", "m"),
                FormulaVariable("D_km", "Sight Distance", "Horizontal sight length from instrument to staff", "km"),
                FormulaVariable("R", "Mean Earth Radius", "Approx. 6,371,000 m", "m"),
                FormulaVariable("k", "Refraction Coefficient", "Standard atmospheric coefficient k ≈ 0.14", "Dimensionless")
            ),
            units = "D_km in kilometres; c_cr in metres.",
            whenToUse = "Long trigonometric heighting shots or unequal backsight/foresight levelling spans where curvature and refraction do not cancel.",
            workedExample = WorkedFormulaExample(
                scenario = "A sight of D = 2.000 km is observed with standard k ≈ 0.14 (combined coefficient 0.0675 m/km²).",
                steps = listOf(
                    "c_cr ≈ −0.0675 × (2.000)² = −0.0675 × 4 = −0.2700 m.",
                    "Because curvature lowers the curved surface away from the level line (making staff readings too high), subtract 0.2700 m from the staff reading (or add +0.2700 m when computing Δh = HI − (FS + c_cr))."
                ),
                finalResult = "c_cr ≈ −0.2700 m on staff reading"
            ),
            assumptionsAndLimitations = "Approximate standard model (k varies strongly with vertical temperature gradient near ground, especially around sunrise/noon). Balanced sight distances eliminate curvature cleanly.",
            keywords = listOf("curvature", "refraction", "levelling", "0.0675", "trigonometric heighting")
        ),
        SurveyFormula(
            id = "lvl-reciprocal",
            title = "Reciprocal Levelling Elevation Difference",
            category = FormulaCategory.LEVELLING,
            expression = "Δh_AB = [ (a_1 − b_1) + (a_2 − b_2) ] / 2",
            variables = listOf(
                FormulaVariable("a_1, b_1", "Setup 1 Readings (near A)", "Staff readings on A and B from instrument set near A", "m"),
                FormulaVariable("a_2, b_2", "Setup 2 Readings (near B)", "Staff readings on A and B from instrument set near B", "m"),
                FormulaVariable("Δh_AB", "Height Difference (RL_B − RL_A)", "True elevation gain from A to B", "m")
            ),
            units = "Metres (m).",
            whenToUse = "Transferring elevations across wide valleys, rivers, or highways where an intermediate setup cannot equalize sight lengths.",
            workedExample = WorkedFormulaExample(
                scenario = "Near A: a_1 = 1.250 m, b_1 = 1.870 m. Near B: a_2 = 1.410 m, b_2 = 1.990 m.",
                steps = listOf(
                    "Setup 1 apparent Δh: a_1 − b_1 = 1.250 − 1.870 = −0.620 m.",
                    "Setup 2 apparent Δh: a_2 − b_2 = 1.410 − 1.990 = −0.580 m.",
                    "Mean elevation difference: Δh_AB = (−0.620 + (−0.580)) / 2 = −0.600 m."
                ),
                finalResult = "Δh_AB = −0.600 m (Station B is 0.600 m lower than A)"
            ),
            assumptionsAndLimitations = "Eliminates collimation and curvature errors exactly; assumes atmospheric refraction k remains unchanged between reciprocal setups (observe nearly simultaneously).",
            keywords = listOf("reciprocal levelling", "river crossing", "collimation", "refraction")
        ),

        // 8. Area Computation
        SurveyFormula(
            id = "area-shoelace",
            title = "Coordinate (Shoelace / Gauss) Area Formula",
            category = FormulaCategory.AREA_COMPUTATION,
            expression = "A = 0.5 × | Σ_{i=1..n} ( E_i × N_{i+1} − E_{i+1} × N_i ) |",
            variables = listOf(
                FormulaVariable("A", "Polygon Area", "Enclosed planar area of non-self-intersecting polygon", "m²"),
                FormulaVariable("E_i, N_i", "Vertex Coordinates", "Ordered boundary coordinates with (E_{n+1}, N_{n+1}) = (E_1, N_1)", "m"),
                FormulaVariable("n", "Vertex Count", "Number of boundary corners (n ≥ 3)", "Integer count")
            ),
            units = "Square metres (m²), convertible to hectares (÷ 10,000) or acres.",
            whenToUse = "Computing exact planar land parcel areas from adjusted traverse station coordinates.",
            workedExample = WorkedFormulaExample(
                scenario = "Rectangular parcel with corners (0,0), (100,0), (100,50), (0,50) m.",
                steps = listOf(
                    "Cross-products (E_i N_{i+1} − E_{i+1} N_i):",
                    "1→2: (0×0 − 100×0) = 0; 2→3: (100×50 − 100×0) = +5,000.",
                    "3→4: (100×50 − 0×50) = +5,000; 4→1: (0×0 − 0×50) = 0.",
                    "Sum = 10,000 → A = 0.5 × |10,000| = 5,000.000 m² = 0.5000 ha."
                ),
                finalResult = "A = 5,000.000 m² (0.5000 ha)"
            ),
            assumptionsAndLimitations = "Vertices must be ordered strictly sequentially (clockwise or counter-clockwise) without self-intersecting edges.",
            relatedModule = RelatedModule.CONVERTER,
            keywords = listOf("shoelace", "gauss area", "parcel area", "coordinates", "hectares")
        ),
        SurveyFormula(
            id = "area-trapezoidal",
            title = "Trapezoidal Rule (Offset Strip Area)",
            category = FormulaCategory.AREA_COMPUTATION,
            expression = "A = d × [ (O_1 + O_n) / 2 + O_2 + O_3 + … + O_{n−1} ]",
            variables = listOf(
                FormulaVariable("d", "Chainage Interval", "Constant spacing between consecutive perpendicular offsets", "m"),
                FormulaVariable("O_1 … O_n", "Boundary Offsets", "Perpendicular offsets measured from baseline to irregular boundary", "m"),
                FormulaVariable("n", "Number of Offsets", "Any integer n ≥ 2", "Integer count")
            ),
            units = "Square metres (m²).",
            whenToUse = "Estimating area bounded by a straight survey chain line and a roughly straight piecewise-linear irregular edge (e.g., road/stream strip).",
            workedExample = WorkedFormulaExample(
                scenario = "Spacing d = 10.0 m with 4 offsets O = [2.0, 4.0, 5.0, 3.0] m.",
                steps = listOf(
                    "Average end offsets: (2.0 + 3.0) / 2 = 2.5 m.",
                    "Add interior offsets: 2.5 + 4.0 + 5.0 = 11.5 m.",
                    "Multiply by strip width: A = 10.0 × 11.5 = 115.0 m²."
                ),
                finalResult = "A = 115.000 m²"
            ),
            assumptionsAndLimitations = "Approximates the irregular boundary by straight line segments between consecutive offsets. Works for any number of strips (odd or even).",
            relatedModule = RelatedModule.CONVERTER,
            keywords = listOf("trapezoidal rule", "offsets", "irregular boundary", "strip area")
        ),
        SurveyFormula(
            id = "area-simpson",
            title = "Simpson's 1/3 Rule (Parabolic Offset Area)",
            category = FormulaCategory.AREA_COMPUTATION,
            expression = "A = (d / 3) × [ (O_1 + O_n) + 4 × ΣO_even + 2 × ΣO_odd_interior ]",
            variables = listOf(
                FormulaVariable("d", "Equal Offset Interval", "Uniform spacing between offsets", "m"),
                FormulaVariable("O_even", "Even-Indexed Offsets", "O_2, O_4, …, O_{n−1}", "m"),
                FormulaVariable("O_odd_interior", "Interior Odd Offsets", "O_3, O_5, …, O_{n−2}", "m"),
                FormulaVariable("n", "Number of Offsets", "Must be an ODD integer (n ≥ 3, even number of strips)", "Odd integer")
            ),
            units = "Square metres (m²).",
            whenToUse = "Computing higher-accuracy areas along smoothly curved boundaries (streams, shorelines, embankments) with equal offset intervals.",
            workedExample = WorkedFormulaExample(
                scenario = "Spacing d = 10.0 m with 5 offsets O = [2.0, 5.0, 6.0, 5.0, 2.0] m.",
                steps = listOf(
                    "Ends: O_1 + O_5 = 2.0 + 2.0 = 4.0 m.",
                    "4 × even offsets: 4 × (5.0 + 5.0) = 40.0 m.",
                    "2 × interior odd offsets: 2 × 6.0 = 12.0 m.",
                    "A = (10.0 / 3) × (4.0 + 40.0 + 12.0) = (10 / 3) × 56 = 186.6667 m²."
                ),
                finalResult = "A = 186.6667 m²"
            ),
            assumptionsAndLimitations = "Requires an ODD number of equally spaced ordinates; if an even number of ordinates exists, compute the final odd trapezoid separately.",
            keywords = listOf("simpson rule", "parabolic", "curved boundary", "offsets", "area")
        ),

        // 9. Curves and Setting-Out
        SurveyFormula(
            id = "curve-elements",
            title = "Simple Circular Curve Elements",
            category = FormulaCategory.CURVES_SETTING_OUT,
            expression = "T = R tan(Δ/2),   L_c = R·Δ_rad,   C = 2R sin(Δ/2),   E_s = R(sec(Δ/2) − 1),   M = R(1 − cos(Δ/2))",
            variables = listOf(
                FormulaVariable("R", "Curve Radius", "Circular arc radius", "m"),
                FormulaVariable("Δ", "Deflection / Central Angle", "Total intersection angle between tangents", "Radians in L_c; Degrees/Rad in trig"),
                FormulaVariable("T", "Tangent Length", "Distance from PC to PI and PI to PT", "m"),
                FormulaVariable("L_c", "Arc Curve Length", "Arc distance along curve from PC to PT", "m"),
                FormulaVariable("C", "Long Chord", "Straight chord between PC and PT", "m"),
                FormulaVariable("E_s, M", "External & Mid-Ordinate", "External secant distance (PI to curve) & mid-ordinate", "m")
            ),
            units = "Linear elements in metres; Δ in degrees/radians.",
            whenToUse = "Horizontal road, rail, and pipeline alignment design and computing PC/PT chainages prior to setting out.",
            workedExample = WorkedFormulaExample(
                scenario = "Circular curve of radius R = 300.000 m with intersection angle Δ = 60° 00' 00\" (Δ/2 = 30°).",
                steps = listOf(
                    "T = 300.000 × tan(30°) = 300 × 0.57735027 = 173.2051 m.",
                    "L_c = 300.000 × (60 × π / 180) = 300 × (π/3) = 314.1593 m.",
                    "C = 2 × 300.000 × sin(30°) = 600 × 0.5 = 300.0000 m.",
                    "M = 300 × (1 − cos(30°)) = 40.1924 m."
                ),
                finalResult = "T = 173.2051 m, L_c = 314.1593 m, C = 300.0000 m"
            ),
            assumptionsAndLimitations = "Arc definition (used in highway/metric practice). Applies to constant-radius circular arcs without clothoid transition spirals.",
            keywords = listOf("circular curve", "tangent length", "long chord", "mid-ordinate", "setting out", "pc", "pt")
        ),
        SurveyFormula(
            id = "curve-rankine",
            title = "Rankine's Tangential Deflection Angle",
            category = FormulaCategory.CURVES_SETTING_OUT,
            expression = "δ_i = ( l_i / (2R) ) × (180° / π)    [in degrees]    and    Δ_k = Σ_{j=1..k} δ_j",
            variables = listOf(
                FormulaVariable("δ_i", "Incremental Deflection Angle", "Angle per sub-arc l_i from tangent at PC", "Degrees"),
                FormulaVariable("Δ_k", "Cumulative Deflection Angle", "Total total-station deflection from tangent to peg k", "Degrees"),
                FormulaVariable("l_i", "Sub-Arc / Chord Length", "Curve increment between consecutive pegs", "m"),
                FormulaVariable("R", "Curve Radius", "Design radius of circular curve", "m")
            ),
            units = "l_i and R in metres; δ_i in degrees/DMS.",
            whenToUse = "Setting out circular curve centreline pegs by theodolite/total station deflection angles from PC.",
            workedExample = WorkedFormulaExample(
                scenario = "Radius R = 300.000 m, initial sub-arc l_1 = 20.000 m.",
                steps = listOf(
                    "δ_1 (radians) = l_1 / (2R) = 20.000 / 600.000 = 0.03333333 rad.",
                    "Convert to degrees: 0.03333333 × (180 / π) = 1.909859°.",
                    "Convert to DMS: 1° 54' 35.49\"."
                ),
                finalResult = "δ_1 = 1.909859° (1° 54' 35.49\")"
            ),
            assumptionsAndLimitations = "Exact for arc length l_i along the circle; setting out with straight chord l_i introduces negligible error only when l_i ≤ R/20 (otherwise use exact chord c_i = 2R sin(δ_i)).",
            keywords = listOf("rankine", "deflection angle", "setting out", "curve pegs")
        ),

        // 10. Geodesy and Coordinate Systems
        SurveyFormula(
            id = "geod-radii",
            title = "Ellipsoidal Radii of Curvature (M and N)",
            category = FormulaCategory.GEODESY_COORDINATE_SYSTEMS,
            expression = "M = a(1 − e²) / (1 − e² sin²φ)^(3/2)    and    N = a / √(1 − e² sin²φ)",
            variables = listOf(
                FormulaVariable("M", "Meridian Radius of Curvature", "Radius of curvature in North–South meridian plane", "m"),
                FormulaVariable("N", "Prime Vertical Radius", "Radius of curvature in East–West prime vertical plane", "m"),
                FormulaVariable("a", "Semi-Major Axis", "Equatorial radius (WGS84: 6,378,137.0 m)", "m"),
                FormulaVariable("e²", "First Eccentricity Squared", "e² = 2f − f² (WGS84: 0.00669437999014)", "Dimensionless"),
                FormulaVariable("φ", "Geodetic Latitude", "Ellipsoidal latitude", "Radians / Degrees")
            ),
            units = "M, N, and a in metres.",
            whenToUse = "Converting geodetic arc lengths to Δφ and Δλ, computing 3D ECEF coordinates, or calculating elevation scale factors.",
            workedExample = WorkedFormulaExample(
                scenario = "Evaluate WGS84 M and N at the Equator (φ = 0°), where a = 6,378,137.0 m and e² = 0.00669437999014.",
                steps = listOf(
                    "At φ = 0°, sin(φ) = 0, so (1 − e² sin²φ) = 1.0.",
                    "N(0°) = 6,378,137.0 / 1 = 6,378,137.000 m.",
                    "M(0°) = 6,378,137.0 × (1 − 0.00669437999014) = 6,335,439.327 m."
                ),
                finalResult = "N(0°) = 6,378,137.000 m, M(0°) = 6,335,439.327 m"
            ),
            assumptionsAndLimitations = "M ≤ N everywhere except at the poles where M = N = a / √(1 − e²). Specific to the reference ellipsoid parameters (e.g., WGS84/GRS80).",
            keywords = listOf("geodesy", "ellipsoid", "wgs84", "curvature radius", "meridian", "prime vertical")
        ),
        SurveyFormula(
            id = "geod-scale-factor",
            title = "Combined Grid Scale Factor (CSF) Reduction",
            category = FormulaCategory.GEODESY_COORDINATE_SYSTEMS,
            expression = "k_elev = R_φ / (R_φ + H),   CSF = k_grid × k_elev,   D_grid = CSF × D_ground",
            variables = listOf(
                FormulaVariable("k_elev", "Elevation Scale Factor", "Reduces ground horizontal distance to reference ellipsoid", "Dimensionless"),
                FormulaVariable("k_grid", "Map Projection Point Scale", "Transverse Mercator / UTM scale distortion factor", "Dimensionless"),
                FormulaVariable("CSF", "Combined Scale Factor", "Product converting ground horizontal distance to grid distance", "Dimensionless"),
                FormulaVariable("R_φ", "Mean Local Radius", "Mean ellipsoidal radius √(MN) ≈ 6,371,000 m", "m"),
                FormulaVariable("H", "Ellipsoidal Height", "Height above reference ellipsoid", "m")
            ),
            units = "Distances and heights in metres; scale factors dimensionless.",
            whenToUse = "Bridging ground-level total station distances with projected grid coordinates (such as UTM or State Plane).",
            workedExample = WorkedFormulaExample(
                scenario = "Measured horizontal ground distance D_ground = 1,000.000 m with k_grid = 0.999600 and k_elev = 0.999920.",
                steps = listOf(
                    "CSF = 0.999600 × 0.999920 = 0.99952003.",
                    "D_grid = 0.99952003 × 1,000.000 = 999.5200 m."
                ),
                finalResult = "CSF = 0.999520, D_grid = 999.5200 m"
            ),
            assumptionsAndLimitations = "Exact ellipsoid height H (not orthometric height alone, unless geoid undulation N_geoid is small for the tolerance). Coordova Modules 1–5 operate strictly on planar/grid distances.",
            relatedModule = RelatedModule.CONVERTER,
            keywords = listOf("scale factor", "csf", "utm", "elevation factor", "grid vs ground", "projection")
        ),

        // 11. Photogrammetry and GIS Fundamentals
        SurveyFormula(
            id = "photo-scale",
            title = "Vertical Aerial Photograph Scale",
            category = FormulaCategory.PHOTOGRAMMETRY_GIS,
            expression = "S_photo = f / ( H − h )    [expressed as 1 : M where M = (H − h) / f]",
            variables = listOf(
                FormulaVariable("S_photo", "Photo Scale Fraction", "Ratio of photo distance to ground distance", "Dimensionless"),
                FormulaVariable("f", "Calibrated Focal Length", "Camera principal distance", "m (convert from mm!)"),
                FormulaVariable("H", "Flying Height Above Datum", "Sensor altitude above reference datum (MSL/ellipsoid)", "m"),
                FormulaVariable("h", "Terrain Elevation", "Ground point elevation above same datum", "m")
            ),
            units = "Convert f, H, and h to identical linear units (metres) before dividing.",
            whenToUse = "Flight planning, drone/aerial mapping mission design, and estimating nominal photo scale over variable terrain.",
            workedExample = WorkedFormulaExample(
                scenario = "Aerial camera f = 150 mm (0.150 m) flying at H = 1,650 m over terrain at h = 150 m.",
                steps = listOf(
                    "Height above ground: H − h = 1,650 − 150 = 1,500 m.",
                    "Scale denominator M = 1,500 / 0.150 = 10,000.",
                    "Scale fraction S_photo = 1 / 10,000 (1 : 10,000)."
                ),
                finalResult = "S_photo = 1 : 10,000"
            ),
            assumptionsAndLimitations = "Applies to truly vertical nadir-looking photographs over flat terrain at elevation h. Scale varies continuously across hilly relief.",
            keywords = listOf("photogrammetry", "photo scale", "focal length", "flying height", "uav", "drone")
        ),
        SurveyFormula(
            id = "photo-gsd",
            title = "Ground Sample Distance (GSD)",
            category = FormulaCategory.PHOTOGRAMMETRY_GIS,
            expression = "GSD = p × ( H_AGL / f )",
            variables = listOf(
                FormulaVariable("GSD", "Ground Sample Distance", "Ground footprint width represented by one image pixel", "m/pixel (or cm/pixel)"),
                FormulaVariable("p", "Sensor Pixel Pitch", "Physical center-to-center spacing of sensor pixels", "m (1 μm = 10⁻⁶ m)"),
                FormulaVariable("H_AGL", "Altitude Above Ground Level", "H − h above target terrain", "m"),
                FormulaVariable("f", "Focal Length", "Camera focal length", "m")
            ),
            units = "p, H_AGL, and f in metres (GSD × 100 gives cm/pixel).",
            whenToUse = "Planning UAV/GIS orthomosaic resolution requirements before flying a mapping survey.",
            workedExample = WorkedFormulaExample(
                scenario = "Drone camera with p = 4.0 μm (4.0 × 10⁻⁶ m), f = 50 mm (0.050 m), flying at H_AGL = 250 m.",
                steps = listOf(
                    "Scale denominator M = H_AGL / f = 250 / 0.050 = 5,000.",
                    "GSD = 4.0 × 10⁻⁶ m × 5,000 = 0.0200 m.",
                    "In centimetres: 0.0200 × 100 = 2.00 cm/pixel."
                ),
                finalResult = "GSD = 0.0200 m/pixel (2.00 cm/pixel)"
            ),
            assumptionsAndLimitations = "Geometric nadir GSD only; effective spatial interpretability also depends on motion blur, lens MTF, and oblique tilt.",
            keywords = listOf("gsd", "ground sample distance", "pixel pitch", "gis", "orthomosaic", "uav")
        ),
        SurveyFormula(
            id = "photo-relief",
            title = "Radial Relief Displacement on Vertical Photos",
            category = FormulaCategory.PHOTOGRAMMETRY_GIS,
            expression = "d_r = ( r × Δh ) / ( H − h_base )",
            variables = listOf(
                FormulaVariable("d_r", "Relief Displacement", "Radial shift on photo relative to vertical nadir projection", "mm (same as r)"),
                FormulaVariable("r", "Radial Photo Distance", "Distance on photo from nadir point to displaced top of feature", "mm"),
                FormulaVariable("Δh", "Object Height Above Base", "Elevation of top relative to object base / datum", "m"),
                FormulaVariable("H − h_base", "Height Above Feature Base", "Flying height relative to the base plane", "m")
            ),
            units = "d_r shares units with r (typically mm); Δh and H share units (metres).",
            whenToUse = "Estimating building/tree lean in non-orthorectified aerial imagery or measuring tall vertical structure heights from single vertical photos.",
            workedExample = WorkedFormulaExample(
                scenario = "Tower top appears at r = 80.0 mm from nadir; flying height above ground base is 1,200.0 m; tower height Δh = 60.0 m.",
                steps = listOf(
                    "d_r = (80.0 mm × 60.0 m) / 1,200.0 m.",
                    "d_r = 4,800 / 1,200 = +4.00 mm radially outward from nadir."
                ),
                finalResult = "d_r = +4.00 mm radially outward"
            ),
            assumptionsAndLimitations = "Strictly radial from the nadir point only on genuinely vertical photographs; zero at nadir (r = 0). Orthorectification with a DEM removes relief displacement in GIS.",
            keywords = listOf("relief displacement", "photogrammetry", "nadir", "building lean", "orthorectification")
        )
    )

    fun searchFormulas(
        query: String,
        category: FormulaCategory? = null
    ): List<SurveyFormula> {
        val q = query.trim().lowercase()
        return formulas.filter { f ->
            if (category != null && f.category != category) {
                return@filter false
            }
            if (q.isEmpty()) return@filter true
            val haystack = buildString {
                append(f.title).append(' ')
                append(f.category.title).append(' ')
                append(f.expression).append(' ')
                append(f.whenToUse).append(' ')
                append(f.assumptionsAndLimitations).append(' ')
                append(f.keywords.joinToString(" ")).append(' ')
                f.variables.forEach { v ->
                    append(v.symbol).append(' ').append(v.name).append(' ').append(v.definition).append(' ')
                }
            }.lowercase()
            haystack.contains(q)
        }
    }

    fun getFormulaById(id: String): SurveyFormula? =
        formulas.firstOrNull { it.id == id }

    fun toggleFavouriteList(current: List<String>, formulaId: String): List<String> =
        if (current.contains(formulaId)) {
            current.filterNot { it == formulaId }
        } else {
            listOf(formulaId) + current
        }

    fun recordRecentList(current: List<String>, formulaId: String): List<String> =
        (listOf(formulaId) + current.filterNot { it == formulaId }).take(MAX_RECENT)
}
