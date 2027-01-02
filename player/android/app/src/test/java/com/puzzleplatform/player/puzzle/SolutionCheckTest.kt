package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * The "on track" check (PuzzleEngine.matchesSolution) for every type with a solver
 * besides Nonogram (NonogramEngineTest): the same cases as
 * frontend/src/utils/solutionCheck.test.ts.
 */
class SolutionCheckTest {

    private fun puzzle(type: Int, canon: String, solution: String?) = Puzzle(
        id = "p",
        puzzleType = type,
        puzzleTypeName = "",
        puzzleTypeJpLabel = "",
        difficulty = 1,
        canonRepr = Json.parseToJsonElement(canon).jsonObject,
        solutionRepr = solution?.let { Json.parseToJsonElement(it).jsonObject },
    )

    private fun global(c: Int, r: Int) = (3 * r + r / 3 + c) % 9 + 1

    private fun grid(rows: Int, cols: Int, f: (Int, Int) -> Int) =
        (0 until rows).joinToString(",", "[", "]") { r -> (0 until cols).joinToString(",", "[", "]") { c -> f(c, r).toString() } }

    @Test
    fun `null without a stored solution or when its shape doesn't fit`() {
        assertNull(SudokuEngine.matchesSolution(puzzle(1, """{"hints":[]}""", null), emptyMap()))
        assertNull(SudokuEngine.matchesSolution(puzzle(1, """{"hints":[]}""", """{"hints":[[1,2]]}"""), emptyMap()))
        assertNull(KakuroEngine.matchesSolution(puzzle(12, """{"cells":[[{},{}]]}""", """{"values":[[0]]}"""), emptyMap()))
    }

    @Test
    fun `sudoku digits must match and notes are ignored`() {
        val p = puzzle(1, """{"hints":[]}""", """{"hints":${grid(9, 9, ::global)}}""")
        assertEquals(true, SudokuEngine.matchesSolution(p, emptyMap()))
        assertEquals(true, SudokuEngine.matchesSolution(p, mapOf("3,1" to global(3, 1), "n:0,0:5" to 1)))
        assertEquals(false, SudokuEngine.matchesSolution(p, mapOf("3,1" to global(3, 1) % 9 + 1)))
    }

    @Test
    fun `combo sudoku checks a global cell against the board covering it`() {
        fun board(x: Int, y: Int) = """{"x":$x,"y":$y,"answers":${grid(9, 9) { c, r -> global(3 * x + c, 3 * y + r) }}}"""
        val empty = grid(9, 9) { _, _ -> 0 }
        val canon = """{"subboards":[{"x":0,"y":0,"hints":$empty},{"x":2,"y":2,"hints":$empty}]}"""
        val p = puzzle(2, canon, """{"subboards":[${board(0, 0)},${board(2, 2)}]}""")
        assertEquals(true, ComboSudokuEngine.matchesSolution(p, mapOf("14,14" to global(14, 14), "7,7" to global(7, 7))))
        assertEquals(false, ComboSudokuEngine.matchesSolution(p, mapOf("14,14" to global(14, 14) % 9 + 1)))
        assertNull(ComboSudokuEngine.matchesSolution(puzzle(2, canon, """{"subboards":[${board(0, 0)}]}"""), emptyMap()))
    }

    @Test
    fun `kakuro digits on white cells`() {
        val p = puzzle(12, """{"cells":[[{},{}],[{},{}]]}""", """{"values":[[0,0],[0,7]]}""")
        assertEquals(true, KakuroEngine.matchesSolution(p, mapOf("1,1" to 7)))
        assertEquals(false, KakuroEngine.matchesSolution(p, mapOf("1,1" to 8)))
    }

    @Test
    fun `LITS shaded and marked cells`() {
        // 2 rows x 3 cols: h is 1 x 3, v is 2 x 2.
        val p = puzzle(15, """{"grids":{"h":[[0,0,0]],"v":[[0,0],[0,0]]}}""", """{"shaded":[[1,1,0],[0,1,1]]}""")
        assertEquals(true, LitsEngine.matchesSolution(p, mapOf("c:1,0" to LitsEngine.SHADED, "c:2,0" to LitsEngine.MARKED)))
        assertEquals(false, LitsEngine.matchesSolution(p, mapOf("c:2,0" to LitsEngine.SHADED)))
        assertEquals(false, LitsEngine.matchesSolution(p, mapOf("c:0,0" to LitsEngine.MARKED)))
    }

    @Test
    fun `nurimaze painted rooms black and marked rooms white`() {
        val p = puzzle(3, """{"cells":[[3,0],[0,4]],"grids":{"h":[[1,1]],"v":[[1],[1]]}}""", """{"states":[[2,1],[2,2]]}""")
        assertEquals(true, NurimazeEngine.matchesSolution(p, mapOf("1,0" to 1, "0,1" to 2)))
        assertEquals(false, NurimazeEngine.matchesSolution(p, mapOf("1,0" to 2)))
        assertEquals(false, NurimazeEngine.matchesSolution(p, mapOf("0,1" to 1)))
        assertNull(NurimazeEngine.matchesSolution(puzzle(3, """{"cells":[[3,4]],"grids":{"h":[],"v":[[1]]}}""", null), emptyMap()))
    }

