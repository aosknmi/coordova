package com.coordova.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.Calculate
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import kotlinx.coroutines.launch
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.PreferencesRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyReportRepository
import com.coordova.app.domain.surveying.HorizontalCurvePersistence
import com.coordova.app.domain.surveying.ModuleRoute
import com.coordova.app.domain.surveying.RelatedModule
import com.coordova.app.domain.surveying.SurveyMath
import com.coordova.app.domain.surveying.ToolsCatalog
import com.coordova.app.ui.adjustment.TraverseAdjustmentScreen
import com.coordova.app.ui.adjustment.TraverseAdjustmentViewModel
import com.coordova.app.ui.area.AreaComputationScreen
import com.coordova.app.ui.area.AreaComputationViewModel
import com.coordova.app.ui.bearing.BearingCalculatorScreen
import com.coordova.app.ui.bearing.BearingViewModel
import com.coordova.app.ui.components.CoordovaLogoMark
import com.coordova.app.ui.components.CoordovaQuickCalcDialog
import com.coordova.app.ui.converter.UnitConverterScreen
import com.coordova.app.ui.converter.UnitConverterViewModel
import com.coordova.app.ui.coordinate.CoordinateCalculatorScreen
import com.coordova.app.ui.coordinate.CoordinateViewModel
import com.coordova.app.ui.curve.HorizontalCurveScreen
import com.coordova.app.ui.curve.HorizontalCurveViewModel
import com.coordova.app.ui.dashboard.DashboardScreen
import com.coordova.app.ui.distance.DistanceCalculatorScreen
import com.coordova.app.ui.distance.DistanceViewModel
import com.coordova.app.ui.formulas.FormulaLibraryScreen
import com.coordova.app.ui.levelling.LevellingScreen
import com.coordova.app.ui.levelling.LevellingViewModel
import com.coordova.app.ui.profile.ProfileScreen
import com.coordova.app.ui.projects.ProjectsScreen
import com.coordova.app.ui.reports.SurveyReportScreen
import com.coordova.app.ui.settingout.SettingOutScreen
import com.coordova.app.ui.settingout.SettingOutViewModel
import com.coordova.app.ui.theme.CoordovaBackground
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import com.coordova.app.ui.theme.CoordovaTheme
import com.coordova.app.ui.tools.ToolsScreen
import com.coordova.app.ui.transformation.CoordinateTransformScreen
import com.coordova.app.ui.transformation.CoordinateTransformViewModel
import com.coordova.app.ui.traverse.TraverseScreen
import com.coordova.app.ui.traverse.TraverseViewModel

private enum class ScreenRoute(val title: String, val moduleRoute: ModuleRoute? = null) {
    HOME("COORDOVA"),
    PROJECTS("Projects"),
    TOOLS("Tools"),
    REPORTS("Survey Reports", ModuleRoute.REPORTS),
    PROFILE("Profile"),
    COORDINATE("Coordinate Calculator", ModuleRoute.COORDINATE),
    BEARING("Bearing Calculator", ModuleRoute.BEARING),
    DISTANCE("Distance Calculator", ModuleRoute.DISTANCE),
    TRAVERSE("Traverse Computation", ModuleRoute.TRAVERSE),
    ADJUSTMENT("Traverse Adjustment", ModuleRoute.ADJUSTMENT),
    CONVERTER("Unit Converter", ModuleRoute.CONVERTER),
    FORMULAS("Formula Library", ModuleRoute.FORMULAS),
    TRANSFORMATION("Coordinate Transformation", ModuleRoute.TRANSFORMATION),
    AREA("Area Computation", ModuleRoute.AREA),
    HORIZONTAL_CURVE("Horizontal Curve Computation", ModuleRoute.HORIZONTAL_CURVE),
    LEVELLING("Levelling Computation", ModuleRoute.LEVELLING),
    SETTING_OUT("Setting-Out Computation", ModuleRoute.SETTING_OUT);

    fun isTopLevelTab(): Boolean =
        this == HOME || this == PROJECTS || this == TOOLS || this == REPORTS || this == PROFILE

