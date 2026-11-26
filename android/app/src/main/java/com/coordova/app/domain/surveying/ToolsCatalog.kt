package com.coordova.app.domain.surveying

enum class TopLevelTab(val label: String) {
    HOME("Home"),
    PROJECTS("Projects"),
    TOOLS("Tools"),
    REPORTS("Reports"),
    PROFILE("Profile")
}

enum class ModuleRoute {
    COORDINATE,
    BEARING,
    DISTANCE,
    TRAVERSE,
    ADJUSTMENT,
    REPORTS,
    CONVERTER,
    FORMULAS,
    TRANSFORMATION,
    AREA,
    HORIZONTAL_CURVE,
    LEVELLING,
    SETTING_OUT
}

enum class ToolCategoryId(val title: String, val shortTitle: String, val subtitle: String) {
    BASIC_SURVEYING(
        title = "Basic Surveying Computations",
        shortTitle = "Basic",
        subtitle = "Fundamental point, bearing, and inverse join calculations."
    ),
    TRAVERSE_SURVEYING(
        title = "Traverse Surveying",
        shortTitle = "Traverse",
        subtitle = "Connected multi-leg computations, angular checks, and Bowditch/Transit balancing."
    ),
    SURVEY_DOCUMENTATION(
        title = "Survey Documentation",
        shortTitle = "Docs",
        subtitle = "Client-ready survey dossiers compiled from verified computation snapshots."
    ),
    SURVEY_UTILITIES(
        title = "Survey Utilities",
        shortTitle = "Utilities",
        subtitle = "Unit conversions, surveying reference equations, and 2D datum transformations."
    ),
    ADVANCED_SURVEYING(
        title = "Advanced Surveying",
        shortTitle = "Advanced",
        subtitle = "Parcel area, horizontal curve geometry, levelling computations, and setting-out tools."
    )
}

enum class ModuleStatus(val label: String) {
    READY("Ready"),
    IN_DEVELOPMENT("In Development")
}

data class ToolModuleMeta(
    val id: String,
    val moduleNumber: Int,
    val title: String,
    val shortTitle: String,
    val description: String,
    val category: ToolCategoryId,
    val status: ModuleStatus,
    val route: ModuleRoute?,
    val keywords: List<String>
)

object ToolsCatalog {
    val categories: List<ToolCategoryId> = ToolCategoryId.entries

