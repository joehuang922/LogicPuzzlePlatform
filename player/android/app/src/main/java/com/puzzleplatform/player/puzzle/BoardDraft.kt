package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.JsonObject

/**
 * An editable board for one of the [AuthoringType]s, shared by the Admin batch flow
 * (a tile parsed from a photo) and the Admin question editor (an existing question
 * loaded from its canon). Only the field matching the type in hand is meaningful: a
 * sudoku's givens ride in [userValues] ("col,row" -> digit, the map the player's
 * SudokuBoard renders and edits), a nonogram's clue lists in [nonogram], and so on.
 *
 * Pure (no Android types), so the canon round-trip stays JVM-unit-testable.
 */
data class BoardDraft(
    val userValues: Map<String, Int> = emptyMap(),
    // A sudoku's room size (default 3x3, a 9x9), read from its canon.
    val sudokuDims: SudokuEngine.Dims = SudokuEngine.Dims(),
    val comboSudoku: ComboSudokuDraft = ComboSudokuDraft(),
    val nonogram: NonogramDraft = NonogramDraft(),
    val kakuro: KakuroDraft = KakuroDraft(),
    val blockKakuro: KakuroDraft = KakuroDraft(),
    val slitherlink: SlitherlinkDraft = SlitherlinkDraft(),
    val nurikabe: NurikabeDraft = NurikabeDraft(),
    val heyawake: HeyawakeDraft = HeyawakeDraft(),
    val pictoLink: PictoLinkDraft = PictoLinkDraft(),
    val yajilin: YajilinDraft = YajilinDraft(),
    val rippleEffect: RippleEffectDraft = RippleEffectDraft(),
    val masyu: MasyuDraft = MasyuDraft(),
    val slalom: SlalomDraft = SlalomDraft(),
    val shakashaka: BlackCellDraft = BlackCellDraft(),
    val akari: BlackCellDraft = BlackCellDraft(),
    val numberLink: ClueGridDraft = ClueGridDraft(),
    val shikaku: ClueGridDraft = ClueGridDraft(),
    val fillomino: ClueGridDraft = ClueGridDraft(),
    val kuralin: KuralinDraft = KuralinDraft(),
    val norinori: RippleEffectDraft = RippleEffectDraft(),
    val doubleChoco: DoubleChocoDraft = DoubleChocoDraft(),
    val lits: RippleEffectDraft = RippleEffectDraft(),
    val nurimaze: RippleEffectDraft = RippleEffectDraft(),
    val hitori: ClueGridDraft = ClueGridDraft(),
    val nuritwin: RippleEffectDraft = RippleEffectDraft(),
    val tentaishow: TentaishowDraft = TentaishowDraft(),
    val unequalSudoku: UnequalSudokuDraft = UnequalSudokuDraft(),
    val jointSudoku: JointSudokuDraft = JointSudokuDraft(),
    val calcSudoku: CalcSudokuDraft = CalcSudokuDraft(),
    val zigzagSudoku: ZigzagSudokuDraft = ZigzagSudokuDraft(),
    val framedSudoku: FramedSudokuDraft = FramedSudokuDraft(),
    val arrowSudoku: ArrowSudokuDraft = ArrowSudokuDraft(),
    val diagonalSudoku: DiagonalSudokuDraft = DiagonalSudokuDraft(),
    val diffOneSudoku: DiffOneSudokuDraft = DiffOneSudokuDraft(),
    val chainSudoku: ChainSudokuDraft = ChainSudokuDraft(),
    val cornerChain: NurikabeDraft = NurikabeDraft(),
    val sinkamino: SinkaminoGrid = SinkaminoGrid(emptyList(), emptyList()),
    val balanceLink: ClueGridDraft = ClueGridDraft(),
    val lRing: ClueGridDraft = ClueGridDraft(),
    val perfectLRing: ClueGridDraft = ClueGridDraft(),
    val doubleLRing: ClueGridDraft = ClueGridDraft(),
    val mannequinGate2: MannequinGate2Rules.Board = MannequinGate2Rules.Board(0, 0, emptyList()),
    val hashi: ClueGridDraft = ClueGridDraft(),
    val skeletonPuzzle: SkeletonRules.Board = SkeletonRules.Board(),
    val numberSkeleton: NumberSkeletonRules.Board = NumberSkeletonRules.Board(),
    val balloonBox: BalloonBoxEngine.Board = BalloonBoxEngine.Board(emptyList()),
    val pencils: ClueGridDraft = ClueGridDraft(),
    val chocoBanana: ClueGridDraft = ClueGridDraft(),
    val hellGolf: ClueGridDraft = ClueGridDraft(),
    val zebraRope: ZebraRopeEngine.Board = ZebraRopeEngine.Board(0, 0, emptyList(), emptyList()),
    val whimsicalKnight: WhimsicalKnightEngine.Board =
        WhimsicalKnightEngine.Board(0, 0, emptyList(), emptyList(), emptyList()),
    val ominoTree: OminoTreeEngine.Board = OminoTreeEngine.Board(0, 0, emptyList(), emptyList()),
    val minusRoom: MinusRoomEngine.Board =
        MinusRoomEngine.Board(0, 0, 4, emptyList(), emptyList(), emptyList(), emptyList()),
    val tilePaint: TilePaintEngine.Board = TilePaintEngine.Board(emptyList(), emptyList(), emptyList()),
    val countryRoad: CountryRoadEngine.Board = CountryRoadEngine.Board(emptyList(), emptyList(), emptyList()),
    val picturesqueMaze: PicturesqueMazeEngine.Board = PicturesqueMazeEngine.Board(
        0, 0, emptyList(), emptyList(), PicturesqueMazeEngine.Opening("top", 0), PicturesqueMazeEngine.Opening("bottom", 0),
    ),
    val irregularNonogram: IrregularNonogramEngine.Board = IrregularNonogramEngine.Board(0, 0, emptyList(), emptyList()),
    val colorNonogram: ColorNonogramEngine.Board = ColorNonogramEngine.Board(),
    val yajilix: YajilixEngine.Board = YajilixEngine.Board(emptyList()),
    val majorityYajilix: YajilixEngine.Board = YajilixEngine.Board(emptyList()),
    val halfFullPaint: HalfFullPaintEngine.Board = HalfFullPaintEngine.Board(0, 0, emptyList(), emptyList(), emptyList()),
    val melonPie: MelonPieEngine.Board = MelonPieEngine.Board(0, 0, emptyList()),
    val tetroChainK: KuralinDraft = KuralinDraft(),
    val chainBlock: ChainBlockDraft = ChainBlockDraft(),
    val kurodoko: KurodokoDraft = KurodokoDraft(),
    val sukoro: SukoroDraft = SukoroDraft(),
    // The canon is Yajilin's, so the draft is too.
    val yajisanKazusan: YajilinDraft = YajilinDraft(),
    val middleLoop: MiddleLoopEngine.Board = MiddleLoopEngine.Board(),
    // Country Road's walls with circles in the cells.
    val dotchiLoop: CountryRoadEngine.Board = CountryRoadEngine.Board(emptyList(), emptyList(), emptyList()),
    val kinkonkan: KinkonkanEngine.Board =
        KinkonkanEngine.Board(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList()),
    val icebarn: IcebarnEngine.Board = IcebarnEngine.Board(
        emptyList(), emptyList(), emptyList(),
        IcebarnEngine.Opening(IcebarnEngine.Side.TOP, 0), IcebarnEngine.Opening(IcebarnEngine.Side.BOTTOM, 0),
    ),
    val nikuzuke: NikuzukeEngine.Board = NikuzukeEngine.Board(emptyList(), emptyList()),
    val heyamaru: HeyawakeDraft = HeyawakeDraft(),
    val threeWayRoad: ThreeWayRoadDraft = ThreeWayRoadDraft(),
    val dumbbell: CountryRoadEngine.Board = CountryRoadEngine.Board(emptyList(), emptyList(), emptyList()),
    val oreDango: OreDangoEngine.Board = OreDangoEngine.Board(emptyList(), emptyList(), emptyList()),
    val dotPlate: DotPlateEngine.Board = DotPlateEngine.Board(emptyList(), emptyList(), emptyList()),
    val staringArrows2: StaringArrows2Engine.Board = StaringArrows2Engine.Board(emptyList()),
    val fakeArrow: CountryRoadEngine.Board = CountryRoadEngine.Board(emptyList(), emptyList(), emptyList()),
) {
    /**
     * What the type's misread check finds wrong with this board — the list that turns
     * a batch tile red. Sudoku has no such check.
     */
    fun problems(type: AuthoringType): List<String> = when (type) {
        AuthoringType.SUDOKU -> emptyList()
        AuthoringType.COMBO_SUDOKU -> ComboSudokuAuthoring.problems(comboSudoku)
        AuthoringType.NONOGRAM -> NonogramAuthoring.problems(nonogram)
        AuthoringType.KAKURO -> KakuroAuthoring.problems(kakuro)
        AuthoringType.BLOCK_KAKURO -> BlockKakuroAuthoring.problems(blockKakuro)
        AuthoringType.SLITHERLINK -> SlitherlinkAuthoring.problems(slitherlink)
        AuthoringType.NURIKABE -> NurikabeAuthoring.problems(nurikabe)
        AuthoringType.HEYAWAKE -> HeyawakeAuthoring.problems(heyawake)
        AuthoringType.PICTO_LINK -> PictoLinkAuthoring.problems(pictoLink)
        AuthoringType.YAJILIN -> YajilinAuthoring.problems(yajilin)
        AuthoringType.RIPPLE_EFFECT -> RippleEffectAuthoring.problems(rippleEffect)
        AuthoringType.MASYU -> MasyuAuthoring.problems(masyu)
        AuthoringType.SLALOM -> SlalomAuthoring.problems(slalom)
        AuthoringType.SHAKASHAKA -> ShakashakaAuthoring.problems(shakashaka)
        AuthoringType.AKARI -> AkariAuthoring.problems(akari)
        AuthoringType.NUMBER_LINK -> NumberLinkAuthoring.problems(numberLink)
        AuthoringType.SHIKAKU -> ShikakuAuthoring.problems(shikaku)
        AuthoringType.FILLOMINO -> FillominoAuthoring.problems(fillomino)
        AuthoringType.KURALIN -> KuralinAuthoring.problems(kuralin)
        AuthoringType.NORINORI -> NorinoriAuthoring.problems(norinori)
        AuthoringType.DOUBLE_CHOCO -> DoubleChocoAuthoring.problems(doubleChoco)
        AuthoringType.LITS -> LitsAuthoring.problems(lits)
        AuthoringType.NURIMAZE -> NurimazeAuthoring.problems(nurimaze)
        AuthoringType.HITORI -> HitoriAuthoring.problems(hitori)
        AuthoringType.NURITWIN -> NuritwinAuthoring.problems(nuritwin)
        AuthoringType.TENTAISHOW -> TentaishowAuthoring.problems(tentaishow)
        AuthoringType.UNEQUAL_SUDOKU -> UnequalSudokuAuthoring.problems(unequalSudoku)
        AuthoringType.JOINT_SUDOKU -> JointSudokuAuthoring.problems(jointSudoku)
        AuthoringType.CALC_SUDOKU -> CalcSudokuAuthoring.problems(calcSudoku)
        AuthoringType.ZIGZAG_SUDOKU -> ZigzagSudokuAuthoring.problems(zigzagSudoku)
        AuthoringType.FRAMED_SUDOKU -> FramedSudokuAuthoring.problems(framedSudoku)
        AuthoringType.ARROW_SUDOKU -> ArrowSudokuAuthoring.problems(arrowSudoku)
        AuthoringType.DIAGONAL_SUDOKU -> DiagonalSudokuAuthoring.problems(diagonalSudoku)
        AuthoringType.DIFF_ONE_SUDOKU -> DiffOneSudokuAuthoring.problems(diffOneSudoku)
        AuthoringType.CHAIN_SUDOKU -> ChainSudokuAuthoring.problems(chainSudoku)
        AuthoringType.CORNER_CHAIN -> CornerChainAuthoring.problems(cornerChain)
        AuthoringType.SINKAMINO -> SinkaminoAuthoring.problems(sinkamino)
        AuthoringType.BALANCE_LINK -> BalanceLinkAuthoring.problems(balanceLink)
        AuthoringType.L_RING -> LRingAuthoring.problems(lRing)
        AuthoringType.PERFECT_L_RING -> PerfectLRingAuthoring.problems(perfectLRing)
        AuthoringType.DOUBLE_L_RING -> DoubleLRingAuthoring.problems(doubleLRing)
        AuthoringType.MANNEQUIN_GATE_2 -> MannequinGate2Authoring.problems(mannequinGate2)
        AuthoringType.HASHI -> HashiAuthoring.problems(hashi)
        AuthoringType.SKELETON_PUZZLE -> SkeletonPuzzleAuthoring.problems(skeletonPuzzle)
        AuthoringType.NUMBER_SKELETON -> NumberSkeletonAuthoring.problems(numberSkeleton)
        AuthoringType.BALLOON_BOX -> BalloonBoxAuthoring.problems(balloonBox)
        AuthoringType.PENCILS -> PencilsAuthoring.problems(pencils)
        AuthoringType.CHOCO_BANANA -> ChocoBananaAuthoring.problems(chocoBanana)
        AuthoringType.HELL_GOLF -> HellGolfAuthoring.problems(hellGolf)
        AuthoringType.ZEBRA_ROPE -> ZebraRopeAuthoring.problems(zebraRope)
        AuthoringType.WHIMSICAL_KNIGHT -> WhimsicalKnightAuthoring.problems(whimsicalKnight)
        AuthoringType.OMINO_TREE -> OminoTreeAuthoring.problems(ominoTree)
        AuthoringType.MINUS_ROOM -> MinusRoomAuthoring.problems(minusRoom)
        AuthoringType.TILE_PAINT -> TilePaintAuthoring.problems(tilePaint)
        AuthoringType.COUNTRY_ROAD -> CountryRoadAuthoring.problems(countryRoad)
        AuthoringType.YAJILIX -> YajilixAuthoring.problems(yajilix)
        AuthoringType.MAJORITY_YAJILIX -> MajorityYajilixAuthoring.problems(majorityYajilix)
        AuthoringType.HALF_FULL_PAINT -> HalfFullPaintAuthoring.problems(halfFullPaint)
        AuthoringType.MELON_PIE -> MelonPieAuthoring.problems(melonPie)
        AuthoringType.TETRO_CHAIN_K -> TetroChainKAuthoring.problems(tetroChainK)
        AuthoringType.CHAIN_BLOCK -> ChainBlockAuthoring.problems(chainBlock)
        AuthoringType.KURODOKO -> KurodokoAuthoring.problems(kurodoko)
        AuthoringType.SUKORO -> SukoroAuthoring.problems(sukoro)
        AuthoringType.YAJISAN_KAZUSAN -> YajisanKazusanAuthoring.problems(yajisanKazusan)
        AuthoringType.MIDDLE_LOOP -> MiddleLoopAuthoring.problems(middleLoop)
        AuthoringType.DOTCHI_LOOP -> DotchiLoopAuthoring.problems(dotchiLoop)
        AuthoringType.KINKONKAN -> KinkonkanAuthoring.problems(kinkonkan)
        AuthoringType.ICEBARN -> IcebarnAuthoring.problems(icebarn)
        AuthoringType.NIKUZUKE -> NikuzukeAuthoring.problems(nikuzuke)
        AuthoringType.HEYAMARU -> HeyamaruAuthoring.problems(heyamaru)
        AuthoringType.THREE_WAY_ROAD -> ThreeWayRoadAuthoring.problems(threeWayRoad)
        AuthoringType.DUMBBELL -> DumbbellAuthoring.problems(dumbbell)
        AuthoringType.ORE_DANGO -> OreDangoAuthoring.problems(oreDango)
        AuthoringType.DOT_PLATE -> DotPlateAuthoring.problems(dotPlate)
        AuthoringType.STARING_ARROWS_2 -> StaringArrows2Authoring.problems(staringArrows2)
        AuthoringType.FAKE_ARROW -> FakeArrowAuthoring.problems(fakeArrow)
        AuthoringType.PICTURESQUE_MAZE -> PicturesqueMazeAuthoring.problems(picturesqueMaze)
        AuthoringType.IRREGULAR_NONOGRAM -> IrregularNonogramAuthoring.problems(irregularNonogram)
        AuthoringType.COLOR_NONOGRAM -> ColorNonogramAuthoring.problems(colorNonogram)
    }

    /**
     * The part of [problems] that makes the board unrepresentable as its type's canon
     * (combo sudoku boards that are stacked or disagree on a shared cell, heyawake rooms
     * that aren't rectangles, ripple effect, norinori, LITS, nurimaze or nuritwin walls
     * that end inside a room, a slalom gate with two numbers, a blank hitori cell, a
     * tentaishow with no dots, a sinkamino arrow over a black cell). Unlike the rest
     * these can't be overridden: the
     * board can't be created or saved until they're fixed.
     */
    fun formatProblems(type: AuthoringType): List<String> = when (type) {
        AuthoringType.COMBO_SUDOKU -> ComboSudokuAuthoring.formatProblems(comboSudoku)
        AuthoringType.HEYAWAKE -> HeyawakeAuthoring.formatProblems(heyawake)
        AuthoringType.RIPPLE_EFFECT -> RippleEffectAuthoring.formatProblems(rippleEffect)
        AuthoringType.SLALOM -> SlalomAuthoring.formatProblems(slalom)
        AuthoringType.NORINORI -> NorinoriAuthoring.formatProblems(norinori)
        AuthoringType.LITS -> LitsAuthoring.formatProblems(lits)
        AuthoringType.NURIMAZE -> NurimazeAuthoring.formatProblems(nurimaze)
        AuthoringType.HITORI -> HitoriAuthoring.formatProblems(hitori)
        AuthoringType.NURITWIN -> NuritwinAuthoring.formatProblems(nuritwin)
        AuthoringType.TENTAISHOW -> TentaishowAuthoring.formatProblems(tentaishow)
        AuthoringType.SINKAMINO -> SinkaminoAuthoring.formatProblems(sinkamino)
        AuthoringType.PENCILS -> PencilsAuthoring.formatProblems(pencils)
        AuthoringType.SKELETON_PUZZLE -> SkeletonPuzzleAuthoring.formatProblems(skeletonPuzzle)
        AuthoringType.NUMBER_SKELETON -> NumberSkeletonAuthoring.formatProblems(numberSkeleton)
        AuthoringType.BALLOON_BOX -> BalloonBoxAuthoring.formatProblems(balloonBox)
        AuthoringType.ZEBRA_ROPE -> ZebraRopeAuthoring.formatProblems(zebraRope)
        AuthoringType.WHIMSICAL_KNIGHT -> WhimsicalKnightAuthoring.formatProblems(whimsicalKnight)
        AuthoringType.OMINO_TREE -> OminoTreeAuthoring.formatProblems(ominoTree)
        AuthoringType.MINUS_ROOM -> MinusRoomAuthoring.formatProblems(minusRoom)
        AuthoringType.TILE_PAINT -> TilePaintAuthoring.formatProblems(tilePaint)
        AuthoringType.COUNTRY_ROAD -> CountryRoadAuthoring.formatProblems(countryRoad)
        AuthoringType.YAJILIX -> YajilixAuthoring.formatProblems(yajilix)
        AuthoringType.MIDDLE_LOOP -> MiddleLoopAuthoring.formatProblems(middleLoop)
        AuthoringType.DOTCHI_LOOP -> DotchiLoopAuthoring.formatProblems(dotchiLoop)
        AuthoringType.KINKONKAN -> KinkonkanAuthoring.formatProblems(kinkonkan)
        AuthoringType.ICEBARN -> IcebarnAuthoring.formatProblems(icebarn)
        AuthoringType.MAJORITY_YAJILIX -> MajorityYajilixAuthoring.formatProblems(majorityYajilix)
        AuthoringType.HALF_FULL_PAINT -> HalfFullPaintAuthoring.formatProblems(halfFullPaint)
        AuthoringType.MELON_PIE -> MelonPieAuthoring.formatProblems(melonPie)
        AuthoringType.TETRO_CHAIN_K -> TetroChainKAuthoring.formatProblems(tetroChainK)
        AuthoringType.CHAIN_BLOCK -> ChainBlockAuthoring.formatProblems(chainBlock)
        AuthoringType.KURODOKO -> KurodokoAuthoring.formatProblems(kurodoko)
        AuthoringType.SUKORO -> SukoroAuthoring.formatProblems(sukoro)
        AuthoringType.NIKUZUKE -> NikuzukeAuthoring.formatProblems(nikuzuke)
        AuthoringType.HEYAMARU -> HeyamaruAuthoring.formatProblems(heyamaru)
        AuthoringType.THREE_WAY_ROAD -> ThreeWayRoadAuthoring.formatProblems(threeWayRoad)
        AuthoringType.DUMBBELL -> DumbbellAuthoring.formatProblems(dumbbell)
        AuthoringType.ORE_DANGO -> OreDangoAuthoring.formatProblems(oreDango)
        AuthoringType.DOT_PLATE -> DotPlateAuthoring.formatProblems(dotPlate)
        AuthoringType.STARING_ARROWS_2 -> StaringArrows2Authoring.formatProblems(staringArrows2)
        AuthoringType.FAKE_ARROW -> FakeArrowAuthoring.formatProblems(fakeArrow)
        AuthoringType.ZIGZAG_SUDOKU -> ZigzagSudokuAuthoring.formatProblems(zigzagSudoku)
        AuthoringType.FRAMED_SUDOKU -> FramedSudokuAuthoring.formatProblems(framedSudoku)
        AuthoringType.ARROW_SUDOKU -> ArrowSudokuAuthoring.formatProblems(arrowSudoku)
        AuthoringType.DIAGONAL_SUDOKU -> DiagonalSudokuAuthoring.formatProblems(diagonalSudoku)
        AuthoringType.DIFF_ONE_SUDOKU -> DiffOneSudokuAuthoring.formatProblems(diffOneSudoku)
        AuthoringType.JOINT_SUDOKU -> JointSudokuAuthoring.formatProblems(jointSudoku)
        AuthoringType.CALC_SUDOKU -> CalcSudokuAuthoring.formatProblems(calcSudoku)
        AuthoringType.CHAIN_SUDOKU -> ChainSudokuAuthoring.formatProblems(chainSudoku)
        AuthoringType.PICTURESQUE_MAZE -> PicturesqueMazeAuthoring.formatProblems(picturesqueMaze)
        AuthoringType.IRREGULAR_NONOGRAM -> IrregularNonogramAuthoring.formatProblems(irregularNonogram)
        AuthoringType.COLOR_NONOGRAM -> ColorNonogramAuthoring.formatProblems(colorNonogram)
        AuthoringType.MANNEQUIN_GATE_2 -> MannequinGate2Authoring.formatProblems(mannequinGate2)
        AuthoringType.BLOCK_KAKURO -> BlockKakuroAuthoring.formatProblems(blockKakuro)
        else -> emptyList()
    }

    /** The board as its type's canon, plus the width/height stored beside it. */
    fun toCanon(type: AuthoringType): CanonBoard = when (type) {
        AuthoringType.SUDOKU -> CanonBoard(
            SudokuAuthoring.canonFromUserValues(userValues, sudokuDims),
            sudokuDims.size,
            sudokuDims.size,
        )
        AuthoringType.COMBO_SUDOKU -> CanonBoard(
            ComboSudokuAuthoring.canonFromDraft(comboSudoku),
            comboSudoku.layout.cols,
            comboSudoku.layout.rows,
        )
        AuthoringType.NONOGRAM ->
            CanonBoard(NonogramAuthoring.canonFromDraft(nonogram), nonogram.cols, nonogram.rows)
        AuthoringType.KAKURO ->
            CanonBoard(KakuroAuthoring.canonFromDraft(kakuro), kakuro.cols, kakuro.rows)
        AuthoringType.BLOCK_KAKURO ->
            CanonBoard(BlockKakuroAuthoring.canonFromDraft(blockKakuro), blockKakuro.cols, blockKakuro.rows)
        AuthoringType.SLITHERLINK ->
            CanonBoard(SlitherlinkAuthoring.canonFromDraft(slitherlink), slitherlink.cols, slitherlink.rows)
        AuthoringType.NURIKABE ->
            CanonBoard(NurikabeAuthoring.canonFromDraft(nurikabe), nurikabe.cols, nurikabe.rows)
        AuthoringType.HEYAWAKE ->
            CanonBoard(HeyawakeAuthoring.canonFromDraft(heyawake), heyawake.width, heyawake.height)
        AuthoringType.PICTO_LINK ->
            CanonBoard(PictoLinkAuthoring.canonFromDraft(pictoLink), pictoLink.cols, pictoLink.rows)
        AuthoringType.YAJILIN ->
            CanonBoard(YajilinAuthoring.canonFromDraft(yajilin), yajilin.cols, yajilin.rows)
        AuthoringType.RIPPLE_EFFECT ->
            CanonBoard(RippleEffectAuthoring.canonFromDraft(rippleEffect), rippleEffect.width, rippleEffect.height)
        AuthoringType.MASYU ->
            CanonBoard(MasyuAuthoring.canonFromDraft(masyu), masyu.cols, masyu.rows)
        AuthoringType.SLALOM ->
            CanonBoard(SlalomAuthoring.canonFromDraft(slalom), slalom.cols, slalom.rows)
        AuthoringType.SHAKASHAKA ->
            CanonBoard(ShakashakaAuthoring.canonFromDraft(shakashaka), shakashaka.cols, shakashaka.rows)
        AuthoringType.AKARI ->
            CanonBoard(AkariAuthoring.canonFromDraft(akari), akari.cols, akari.rows)
        AuthoringType.NUMBER_LINK ->
            CanonBoard(NumberLinkAuthoring.canonFromDraft(numberLink), numberLink.cols, numberLink.rows)
        AuthoringType.SHIKAKU ->
            CanonBoard(ShikakuAuthoring.canonFromDraft(shikaku), shikaku.cols, shikaku.rows)
        AuthoringType.FILLOMINO ->
            CanonBoard(FillominoAuthoring.canonFromDraft(fillomino), fillomino.cols, fillomino.rows)
        AuthoringType.KURALIN ->
            CanonBoard(KuralinAuthoring.canonFromDraft(kuralin), kuralin.cols, kuralin.rows)
        AuthoringType.NORINORI ->
            CanonBoard(NorinoriAuthoring.canonFromDraft(norinori), norinori.width, norinori.height)
        AuthoringType.DOUBLE_CHOCO ->
            CanonBoard(DoubleChocoAuthoring.canonFromDraft(doubleChoco), doubleChoco.cols, doubleChoco.rows)
        AuthoringType.LITS -> CanonBoard(LitsAuthoring.canonFromDraft(lits), lits.width, lits.height)
        AuthoringType.NURIMAZE ->
            CanonBoard(NurimazeAuthoring.canonFromDraft(nurimaze), nurimaze.width, nurimaze.height)
        AuthoringType.HITORI -> CanonBoard(HitoriAuthoring.canonFromDraft(hitori), hitori.cols, hitori.rows)
        AuthoringType.NURITWIN ->
            CanonBoard(NuritwinAuthoring.canonFromDraft(nuritwin), nuritwin.width, nuritwin.height)
        AuthoringType.TENTAISHOW ->
            CanonBoard(TentaishowAuthoring.canonFromDraft(tentaishow), tentaishow.cols, tentaishow.rows)
        AuthoringType.UNEQUAL_SUDOKU -> CanonBoard(
            UnequalSudokuAuthoring.canonFromDraft(unequalSudoku),
            unequalSudoku.size,
            unequalSudoku.size,
        )
        AuthoringType.JOINT_SUDOKU ->
            CanonBoard(JointSudokuAuthoring.canonFromDraft(jointSudoku), jointSudoku.size, jointSudoku.size)
        AuthoringType.CALC_SUDOKU ->
            CanonBoard(CalcSudokuAuthoring.canonFromDraft(calcSudoku), calcSudoku.size, calcSudoku.size)
        AuthoringType.ZIGZAG_SUDOKU -> CanonBoard(
            ZigzagSudokuAuthoring.canonFromDraft(zigzagSudoku),
            ZigzagSudokuEngine.SIZE,
            ZigzagSudokuEngine.SIZE,
        )
        AuthoringType.ARROW_SUDOKU -> CanonBoard(
            ArrowSudokuAuthoring.canonFromDraft(arrowSudoku),
            ArrowSudokuEngine.SIZE,
            ArrowSudokuEngine.SIZE,
        )
        AuthoringType.FRAMED_SUDOKU -> CanonBoard(
            FramedSudokuAuthoring.canonFromDraft(framedSudoku),
            FramedSudokuEngine.SIZE,
            FramedSudokuEngine.SIZE,
        )
        AuthoringType.DIAGONAL_SUDOKU -> CanonBoard(
            DiagonalSudokuAuthoring.canonFromDraft(diagonalSudoku),
            DiagonalSudokuEngine.SIZE,
            DiagonalSudokuEngine.SIZE,
        )
        AuthoringType.DIFF_ONE_SUDOKU -> CanonBoard(
            DiffOneSudokuAuthoring.canonFromDraft(diffOneSudoku),
            DiffOneSudokuEngine.SIZE,
            DiffOneSudokuEngine.SIZE,
        )
        AuthoringType.CHAIN_SUDOKU ->
            CanonBoard(ChainSudokuAuthoring.canonFromDraft(chainSudoku), chainSudoku.size, chainSudoku.size)
        AuthoringType.CORNER_CHAIN ->
            CanonBoard(CornerChainAuthoring.canonFromDraft(cornerChain), cornerChain.cols, cornerChain.rows)
        AuthoringType.SINKAMINO ->
            CanonBoard(SinkaminoAuthoring.canonFromDraft(sinkamino), sinkamino.cols, sinkamino.rows)
        AuthoringType.BALANCE_LINK ->
            CanonBoard(BalanceLinkAuthoring.canonFromDraft(balanceLink), balanceLink.cols, balanceLink.rows)
        AuthoringType.L_RING ->
            CanonBoard(LRingAuthoring.canonFromDraft(lRing), lRing.cols, lRing.rows)
        AuthoringType.PERFECT_L_RING ->
            CanonBoard(PerfectLRingAuthoring.canonFromDraft(perfectLRing), perfectLRing.cols, perfectLRing.rows)
        AuthoringType.DOUBLE_L_RING ->
            CanonBoard(DoubleLRingAuthoring.canonFromDraft(doubleLRing), doubleLRing.cols, doubleLRing.rows)
        AuthoringType.MANNEQUIN_GATE_2 ->
            CanonBoard(MannequinGate2Authoring.canonFromDraft(mannequinGate2), mannequinGate2.cols, mannequinGate2.rows)
        AuthoringType.HASHI ->
            CanonBoard(HashiAuthoring.canonFromDraft(hashi), hashi.cols, hashi.rows)
        AuthoringType.SKELETON_PUZZLE ->
            CanonBoard(SkeletonPuzzleAuthoring.canonFromDraft(skeletonPuzzle), skeletonPuzzle.cols, skeletonPuzzle.rows)
        AuthoringType.NUMBER_SKELETON ->
            CanonBoard(NumberSkeletonAuthoring.canonFromDraft(numberSkeleton), numberSkeleton.cols, numberSkeleton.rows)
        AuthoringType.BALLOON_BOX ->
            CanonBoard(BalloonBoxAuthoring.canonFromDraft(balloonBox), balloonBox.cols, balloonBox.rows)
        AuthoringType.PENCILS ->
            CanonBoard(PencilsAuthoring.canonFromDraft(pencils), pencils.cols, pencils.rows)
        AuthoringType.CHOCO_BANANA ->
            CanonBoard(ChocoBananaAuthoring.canonFromDraft(chocoBanana), chocoBanana.cols, chocoBanana.rows)
        AuthoringType.HELL_GOLF ->
            CanonBoard(HellGolfAuthoring.canonFromDraft(hellGolf), hellGolf.cols, hellGolf.rows)
        AuthoringType.ZEBRA_ROPE ->
            CanonBoard(ZebraRopeAuthoring.canonFromDraft(zebraRope), zebraRope.cols, zebraRope.rows)
        AuthoringType.WHIMSICAL_KNIGHT -> CanonBoard(
            WhimsicalKnightAuthoring.canonFromDraft(whimsicalKnight),
            whimsicalKnight.cols,
            whimsicalKnight.rows,
        )
        AuthoringType.OMINO_TREE ->
            CanonBoard(OminoTreeAuthoring.canonFromDraft(ominoTree), ominoTree.cols, ominoTree.rows)
        AuthoringType.MINUS_ROOM ->
            CanonBoard(MinusRoomAuthoring.canonFromDraft(minusRoom), minusRoom.cols, minusRoom.rows)
        AuthoringType.TILE_PAINT ->
            CanonBoard(TilePaintAuthoring.canonFromDraft(tilePaint), tilePaint.cols, tilePaint.rows)
        AuthoringType.COUNTRY_ROAD ->
            CanonBoard(CountryRoadAuthoring.canonFromDraft(countryRoad), countryRoad.cols, countryRoad.rows)
        AuthoringType.YAJILIX -> CanonBoard(YajilixAuthoring.canonFromDraft(yajilix), yajilix.cols, yajilix.rows)
        AuthoringType.MELON_PIE -> CanonBoard(MelonPieAuthoring.canonFromDraft(melonPie), melonPie.width, melonPie.height)
        AuthoringType.TETRO_CHAIN_K ->
            CanonBoard(TetroChainKAuthoring.canonFromDraft(tetroChainK), tetroChainK.cols, tetroChainK.rows)
        AuthoringType.CHAIN_BLOCK ->
            CanonBoard(ChainBlockAuthoring.canonFromDraft(chainBlock), chainBlock.cols, chainBlock.rows)
        AuthoringType.KURODOKO ->
            CanonBoard(KurodokoAuthoring.canonFromDraft(kurodoko), kurodoko.cols, kurodoko.rows)
        AuthoringType.SUKORO ->
            CanonBoard(SukoroAuthoring.canonFromDraft(sukoro), sukoro.cols, sukoro.rows)
        AuthoringType.YAJISAN_KAZUSAN ->
            CanonBoard(YajilinAuthoring.canonFromDraft(yajisanKazusan), yajisanKazusan.cols, yajisanKazusan.rows)
        AuthoringType.MIDDLE_LOOP ->
            CanonBoard(MiddleLoopAuthoring.canonFromDraft(middleLoop), middleLoop.cols, middleLoop.rows)
        AuthoringType.DOTCHI_LOOP ->
            CanonBoard(DotchiLoopAuthoring.canonFromDraft(dotchiLoop), dotchiLoop.cols, dotchiLoop.rows)
        AuthoringType.KINKONKAN -> CanonBoard(KinkonkanAuthoring.canonFromDraft(kinkonkan), kinkonkan.cols, kinkonkan.rows)
        AuthoringType.ICEBARN -> CanonBoard(IcebarnAuthoring.canonFromDraft(icebarn), icebarn.cols, icebarn.rows)
        AuthoringType.NIKUZUKE ->
            CanonBoard(NikuzukeAuthoring.canonFromDraft(nikuzuke), nikuzuke.cols, nikuzuke.rows)
        AuthoringType.HEYAMARU ->
            CanonBoard(HeyamaruAuthoring.canonFromDraft(heyamaru), heyamaru.width, heyamaru.height)
        AuthoringType.THREE_WAY_ROAD ->
            CanonBoard(ThreeWayRoadAuthoring.canonFromDraft(threeWayRoad), threeWayRoad.cols, threeWayRoad.rows)
        AuthoringType.DUMBBELL ->
            CanonBoard(DumbbellAuthoring.canonFromDraft(dumbbell), dumbbell.cols, dumbbell.rows)
        AuthoringType.ORE_DANGO ->
            CanonBoard(OreDangoAuthoring.canonFromDraft(oreDango), oreDango.cols, oreDango.rows)
        AuthoringType.DOT_PLATE ->
            CanonBoard(DotPlateAuthoring.canonFromDraft(dotPlate), dotPlate.cols, dotPlate.rows)
        AuthoringType.STARING_ARROWS_2 ->
            CanonBoard(StaringArrows2Authoring.canonFromDraft(staringArrows2), staringArrows2.cols, staringArrows2.rows)
        AuthoringType.FAKE_ARROW ->
            CanonBoard(FakeArrowAuthoring.canonFromDraft(fakeArrow), fakeArrow.cols, fakeArrow.rows)
        AuthoringType.HALF_FULL_PAINT ->
            CanonBoard(HalfFullPaintAuthoring.canonFromDraft(halfFullPaint), halfFullPaint.cols, halfFullPaint.rows)
        AuthoringType.MAJORITY_YAJILIX -> CanonBoard(
            MajorityYajilixAuthoring.canonFromDraft(majorityYajilix),
            majorityYajilix.cols,
            majorityYajilix.rows,
        )
        AuthoringType.PICTURESQUE_MAZE -> CanonBoard(
            PicturesqueMazeAuthoring.canonFromDraft(picturesqueMaze),
            picturesqueMaze.cols,
            picturesqueMaze.rows,
        )
        AuthoringType.IRREGULAR_NONOGRAM -> CanonBoard(
            IrregularNonogramAuthoring.canonFromDraft(irregularNonogram),
            irregularNonogram.cols,
            irregularNonogram.rows,
        )
        AuthoringType.COLOR_NONOGRAM ->
            CanonBoard(ColorNonogramAuthoring.canonFromDraft(colorNonogram), colorNonogram.cols, colorNonogram.rows)
    }

    companion object {
        /** Seed a board of [type] from a canon (a parser result or a stored question's). */
        fun fromCanon(type: AuthoringType, canon: JsonObject): BoardDraft = when (type) {
            AuthoringType.SUDOKU -> BoardDraft(
                userValues = SudokuAuthoring.userValuesFromCanon(canon),
                sudokuDims = SudokuAuthoring.dims(canon),
            )
            AuthoringType.COMBO_SUDOKU -> BoardDraft(comboSudoku = ComboSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.NONOGRAM -> BoardDraft(nonogram = NonogramAuthoring.draftFromCanon(canon))
            AuthoringType.KAKURO -> BoardDraft(kakuro = KakuroAuthoring.draftFromCanon(canon))
            AuthoringType.BLOCK_KAKURO -> BoardDraft(blockKakuro = BlockKakuroAuthoring.draftFromCanon(canon))
            AuthoringType.SLITHERLINK -> BoardDraft(slitherlink = SlitherlinkAuthoring.draftFromCanon(canon))
            AuthoringType.NURIKABE -> BoardDraft(nurikabe = NurikabeAuthoring.draftFromCanon(canon))
            AuthoringType.HEYAWAKE -> BoardDraft(heyawake = HeyawakeAuthoring.draftFromCanon(canon))
            AuthoringType.PICTO_LINK -> BoardDraft(pictoLink = PictoLinkAuthoring.draftFromCanon(canon))
            AuthoringType.YAJILIN -> BoardDraft(yajilin = YajilinAuthoring.draftFromCanon(canon))
            AuthoringType.RIPPLE_EFFECT -> BoardDraft(rippleEffect = RippleEffectAuthoring.draftFromCanon(canon))
            AuthoringType.MASYU -> BoardDraft(masyu = MasyuAuthoring.draftFromCanon(canon))
            AuthoringType.SLALOM -> BoardDraft(slalom = SlalomAuthoring.draftFromCanon(canon))
            AuthoringType.SHAKASHAKA -> BoardDraft(shakashaka = ShakashakaAuthoring.draftFromCanon(canon))
            AuthoringType.AKARI -> BoardDraft(akari = AkariAuthoring.draftFromCanon(canon))
            AuthoringType.NUMBER_LINK -> BoardDraft(numberLink = NumberLinkAuthoring.draftFromCanon(canon))
            AuthoringType.SHIKAKU -> BoardDraft(shikaku = ShikakuAuthoring.draftFromCanon(canon))
            AuthoringType.FILLOMINO -> BoardDraft(fillomino = FillominoAuthoring.draftFromCanon(canon))
            AuthoringType.KURALIN -> BoardDraft(kuralin = KuralinAuthoring.draftFromCanon(canon))
            AuthoringType.NORINORI -> BoardDraft(norinori = NorinoriAuthoring.draftFromCanon(canon))
            AuthoringType.DOUBLE_CHOCO -> BoardDraft(doubleChoco = DoubleChocoAuthoring.draftFromCanon(canon))
            AuthoringType.LITS -> BoardDraft(lits = LitsAuthoring.draftFromCanon(canon))
            AuthoringType.NURIMAZE -> BoardDraft(nurimaze = NurimazeAuthoring.draftFromCanon(canon))
            AuthoringType.HITORI -> BoardDraft(hitori = HitoriAuthoring.draftFromCanon(canon))
            AuthoringType.NURITWIN -> BoardDraft(nuritwin = NuritwinAuthoring.draftFromCanon(canon))
            AuthoringType.TENTAISHOW -> BoardDraft(tentaishow = TentaishowAuthoring.draftFromCanon(canon))
            AuthoringType.UNEQUAL_SUDOKU -> BoardDraft(unequalSudoku = UnequalSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.JOINT_SUDOKU -> BoardDraft(jointSudoku = JointSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.CALC_SUDOKU -> BoardDraft(calcSudoku = CalcSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.ZIGZAG_SUDOKU -> BoardDraft(zigzagSudoku = ZigzagSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.FRAMED_SUDOKU -> BoardDraft(framedSudoku = FramedSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.ARROW_SUDOKU -> BoardDraft(arrowSudoku = ArrowSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.DIAGONAL_SUDOKU -> BoardDraft(diagonalSudoku = DiagonalSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.DIFF_ONE_SUDOKU -> BoardDraft(diffOneSudoku = DiffOneSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.CHAIN_SUDOKU -> BoardDraft(chainSudoku = ChainSudokuAuthoring.draftFromCanon(canon))
            AuthoringType.CORNER_CHAIN -> BoardDraft(cornerChain = CornerChainAuthoring.draftFromCanon(canon))
            AuthoringType.SINKAMINO -> BoardDraft(sinkamino = SinkaminoAuthoring.draftFromCanon(canon))
            AuthoringType.BALANCE_LINK -> BoardDraft(balanceLink = BalanceLinkAuthoring.draftFromCanon(canon))
            AuthoringType.L_RING -> BoardDraft(lRing = LRingAuthoring.draftFromCanon(canon))
            AuthoringType.PERFECT_L_RING -> BoardDraft(perfectLRing = PerfectLRingAuthoring.draftFromCanon(canon))
            AuthoringType.DOUBLE_L_RING -> BoardDraft(doubleLRing = DoubleLRingAuthoring.draftFromCanon(canon))
            AuthoringType.MANNEQUIN_GATE_2 -> BoardDraft(mannequinGate2 = MannequinGate2Authoring.draftFromCanon(canon))
            AuthoringType.HASHI -> BoardDraft(hashi = HashiAuthoring.draftFromCanon(canon))
            AuthoringType.SKELETON_PUZZLE -> BoardDraft(skeletonPuzzle = SkeletonPuzzleAuthoring.draftFromCanon(canon))
            AuthoringType.NUMBER_SKELETON -> BoardDraft(numberSkeleton = NumberSkeletonAuthoring.draftFromCanon(canon))
            AuthoringType.BALLOON_BOX -> BoardDraft(balloonBox = BalloonBoxAuthoring.draftFromCanon(canon))
            AuthoringType.PENCILS -> BoardDraft(pencils = PencilsAuthoring.draftFromCanon(canon))
            AuthoringType.CHOCO_BANANA -> BoardDraft(chocoBanana = ChocoBananaAuthoring.draftFromCanon(canon))
            AuthoringType.HELL_GOLF -> BoardDraft(hellGolf = HellGolfAuthoring.draftFromCanon(canon))
            AuthoringType.ZEBRA_ROPE -> BoardDraft(zebraRope = ZebraRopeAuthoring.draftFromCanon(canon))
            AuthoringType.WHIMSICAL_KNIGHT ->
                BoardDraft(whimsicalKnight = WhimsicalKnightAuthoring.draftFromCanon(canon))
            AuthoringType.OMINO_TREE -> BoardDraft(ominoTree = OminoTreeAuthoring.draftFromCanon(canon))
            AuthoringType.MINUS_ROOM -> BoardDraft(minusRoom = MinusRoomAuthoring.draftFromCanon(canon))
            AuthoringType.TILE_PAINT -> BoardDraft(tilePaint = TilePaintAuthoring.draftFromCanon(canon))
            AuthoringType.COUNTRY_ROAD -> BoardDraft(countryRoad = CountryRoadAuthoring.draftFromCanon(canon))
            AuthoringType.YAJILIX -> BoardDraft(yajilix = YajilixAuthoring.draftFromCanon(canon))
            AuthoringType.MAJORITY_YAJILIX ->
                BoardDraft(majorityYajilix = MajorityYajilixAuthoring.draftFromCanon(canon))
            AuthoringType.HALF_FULL_PAINT -> BoardDraft(halfFullPaint = HalfFullPaintAuthoring.draftFromCanon(canon))
            AuthoringType.MELON_PIE -> BoardDraft(melonPie = MelonPieAuthoring.draftFromCanon(canon))
            AuthoringType.TETRO_CHAIN_K -> BoardDraft(tetroChainK = TetroChainKAuthoring.draftFromCanon(canon))
            AuthoringType.CHAIN_BLOCK -> BoardDraft(chainBlock = ChainBlockAuthoring.draftFromCanon(canon))
            AuthoringType.KURODOKO -> BoardDraft(kurodoko = KurodokoAuthoring.draftFromCanon(canon))
            AuthoringType.SUKORO -> BoardDraft(sukoro = SukoroAuthoring.draftFromCanon(canon))
            AuthoringType.YAJISAN_KAZUSAN -> BoardDraft(yajisanKazusan = YajilinAuthoring.draftFromCanon(canon))
            AuthoringType.MIDDLE_LOOP -> BoardDraft(middleLoop = MiddleLoopAuthoring.draftFromCanon(canon))
            AuthoringType.DOTCHI_LOOP -> BoardDraft(dotchiLoop = DotchiLoopAuthoring.draftFromCanon(canon))
            AuthoringType.KINKONKAN -> BoardDraft(kinkonkan = KinkonkanAuthoring.draftFromCanon(canon))
            AuthoringType.ICEBARN -> BoardDraft(icebarn = IcebarnAuthoring.draftFromCanon(canon))
            AuthoringType.NIKUZUKE -> BoardDraft(nikuzuke = NikuzukeAuthoring.draftFromCanon(canon))
            AuthoringType.HEYAMARU -> BoardDraft(heyamaru = HeyamaruAuthoring.draftFromCanon(canon))
            AuthoringType.THREE_WAY_ROAD -> BoardDraft(threeWayRoad = ThreeWayRoadAuthoring.draftFromCanon(canon))
            AuthoringType.DUMBBELL -> BoardDraft(dumbbell = DumbbellAuthoring.draftFromCanon(canon))
            AuthoringType.ORE_DANGO -> BoardDraft(oreDango = OreDangoAuthoring.draftFromCanon(canon))
            AuthoringType.DOT_PLATE -> BoardDraft(dotPlate = DotPlateAuthoring.draftFromCanon(canon))
            AuthoringType.STARING_ARROWS_2 ->
                BoardDraft(staringArrows2 = StaringArrows2Authoring.draftFromCanon(canon))
            AuthoringType.FAKE_ARROW -> BoardDraft(fakeArrow = FakeArrowAuthoring.draftFromCanon(canon))
            AuthoringType.PICTURESQUE_MAZE ->
                BoardDraft(picturesqueMaze = PicturesqueMazeAuthoring.draftFromCanon(canon))
            AuthoringType.IRREGULAR_NONOGRAM ->
                BoardDraft(irregularNonogram = IrregularNonogramAuthoring.draftFromCanon(canon))
            AuthoringType.COLOR_NONOGRAM -> BoardDraft(colorNonogram = ColorNonogramAuthoring.draftFromCanon(canon))
        }
    }
}

/** A board serialized for the API: its canon JSON and the stored width/height. */
data class CanonBoard(val canon: JsonObject, val width: Int, val height: Int)
