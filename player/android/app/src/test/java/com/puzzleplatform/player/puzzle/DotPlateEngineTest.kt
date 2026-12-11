package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DotPlateEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/dot-plate/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 59,
        puzzleTypeName = "dot-plate",
        puzzleTypeJpLabel = "点プレート",
        difficulty = 1,
        canonRepr = canon,
    )

    private val samples = listOf("rule", "board-dot-plate-1", "board-dot-plate-2", "board-dot-plate-3")

    /** The sample's solution lines as player values (given lines omitted), crosses elsewhere when [crosses]. */
    private fun solved(name: String, crosses: Boolean = false): Map<String, Int> {
        val board = DotPlateEngine.boardFromCanon(json("$name.canon.json"))
        val grids = json("$name.solution.json")["grids"] as JsonObject
        val out = HashMap<String, Int>()
        for (kind in listOf('h', 'v')) {
            (grids[kind.toString()] as JsonArray).forEachIndexed { r, row ->
                (row as JsonArray).forEachIndexed { c, x ->
                    if (board.given(kind, r, c)) return@forEachIndexed
                    val s = (x as JsonPrimitive).int
                    if (s == 1) out["$kind:$r,$c"] = 1 else if (crosses) out["$kind:$r,$c"] = 2
                }
            }
        }
        return out
    }

    @Test
    fun samplesAreSolvedByTheirSolutions() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            assertTrue(name, DotPlateEngine.isComplete(p, solved(name)))
            assertTrue(name, DotPlateEngine.isComplete(p, solved(name, crosses = true)))
            assertEquals(name, 100.0, DotPlateEngine.computeProgress(p, solved(name, crosses = true)), 1e-9)
            val board = DotPlateEngine.parseBoard(p)
            val e = DotPlateEngine.errors(board, DotPlateEngine.edges(board, solved(name, crosses = true)))
            assertTrue(name, e.dots.isEmpty() && e.cells.isEmpty() && e.lines.isEmpty())
            assertTrue(name, DotPlateEngine.formatProblems(board).isEmpty())
        }
    }

    @Test
    fun freshBoardIsIncompleteWithNoProgressOrErrors() {
        val p = puzzle(json("rule.canon.json"))
        assertFalse(DotPlateEngine.isComplete(p, emptyMap()))
        assertEquals(0.0, DotPlateEngine.computeProgress(p, emptyMap()), 1e-9)
        val board = DotPlateEngine.parseBoard(p)
        val e = DotPlateEngine.errors(board, DotPlateEngine.edges(board, emptyMap()))
        assertTrue(e.dots.isEmpty() && e.cells.isEmpty() && e.lines.isEmpty())
    }

    @Test
    fun answerMatchesTheWebShapeAndRestores() {
        val p = puzzle(json("rule.canon.json"))
        val values = mapOf("h:0,0" to 1, "v:1,1" to 2, "v:2,2" to 1, "h:9,9" to 1)
        val answer = DotPlateEngine.extractAnswer(p, values)
        val grids = answer["grids"] as JsonObject
        assertEquals(3, (grids["h"] as JsonArray).size)
        assertEquals(4, (grids["v"] as JsonArray).size)
        // The given line v:2,2 is in the answer, and left out of restored values.
        assertEquals(1, (((grids["v"] as JsonArray)[2] as JsonArray)[2] as JsonPrimitive).int)
        assertEquals(mapOf("h:0,0" to 1, "v:1,1" to 2), DotPlateEngine.restoreUserValues(p, answer))
    }

    @Test
    fun errorsMarkWhatCantBeFixed() {
        val board = DotPlateEngine.boardFromCanon(json("rule.canon.json"))
        fun errors(values: Map<String, Int>) = DotPlateEngine.errors(board, DotPlateEngine.edges(board, values))
        // The left border dot (1,0) has one inner edge: crossed, it can't reach 3.
        assertEquals(setOf("1,0"), errors(mapOf("h:0,0" to 2)).dots)
        assertTrue("3,2" in errors(mapOf("h:2,1" to 1, "h:2,2" to 1, "v:2,1" to 1, "v:3,1" to 1)).dots)
        assertEquals(setOf("h:0,0"), errors(mapOf("h:0,0" to 1, "h:0,1" to 2, "v:0,0" to 2, "v:1,0" to 2)).lines)
        assertEquals(
            setOf("0,0", "0,1", "1,0", "1,1"),
            errors(mapOf("h:0,0" to 2, "h:0,1" to 2, "v:0,0" to 2, "v:1,0" to 2)).cells,
        )
    }

    @Test
    fun formatProblemsAndNoThumbnail() {
        val blank = DotPlateAuthoring.empty(3, 3)
        assertEquals(listOf("No dots"), DotPlateEngine.warnings(blank).map { it.message })
        val corner = blank.copy(dots = DotPlateAuthoring.toggleDot(blank, 0, 3).dots)
        assertEquals(0 to 3, DotPlateEngine.formatProblems(corner).single().point)
        assertNull(DotPlateEngine.renderThumbnail(puzzle(json("rule.canon.json")), JsonObject(emptyMap())))
    }
}
