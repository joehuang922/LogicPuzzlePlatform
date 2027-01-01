package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.RelayGroup
import com.puzzleplatform.player.data.model.RelayGroupLabel
import com.puzzleplatform.player.data.model.RelayGroupMember
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class RelayPlayTest {
    private fun label(label: String, r: Int, c: Int, role: String) = RelayGroupLabel(label, r, c, role)

    // Q164 -A-> Q165 -B-> Q166; Q166 also in a second relay giving D to Q170.
    private val chain = RelayGroup(
        id = 1, srcCollection = 7, members = listOf(
            RelayGroupMember("q164", listOf(label("A", 0, 2, "out"))),
            RelayGroupMember("q165", listOf(label("A", 8, 0, "in"), label("B", 4, 4, "out"))),
            RelayGroupMember("q166", listOf(label("B", 6, 7, "in"))),
        )
    )
    private val other = RelayGroup(
        id = 2, srcCollection = 7, members = listOf(
            RelayGroupMember("q166", listOf(label("D", 1, 1, "out"))),
            RelayGroupMember("q170", listOf(label("D", 2, 2, "in"))),
        )
    )
    private val groups = listOf(chain, other)

    private fun grid(vararg cells: Triple<Int, Int, Int>): String {
        val g = Array(9) { IntArray(9) }
        for ((r, c, v) in cells) g[r][c] = v
        return g.joinToString(",", "[", "]") { row -> row.joinToString(",", "[", "]") }
    }

    private fun json(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    @Test
    fun `givers and takers follow matching letters`() {
        assertEquals(listOf(RelayPlay.Link("q164", listOf("A"))), RelayPlay.giversOf("q165", groups))
        assertEquals(listOf(RelayPlay.Link("q166", listOf("B"))), RelayPlay.takersOf("q165", groups))
        assertEquals(listOf(RelayPlay.Link("q170", listOf("D"))), RelayPlay.takersOf("q166", groups))
        assertEquals(emptyList<RelayPlay.Link>(), RelayPlay.giversOf("q164", groups))
    }

    @Test
    fun `a question is locked until its giver is solved`() {
        assertEquals(listOf(RelayPlay.Link("q165", listOf("B"))), RelayPlay.lockOf("q166", groups, emptySet()))
        assertEquals(emptyList<RelayPlay.Link>(), RelayPlay.lockOf("q166", groups, setOf("q165")))
        assertEquals(RelayPlay.MemberState.PLAYABLE, RelayPlay.memberState("q164", groups, emptySet(), emptySet()))
        assertEquals(RelayPlay.MemberState.LOCKED, RelayPlay.memberState("q165", groups, emptySet(), setOf("q165")))
        assertEquals(RelayPlay.MemberState.STARTED, RelayPlay.memberState("q165", groups, setOf("q164"), setOf("q165")))
        assertEquals(RelayPlay.MemberState.SOLVED, RelayPlay.memberState("q165", groups, setOf("q165"), emptySet()))
        assertEquals("Solve Q164 (it gives A) first.", RelayPlay.lockMessage(RelayPlay.lockOf("q165", groups, emptySet()), mapOf("q164" to "Q164")))
    }

    @Test
    fun `deleted members drop out`() {
        val live = RelayPlay.liveGroups(groups, setOf("q164", "q166", "q170"))
        assertEquals(listOf("q164", "q166"), live[0].members.map { it.puzzleId })
        assertEquals(emptyList<RelayPlay.Link>(), RelayPlay.lockOf("q166", live, emptySet()))
    }

    @Test
    fun `board cells carry the given digit`() {
        val canon = json("""{"hints":${grid(Triple(6, 7, 9))}}""")
        assertEquals(
            listOf(RelayPlay.Cell(6, 7, "B", carried = true, digit = 9), RelayPlay.Cell(1, 1, "D", carried = false)),
            RelayPlay.cellsOf("q166", groups, 1, canon),
        )
    }

    @Test
    fun `combo sudoku cells are read across subboards`() {
        // Subboard at rooms (1, 1): its (2, 0) is whole-board cell (5, 3).
        val canon = json("""{"subboards":[{"x":1,"y":1,"hints":${grid(Triple(2, 0, 4))}}]}""")
        assertEquals(4, RelayPlay.cellDigit(2, canon, 5, 3))
        assertEquals(0, RelayPlay.cellDigit(2, canon, 3, 3))
        assertEquals(null, RelayPlay.cellDigit(2, canon, 0, 0))
    }

    @Test
    fun `completion is reported once, by the solve that completes it`() {
        assertEquals(emptyList<RelayGroup>(), RelayPlay.completedBy("q166", groups, setOf("q164")))
        assertEquals(listOf(chain), RelayPlay.completedBy("q166", groups, setOf("q164", "q165")))
        assertEquals(emptyList<RelayGroup>(), RelayPlay.completedBy("q166", groups, setOf("q164", "q165", "q166")))
    }

    @Test
    fun `names and hops`() {
        val titles = mapOf("q164" to "Q164", "q166" to "Q166")
        assertEquals("Relay Q164 – Q166", RelayPlay.name(chain, titles))
        assertEquals("Spring", RelayPlay.name(chain.copy(name = "Spring"), titles))
        val canons = mapOf(
            "q165" to (1 to json("""{"hints":${grid(Triple(8, 0, 1))}}""")),
            "q166" to (1 to json("""{"hints":${grid(Triple(6, 7, 9))}}""")),
        )
        assertEquals(
            listOf(listOf(RelayPlay.Hop("A", 1)), listOf(RelayPlay.Hop("B", 9))),
            RelayPlay.hops(chain) { canons[it] },
        )
    }
}