    fun isToolModuleScreen(): Boolean =
        this == COORDINATE ||
            this == BEARING ||
            this == DISTANCE ||
            this == TRAVERSE ||
            this == ADJUSTMENT ||
            this == CONVERTER ||
            this == FORMULAS ||
            this == TRANSFORMATION ||
            this == AREA ||
            this == HORIZONTAL_CURVE ||
            this == LEVELLING ||
            this == SETTING_OUT
}

private fun ModuleRoute.toScreenRoute(): ScreenRoute = when (this) {
    ModuleRoute.COORDINATE -> ScreenRoute.COORDINATE
    ModuleRoute.BEARING -> ScreenRoute.BEARING
    ModuleRoute.DISTANCE -> ScreenRoute.DISTANCE
    ModuleRoute.TRAVERSE -> ScreenRoute.TRAVERSE
    ModuleRoute.ADJUSTMENT -> ScreenRoute.ADJUSTMENT
    ModuleRoute.REPORTS -> ScreenRoute.REPORTS
    ModuleRoute.CONVERTER -> ScreenRoute.CONVERTER
    ModuleRoute.FORMULAS -> ScreenRoute.FORMULAS
    ModuleRoute.TRANSFORMATION -> ScreenRoute.TRANSFORMATION
    ModuleRoute.AREA -> ScreenRoute.AREA
    ModuleRoute.HORIZONTAL_CURVE -> ScreenRoute.HORIZONTAL_CURVE
    ModuleRoute.LEVELLING -> ScreenRoute.LEVELLING
    ModuleRoute.SETTING_OUT -> ScreenRoute.SETTING_OUT
}

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repository = LocalProjectRepository(applicationContext)
        val reportRepository = SurveyReportRepository(applicationContext)
        val preferencesRepository = PreferencesRepository(applicationContext)

        setContent {
            CoordovaTheme {
                val coordinateVm: CoordinateViewModel = viewModel()
                val bearingVm: BearingViewModel = viewModel()
                val distanceVm: DistanceViewModel = viewModel()
                val traverseVm: TraverseViewModel = viewModel()
                val adjustmentVm: TraverseAdjustmentViewModel = viewModel()
                val transformVm: CoordinateTransformViewModel = viewModel()
                val areaVm: AreaComputationViewModel = viewModel()
                val horizontalCurveVm: HorizontalCurveViewModel = viewModel()
                val levellingVm: LevellingViewModel = viewModel()
                val settingOutVm: SettingOutViewModel = viewModel()
                val unitConverterVm: UnitConverterViewModel = viewModel()

                val backStack = remember { mutableStateListOf(ScreenRoute.HOME) }
                val currentRoute = backStack.last()

                var projects by remember { mutableStateOf(repository.loadProjects()) }
                var activeProjectId by remember { mutableStateOf(repository.loadActiveProjectId(projects)) }
                var savedRecords by remember { mutableStateOf(repository.loadRecords()) }
                var savedReports by remember { mutableStateOf(reportRepository.loadReports()) }
                var preferences by remember { mutableStateOf(preferencesRepository.loadPreferences()) }

                var showQuickCalcDialog by remember { mutableStateOf(false) }
                var createProjectTrigger by remember { mutableIntStateOf(0) }
                var pendingReportId by remember { mutableStateOf<String?>(null) }

                val snackbarHostState = remember { SnackbarHostState() }
                val coroutineScope = rememberCoroutineScope()

                fun reportStorageError(ex: Throwable?) {
                    val msg = ex?.message?.takeIf { it.isNotBlank() }
                        ?: "Unable to persist changes to local device storage."
                    coroutineScope.launch {
                        snackbarHostState.showSnackbar(msg)
                    }
                }

                val activeProject = remember(projects, activeProjectId) {
                    projects.firstOrNull { it.id == activeProjectId } ?: projects.first()
                }

                LaunchedEffect(Unit) {
                    val initialNotice = repository.consumeStorageError()
                        ?: preferencesRepository.consumeStorageError()
                    if (initialNotice != null) {
                        snackbarHostState.showSnackbar(initialNotice)
                    }
                }

                LaunchedEffect(preferences) {
                    coordinateVm.applyDefaults(preferences.defaultBearingSystem, preferences.defaultAngleFormat)
                    bearingVm.applyDefaults(preferences.defaultAngleFormat)
                    horizontalCurveVm.applyDefaults(preferences.defaultAngleFormat)
                    settingOutVm.applyDefaults(preferences.defaultAngleFormat)
                    unitConverterVm.applyDefaults(preferences.coordinatePrecision, preferences.distancePrecision)
                }

                fun navigateTo(route: ScreenRoute) {
                    if (backStack.lastOrNull() != route) {
                        backStack.add(route)
                    }
                }

                fun switchTopTab(tab: ScreenRoute) {
                    if (tab != ScreenRoute.REPORTS) {
                        pendingReportId = null
                    }
                    backStack.clear()
                    if (tab == ScreenRoute.HOME) {
                        backStack.add(ScreenRoute.HOME)
                    } else {
                        backStack.add(ScreenRoute.HOME)
                        backStack.add(tab)
                    }
                }

                fun popBack() {
                    if (backStack.size > 1) {
                        val removed = backStack.removeAt(backStack.lastIndex)
                        if (removed == ScreenRoute.REPORTS) {
                            pendingReportId = null
                        }
                    }
                }

                fun openToolsFromModule() {
                    val prev = backStack.getOrNull(backStack.lastIndex - 1)
                    if (prev == ScreenRoute.TOOLS) {
                        popBack()
                    } else {
                        switchTopTab(ScreenRoute.TOOLS)
                    }
                }

                fun openSavedRecordInModule(record: SavedProjectRecord) {
                    val payload = record.payloadJson ?: return
                    when (record.type) {
                        "COORDINATE" -> {
                            LocalProjectRepository.deserializeCoordinateResult(payload)?.let {
                                coordinateVm.loadSavedResult(it)
                                navigateTo(ScreenRoute.COORDINATE)
                            }
                        }
                        "BEARING" -> {
                            LocalProjectRepository.deserializeBearingResult(payload)?.let {
                                bearingVm.loadSavedRecord(it, preferences.defaultAngleFormat)
                                navigateTo(ScreenRoute.BEARING)
                            }
                        }
                        "DISTANCE" -> {
                            LocalProjectRepository.deserializeDistanceResult(payload)?.let {
                                distanceVm.loadSavedResult(it)
                                navigateTo(ScreenRoute.DISTANCE)
                            }
                        }
                        "TRAVERSE" -> {
                            LocalProjectRepository.deserializeTraverseInput(payload)?.let {
                                traverseVm.loadTraverseInput(it)
                                navigateTo(ScreenRoute.TRAVERSE)
                            }
                        }
                        "TRAVERSE_ADJUSTMENT" -> {
                            LocalProjectRepository.deserializeTraverseAdjustmentInput(payload)?.let {
                                adjustmentVm.loadSavedAdjustment(it)
                                navigateTo(ScreenRoute.ADJUSTMENT)
                            }
                        }
                        "TRANSFORMATION" -> {
                            LocalProjectRepository.deserializeTransformationInput(payload)?.let {
                                transformVm.loadSaved(it)
                                navigateTo(ScreenRoute.TRANSFORMATION)
                            }
                        }
                        "AREA" -> {
                            areaVm.loadSavedRecord(record)
                            navigateTo(ScreenRoute.AREA)
                        }
                        "HORIZONTAL_CURVE" -> {
                            if (horizontalCurveVm.loadSavedRecord(record)) {
                                navigateTo(ScreenRoute.HORIZONTAL_CURVE)
                            }
                        }
                        "LEVELLING" -> {
                            if (levellingVm.loadSavedRecord(record)) {
                                navigateTo(ScreenRoute.LEVELLING)
                            }
                        }
                        "SETTING_OUT" -> {
                            if (settingOutVm.loadSavedRecord(record, preferences.defaultAngleFormat)) {
                                navigateTo(ScreenRoute.SETTING_OUT)
                            }
                        }
                    }
                }

                BackHandler(enabled = backStack.size > 1) {
                    popBack()
                }

                if (showQuickCalcDialog) {
                    CoordovaQuickCalcDialog(
                        onDismiss = { showQuickCalcDialog = false },
                        onSelectModule = { modRoute ->
                            val target = modRoute.toScreenRoute()
                            if (target == ScreenRoute.REPORTS) {
                                switchTopTab(ScreenRoute.REPORTS)
                            } else {
                                navigateTo(target)
                            }
                        }
                    )
                }

                Scaffold(
                    containerColor = CoordovaBackground,
                    snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
                    topBar = {
                        TopAppBar(
                            title = {
                                if (currentRoute.isTopLevelTab()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        CoordovaLogoMark(size = 30.dp)
                                        Column {
                                            Text(
                                                text = if (currentRoute == ScreenRoute.HOME) "COORDOVA" else currentRoute.title,
                                                style = MaterialTheme.typography.titleMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = CoordovaNavy,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "Precision in Every Coordinate.",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = CoordovaTealDark,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                } else {
                                    val meta = currentRoute.moduleRoute?.let { ToolsCatalog.findByRoute(it) }
                                    val moduleLabel = meta?.let { "Module ${it.moduleNumber}" }
                                    Column {
                                        if (moduleLabel != null) {
                                            Text(
                                                text = moduleLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = CoordovaTealDark,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }
                                        Text(
                                            text = currentRoute.title,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = CoordovaNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            },
                            navigationIcon = {
                                if (!currentRoute.isTopLevelTab()) {
                                    IconButton(onClick = { popBack() }) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                            contentDescription = "Back",
                                            tint = CoordovaNavy
                                        )
                                    }
                                }
                            },
                            actions = {
                                TextButton(onClick = { showQuickCalcDialog = true }) {
                                    Icon(
                                        imageVector = Icons.Outlined.Calculate,
                                        contentDescription = "New Calculation",
                                        tint = CoordovaNavy,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text(
                                        text = "New Calc",
                                        color = CoordovaNavy,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            },
                            colors = TopAppBarDefaults.topAppBarColors(
                                containerColor = Color.White,
                                titleContentColor = CoordovaNavy
                            )
                        )
                    },
                    bottomBar = {
                        val navColors = NavigationBarItemDefaults.colors(
                            selectedIconColor = CoordovaNavy,
                            selectedTextColor = CoordovaNavy,
                            indicatorColor = CoordovaTeal.copy(alpha = 0.22f),
                            unselectedIconColor = CoordovaMuted,
                            unselectedTextColor = CoordovaMuted
                        )
                        NavigationBar(containerColor = Color.White) {
                            NavigationBarItem(
                                selected = currentRoute == ScreenRoute.HOME,
                                onClick = { switchTopTab(ScreenRoute.HOME) },
                                icon = { Icon(Icons.Outlined.Home, contentDescription = "Home") },
                                label = { Text("Home") },
                                colors = navColors
                            )
                            NavigationBarItem(
                                selected = currentRoute == ScreenRoute.PROJECTS,
                                onClick = { switchTopTab(ScreenRoute.PROJECTS) },
                                icon = { Icon(Icons.Outlined.Folder, contentDescription = "Projects") },
                                label = { Text("Projects") },
                                colors = navColors
                            )
                            NavigationBarItem(
                                selected = currentRoute == ScreenRoute.TOOLS || currentRoute.isToolModuleScreen(),
                                onClick = { switchTopTab(ScreenRoute.TOOLS) },
                                icon = { Icon(Icons.Outlined.Build, contentDescription = "Tools") },
                                label = { Text("Tools") },
                                colors = navColors
                            )
                            NavigationBarItem(
                                selected = currentRoute == ScreenRoute.REPORTS,
                                onClick = { switchTopTab(ScreenRoute.REPORTS) },
                                icon = { Icon(Icons.Outlined.Description, contentDescription = "Reports") },
                                label = { Text("Reports") },
                                colors = navColors
                            )
                            NavigationBarItem(
                                selected = currentRoute == ScreenRoute.PROFILE,
                                onClick = { switchTopTab(ScreenRoute.PROFILE) },
                                icon = { Icon(Icons.Outlined.Person, contentDescription = "Profile") },
                                label = { Text("Profile") },
                                colors = navColors
                            )
                        }
                    }
                ) { innerPadding ->
                    Box(modifier = Modifier.padding(innerPadding)) {
                        when (currentRoute) {
                            ScreenRoute.HOME -> DashboardScreen(
                                activeProject = activeProject,
                                projects = projects,
                                savedRecords = savedRecords,
                                savedReports = savedReports,
                                preferences = preferences,
                                onSelectProject = { projId ->
                                    runCatching { repository.setActiveProjectId(projId) }
                                        .onSuccess { activeProjectId = projId }
                                        .onFailure { reportStorageError(it) }
                                },
                                onOpenQuickCalc = { showQuickCalcDialog = true },
                                onCreateNewProject = {
                                    createProjectTrigger++
                                    switchTopTab(ScreenRoute.PROJECTS)
                                },
                                onOpenReports = { switchTopTab(ScreenRoute.REPORTS) },
                                onOpenTools = { switchTopTab(ScreenRoute.TOOLS) },
                                onOpenModule = { modRoute ->
                                    val target = modRoute.toScreenRoute()
                                    if (target == ScreenRoute.REPORTS) {
                                        switchTopTab(ScreenRoute.REPORTS)
                                    } else {
                                        navigateTo(target)
                                    }
                                },
                                onOpenSavedRecord = { rec -> openSavedRecordInModule(rec) },
                                onOpenSavedReport = { rep ->
                                    pendingReportId = rep.id
                                    switchTopTab(ScreenRoute.REPORTS)
                                }
                            )

                            ScreenRoute.PROJECTS -> ProjectsScreen(
                                projects = projects,
                                activeProjectId = activeProject.id,
                                savedRecords = savedRecords,
                                savedReports = savedReports,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                openCreateTrigger = createProjectTrigger,
                                onSelectProject = { projId ->
                                    runCatching { repository.setActiveProjectId(projId) }
                                        .onSuccess { activeProjectId = projId }
                                        .onFailure { reportStorageError(it) }
                                },
                                onCreateProject = { name, location ->
                                    runCatching {
                                        val updated = repository.createProject(name, location)
                                        projects = updated
                                        activeProjectId = repository.loadActiveProjectId(updated)
                                    }.onFailure { reportStorageError(it) }
                                },
                                onUpdateProject = { id, name, location ->
                                    runCatching {
                                        projects = repository.updateProject(id, name, location)
                                    }.onFailure { reportStorageError(it) }
                                },
                                onDeleteProject = { id ->
                                    runCatching {
                                        val (remainingProj, remainingRecs) = repository.deleteProject(id)
                                        projects = remainingProj
                                        savedRecords = remainingRecs
                                        activeProjectId = repository.loadActiveProjectId(remainingProj)
                                    }.onFailure { reportStorageError(it) }
                                },
                                onLoadRecord = { rec -> openSavedRecordInModule(rec) },
                                onDeleteRecord = { recId ->
                                    runCatching {
                                        savedRecords = repository.deleteRecord(recId)
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                },
                                onOpenReports = { switchTopTab(ScreenRoute.REPORTS) },
                                onOpenTools = { switchTopTab(ScreenRoute.TOOLS) }
                            )

                            ScreenRoute.TOOLS -> ToolsScreen(
                                onOpenModule = { modRoute ->
                                    val target = modRoute.toScreenRoute()
                                    if (target == ScreenRoute.REPORTS) {
                                        switchTopTab(ScreenRoute.REPORTS)
                                    } else {
                                        navigateTo(target)
                                    }
                                }
                            )

                            ScreenRoute.REPORTS -> SurveyReportScreen(
                                savedRecords = savedRecords,
                                projects = projects,
                                initialReportId = pendingReportId,
                                defaultSurveyorName = preferences.surveyorName,
                                defaultOrganization = preferences.organization,
                                onReportsChanged = {
                                    savedReports = reportRepository.loadReports()
                                }
                            )

                            ScreenRoute.PROFILE -> ProfileScreen(
                                preferences = preferences,
                                projectCount = projects.size,
                                recordCount = savedRecords.size,
                                reportCount = savedReports.size,
                                onUpdatePreferences = { updated ->
                                    runCatching {
                                        preferences = preferencesRepository.savePreferences(updated)
                                    }.onFailure { reportStorageError(it) }
                                },
                                onResetPreferences = {
                                    runCatching {
                                        preferences = preferencesRepository.resetPreferences()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.COORDINATE -> CoordinateCalculatorScreen(
                                viewModel = coordinateVm,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveResult = { res ->
                                    val cPrec = preferences.coordinatePrecision
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "COORDINATE",
                                                title = "${res.startStation} -> ${res.targetStation}",
                                                summary = "E ${SurveyMath.formatFixedClean(res.newEasting, cPrec)}, N ${SurveyMath.formatFixedClean(res.newNorthing, cPrec)}",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeCoordinateResult(res),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.BEARING -> BearingCalculatorScreen(
                                viewModel = bearingVm,
                                onBack = { openToolsFromModule() },
                                onSaveResult = { res ->
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "BEARING",
                                                title = "${res.label}: ${res.primaryValue}",
                                                summary = "${res.inputDisplay} -> ${res.primaryValue}",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeBearingResult(res),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.DISTANCE -> DistanceCalculatorScreen(
                                viewModel = distanceVm,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveResult = { res ->
                                    val dPrec = preferences.distancePrecision
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "DISTANCE",
                                                title = "${res.pointAName} <-> ${res.pointBName}",
                                                summary = "D ${SurveyMath.formatFixedClean(res.distance, dPrec)}m, WCB ${res.wcbDms.formatted()}",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeDistanceResult(res),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.TRAVERSE -> TraverseScreen(
                                viewModel = traverseVm,
                                savedTraverses = savedRecords.filter { it.type == "TRAVERSE" },
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveTraverse = { input, res ->
                                    val finalRow = res.schedule.last()
                                    val dPrec = preferences.distancePrecision
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "TRAVERSE",
                                                title = res.traverseName,
                                                summary = "${res.legs.size} legs · ${res.startStation} -> ${finalRow.station} · D ${SurveyMath.formatFixedClean(res.totalDistanceMetres, dPrec)} m",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeTraverseInput(input),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.ADJUSTMENT -> TraverseAdjustmentScreen(
                                viewModel = adjustmentVm,
                                savedSequentialTraverses = savedRecords.filter { it.type == "TRAVERSE" },
                                savedAdjustments = savedRecords.filter { it.type == "TRAVERSE_ADJUSTMENT" },
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveAdjustment = { input, res ->
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "TRAVERSE_ADJUSTMENT",
                                                title = res.projectName,
                                                summary = "${res.traverseType.label} · ${res.selectedMethod.label} · ${res.relativePrecision.formatted}",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeTraverseAdjustmentInput(input),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.CONVERTER -> UnitConverterScreen(
                                viewModel = unitConverterVm,
                                onBack = { openToolsFromModule() }
                            )

                            ScreenRoute.FORMULAS -> FormulaLibraryScreen(
                                onBack = { openToolsFromModule() },
                                onOpenRelatedModule = { module ->
                                    val target = when (module) {
                                        RelatedModule.COORDINATE -> ScreenRoute.COORDINATE
                                        RelatedModule.BEARING -> ScreenRoute.BEARING
                                        RelatedModule.DISTANCE -> ScreenRoute.DISTANCE
                                        RelatedModule.TRAVERSE -> ScreenRoute.TRAVERSE
                                        RelatedModule.ADJUSTMENT -> ScreenRoute.ADJUSTMENT
                                        RelatedModule.REPORTS -> ScreenRoute.REPORTS
                                        RelatedModule.CONVERTER -> ScreenRoute.CONVERTER
                                    }
                                    if (target == ScreenRoute.REPORTS) {
                                        switchTopTab(ScreenRoute.REPORTS)
                                    } else {
                                        navigateTo(target)
                                    }
                                }
                            )

                            ScreenRoute.TRANSFORMATION -> CoordinateTransformScreen(
                                viewModel = transformVm,
                                savedRecords = savedRecords,
                                coordPrecision = preferences.coordinatePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveTransformation = { input, res ->
                                    val rPrec = preferences.coordinatePrecision.coerceAtLeast(4)
                                    val rmseText = res.accuracy.rmsePlanar?.let {
                                        "RMSE ${SurveyMath.formatFixedClean(it, rPrec)} m"
                                    } ?: "Direct"
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "TRANSFORMATION",
                                                title = res.transformationName,
                                                summary = "${res.methodInfo.shortTitle} · ${res.accuracy.controlPointCount} CP · $rmseText",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializeTransformationInput(input),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.AREA -> AreaComputationScreen(
                                viewModel = areaVm,
                                savedRecords = savedRecords,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                onBack = { openToolsFromModule() },
                                onSaveArea = { input, res ->
                                    val cPrec = preferences.coordinatePrecision
                                    val dPrec = preferences.distancePrecision
                                    runCatching {
                                        savedRecords = repository.saveRecord(
                                            SavedProjectRecord(
                                                id = System.currentTimeMillis().toString(),
                                                type = "AREA",
                                                title = res.parcelName,
                                                summary = "${SurveyMath.formatFixedClean(res.absoluteAreaSqMetres, cPrec)} m² · ${res.vertexCount} vertices · P ${SurveyMath.formatFixedClean(res.perimeterMetres, dPrec)} m",
                                                timestampMillis = System.currentTimeMillis(),
                                                payloadJson = LocalProjectRepository.serializePolygonAreaInput(input),
                                                projectId = activeProject.id
                                            )
                                        )
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                }
                            )

                            ScreenRoute.HORIZONTAL_CURVE -> HorizontalCurveScreen(
                                viewModel = horizontalCurveVm,
                                distPrecision = preferences.distancePrecision,
                                projects = projects,
                                activeProjectId = activeProject.id,
                                savedRecords = savedRecords,
                                onSaveCurve = { projId, title, input, res ->
                                    runCatching {
                                        val now = System.currentTimeMillis()
                                        val dPrec = preferences.distancePrecision
                                        val cleanTitle = title.trim().ifEmpty { res.curveName }
                                        val newRecord = SavedProjectRecord(
                                            id = "hc-$now-${(100..999).random()}",
                                            type = "HORIZONTAL_CURVE",
                                            title = cleanTitle,
                                            summary = HorizontalCurvePersistence.formatCurveSummary(res, dPrec),
                                            timestampMillis = now,
                                            updatedAtMillis = now,
                                            payloadJson = LocalProjectRepository.serializeHorizontalCurvePayload(input, res),
                                            projectId = projId
                                        )
                                        savedRecords = repository.saveRecord(newRecord)
                                        projects = repository.loadProjects()
                                        savedRecords.firstOrNull { it.id == newRecord.id } ?: newRecord
                                    }.getOrElse {
                                        reportStorageError(it)
                                        null
                                    }
                                },
                                onUpdateCurve = { recId, projId, title, input, res ->
                                    runCatching {
                                        val now = System.currentTimeMillis()
                                        val dPrec = preferences.distancePrecision
                                        val existing = savedRecords.firstOrNull { it.id == recId }
                                            ?: return@runCatching null
                                        val cleanTitle = title.trim().ifEmpty { res.curveName }
                                        val updatedEntry = existing.copy(
                                            projectId = projId,
                                            title = cleanTitle,
                                            summary = HorizontalCurvePersistence.formatCurveSummary(res, dPrec),
                                            updatedAtMillis = now,
                                            payloadJson = LocalProjectRepository.serializeHorizontalCurvePayload(input, res)
                                        )
                                        savedRecords = repository.updateRecord(updatedEntry)
                                        projects = repository.loadProjects()
                                        savedRecords.firstOrNull { it.id == recId } ?: updatedEntry
                                    }.getOrElse {
                                        reportStorageError(it)
                                        null
                                    }
                                },
                                onDeleteRecord = { recId ->
                                    runCatching {
                                        savedRecords = repository.deleteRecord(recId)
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                },
                                onBack = { openToolsFromModule() }
                            )

                            ScreenRoute.LEVELLING -> LevellingScreen(
                                viewModel = levellingVm,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                projects = projects,
                                activeProjectId = activeProject.id,
                                savedRecords = savedRecords,
                                onSaveLevelling = { projId, title, input, res, adjTol ->
                                    runCatching {
                                        val saved = repository.saveLevellingRecord(
                                            projectId = projId,
                                            title = title,
                                            input = input,
                                            result = res,
                                            adjustmentTolerance = adjTol,
                                            coordPrecision = preferences.coordinatePrecision,
                                            distancePrecision = preferences.distancePrecision
                                        )
                                        savedRecords = repository.loadRecords()
                                        projects = repository.loadProjects()
                                        saved
                                    }.getOrElse {
                                        reportStorageError(it)
                                        null
                                    }
                                },
                                onUpdateLevelling = { recId, projId, title, input, res, adjTol ->
                                    runCatching {
                                        val updated = repository.updateLevellingRecord(
                                            recordId = recId,
                                            projectId = projId,
                                            title = title,
                                            input = input,
                                            result = res,
                                            adjustmentTolerance = adjTol,
                                            coordPrecision = preferences.coordinatePrecision,
                                            distancePrecision = preferences.distancePrecision
                                        )
                                        savedRecords = repository.loadRecords()
                                        projects = repository.loadProjects()
                                        updated
                                    }.getOrElse {
                                        reportStorageError(it)
                                        null
                                    }
                                },
                                onDeleteRecord = { recId ->
                                    runCatching {
                                        savedRecords = repository.deleteLevellingRecord(recId)
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                },
                                onBack = { openToolsFromModule() }
                            )

                            ScreenRoute.SETTING_OUT -> SettingOutScreen(
                                viewModel = settingOutVm,
                                coordPrecision = preferences.coordinatePrecision,
                                distPrecision = preferences.distancePrecision,
                                projects = projects,
                                activeProjectId = activeProject.id,
                                savedRecords = savedRecords,
                                defaultSurveyorName = preferences.surveyorName,
                                defaultOrganization = preferences.organization,
                                onSaveSettingOut = { projId, payload ->
                                    val saved = repository.saveSettingOutRecord(
                                        projectId = projId,
                                        title = payload.title,
                                        uiMode = payload.uiMode,
                                        coordinateInput = payload.coordinateInput,
                                        polarInput = payload.polarInput,
                                        result = payload.result,
                                        stationElevation = payload.stationElevation,
                                        notes = payload.notes,
                                        coordPrecision = preferences.coordinatePrecision,
                                        distancePrecision = preferences.distancePrecision
                                    )
                                    if (saved == null) {
                                        repository.consumeStorageError()?.let { msg ->
                                            reportStorageError(IllegalStateException(msg))
                                        }
                                    } else {
                                        savedRecords = repository.loadRecords()
                                        projects = repository.loadProjects()
                                    }
                                    saved
                                },
                                onUpdateSettingOut = { recId, projId, payload ->
                                    val updated = repository.updateSettingOutRecord(
                                        recordId = recId,
                                        projectId = projId,
                                        title = payload.title,
                                        uiMode = payload.uiMode,
                                        coordinateInput = payload.coordinateInput,
                                        polarInput = payload.polarInput,
                                        result = payload.result,
                                        stationElevation = payload.stationElevation,
                                        notes = payload.notes,
                                        coordPrecision = preferences.coordinatePrecision,
                                        distancePrecision = preferences.distancePrecision
                                    )
                                    if (updated == null) {
                                        repository.consumeStorageError()?.let { msg ->
                                            reportStorageError(IllegalStateException(msg))
                                        }
                                    } else {
                                        savedRecords = repository.loadRecords()
                                        projects = repository.loadProjects()
                                    }
                                    updated
                                },
                                onDuplicateSettingOut = { recId ->
                                    val dup = repository.duplicateSettingOutRecord(
                                        recordId = recId,
                                        coordPrecision = preferences.coordinatePrecision,
                                        distancePrecision = preferences.distancePrecision
                                    )
                                    if (dup == null) {
                                        repository.consumeStorageError()?.let { msg ->
                                            reportStorageError(IllegalStateException(msg))
                                        }
                                    } else {
                                        savedRecords = repository.loadRecords()
                                        projects = repository.loadProjects()
                                    }
                                    dup
                                },
                                onDeleteRecord = { recId ->
                                    runCatching {
                                        savedRecords = repository.deleteSettingOutRecord(recId)
                                        projects = repository.loadProjects()
                                    }.onFailure { reportStorageError(it) }
                                },
                                onSaveGeneratedReport = { rType, meta, rec ->
                                    runCatching {
                                        val created = reportRepository.createAndSaveReport(
                                            reportType = rType,
                                            metadata = meta,
                                            sourceRecords = listOf(rec)
                                        )
                                        savedReports = reportRepository.loadReports()
                                        created
                                    }.onFailure { reportStorageError(it) }.getOrThrow()
                                },
                                onOpenReport = { repId ->
                                    pendingReportId = repId
                                    switchTopTab(ScreenRoute.REPORTS)
                                },
                                onBack = { openToolsFromModule() }
                            )
                        }
                    }
                }
            }
        }
    }
}
