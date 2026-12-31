package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.YajilinEngine.Clue
import com.puzzleplatform.player.puzzle.YajilinEngine.Dir
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class YajisanKazusanAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/yajisan-kazusan/$name.canon.json").readText()) as JsonObject

    @Test
    fun samplesRoundTripThroughTheDraft() {
        val type = AuthoringType.YAJISAN_KAZUSAN
        for (i in 1..3) {
            val name = "board-yajisan-kazusan-$i"
            val canon = sample(name)
            val n = (canon["cells"] as JsonArray).size
            val board = BoardDraft.fromCanon(type, canon)
            assertEquals(name, CanonBoard(canon, n, n), board.toCanon(type))
            assertEquals(name, emptyList<String>(), board.problems(type))
            assertEquals(name, emptyList<String>(), board.formatProblems(type))
        }
    }

    @Test
    fun problems() {
        assertEquals(listOf("No cells"), YajisanKazusanAuthoring.problems(YajilinDraft()))
        assertEquals(listOf("No clues"), YajisanKazusanAuthoring.problems(YajilinDraft(listOf(listOf(null, null)))))
        val draft = YajilinDraft(listOf(listOf(Clue(Dir.UP, 1), null), listOf(Clue(Dir.RIGHT, 2), Clue(Dir.LEFT, 1))))
        assertEquals(
            listOf("R1C1: 1↑ points off the board", "R2C1: 2→ is too big for any line of the board"),
            YajisanKazusanAuthoring.problems(draft),
        )
        assertEquals(setOf(0 to 0, 1 to 0), YajisanKazusanAuthoring.problemCells(draft))
        // Too big for its line only: a clue that is false on purpose.
        assertEquals(emptyList<String>(), YajisanKazusanAuthoring.problems(YajilinDraft(listOf(listOf(null, Clue(Dir.RIGHT, 2), null)))))
    }
}