    @Test
    fun `slitherlink lines and crosses on both edge grids`() {
        val p = puzzle(5, """{"cells":[[4]]}""", """{"edges":{"h":[[1],[1]],"v":[[1,1]]}}""")
        assertEquals(true, SlitherlinkEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1)))
        assertEquals(false, SlitherlinkEngine.matchesSolution(p, mapOf("v:0,0" to 2)))
    }

    @Test
    fun `masyu lines must be on the solution loop`() {
        val edges = """{"edges":{"h":[[1,1],[0,0],[1,1]],"v":[[1,0,1],[1,0,1]]}}"""
        val p = puzzle(7, """{"cells":[[2,0,2],[0,0,0],[0,0,0]]}""", edges)
        assertEquals(true, MasyuEngine.matchesSolution(p, mapOf("h:0,1" to 1, "v:1,2" to 1)))
        assertEquals(false, MasyuEngine.matchesSolution(p, mapOf("h:1,0" to 1)))
        assertEquals(false, MasyuEngine.matchesSolution(p, mapOf("v:0,1" to 1)))
        assertNull(MasyuEngine.matchesSolution(puzzle(7, """{"cells":[[0,0],[0,0]]}""", edges), emptyMap()))
    }

    @Test
    fun `shakashaka triangles must match and dots must be empty`() {
        val p = puzzle(11, """{"cells":[[-1,-1],[-1,-1]]}""", """{"states":[[1,2],[3,0]]}""")
        assertEquals(true, ShakashakaEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2, "1,1" to 5, "0,1" to 0)))
        assertEquals(false, ShakashakaEngine.matchesSolution(p, mapOf("0,0" to 2)))
        assertEquals(false, ShakashakaEngine.matchesSolution(p, mapOf("0,1" to 5)))
        assertNull(ShakashakaEngine.matchesSolution(puzzle(11, """{"cells":[[-1,-1],[-1,-1]]}""", """{"answer":[]}"""), emptyMap()))
    }

    @Test
    fun `tile paint shaded cells on, marked cells off the stored shading`() {
        val canon = """{"cells":[[null,{"right":null,"down":1}],[null,null]],"grids":{"h":[[0,1]],"v":[[1],[0]]}}"""
        val p = puzzle(40, canon, """{"states":[[1,0],[1,1]]}""")
        assertEquals(true, TilePaintEngine.matchesSolution(p, mapOf("0,1" to 1, "1,1" to 1, "0,0" to 0)))
        assertEquals(false, TilePaintEngine.matchesSolution(p, mapOf("0,1" to 2)))
        assertEquals(false, TilePaintEngine.matchesSolution(p, mapOf("1,0" to 1)))
        assertNull(TilePaintEngine.matchesSolution(puzzle(40, canon, """{"shaded":[[1,0],[1,1]]}"""), emptyMap()))
    }

    @Test
    fun `number link segments must be on the stored paths`() {
        val canon = """{"cells":[[1,0,0],[0,0,1]]}"""
        val p = puzzle(17, canon, """{"edges":{"h":[[0,1],[1,0]],"v":[[1,0,1]]}}""")
        assertEquals(true, NumberLinkEngine.matchesSolution(p, mapOf("h:1,0" to 1, "v:0,2" to 1, "h:0,0" to 0)))
        assertEquals(false, NumberLinkEngine.matchesSolution(p, mapOf("h:0,0" to 1)))
        assertNull(NumberLinkEngine.matchesSolution(puzzle(17, canon, """{"trail":{"h":[],"v":[]}}"""), emptyMap()))
    }

    @Test
    fun `balance link segments must be on the stored lines`() {
        val p = puzzle(32, """{"cells":[[10,1,10],[0,0,0]]}""", """{"edges":{"h":[[0,0],[1,1]],"v":[[1,0,1]]}}""")
        assertEquals(true, BalanceLinkEngine.matchesSolution(p, mapOf("h:1,0" to 1, "v:0,2" to 1, "h:0,0" to 0)))
        assertEquals(false, BalanceLinkEngine.matchesSolution(p, mapOf("v:0,1" to 1)))
    }

    @Test
    fun `l-ring and perfect l-ring segments must be on the stored loop`() {
        for (engine in listOf(LRingEngine, PerfectLRingEngine)) {
            val p = puzzle(engine.puzzleType, """{"cells":[[2,0,0],[0,0,0]]}""", """{"edges":{"h":[[1,1],[1,1]],"v":[[1,0,1]]}}""")
            assertEquals(true, engine.matchesSolution(p, mapOf("h:0,1" to 1, "v:0,2" to 1)))
            assertEquals(false, engine.matchesSolution(p, mapOf("v:0,1" to 1)))
        }
    }

    @Test
    fun `country road segments and marks against the stored loop`() {
        val canon = """{"cells":[[0,0,0],[0,0,0]],"grids":{"h":[[0,0,0]],"v":[[0,0],[0,0]]}}"""
        val p = puzzle(41, canon, """{"edges":{"h":[[1,0],[1,0]],"v":[[1,1,0]]}}""")
        assertEquals(true, CountryRoadEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1, "m:1,1" to 2, "m:0,2" to 1)))
        assertEquals(false, CountryRoadEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
        assertEquals(false, CountryRoadEngine.matchesSolution(p, mapOf("m:0,0" to 1)))
    }

    @Test
    fun `yajilix and majority yajilix segments and marks against the stored loop`() {
        val canon = """{"cells":[[null,null,null],[null,null,null]]}"""
        for (engine in listOf(YajilixEngine, MajorityYajilixEngine)) {
            val p = puzzle(engine.puzzleType, canon, """{"edges":{"h":[[1,0],[1,0]],"v":[[1,1,0]]}}""")
            assertEquals(true, engine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1, "m:1,1" to 2, "m:0,2" to 1)))
            assertEquals(false, engine.matchesSolution(p, mapOf("h:0,1" to 1)))
            assertEquals(false, engine.matchesSolution(p, mapOf("m:0,0" to 1)))
            assertEquals(false, engine.matchesSolution(p, mapOf("m:1,2" to 2)))
        }
    }

    @Test
    fun `picto link segments and singles must be in the stored answer`() {
        val canon = """{"cells":[[2,0,0,0,1],[2,0,0,0,0],[0,4,0,0,4],[0,0,0,0,0],[0,0,0,0,0]]}"""
        val solution = """{"edges":{"h":[[0,0,0,0],[0,0,0,0],[0,1,1,1],[0,0,0,0],[0,0,0,0]],""" +
            """"v":[[1,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]},"singles":[[0,4]]}"""
        val p = puzzle(27, canon, solution)
        assertEquals(true, PictoLinkEngine.matchesSolution(p, mapOf("h:2,2" to 1, "v:0,0" to 1, "s:0,4" to 1, "h:0,0" to 0)))
        assertEquals(false, PictoLinkEngine.matchesSolution(p, mapOf("h:3,1" to 1)))
        assertEquals(false, PictoLinkEngine.matchesSolution(p, mapOf("s:1,1" to 1)))
        assertNull(PictoLinkEngine.matchesSolution(puzzle(27, canon, """{"edges":{"h":[],"v":[]}}"""), emptyMap()))
    }

    @Test
    fun `slalom lines must be on the stored trail`() {
        val trail = """{"trail":{"h":[[1,1],[0,0],[1,1]],"v":[[1,0,1],[1,0,1]]}}"""
        val canon = """{"cells":[[0,0,0],[0,1,0],[0,0,0]],"start":{"row":0,"col":0},"gateCount":1,"gates":[]}"""
        val p = puzzle(10, canon, trail)
        assertEquals(true, SlalomEngine.matchesSolution(p, mapOf("h:0,1" to 1, "v:1,2" to 1)))
        assertEquals(false, SlalomEngine.matchesSolution(p, mapOf("h:1,0" to 1)))
        assertNull(SlalomEngine.matchesSolution(puzzle(10, canon, """{"edges":{"h":[],"v":[]}}"""), emptyMap()))
    }

    @Test
    fun `yajilin shading, marks and lines against the stored answer`() {
        val solution = """{"blacks":[[1,0,0,0],[0,0,0,0],[0,0,0,0]],""" +
            """"edges":{"h":[[0,0,1],[1,1,0],[1,1,1]],"v":[[0,0,1,1],[1,0,0,1]]}}"""
        val canon = """{"cells":[[null,{"dir":"left","num":1},null,null],[null,null,null,null],[null,null,null,null]]}"""
        val p = puzzle(13, canon, solution)
        assertEquals(true, YajilinEngine.matchesSolution(p, mapOf("b:0,0" to 1, "b:1,1" to 2, "h:1,0" to 1, "v:0,3" to 1)))
        assertEquals(false, YajilinEngine.matchesSolution(p, mapOf("b:1,1" to 1)))
        assertEquals(false, YajilinEngine.matchesSolution(p, mapOf("b:0,0" to 2)))
        assertEquals(false, YajilinEngine.matchesSolution(p, mapOf("h:0,0" to 1)))
        assertNull(YajilinEngine.matchesSolution(puzzle(13, """{"cells":[[null,null],[null,null]]}""", solution), emptyMap()))
    }

    @Test
    fun `kuralin shading, marks and lines against the stored answer`() {
        val solution = """{"blacks":[[1,0,0],[1,0,0]],"edges":{"h":[[0,1],[0,1]],"v":[[0,1,1]]}}"""
        val circles = """"circles":[{"dr":1,"dc":2,"color":2}]"""
        val p = puzzle(28, """{"width":3,"height":2,$circles}""", solution)
        assertEquals(true, KuralinEngine.matchesSolution(p, mapOf("b:0,0" to 1, "b:1,1" to 2, "h:0,1" to 1, "v:0,2" to 1)))
        assertEquals(false, KuralinEngine.matchesSolution(p, mapOf("b:0,1" to 1)))
        assertEquals(false, KuralinEngine.matchesSolution(p, mapOf("b:1,0" to 2)))
        assertEquals(false, KuralinEngine.matchesSolution(p, mapOf("h:0,0" to 1)))
        assertNull(KuralinEngine.matchesSolution(puzzle(28, """{"width":2,"height":2,$circles}""", solution), emptyMap()))
    }

    @Test
    fun `hell golf stops against the stored trails`() {
        val canon = """{"lakes":[[0,0,0],[0,0,0]],"balls":[{"r":0,"c":0,"n":2},{"r":1,"c":0,"n":1}],"goals":[[1,2],[1,1]]}"""
        val first = """{"path":[[0,0],[0,2],[1,2]]}"""
        val p = puzzle(19, canon, """{"trails":[$first,{"path":[[1,0],[1,1]]}]}""")
        assertEquals(true, HellGolfEngine.matchesSolution(p, emptyMap()))
        assertEquals(true, HellGolfEngine.matchesSolution(p, mapOf("t:0:1" to 3, "t:0:2" to 6, "t:1:1" to 5)))
        assertEquals(true, HellGolfEngine.matchesSolution(p, mapOf("t:0:1" to 3, "t:0:2" to 0)))
        assertEquals(false, HellGolfEngine.matchesSolution(p, mapOf("t:0:1" to 2)))
        assertEquals(false, HellGolfEngine.matchesSolution(p, mapOf("t:1:1" to 5, "t:1:2" to 6)))
        assertNull(HellGolfEngine.matchesSolution(puzzle(19, canon, """{"trails":[$first]}"""), emptyMap()))
    }

    @Test
    fun `tentai show walls against the stored walls`() {
        val dots = """"dots":[{"dr":2,"dc":1,"color":0},{"dr":2,"dc":4,"color":1}]"""
        val solution = """{"edges":{"h":[[0,0,0]],"v":[[1,0],[1,0]]}}"""
        val p = puzzle(20, """{"width":3,"height":2,$dots}""", solution)
        assertEquals(true, TentaishowEngine.matchesSolution(p, mapOf("v:0,0" to 1, "h:0,1" to 0)))
        assertEquals(false, TentaishowEngine.matchesSolution(p, mapOf("v:0,1" to 1)))
        assertEquals(false, TentaishowEngine.matchesSolution(p, mapOf("h:0,2" to 1)))
        assertNull(TentaishowEngine.matchesSolution(puzzle(20, """{"width":4,"height":2,$dots}""", solution), emptyMap()))
    }

    @Test
    fun `skeleton puzzle words against the stored placements`() {
        val canon = """{"cells":[[1,1,1],[0,0,1],[0,0,1]],"words":[{"word":"サクラ"},{"word":"ラッパ"}]}"""
        val across = """{"word":0,"r":0,"c":0,"dir":"across"}"""
        val p = puzzle(35, canon, """{"placements":[$across,{"word":1,"r":0,"c":2,"dir":"down"}]}""")
        assertEquals(true, SkeletonPuzzleEngine.matchesSolution(p, emptyMap()))
        assertEquals(true, SkeletonPuzzleEngine.matchesSolution(p, mapOf("p:0" to 1, "p:1" to 2)))
        assertEquals(true, SkeletonPuzzleEngine.matchesSolution(p, mapOf("p:0" to 0)))
        assertEquals(false, SkeletonPuzzleEngine.matchesSolution(p, mapOf("p:0" to 2)))
        assertNull(SkeletonPuzzleEngine.matchesSolution(puzzle(35, canon, """{"placements":[$across]}"""), emptyMap()))
    }

    @Test
    fun `number skeleton takes either copy of a repeated number`() {
        val canon = """{"cells":[[1,1,0,1,1],[0,0,0,0,0],[1,1,0,0,0]],"numbers":["12","12","34"]}"""
        fun at(n: Int, r: Int, c: Int) = """{"number":$n,"r":$r,"c":$c,"dir":"across"}"""
        val p = puzzle(69, canon, """{"placements":[${at(0, 0, 0)},${at(1, 0, 3)},${at(2, 2, 0)}]}""")
        assertEquals(true, NumberSkeletonEngine.matchesSolution(p, mapOf("p:0" to 2, "p:1" to 1)))
        assertEquals(false, NumberSkeletonEngine.matchesSolution(p, mapOf("p:0" to 1, "p:2" to 2)))
    }

    @Test
    fun `sinkamino squares and marks against the stored grid`() {
        val canon = """{"cells":[[2,0,0],[1,0,2]],"arrows":[[[0,0],[0,1],[0,2]]]}"""
        val p = puzzle(31, canon, """{"states":[[0,0,1],[0,0,0]]}""")
        assertEquals(true, SinkaminoEngine.matchesSolution(p, mapOf("2,0" to 1, "1,0" to 2)))
        assertEquals(false, SinkaminoEngine.matchesSolution(p, mapOf("1,1" to 1)))
        assertEquals(false, SinkaminoEngine.matchesSolution(p, mapOf("2,0" to 2)))
        assertNull(SinkaminoEngine.matchesSolution(puzzle(31, canon, """{"states":[[0,0,1]]}"""), emptyMap()))
    }

    @Test
    fun `ripple effect numbers must match the stored grid`() {
        val p = puzzle(25, """{"cells":[[0,0,0]],"edges":{"h":[],"v":[[0,1]]}}""", """{"numbers":[[1,2,1]]}""")
        assertEquals(true, RippleEffectEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2)))
        assertEquals(false, RippleEffectEngine.matchesSolution(p, mapOf("1,0" to 1)))
        assertEquals(false, RippleEffectEngine.matchesSolution(p, mapOf("2,0" to 3)))
        assertNull(RippleEffectEngine.matchesSolution(puzzle(25, """{"cells":[[0,0]]}""", """{"numbers":[[1,2,1]]}"""), emptyMap()))
    }

    @Test
    fun `minus room numbers must match the stored grid`() {
        val canon = """{"rows":2,"cols":2,"max":3,"cells":[[0,0],[1,0]],"edges":{"h":[[1,0]],"v":[[0],[1]]},"circles":[]}"""
        val p = puzzle(39, canon, """{"numbers":[[3,3],[1,3]]}""")
        assertEquals(true, MinusRoomEngine.matchesSolution(p, mapOf("0,0" to 3, "1,1" to 3)))
        assertEquals(false, MinusRoomEngine.matchesSolution(p, mapOf("0,0" to 3, "1,0" to 2)))
    }

    @Test
    fun `half-full paint shaded cells and dots against the stored grid`() {
        val canon = """{"width":3,"height":2,"grids":{"h":[[0,0,0]],"v":[[0,0],[0,0]]},"circles":[]}"""
        val p = puzzle(48, canon, """{"states":[[1,0,1],[1,0,1]]}""")
        assertEquals(true, HalfFullPaintEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2, "2,1" to 1)))
        assertEquals(false, HalfFullPaintEngine.matchesSolution(p, mapOf("1,1" to 1)))
        assertEquals(false, HalfFullPaintEngine.matchesSolution(p, mapOf("0,1" to 2)))
    }

    @Test
    fun `tetro chain k shaded cells and dots against the stored grid`() {
        val p = puzzle(50, """{"width":3,"height":2,"circles":[]}""", """{"states":[[1,1,0],[1,1,0]]}""")
        assertEquals(true, TetroChainKEngine.matchesSolution(p, mapOf("0,0" to 1, "2,0" to 2, "1,1" to 1)))
        assertEquals(false, TetroChainKEngine.matchesSolution(p, mapOf("2,1" to 1)))
        assertEquals(false, TetroChainKEngine.matchesSolution(p, mapOf("0,1" to 2)))
    }

    @Test
    fun `balloon box strings and walls against the stored answer`() {
        val canon = """{"cells":[[1,-1,-1,1]]}"""
        val p = puzzle(70, canon, """{"lines":{"h":[[1,0,1]],"v":[]},"walls":{"h":[],"v":[[0,1,0]]}}""")
        assertEquals(true, BalloonBoxEngine.matchesSolution(p, mapOf("h:0,0" to 1, "wv:0,1" to 1)))
        assertEquals(false, BalloonBoxEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
        assertEquals(false, BalloonBoxEngine.matchesSolution(p, mapOf("wv:0,0" to 1)))
    }

    @Test
    fun `mannequin gate 2 shaded cells and dots against the stored grid`() {
        val canon = """{"rows":2,"cols":3,"lines":[]}"""
        val p = puzzle(43, canon, """{"shaded":[[1,1,0],[1,1,0]]}""")
        assertEquals(true, MannequinGate2Engine.matchesSolution(p, mapOf("c:0,0" to 1, "c:2,0" to 2, "c:1,1" to 1)))
        assertEquals(false, MannequinGate2Engine.matchesSolution(p, mapOf("c:2,1" to 1)))
        assertEquals(false, MannequinGate2Engine.matchesSolution(p, mapOf("c:0,1" to 2)))
    }

    @Test
    fun `hashi bridges against the stored answer`() {
        val canon = """{"cells":[[3,0,2],[1,0,0]]}"""
        val p = puzzle(34, canon, """{"bridges":{"h":[[2,2],[0,0]],"v":[[1,0,0]]}}""")
        assertEquals(true, HashiEngine.matchesSolution(p, mapOf("h:0,0" to 2, "h:0,1" to 1, "v:0,0" to 1)))
        assertEquals(false, HashiEngine.matchesSolution(p, mapOf("v:0,0" to 2)))
        assertEquals(false, HashiEngine.matchesSolution(p, mapOf("v:0,2" to 1)))
    }

    @Test
    fun `whimsical knight segments against the stored answer`() {
        val canon = """{"rows":3,"cols":3,"gray":[[0,0],[0,0]],"circles":[],"squares":[]}"""
        val p = puzzle(37, canon, """{"segments":[[[0,0],[0,1]],[[0,0],[1,0]],[[0,1],[1,0]]]}""")
        assertEquals(true, WhimsicalKnightEngine.matchesSolution(p, mapOf("s:0,0,0,1" to 1, "s:0,0,1,0" to 1)))
        assertEquals(false, WhimsicalKnightEngine.matchesSolution(p, mapOf("s:0,0,1,2" to 1)))
    }

    @Test
    fun `melon pie segments and crosses against the stored answer`() {
        val canon = """{"width":2,"height":1,"circles":[]}"""
        val p = puzzle(49, canon, """{"edges":{"h":[[1,1],[0,0]],"v":[[0,0,1]]}}""")
        assertEquals(true, MelonPieEngine.matchesSolution(p, mapOf("h:0,0" to 1, "h:1,1" to 2, "v:0,2" to 1)))
        assertEquals(false, MelonPieEngine.matchesSolution(p, mapOf("h:1,0" to 1)))
        assertEquals(false, MelonPieEngine.matchesSolution(p, mapOf("v:0,2" to 2)))
    }

    @Test
    fun `chain block shaded cells and dots against the stored grid`() {
        val canon = """{"cells":[[4,0,0],[0,0,0]]}"""
        val p = puzzle(51, canon, """{"states":[[1,1,0],[1,1,0]]}""")
        assertEquals(true, ChainBlockEngine.matchesSolution(p, mapOf("0,0" to 1, "2,0" to 2, "1,1" to 1)))
        assertEquals(false, ChainBlockEngine.matchesSolution(p, mapOf("2,1" to 1)))
        assertEquals(false, ChainBlockEngine.matchesSolution(p, mapOf("0,1" to 2)))
    }

    @Test
    fun `kurodoko shaded cells and dots against the stored grid`() {
        val p = puzzle(73, """{"cells":[[2,0,0],[0,0,4]]}""", """{"states":[[0,1,0],[0,0,0]]}""")
        assertEquals(true, KurodokoEngine.matchesSolution(p, mapOf("1,0" to 1, "2,0" to 2)))
        assertEquals(false, KurodokoEngine.matchesSolution(p, mapOf("0,1" to 1)))
        assertEquals(false, KurodokoEngine.matchesSolution(p, mapOf("1,0" to 2)))
    }

    @Test
    fun `sukoro numbers, circles and crosses against the stored grid`() {
        val p = puzzle(74, """{"cells":[[1,0,0],[0,0,0]]}""", """{"numbers":[[1,2,1],[0,0,0]]}""")
        assertEquals(true, SukoroEngine.matchesSolution(p, mapOf("1,0" to 2, "2,0" to 5, "0,1" to 6)))
        assertEquals(false, SukoroEngine.matchesSolution(p, mapOf("1,0" to 3)))
        assertEquals(false, SukoroEngine.matchesSolution(p, mapOf("1,1" to 1)))
        assertEquals(false, SukoroEngine.matchesSolution(p, mapOf("1,1" to 5)))
        assertEquals(false, SukoroEngine.matchesSolution(p, mapOf("2,0" to 6)))
    }

    @Test
    fun `yajisan-kazusan shaded cells and dots against the stored grid, clue cells too`() {
        val p = puzzle(75, """{"cells":[[{"dir":"right","num":2},null,null]]}""", """{"states":[[1,0,0]]}""")
        assertEquals(true, YajisanKazusanEngine.matchesSolution(p, mapOf("0,0" to 1, "2,0" to 2)))
        assertEquals(false, YajisanKazusanEngine.matchesSolution(p, mapOf("0,0" to 2)))
        assertEquals(false, YajisanKazusanEngine.matchesSolution(p, mapOf("1,0" to 1)))
    }

    @Test
    fun `middle loop segments and marks against the stored loop`() {
        val p = puzzle(76, """{"width":3,"height":2,"dots":[{"dr":1,"dc":2}]}""", """{"edges":{"h":[[1,0],[1,0]],"v":[[1,1,0]]}}""")
        assertEquals(true, MiddleLoopEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1, "m:1,1" to 2, "m:0,2" to 1)))
        assertEquals(false, MiddleLoopEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
        assertEquals(false, MiddleLoopEngine.matchesSolution(p, mapOf("m:0,0" to 1)))
    }

    @Test
    fun `icebarn segments and marks against the stored line`() {
        val canon = """{"cells":[[0,1,0],[0,0,0]],"arrows":{"h":[[0,0],[0,0]],"v":[[0,0,0]]},"in":{"side":"left","index":0},"out":{"side":"right","index":1}}"""
        val p = puzzle(79, canon, """{"edges":{"h":[[1,1],[0,0]],"v":[[0,0,1]]}}""")
        assertEquals(true, IcebarnEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,2" to 1, "m:0,1" to 2, "m:1,1" to 1)))
        assertEquals(false, IcebarnEngine.matchesSolution(p, mapOf("h:1,0" to 1)))
        assertEquals(false, IcebarnEngine.matchesSolution(p, mapOf("m:0,1" to 1)))
    }

    @Test
    fun `dotchi loop segments and marks against the stored loop`() {
        val canon = """{"cells":[[1,0,2],[0,0,0]],"grids":{"h":[[0,0,0]],"v":[[0,1],[0,1]]}}"""
        val p = puzzle(77, canon, """{"edges":{"h":[[1,0],[1,0]],"v":[[1,1,0]]}}""")
        assertEquals(true, DotchiLoopEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1, "m:1,1" to 2, "m:1,2" to 1)))
        assertEquals(false, DotchiLoopEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
        assertEquals(false, DotchiLoopEngine.matchesSolution(p, mapOf("m:0,1" to 1)))
    }

    @Test
    fun `kinkonkan mirrors and dots against the stored answer`() {
        val canon = """{"grids":{"h":[[0,0]],"v":[[1],[1]]},"clues":{"top":["",""],"right":["",""],"bottom":["",""],"left":["",""]}}"""
        val p = puzzle(78, canon, """{"mirrors":[[1,0],[0,2]]}""")
        assertEquals(true, KinkonkanEngine.matchesSolution(p, mapOf("c:0,0" to 1, "c:0,1" to 3, "c:1,1" to 2, "c:1,0" to 0)))
        assertEquals(false, KinkonkanEngine.matchesSolution(p, mapOf("c:0,0" to 2)))
        assertEquals(false, KinkonkanEngine.matchesSolution(p, mapOf("c:0,0" to 3)))
        assertEquals(false, KinkonkanEngine.matchesSolution(p, mapOf("c:0,1" to 1)))
    }

    @Test
    fun `nikuzuke borders against the stored answer`() {
        val canon = """{"cells":[[2,0],[0,2]],"skeletons":[]}"""
        val p = puzzle(54, canon, """{"grids":{"h":[[1,1]],"v":[[0],[0]]}}""")
        assertEquals(true, NikuzukeEngine.matchesSolution(p, mapOf("h:0,0" to 1, "h:0,1" to 1)))
        assertEquals(false, NikuzukeEngine.matchesSolution(p, mapOf("v:0,0" to 1)))
    }

    @Test
    fun `heyamaru circles and dots against the stored answer`() {
        val canon = """{"width":3,"height":1,"rooms":[{"r":0,"c":0,"w":3,"h":1,"clue":3}]}"""
        val p = puzzle(55, canon, """{"states":[[2,0,1]]}""")
        assertEquals(true, HeyamaruEngine.matchesSolution(p, mapOf("0,0" to 2, "1,0" to 3, "2,0" to 1)))
        assertEquals(false, HeyamaruEngine.matchesSolution(p, mapOf("0,0" to 1)))
        assertEquals(false, HeyamaruEngine.matchesSolution(p, mapOf("2,0" to 3)))
        assertEquals(false, HeyamaruEngine.matchesSolution(p, mapOf("1,0" to 1)))
    }

    @Test
    fun `three-way road shaded cells and dots against the stored grid`() {
        val canon = """{"width":3,"height":2,"triangles":[],"circles":[]}"""
        val p = puzzle(56, canon, """{"states":[[1,1,0],[1,1,0]]}""")
        assertEquals(true, ThreeWayRoadEngine.matchesSolution(p, mapOf("0,0" to 1, "2,0" to 2, "1,1" to 1)))
        assertEquals(false, ThreeWayRoadEngine.matchesSolution(p, mapOf("2,1" to 1)))
        assertEquals(false, ThreeWayRoadEngine.matchesSolution(p, mapOf("0,1" to 2)))
    }

    @Test
    fun `dumbbell dumbbells and marks against the stored answer`() {
        val canon = """{"cells":[[0,0,0],[0,0,0]],"grids":{"h":[[0,0,0]],"v":[[0,0],[0,0]]}}"""
        val p = puzzle(57, canon, """{"dumbbells":[[0,0,0,2]]}""")
        assertEquals(true, DumbbellEngine.matchesSolution(p, mapOf("d:0,0,0,2" to 1, "x:1,1" to 1)))
        assertEquals(false, DumbbellEngine.matchesSolution(p, mapOf("d:1,0,1,2" to 1)))
        assertEquals(false, DumbbellEngine.matchesSolution(p, mapOf("x:0,1" to 1)))
    }

    @Test
    fun `ore dango shaded cells and dots against the stored grid`() {
        val canon = """{"circles":[[1,1,1],[1,1,1]],"clues":[[-1,-1,-1],[-1,-1,-1]],"links":[]}"""
        val p = puzzle(58, canon, """{"states":[[1,1,0],[1,1,0]]}""")
        assertEquals(true, OreDangoEngine.matchesSolution(p, mapOf("0,0" to 1, "2,0" to 2, "1,1" to 1)))
        assertEquals(false, OreDangoEngine.matchesSolution(p, mapOf("2,1" to 1)))
        assertEquals(false, OreDangoEngine.matchesSolution(p, mapOf("0,1" to 2)))
    }

    @Test
    fun `dot plate lines and crosses against the stored answer`() {
        val canon = """{"dots":[[0,0,0],[0,0,0],[0,0,0]],"grids":{"h":[[0,0]],"v":[[0],[0]]}}"""
        val p = puzzle(59, canon, """{"grids":{"h":[[1,0]],"v":[[1],[0]]}}""")
        assertEquals(true, DotPlateEngine.matchesSolution(p, mapOf("h:0,0" to 1, "h:0,1" to 2, "v:0,0" to 1)))
        assertEquals(false, DotPlateEngine.matchesSolution(p, mapOf("v:1,0" to 1)))
        assertEquals(false, DotPlateEngine.matchesSolution(p, mapOf("h:0,0" to 2)))
    }

    @Test
    fun `staring arrows 2 arrows and dots against the stored answer`() {
        val canon = """{"cells":[[-1,-1,-1],[-1,-1,-1]]}"""
        val p = puzzle(60, canon, """{"arrows":[[2,0,4],[0,0,0]]}""")
        assertEquals(true, StaringArrows2Engine.matchesSolution(p, mapOf("0,0" to 2, "0,1" to 5, "0,2" to 4)))
        assertEquals(false, StaringArrows2Engine.matchesSolution(p, mapOf("0,2" to 2)))
        assertEquals(false, StaringArrows2Engine.matchesSolution(p, mapOf("0,0" to 5)))
        assertEquals(false, StaringArrows2Engine.matchesSolution(p, mapOf("1,1" to 1)))
    }

    @Test
    fun `fake arrow segments and marks against the stored answer`() {
        val canon = """{"cells":[[0,2,0,0],[0,3,0,1]],"grids":{"h":[[0,0,0,0]],"v":[[0,0,0],[0,0,0]]}}"""
        val p = puzzle(61, canon, """{"edges":{"h":[[1,1,0],[1,1,0]],"v":[[1,0,1,0]]},"fakes":[[0,0,0,0],[0,1,0,0]]}""")
        assertEquals(true, FakeArrowEngine.matchesSolution(p, mapOf("h:0,0" to 1, "m:0,1" to 2, "m:1,1" to 1, "m:0,0" to 2, "m:0,3" to 1)))
        assertEquals(false, FakeArrowEngine.matchesSolution(p, mapOf("h:0,2" to 1)))
        assertEquals(false, FakeArrowEngine.matchesSolution(p, mapOf("m:0,1" to 1)))
        assertEquals(false, FakeArrowEngine.matchesSolution(p, mapOf("m:1,1" to 2)))
        assertEquals(false, FakeArrowEngine.matchesSolution(p, mapOf("m:0,0" to 1)))
        assertEquals(false, FakeArrowEngine.matchesSolution(p, mapOf("m:0,3" to 2)))
    }

    @Test
    fun `double l-ring segments against the stored answer`() {
        val canon = """{"cells":[[0,0,0],[0,0,0]]}"""
        val p = puzzle(68, canon, """{"edges":{"h":[[1,0],[1,0]],"v":[[1,1,0]]}}""")
        assertEquals(true, DoubleLRingEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1)))
        assertEquals(false, DoubleLRingEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
    }

    @Test
    fun `nuritwin shaded cells and marks against the stored grid`() {
        val canon = """{"cells":[[0,0,0],[0,0,0]],"grids":{"h":[[0,0,0]],"v":[[0,0],[0,0]]}}"""
        val p = puzzle(9, canon, """{"states":[[1,0,1],[1,0,1]]}""")
        assertEquals(true, NuritwinEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2, "2,1" to 1)))
        assertEquals(false, NuritwinEngine.matchesSolution(p, mapOf("1,1" to 1)))
        assertEquals(false, NuritwinEngine.matchesSolution(p, mapOf("0,1" to 2)))
        assertNull(NuritwinEngine.matchesSolution(puzzle(9, """{"cells":[[0,0]],"grids":{"h":[],"v":[[0]]}}""", """{"states":[[1,0,1]]}"""), emptyMap()))
    }

    @Test
    fun `norinori shaded cells and marks against the stored grid`() {
        val p = puzzle(23, """{"grids":{"h":[],"v":[[0,1,0,0]]}}""", """{"states":[[1,1,0,1,1]]}""")
        assertEquals(true, NorinoriEngine.matchesSolution(p, mapOf("c:0,0" to 1, "c:2,0" to 2, "c:4,0" to 1)))
        assertEquals(false, NorinoriEngine.matchesSolution(p, mapOf("c:2,0" to 1)))
        assertEquals(false, NorinoriEngine.matchesSolution(p, mapOf("c:3,0" to 2)))
        assertNull(NorinoriEngine.matchesSolution(puzzle(23, """{"grids":{"h":[],"v":[[0]]}}""", """{"states":[[1,1,0,1,1]]}"""), emptyMap()))
    }

    @Test
    fun `double choco placed borders against the stored rooms`() {
        val canon = """{"cells":[[[0,0],[1,0]],[[0,0],[1,0]]]}"""
        val p = puzzle(4, canon, """{"grids":{"h":[[1,1]],"v":[[0],[0]]}}""")
        assertEquals(true, DoubleChocoEngine.matchesSolution(p, mapOf("h:0,0" to 1, "h:0,1" to 1, "v:0,0" to 0)))
        assertEquals(false, DoubleChocoEngine.matchesSolution(p, mapOf("v:1,0" to 1)))
        assertNull(DoubleChocoEngine.matchesSolution(puzzle(4, canon, """{"grids":{"h":[[1,1]]}}"""), emptyMap()))
    }

    @Test
    fun `omino tree placed walls against the stored walls`() {
        val canon = """{"rows":2,"cols":2,"numbers":[[1,0],[0,0]],"arrows":[{"r":0,"c":0,"dir":"right"}]}"""
        val p = puzzle(38, canon, """{"grids":{"h":[[1,0]],"v":[[1],[0]]}}""")
        assertEquals(true, OminoTreeEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,0" to 1, "v:1,0" to 0)))
        assertEquals(false, OminoTreeEngine.matchesSolution(p, mapOf("h:0,1" to 1)))
        assertNull(OminoTreeEngine.matchesSolution(puzzle(38, canon, """{"grids":{"h":[[1,0]]}}"""), emptyMap()))
    }

    @Test
    fun `choco banana shaded cells and banana marks against the stored grid`() {
        val p = puzzle(16, """{"cells":[[1,0],[0,0]]}""", """{"states":[[1,0],[0,0]]}""")
        assertEquals(true, ChocoBananaEngine.matchesSolution(p, mapOf("c:0,0" to 1, "c:1,0" to 2)))
        assertEquals(false, ChocoBananaEngine.matchesSolution(p, mapOf("c:0,0" to 2)))
        assertEquals(false, ChocoBananaEngine.matchesSolution(p, mapOf("c:1,1" to 1)))
        assertNull(ChocoBananaEngine.matchesSolution(puzzle(16, """{"cells":[[1,0]]}""", """{"states":[[1,0],[0,0]]}"""), emptyMap()))
    }

    @Test
    fun `hitori shaded cells and marks against the stored grid`() {
        val p = puzzle(26, """{"cells":[[1,1,1]]}""", """{"states":[[1,0,1]]}""")
        assertEquals(true, HitoriEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2)))
        assertEquals(false, HitoriEngine.matchesSolution(p, mapOf("1,0" to 1)))
        assertEquals(false, HitoriEngine.matchesSolution(p, mapOf("2,0" to 2)))
        assertNull(HitoriEngine.matchesSolution(puzzle(26, """{"cells":[[1,1]]}""", """{"states":[[1,0,1]]}"""), emptyMap()))
    }

    @Test
    fun `heyawake shaded cells and marks against the stored grid`() {
        val p = puzzle(21, """{"width":4,"height":1,"rooms":[]}""", """{"states":[[1,0,0,1]]}""")
        assertEquals(true, HeyawakeEngine.matchesSolution(p, mapOf("0,0" to 1, "1,0" to 2)))
        assertEquals(false, HeyawakeEngine.matchesSolution(p, mapOf("1,0" to 1)))
        assertEquals(false, HeyawakeEngine.matchesSolution(p, mapOf("3,0" to 2)))
        assertNull(HeyawakeEngine.matchesSolution(puzzle(21, """{"width":3,"height":1,"rooms":[]}""", """{"states":[[1,0,0,1]]}"""), emptyMap()))
    }

    @Test
    fun `nurikabe sea cells and island marks against the stored grid`() {
        val p = puzzle(24, """{"cells":[[1,0],[0,0]]}""", """{"states":[[0,1],[1,1]]}""")
        assertEquals(true, NurikabeEngine.matchesSolution(p, mapOf("1,0" to 1, "1,1" to 1)))
        assertEquals(false, NurikabeEngine.matchesSolution(p, mapOf("0,1" to 2)))
        assertNull(NurikabeEngine.matchesSolution(puzzle(24, """{"cells":[[1,0]]}""", """{"states":[[0,1],[1,1]]}"""), emptyMap()))
    }

    @Test
    fun `corner chain shaded cells and marks against the stored grid`() {
        val p = puzzle(30, """{"cells":[[2,0,0]]}""", """{"states":[[0,0,1]]}""")
        assertEquals(true, CornerChainEngine.matchesSolution(p, mapOf("2,0" to 1, "1,0" to 2)))
        assertEquals(false, CornerChainEngine.matchesSolution(p, mapOf("1,0" to 1)))
        assertEquals(false, CornerChainEngine.matchesSolution(p, mapOf("2,0" to 2)))
    }

    @Test
    fun `akari bulbs and marks against the stored grid`() {
        val p = puzzle(18, """{"cells":[[5,-1,5],[-1,4,-1],[5,-1,5]]}""", """{"states":[[0,1,0],[1,0,1],[0,1,0]]}""")
        assertEquals(true, AkariEngine.matchesSolution(p, mapOf("1,0" to 1, "0,1" to 1)))
        assertEquals(false, AkariEngine.matchesSolution(p, mapOf("1,0" to 2)))
    }

    @Test
    fun `fillomino numbers must match and walls sit between different numbers`() {
        val p = puzzle(14, """{"cells":[[1,2,0]]}""", """{"numbers":[[1,2,2]],"edges":{"h":[],"v":[[1,0]]}}""")
        assertEquals(true, FillominoEngine.matchesSolution(p, mapOf("c:2,0" to 2, "v:0,0" to 1)))
        assertEquals(false, FillominoEngine.matchesSolution(p, mapOf("c:2,0" to 3)))
        assertEquals(false, FillominoEngine.matchesSolution(p, mapOf("v:0,1" to 1)))
    }

    @Test
    fun `pencils trails heads and walls against the stored answer`() {
        val sol = """{"trails":{"h":[[0,1]],"v":[]},"heads":[[0,-4,0]],"edges":{"h":[],"v":[[1,0]]}}"""
        val p = puzzle(8, """{"cells":[[0,0,0]]}""", sol)
        assertEquals(true, PencilsEngine.matchesSolution(p, mapOf("th:0,1" to 1, "hd:0,1" to -4, "ev:0,0" to 1)))
        assertEquals(false, PencilsEngine.matchesSolution(p, mapOf("th:0,0" to 1)))
        assertEquals(false, PencilsEngine.matchesSolution(p, mapOf("hd:0,1" to -3)))
        assertEquals(false, PencilsEngine.matchesSolution(p, mapOf("ev:0,1" to 1)))
        assertEquals(null, PencilsEngine.matchesSolution(puzzle(8, """{"cells":[[0,0]]}""", sol), emptyMap()))
    }

    @Test
    fun `shikaku drawn rectangles must be the solution's`() {
        val p = puzzle(22, """{"cells":[[1,2,0]]}""", """{"rects":[{"r":0,"c":0,"w":1,"h":1},{"r":0,"c":1,"w":2,"h":1}]}""")
        assertEquals(true, ShikakuEngine.matchesSolution(p, mapOf("rect:0,1" to 2001)))
        assertEquals(false, ShikakuEngine.matchesSolution(p, mapOf("rect:0,0" to 2001)))
        assertEquals(false, ShikakuEngine.matchesSolution(p, mapOf("rect:0,2" to 1001)))
    }

    @Test
    fun `picturesque maze segments are the shortest route's`() {
        // 2x2, in at the top left, out at the bottom right, by way of the top right.
        val sol = """{"edges":{"h":[[1],[0]],"v":[[0,1]]}}"""
        val p = puzzle(44, """{"width":2,"height":2}""", sol)
        assertEquals(true, PicturesqueMazeEngine.matchesSolution(p, emptyMap()))
        assertEquals(true, PicturesqueMazeEngine.matchesSolution(p, mapOf("h:0,0" to 1, "v:0,1" to 1)))
        assertEquals(false, PicturesqueMazeEngine.matchesSolution(p, mapOf("v:0,0" to 1)))
        assertNull(PicturesqueMazeEngine.matchesSolution(puzzle(44, """{"width":3,"height":2}""", sol), emptyMap()))
    }
}
