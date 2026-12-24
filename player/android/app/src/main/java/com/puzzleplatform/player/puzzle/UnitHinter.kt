package com.puzzleplatform.player.puzzle

/**
 * Offline hint ladder for the sudoku family (plain, combo, unequal, joint, calc sudoku, ...):
 * the Kotlin port of player/solver/src/plugins/sudoku (units.ts + techniques.ts) and
 * hint.ts. It reads cells, units, peers and any inequality signs from a [Geometry], so
 * [SudokuHinter] (one N x N, 9x9 to 30x30), [ComboSudokuHinter] (overlapping 9x9 boards)
 * and [UnequalSudokuHinter] (9x9 with signs) share every rung. Runs on-device, no
 * network; units are scanned in geometry order, matching the TS engine step for step.
 */
object UnitHinter {

    /** DIAG: a main diagonal (diagonal sudoku); the ladder treats it as a line, as the TS "diag". */
    enum class Kind(val noun: String) { ROW("row"), COL("column"), BOX("box"), DIAG("diagonal") }

    /**
     * How a cell's digit must relate to the digit across a pair, as the TS RelationKind:
     * across an inequality sign this cell is the SMALLER / LARGER one; across a joint
     * (joint sudoku) the two are ADJACENT (differ by 1); across an unjoined joint-sudoku
     * pair they are APART (don't); across a calc-sudoku number they add up to (SUM) or
     * differ by (DIFF) the relation's `k`.
     */
    enum class RelationKind { SMALLER, LARGER, ADJACENT, APART, SUM, DIFF }

    /** One side of a pair relation: the cell across it, how this cell's digit relates, and
     * the number of a SUM / DIFF relation. */
    data class Relation(val other: Int, val kind: RelationKind, val k: Int = 0)

    /** Does digit [v] fit digit [w] across a relation of [kind] (with its [k])? */
    fun relationFits(v: Int, w: Int, kind: RelationKind, k: Int = 0): Boolean = when (kind) {
        RelationKind.SMALLER -> v < w
        RelationKind.LARGER -> v > w
        RelationKind.ADJACENT -> kotlin.math.abs(v - w) == 1
        RelationKind.APART -> kotlin.math.abs(v - w) != 1
        RelationKind.SUM -> v + w == k
        RelationKind.DIFF -> kotlin.math.abs(v - w) == k
    }

    /**
     * The digits (bit v = digit v) the cell across a relation may still hold when this
     * cell's candidates are [m]: those fitting at least one of them (TS relationKeep).
     */
    fun relationKeep(m: Int, kind: RelationKind, k: Int = 0): Int = when (kind) {
        RelationKind.SMALLER -> ((m and -m) * 2 - 1).inv() // other > min(this)
        RelationKind.LARGER -> Integer.highestOneBit(m) - 1 // other < max(this)
        RelationKind.ADJACENT -> (m shl 1) or (m ushr 1)
        RelationKind.APART -> {
            // Ruled out only where every candidate here is next to it.
            var near = -1
            var rest = m
            while (rest != 0) {
                val b = rest and -rest
                near = near and ((b shl 1) or (b ushr 1))
                rest = rest and (rest - 1)
            }
            if (m == 0) -1 else near.inv()
        }
        RelationKind.SUM -> {
            var keep = 0
            var rest = m
            while (rest != 0) {
                val v = Integer.numberOfTrailingZeros(rest)
                if (k - v in 1..30) keep = keep or (1 shl (k - v))
                rest = rest and (rest - 1)
            }
            keep
        }
        RelationKind.DIFF -> ((m shl k) or (m ushr k)) and 1.inv()
    }

