package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FormulaLibraryTest {

    @Test
    fun allElevenCategoriesArePopulatedWithCompleteRequiredMetadata() {
        val formulas = FormulaLibrary.formulas
        assertTrue(formulas.size >= 33)

        val seenIds = mutableSetOf<String>()
        FormulaCategory.entries.forEach { category ->
            val inCategory = formulas.filter { it.category == category }
            assertTrue("Category ${category.title} must contain formulas", inCategory.isNotEmpty())
        }

        formulas.forEach { f ->
            assertTrue("Duplicate formula id: ${f.id}", seenIds.add(f.id))
            assertTrue(f.title.isNotBlank())
            assertTrue(f.expression.isNotBlank())
            assertTrue(f.units.isNotBlank())
            assertTrue(f.whenToUse.isNotBlank())
            assertTrue(f.assumptionsAndLimitations.isNotBlank())
            assertTrue(f.variables.isNotEmpty())
            f.variables.forEach { v ->
                assertTrue(v.symbol.isNotBlank())
                assertTrue(v.name.isNotBlank())
                assertTrue(v.definition.isNotBlank())
                assertTrue(v.units.isNotBlank())
            }
            assertTrue(f.workedExample.scenario.isNotBlank())
            assertTrue(f.workedExample.steps.isNotEmpty())
            assertTrue(f.workedExample.finalResult.isNotBlank())
        }
    }

    @Test
    fun searchAndCategoryFilteringWorkAcrossTitlesSymbolsAndKeywords() {
        val bowditchResults = FormulaLibrary.searchFormulas("Bowditch")
        assertTrue(bowditchResults.any { it.id == "adj-bowditch" })

        val atanResults = FormulaLibrary.searchFormulas("atan2")
        assertTrue(atanResults.any { it.id == "coord-inverse" })

        val photogrammetry = FormulaLibrary.searchFormulas("", FormulaCategory.PHOTOGRAMMETRY_GIS)
        assertEquals(3, photogrammetry.size)
        assertTrue(photogrammetry.all { it.category == FormulaCategory.PHOTOGRAMMETRY_GIS })

        val gsdInWrongCat = FormulaLibrary.searchFormulas("GSD", FormulaCategory.LEVELLING)
        assertTrue(gsdInWrongCat.isEmpty())
    }

    @Test
    fun toggleFavouriteAndRecentMruHelpersMaintainOrderingAndCap() {
        var favs = emptyList<String>()
        favs = FormulaLibrary.toggleFavouriteList(favs, "coord-lat-dep")
        favs = FormulaLibrary.toggleFavouriteList(favs, "adj-bowditch")
        assertEquals(listOf("adj-bowditch", "coord-lat-dep"), favs)

        favs = FormulaLibrary.toggleFavouriteList(favs, "coord-lat-dep")
        assertEquals(listOf("adj-bowditch"), favs)
        assertFalse(favs.contains("coord-lat-dep"))

        var recent = emptyList<String>()
        FormulaLibrary.formulas.take(12).forEach { f ->
            recent = FormulaLibrary.recordRecentList(recent, f.id)
        }
        assertEquals(FormulaLibrary.MAX_RECENT, recent.size)

        // Accessing an earlier item moves it cleanly to the front without duplicating
        val reusedId = recent.last()
        recent = FormulaLibrary.recordRecentList(recent, reusedId)
        assertEquals(FormulaLibrary.MAX_RECENT, recent.size)
        assertEquals(reusedId, recent.first())
    }

    @Test
    fun relatedModuleMappingsResolveToValidCoordovaModules() {
        val linked = FormulaLibrary.formulas.filter { it.relatedModule != null }
        assertTrue(linked.isNotEmpty())
        linked.forEach { f ->
            assertNotNull(f.relatedModule)
            assertTrue(f.relatedModule!!.buttonLabel.isNotBlank())
        }
        assertEquals(RelatedModule.ADJUSTMENT, FormulaLibrary.getFormulaById("adj-bowditch")?.relatedModule)
        assertEquals(RelatedModule.COORDINATE, FormulaLibrary.getFormulaById("coord-forward")?.relatedModule)
    }
}
