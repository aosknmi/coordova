package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

class CoordinateTransformationTest {

    @Test
    fun helmertSimilarityExact2PtAndWeightedUtm4Pt() {
        val sTrue = 1.0002
        val thetaDeg = 15.0
        val rad = SurveyMath.degToRad(thetaDeg)
        val aTrue = sTrue * cos(rad)
        val bTrue = sTrue * sin(rad)
        val teTrue = 500000.0
        val tnTrue = 8000000.0

        val src = listOf(
            Triple("BM-1", 500100.0, 8000100.0),
            Triple("BM-2", 500500.0, 8000100.0),
            Triple("BM-3", 500500.0, 8000400.0),
            Triple("BM-4", 500100.0, 8000400.0)
        )
        val control4 = src.map { (id, e, n) ->
            TransformControlPointInput(
                pointId = id,
                sourceEasting = e,
                sourceNorthing = n,
                targetEasting = teTrue + aTrue * e - bTrue * n,
                targetNorthing = tnTrue + bTrue * e + aTrue * n
            )
        }

        val exact2 = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Minimal 2-CP Helmert",
                method = TransformationMethod.HELMERT_SIMILARITY,
                controlPoints = control4.take(2),
                additionalPoints = listOf(TransformAdditionalPointInput("CHK-1", 500300.0, 8000250.0))
            )
        )
        assertEquals(0, exact2.accuracy.degreesOfFreedom)
        assertEquals(sTrue, exact2.parameters.scaleFactor, 1e-10)
        assertEquals(thetaDeg, exact2.parameters.rotationDegrees, 1e-9)
        assertTrue((exact2.accuracy.rmsePlanar ?: 1.0) < 1e-8)
        assertTrue(exact2.warnings.any { it.contains("DOF = 0") })

        val weighted = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Weighted UTM Helmert",
                method = TransformationMethod.HELMERT_SIMILARITY,
                controlPoints = control4.mapIndexed { idx, cp ->
                    if (idx == 3) cp.copy(targetEasting = cp.targetEasting + 0.4, weight = 0.01)
                    else cp.copy(weight = 100.0)
                }
            )
        )
        assertEquals(4, weighted.accuracy.degreesOfFreedom)
        assertTrue(weighted.accuracy.weightedLeastSquares)
        assertTrue(abs(weighted.parameters.scaleFactor - sTrue) < 1e-5)
        assertEquals("BM-4", weighted.accuracy.maxResidualPointId)
        assertTrue((weighted.accuracy.maxRadialResidual ?: 0.0) > 0.39)
    }

    @Test
    fun affine2dRecoversParametersAndRejectsCollinearControl() {
        val a0 = 1000.0
        val a1 = 1.005
        val a2 = -0.15
        val b0 = 2000.0
        val b1 = 0.08
        val b2 = 0.992

        val pts = listOf(
            Triple("C1", 0.0, 0.0),
            Triple("C2", 200.0, 0.0),
            Triple("C3", 200.0, 150.0),
            Triple("C4", 0.0, 150.0)
        )
        val res = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Plan Rectification",
                method = TransformationMethod.AFFINE_2D,
                controlPoints = pts.map { (id, e, n) ->
                    TransformControlPointInput(
                        pointId = id,
                        sourceEasting = e,
                        sourceNorthing = n,
                        targetEasting = a0 + a1 * e + a2 * n,
                        targetNorthing = b0 + b1 * e + b2 * n
                    )
                },
                additionalPoints = listOf(TransformAdditionalPointInput("MID", 100.0, 75.0))
            )
        )
        assertEquals(2, res.accuracy.degreesOfFreedom)
        assertEquals(a0, res.parameters.a0, 1e-9)
        assertEquals(a1, res.parameters.a1, 1e-11)
        assertEquals(a2, res.parameters.a2, 1e-11)
        assertEquals(b0, res.parameters.b0, 1e-9)
        assertEquals(b1, res.parameters.b1, 1e-11)
        assertEquals(b2, res.parameters.b2, 1e-11)
        assertEquals(hypot(a1, b1), res.parameters.scaleE, 1e-10)
        assertEquals(hypot(a2, b2), res.parameters.scaleN, 1e-10)
        assertTrue((res.accuracy.rmsePlanar ?: 1.0) < 1e-9)

        try {
            CoordinateTransformationMath.calculate(
                TransformationInput(
                    transformationName = "Collinear Fail",
                    method = TransformationMethod.AFFINE_2D,
                    controlPoints = listOf(
                        TransformControlPointInput("L1", 0.0, 0.0, 10.0, 20.0),
                        TransformControlPointInput("L2", 100.0, 50.0, 110.0, 70.0),
                        TransformControlPointInput("L3", 200.0, 100.0, 210.0, 120.0)
                    )
                )
            )
            fail("Expected collinear Affine geometry to fail validation.")
        } catch (_: SurveyValidationException) {
            // Expected
        }
    }

    @Test
    fun independentRigidTranslationAndRotationModesWorkCorrectly() {
        val thetaNeg30 = SurveyMath.degToRad(-30.0)
        val te = 1200.0
        val tn = -350.0
        val rigid = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Rigid T+R",
                method = TransformationMethod.RIGID_TRANSLATION_ROTATION,
                controlPoints = listOf(
                    0.0 to 0.0,
                    100.0 to 0.0,
                    100.0 to 80.0
                ).mapIndexed { i, (e, n) ->
                    TransformControlPointInput(
                        "R${i + 1}", e, n,
                        te + cos(thetaNeg30) * e - sin(thetaNeg30) * n,
                        tn + sin(thetaNeg30) * e + cos(thetaNeg30) * n
                    )
                }
            )
        )
        assertEquals(3, rigid.accuracy.degreesOfFreedom)
        assertEquals(1.0, rigid.parameters.scaleFactor, 1e-12)
        assertEquals(-30.0, rigid.parameters.rotationDegrees, 1e-9)
        assertEquals(te, rigid.parameters.translationE, 1e-9)

        val rotPivot = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Pivot Rotation",
                method = TransformationMethod.ROTATION_ONLY,
                pivotEasting = 1000.0,
                pivotNorthing = 2000.0,
                controlPoints = listOf(
                    TransformControlPointInput("BS-1", 1100.0, 2000.0, 1000.0, 2100.0)
                ),
                additionalPoints = listOf(
                    TransformAdditionalPointInput("SIDE-1", 1000.0, 2050.0)
                )
            )
        )
        assertEquals(1, rotPivot.accuracy.degreesOfFreedom)
        assertEquals(90.0, rotPivot.parameters.rotationDegrees, 1e-9)
        assertEquals(950.0, rotPivot.transformedPoints[0].transformedEasting, 1e-8)
        assertEquals(2000.0, rotPivot.transformedPoints[0].transformedNorthing, 1e-8)

        val directTrans = CoordinateTransformationMath.calculate(
            TransformationInput(
                transformationName = "Direct Shift",
                method = TransformationMethod.TRANSLATION_ONLY,
                estimationMode = ParameterEstimationMode.DIRECT_PARAMETERS,
                directParameters = DirectTransformationParameters(translationE = 450.25, translationN = -125.75),
                controlPoints = emptyList(),
                additionalPoints = listOf(TransformAdditionalPointInput("P1", 250.0, 350.0))
            )
        )
        assertNull(directTrans.accuracy.degreesOfFreedom)
        assertEquals(700.25, directTrans.transformedPoints[0].transformedEasting, 1e-10)
        assertEquals(224.25, directTrans.transformedPoints[0].transformedNorthing, 1e-10)
    }

    @Test
    fun csvReportGenerationAndScopeDisclaimerWorkEndToEnd() {
        val parsed = CoordinateTransformationMath.parseCsv(
            "Point, SrcE, SrcN, TgtE, TgtN\nCP1; 0; 0; 1000; 2000\nCP2; 100; 0; 1100; 2000",
            isControlMode = true
        )
        assertEquals(2, parsed.size)

        val input = TransformationInput(
            transformationName = "Report Integration Transform",
            method = TransformationMethod.HELMERT_SIMILARITY,
            controlPoints = parsed.map {
                TransformControlPointInput(
                    it.pointId,
                    it.sourceEasting.toDouble(),
                    it.sourceNorthing.toDouble(),
                    it.targetEasting!!.toDouble(),
                    it.targetNorthing!!.toDouble()
                )
            },
            additionalPoints = listOf(TransformAdditionalPointInput("X1", 50.0, 50.0))
        )
        val res = CoordinateTransformationMath.calculate(input)
        assertTrue(res.scopeDisclaimer.contains("Does NOT perform geodetic datum shifts"))
        val csv = CoordinateTransformationMath.exportToCsv(res)
        assertTrue(csv.contains("# Control Point Residuals"))
        assertTrue(csv.contains("1050.0000,2050.0000"))

        val report = SurveyReportGenerator.generateSurveyReport(
            reportType = ReportType.COORDINATE_TRANSFORMATION,
            metadata = ReportMetadata(
                reportTitle = "Transformation Audit Report",
                reportPreparationDate = "2026-11-14"
            ),
            computations = listOf(
                ReportSourceComputation.Transformation(
                    id = "xform-1",
                    projectId = "proj-alpha",
                    title = input.transformationName,
                    createdAtMillis = 1731582000000L,
                    input = input,
                    result = res
                )
            )
        )
        assertEquals(ReportType.COORDINATE_TRANSFORMATION, report.reportType)
        assertEquals(1, report.observationTables.size)
        assertEquals(2, report.resultTables.size)
        assertEquals(0, report.adjustmentTables.size)
        assertTrue(report.warnings.any { it.contains("2D planar coordinate transformation only") })
    }
}