    /**
     * Cells 0 until [size]; [units] (each [digits] cell ids) in scan order with their [kinds];
     * [key] maps a cell to the client's "col,row", [cellLabel]/[unitLabel] name them.
     * [less] holds inequality signs as (smaller, larger) cell pairs (unequal sudoku only);
     * [joints] neighbour pairs holding consecutive digits and [apart] pairs that don't
     * (joint sudoku only). [cages] are framed sudoku's sum cages (see [withCages]) or arrow
     * sudoku's arrows (see [withArrows]).
     * [sums] / [diffs] are calc sudoku's (a, b, k) pairs: the two add up to / differ by k.
     */
    class Geometry(
        val size: Int,
        val units: List<IntArray>,
        val kinds: List<Kind>,
        val key: (Int) -> String,
        val cellLabel: (Int) -> String,
        val unitLabel: (Int) -> String,
        val less: List<Pair<Int, Int>> = emptyList(),
        val joints: List<Pair<Int, Int>> = emptyList(),
        val apart: List<Pair<Int, Int>> = emptyList(),
        val cages: List<Cage> = emptyList(),
        val sums: List<Triple<Int, Int, Int>> = emptyList(),
        val diffs: List<Triple<Int, Int, Int>> = emptyList(),
    ) {
        /** Digits run 1..digits: 9 on a standard board, room width x height in general. */
        val digits: Int = units.firstOrNull()?.size ?: 9

        /** Per cell, the indices of the units containing it, ascending. */
        val cellUnits: Array<IntArray>

        /** Per cell, every other cell sharing a unit with it. */
        val peers: Array<IntArray>

        /** Per cell, its pair relations: signs, then joints, apart pairs, sums and differences (as TS). */
        val relations: Array<List<Relation>> = run {
            val rel = Array(size) { mutableListOf<Relation>() }
            fun add(pairs: List<Pair<Int, Int>>, ka: RelationKind, kb: RelationKind) {
                for ((a, b) in pairs) {
                    rel[a].add(Relation(b, ka))
                    rel[b].add(Relation(a, kb))
                }
            }
            add(less, RelationKind.SMALLER, RelationKind.LARGER)
            add(joints, RelationKind.ADJACENT, RelationKind.ADJACENT)
            add(apart, RelationKind.APART, RelationKind.APART)
            for ((list, kind) in listOf(sums to RelationKind.SUM, diffs to RelationKind.DIFF)) {
                for ((a, b, k) in list) {
                    rel[a].add(Relation(b, kind, k))
                    rel[b].add(Relation(a, kind, k))
                }
            }
            Array<List<Relation>>(size) { rel[it] }
        }

        /** A copy of this geometry with inequality signs [less]. */
        fun withSigns(less: List<Pair<Int, Int>>): Geometry =
            Geometry(size, units, kinds, key, cellLabel, unitLabel, less, joints, apart, cages, sums, diffs)

        /** A copy of this geometry with joint sudoku's [joints] and [apart] pairs. */
        fun withJoints(joints: List<Pair<Int, Int>>, apart: List<Pair<Int, Int>>): Geometry =
            Geometry(size, units, kinds, key, cellLabel, unitLabel, less, joints, apart, cages, sums, diffs)

        /** A copy of this geometry with calc sudoku's [sums] and [diffs] (TS withArithmetic). */
        fun withArithmetic(sums: List<Triple<Int, Int, Int>>, diffs: List<Triple<Int, Int, Int>>): Geometry =
            Geometry(size, units, kinds, key, cellLabel, unitLabel, less, joints, apart, cages, sums, diffs)

        /**
         * A copy of this geometry with sum cages: each (cells, sum) says the cells' digits
         * add up to sum (TS withCages). Digits may repeat in a cage unless two of its
         * cells share a unit.
         */
        fun withCages(sumCages: List<Pair<List<Int>, Int>>): Geometry {
            val peerSets = peers.map { it.toHashSet() }
            val full = sumCages.map { (cells, sum) ->
                val sorted = cells.sorted().toIntArray()
                Cage(sorted, sum, Array(sorted.size) { i -> BooleanArray(sorted.size) { j -> i != j && sorted[j] in peerSets[sorted[i]] } })
            }
            return Geometry(size, units, kinds, key, cellLabel, unitLabel, less, joints, apart, full, sums, diffs)
        }

        /** A copy of this geometry with arrows (cell ids, circle first): each circle's digit is the sum of the rest. */
        fun withArrows(arrows: List<List<Int>>): Geometry {
            val peerSets = peers.map { it.toHashSet() }
            val full = arrows.map { cells ->
                Cage(
                    cells.toIntArray(), 0,
                    Array(cells.size) { i -> BooleanArray(cells.size) { j -> i != j && cells[j] in peerSets[cells[i]] } },
                    arrow = true,
                )
            }
            return Geometry(size, units, kinds, key, cellLabel, unitLabel, less, joints, apart, full, sums, diffs)
        }

        /** Per cell, the index of its cage in [cages], or -1. */
        val cellCage: IntArray = IntArray(size) { -1 }.also { cc ->
            cages.forEachIndexed { k, cage -> for (id in cage.cells) cc[id] = k }
        }

        init {
            val cu = Array(size) { mutableListOf<Int>() }
            val ps = Array(size) { linkedSetOf<Int>() }
            units.forEachIndexed { u, unit ->
                for (id in unit) {
                    cu[id].add(u)
                    for (other in unit) if (other != id) ps[id].add(other)
                }
            }
            cellUnits = Array(size) { cu[it].toIntArray() }
            peers = Array(size) { ps[it].toIntArray() }
        }
    }

