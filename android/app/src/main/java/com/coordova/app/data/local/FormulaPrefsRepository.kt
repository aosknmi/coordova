package com.coordova.app.data.local

import android.content.Context
import com.coordova.app.domain.surveying.FormulaLibrary
import org.json.JSONArray

data class FormulaPrefs(
    val favouriteIds: List<String> = emptyList(),
    val recentIds: List<String> = emptyList()
)

class FormulaPrefsRepository(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile
    var lastStorageError: String? = null
        private set

    fun load(): FormulaPrefs {
        val rawFav = prefs.getString(KEY_FAVOURITES, null)
        val rawRecent = prefs.getString(KEY_RECENT, null)
        val favParsed = deserializeIdsChecked(rawFav)
        val recParsed = deserializeIdsChecked(rawRecent)
        lastStorageError = if (favParsed == null || recParsed == null) {
            "Saved formula preferences could not be parsed cleanly; existing storage was preserved."
        } else {
            null
        }
        return FormulaPrefs(
            favouriteIds = favParsed ?: emptyList(),
            recentIds = recParsed ?: emptyList()
        )
    }

    private fun loadForMutation(): FormulaPrefs {
        val rawFav = prefs.getString(KEY_FAVOURITES, null)
        val rawRecent = prefs.getString(KEY_RECENT, null)
        val favParsed = deserializeIdsChecked(rawFav)
        val recParsed = deserializeIdsChecked(rawRecent)
        if (favParsed == null || recParsed == null) {
            throw IllegalStateException("Formula preferences storage is corrupted and was preserved from overwrite.")
        }
        return FormulaPrefs(favouriteIds = favParsed, recentIds = recParsed)
    }

    fun toggleFavourite(formulaId: String): FormulaPrefs {
        val current = loadForMutation()
        val nextFavs = FormulaLibrary.toggleFavouriteList(current.favouriteIds, formulaId)
        val updated = current.copy(favouriteIds = nextFavs)
        persist(updated)
        return updated
    }

    fun recordRecent(formulaId: String): FormulaPrefs {
        val current = loadForMutation()
        val nextRecent = FormulaLibrary.recordRecentList(current.recentIds, formulaId)
        val updated = current.copy(recentIds = nextRecent)
        persist(updated)
        return updated
    }

    private fun persist(state: FormulaPrefs) {
        val committed = prefs.edit()
            .putString(KEY_FAVOURITES, serializeIds(state.favouriteIds))
            .putString(KEY_RECENT, serializeIds(state.recentIds))
            .commit()
        if (!committed) {
            throw IllegalStateException("Unable to persist formula preferences to local storage.")
        }
        lastStorageError = null
    }

    companion object {
        private const val PREFS_NAME = "coordova_formula_prefs"
        private const val KEY_FAVOURITES = "favourite_ids"
        private const val KEY_RECENT = "recent_ids"

        fun serializeIds(ids: List<String>): String {
            val arr = JSONArray()
            ids.forEach { arr.put(it) }
            return arr.toString()
        }

        fun deserializeIdsChecked(raw: String?): List<String>? {
            if (raw.isNullOrBlank()) return emptyList()
            return try {
                val arr = JSONArray(raw)
                buildList {
                    for (i in 0 until arr.length()) {
                        val value = arr.optString(i, "")
                        if (value.isNotEmpty()) add(value)
                    }
                }
            } catch (_: Exception) {
                null
            }
        }

        fun deserializeIds(raw: String?): List<String> =
            deserializeIdsChecked(raw) ?: emptyList()
    }
}
