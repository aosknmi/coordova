package com.coordova.app.ui.projects

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.coordova.app.data.local.LocalProjectRepository
import com.coordova.app.data.local.SavedProjectRecord
import com.coordova.app.data.local.SurveyProjectRecord
import com.coordova.app.domain.surveying.SavedSurveyReport
import com.coordova.app.domain.surveying.SurveyReportGenerator
import com.coordova.app.ui.components.CoordovaEmptyStateCard
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaError
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

private val COMPUTATION_FILTERS = listOf(
    "ALL" to "All",
    "COORDINATE" to "Coordinate",
    "BEARING" to "Bearing",
    "DISTANCE" to "Distance",
    "TRAVERSE" to "Traverse",
    "TRAVERSE_ADJUSTMENT" to "Adjustment",
    "TRANSFORMATION" to "Transform",
    "AREA" to "Area",
    "HORIZONTAL_CURVE" to "Horiz. Curve",
    "LEVELLING" to "Levelling",
    "SETTING_OUT" to "Setting-Out"
)

@Composable
fun ProjectsScreen(
    projects: List<SurveyProjectRecord>,
    activeProjectId: String,
    savedRecords: List<SavedProjectRecord>,
    savedReports: List<SavedSurveyReport>,
    coordPrecision: Int = 4,
    distPrecision: Int = 4,
    openCreateTrigger: Int = 0,
    onSelectProject: (String) -> Unit,
    onCreateProject: (name: String, location: String) -> Unit,
    onUpdateProject: (id: String, name: String, location: String) -> Unit,
    onDeleteProject: (id: String) -> Unit,
    onLoadRecord: (SavedProjectRecord) -> Unit,
    onDeleteRecord: (String) -> Unit,
    onOpenReports: () -> Unit,
    onOpenTools: () -> Unit
) {
    var projectSearch by remember { mutableStateOf("") }
    var compSearch by remember { mutableStateOf("") }
    var selectedTypeFilter by remember { mutableStateOf("ALL") }

    var showCreateDialog by remember { mutableStateOf(false) }
    var editingProject by remember { mutableStateOf<SurveyProjectRecord?>(null) }
    var deleteProjectTarget by remember { mutableStateOf<SurveyProjectRecord?>(null) }
    var deleteRecordTarget by remember { mutableStateOf<SavedProjectRecord?>(null) }

    var draftName by remember { mutableStateOf("") }
    var draftLocation by remember { mutableStateOf("") }

    LaunchedEffect(openCreateTrigger) {
        if (openCreateTrigger > 0) {
            draftName = ""
            draftLocation = ""
            showCreateDialog = true
        }
    }

    val activeProject = remember(projects, activeProjectId) {
        projects.firstOrNull { it.id == activeProjectId } ?: projects.first()
    }

    val filteredProjects = remember(projects, projectSearch) {
        val q = projectSearch.trim().lowercase()
        if (q.isEmpty()) projects
        else projects.filter {
            it.name.lowercase().contains(q) || it.location.lowercase().contains(q)
        }
    }

    val projectRecords = remember(savedRecords, activeProject.id, compSearch, selectedTypeFilter) {
        val q = compSearch.trim().lowercase()
        savedRecords.filter { rec ->
            rec.projectId == activeProject.id &&
                (selectedTypeFilter == "ALL" || rec.type == selectedTypeFilter) &&
                (q.isEmpty() ||
                    rec.title.lowercase().contains(q) ||
                    rec.summary.lowercase().contains(q) ||
                    (rec.type == "SETTING_OUT" && (rec.payloadJson?.lowercase()?.contains(q) == true)))
        }
    }

    val totalRecordsInActive = remember(savedRecords, activeProject.id) {
        savedRecords.count { it.projectId == activeProject.id }
    }
    val totalReportsInActive = remember(savedReports, activeProject.id) {
        savedReports.count { it.projectId == activeProject.id }
    }

    if (showCreateDialog) {
        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("Create Survey Project", fontWeight = FontWeight.Bold, color = CoordovaNavy) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = draftName,
                        onValueChange = { draftName = it },
                        label = { Text("Project Name *") },
                        placeholder = { Text("e.g. Phase II Boundary Control") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = draftLocation,
                        onValueChange = { draftLocation = it },
                        label = { Text("Location / Datum") },
                        placeholder = { Text("e.g. Grid Zone 31N") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (draftName.trim().isNotEmpty()) {
                            onCreateProject(draftName, draftLocation)
                            showCreateDialog = false
                        }
                    },
                    enabled = draftName.trim().isNotEmpty(),
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                ) {
                    Text("Create")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCreateDialog = false }) { Text("Cancel") }
            }
        )
    }

    editingProject?.let { target ->
        AlertDialog(
            onDismissRequest = { editingProject = null },
            title = { Text("Edit Project Details", fontWeight = FontWeight.Bold, color = CoordovaNavy) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = draftName,
                        onValueChange = { draftName = it },
                        label = { Text("Project Name *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = draftLocation,
                        onValueChange = { draftLocation = it },
                        label = { Text("Location / Datum") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (draftName.trim().isNotEmpty()) {
                            onUpdateProject(target.id, draftName, draftLocation)
                            editingProject = null
                        }
                    },
                    enabled = draftName.trim().isNotEmpty(),
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                ) {
                    Text("Save Changes")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingProject = null }) { Text("Cancel") }
            }
        )
    }

    deleteProjectTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteProjectTarget = null },
            title = { Text("Delete Survey Project?") },
            text = {
                Text("Delete \"${target.name}\" and all its saved field computations? Saved report snapshots remain intact.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteProject(target.id)
                        deleteProjectTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                ) {
                    Text("Delete Project")
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteProjectTarget = null }) { Text("Cancel") }
            }
        )
    }

    deleteRecordTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteRecordTarget = null },
            title = { Text("Delete Saved Calculation?") },
            text = { Text("Remove \"${target.title}\" from ${activeProject.name}?") },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteRecord(target.id)
                        deleteRecordTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CoordovaError)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteRecordTarget = null }) { Text("Cancel") }
            }
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header + Create
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "WORKSPACE MANAGEMENT",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaTealDark
                            )
                            Text(
                                text = "Survey Projects",
                                style = MaterialTheme.typography.headlineMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Button(
                            onClick = {
                                draftName = ""
                                draftLocation = ""
                                showCreateDialog = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("New")
                        }
                    }

                    OutlinedTextField(
                        value = projectSearch,
                        onValueChange = { projectSearch = it },
                        placeholder = { Text("Search projects by name or location...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = CoordovaMuted) },
                        trailingIcon = {
                            if (projectSearch.isNotEmpty()) {
                                IconButton(onClick = { projectSearch = "" }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear search")
                                }
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        // Project Cards
        items(filteredProjects, key = { it.id }) { proj ->
            val isActive = proj.id == activeProject.id
            val calcCount = savedRecords.count { it.projectId == proj.id }
            val repCount = savedReports.count { it.projectId == proj.id }
            Card(
                onClick = { onSelectProject(proj.id) },
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (isActive) Color(0xFFF0FDFB) else Color.White
                ),
                border = BorderStroke(
                    width = if (isActive) 1.5.dp else 1.dp,
                    color = if (isActive) CoordovaTeal else Color(0xFFE2E8F0)
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            if (isActive) {
                                Icon(
                                    imageVector = Icons.Outlined.CheckCircle,
                                    contentDescription = "Active Project",
                                    tint = CoordovaTealDark,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Text(
                                text = proj.name,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                        }
                        Row {
                            IconButton(onClick = {
                                draftName = proj.name
                                draftLocation = proj.location
                                editingProject = proj
                            }) {
                                Icon(Icons.Outlined.Edit, contentDescription = "Edit project", tint = CoordovaNavy)
                            }
                            if (projects.size > 1) {
                                IconButton(onClick = { deleteProjectTarget = proj }) {
                                    Icon(Icons.Outlined.Delete, contentDescription = "Delete project", tint = CoordovaError)
                                }
                            }
                        }
                    }

                    Text(
                        text = "${proj.location} · Modified ${SurveyReportGenerator.formatDateTimeDisplay(proj.updatedAtMillis)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = CoordovaMuted
                    )
                    Text(
                        text = "$calcCount calculation(s) · $repCount report(s)",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (isActive) CoordovaTealDark else CoordovaCharcoal
                    )
                }
            }
        }

        // Active Project Computations Section
        item {
            Spacer(modifier = Modifier.height(4.dp))
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "SAVED COMPUTATIONS · ${activeProject.name}",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaTealDark
                            )
                            Text(
                                text = "$totalRecordsInActive Calculation(s) · $totalReportsInActive Report(s)",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaNavy
                            )
                        }
                        OutlinedButton(onClick = onOpenReports) {
                            Icon(Icons.Outlined.Description, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Reports")
                        }
                    }

                    OutlinedTextField(
                        value = compSearch,
                        onValueChange = { compSearch = it },
                        placeholder = { Text("Filter saved records...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = CoordovaMuted) },
                        trailingIcon = {
                            if (compSearch.isNotEmpty()) {
                                IconButton(onClick = { compSearch = "" }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear filter")
                                }
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        COMPUTATION_FILTERS.forEach { (id, label) ->
                            FilterChip(
                                selected = selectedTypeFilter == id,
                                onClick = { selectedTypeFilter = id },
                                label = { Text(label) }
                            )
                        }
                    }
                }
            }
        }

        if (projectRecords.isEmpty()) {
            item {
                CoordovaEmptyStateCard(
                    title = if (totalRecordsInActive == 0) "No computations in this project" else "No matching computations",
                    message = if (totalRecordsInActive == 0) {
                        "Calculations saved while \"${activeProject.name}\" is active will appear here for reopening or reporting."
                    } else {
                        "No saved computations matched your search or type filter."
                    },
                    actionLabel = if (totalRecordsInActive == 0) "Open Tools" else "Clear Filters",
                    onAction = {
                        if (totalRecordsInActive == 0) {
                            onOpenTools()
                        } else {
                            compSearch = ""
                            selectedTypeFilter = "ALL"
                        }
                    }
                )
            }
        } else {
            items(projectRecords, key = { it.id }) { rec ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = rec.type.replace('_', ' '),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = CoordovaTealDark
                            )
                            Text(
                                text = SurveyReportGenerator.formatDateTimeDisplay(rec.updatedAtMillis),
                                style = MaterialTheme.typography.labelSmall,
                                color = CoordovaMuted
                            )
                        }
                        Text(
                            text = rec.title,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = CoordovaNavy
                        )
                        Text(
                            text = LocalProjectRepository.formatRecordSummary(rec, coordPrecision, distPrecision),
                            style = MaterialTheme.typography.bodySmall,
                            color = CoordovaCharcoal
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Button(
                                onClick = { onLoadRecord(rec) },
                                colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                            ) {
                                Icon(Icons.Outlined.FolderOpen, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Open in Tool")
                            }
                            IconButton(onClick = { deleteRecordTarget = rec }) {
                                Icon(Icons.Outlined.Delete, contentDescription = "Delete record", tint = CoordovaError)
                            }
                        }
                    }
                }
            }
        }
    }
}