    /**
     * A sum cage: its cells (ascending ids) and their total; `peer[i][j]` says cells i
     * and j share a unit (so must differ). The TS `Cage`. On an [arrow] (arrow sudoku)
     * the cells run from the circle to the head, the circle's digit (cells[0]) is the sum
     * of the other cells, and [sum] is unused.
     */
    class Cage(val cells: IntArray, val sum: Int, val peer: Array<BooleanArray>, val arrow: Boolean = false)

    /**
     * The digits each cage cell can still take in some completion of the cage (TS
     * cageSupport): per cell, a mask (bit v = digit v) of the digits used by any
     * assignment from [dom] (each cell's candidate mask) that adds up to the sum
     * (on an arrow, to the circle's digit), with different digits in cells that share a
     * unit. Null when no assignment fits.
     */
    fun cageSupport(cage: Cage, dom: IntArray): IntArray? {
        val masks = IntArray(cage.cells.size) { dom[cage.cells[it]] }
        if (!cage.arrow) return sumSupport(masks, cage.peer, cage.sum)
        // An arrow: every digit the circle can hold is a sum the rest may reach.
        val n = masks.size - 1
        val peer = Array(n) { i -> BooleanArray(n) { j -> cage.peer[i + 1][j + 1] } }
        val support = IntArray(n + 1)
        var m = masks[0]
        while (m != 0) {
            val b = m and -m
            m = m and (m - 1)
            val rest = IntArray(n) { i -> if (cage.peer[0][i + 1]) masks[i + 1] and b.inv() else masks[i + 1] }
            val fit = sumSupport(rest, peer, Integer.numberOfTrailingZeros(b)) ?: continue
            support[0] = support[0] or b
            for (i in 0 until n) support[i + 1] = support[i + 1] or fit[i]
        }
        return support.takeIf { it[0] != 0 }
    }

    /** [cageSupport] on plain masks: the digits used by assignments adding up to [sum]. */
    private fun sumSupport(masks: IntArray, peer: Array<BooleanArray>, sum: Int): IntArray? {
        val k = masks.size
        val chosen = IntArray(k)
        // Fill the cells other than `fixed` in order; true once one assignment fits.
        fun fill(fixed: Int, i: Int, left: Int): Boolean {
            if (i == fixed) return fill(fixed, i + 1, left)
            if (i == k) return left == 0
            var m = masks[i]
            while (m != 0) {
                val w = Integer.numberOfTrailingZeros(m)
                m = m and (m - 1)
                if (w > left) break
                var clash = false
                for (j in 0 until k) {
                    if ((j < i || j == fixed) && j != i && chosen[j] == w && peer[i][j]) {
                        clash = true
                        break
                    }
                }
                if (clash) continue
                chosen[i] = w
                if (fill(fixed, i + 1, left - w)) return true
            }
            return false
        }
        val support = IntArray(k)
        for (i in 0 until k) {
            var m = masks[i]
            while (m != 0) {
                val v = Integer.numberOfTrailingZeros(m)
                m = m and (m - 1)
                chosen.fill(0)
                chosen[i] = v
                if (fill(i, 0, sum - v)) support[i] = support[i] or (1 shl v)
            }
            if (support[i] == 0) return null
        }
        return support
    }

