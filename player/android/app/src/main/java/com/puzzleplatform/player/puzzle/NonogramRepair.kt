package com.puzzleplatform.player.puzzle

/**
 * Self-check for a nonogram read by the parser, the Android port of the web's
 * parsed-board repair (frontend utils/parsedNonogramRepair.ts, which runs
 * `autoRepair` from utils/nonogramStrips.ts with `singleReading`). Keep the two in
 * step.
 *
 * A published nonogram has one picture, and its clues say everything twice (every
 * cell is in a row and a column). So a clue set that line logic solves to the last
 * cell, with no contradiction, is right; a misread almost never does that. The check
 * finds the lines that contradict, tries the readings a scanner gets wrong (a digit
 * mixed up, dropped, split or merged), and keeps a change only when it is the one
 * likely misreading that lets the board solve. Anything less certain is left to the
 * person, with the suspect lines and the candidate fixes.
 *
 * The parse reads each clue once, so unlike the web's big-nonogram strips there are
 * no second readings or doubts: only the single-reading path is ported. Pure Kotlin
 * (no Android types) so it's unit-testable; the caller runs it off the main thread.
 */
object NonogramRepair {

    private const val UNKNOWN = -1
    private const val FILLED = 1

    /** A row or column, 0-based. */
    data class LineId(val isRow: Boolean, val index: Int) {
        /** "Row 3" / "Column 12", 1-based like the board. */
        val label: String get() = "${if (isRow) "Row" else "Column"} ${index + 1}"
    }

    /** A change to one line's clues. An empty list is a blank line. */
    data class Fix(val id: LineId, val from: List<Int>, val to: List<Int>, val why: String = "")

    /** What the check found, as shown beside the parsed board. */
    sealed interface Check {
        /** Still working; [progress] says on what. */
        data class Running(val progress: String = "") : Check
        /** Line logic solves the board as read. */
        data object Clean : Check
        /** No contradiction, but line logic alone doesn't finish the board. */
        data object Unfinished : Check
        /** [fixes] applied to the draft. [complete]: the fixed board solves by line logic. */
        data class Fixed(val fixes: List<Fix>, val complete: Boolean) : Check
        /** The clues contradict and no single fix is certain: nothing applied. */
        data class Stuck(val reason: String, val suspects: List<LineId>, val options: List<Fix>) : Check
        data class Failed(val message: String) : Check
    }

    /** Most lines a board may have for the two-line search to try every pair. */
    private const val PAIR_SEARCH_ALL_LINES = 100

    /** How long the two-line search may take. */
    const val PAIR_BUDGET_MS = 60_000L

    /**
     * Check [draft] and return the draft to use with what to show: fixes are applied
     * only when the repair settled on them; a stuck repair changes nothing and offers
     * its options. [onProgress] gets the running status; [checkCancelled] is called
     * between steps (throw from it to stop).
     */
    fun check(
        draft: NonogramDraft,
        onProgress: (String) -> Unit = {},
        checkCancelled: () -> Unit = {},
        budgetMs: Long = PAIR_BUDGET_MS,
    ): Pair<NonogramDraft, Check> {
        val rows = draft.rowClues.map(::clean)
        val cols = draft.colClues.map(::clean)
        if (rows.isEmpty() || cols.isEmpty()) return draft to Check.Clean
        return when (val r = Repair(rows, cols, onProgress, checkCancelled, budgetMs).run()) {
            is Result.Stuck -> draft to Check.Stuck(r.reason, r.suspects, r.options)
            is Result.Done -> {
                if (r.fixes.isEmpty()) draft to (if (r.solved) Check.Clean else Check.Unfinished)
                else r.fixes.fold(draft) { d, f -> setLine(d, f.id, f.to) } to Check.Fixed(r.fixes, r.solved)
            }
        }
    }

    /** [draft] with line [id] set to [clues] (a blank line written as [0], like the parser). */
    fun setLine(draft: NonogramDraft, id: LineId, clues: List<Int>): NonogramDraft {
        val value = clean(clues).ifEmpty { listOf(0) }
        return if (id.isRow) draft.copy(rowClues = draft.rowClues.mapIndexed { i, c -> if (i == id.index) value else c })
        else draft.copy(colClues = draft.colClues.mapIndexed { i, c -> if (i == id.index) value else c })
    }

    /** Clues as written in a fix: "3 1 12", or "0" for a blank line. */
    fun clueText(clues: List<Int>): String = clean(clues).ifEmpty { listOf(0) }.joinToString(" ")

    /** The canon writes a blank line as [] or [0]; the repair wants []. */
    private fun clean(clues: List<Int>) = clues.filter { it > 0 }

    private sealed interface Result {
        data class Done(val fixes: List<Fix>, val solved: Boolean) : Result
        data class Stuck(val reason: String, val suspects: List<LineId>, val options: List<Fix>) : Result
    }

