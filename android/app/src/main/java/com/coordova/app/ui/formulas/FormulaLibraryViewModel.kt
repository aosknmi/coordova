package com.coordova.app.ui.formulas

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import com.coordova.app.data.local.FormulaPrefsRepository
import com.coordova.app.domain.surveying.FormulaCategory
import com.coordova.app.domain.surveying.FormulaLibrary
import com.coordova.app.domain.surveying.SurveyFormula

enum class FormulaViewFilter(val label: String) {
    ALL("All"),
    FAVOURITES("Favourites"),
    RECENT("Recent")
}

data class FormulaLibraryUiState(
    val searchQuery: String = "",
    val selectedCategory: FormulaCategory? = null,
    val viewFilter: FormulaViewFilter = FormulaViewFilter.ALL,
    val selectedFormulaId: String = FormulaLibrary.formulas.first().id,
    val favouriteIds: List<String> = emptyList(),
    val recentIds: List<String> = emptyList(),
    val storageError: String? = null
) {
    val filteredFormulas: List<SurveyFormula>
        get() {
            val base = FormulaLibrary.searchFormulas(searchQuery, selectedCategory)
            return when (viewFilter) {
                FormulaViewFilter.ALL -> base
                FormulaViewFilter.FAVOURITES -> {
                    val favSet = favouriteIds.toSet()
                    base.filter { favSet.contains(it.id) }
                }
                FormulaViewFilter.RECENT -> {
                    val orderMap = recentIds.withIndex().associate { it.value to it.index }
                    base.filter { orderMap.containsKey(it.id) }
                        .sortedBy { orderMap[it.id] ?: Int.MAX_VALUE }
                }
            }
        }

    val selectedFormula: SurveyFormula
        get() = FormulaLibrary.getFormulaById(selectedFormulaId)
            ?: filteredFormulas.firstOrNull()
            ?: FormulaLibrary.formulas.first()
}

class FormulaLibraryViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = FormulaPrefsRepository(application.applicationContext)

    var uiState by mutableStateOf(loadInitialState())
        private set

    private fun loadInitialState(): FormulaLibraryUiState {
        val prefs = repository.load()
        return FormulaLibraryUiState(
            favouriteIds = prefs.favouriteIds,
            recentIds = prefs.recentIds,
            storageError = repository.lastStorageError
        )
    }

    fun dismissStorageError() {
        uiState = uiState.copy(storageError = null)
    }

    fun updateSearchQuery(query: String) {
        val next = uiState.copy(searchQuery = query)
        uiState = ensureValidSelection(next)
    }

    fun selectCategory(category: FormulaCategory?) {
        val nextCategory = if (uiState.selectedCategory == category) null else category
        val next = uiState.copy(selectedCategory = nextCategory)
        uiState = ensureValidSelection(next)
    }

    fun setViewFilter(filter: FormulaViewFilter) {
        val next = uiState.copy(viewFilter = filter)
        uiState = ensureValidSelection(next)
    }

    fun resetFilters() {
        val next = uiState.copy(
            searchQuery = "",
            selectedCategory = null,
            viewFilter = FormulaViewFilter.ALL
        )
        uiState = ensureValidSelection(next)
    }

    fun openFormula(formulaId: String) {
        try {
            val updatedPrefs = repository.recordRecent(formulaId)
            uiState = uiState.copy(
                selectedFormulaId = formulaId,
                favouriteIds = updatedPrefs.favouriteIds,
                recentIds = updatedPrefs.recentIds,
                storageError = null
            )
        } catch (ex: Exception) {
            uiState = uiState.copy(
                selectedFormulaId = formulaId,
                storageError = ex.message ?: "Unable to persist recently viewed formula."
            )
        }
    }

    fun toggleFavourite(formulaId: String) {
        try {
            val updatedPrefs = repository.toggleFavourite(formulaId)
            uiState = uiState.copy(
                favouriteIds = updatedPrefs.favouriteIds,
                recentIds = updatedPrefs.recentIds,
                storageError = null
            )
        } catch (ex: Exception) {
            uiState = uiState.copy(
                storageError = ex.message ?: "Unable to save favourite formula preference."
            )
        }
    }

    private fun ensureValidSelection(state: FormulaLibraryUiState): FormulaLibraryUiState {
        val list = state.filteredFormulas
        return if (list.isNotEmpty() && list.none { it.id == state.selectedFormulaId }) {
            state.copy(selectedFormulaId = list.first().id)
        } else {
            state
        }
    }
}