    /** A candidate elimination a technique justifies (no placement yet). */
    data class Elimination(val cell: Int, val digits: List<Int>)

    /** A forced placement a technique determines. */
    data class Placement(val cell: Int, val value: Int)

    /** One hint step, mirroring the TS `Step`. Cell ids index the board's [Geometry]. */
    data class Step(
        val technique: String,
        val focusCells: List<Int>,
        val eliminations: List<Elimination> = emptyList(),
        val placement: Placement? = null,
        val explanation: String,
        val depth: Int,
    )

    /**
     * A read-only candidate board: each cell's digit (0 = empty) and, per empty cell, the
     * digits its peers leave legal (and, with signs, that fit every filled neighbour
     * across a sign). Reasons from committed digits only; pencil marks are ignored.
     */
    class Board(val geo: Geometry, val values: IntArray, val candidates: Array<IntArray>) {
        fun isEmpty(id: Int): Boolean = values[id] == 0

        /** A copy with [eliminations] struck from the candidates (values unchanged). */
        fun withEliminations(eliminations: List<Elimination>): Board {
            val next = candidates.copyOf()
            for ((cell, digits) in eliminations) next[cell] = next[cell].filter { it !in digits }.toIntArray()
            return Board(geo, values, next)
        }

        companion object {
            fun build(geo: Geometry, values: IntArray): Board {
                val candidates = Array(geo.size) { id ->
                    if (values[id] != 0) return@Array IntArray(0)
                    val taken = BooleanArray(geo.digits + 1)
                    for (peer in geo.peers[id]) if (values[peer] in 1..geo.digits) taken[values[peer]] = true
                    (1..geo.digits).filter { d ->
                        !taken[d] && geo.relations[id].all { (other, kind, k) ->
                            val w = values[other]
                            w == 0 || relationFits(d, w, kind, k)
                        }
                    }.toIntArray()
                }
                // Cages and arrows: keep only digits that some completion uses (the
                // filled cells count as fixed digits).
                for (cage in geo.cages) {
                    val dom = IntArray(geo.size)
                    for (id in cage.cells) {
                        dom[id] = if (values[id] != 0) 1 shl values[id] else candidates[id].fold(0) { m, d -> m or (1 shl d) }
                    }
                    val support = cageSupport(cage, dom) ?: continue // a broken cage: the board already conflicts
                    cage.cells.forEachIndexed { i, id ->
                        if (values[id] == 0) candidates[id] = candidates[id].filter { support[i] and (1 shl it) != 0 }.toIntArray()
                    }
                }
                return Board(geo, values, candidates)
            }
        }
    }

    // --- Technique ladder, easiest-first by depth. ---

    /** Depth 0: a cell with exactly one remaining candidate. */
    private fun nakedSingle(board: Board): Step? {
        val geo = board.geo
        for (id in 0 until geo.size) {
            if (board.isEmpty(id) && board.candidates[id].size == 1) {
                val value = board.candidates[id][0]
                return Step(
                    technique = "naked-single",
                    focusCells = listOf(id),
                    placement = Placement(id, value),
                    explanation = "${geo.cellLabel(id)} has only one possible digit left: $value.",
                    depth = 0,
                )
            }
        }
        return null
    }

