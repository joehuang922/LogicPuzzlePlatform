package com.puzzleplatform.player.data.model

import org.junit.Assert.assertEquals
import org.junit.Test

/** Same cases as frontend/src/utils/adminStats.test.ts. */
class AdminStatsTest {

    private fun type(id: Int, count: Int?, incubating: Boolean = false) =
        PuzzleType(id, "T$id", "", "", puzzleCount = count, incubating = incubating)

    private fun coll(id: Int, count: Int, sealed: Boolean = false) =
        Collection(id, "C$id", puzzleCount = count, sealed = sealed)

    @Test
    fun countsQuestionsTypesAndCollections() {
        val s = computeAdminStats(
            listOf(type(1, 10), type(2, 30), type(3, null, true), type(4, 20), type(5, 5)),
            listOf(coll(1, 40), coll(2, 15, true), coll(3, 0, true), coll(4, 0)),
            uncollectedCount = 10,
            sizeCounts = SizeCounts(big = 7, giant = 2),
        )
        assertEquals(65, s.questionCount)
        assertEquals(5, s.typeCount)
        assertEquals(4, s.typesWithQuestions)
        assertEquals(1, s.incubatingTypeCount)
        assertEquals(4, s.collectionCount)
        assertEquals(2, s.sealedCollectionCount)
        assertEquals(15, s.sealedQuestionCount)
        assertEquals(2, s.emptyCollectionCount)
        assertEquals(10, s.uncollectedCount)
        assertEquals(SizeCounts(big = 7, giant = 2), s.sizeCounts)
    }

    @Test
    fun ranksTheTopThreeTypes_tiesById() {
        val s = computeAdminStats(listOf(type(7, 5), type(2, 9), type(3, 5), type(4, 1)), emptyList())
        assertEquals(listOf(2 to 9, 3 to 5, 7 to 5), s.topTypes.map { it.type.id to it.count })
        assertEquals(9.0 / 20, s.topTypes[0].share, 1e-9)
    }

    @Test
    fun handlesAnEmptyPlatform() {
        val s = computeAdminStats(listOf(type(1, 0), type(2, 0)), emptyList())
        assertEquals(0, s.questionCount)
        assertEquals(emptyList<TypeCount>(), s.topTypes)
        assertEquals(0, s.sealedCollectionCount)
    }
}
