package com.coordova.app.data.local

import android.content.Context
import com.coordova.app.domain.surveying.AngleFormat
import com.coordova.app.domain.surveying.AreaConvertUnit
import com.coordova.app.domain.surveying.BearingSystem
import com.coordova.app.domain.surveying.DistanceUnit
import org.json.JSONObject

data class CoordovaPreferences(
    val surveyorName: String = "",
    val organization: String = "",
    val defaultDistanceUnit: DistanceUnit = DistanceUnit.METRES,
    val defaultAreaUnit: AreaConvertUnit = AreaConvertUnit.SQ_METRES,
    val defaultBearingSystem: BearingSystem = BearingSystem.WCB,
    val defaultAngleFormat: AngleFormat = AngleFormat.DECIMAL,
    val coordinatePrecision: Int = 4,
    val distancePrecision: Int = 4
)

class PreferencesRepository(context: Context) {
    private val prefs = context.getSharedPreferences("coordova_preferences", Context.MODE_PRIVATE)
    private val keyJson = "preferences_v1_json"

    @Volatile
    var lastStorageError: String? = null
        private set

    fun consumeStorageError(): String? {
        val msg = lastStorageError
        lastStorageError = null
        return msg
    }

    fun loadPreferences(): CoordovaPreferences {
        val raw = prefs.getString(keyJson, null) ?: return CoordovaPreferences()
        return try {
            val obj = JSONObject(raw)
            val coordPrec = obj.optInt("coordinatePrecision", 4).let {
                if (it in listOf(2, 3, 4, 6)) it else 4
            }
            val distPrec = obj.optInt("distancePrecision", 4).let {
                if (it in listOf(2, 3, 4)) it else 4
            }
            lastStorageError = null
            CoordovaPreferences(
                surveyorName = obj.optString("surveyorName", ""),
                organization = obj.optString("organization", ""),
                defaultDistanceUnit = runCatching {
                    DistanceUnit.valueOf(obj.optString("defaultDistanceUnit", DistanceUnit.METRES.name))
                }.getOrDefault(DistanceUnit.METRES),
                defaultAreaUnit = runCatching {
                    AreaConvertUnit.valueOf(obj.optString("defaultAreaUnit", AreaConvertUnit.SQ_METRES.name))
                }.getOrDefault(AreaConvertUnit.SQ_METRES),
                defaultBearingSystem = runCatching {
                    BearingSystem.valueOf(obj.optString("defaultBearingSystem", BearingSystem.WCB.name))
                }.getOrDefault(BearingSystem.WCB),
                defaultAngleFormat = runCatching {
                    AngleFormat.valueOf(obj.optString("defaultAngleFormat", AngleFormat.DECIMAL.name))
                }.getOrDefault(AngleFormat.DECIMAL),
                coordinatePrecision = coordPrec,
                distancePrecision = distPrec
            )
        } catch (_: Exception) {
            lastStorageError = "Saved preferences appear corrupted; defaults loaded without overwriting raw storage."
            CoordovaPreferences()
        }
    }

    fun savePreferences(next: CoordovaPreferences): CoordovaPreferences {
        val json = JSONObject().apply {
            put("surveyorName", next.surveyorName)
            put("organization", next.organization)
            put("defaultDistanceUnit", next.defaultDistanceUnit.name)
            put("defaultAreaUnit", next.defaultAreaUnit.name)
            put("defaultBearingSystem", next.defaultBearingSystem.name)
            put("defaultAngleFormat", next.defaultAngleFormat.name)
            put("coordinatePrecision", next.coordinatePrecision)
            put("distancePrecision", next.distancePrecision)
        }.toString()
        val committed = prefs.edit().putString(keyJson, json).commit()
        if (!committed) {
            throw IllegalStateException("Unable to persist COORDOVA preferences to local storage.")
        }
        lastStorageError = null
        return next
    }

    fun resetPreferences(): CoordovaPreferences {
        return savePreferences(CoordovaPreferences())
    }
}