    /** Depth 1: a digit that fits in exactly one cell of some unit. */
    private fun hiddenSingle(board: Board): Step? {
        val geo = board.geo
        for (u in geo.units.indices) {
            val unit = geo.units[u]
            for (v in 1..geo.digits) {
                val spots = unit.filter { board.isEmpty(it) && v in board.candidates[it] }
                if (spots.size == 1) {
                    // Skip if it's also a naked single (depth 0 would have caught it).
                    if (board.candidates[spots[0]].size == 1) continue
                    val id = spots[0]
                    return Step(
                        technique = "hidden-single",
                        focusCells = listOf(id),
                        placement = Placement(id, v),
                        explanation = "In ${geo.unitLabel(u)}, $v can only go in ${geo.cellLabel(id)}.",
                        depth = 1,
                    )
                }
            }
        }
        return null
    }

    /**
     * Depth 1 (after hidden singles): an inequality sign between two empty cells. The
     * smaller cell must stay below the larger one's biggest candidate, and the larger
     * above the smaller one's least. Only on boards with signs.
     */
    private fun inequality(board: Board): Step? {
        val geo = board.geo
        for ((a, b) in geo.less) {
            if (!board.isEmpty(a) || !board.isEmpty(b)) continue
            val ca = board.candidates[a]
            val cb = board.candidates[b]
            if (ca.isEmpty() || cb.isEmpty()) continue
            val maxB = cb.max()
            val dropA = ca.filter { it >= maxB }
            if (dropA.isNotEmpty()) {
                return Step(
                    technique = "inequality",
                    focusCells = listOf(a, b),
                    eliminations = listOf(Elimination(a, dropA)),
                    explanation = "${geo.cellLabel(a)} is smaller than ${geo.cellLabel(b)}, which is at most $maxB, " +
                        "so ${geo.cellLabel(a)} can't be ${dropA.joinToString(", ")}.",
                    depth = 1,
                )
            }
            val minA = ca.min()
            val dropB = cb.filter { it <= minA }
            if (dropB.isNotEmpty()) {
                return Step(
                    technique = "inequality",
                    focusCells = listOf(a, b),
                    eliminations = listOf(Elimination(b, dropB)),
                    explanation = "${geo.cellLabel(b)} is larger than ${geo.cellLabel(a)}, which is at least $minA, " +
                        "so ${geo.cellLabel(b)} can't be ${dropB.joinToString(", ")}.",
                    depth = 1,
                )
            }
        }
        return null
    }

    /**
     * Depth 1 (after the inequality rung): joint sudoku's pairs between two empty cells. A
     * joined cell keeps only digits with a consecutive candidate across the joint; an
     * unjoined neighbour loses a digit when every candidate across is next to it. Joints
     * first, then apart pairs, each pair tried both ways, as the TS rung.
     */
    private fun joint(board: Board): Step? {
        val geo = board.geo
        val pairs = geo.joints.map { Triple(it.first, it.second, true) } +
            geo.apart.map { Triple(it.first, it.second, false) }
        for ((a, b, joined) in pairs) {
            if (!board.isEmpty(a) || !board.isEmpty(b)) continue
            for ((x, y) in listOf(a to b, b to a)) {
                val cy = board.candidates[y]
                if (cy.isEmpty()) continue
                val drop = board.candidates[x].filter { d ->
                    if (joined) cy.none { w -> kotlin.math.abs(d - w) == 1 }
                    else cy.all { w -> kotlin.math.abs(d - w) == 1 }
                }
                if (drop.isEmpty()) continue
                val across = "${geo.cellLabel(y)}, which can only be ${cy.joinToString(", ")}"
                return Step(
                    technique = "joint",
                    focusCells = listOf(x, y),
                    eliminations = listOf(Elimination(x, drop)),
                    explanation = if (joined) {
                        "${geo.cellLabel(x)} is joined to $across, so it can't be ${drop.joinToString(", ")}."
                    } else {
                        "${geo.cellLabel(x)} has no joint to $across, so it can't be ${drop.joinToString(", ")}."
                    },
                    depth = 1,
                )
            }
        }
        return null
    }

