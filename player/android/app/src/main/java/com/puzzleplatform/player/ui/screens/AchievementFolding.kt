package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.data.model.ProfileAchievement
import com.puzzleplatform.player.data.model.ProfileAchievementSeries

/**
 * Folds achievement levels into one row per series, grouped by category, for the
 * Profile screen. Mirrors the web's utils/achievementFolding.ts.
 */
object AchievementFolding {
    data class SeriesRow(
        val id: String,
        val name: String,
        val category: String,
        val progress: Int,
        /** Every level, lowest first. */
        val levels: List<ProfileAchievement>,
    ) {
        private val unlocked = levels.filter { it.unlocked }
        /** Levels unlocked (an unlock is permanent, even if progress later drops). */
        val reached: Int get() = unlocked.size
        /** Highest unlocked level, or null when none is. */
        val current: ProfileAchievement? get() = unlocked.lastOrNull()
        /** Lowest locked level, or null when all are unlocked. */
        val next: ProfileAchievement? get() = levels.firstOrNull { !it.unlocked }
    }

    data class Section(
        val category: String,
        val label: String,
        val rows: List<SeriesRow>,
        /** Series with no progress and nothing unlocked, listed apart (per-type only). */
        val notStarted: List<SeriesRow>,
    ) {
        private val all get() = rows + notStarted
        val unlocked: Int get() = all.sumOf { it.reached }
        val total: Int get() = all.sumOf { it.levels.size }
    }

    private val SECTIONS = listOf(
        "total" to "Solving",
        "diversity" to "Variety",
        "difficulty" to "Difficulty",
        "collection" to "Collections",
        "relay" to "Relays",
        "type" to "Per type",
    )

    fun fold(achievements: List<ProfileAchievement>, series: List<ProfileAchievementSeries>): List<Section> {
        val levelsBySeries = achievements.groupBy { it.series }
        val known = series.map { it.id }.toSet()
        val rows = series.filter { it.id in levelsBySeries }.map { s ->
            SeriesRow(s.id, s.name, s.category, s.progress, levelsBySeries.getValue(s.id).sortedBy { it.tier })
        } + achievements.filter { it.series !in known }.map { a ->
            // A profile cached before series existed: each level stands alone.
            SeriesRow(a.id, a.name, a.category, if (a.unlocked) 1 else 0, listOf(a.copy(tier = 1, threshold = 1)))
        }

        val categories = SECTIONS + rows.map { it.category }.distinct()
            .filter { c -> SECTIONS.none { it.first == c } }.map { it to it }
        return categories.map { (category, label) ->
            var inSection = rows.filter { it.category == category }
            var notStarted = emptyList<SeriesRow>()
            if (category == "type") {
                notStarted = inSection.filter { it.progress == 0 && it.reached == 0 }
                inSection = (inSection - notStarted.toSet())
                    .sortedWith(compareByDescending<SeriesRow> { it.progress }.thenBy { it.name.lowercase() })
            }
            Section(category, label, inSection, notStarted)
        }.filter { it.total > 0 }
    }

    /** "Puzzles solved: Level 4 · Puzzle Master" for a multi-level unlock; the level's name otherwise. */
    fun unlockTitle(name: String, seriesName: String?, tier: Int?, tierCount: Int?): String =
        if (seriesName != null && (tierCount ?: 1) > 1) "$seriesName: Level $tier · $name" else name
}
