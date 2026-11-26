package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingOutPersistenceTest {

    @Test
    fun coordinatePolarDmsAndOrientationRoundTripsRecalculateExactDoublePrecision() {
        val coordInput = SettingOutCoordinateInput(
            station = SettingOutStation(
                stationId = "STN-1",
                easting = 500000.123456,
                northing = 4500000.987654,
                description = "Primary \"Pillars\" \\ Control"
            ),
            target = SettingOutTarget(
                pointId = "TP-101",
                easting = 500045.555555,
                northing = 4500078.444444,
                description = "Foundation Pile"
            ),
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.BACKSIGHT_POINT,
                backsightPointId = "BS-1",
                backsightEasting = 500000.123456,
                backsightNorthing = 4500150.0,
                backsightDescription = "North Reference"
            )
        )
        val expectedCoord = SettingOutMath.calculateSettingOutFromCoordinates(coordInput)
        val coordJson = SettingOutPersistence.serializePayload(
            uiMode = SettingOutSavedMode.ORIENTATION,
            coordinateInput = coordInput,
            result = expectedCoord,
            stationElevation = 142.375,
            notes = "Check prism offset 0 mm"
        )
        val restoredCoord = SettingOutPersistence.deserializePayload(coordJson)

        assertNotNull(restoredCoord)
        assertEquals(SettingOutSavedMode.ORIENTATION, restoredCoord!!.uiMode)
        assertEquals(142.375, restoredCoord.stationElevation!!, 1e-12)
        assertEquals("Check prism offset 0 mm", restoredCoord.notes)
        assertEquals("Primary \"Pillars\" \\ Control", restoredCoord.coordinateInput!!.station.description)
        assertEquals(expectedCoord.horizontalDistance, restoredCoord.result.horizontalDistance, 1e-12)
        assertEquals(expectedCoord.turn!!.clockwiseTurnDegrees, restoredCoord.result.turn!!.clockwiseTurnDegrees, 1e-12)

        val polarDmsInput = SettingOutPolarInput(
            station = SettingOutStation(stationId = "STN-B", easting = 1000.0, northing = 2000.0),
            targetPointId = "STK-9",
            targetDescription = "Boundary Corner",
            angleFormat = AngleFormat.DMS,
            bearingSystem = BearingSystem.WCB,
            bearingDms = SettingOutDmsInput(45, 30, 15.25),
            horizontalDistance = 85.25,
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.KNOWN_BEARING,
                angleFormat = AngleFormat.DMS,
                bearingSystem = BearingSystem.WCB,
                bearingDms = SettingOutDmsInput(15, 0, 30.5)
            )
        )
        val expectedPolar = SettingOutMath.calculateSettingOutFromPolar(polarDmsInput)
        val polarJson = SettingOutPersistence.serializePayload(
            uiMode = SettingOutSavedMode.POLAR,
            polarInput = polarDmsInput,
            result = expectedPolar,
            stationElevation = null,
            notes = null
        )
        val restoredPolar = SettingOutPersistence.deserializePayload(polarJson)

        assertNotNull(restoredPolar)
        assertEquals(SettingOutSavedMode.POLAR, restoredPolar!!.uiMode)
        assertNull(restoredPolar.stationElevation)
        assertNull(restoredPolar.notes)
        assertEquals(AngleFormat.DMS, restoredPolar.polarInput!!.angleFormat)
        assertEquals(45, restoredPolar.polarInput!!.bearingDms!!.degrees)
        assertEquals(30, restoredPolar.polarInput!!.bearingDms!!.minutes)
        assertEquals(15.25, restoredPolar.polarInput!!.bearingDms!!.seconds, 1e-12)
        assertEquals(expectedPolar.target.easting, restoredPolar.result.target.easting, 1e-12)
        assertEquals(expectedPolar.target.northing, restoredPolar.result.target.northing, 1e-12)
    }

    @Test
    fun deserializationIgnoresTamperedStoredResultsAndRecalculatesAuthoritativeValues() {
        val input = SettingOutCoordinateInput(
            station = SettingOutStation("S1", 1000.0, 2000.0),
            target = SettingOutTarget("T1", 1030.0, 2040.0),
            orientation = SettingOutOrientationInput(SettingOutOrientationMode.NONE)
        )
        val serialized = SettingOutPersistence.serializePayload(
            uiMode = SettingOutSavedMode.COORDINATE,
            coordinateInput = input,
            result = SettingOutMath.calculateSettingOutFromCoordinates(input)
        )
        val tampered = serialized.replace("\"horizontalDistance\":50", "\"horizontalDistance\":9999.9")
        val restored = SettingOutPersistence.deserializePayload(tampered)

        assertNotNull(restored)
        assertEquals(50.0, restored!!.result.horizontalDistance, 1e-12)
        assertEquals(30.0, restored.result.deltaE, 1e-12)
        assertEquals(40.0, restored.result.deltaN, 1e-12)
    }

    @Test
    fun zeroCoordinatesZeroElevationZeroDistanceAndZeroBearingStayDistinctFromNull() {
        val zeroPolar = SettingOutPolarInput(
            station = SettingOutStation("ORIGIN", 0.0, 0.0),
            targetPointId = "ZERO-PT",
            angleFormat = AngleFormat.DECIMAL,
            bearingSystem = BearingSystem.WCB,
            bearingDecimal = 0.0,
            horizontalDistance = 0.0,
            orientation = SettingOutOrientationInput(
                mode = SettingOutOrientationMode.KNOWN_BEARING,
                angleFormat = AngleFormat.DECIMAL,
                bearingSystem = BearingSystem.WCB,
                bearingDecimal = 0.0
            )
        )
        val zeroJson = SettingOutPersistence.serializePayload(
            uiMode = SettingOutSavedMode.POLAR,
            polarInput = zeroPolar,
            stationElevation = 0.0,
            notes = null
        )
        val restored = SettingOutPersistence.deserializePayload(zeroJson)

        assertNotNull(restored)
        assertEquals(0.0, restored!!.stationElevation!!, 1e-12)
        assertEquals(0.0, restored.polarInput!!.station.easting, 1e-12)
        assertEquals(0.0, restored.polarInput!!.station.northing, 1e-12)
        assertEquals(0.0, restored.polarInput!!.horizontalDistance, 1e-12)
        assertEquals(0.0, restored.polarInput!!.bearingDecimal!!, 1e-12)
        assertTrue(restored.result.isCoincidentZeroDistance)
    }

    @Test
    fun handlesCorruptJsonInvalidPayloadsLegacyMissingSchemaVersionAndSummaryFormatting() {
        assertNull(SettingOutPersistence.deserializePayload(null))
        assertNull(SettingOutPersistence.deserializePayload(""))
        assertNull(SettingOutPersistence.deserializePayload("{bad-json"))
        assertNull(SettingOutPersistence.deserializePayload("{\"uiMode\":\"UNKNOWN\"}"))
        assertNull(
            SettingOutPersistence.deserializePayload(
                "{\"uiMode\":\"ORIENTATION\",\"input\":{\"station\":{\"stationId\":\"S\",\"easting\":10,\"northing\":20},\"target\":{\"pointId\":\"T\",\"easting\":30,\"northing\":40},\"orientation\":{\"mode\":\"NONE\"}}}"
            )
        )

        val legacyJson =
            "{\"input\":{\"station\":{\"stationId\":\"S0\",\"easting\":1000,\"northing\":2000},\"target\":{\"pointId\":\"T0\",\"easting\":1000,\"northing\":2050},\"orientation\":null}}"
        val upgraded = SettingOutPersistence.deserializePayload(legacyJson)
        assertNotNull(upgraded)
        assertEquals(1, upgraded!!.schemaVersion)
        assertEquals(SettingOutSavedMode.COORDINATE, upgraded.uiMode)
        assertEquals(50.0, upgraded.result.horizontalDistance, 1e-12)

        val summary = SettingOutPersistence.formatSettingOutSummary(
            uiMode = upgraded.uiMode,
            result = upgraded.result,
            coordPrecision = 4,
            distancePrecision = 4
        )
        assertTrue(summary.contains("Coordinate"))
        assertTrue(summary.contains("S0 → T0"))
        assertTrue(summary.contains("50.0000 m"))

        val mod13 = ToolsCatalog.modules.first { it.moduleNumber == 13 }
        assertEquals(ModuleStatus.READY, mod13.status)
        assertEquals(ModuleRoute.SETTING_OUT, mod13.route)
        assertTrue(ToolsCatalog.readyModules.any { it.moduleNumber == 13 })
    }
}
