package com.coordova.app.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.Calculate
import androidx.compose.material.icons.outlined.CreateNewFolder
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.History
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.coordova.app.data.local.CoordovaPreferences
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.domain.surveying.ModuleRoute
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.domain.surveying.ToolsCatalog
import com.coordova.app.ui.components.CoordovaEmptyStateCard
import com.coordova.app.ui.components.CoordovaLogoMark
import com.coordova.app.ui.components.moduleIcon
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark
import kotlinx.coroutines.launch

private sealed interface DashboardActivityItem {
    val id: String
    val timestampMillis: Long
    val badge: String
    val title: String
    val subtitle: String

    data class Computation(
        override val id: String,
        override val timestampMillis: Long,
        override val badge: String,
        override val title: String,
        override val subtitle: String,
        val record: SavedProjectRecord
    ) : DashboardActivityItem

    data class Report(
        override val id: String,
        override val timestampMillis: Long,
        override val badge: String,
        override val title: String,
        override val subtitle: String,
        val report: SavedSurveyReport
    ) : DashboardActivityItem
}

@Composable
fun DashboardScreen(
    activeProject: SurveyProjectRecord,
    projects: List<SurveyProjectRecord>,
    savedRecords: List<SavedProjectRecord>,
    savedReports: List<SavedSurveyReport>,
    preferences: CoordovaPreferences,
    onSelectProject: (String) -> Unit,
    onOpenQuickCalc: () -> Unit,
    onCreateNewProject: () -> Unit,
    onOpenReports: () -> Unit,
    onOpenTools: () -> Unit,
    onOpenModule: (ModuleRoute) -> Unit,
    onOpenSavedRecord: (SavedProjectRecord) -> Unit,
    onOpenSavedReport: (SavedSurveyReport) -> Unit
) {
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var projectMenuExpanded by remember { mutableStateOf(false) }

    val activeProjectCalcs = remember(savedRecords, activeProject.id) {
        savedRecords.count { it.projectId == activeProject.id }
    }

    val recentActivity = remember(savedRecords, savedReports, projects, preferences) {
        val projLookup = projects.associateBy { it.id }
        val calcItems = savedRecords.map { rec ->
            val projName = projLookup[rec.projectId]?.name ?: "Project"
            val formattedSummary = LocalProjectRepository.formatRecordSummary(
                rec,
                preferences.coordinatePrecision,
                preferences.distancePrecision
            )
            DashboardActivityItem.Computation(
                id = "calc-${rec.id}",
                timestampMillis = rec.updatedAtMillis,
                badge = rec.type.replace('_', ' '),
                title = rec.title,
                subtitle = "$projName · $formattedSummary",
                record = rec
            )
        }
        val reportItems = savedReports.map { rep ->
            DashboardActivityItem.Report(
                id = "rep-${rep.id}",
                timestampMillis = rep.updatedAtMillis,
                badge = "REPORT",
                title = rep.metadata.reportTitle,
                subtitle = "${rep.reportType.title} · ${rep.sourceComputationIds.size} source(s)",
                report = rep
            )
        }
        (calcItems + reportItems)
            .sortedByDescending { it.timestampMillis }
            .take(6)
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // 1. Header Banner (NO fake notification icon)
        item {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = CoordovaNavy,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        CoordovaLogoMark(size = 42.dp, inverted = true)
                        Column(modifier = Modifier.weight(1f)) {
                            val greeting = preferences.surveyorName.trim().let {
                                if (it.isNotEmpty()) "Welcome back, $it" else "Welcome back"
                            }
                            Text(
                                text = greeting,
                                style = MaterialTheme.typography.labelMedium,
                                color = CoordovaTeal
                            )
                            Text(
                                text = "COORDOVA",
                                style = MaterialTheme.typography.headlineMedium,
                                color = Color.White,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Precision in Every Coordinate.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White.copy(alpha = 0.85f)
                            )
                        }
                    }

                    // Active Project Switcher
                    Box {
                        Surface(
                            onClick = { projectMenuExpanded = true },
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White.copy(alpha = 0.10f),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.22f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "ACTIVE PROJECT · $activeProjectCalcs SAVED",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = CoordovaTeal,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        text = activeProject.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Icon(
                                    imageVector = Icons.Outlined.ExpandMore,
                                    contentDescription = "Switch Active Project",
                                    tint = Color.White
                                )
                            }
                        }

                        DropdownMenu(
                            expanded = projectMenuExpanded,
                            onDismissRequest = { projectMenuExpanded = false }
                        ) {
                            projects.forEach { proj ->
                                DropdownMenuItem(
                                    text = {
                                        Column {
                                            Text(
                                                text = proj.name,
                                                fontWeight = if (proj.id == activeProject.id) FontWeight.Bold else FontWeight.Normal,
                                                color = CoordovaNavy
                                            )
                                            Text(
                                                text = proj.location,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = CoordovaMuted
                                            )
                                        }
                                    },
                                    onClick = {
                                        onSelectProject(proj.id)
                                        projectMenuExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }

        // 2. Real Overview Statistics Row
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OverviewStatCard(
                    label = "Total Projects",
                    value = projects.size.toString(),
                    modifier = Modifier.weight(1f)
                )
                OverviewStatCard(
                    label = "Calculations",
                    value = savedRecords.size.toString(),
                    modifier = Modifier.weight(1f)
                )
                OverviewStatCard(
                    label = "Reports",
                    value = savedReports.size.toString(),
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // 3. Quick Actions Grid (4 functional actions)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Quick Actions",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    QuickActionTile(
                        title = "New Calculation",
                        subtitle = "Launch calculator",
                        icon = Icons.Outlined.Calculate,
                        highlight = true,
                        onClick = onOpenQuickCalc,
                        modifier = Modifier.weight(1f)
                    )
                    QuickActionTile(
                        title = "New Project",
                        subtitle = "Create workspace",
                        icon = Icons.Outlined.CreateNewFolder,
                        highlight = false,
                        onClick = onCreateNewProject,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    QuickActionTile(
                        title = "View Reports",
                        subtitle = "${savedReports.size} saved",
                        icon = Icons.Outlined.Description,
                        highlight = false,
                        onClick = onOpenReports,
                        modifier = Modifier.weight(1f)
                    )
                    QuickActionTile(
                        title = "Recent Activity",
                        subtitle = "Jump to log",
                        icon = Icons.Outlined.History,
                        highlight = false,
                        onClick = {
                            scope.launch {
                                listState.animateScrollToItem(4)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // 4. Featured Tools (2-Column Grid: Coordinate, Bearing, Distance, Traverse)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Featured Tools",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold
                    )
                    TextButton(onClick = onOpenTools) {
                        Icon(
                            imageVector = Icons.Outlined.Build,
                            contentDescription = null,
                            tint = CoordovaTealDark,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("All Tools", color = CoordovaTealDark, fontWeight = FontWeight.SemiBold)
                    }
                }

                val featured = ToolsCatalog.featuredTools
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    for (rowIndex in featured.indices step 2) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            val left = featured[rowIndex]
                            FeaturedToolCard(
                                title = left.shortTitle,
                                subtitle = "Module ${left.moduleNumber}",
                                icon = moduleIcon(left.id),
                                onClick = { left.route?.let(onOpenModule) },
                                modifier = Modifier.weight(1f)
                            )
                            val right = featured.getOrNull(rowIndex + 1)
                            if (right != null) {
                                FeaturedToolCard(
                                    title = right.shortTitle,
                                    subtitle = "Module ${right.moduleNumber}",
                                    icon = moduleIcon(right.id),
                                    onClick = { right.route?.let(onOpenModule) },
                                    modifier = Modifier.weight(1f)
                                )
                            } else {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        // 5. Recent Activity Section (real items + honest empty state)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Recent Activity",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "${recentActivity.size} recent",
                        style = MaterialTheme.typography.labelMedium,
                        color = CoordovaMuted
                    )
                }

                if (recentActivity.isEmpty()) {
                    CoordovaEmptyStateCard(
                        title = "No field computations yet",
                        message = "Run a calculation in any surveying tool and save it to your active project to populate your activity log.",
                        actionLabel = "Browse Tools",
                        onAction = onOpenTools
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        recentActivity.forEach { item ->
                            Card(
                                onClick = {
                                    when (item) {
                                        is DashboardActivityItem.Computation -> onOpenSavedRecord(item.record)
                                        is DashboardActivityItem.Report -> onOpenSavedReport(item.report)
                                    }
                                },
                                shape = RoundedCornerShape(16.dp),
                                colors = CardDefaults.cardColors(containerColor = Color.White),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Text(
                                                text = item.badge,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = CoordovaTealDark
                                            )
                                            Text(
                                                text = SurveyReportGenerator.formatDateTimeDisplay(item.timestampMillis),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = CoordovaMuted
                                            )
                                        }
                                        Spacer(modifier = Modifier.height(2.dp))
                                        Text(
                                            text = item.title,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = CoordovaNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = item.subtitle,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = CoordovaCharcoal,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                        contentDescription = "Open item",
                                        tint = CoordovaMuted,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun OverviewStatCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = CoordovaNavy
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = CoordovaMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun QuickActionTile(
    title: String,
    subtitle: String,
    icon: ImageVector,
    highlight: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (highlight) CoordovaNavy else Color.White
        ),
        border = if (highlight) null else BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (highlight) CoordovaTeal else Color(0xFFF4F6F9)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = CoordovaNavy,
                    modifier = Modifier
                        .padding(8.dp)
                        .size(18.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = if (highlight) Color.White else CoordovaNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (highlight) Color.White.copy(alpha = 0.78f) else CoordovaMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun FeaturedToolCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(shape = RoundedCornerShape(12.dp), color = CoordovaNavy) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = Color.White,
                    modifier = Modifier
                        .padding(10.dp)
                        .size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = CoordovaTealDark,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = CoordovaNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