    private class Propagation(val contradiction: Boolean, val settled: Int, val total: Int) {
        val solves get() = !contradiction && settled == total
    }

    /** Line-solve every row and column to a fixpoint, skipping [skip] (line indices: rows, then columns). */
    private fun propagateFull(rowClues: List<List<Int>>, colClues: List<List<Int>>, skip: Set<Int>): Propagation {
        val r = rowClues.size
        val c = colClues.size
        val g = IntArray(r * c) { UNKNOWN }
        val blocks = (rowClues + colClues).map { it.toIntArray() }
        val queue = ArrayDeque<Int>()
        val inQueue = BooleanArray(r + c) { true }
        for (l in 0 until r + c) queue.addLast(l)
        while (queue.isNotEmpty()) {
            val l = queue.removeFirst()
            inQueue[l] = false
            if (l in skip) continue
            val isRow = l < r
            val k = if (isRow) l else l - r
            val n = if (isRow) c else r
            val cells = IntArray(n) { t -> if (isRow) g[k * c + t] else g[t * c + k] }
            val res = NonogramHinter.solveLine(cells, blocks[l]) ?: return Propagation(true, 0, r * c)
            for (t in 0 until n) {
                if (cells[t] == UNKNOWN && res[t] != UNKNOWN) {
                    if (isRow) g[k * c + t] = res[t] else g[t * c + k] = res[t]
                    val other = if (isRow) r + t else t
                    if (!inQueue[other]) {
                        queue.addLast(other)
                        inQueue[other] = true
                    }
                }
            }
        }
        return Propagation(false, g.count { it != UNKNOWN }, r * c)
    }

    // Digits a scan or OCR mixes up.
    private val CONFUSED = mapOf(
        '0' to "689", '1' to "47", '2' to "7", '3' to "589", '4' to "19",
        '5' to "368", '6' to "058", '7' to "12", '8' to "03569", '9' to "0348",
    )

    /** Single-number misreadings of v: a digit mixed up, dropped, or a 1 gained. */
    internal fun confusions(v: Int): List<Int> {
        val s = v.toString()
        val out = LinkedHashSet<Int>()
        for (i in s.indices) {
            for (d in CONFUSED[s[i]].orEmpty()) out.add((s.substring(0, i) + d + s.substring(i + 1)).toInt())
            if (s.length > 1) out.add((s.substring(0, i) + s.substring(i + 1)).toInt())
        }
        out.add("1$s".toInt())
        out.add("${s}1".toInt())
        out.remove(v)
        return out.filter { it > 0 }
    }

    private fun minLength(c: List<Int>) = c.sum() + maxOf(0, c.size - 1)

    /**
     * Other clue lists the line may really have. With [delta] (the change the totals
     * call for), any one number may be off by delta, or a number delta missed or read
     * extra, a two-digit number split or two merged. Without it (when two lines are
     * wrong at once), the usual misreadings.
     */
    internal fun candidates(base: List<Int>, delta: Int?, maxLen: Int): List<List<Int>> {
        val out = LinkedHashMap<List<Int>, List<Int>>()
        val baseSum = base.sum()
        fun add(c: List<Int>) {
            if (c.any { it < 1 } || minLength(c) > maxLen || c == base) return
            if (delta != null && c.sum() - baseSum != delta) return
            out[c] = c
        }
        fun replaced(i: Int, vs: List<Int>) = base.subList(0, i) + vs + base.subList(i + 1, base.size)
        base.forEachIndexed { i, v ->
            if (delta != null) add(replaced(i, listOf(v + delta)))
            else for (w in confusions(v)) add(replaced(i, listOf(w)))
            val s = v.toString()
            for (k in 1 until s.length) add(replaced(i, listOf(s.substring(0, k).toInt(), s.substring(k).toInt())))
            add(replaced(i, emptyList()))
            if (i + 1 < base.size) {
                val tail = base.subList(i + 2, base.size)
                "$v${base[i + 1]}".toIntOrNull()?.let { add(base.subList(0, i) + it + tail) }
                add(base.subList(0, i) + listOf(base[i + 1], v) + tail)
            }
        }
        if (delta != null && delta > 0) for (i in 0..base.size) add(base.subList(0, i) + delta + base.subList(i, base.size))
        return out.values.toList()
    }