    val modules: List<ToolModuleMeta> = listOf(
        ToolModuleMeta(
            id = "coordinate",
            moduleNumber = 1,
            title = "Coordinate Calculator",
            shortTitle = "Coordinate",
            description = "Compute Latitude (ΔN), Departure (ΔE), and forward Easting/Northing from WCB or QB.",
            category = ToolCategoryId.BASIC_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.COORDINATE,
            keywords = listOf("coordinate", "easting", "northing", "latitude", "departure", "forward")
        ),
        ToolModuleMeta(
            id = "bearing",
            moduleNumber = 2,
            title = "Bearing Calculator",
            shortTitle = "Bearing",
            description = "Convert WCB ↔ QB, DMS ↔ Decimal Degrees, and normalize angles to 0°–360°.",
            category = ToolCategoryId.BASIC_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.BEARING,
            keywords = listOf("bearing", "azimuth", "wcb", "qb", "dms", "normalize", "quadrant")
        ),
        ToolModuleMeta(
            id = "distance",
            moduleNumber = 3,
            title = "Distance Calculator",
            shortTitle = "Distance",
            description = "Inverse join computing horizontal distance, ΔE, ΔN, WCB, and QB between two stations.",
            category = ToolCategoryId.BASIC_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.DISTANCE,
            keywords = listOf("distance", "inverse", "join", "azimuth", "hypotenuse")
        ),
        ToolModuleMeta(
            id = "traverse",
            moduleNumber = 4,
            title = "Traverse Computation",
            shortTitle = "Traverse",
            description = "Sequential multi-leg traverse propagation, coordinate schedule, and closure check.",
            category = ToolCategoryId.TRAVERSE_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.TRAVERSE,
            keywords = listOf("traverse", "sequential", "leg", "station", "schedule", "misclosure")
        ),
        ToolModuleMeta(
            id = "adjustment",
            moduleNumber = 5,
            title = "Traverse Adjustment",
            shortTitle = "Adjustment",
            description = "Stage 1 angular adjustment, linear misclosure, Bowditch & Transit Rule balancing.",
            category = ToolCategoryId.TRAVERSE_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.ADJUSTMENT,
            keywords = listOf("adjustment", "bowditch", "transit", "compass", "angular", "misclosure")
        ),
        ToolModuleMeta(
            id = "reports",
            moduleNumber = 6,
            title = "Survey Reports",
            shortTitle = "Reports",
            description = "Generate, preview, save, and export PDF & CSV surveying reports from saved computations.",
            category = ToolCategoryId.SURVEY_DOCUMENTATION,
            status = ModuleStatus.READY,
            route = ModuleRoute.REPORTS,
            keywords = listOf("report", "pdf", "csv", "export", "documentation")
        ),
        ToolModuleMeta(
            id = "converter",
            moduleNumber = 7,
            title = "Unit Converter",
            shortTitle = "Converter",
            description = "Exact conversions for distance, area, signed & normalized angles, and coordinate notation.",
            category = ToolCategoryId.SURVEY_UTILITIES,
            status = ModuleStatus.READY,
            route = ModuleRoute.CONVERTER,
            keywords = listOf("unit", "converter", "hectare", "acre", "feet", "radian", "gradian")
        ),
        ToolModuleMeta(
            id = "formulas",
            moduleNumber = 8,
            title = "Formula Library",
            shortTitle = "Formulas",
            description = "Offline technical reference covering 11 surveying disciplines with worked examples.",
            category = ToolCategoryId.SURVEY_UTILITIES,
            status = ModuleStatus.READY,
            route = ModuleRoute.FORMULAS,
            keywords = listOf("formula", "equation", "library", "reference", "worked", "example")
        ),
        ToolModuleMeta(
            id = "transformation",
            moduleNumber = 9,
            title = "Coordinate Transformation",
            shortTitle = "Transform",
            description = "2D Helmert Similarity, Affine, Rigid T+R, Translation & Rotation via least squares.",
            category = ToolCategoryId.SURVEY_UTILITIES,
            status = ModuleStatus.READY,
            route = ModuleRoute.TRANSFORMATION,
            keywords = listOf("transformation", "helmert", "affine", "rmse", "residuals", "datum")
        ),
        ToolModuleMeta(
            id = "area",
            moduleNumber = 10,
            title = "Area Computation",
            shortTitle = "Area",
            description = "Polygon area by coordinate (shoelace) method, perimeter, orientation & topology audit.",
            category = ToolCategoryId.ADVANCED_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.AREA,
            keywords = listOf("area", "shoelace", "polygon", "parcel", "perimeter", "topology")
        ),
        ToolModuleMeta(
            id = "horizontal-curve",
            moduleNumber = 11,
            title = "Horizontal Curve Computation",
            shortTitle = "Horizontal Curve",
            description = "Simple circular curve elements (T, L, LC, E, M), PC/PI/PT chainages, and proportional curve diagram.",
            category = ToolCategoryId.ADVANCED_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.HORIZONTAL_CURVE,
            keywords = listOf("curve", "horizontal", "radius", "tangent", "deflection", "chainage")
        ),
        ToolModuleMeta(
            id = "levelling",
            moduleNumber = 12,
            title = "Levelling Computation",
            shortTitle = "Levelling",
            description = "Height of Instrument and Rise & Fall reduction, arithmetic checks, misclosure, and adjustment.",
            category = ToolCategoryId.ADVANCED_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.LEVELLING,
            keywords = listOf("levelling", "backsight", "foresight", "elevation", "benchmark", "rise and fall", "hi")
        ),
        ToolModuleMeta(
            id = "setting-out",
            moduleNumber = 13,
            title = "Setting-Out Computation",
            shortTitle = "Setting-Out",
            description = "Polar stake-out angles and distances from instrument and backsight control stations.",
            category = ToolCategoryId.ADVANCED_SURVEYING,
            status = ModuleStatus.READY,
            route = ModuleRoute.SETTING_OUT,
            keywords = listOf("setting out", "stakeout", "polar", "backsight", "control station")
        )
    )

    val featuredTools: List<ToolModuleMeta> = modules.filter {
        it.moduleNumber in listOf(1, 2, 3, 4)
    }

    val readyModules: List<ToolModuleMeta> = modules.filter {
        it.status == ModuleStatus.READY && it.route != null
    }

    fun findByRoute(route: ModuleRoute): ToolModuleMeta? = modules.firstOrNull { it.route == route }
}
