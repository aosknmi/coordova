package com.coordova.app.ui.formulas

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.coordova.app.domain.surveying.FormulaCategory
import com.coordova.app.domain.surveying.FormulaLibrary
import com.coordova.app.domain.surveying.RelatedModule
import com.coordova.app.domain.surveying.SurveyFormula
import com.coordova.app.ui.components.CoordovaModuleHeader
import com.coordova.app.ui.theme.CoordovaCharcoal
import com.coordova.app.ui.theme.CoordovaMuted
import com.coordova.app.ui.theme.CoordovaNavy
import com.coordova.app.ui.theme.CoordovaTeal
import com.coordova.app.ui.theme.CoordovaTealDark

@Composable
fun FormulaLibraryScreen(
    onOpenRelatedModule: (RelatedModule) -> Unit,
    onBack: (() -> Unit)? = null,
    viewModel: FormulaLibraryViewModel = viewModel()
) {
    val state = viewModel.uiState
    val clipboard = LocalClipboardManager.current
    var copiedFormulaId by remember { mutableStateOf<String?>(null) }

    val filtered = state.filteredFormulas
    val selected = state.selectedFormula
    val isSelectedFavourite = state.favouriteIds.contains(selected.id)

    fun copyExpression(formula: SurveyFormula) {
        clipboard.setText(AnnotatedString(formula.expression))
        copiedFormulaId = formula.id
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CoordovaModuleHeader(
            moduleNumber = 8,
            categoryLabel = "Survey Utilities",
            title = "Surveying Formula Library",
            description = "${FormulaLibrary.formulas.size} verified equations across all 11 categories with worked arithmetic & limitations.",
            onBack = onBack,
            helpItems = emptyList()
        )

        if (state.storageError != null) {
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF1F2)),
                border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.WarningAmber,
                        contentDescription = "Storage Notice",
                        tint = Color(0xFFBE123C),
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = state.storageError,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF9F1239),
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { viewModel.dismissStorageError() }) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = "Dismiss",
                            tint = Color(0xFF9F1239),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }
        }

        // Quick View Mode Chips: All / Favourites / Recent
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilterChip(
                selected = state.viewFilter == FormulaViewFilter.ALL,
                onClick = { viewModel.setViewFilter(FormulaViewFilter.ALL) },
                label = { Text("All (${FormulaLibrary.formulas.size})") }
            )
            FilterChip(
                selected = state.viewFilter == FormulaViewFilter.FAVOURITES,
                onClick = { viewModel.setViewFilter(FormulaViewFilter.FAVOURITES) },
                label = { Text("Favourites (${state.favouriteIds.size})") }
            )
            FilterChip(
                selected = state.viewFilter == FormulaViewFilter.RECENT,
                onClick = { viewModel.setViewFilter(FormulaViewFilter.RECENT) },
                label = { Text("Recent (${state.recentIds.size})") }
            )
        }

        // Keyword Search Input
        OutlinedTextField(
            value = state.searchQuery,
            onValueChange = { viewModel.updateSearchQuery(it) },
            placeholder = { Text("Search formula, symbol, keyword (e.g. Bowditch, GSD, Rankine)...") },
            leadingIcon = {
                Icon(Icons.Outlined.Search, contentDescription = "Search", tint = CoordovaMuted)
            },
            trailingIcon = {
                if (state.searchQuery.isNotEmpty()) {
                    IconButton(onClick = { viewModel.updateSearchQuery("") }) {
                        Icon(Icons.Outlined.Close, contentDescription = "Clear search")
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        )

        // Category Filter Row (All 11 Categories)
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilterChip(
                selected = state.selectedCategory == null,
                onClick = { viewModel.selectCategory(null) },
                label = { Text("All 11 Categories") }
            )
            FormulaCategory.entries.forEach { cat ->
                val count = FormulaLibrary.formulas.count { it.category == cat }
                FilterChip(
                    selected = state.selectedCategory == cat,
                    onClick = { viewModel.selectCategory(cat) },
                    label = { Text("${cat.shortTitle} ($count)") }
                )
            }
        }

        // Matching Formulas Selector Strip
        if (filtered.isEmpty()) {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = when (state.viewFilter) {
                            FormulaViewFilter.FAVOURITES -> "No favourite formulas saved yet."
                            FormulaViewFilter.RECENT -> "No recently accessed formulas yet."
                            FormulaViewFilter.ALL -> "No formulas match your filter."
                        },
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = "Try resetting filters or selecting another surveying category.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaMuted
                    )
                    Button(
                        onClick = { viewModel.resetFilters() },
                        colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                    ) {
                        Text("Show All Formulas")
                    }
                }
            }
        } else {
            Text(
                text = "Select Formula (${filtered.size} matching)",
                style = MaterialTheme.typography.labelMedium,
                color = CoordovaMuted
            )

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                filtered.forEach { item ->
                    val isSelected = item.id == selected.id
                    val isFav = state.favouriteIds.contains(item.id)
                    Card(
                        onClick = {
                            copiedFormulaId = null
                            viewModel.openFormula(item.id)
                        },
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = BorderStroke(
                            width = if (isSelected) 2.dp else 1.dp,
                            color = if (isSelected) CoordovaTeal else Color(0xFFE2E8F0)
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.category.title,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = CoordovaTealDark
                                    )
                                    Text(
                                        text = item.title,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                IconButton(onClick = { viewModel.toggleFavourite(item.id) }) {
                                    Icon(
                                        imageVector = if (isFav) Icons.Outlined.Star else Icons.Outlined.StarBorder,
                                        contentDescription = if (isFav) "Remove favourite" else "Save favourite",
                                        tint = if (isFav) Color(0xFFD97706) else CoordovaMuted
                                    )
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFF8FAFC),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = item.expression,
                                    fontFamily = FontFamily.Monospace,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = CoordovaNavy,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(4.dp))

            // Detailed Formula Reference Card
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Text(
                        text = selected.category.title,
                        style = MaterialTheme.typography.labelMedium,
                        color = CoordovaTealDark
                    )
                    Text(
                        text = selected.title,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { viewModel.toggleFavourite(selected.id) },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(
                                imageVector = if (isSelectedFavourite) Icons.Outlined.Star else Icons.Outlined.StarBorder,
                                contentDescription = null,
                                tint = if (isSelectedFavourite) Color(0xFFD97706) else CoordovaNavy,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(if (isSelectedFavourite) "Saved" else "Favourite")
                        }

                        Button(
                            onClick = { copyExpression(selected) },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaNavy)
                        ) {
                            Icon(
                                imageVector = if (copiedFormulaId == selected.id) Icons.Outlined.Check else Icons.Outlined.ContentCopy,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(if (copiedFormulaId == selected.id) "Copied" else "Copy Formula")
                        }
                    }

                    // Prominent Expression Block
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = CoordovaNavy,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = selected.expression,
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.titleMedium,
                            color = Color.White,
                            modifier = Modifier.padding(16.dp)
                        )
                    }

                    Text(
                        text = "Units: ${selected.units}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = CoordovaMuted
                    )

                    HorizontalDivider(color = Color(0xFFF1F5F9))

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("When to Use", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = selected.whenToUse,
                            style = MaterialTheme.typography.bodyMedium,
                            color = CoordovaCharcoal
                        )
                    }

                    // Variables & Definitions
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Variable Definitions & Units", style = MaterialTheme.typography.titleMedium)
                        selected.variables.forEach { v ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0xFFF8FAFC),
                                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "${v.symbol} — ${v.name}",
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = CoordovaNavy
                                        )
                                        Text(
                                            text = v.units,
                                            fontFamily = FontFamily.Monospace,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = CoordovaTealDark
                                        )
                                    }
                                    Text(
                                        text = v.definition,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = CoordovaCharcoal
                                    )
                                }
                            }
                        }
                    }

                    // Worked Numerical Example
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFFF8FAFC),
                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "WORKED NUMERICAL EXAMPLE",
                                style = MaterialTheme.typography.labelMedium,
                                color = CoordovaTealDark
                            )
                            Text(
                                text = selected.workedExample.scenario,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = CoordovaNavy
                            )
                            selected.workedExample.steps.forEachIndexed { idx, step ->
                                Text(
                                    text = "${idx + 1}. $step",
                                    fontFamily = FontFamily.Monospace,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = CoordovaCharcoal
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color.White,
                                border = BorderStroke(1.dp, CoordovaTeal.copy(alpha = 0.45f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = "Final Result: ${selected.workedExample.finalResult}",
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = CoordovaNavy,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                        }
                    }

                    // Assumptions & Limitations
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFFFFBEB),
                        border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.WarningAmber,
                                contentDescription = null,
                                tint = Color(0xFFB45309),
                                modifier = Modifier.size(18.dp)
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "Assumptions & Limitations",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF78350F)
                                )
                                Text(
                                    text = selected.assumptionsAndLimitations,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = Color(0xFF78350F)
                                )
                            }
                        }
                    }

                    // Link to Related Coordova Computation Module
                    selected.relatedModule?.let { module ->
                        Button(
                            onClick = { onOpenRelatedModule(module) },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CoordovaTealDark),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(module.buttonLabel)
                            Spacer(modifier = Modifier.width(8.dp))
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}