    /**
     * Depth 1 (after the joint rung): calc sudoku's sums and differences between two
     * empty cells. Each cell keeps only digits with a partner among the candidates across
     * (for a sum, never the digit itself: neighbours share a row or column). Sums first,
     * then differences, each pair tried both ways, as the TS rung.
     */
    private fun arithmetic(board: Board): Step? {
        val geo = board.geo
        val pairs = geo.sums.map { (a, b, k) -> Pair(Triple(a, b, k), true) } +
            geo.diffs.map { (a, b, k) -> Pair(Triple(a, b, k), false) }
        for ((pair, isSum) in pairs) {
            val (a, b, k) = pair
            if (!board.isEmpty(a) || !board.isEmpty(b)) continue
            for ((x, y) in listOf(a to b, b to a)) {
                val cy = board.candidates[y]
                if (cy.isEmpty()) continue
                val drop = board.candidates[x].filter { d ->
                    if (isSum) cy.none { w -> w != d && d + w == k }
                    else cy.none { w -> kotlin.math.abs(d - w) == k }
                }
                if (drop.isEmpty()) continue
                val across = "${geo.cellLabel(y)}, which can only be ${cy.joinToString(", ")}"
                return Step(
                    technique = "arithmetic",
                    focusCells = listOf(x, y),
                    eliminations = listOf(Elimination(x, drop)),
                    explanation = if (isSum) {
                        "${geo.cellLabel(x)} adds up to $k with $across, so it can't be ${drop.joinToString(", ")}."
                    } else {
                        "${geo.cellLabel(x)} differs by $k from $across, so it can't be ${drop.joinToString(", ")}."
                    },
                    depth = 1,
                )
            }
        }
        return null
    }

    /** Units passing [kind] that contain every cell of [cells], in unit order. */
    private fun unitsContaining(board: Board, cells: List<Int>, kind: (Kind) -> Boolean): List<Int> {
        val geo = board.geo
        return geo.cellUnits[cells[0]].filter { u -> kind(geo.kinds[u]) && cells.all { u in geo.cellUnits[it] } }
    }

    /**
     * Depth 2: locked candidates. Within a box, a digit whose spots share one line can be
     * removed from the rest of that line (pointing); within a line, a digit whose spots
     * share one box can be removed from the rest of that box (claiming). In a combo
     * sudoku a shared box meets the lines of every board covering it.
     */
    private fun lockedCandidates(board: Board): Step? {
        val geo = board.geo
        fun has(id: Int, v: Int) = board.isEmpty(id) && v in board.candidates[id]
        // Pointing: box -> line.
        for (b in geo.units.indices) {
            if (geo.kinds[b] != Kind.BOX) continue
            val box = geo.units[b]
            for (v in 1..geo.digits) {
                val spots = box.filter { has(it, v) }
                if (spots.size < 2) continue
                for (line in unitsContaining(board, spots) { it != Kind.BOX }) {
                    val targets = geo.units[line].filter { it !in box && has(it, v) }
                    if (targets.isEmpty()) continue
                    return Step(
                        technique = "locked-candidates",
                        focusCells = spots,
                        eliminations = targets.map { Elimination(it, listOf(v)) },
                        explanation = "In ${geo.unitLabel(b)}, $v is confined to ${geo.unitLabel(line)}, so $v can be " +
                            "removed from ${targets.joinToString(", ") { geo.cellLabel(it) }}.",
                        depth = 2,
                    )
                }
            }
        }
        // Claiming: line -> box.
        for (u in geo.units.indices) {
            if (geo.kinds[u] == Kind.BOX) continue
            val line = geo.units[u]
            for (v in 1..geo.digits) {
                val spots = line.filter { has(it, v) }
                if (spots.size < 2) continue
                val b = unitsContaining(board, spots) { it == Kind.BOX }.firstOrNull() ?: continue
                val targets = geo.units[b].filter { it !in line && has(it, v) }
                if (targets.isNotEmpty()) {
                    return Step(
                        technique = "locked-candidates",
                        focusCells = spots,
                        eliminations = targets.map { Elimination(it, listOf(v)) },
                        explanation = "In ${geo.unitLabel(u)}, $v is confined to ${geo.unitLabel(b)}, so $v " +
                            "can be removed from ${targets.joinToString(", ") { geo.cellLabel(it) }}.",
                        depth = 2,
                    )
                }
            }
        }
        return null
    }

