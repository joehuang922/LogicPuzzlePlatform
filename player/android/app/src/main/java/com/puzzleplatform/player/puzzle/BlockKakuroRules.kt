package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Block Kakuro (type 62) block rules, ported from
 * frontend/src/components/blockKakuroRules.ts: change both. The kakuro run rules
 * stay in [KakuroEngine].
 *
 * A block is a rectangle of white cells outlined by thick lines; its digits are all
 * different and add up to [Block.sum], printed in its bottom-right cell. Blocks may
 * overlap. [sum] is null only mid-edit (a block drawn but not yet numbered).
 */
object BlockKakuroRules {

    data class Block(val top: Int, val left: Int, val rows: Int, val cols: Int, val sum: Int?) {
        val bottom: Int get() = top + rows - 1
        val right: Int get() = left + cols - 1

        /** The block's cells as "col,row" value keys (the board's and the answer's keys). */
        fun keys(): List<String> = buildList {
            for (r in top until top + rows) for (c in left until left + cols) add("$c,$r")
        }

        fun contains(col: Int, row: Int): Boolean = row in top..bottom && col in left..right
    }

    data class Analysis(
        /** Cells "col,row" whose digit takes part in a broken block. */
        val cellErrors: Set<String>,
        /** Indexes into the block list of the blocks already broken. */
        val blockErrors: Set<Int>,
    )

    /** A format problem; [block] indexes the block it is about, to mark on the board. */
    data class Problem(val text: String, val block: Int)

    /** A canon's `blocks` (missing or malformed entries dropped). */
    fun parseBlocks(element: JsonElement?): List<Block> =
        (element as? JsonArray)?.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            fun int(key: String) = (o[key] as? JsonPrimitive)?.intOrNull
            Block(
                top = int("top") ?: return@mapNotNull null,
                left = int("left") ?: return@mapNotNull null,
                rows = int("rows") ?: return@mapNotNull null,
                cols = int("cols") ?: return@mapNotNull null,
                sum = int("sum"),
            )
        } ?: emptyList()

    fun toJson(blocks: List<Block>): JsonArray = JsonArray(blocks.map { b ->
        JsonObject(
            mapOf(
                "top" to JsonPrimitive(b.top),
                "left" to JsonPrimitive(b.left),
                "rows" to JsonPrimitive(b.rows),
                "cols" to JsonPrimitive(b.cols),
                "sum" to JsonPrimitive(b.sum ?: 0),
            )
        )
    })

    /** The smallest and largest totals of [n] different digits 1-9. */
    fun sumRange(n: Int): IntRange = n * (n + 1) / 2..n * (19 - n) / 2

    /**
     * Certain violations only, like kakuro's runs: a digit repeated in a block, a full
     * block that adds up wrong, a partly filled block already over its sum.
     */
    fun analyze(blocks: List<Block>, values: Map<String, Int>): Analysis {
        val cellErrors = mutableSetOf<String>()
        val blockErrors = mutableSetOf<Int>()
        blocks.forEachIndexed { i, b ->
            val keys = b.keys()
            val filled = keys.filter { (values[it] ?: 0) > 0 }
            filled.groupBy { values.getValue(it) }.values.filter { it.size > 1 }.forEach {
                cellErrors.addAll(it)
                blockErrors.add(i)
            }
            val sum = b.sum ?: return@forEachIndexed
            val total = filled.sumOf { values.getValue(it) }
            if ((filled.size == keys.size && total != sum) || total > sum) {
                cellErrors.addAll(filled)
                blockErrors.add(i)
            }
        }
        return Analysis(cellErrors, blockErrors)
    }

    /** Every block full, adding up to its sum, with no digit repeated. */
    fun solved(blocks: List<Block>, values: Map<String, Int>): Boolean = blocks.all { b ->
        val digits = b.keys().map { values[it] ?: 0 }
        digits.all { it > 0 } && digits.toSet().size == digits.size && digits.sum() == b.sum
    }

    /**
     * Format problems that block saving; the API's checkBlockKakuro
     * (api/src/lib/schema.ts) rejects the same.
     */
    fun formatProblems(cells: List<List<KakuroEngine.Cell>>, blocks: List<Block>): List<Problem> {
        val problems = mutableListOf<Problem>()
        val rows = cells.size
        val cols = cells.firstOrNull()?.size ?: 0
        val corners = mutableMapOf<Pair<Int, Int>, Int>()
        blocks.forEachIndexed { i, b ->
            val name = "Block at R${b.top + 1}C${b.left + 1}"
            val n = b.rows * b.cols
            if (b.top < 0 || b.left < 0 || b.top + b.rows > rows || b.left + b.cols > cols) {
                problems.add(Problem("$name runs off the grid", i))
                return@forEachIndexed
            }
            if (n > 9) problems.add(Problem("$name has $n cells (at most 9)", i))
            val clues = buildList {
                for (r in b.top..b.bottom) for (c in b.left..b.right) {
                    if (cells[r][c] !is KakuroEngine.Cell.Empty) add("R${r + 1}C${c + 1}")
                }
            }
            if (clues.isNotEmpty()) problems.add(Problem("$name covers clue cell ${clues.joinToString(", ")}", i))
            if (b.sum == null) {
                problems.add(Problem("$name has no sum", i))
            } else if (n <= 9 && b.sum !in sumRange(n)) {
                problems.add(Problem("$name: $n different digits can't add up to ${b.sum}", i))
            }
            val corner = b.bottom to b.right
            val other = corners[corner]
            if (other != null) {
                problems.add(Problem("$name ends in the same cell as block ${other + 1}", i))
            } else {
                corners[corner] = i
            }
        }
        return problems
    }
}
