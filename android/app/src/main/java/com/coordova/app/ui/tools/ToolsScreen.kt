package com.coordova.app.ui.tools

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.coordova.app.domain.surveying.ModuleRoute
import com.coordova.app.domain.surveying.ModuleStatus
import com.coordova.app.domain.surveying.ToolCategoryId
import com.coordova.app.domain.surveying.ToolModuleMeta
import com.coordova.app.domain.surveying.ToolsCatalog
import com.coordova.app.ui.components.CoordovaEmptyStateCard
import com.coordova.app.ui.components.moduleIcon
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun ToolsScreen(
    onOpenModule: (ModuleRoute) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf<ToolCategoryId?>(null) }
    val collapsedMap = remember {
        mutableStateMapOf<ToolCategoryId, Boolean>()
    }

    val readyCount = remember { ToolsCatalog.modules.count { it.status == ModuleStatus.READY } }
    val devCount = remember { ToolsCatalog.modules.count { it.status == ModuleStatus.IN_DEVELOPMENT } }

    val filteredByCategory = remember(searchQuery, selectedCategory) {
        val q = searchQuery.trim().lowercase()
        ToolsCatalog.categories
            .filter { selectedCategory == null || it == selectedCategory }
            .mapNotNull { cat ->
                val mods = ToolsCatalog.modules.filter { mod ->
                    mod.category == cat && (
                        q.isEmpty() ||
                            mod.title.lowercase().contains(q) ||
                            mod.description.lowercase().contains(q) ||
                            mod.keywords.any { kw -> kw.contains(q) } ||
                            "module ${mod.moduleNumber}".contains(q)
                        )
                }
                if (mods.isEmpty()) null else cat to mods
            }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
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
                    Text(
                        text = "SURVEYING TOOLKIT · $readyCount READY · $devCount IN DEVELOPMENT",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = CoordovaTealDark
                    )
                    Text(
                        text = "Surveying Tools",
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Categorized field computation modules, traverse balancing, documentation, and technical references.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaMuted
                    )

                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("Search tools (e.g. Bowditch, Shoelace, WCB)...") },
                        leadingIcon = {
                            Icon(Icons.Outlined.Search, contentDescription = null, tint = CoordovaMuted)
                        },
                        trailingIcon = {
                            if (searchQuery.isNotEmpty()) {
                                IconButton(onClick = { searchQuery = "" }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear search")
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
                        FilterChip(
                            selected = selectedCategory == null,
                            onClick = { selectedCategory = null },
                            label = { Text("All Categories") }
                        )
                        ToolsCatalog.categories.forEach { cat ->
                            FilterChip(
                                selected = selectedCategory == cat,
                                onClick = {
                                    selectedCategory = if (selectedCategory == cat) null else cat
                                },
                                label = { Text(cat.shortTitle) }
                            )
                        }
                    }
                }
            }
        }

        if (filteredByCategory.isEmpty()) {
            item {
                CoordovaEmptyStateCard(
                    title = "No matching tools",
                    message = "No surveying modules matched \"$searchQuery\". Try clearing the search or category filter.",
                    actionLabel = "Reset Filters",
                    onAction = {
                        searchQuery = ""
                        selectedCategory = null
                    }
                )
            }
        } else {
            filteredByCategory.forEach { (category, modules) ->
                val isCollapsed = collapsedMap[category] == true && searchQuery.isBlank()
                item(key = category.name) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(
                            onClick = { collapsedMap[category] = !isCollapsed },
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "${category.title} (${modules.size})",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = CoordovaNavy
                                    )
                                    Text(
                                        text = category.subtitle,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CoordovaMuted
                                    )
                                }
                                Icon(
                                    imageVector = if (isCollapsed) Icons.Outlined.ExpandMore else Icons.Outlined.ExpandLess,
                                    contentDescription = if (isCollapsed) "Expand category" else "Collapse category",
                                    tint = CoordovaNavy
                                )
                            }
                        }

                        if (!isCollapsed) {
                            modules.forEach { mod ->
                                ToolModuleCard(
                                    module = mod,
                                    onClick = {
                                        mod.route?.let { onOpenModule(it) }
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolModuleCard(
    module: ToolModuleMeta,
    onClick: () -> Unit
) {
    val isReady = module.status == ModuleStatus.READY && module.route != null
    Card(
        onClick = onClick,
        enabled = isReady,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isReady) Color.White else Color(0xFFF8FAFC)
        ),
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (isReady) CoordovaNavy else Color(0xFFE2E8F0)
            ) {
                Icon(
                    imageVector = if (isReady) moduleIcon(module.id) else Icons.Outlined.Lock,
                    contentDescription = module.title,
                    tint = if (isReady) Color.White else CoordovaMuted,
                    modifier = Modifier
                        .padding(11.dp)
                        .size(20.dp)
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Module ${module.moduleNumber}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isReady) CoordovaTealDark else CoordovaMuted
                    )
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = if (isReady) Color(0xFFE9F8F5) else Color(0xFFFEF3C7)
                    ) {
                        Text(
                            text = module.status.label,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = if (isReady) CoordovaTealDark else Color(0xFF92400E),
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = module.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = if (isReady) CoordovaNavy else CoordovaMuted
                )
                Text(
                    text = module.description,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isReady) CoordovaCharcoal else CoordovaMuted
                )
            }

            if (isReady) {
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                    contentDescription = "Open ${module.title}",
                    tint = CoordovaTealDark,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
