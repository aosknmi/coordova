package com.coordova.app.domain.surveying

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ToolsCatalogTest {

    @Test
    fun toolsCatalogHas13ReadyModulesIncludingSettingOutAnd0PlannedModules() {
        assertEquals(5, ToolsCatalog.categories.size)
        assertEquals(13, ToolsCatalog.modules.size)

        val ready = ToolsCatalog.modules.filter { it.status == ModuleStatus.READY }
        val inDev = ToolsCatalog.modules.filter { it.status == ModuleStatus.IN_DEVELOPMENT }

        assertEquals(13, ready.size)
        assertEquals(13, ToolsCatalog.readyModules.size)
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13), ready.map { it.moduleNumber })

        val mod11 = ToolsCatalog.findByRoute(ModuleRoute.HORIZONTAL_CURVE)
        assertNotNull(mod11)
        assertEquals("horizontal-curve", mod11!!.id)
        assertEquals(11, mod11.moduleNumber)
        assertEquals(ModuleStatus.READY, mod11.status)
        assertEquals(ToolCategoryId.ADVANCED_SURVEYING, mod11.category)

        val mod12 = ToolsCatalog.findByRoute(ModuleRoute.LEVELLING)
        assertNotNull(mod12)
        assertEquals("levelling", mod12!!.id)
        assertEquals(12, mod12.moduleNumber)
        assertEquals(ModuleStatus.READY, mod12.status)
        assertEquals(ToolCategoryId.ADVANCED_SURVEYING, mod12.category)

        val mod13 = ToolsCatalog.findByRoute(ModuleRoute.SETTING_OUT)
        assertNotNull(mod13)
        assertEquals("setting-out", mod13!!.id)
        assertEquals(13, mod13.moduleNumber)
        assertEquals("Setting-Out Computation", mod13.title)
        assertEquals(ModuleStatus.READY, mod13.status)
        assertEquals(ToolCategoryId.ADVANCED_SURVEYING, mod13.category)

        assertEquals(0, inDev.size)
        assertTrue(ready.all { it.route != null })
    }
}
