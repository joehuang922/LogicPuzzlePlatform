package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Per-type puzzle logic, the Kotlin analog of the web client's
 * renderer/extractor/progress triple (frontend/src/{renderers,extractors,progress}).
 *
 * Rendering/input lives in Compose composables (see ui/board), dispatched by
 * [puzzleType]; this interface holds only the pure, unit-testable logic so the
 * answer/progress contract can be verified without an emulator.
 *
 * User input is modeled as a map keyed "col,row" -> value, matching the web
 * client's userValues convention exactly so extracted answers are identical.
 */
interface PuzzleEngine {
    val puzzleType: Int

    /** Convert the player's in-progress input into the canonical answer JSON to save. */
    fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject

    /** Completion percentage in the range 0..100. */
    fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double

    /** Rebuild the "col,row" -> value input map from a previously saved answer. */
    fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int>

    /** True when the current input is a full, valid solution (triggers auto-complete). */
    fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean

    /**
     * Render a solved puzzle's "picture" into a [PuzzleThumbnail] for the collection
     * view, or null when this type has no picture worth previewing (the default).
     * [answer] is a saved, finished answer (the same JSON [restoreUserValues] reads).
     * Picture-type puzzles override this: Nonogram maps filled cells to black;
     * Tentaishow colors each cell by its region's dot.
     */
    fun renderThumbnail(puzzle: Puzzle, answer: JsonObject): PuzzleThumbnail? = null

    /**
     * The "on track" check: true when every mark the player has made agrees with the
     * puzzle's stored solution (auto-solve `solutionRepr`), false as soon as one does
     * not. Unmarked cells never count against it, so a partial board can be on track.
     * Unlike live validation it reports no *where*, only *whether*: a player who has
     * gone wrong can step back through undo until it turns true again, finding the
     * exact move that went wrong without the board being solved for them.
     *
     * Null when this type has no check (the default) or the puzzle has no stored
     * solution (types without a solver, or puzzles not yet backfilled).
     */
    fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? = null
}

/** Registry mapping puzzleType id -> engine. Add engines here as more types are ported. */
object PuzzleEngines {
    private val engines: Map<Int, PuzzleEngine> = listOf(
        SudokuEngine,
        ComboSudokuEngine,
        KakuroEngine,
        BlockKakuroEngine,
        MasyuEngine,
        NonogramEngine,
        HellGolfEngine,
        FillominoEngine,
        LitsEngine,
        SlitherlinkEngine,
        NurimazeEngine,
        NurikabeEngine,
        CornerChainEngine,
        SinkaminoEngine,
        BalanceLinkEngine,
        LRingEngine,
        PerfectLRingEngine,
        DoubleLRingEngine,
        MannequinGate2Engine,
        HashiEngine,
        SkeletonPuzzleEngine,
        NumberSkeletonEngine,
        BalloonBoxEngine,
        PencilsEngine,
        ChocoBananaEngine,
        NuritwinEngine,
        NumberLinkEngine,
        ShikakuEngine,
        TentaishowEngine,
        RippleEffectEngine,
        YajilinEngine,
        SlalomEngine,
        ShakashakaEngine,
        AkariEngine,
        HitoriEngine,
        NorinoriEngine,
        HeyawakeEngine,
        PictoLinkEngine,
        DoubleChocoEngine,
        KuralinEngine,
        UnequalSudokuEngine,
        ZigzagSudokuEngine,
        FramedSudokuEngine,
        ArrowSudokuEngine,
        DiagonalSudokuEngine,
        JointSudokuEngine,
        DiffOneSudokuEngine,
        CalcSudokuEngine,
        ChainSudokuEngine,
        ZebraRopeEngine,
        WhimsicalKnightEngine,
        OminoTreeEngine,
        MinusRoomEngine,
        TilePaintEngine,
        CountryRoadEngine,
        PicturesqueMazeEngine,
        IrregularNonogramEngine,
        ColorNonogramEngine,
        YajilixEngine,
        MajorityYajilixEngine,
        HalfFullPaintEngine,
        MelonPieEngine,
        TetroChainKEngine,
        ChainBlockEngine,
        KurodokoEngine,
        SukoroEngine,
        YajisanKazusanEngine,
        MiddleLoopEngine,
        DotchiLoopEngine,
        KinkonkanEngine,
        IcebarnEngine,
        NikuzukeEngine,
        HeyamaruEngine,
        ThreeWayRoadEngine,
        DumbbellEngine,
        OreDangoEngine,
        DotPlateEngine,
        StaringArrows2Engine,
        FakeArrowEngine,
    ).associateBy { it.puzzleType }

    fun forType(puzzleType: Int): PuzzleEngine? = engines[puzzleType]

    fun isSupported(puzzleType: Int): Boolean = engines.containsKey(puzzleType)
}