    /**
     * Depth 3: naked pair. Two cells in a unit sharing the same two candidates lock those
     * digits to themselves, so both can be removed from the rest of the unit.
     */
    private fun nakedPair(board: Board): Step? {
        val geo = board.geo
        for (u in geo.units.indices) {
            val unit = geo.units[u]
            val pairs = unit.filter { board.isEmpty(it) && board.candidates[it].size == 2 }
            for (i in pairs.indices) {
                for (j in i + 1 until pairs.size) {
                    val a = board.candidates[pairs[i]]
                    val bcand = board.candidates[pairs[j]]
                    if (a[0] != bcand[0] || a[1] != bcand[1]) continue // same two digits (sorted)
                    val d1 = a[0]
                    val d2 = a[1]
                    val targets = unit.filter {
                        it != pairs[i] && it != pairs[j] && board.isEmpty(it) &&
                            (d1 in board.candidates[it] || d2 in board.candidates[it])
                    }
                    if (targets.isNotEmpty()) {
                        return Step(
                            technique = "naked-pair",
                            focusCells = listOf(pairs[i], pairs[j]),
                            eliminations = targets.map { cell ->
                                Elimination(cell, listOf(d1, d2).filter { it in board.candidates[cell] })
                            },
                            explanation = "${geo.cellLabel(pairs[i])} and ${geo.cellLabel(pairs[j])} in " +
                                "${geo.unitLabel(u)} can only be $d1 or $d2, so those digits can be " +
                                "removed from the rest of the ${geo.kinds[u].noun}.",
                            depth = 3,
                        )
                    }
                }
            }
        }
        return null
    }

    private fun isSingle(mask: Int): Boolean = mask != 0 && (mask and (mask - 1)) == 0

    /**
     * Fill in forced digits on bitmask domains until nothing changes: a solved cell's
     * digit leaves its peers (naked single), a digit with one place left in a unit goes
     * there (hidden single), across a pair relation (a sign, a joint, an unjoined
     * joint-sudoku pair) each cell's candidates bound the other's, and a sum cage (framed
     * sudoku) or an arrow (arrow sudoku) keeps only digits some completion of its sum uses. Worklist-driven from
     * [changed]. Mutates [dom]; false on a contradiction.
     */
    private fun propagateSingles(geo: Geometry, dom: IntArray, changed: IntArray): Boolean {
        val queue = ArrayDeque<Int>()
        val dirty = BooleanArray(geo.units.size)
        val dirtyList = ArrayDeque<Int>()
        val dirtyCage = BooleanArray(geo.cages.size)
        val dirtyCages = ArrayDeque<Int>()
        fun touched(id: Int) {
            queue.addLast(id)
            for (u in geo.cellUnits[id]) {
                if (!dirty[u]) {
                    dirty[u] = true
                    dirtyList.addLast(u)
                }
            }
            val k = geo.cellCage[id]
            if (k >= 0 && !dirtyCage[k]) {
                dirtyCage[k] = true
                dirtyCages.addLast(k)
            }
        }
        for (id in changed) touched(id)
        while (true) {
            while (queue.isNotEmpty()) {
                val id = queue.removeLast()
                val m = dom[id]
                for ((other, kind, k) in geo.relations[id]) {
                    val keep = relationKeep(m, kind, k)
                    if (dom[other] and keep.inv() != 0) {
                        dom[other] = dom[other] and keep
                        if (dom[other] == 0) return false
                        touched(other)
                    }
                }
                if (!isSingle(m)) continue
                for (p in geo.peers[id]) {
                    if (dom[p] and m != 0) {
                        dom[p] = dom[p] and m.inv()
                        if (dom[p] == 0) return false
                        touched(p)
                    }
                }
            }
            if (dirtyCages.isNotEmpty()) {
                // A cage keeps only digits some completion of its sum uses.
                val k = dirtyCages.removeLast()
                dirtyCage[k] = false
                val cage = geo.cages[k]
                val support = cageSupport(cage, dom) ?: return false
                cage.cells.forEachIndexed { i, id ->
                    if (dom[id] and support[i].inv() != 0) {
                        dom[id] = dom[id] and support[i]
                        touched(id)
                    }
                }
                continue
            }
            if (dirtyList.isEmpty()) return true
            val u = dirtyList.removeLast()
            dirty[u] = false
            for (v in 1..geo.digits) {
                val b = 1 shl v
                var place = -1
                var count = 0
                for (id in geo.units[u]) {
                    if (dom[id] and b != 0) {
                        place = id
                        if (++count > 1) break
                    }
                }
                if (count == 0) return false
                if (count == 1 && dom[place] != b) {
                    dom[place] = b
                    touched(place)
                }
            }
        }
    }