    /** One run of the repair on a board read once. */
    private class Repair(
        private val rows: List<List<Int>>,
        private val cols: List<List<Int>>,
        private val onProgress: (String) -> Unit,
        private val checkCancelled: () -> Unit,
        private val budgetMs: Long,
    ) {
        private val r = rows.size
        private val c = cols.size
        private val ids: List<LineId> = List(r) { LineId(true, it) } + List(c) { LineId(false, it) }
        private fun index(id: LineId) = if (id.isRow) id.index else r + id.index
        private fun cur(id: LineId) = if (id.isRow) rows[id.index] else cols[id.index]
        private fun maxLen(id: LineId) = if (id.isRow) c else r
        private var evals = 0

        private fun eval(over: Map<LineId, List<Int>> = emptyMap(), skip: Set<LineId> = emptySet()): Propagation =
            propagateFull(
                List(r) { over[LineId(true, it)] ?: rows[it] },
                List(c) { over[LineId(false, it)] ?: cols[it] },
                skip.mapTo(HashSet(), ::index),
            )

        private fun tick(what: () -> String) {
            if (++evals % 4 == 0) {
                checkCancelled()
                onProgress(what())
            }
        }

        fun run(): Result {
            val base = eval()
            val totalsGap = rows.sumOf { it.sum() } - cols.sumOf { it.sum() }
            if (!base.contradiction && totalsGap == 0) return Result.Done(emptyList(), base.settled == base.total)

            fun finish(chosen: List<Fix>, why: String): Result {
                val fixes = chosen.map { it.copy(why = why) }
                return Result.Done(fixes, eval(fixes.associate { it.id to it.to }).solves)
            }

            // 1. The misread line: the one whose removal clears the contradiction. With
            // the totals off but nothing contradicting yet, every line (a board read
            // once has no doubts to go on).
            val suspects = if (base.contradiction) {
                ids.filterIndexed { i, id ->
                    if (i % 5 == 4) {
                        checkCancelled()
                        onProgress("looking for the misread line… ${i + 1}/${ids.size}")
                    }
                    !eval(skip = setOf(id)).contradiction
                }
            } else ids

            // 2. One line wrong: try its likely readings, with the totals' change.
            val solved = mutableListOf<Fix>()
            val clean = mutableListOf<Fix>()
            for (id in suspects) {
                val delta = if (id.isRow) -totalsGap else totalsGap
                val from = cur(id)
                for (cand in candidates(from, delta, maxLen(id))) {
                    val p = eval(mapOf(id to cand))
                    if (p.solves) solved += Fix(id, from, cand)
                    else if (!p.contradiction) clean += Fix(id, from, cand)
                    tick { "trying fixes for ${id.label}…" }
                }
            }
            if (solved.size == 1) return finish(solved, "the only change to this line that lets the board solve")
            if (solved.size > 1)
                return Result.Stuck("more than one fix lets the board solve: pick the one the scan shows", suspects, solved)
            if (clean.size == 1)
                return finish(
                    clean,
                    "the only change to this line that clears the contradiction (line logic doesn't finish the board: check the picture)",
                )
            if (clean.size > 1)
                return Result.Stuck("several fixes clear the contradiction: pick the one the scan shows", suspects, clean)

            // 3. Two lines wrong: on a board of up to PAIR_SEARCH_ALL_LINES lines, every
            // pair whose removal clears the contradiction, with each one's misreadings.
            val lines = if (ids.size <= PAIR_SEARCH_ALL_LINES) ids else emptyList()
            val started = System.currentTimeMillis()
            val pairFixes = mutableListOf<List<Fix>>()
            outer@ for (a in lines.indices) {
                for (b in a + 1 until lines.size) {
                    if (System.currentTimeMillis() - started > budgetMs) break@outer
                    val x = lines[a]
                    val y = lines[b]
                    tick { "looking for two misread lines… ${a + 1}/${lines.size}" }
                    if (eval(skip = setOf(x, y)).contradiction) continue
                    val sx = cur(x).sum()
                    val sy = cur(y).sum()
                    val cy = candidates(cur(y), null, maxLen(y))
                    for (p in candidates(cur(x), null, maxLen(x))) {
                        for (q in cy) {
                            // The pair must close the totals' gap.
                            val dr = (if (x.isRow) p.sum() - sx else 0) + (if (y.isRow) q.sum() - sy else 0)
                            val dc = (if (!x.isRow) p.sum() - sx else 0) + (if (!y.isRow) q.sum() - sy else 0)
                            if (totalsGap + dr - dc != 0) continue
                            if (eval(mapOf(x to p, y to q)).solves) pairFixes += listOf(Fix(x, cur(x), p), Fix(y, cur(y), q))
                            tick { "trying fixes for ${x.label} and ${y.label}…" }
                        }
                    }
                }
            }
            if (pairFixes.size == 1) return finish(pairFixes[0], "the only change to these two lines that lets the board solve")
            val reason = when {
                pairFixes.size > 1 -> "more than one pair of fixes lets the board solve: pick what the scan shows"
                suspects.isNotEmpty() && suspects.size < ids.size ->
                    "no likely misreading of ${suspects.take(4).joinToString(", ") { it.label }} lets the board solve: read the scan and type the clues"
                ids.size > PAIR_SEARCH_ALL_LINES ->
                    "the clues contradict each other, no one line explains it, and the board is too big to try every pair: check the scan"
                else -> "the clues contradict each other and no likely misreading of one or two lines explains it: check the scan"
            }
            return Result.Stuck(reason, if (suspects.size < ids.size) suspects else emptyList(), pairFixes.flatten())
        }
    }
}
