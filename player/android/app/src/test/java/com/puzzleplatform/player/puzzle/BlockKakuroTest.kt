package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Block Kakuro (type 62): the engine's block checks, the block rules and authoring. */
class BlockKakuroTest {

    // Unit tests run from the app module directory. The magazine's worked example.
    private val example = Json.parseToJsonElement(
        File("../../../docs/block-kakuro/block-kakuro-example.canon.json").readText()
    ).jsonObject

    // Its printed answer, as "col,row" -> digit.
    private val answer = listOf(
        listOf(0, 0, 0, 0, 0),
        listOf(0, 9, 7, 0, 0),
        listOf(0, 8, 9, 7, 5),
        listOf(0, 0, 8, 6, 7),
        listOf(0, 0, 2, 3, 1),
    ).flatMapIndexed { r, row -> row.mapIndexedNotNull { c, v -> if (v > 0) "$c,$r" to v else null } }.toMap()

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "bk",
        puzzleType = 62,
        puzzleTypeName = "block-kakuro",
        puzzleTypeJpLabel = "ブロック足し算クロス",
        difficulty = 3,
        canonRepr = canon,
    )

    private fun canon(cells: String, blocks: String) =
        Json.parseToJsonElement("""{"cells":$cells,"blocks":$blocks}""").jsonObject

    // One 2-cell run of 3: 1 2 and 2 1 both satisfy the runs.
    private val oneRun = """[[{"type":"clue"},{"type":"clue"},{"type":"clue"}],
        [{"type":"clue","right":3},{"type":"empty"},{"type":"empty"}]]"""

    @Test
    fun `engine is registered for type 62 and reads the blocks`() {
        assertEquals(BlockKakuroEngine, PuzzleEngines.forType(62))
        val blocks = KakuroEngine.parseBlocks(puzzle(example))
        assertEquals(
            listOf(BlockKakuroRules.Block(2, 2, 2, 2, 30), BlockKakuroRules.Block(3, 3, 2, 2, 17)),
            blocks,
        )
    }

    @Test
    fun `the printed answer completes the example`() {
        assertTrue(BlockKakuroEngine.isComplete(puzzle(example), answer))
        val analysis = KakuroEngine.analyze(puzzle(example), answer)
        assertTrue(analysis.cellErrors.isEmpty() && analysis.blockErrors.isEmpty())
    }

    @Test
    fun `a block decides between run-only solutions`() {
        val p = puzzle(canon(oneRun, """[{"top":1,"left":1,"rows":1,"cols":1,"sum":2}]"""))
        assertTrue(BlockKakuroEngine.isComplete(p, mapOf("1,1" to 2, "2,1" to 1)))
        assertFalse(BlockKakuroEngine.isComplete(p, mapOf("1,1" to 1, "2,1" to 2)))
        val analysis = KakuroEngine.analyze(p, mapOf("1,1" to 1, "2,1" to 2))
        assertEquals(setOf(0), analysis.blockErrors)
        assertEquals(setOf("1,1"), analysis.cellErrors)
    }

    @Test
    fun `live check flags repeats and overshoot but not a partial block under its sum`() {
        val blocks = listOf(BlockKakuroRules.Block(0, 0, 2, 2, 20))
        assertTrue(BlockKakuroRules.analyze(blocks, mapOf("0,0" to 9, "1,0" to 8)).blockErrors.isEmpty())
        assertEquals(
            setOf("0,0", "1,1"),
            BlockKakuroRules.analyze(blocks, mapOf("0,0" to 5, "1,1" to 5)).cellErrors,
        )
        assertEquals(setOf(0), BlockKakuroRules.analyze(blocks, mapOf("0,0" to 9, "1,0" to 8, "0,1" to 7)).blockErrors)
    }

    @Test
    fun `a kakuro canon has no blocks`() {
        val p = puzzle(Json.parseToJsonElement("""{"cells":$oneRun}""").jsonObject)
        assertTrue(KakuroEngine.parseBlocks(p).isEmpty())
        assertTrue(KakuroEngine.isComplete(p, mapOf("1,1" to 1, "2,1" to 2)))
    }

    @Test
    fun `format problems match the web and API`() {
        val cells = KakuroAuthoring.draftFromCanon(example).cells
        fun texts(vararg blocks: BlockKakuroRules.Block) =
            BlockKakuroRules.formatProblems(cells, blocks.toList()).map { it.text }

        assertEquals(emptyList<String>(), texts(*KakuroEngine.parseBlocks(puzzle(example)).toTypedArray()))
        assertEquals(listOf("Block at R4C4 runs off the grid"), texts(BlockKakuroRules.Block(3, 3, 3, 1, 10)))
        assertEquals(
            listOf("Block at R1C1 covers clue cell R1C1, R1C2, R2C1", "Block at R1C1 has no sum"),
            texts(BlockKakuroRules.Block(0, 0, 2, 2, null)),
        )
        assertEquals(
            listOf("Block at R3C2: 2 different digits can't add up to 18"),
            texts(BlockKakuroRules.Block(2, 1, 1, 2, 18)),
        )
        assertEquals(
            listOf("Block at R5C5 ends in the same cell as block 1"),
            texts(BlockKakuroRules.Block(3, 3, 2, 2, 17), BlockKakuroRules.Block(4, 4, 1, 1, 1)),
        )
    }

    @Test
    fun `authoring round-trips the canon and edits blocks`() {
        val draft = BlockKakuroAuthoring.draftFromCanon(example)
        val canon = BlockKakuroAuthoring.canonFromDraft(draft)
        assertEquals(example["blocks"], canon["blocks"])
        assertEquals(5, (canon["cells"] as JsonArray).size)
        assertEquals(draft, BlockKakuroAuthoring.draftFromCanon(canon))

        // Drag from (col 4, row 2) to (col 1, row 1): normalised, sum unset.
        val added = BlockKakuroAuthoring.addBlock(draft, 4, 2, 1, 1)
        assertEquals(BlockKakuroRules.Block(1, 1, 2, 4, null), added.blocks.last())
        assertTrue(BlockKakuroAuthoring.formatProblems(added).any { it.endsWith("has no sum") })
        assertEquals(1, BlockKakuroAuthoring.blockAt(draft, 4, 4))
        assertNull(BlockKakuroAuthoring.blockAt(draft, 2, 2))
        assertEquals(31, BlockKakuroAuthoring.setSum(draft, 0, 31).blocks[0].sum)
        assertEquals(1, BlockKakuroAuthoring.deleteBlock(draft, 0).blocks.size)
        assertTrue("No blocks" in BlockKakuroAuthoring.problems(draft.copy(blocks = emptyList())))
        assertEquals(emptyList<String>(), BlockKakuroAuthoring.problems(draft))
    }

    @Test
    fun `deleting a row or column drops the blocks over it and shifts the rest`() {
        val draft = BlockKakuroAuthoring.draftFromCanon(example)
        assertEquals(listOf(BlockKakuroRules.Block(2, 2, 2, 2, 30)), KakuroAuthoring.removeRow(draft, 4).blocks)
        assertEquals(
            listOf(BlockKakuroRules.Block(1, 2, 2, 2, 30), BlockKakuroRules.Block(2, 3, 2, 2, 17)),
            KakuroAuthoring.removeRow(draft, 0).blocks,
        )
        assertEquals(listOf(BlockKakuroRules.Block(3, 2, 2, 2, 17)), KakuroAuthoring.removeCol(draft, 2).blocks)
    }
}
