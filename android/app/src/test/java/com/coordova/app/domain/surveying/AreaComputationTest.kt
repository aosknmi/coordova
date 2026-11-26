package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class AreaComputationTest {

    @Test
    fun rectangleAreaPerimeterCentroidAndOrientationFlip() {
        val ccwVerts = listOf(
            AreaVertexInput("P1", 1000.0, 2000.0),
            AreaVertexInput("P2", 1200.0, 2000.0),
            AreaVertexInput("P3", 1200.0, 2150.0),
            AreaVertexInput("P4", 1000.0, 2150.0)
        )
        val ccw = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "Rect CCW",
                displayUnit = AreaConvertUnit.HECTARES,
                vertices = ccwVerts
            )
        )
        assertEquals(4, ccw.vertexCount)
        assertEquals(PolygonOrientation.ANTICLOCKWISE, ccw.orientation)
        assertTrue(ccw.isTopologyValid)
        assertTrue(ccw.isConvex)
        assertEquals(30000.0, ccw.signedAreaSqMetres, 1e-9)
        assertEquals(30000.0, ccw.absoluteAreaSqMetres, 1e-9)
        assertEquals(3.0, ccw.absoluteAreaInDisplayUnit, 1e-9)
        assertEquals(700.0, ccw.perimeterMetres, 1e-9)
        assertEquals(1100.0, ccw.centroidEasting ?: 0.0, 1e-9)
        assertEquals(2075.0, ccw.centroidNorthing ?: 0.0, 1e-9)

        val cw = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "Rect CW",
                displayUnit = AreaConvertUnit.HECTARES,
                vertices = listOf(ccwVerts[0], ccwVerts[3], ccwVerts[2], ccwVerts[1])
            )
        )
        assertEquals(PolygonOrientation.CLOCKWISE, cw.orientation)
        assertEquals(-30000.0, cw.signedAreaSqMetres, 1e-9)
        assertEquals(30000.0, cw.absoluteAreaSqMetres, 1e-9)
        assertEquals(-3.0, cw.signedAreaInDisplayUnit, 1e-9)
    }

    @Test
    fun utmConcaveLShapeAndExplicitClosingVertexStripping() {
        val baseE = 500000.0
        val baseN = 8000000.0
        val res = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "UTM L-Parcel",
                displayUnit = AreaConvertUnit.SQ_METRES,
                vertices = listOf(
                    AreaVertexInput("C1", baseE + 0.0, baseN + 0.0),
                    AreaVertexInput("C2", baseE + 100.0, baseN + 0.0),
                    AreaVertexInput("C3", baseE + 100.0, baseN + 40.0),
                    AreaVertexInput("C4", baseE + 40.0, baseN + 40.0),
                    AreaVertexInput("C5", baseE + 40.0, baseN + 100.0),
                    AreaVertexInput("C6", baseE + 0.0, baseN + 100.0),
                    AreaVertexInput("C1", baseE + 0.0, baseN + 0.0)
                )
            )
        )
        assertTrue(res.explicitClosingVertexStripped)
        assertEquals(6, res.vertexCount)
        assertFalse(res.isConvex)
        assertTrue(res.isTopologyValid)
        assertEquals(6400.0, res.absoluteAreaSqMetres, 1e-9)
        assertEquals(400.0, res.perimeterMetres, 1e-9)
    }

    @Test
    fun unitConversionsAcrossSupportedAreaUnits() {
        val res = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "1-Ha Square",
                displayUnit = AreaConvertUnit.ACRES,
                vertices = listOf(
                    AreaVertexInput("A", 0.0, 0.0),
                    AreaVertexInput("B", 100.0, 0.0),
                    AreaVertexInput("C", 100.0, 100.0),
                    AreaVertexInput("D", 0.0, 100.0)
                )
            )
        )
        assertEquals(1.0, res.convertedAreas[AreaConvertUnit.HECTARES] ?: 0.0, 1e-12)
        assertEquals(0.01, res.convertedAreas[AreaConvertUnit.SQ_KILOMETRES] ?: 0.0, 1e-12)
        assertEquals(10000.0 / (0.3048 * 0.3048), res.convertedAreas[AreaConvertUnit.SQ_FEET] ?: 0.0, 1e-6)
        assertEquals(10000.0 / (43560.0 * 0.3048 * 0.3048), res.convertedAreas[AreaConvertUnit.ACRES] ?: 0.0, 1e-9)
    }

    @Test
    fun validationRejectsBadInputsAndDetectsSelfIntersectionAndDegeneracy() {
        try {
            AreaComputationMath.calculatePolygonArea(
                PolygonAreaInput(
                    parcelName = "Two Points",
                    vertices = listOf(AreaVertexInput("P1", 0.0, 0.0), AreaVertexInput("P2", 10.0, 0.0))
                )
            )
            fail("Expected validation error for < 3 vertices")
        } catch (_: SurveyValidationException) {
            // Expected
        }

        val bowtie = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "Bow-Tie",
                vertices = listOf(
                    AreaVertexInput("P1", 0.0, 0.0),
                    AreaVertexInput("P2", 100.0, 100.0),
                    AreaVertexInput("P3", 100.0, 0.0),
                    AreaVertexInput("P4", 0.0, 100.0)
                )
            )
        )
        assertTrue(bowtie.hasSelfIntersection)
        assertFalse(bowtie.isTopologyValid)
        assertEquals(IntersectionKind.PROPER_CROSSING, bowtie.selfIntersections.first().kind)
        assertEquals(50.0, bowtie.selfIntersections.first().easting, 1e-8)
        assertEquals(50.0, bowtie.selfIntersections.first().northing, 1e-8)

        val collinear = AreaComputationMath.calculatePolygonArea(
            PolygonAreaInput(
                parcelName = "Collinear",
                vertices = listOf(
                    AreaVertexInput("L1", 0.0, 0.0),
                    AreaVertexInput("L2", 50.0, 50.0),
                    AreaVertexInput("L3", 100.0, 100.0)
                )
            )
        )
        assertTrue(collinear.isDegenerate)
        assertFalse(collinear.isTopologyValid)
        assertEquals(PolygonOrientation.DEGENERATE, collinear.orientation)
        assertNull(collinear.centroidEasting)
    }
}
