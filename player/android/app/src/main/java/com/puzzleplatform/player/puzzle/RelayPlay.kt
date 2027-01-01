package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.RelayGroup
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/**
 * Relay play mode (docs/relay/relay.md, Phase 4), the Android twin of the web's
 * utils/relayPlay.ts. A puzzle is locked while a puzzle that gives it a digit (the
 * member with the matching `out` label, in the same relay) is unsolved. Groups passed
 * here hold only live members ([liveGroups]).
 */
object RelayPlay {
    /** A puzzle linked to another through [labels] (its givers or its takers). */
    data class Link(val puzzleId: String, val labels: List<String>)

    /** A relay mark on a board, in whole-board coordinates (combo: across subboards). */
    data class Cell(val r: Int, val c: Int, val label: String, val carried: Boolean, val digit: Int? = null)

    enum class MemberState { SOLVED, STARTED, PLAYABLE, LOCKED }

    /** The groups with members outside [liveIds] (deleted) left out; empty groups dropped. */
    fun liveGroups(groups: List<RelayGroup>, liveIds: Set<String>): List<RelayGroup> =
        groups.map { g -> g.copy(members = g.members.filter { it.puzzleId in liveIds }) }.filter { it.members.isNotEmpty() }

    fun groupsOf(puzzleId: String, groups: List<RelayGroup>): List<RelayGroup> =
        groups.filter { g -> g.members.any { it.puzzleId == puzzleId } }

    private fun links(puzzleId: String, groups: List<RelayGroup>, mine: String): List<Link> {
        val theirs = if (mine == "in") "out" else "in"
        val byPuzzle = LinkedHashMap<String, MutableSet<String>>()
        for (g in groupsOf(puzzleId, groups)) {
            val me = g.members.first { it.puzzleId == puzzleId }
            for (l in me.labels) {
                if (l.role != mine) continue
                for (other in g.members) {
                    if (other.puzzleId == puzzleId) continue
                    if (other.labels.none { it.label == l.label && it.role == theirs }) continue
                    byPuzzle.getOrPut(other.puzzleId) { sortedSetOf() }.add(l.label)
                }
            }
        }
        return byPuzzle.map { (id, labels) -> Link(id, labels.toList()) }
    }

    /** The puzzles that give this one its carried digits, with the letters. */
    fun giversOf(puzzleId: String, groups: List<RelayGroup>): List<Link> = links(puzzleId, groups, "in")

    /** The puzzles this one passes digits to, with the letters. */
    fun takersOf(puzzleId: String, groups: List<RelayGroup>): List<Link> = links(puzzleId, groups, "out")

    /** What has to be solved first; empty when the puzzle is playable. */
    fun lockOf(puzzleId: String, groups: List<RelayGroup>, solved: Set<String>): List<Link> =
        giversOf(puzzleId, groups).filter { it.puzzleId !in solved }

    fun memberState(puzzleId: String, groups: List<RelayGroup>, solved: Set<String>, attempted: Set<String>): MemberState = when {
        puzzleId in solved -> MemberState.SOLVED
        lockOf(puzzleId, groups, solved).isNotEmpty() -> MemberState.LOCKED
        puzzleId in attempted -> MemberState.STARTED
        else -> MemberState.PLAYABLE
    }

    /** The digit at whole-board cell (r, c) of a sudoku-family canon or solution. */
    fun cellDigit(puzzleType: Int, repr: JsonObject?, r: Int, c: Int): Int? {
        if (repr == null) return null
        fun at(grid: JsonArray?, row: Int, col: Int): Int? =
            ((grid?.getOrNull(row) as? JsonArray)?.getOrNull(col))?.jsonPrimitive?.intOrNull
        if (puzzleType == COMBO_SUDOKU) {
            for (sb in (repr["subboards"] as? JsonArray).orEmpty()) {
                val o = sb as? JsonObject ?: continue
                val x = o["x"]?.jsonPrimitive?.intOrNull ?: continue
                val y = o["y"]?.jsonPrimitive?.intOrNull ?: continue
                val grid = (o["hints"] ?: o["answers"]) as? JsonArray
                at(grid, r - 3 * y, c - 3 * x)?.let { return it }
            }
            return null
        }
        return at(repr["hints"] as? JsonArray, r, c)
    }

    /** The relay marks to draw on this puzzle's board; a carried cell has its given. */
    fun cellsOf(puzzleId: String, groups: List<RelayGroup>, puzzleType: Int, canon: JsonObject): List<Cell> {
        val seen = LinkedHashMap<Pair<Int, Int>, Cell>()
        for (g in groupsOf(puzzleId, groups)) {
            for (l in g.members.first { it.puzzleId == puzzleId }.labels) {
                if ((l.r to l.c) in seen) continue
                val carried = l.role == "in"
                val digit = if (carried) cellDigit(puzzleType, canon, l.r, l.c)?.takeIf { it > 0 } else null
                seen[l.r to l.c] = Cell(l.r, l.c, l.label, carried, digit)
            }
        }
        return seen.values.toList()
    }

    fun isComplete(group: RelayGroup, solved: Set<String>): Boolean =
        group.members.isNotEmpty() && group.members.all { it.puzzleId in solved }

    /** The relays that solving [puzzleId] just completed. */
    fun completedBy(puzzleId: String, groups: List<RelayGroup>, solvedBefore: Set<String>): List<RelayGroup> {
        val after = solvedBefore + puzzleId
        return groupsOf(puzzleId, groups).filter { !isComplete(it, solvedBefore) && isComplete(it, after) }
    }

    /** A display name: the relay's name, else its first and last member titles. */
    fun name(group: RelayGroup, titles: Map<String, String?>): String {
        group.name?.takeIf { it.isNotBlank() }?.let { return it }
        val first = titles[group.members.firstOrNull()?.puzzleId] ?: "?"
        val last = titles[group.members.lastOrNull()?.puzzleId] ?: "?"
        return if (group.members.size > 1) "Relay $first – $last" else "Relay $first"
    }

    /** "Solve Q164 (it gives A) first." */
    fun lockMessage(lock: List<Link>, titles: Map<String, String?>): String =
        "Solve " + lock.joinToString(" and ") {
            "${titles[it.puzzleId]?.takeIf { t -> t.isNotBlank() } ?: "the previous question"} (it gives ${it.labels.joinToString(", ")})"
        } + " first."

    /** A letter carried from one member to the next, with its digit. */
    data class Hop(val label: String, val digit: Int?)

    /** The letters carried from member i to member i + 1 (for the relay finale). */
    fun hops(group: RelayGroup, canonOf: (String) -> Pair<Int, JsonObject>?): List<List<Hop>> =
        group.members.zipWithNext { m, next ->
            val taker = canonOf(next.puzzleId)
            m.labels.filter { it.role == "out" }.mapNotNull { l ->
                val into = next.labels.firstOrNull { it.role == "in" && it.label == l.label } ?: return@mapNotNull null
                Hop(l.label, taker?.let { (type, canon) -> cellDigit(type, canon, into.r, into.c)?.takeIf { it > 0 } })
            }
        }

    private const val COMBO_SUDOKU = 2
}