    /**
     * Depth 4: contradiction. A cell where every candidate but one, once assumed, runs
     * into a contradiction by filling in singles alone. The last rung, for when the
     * pattern techniques above run dry.
     */
    private fun contradiction(board: Board): Step? {
        val geo = board.geo
        val base = IntArray(geo.size) { id ->
            if (board.values[id] != 0) 1 shl board.values[id]
            else board.candidates[id].fold(0) { m, d -> m or (1 shl d) }
        }
        // Close the board under singles once; each trial then only spreads from its cell.
        if (!propagateSingles(geo, base, IntArray(geo.size) { it })) return null
        for (id in 0 until geo.size) {
            if (!board.isEmpty(id) || board.candidates[id].size < 2) continue
            val survivors = board.candidates[id].filter { v ->
                if (base[id] and (1 shl v) == 0) return@filter false // already ruled out by singles
                val dom = base.copyOf()
                dom[id] = 1 shl v
                propagateSingles(geo, dom, intArrayOf(id))
            }
            if (survivors.size != 1) continue
            val value = survivors[0]
            val others = board.candidates[id].filter { it != value }
            return Step(
                technique = "contradiction",
                focusCells = listOf(id),
                placement = Placement(id, value),
                explanation = "Putting ${others.joinToString(", ")} in ${geo.cellLabel(id)} leads to a contradiction, so it is $value.",
                depth = 4,
            )
        }
        return null
    }

    private val LADDER: List<(Board) -> Step?> =
        listOf(::nakedSingle, ::hiddenSingle, ::inequality, ::joint, ::arithmetic, ::lockedCandidates, ::nakedPair, ::contradiction)

    /** The shallowest rung that fires on [board], or null. */
    fun nextHint(board: Board): Step? = LADDER.firstNotNullOfOrNull { it(board) }

    /**
     * The next *answer*, the port of the TS `nextPlacement`: a rung that only rules out
     * candidates is applied to a scratch copy of the candidates and the ladder runs
     * again, until a rung places a digit. A placement reached through eliminations comes
     * back as technique "next-answer" ("R4C5 is 7.", depth = deepest rung used); one found
     * directly is returned as [nextHint] gives it. Null when the ladder runs dry first.
     */
    fun nextPlacement(start: Board): Step? {
        var board = start
        var depth = 0
        var eliminated = false
        // Every elimination step strikes at least one candidate, so this ends; the cap
        // is a backstop against a technique reporting a no-op.
        repeat(1000) {
            val step = nextHint(board) ?: return null
            depth = maxOf(depth, step.depth)
            val placement = step.placement
            if (placement != null) {
                if (!eliminated) return step
                return Step(
                    technique = "next-answer",
                    focusCells = listOf(placement.cell),
                    placement = placement,
                    explanation = "${board.geo.cellLabel(placement.cell)} is ${placement.value}.",
                    depth = depth,
                )
            }
            if (step.eliminations.isEmpty()) return null
            board = board.withEliminations(step.eliminations)
            eliminated = true
        }
        return null
    }
}
