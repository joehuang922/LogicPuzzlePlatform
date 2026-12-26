package com.puzzleplatform.player.data.model

/** [share] is the type's share of all questions, 0..1. */
data class TypeCount(val type: PuzzleType, val count: Int, val share: Double)

/** The admin dashboard's figures. Mirrors frontend/src/utils/adminStats.ts. */
data class AdminStats(
    val questionCount: Int,
    val topTypes: List<TypeCount>,
    val typeCount: Int,
    /** Types with at least one live question. */
    val typesWithQuestions: Int,
    val incubatingTypeCount: Int,
    val collectionCount: Int,
    val sealedCollectionCount: Int,
    /** Live questions in sealed collections. */
    val sealedQuestionCount: Int,
    /** Collections holding no live question. */
    val emptyCollectionCount: Int,
    /** Live questions in no collection. */
    val uncollectedCount: Int,
    /** Live BIG / GIANT questions; null when the API didn't send them. */
    val sizeCounts: SizeCounts?,
)

/**
 * Compute the figures from the server's type and collection lists ([collections]
 * without the default collection). Question count is the sum of per-type live counts,
 * so it includes questions in no collection. Top types break ties by type id.
 */
fun computeAdminStats(
    puzzleTypes: List<PuzzleType>,
    collections: List<Collection>,
    uncollectedCount: Int = 0,
    sizeCounts: SizeCounts? = null,
    topN: Int = 3,
): AdminStats {
    val counts = puzzleTypes.map { it to (it.puzzleCount ?: 0) }
    val questionCount = counts.sumOf { it.second }
    val withQuestions = counts.filter { it.second > 0 }
    val sealed = collections.filter { it.sealed }
    return AdminStats(
        questionCount = questionCount,
        topTypes = withQuestions
            .sortedWith(compareBy({ -it.second }, { it.first.id }))
            .take(topN)
            .map { (type, count) -> TypeCount(type, count, count.toDouble() / questionCount) },
        typeCount = puzzleTypes.size,
        typesWithQuestions = withQuestions.size,
        incubatingTypeCount = puzzleTypes.count { it.incubating },
        collectionCount = collections.size,
        sealedCollectionCount = sealed.size,
        sealedQuestionCount = sealed.sumOf { it.puzzleCount },
        emptyCollectionCount = collections.count { it.puzzleCount == 0 },
        uncollectedCount = uncollectedCount,
        sizeCounts = sizeCounts,
    )
}
