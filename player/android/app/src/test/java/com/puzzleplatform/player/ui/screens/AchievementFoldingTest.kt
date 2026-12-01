package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.data.model.ProfileAchievement
import com.puzzleplatform.player.data.model.ProfileAchievementSeries
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Same cases as the web's achievementFolding.test.ts. */
class AchievementFoldingTest {
    private fun level(series: String, category: String, tier: Int, threshold: Int, unlocked: Boolean) =
        ProfileAchievement(
            id = "${series}_$threshold", name = "$series $threshold", description = "", icon = "🧩",
            category = category, series = series, tier = tier, threshold = threshold,
            unlocked = unlocked, unlockedAt = if (unlocked) "2026-01-01" else null,
        )

    private val achievements = listOf(
        level("total_solved", "total", 2, 5, false),
        level("total_solved", "total", 1, 1, true),
        level("type_1", "type", 1, 1, true),
        level("type_1", "type", 2, 3, false),
        level("type_2", "type", 1, 1, false),
        level("type_3", "type", 1, 1, true),
        level("type_3", "type", 2, 3, true),
    )
    private val series = listOf(
        ProfileAchievementSeries("total_solved", "Puzzles solved", "total", 3),
        ProfileAchievementSeries("type_1", "Akari", "type", 1),
        ProfileAchievementSeries("type_2", "Hashi", "type", 0),
        ProfileAchievementSeries("type_3", "LITS", "type", 4),
    )

    @Test fun foldsLevelsIntoOneRow() {
        val total = AchievementFolding.fold(achievements, series).first()
        assertEquals("Solving", total.label)
        val row = total.rows.single()
        assertEquals(listOf(1, 2), row.levels.map { it.tier })
        assertEquals(1, row.reached)
        assertEquals(1, row.current?.threshold)
        assertEquals(5, row.next?.threshold)
    }

    @Test fun sortsPerTypeAndSetsNotStartedApart() {
        val type = AchievementFolding.fold(achievements, series).first { it.category == "type" }
        assertEquals(listOf("LITS", "Akari"), type.rows.map { it.name })
        assertEquals(listOf("Hashi"), type.notStarted.map { it.name })
        assertNull(type.rows[0].next)
        assertEquals(3 to 5, type.unlocked to type.total)
    }

    @Test fun dropsEmptyCategories() {
        assertEquals(listOf("total", "type"), AchievementFolding.fold(achievements, series).map { it.category })
    }

    @Test fun cachedProfileWithoutSeriesShowsEachLevel() {
        val old = listOf(level("", "total", 1, 1, true).copy(id = "total_solved_1"))
        val rows = AchievementFolding.fold(old, emptyList()).single().rows
        assertEquals(listOf("total_solved_1"), rows.map { it.id })
    }

    @Test fun unlockTitle() {
        assertEquals("Puzzles solved: Level 3 · Dedicated", AchievementFolding.unlockTitle("Dedicated", "Puzzles solved", 3, 5))
        assertEquals("Fearless", AchievementFolding.unlockTitle("Fearless", "Super-Hard puzzles", 1, 1))
        assertEquals("Old", AchievementFolding.unlockTitle("Old", null, null, null))
    }
}
