package com.puzzleplatform.player.ui.theme

import androidx.compose.ui.graphics.Color
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test

class CosmeticsTest {
    @After
    fun reset() {
        Cosmetics.save(CosmeticChoice())
        Cosmetics.systemDark = false
    }

    @Test
    fun classicLeavesColorsAlone() {
        Cosmetics.save(CosmeticChoice(theme = "classic"))
        assertEquals(Color.White, themed(Color.White))
        assertEquals(Color(0xFF222222), themed(Color(0xFF222222)))
    }

    @Test
    fun themeMapsNeutralRolesAndKeepsSemanticColors() {
        Cosmetics.save(CosmeticChoice(theme = "midnight"))
        val p = PALETTES.getValue("midnight")
        assertEquals(p.paper, themed(Color.White))
        assertEquals(p.ink, themed(Color.Black))
        assertEquals(p.ink, themed(Color(0xFF222222)))
        assertEquals(p.grid, themed(Color(0xFFBBBBBB)))
        // Gap-grid sudokus: outline and signs, and the darker box plate.
        assertEquals(p.ink, themed(Color(0xFF3A2430)))
        assertEquals(p.grid, themed(Color(0xFFC9B8CF)))
        assertEquals(p.shade, themed(Color(0xFF9E9E9E)))
        assertEquals(p.highlight, themed(Color(0xFFE3F2FD)))
        // Errors and colored paths are untouched.
        assertEquals(Color(0xFFDD3333), themed(Color(0xFFDD3333)))
        assertEquals(Color(0xFF2563EB), themed(Color(0xFF2563EB)))
    }

    @Test
    fun themeKeepsAlpha() {
        Cosmetics.save(CosmeticChoice(theme = "sumi"))
        assertEquals(PALETTES.getValue("sumi").ink.copy(alpha = 0.5f), themed(Color.Black.copy(alpha = 0.5f)))
    }

    @Test
    fun dropLockedResetsOnlyLockedChoices() {
        Cosmetics.save(CosmeticChoice(theme = "midnight", line = "neon", frame = "gold", title = "novice"))
        Cosmetics.dropLocked(mapOf("theme" to setOf("classic", "midnight"), "line" to setOf("classic"), "frame" to setOf("none", "gold"), "title" to setOf("none")))
        assertEquals(CosmeticChoice(theme = "midnight", line = "classic", frame = "gold", title = "none"), Cosmetics.choice)
    }

    @Test
    fun darkModeThemeAppliesOnlyWhileDeviceIsDark() {
        Cosmetics.save(CosmeticChoice(theme = "sakura", darkTheme = "midnight"))
        Cosmetics.systemDark = false
        assertEquals(PALETTES.getValue("sakura").paper, themed(Color.White))
        Cosmetics.systemDark = true
        assertEquals(PALETTES.getValue("midnight").paper, themed(Color.White))
        Cosmetics.save(Cosmetics.choice.copy(darkTheme = SAME_THEME))
        assertEquals(PALETTES.getValue("sakura").paper, themed(Color.White))
    }

    @Test
    fun dropLockedResetsLockedDarkTheme() {
        Cosmetics.save(CosmeticChoice(darkTheme = "chalkboard"))
        Cosmetics.dropLocked(mapOf("theme" to setOf("classic", "midnight")))
        assertEquals(SAME_THEME, Cosmetics.choice.darkTheme)
    }
}
