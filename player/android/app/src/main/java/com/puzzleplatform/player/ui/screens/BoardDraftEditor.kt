package com.puzzleplatform.player.ui.screens

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.MajorityYajilixAuthoring
import com.puzzleplatform.player.puzzle.AkariAuthoring
import com.puzzleplatform.player.puzzle.BoardDraft
import com.puzzleplatform.player.puzzle.NonogramRepair
import com.puzzleplatform.player.puzzle.CornerChainAuthoring
import com.puzzleplatform.player.puzzle.FillominoAuthoring
import com.puzzleplatform.player.puzzle.PerfectLRingAuthoring
import com.puzzleplatform.player.puzzle.DoubleLRingAuthoring
import com.puzzleplatform.player.puzzle.HitoriAuthoring
import com.puzzleplatform.player.puzzle.LitsAuthoring
import com.puzzleplatform.player.puzzle.NorinoriAuthoring
import com.puzzleplatform.player.puzzle.NurimazeAuthoring
import com.puzzleplatform.player.puzzle.NuritwinAuthoring
import com.puzzleplatform.player.puzzle.RippleEffectDraft
import com.puzzleplatform.player.puzzle.NumberLinkAuthoring
import com.puzzleplatform.player.puzzle.ShakashakaAuthoring
import com.puzzleplatform.player.puzzle.ShikakuAuthoring
import com.puzzleplatform.player.puzzle.SudokuAuthoring
import com.puzzleplatform.player.ui.board.AkariBoard
import com.puzzleplatform.player.ui.board.BlackCellMiniBoard
import com.puzzleplatform.player.ui.board.ComboSudokuMiniBoard
import com.puzzleplatform.player.ui.board.ClueGridMiniBoard
import com.puzzleplatform.player.ui.board.OminoTreeMiniBoard
import com.puzzleplatform.player.ui.board.MinusRoomMiniBoard
import com.puzzleplatform.player.ui.board.MannequinGate2MiniBoard
import com.puzzleplatform.player.ui.board.CountryRoadMiniBoard
import com.puzzleplatform.player.ui.board.OreDangoMiniBoard
import com.puzzleplatform.player.ui.board.DotPlateMiniBoard
import com.puzzleplatform.player.ui.board.StaringArrows2MiniBoard
import com.puzzleplatform.player.ui.board.FakeArrowMiniBoard
import com.puzzleplatform.player.ui.board.YajilixMiniBoard
import com.puzzleplatform.player.ui.board.HalfFullPaintMiniBoard
import com.puzzleplatform.player.ui.board.MelonPieMiniBoard
import com.puzzleplatform.player.ui.board.PicturesqueMazeMiniBoard
import com.puzzleplatform.player.ui.board.IrregularNonogramMiniBoard
import com.puzzleplatform.player.ui.board.TilePaintMiniBoard
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.DoubleChocoMiniBoard
import com.puzzleplatform.player.ui.board.FillominoBoard
import com.puzzleplatform.player.ui.board.FillominoMode
import com.puzzleplatform.player.ui.board.HeyawakeMiniBoard
import com.puzzleplatform.player.ui.board.HitoriBoard
import com.puzzleplatform.player.ui.board.KakuroMiniBoard
import com.puzzleplatform.player.ui.board.KuralinMiniBoard
import com.puzzleplatform.player.ui.board.MiddleLoopMiniBoard
import com.puzzleplatform.player.ui.board.DotchiLoopMiniBoard
import com.puzzleplatform.player.ui.board.KinkonkanMiniBoard
import com.puzzleplatform.player.ui.board.IcebarnMiniBoard
import com.puzzleplatform.player.ui.board.WhimsicalKnightMiniBoard
import com.puzzleplatform.player.ui.board.ZebraRopeMiniBoard
import com.puzzleplatform.player.ui.board.MasyuMiniBoard
import com.puzzleplatform.player.ui.board.NonogramMiniBoard
import com.puzzleplatform.player.ui.board.NurikabeMiniBoard
import com.puzzleplatform.player.ui.board.ChainBlockMiniBoard
import com.puzzleplatform.player.ui.board.KurodokoMiniBoard
import com.puzzleplatform.player.ui.board.SukoroMiniBoard
import com.puzzleplatform.player.ui.board.NikuzukeMiniBoard
import com.puzzleplatform.player.ui.board.HeyamaruMiniBoard
import com.puzzleplatform.player.ui.board.ThreeWayRoadMiniBoard
import com.puzzleplatform.player.ui.board.SinkaminoMiniBoard
import com.puzzleplatform.player.ui.board.BalanceLinkMiniBoard
import com.puzzleplatform.player.ui.board.LRingMiniBoard
import com.puzzleplatform.player.ui.board.HashiMiniBoard
import com.puzzleplatform.player.ui.board.HellGolfMiniBoard
import com.puzzleplatform.player.ui.board.SkeletonPuzzleMiniBoard
import com.puzzleplatform.player.ui.board.NumberSkeletonMiniBoard
import com.puzzleplatform.player.ui.board.BalloonBoxMiniBoard
import com.puzzleplatform.player.ui.board.PencilsMiniBoard
import com.puzzleplatform.player.ui.board.ChocoBananaBoard
import com.puzzleplatform.player.puzzle.ChocoBananaAuthoring
import com.puzzleplatform.player.ui.board.PictoLinkMiniBoard
import com.puzzleplatform.player.ui.board.RippleEffectMiniBoard
import com.puzzleplatform.player.ui.board.NumberLinkBoard
import com.puzzleplatform.player.ui.board.ShakashakaBoard
import com.puzzleplatform.player.ui.board.ShikakuBoard
import com.puzzleplatform.player.ui.board.SlalomMiniBoard
import com.puzzleplatform.player.ui.board.SlitherlinkMiniBoard
import com.puzzleplatform.player.ui.board.SudokuBoard
import com.puzzleplatform.player.ui.board.SudokuMiniBoard
import com.puzzleplatform.player.ui.board.UnequalSudokuMiniBoard
import com.puzzleplatform.player.ui.board.ZigzagSudokuMiniBoard
import com.puzzleplatform.player.ui.board.ArrowSudokuMiniBoard
import com.puzzleplatform.player.ui.board.FramedSudokuMiniBoard
import com.puzzleplatform.player.ui.board.DiagonalSudokuMiniBoard
import com.puzzleplatform.player.ui.board.DiffOneSudokuMiniBoard
import com.puzzleplatform.player.ui.board.JointSudokuMiniBoard
import com.puzzleplatform.player.ui.board.CalcSudokuMiniBoard
import com.puzzleplatform.player.ui.board.ChainSudokuMiniBoard
import com.puzzleplatform.player.ui.board.TentaishowMiniBoard
import com.puzzleplatform.player.ui.board.YajilinMiniBoard

/**
 * The editor for a [BoardDraft] of [type], shared by the batch review and the question
 * editor: for sudoku the interactive player board (reused verbatim; an all-zero-hints
 * puzzle keeps every cell editable, the givens ride in as userValues) with a digit bar;
 * for combo sudoku [ComboSudokuEditor] (the same, plus moving boards);
 * for nonogram [NonogramClueEditor]; for kakuro [KakuroCellEditor]; for slitherlink
 * [SlitherlinkClueEditor]; for nurikabe [NurikabeClueEditor]; for heyawake
 * [HeyawakeRoomEditor]; for picto link [PictoLinkClueEditor]; for yajilin
 * [YajilinClueEditor]; for ripple effect [RippleEffectRoomEditor]; for masyu
 * [MasyuCircleEditor]; for slalom [SlalomGateEditor]; for shakashaka and akari
 * [BlackCellEditor]; for number link, shikaku and fillomino [ClueGridEditor]; for kuralin
 * [KuralinCircleEditor]; for norinori and LITS [RippleEffectRoomEditor] without numbers
 * and for nurimaze and nuritwin with their symbols / group sizes; for double choco
 * [DoubleChocoCellEditor]; for hitori [ClueGridEditor]; for tentaishow
 * [TentaishowDotEditor]; for hell golf [HellGolfEditor], each on its own player
 * board (whose play input has nothing to write into here, so it's dropped). Each lists
 * its own problems.
 */
@Composable
fun BoardDraftEditor(
    type: AuthoringType,
    board: BoardDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((BoardDraft) -> BoardDraft) -> Unit,
    // Nonogram: lines to tint (see nonogramCheckMarks).
    nonogramMarks: Map<NonogramRepair.LineId, Color> = emptyMap(),
    // Cells to outline as suspected misreads ("col,row"; see DiagnosisState.markedCells).
    markedCells: Set<String> = emptySet(),
) {
    when (type) {
        AuthoringType.SUDOKU -> {
            val reviewPuzzle = remember(board.sudokuDims) { SudokuAuthoring.blankPuzzle(board.sudokuDims) }
            val n = board.sudokuDims.size
            SudokuBoard(
                puzzle = reviewPuzzle,
                userValues = board.userValues,
                liveValidate = true,
                selectedCell = selectedCell,
                onSelectCell = onSelectCell,
            )
            if (selectedCell != null) {
                DigitBar(
                    onDigit = { digit ->
                        if (digit in 1..n) onChange { it.copy(userValues = it.userValues + (selectedCell to digit)) }
                    },
                    onClear = { onChange { it.copy(userValues = it.userValues - selectedCell) } },
                    onDismiss = { onSelectCell(null) },
                    max = n,
                )
            }
        }
        AuthoringType.COMBO_SUDOKU -> ComboSudokuEditor(
            draft = board.comboSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(comboSudoku = t(it.comboSudoku)) } },
        )
        AuthoringType.NONOGRAM -> NonogramClueEditor(
            draft = board.nonogram,
            onChange = { t -> onChange { it.copy(nonogram = t(it.nonogram)) } },
            lineMarks = nonogramMarks,
        )
        AuthoringType.KAKURO -> KakuroCellEditor(
            draft = board.kakuro,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(kakuro = t(it.kakuro)) } },
        )
        AuthoringType.BLOCK_KAKURO -> BlockKakuroEditor(
            draft = board.blockKakuro,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(blockKakuro = t(it.blockKakuro)) } },
        )
        AuthoringType.SLITHERLINK -> SlitherlinkClueEditor(
            draft = board.slitherlink,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(slitherlink = t(it.slitherlink)) } },
        )
        AuthoringType.NURIKABE -> NurikabeClueEditor(
            draft = board.nurikabe,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(nurikabe = t(it.nurikabe)) } },
        )
        AuthoringType.CORNER_CHAIN -> NurikabeClueEditor(
            draft = board.cornerChain,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(cornerChain = t(it.cornerChain)) } },
            problems = CornerChainAuthoring::problems,
            previewPuzzle = CornerChainAuthoring::previewPuzzle,
        )
        AuthoringType.HEYAWAKE -> HeyawakeRoomEditor(
            draft = board.heyawake,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(heyawake = t(it.heyawake)) } },
        )
        AuthoringType.PICTO_LINK -> PictoLinkClueEditor(
            draft = board.pictoLink,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(pictoLink = t(it.pictoLink)) } },
        )
        AuthoringType.YAJILIN -> YajilinClueEditor(
            draft = board.yajilin,
            selectedCell = selectedCell,
            markedCells = markedCells,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(yajilin = t(it.yajilin)) } },
        )
        AuthoringType.RIPPLE_EFFECT -> RippleEffectRoomEditor(
            draft = board.rippleEffect,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(rippleEffect = t(it.rippleEffect)) } },
        )
        AuthoringType.MASYU -> MasyuCircleEditor(
            draft = board.masyu,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(masyu = t(it.masyu)) } },
        )
        AuthoringType.SLALOM -> SlalomGateEditor(
            draft = board.slalom,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(slalom = t(it.slalom)) } },
        )
        AuthoringType.SHAKASHAKA -> BlackCellEditor(
            authoring = ShakashakaAuthoring,
            draft = board.shakashaka,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(shakashaka = t(it.shakashaka)) } },
        ) { puzzle, onTap, selected ->
            ShakashakaBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                onPutValue = { _, _ -> },
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.AKARI -> BlackCellEditor(
            authoring = AkariAuthoring,
            draft = board.akari,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(akari = t(it.akari)) } },
        ) { puzzle, onTap, selected ->
            AkariBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                liveValidate = false,
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.NUMBER_LINK -> ClueGridEditor(
            authoring = NumberLinkAuthoring,
            draft = board.numberLink,
            clueLabel = "Number",
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(numberLink = t(it.numberLink)) } },
        ) { puzzle, onTap, selected ->
            NumberLinkBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                onSetEdge = { _, _ -> },
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.SHIKAKU -> ClueGridEditor(
            authoring = ShikakuAuthoring,
            draft = board.shikaku,
            clueLabel = "Area",
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(shikaku = t(it.shikaku)) } },
        ) { puzzle, onTap, selected ->
            ShikakuBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                onApplyChanges = {},
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.FILLOMINO -> ClueGridEditor(
            authoring = FillominoAuthoring,
            draft = board.fillomino,
            clueLabel = "Number",
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(fillomino = t(it.fillomino)) } },
        ) { puzzle, onTap, selected ->
            FillominoBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                mode = FillominoMode.NUMBER,
                selectedCell = null,
                onSelectCell = {},
                onSetEdge = { _, _ -> },
                onTapCell = onTap,
                outlinedCell = selected,
            )
        }
        AuthoringType.KURALIN -> KuralinCircleEditor(
            draft = board.kuralin,
            onChange = { t -> onChange { it.copy(kuralin = t(it.kuralin)) } },
        )
        AuthoringType.NORINORI -> RippleEffectRoomEditor(
            draft = board.norinori,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(norinori = t(it.norinori)) } },
            formatProblems = NorinoriAuthoring::formatProblems,
            problems = NorinoriAuthoring::problems,
            cellHint = "Tap a cell to edit its walls.",
            cellEditor = null,
        )
        AuthoringType.LITS -> RippleEffectRoomEditor(
            draft = board.lits,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(lits = t(it.lits)) } },
            formatProblems = LitsAuthoring::formatProblems,
            problems = LitsAuthoring::problems,
            cellHint = "Tap a cell to edit its walls.",
            cellEditor = null,
        )
        AuthoringType.NURIMAZE -> {
            val change: ((RippleEffectDraft) -> RippleEffectDraft) -> Unit =
                { t -> onChange { it.copy(nurimaze = t(it.nurimaze)) } }
            RippleEffectRoomEditor(
                draft = board.nurimaze,
                selectedCell = selectedCell,
                onSelectCell = onSelectCell,
                onChange = change,
                formatProblems = NurimazeAuthoring::formatProblems,
                problems = NurimazeAuthoring::problems,
                clueText = NurimazeAuthoring::symbolText,
                cellHint = "Tap a cell to edit its symbol or walls.",
                cellEditor = { d, col, row -> NurimazeSymbolChips(d, col, row, change) },
            )
        }
        AuthoringType.NURITWIN -> {
            val change: ((RippleEffectDraft) -> RippleEffectDraft) -> Unit =
                { t -> onChange { it.copy(nuritwin = t(it.nuritwin)) } }
            RippleEffectRoomEditor(
                draft = board.nuritwin,
                selectedCell = selectedCell,
                onSelectCell = onSelectCell,
                onChange = change,
                formatProblems = NuritwinAuthoring::formatProblems,
                problems = NuritwinAuthoring::problems,
                cellEditor = { d, col, row -> NuritwinClueField(d, col, row, change) },
            )
        }
        AuthoringType.TENTAISHOW -> TentaishowDotEditor(
            draft = board.tentaishow,
            onChange = { t -> onChange { it.copy(tentaishow = t(it.tentaishow)) } },
        )
        AuthoringType.SINKAMINO -> SinkaminoEditor(
            draft = board.sinkamino,
            onChange = { t -> onChange { it.copy(sinkamino = t(it.sinkamino)) } },
        )
        AuthoringType.BALANCE_LINK -> BalanceLinkEditor(
            draft = board.balanceLink,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(balanceLink = t(it.balanceLink)) } },
        )
        AuthoringType.L_RING -> LRingEditor(
            draft = board.lRing,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(lRing = t(it.lRing)) } },
        )
        AuthoringType.PERFECT_L_RING -> LRingEditor(
            draft = board.perfectLRing,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(perfectLRing = t(it.perfectLRing)) } },
            authoring = PerfectLRingAuthoring,
        )
        AuthoringType.DOUBLE_L_RING -> LRingEditor(
            draft = board.doubleLRing,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(doubleLRing = t(it.doubleLRing)) } },
            authoring = DoubleLRingAuthoring,
        )
        AuthoringType.HASHI -> HashiEditor(
            draft = board.hashi,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(hashi = t(it.hashi)) } },
        )
        AuthoringType.SKELETON_PUZZLE -> SkeletonPuzzleEditor(
            draft = board.skeletonPuzzle,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(skeletonPuzzle = t(it.skeletonPuzzle)) } },
        )
        AuthoringType.NUMBER_SKELETON -> NumberSkeletonEditor(
            draft = board.numberSkeleton,
            onChange = { t -> onChange { it.copy(numberSkeleton = t(it.numberSkeleton)) } },
        )
        AuthoringType.BALLOON_BOX -> BalloonBoxEditor(
            draft = board.balloonBox,
            onChange = { t -> onChange { it.copy(balloonBox = t(it.balloonBox)) } },
        )
        AuthoringType.PENCILS -> PencilsEditor(
            draft = board.pencils,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(pencils = t(it.pencils)) } },
        )
        AuthoringType.HELL_GOLF -> HellGolfEditor(
            draft = board.hellGolf,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(hellGolf = t(it.hellGolf)) } },
        )
        AuthoringType.ZEBRA_ROPE -> ZebraRopeEditor(
            draft = board.zebraRope,
            onChange = { t -> onChange { it.copy(zebraRope = t(it.zebraRope)) } },
        )
        AuthoringType.WHIMSICAL_KNIGHT -> WhimsicalKnightEditor(
            draft = board.whimsicalKnight,
            onChange = { t -> onChange { it.copy(whimsicalKnight = t(it.whimsicalKnight)) } },
        )
        AuthoringType.MANNEQUIN_GATE_2 -> MannequinGate2Editor(
            draft = board.mannequinGate2,
            onChange = { t -> onChange { it.copy(mannequinGate2 = t(it.mannequinGate2)) } },
        )
        AuthoringType.OMINO_TREE -> OminoTreeEditor(
            draft = board.ominoTree,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(ominoTree = t(it.ominoTree)) } },
        )
        AuthoringType.MINUS_ROOM -> MinusRoomEditor(
            draft = board.minusRoom,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(minusRoom = t(it.minusRoom)) } },
        )
        AuthoringType.TILE_PAINT -> TilePaintEditor(
            draft = board.tilePaint,
            onChange = { t -> onChange { it.copy(tilePaint = t(it.tilePaint)) } },
        )
        AuthoringType.COUNTRY_ROAD -> CountryRoadEditor(
            draft = board.countryRoad,
            onChange = { t -> onChange { it.copy(countryRoad = t(it.countryRoad)) } },
        )
        AuthoringType.YAJILIX -> YajilixEditor(
            draft = board.yajilix,
            onChange = { t -> onChange { it.copy(yajilix = t(it.yajilix)) } },
        )
        AuthoringType.TETRO_CHAIN_K -> TetroChainKEditor(
            draft = board.tetroChainK,
            onChange = { t -> onChange { it.copy(tetroChainK = t(it.tetroChainK)) } },
        )
        AuthoringType.CHAIN_BLOCK -> ChainBlockEditor(
            draft = board.chainBlock,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(chainBlock = t(it.chainBlock)) } },
        )
        AuthoringType.KURODOKO -> KurodokoEditor(
            draft = board.kurodoko,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(kurodoko = t(it.kurodoko)) } },
        )
        AuthoringType.SUKORO -> SukoroEditor(
            draft = board.sukoro,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(sukoro = t(it.sukoro)) } },
        )
        AuthoringType.YAJISAN_KAZUSAN -> YajisanKazusanEditor(
            draft = board.yajisanKazusan,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(yajisanKazusan = t(it.yajisanKazusan)) } },
        )
        AuthoringType.MIDDLE_LOOP -> MiddleLoopEditor(
            draft = board.middleLoop,
            onChange = { t -> onChange { it.copy(middleLoop = t(it.middleLoop)) } },
        )
        AuthoringType.DOTCHI_LOOP -> DotchiLoopEditor(
            draft = board.dotchiLoop,
            onChange = { t -> onChange { it.copy(dotchiLoop = t(it.dotchiLoop)) } },
        )
        AuthoringType.KINKONKAN -> KinkonkanEditor(
            draft = board.kinkonkan,
            onChange = { t -> onChange { it.copy(kinkonkan = t(it.kinkonkan)) } },
        )
        AuthoringType.ICEBARN -> IcebarnEditor(
            draft = board.icebarn,
            onChange = { t -> onChange { it.copy(icebarn = t(it.icebarn)) } },
        )
        AuthoringType.NIKUZUKE -> NikuzukeEditor(
            draft = board.nikuzuke,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(nikuzuke = t(it.nikuzuke)) } },
        )
        AuthoringType.HEYAMARU -> HeyamaruEditor(
            draft = board.heyamaru,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(heyamaru = t(it.heyamaru)) } },
        )
        AuthoringType.THREE_WAY_ROAD -> ThreeWayRoadEditor(
            draft = board.threeWayRoad,
            onChange = { t -> onChange { it.copy(threeWayRoad = t(it.threeWayRoad)) } },
        )
        AuthoringType.DUMBBELL -> DumbbellEditor(
            draft = board.dumbbell,
            onChange = { t -> onChange { it.copy(dumbbell = t(it.dumbbell)) } },
        )
        AuthoringType.ORE_DANGO -> OreDangoEditor(
            draft = board.oreDango,
            onChange = { t -> onChange { it.copy(oreDango = t(it.oreDango)) } },
        )
        AuthoringType.DOT_PLATE -> DotPlateEditor(
            draft = board.dotPlate,
            onChange = { t -> onChange { it.copy(dotPlate = t(it.dotPlate)) } },
        )
        AuthoringType.STARING_ARROWS_2 -> StaringArrows2Editor(
            draft = board.staringArrows2,
            onChange = { t -> onChange { it.copy(staringArrows2 = t(it.staringArrows2)) } },
        )
        AuthoringType.FAKE_ARROW -> FakeArrowEditor(
            draft = board.fakeArrow,
            onChange = { t -> onChange { it.copy(fakeArrow = t(it.fakeArrow)) } },
        )
        AuthoringType.MELON_PIE -> MelonPieEditor(
            draft = board.melonPie,
            onChange = { t -> onChange { it.copy(melonPie = t(it.melonPie)) } },
        )
        AuthoringType.HALF_FULL_PAINT -> HalfFullPaintEditor(
            draft = board.halfFullPaint,
            onChange = { t -> onChange { it.copy(halfFullPaint = t(it.halfFullPaint)) } },
        )
        // Yajilix's editor without numbers.
        AuthoringType.MAJORITY_YAJILIX -> YajilixEditor(
            draft = board.majorityYajilix,
            onChange = { t -> onChange { it.copy(majorityYajilix = t(it.majorityYajilix)) } },
            authoring = MajorityYajilixAuthoring,
        )
        AuthoringType.PICTURESQUE_MAZE -> PicturesqueMazeEditor(
            draft = board.picturesqueMaze,
            onChange = { t -> onChange { it.copy(picturesqueMaze = t(it.picturesqueMaze)) } },
        )
        AuthoringType.COLOR_NONOGRAM -> ColorNonogramEditor(
            draft = board.colorNonogram,
            onChange = { t -> onChange { it.copy(colorNonogram = t(it.colorNonogram)) } },
        )
        AuthoringType.IRREGULAR_NONOGRAM -> IrregularNonogramEditor(
            draft = board.irregularNonogram,
            onChange = { t -> onChange { it.copy(irregularNonogram = t(it.irregularNonogram)) } },
        )
        AuthoringType.CHOCO_BANANA -> ClueGridEditor(
            authoring = ChocoBananaAuthoring,
            draft = board.chocoBanana,
            clueLabel = "Group size",
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(chocoBanana = t(it.chocoBanana)) } },
        ) { puzzle, onTap, selected ->
            ChocoBananaBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.UNEQUAL_SUDOKU -> UnequalSudokuEditor(
            draft = board.unequalSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(unequalSudoku = t(it.unequalSudoku)) } },
        )
        AuthoringType.JOINT_SUDOKU -> JointSudokuEditor(
            draft = board.jointSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(jointSudoku = t(it.jointSudoku)) } },
        )
        AuthoringType.CALC_SUDOKU -> CalcSudokuEditor(
            draft = board.calcSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(calcSudoku = t(it.calcSudoku)) } },
        )
        AuthoringType.ZIGZAG_SUDOKU -> ZigzagSudokuEditor(
            draft = board.zigzagSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(zigzagSudoku = t(it.zigzagSudoku)) } },
        )
        AuthoringType.ARROW_SUDOKU -> ArrowSudokuEditor(
            draft = board.arrowSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(arrowSudoku = t(it.arrowSudoku)) } },
        )
        AuthoringType.FRAMED_SUDOKU -> FramedSudokuEditor(
            draft = board.framedSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(framedSudoku = t(it.framedSudoku)) } },
        )
        AuthoringType.DIAGONAL_SUDOKU -> DiagonalSudokuEditor(
            draft = board.diagonalSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(diagonalSudoku = t(it.diagonalSudoku)) } },
        )
        AuthoringType.DIFF_ONE_SUDOKU -> DiffOneSudokuEditor(
            draft = board.diffOneSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(diffOneSudoku = t(it.diffOneSudoku)) } },
        )
        AuthoringType.CHAIN_SUDOKU -> ChainSudokuEditor(
            draft = board.chainSudoku,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(chainSudoku = t(it.chainSudoku)) } },
        )
        AuthoringType.HITORI -> ClueGridEditor(
            authoring = HitoriAuthoring,
            draft = board.hitori,
            clueLabel = "Number",
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(hitori = t(it.hitori)) } },
        ) { puzzle, onTap, selected ->
            HitoriBoard(
                puzzle = puzzle,
                userValues = emptyMap(),
                onTapCell = onTap,
                selectedCell = selected,
            )
        }
        AuthoringType.DOUBLE_CHOCO -> DoubleChocoCellEditor(
            draft = board.doubleChoco,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onChange = { t -> onChange { it.copy(doubleChoco = t(it.doubleChoco)) } },
        )
    }
}

/** A thumbnail of a [BoardDraft] of [type]; red-tinted where the type's problem check flags it. */
@Composable
fun BoardDraftMiniBoard(type: AuthoringType, board: BoardDraft, size: Dp) {
    val hasProblems = board.problems(type).isNotEmpty()
    when (type) {
        AuthoringType.SUDOKU -> SudokuMiniBoard(givens = board.userValues, dims = board.sudokuDims, size = size)
        AuthoringType.COMBO_SUDOKU ->
            ComboSudokuMiniBoard(layout = board.comboSudoku.layout, hasProblems = hasProblems, size = size)
        AuthoringType.NONOGRAM -> NonogramMiniBoard(
            rows = board.nonogram.rows,
            cols = board.nonogram.cols,
            hasProblems = hasProblems,
            size = size,
        )
        AuthoringType.COLOR_NONOGRAM -> NonogramMiniBoard(
            rows = board.colorNonogram.rows,
            cols = board.colorNonogram.cols,
            hasProblems = hasProblems,
            size = size,
        )
        AuthoringType.KAKURO -> KakuroMiniBoard(draft = board.kakuro, hasProblems = hasProblems, size = size)
        AuthoringType.BLOCK_KAKURO ->
            KakuroMiniBoard(draft = board.blockKakuro, hasProblems = hasProblems, size = size)
        AuthoringType.SLITHERLINK ->
            SlitherlinkMiniBoard(draft = board.slitherlink, hasProblems = hasProblems, size = size)
        AuthoringType.NURIKABE -> NurikabeMiniBoard(draft = board.nurikabe, hasProblems = hasProblems, size = size)
        AuthoringType.CORNER_CHAIN -> NurikabeMiniBoard(draft = board.cornerChain, hasProblems = hasProblems, size = size)
        AuthoringType.CHAIN_BLOCK -> ChainBlockMiniBoard(draft = board.chainBlock, hasProblems = hasProblems, size = size)
        AuthoringType.KURODOKO -> KurodokoMiniBoard(draft = board.kurodoko, hasProblems = hasProblems, size = size)
        AuthoringType.SUKORO -> SukoroMiniBoard(draft = board.sukoro, hasProblems = hasProblems, size = size)
        AuthoringType.YAJISAN_KAZUSAN ->
            YajilinMiniBoard(draft = board.yajisanKazusan, hasProblems = hasProblems, size = size)
        AuthoringType.MIDDLE_LOOP -> MiddleLoopMiniBoard(draft = board.middleLoop, hasProblems = hasProblems, size = size)
        AuthoringType.DOTCHI_LOOP -> DotchiLoopMiniBoard(draft = board.dotchiLoop, hasProblems = hasProblems, size = size)
        AuthoringType.KINKONKAN -> KinkonkanMiniBoard(draft = board.kinkonkan, hasProblems = hasProblems, size = size)
        AuthoringType.ICEBARN -> IcebarnMiniBoard(draft = board.icebarn, hasProblems = hasProblems, size = size)
        AuthoringType.NIKUZUKE -> NikuzukeMiniBoard(draft = board.nikuzuke, hasProblems = hasProblems, size = size)
        AuthoringType.HEYAMARU -> HeyamaruMiniBoard(draft = board.heyamaru, hasProblems = hasProblems, size = size)
        AuthoringType.THREE_WAY_ROAD ->
            ThreeWayRoadMiniBoard(draft = board.threeWayRoad, hasProblems = hasProblems, size = size)
        AuthoringType.DUMBBELL -> CountryRoadMiniBoard(draft = board.dumbbell, hasProblems = hasProblems, size = size)
        AuthoringType.ORE_DANGO -> OreDangoMiniBoard(draft = board.oreDango, hasProblems = hasProblems, size = size)
        AuthoringType.DOT_PLATE -> DotPlateMiniBoard(draft = board.dotPlate, hasProblems = hasProblems, size = size)
        AuthoringType.STARING_ARROWS_2 ->
            StaringArrows2MiniBoard(draft = board.staringArrows2, hasProblems = hasProblems, size = size)
        AuthoringType.FAKE_ARROW -> FakeArrowMiniBoard(draft = board.fakeArrow, hasProblems = hasProblems, size = size)
        AuthoringType.SINKAMINO -> SinkaminoMiniBoard(draft = board.sinkamino, hasProblems = hasProblems, size = size)
        AuthoringType.BALANCE_LINK -> BalanceLinkMiniBoard(draft = board.balanceLink, hasProblems = hasProblems, size = size)
        AuthoringType.L_RING -> LRingMiniBoard(draft = board.lRing, hasProblems = hasProblems, size = size)
        AuthoringType.PERFECT_L_RING -> LRingMiniBoard(draft = board.perfectLRing, hasProblems = hasProblems, size = size)
        AuthoringType.DOUBLE_L_RING -> LRingMiniBoard(draft = board.doubleLRing, hasProblems = hasProblems, size = size)
        AuthoringType.HASHI -> HashiMiniBoard(draft = board.hashi, hasProblems = hasProblems, size = size)
        AuthoringType.SKELETON_PUZZLE -> SkeletonPuzzleMiniBoard(draft = board.skeletonPuzzle, hasProblems = hasProblems, size = size)
        AuthoringType.NUMBER_SKELETON -> NumberSkeletonMiniBoard(draft = board.numberSkeleton, hasProblems = hasProblems, size = size)
        AuthoringType.BALLOON_BOX -> BalloonBoxMiniBoard(draft = board.balloonBox, hasProblems = hasProblems, size = size)
        AuthoringType.PENCILS -> PencilsMiniBoard(draft = board.pencils, hasProblems = hasProblems, size = size)
        AuthoringType.CHOCO_BANANA ->
            ClueGridMiniBoard(draft = board.chocoBanana, hasProblems = hasProblems, size = size)
        AuthoringType.HELL_GOLF -> HellGolfMiniBoard(draft = board.hellGolf, hasProblems = hasProblems, size = size)
        AuthoringType.ZEBRA_ROPE -> ZebraRopeMiniBoard(draft = board.zebraRope, hasProblems = hasProblems, size = size)
        AuthoringType.WHIMSICAL_KNIGHT ->
            WhimsicalKnightMiniBoard(draft = board.whimsicalKnight, hasProblems = hasProblems, size = size)
        AuthoringType.MANNEQUIN_GATE_2 ->
            MannequinGate2MiniBoard(draft = board.mannequinGate2, hasProblems = hasProblems, size = size)
        AuthoringType.OMINO_TREE -> OminoTreeMiniBoard(draft = board.ominoTree, hasProblems = hasProblems, size = size)
        AuthoringType.MINUS_ROOM -> MinusRoomMiniBoard(draft = board.minusRoom, hasProblems = hasProblems, size = size)
        AuthoringType.TILE_PAINT -> TilePaintMiniBoard(draft = board.tilePaint, hasProblems = hasProblems, size = size)
        AuthoringType.COUNTRY_ROAD -> CountryRoadMiniBoard(draft = board.countryRoad, hasProblems = hasProblems, size = size)
        AuthoringType.YAJILIX -> YajilixMiniBoard(draft = board.yajilix, hasProblems = hasProblems, size = size)
        AuthoringType.TETRO_CHAIN_K -> KuralinMiniBoard(draft = board.tetroChainK, hasProblems = hasProblems, size = size)
        AuthoringType.MELON_PIE -> MelonPieMiniBoard(draft = board.melonPie, hasProblems = hasProblems, size = size)
        AuthoringType.HALF_FULL_PAINT ->
            HalfFullPaintMiniBoard(draft = board.halfFullPaint, hasProblems = hasProblems, size = size)
        AuthoringType.MAJORITY_YAJILIX ->
            YajilixMiniBoard(draft = board.majorityYajilix, hasProblems = hasProblems, size = size)
        AuthoringType.PICTURESQUE_MAZE ->
            PicturesqueMazeMiniBoard(draft = board.picturesqueMaze, hasProblems = hasProblems, size = size)
        AuthoringType.IRREGULAR_NONOGRAM ->
            IrregularNonogramMiniBoard(draft = board.irregularNonogram, hasProblems = hasProblems, size = size)
        AuthoringType.HEYAWAKE -> HeyawakeMiniBoard(draft = board.heyawake, hasProblems = hasProblems, size = size)
        AuthoringType.PICTO_LINK ->
            PictoLinkMiniBoard(draft = board.pictoLink, hasProblems = hasProblems, size = size)
        AuthoringType.YAJILIN -> YajilinMiniBoard(draft = board.yajilin, hasProblems = hasProblems, size = size)
        AuthoringType.RIPPLE_EFFECT ->
            RippleEffectMiniBoard(draft = board.rippleEffect, hasProblems = hasProblems, size = size)
        AuthoringType.MASYU -> MasyuMiniBoard(draft = board.masyu, hasProblems = hasProblems, size = size)
        AuthoringType.SLALOM -> SlalomMiniBoard(draft = board.slalom, hasProblems = hasProblems, size = size)
        AuthoringType.SHAKASHAKA ->
            BlackCellMiniBoard(draft = board.shakashaka, hasProblems = hasProblems, size = size)
        AuthoringType.AKARI -> BlackCellMiniBoard(draft = board.akari, hasProblems = hasProblems, size = size)
        AuthoringType.NUMBER_LINK ->
            ClueGridMiniBoard(draft = board.numberLink, hasProblems = hasProblems, size = size)
        AuthoringType.SHIKAKU -> ClueGridMiniBoard(draft = board.shikaku, hasProblems = hasProblems, size = size)
        AuthoringType.FILLOMINO ->
            ClueGridMiniBoard(draft = board.fillomino, hasProblems = hasProblems, size = size)
        AuthoringType.KURALIN -> KuralinMiniBoard(draft = board.kuralin, hasProblems = hasProblems, size = size)
        AuthoringType.NORINORI ->
            RippleEffectMiniBoard(draft = board.norinori, hasProblems = hasProblems, size = size)
        AuthoringType.DOUBLE_CHOCO ->
            DoubleChocoMiniBoard(draft = board.doubleChoco, hasProblems = hasProblems, size = size)
        AuthoringType.LITS -> RippleEffectMiniBoard(draft = board.lits, hasProblems = hasProblems, size = size)
        AuthoringType.NURIMAZE -> RippleEffectMiniBoard(
            draft = board.nurimaze,
            hasProblems = hasProblems,
            size = size,
            clueText = NurimazeAuthoring::symbolText,
        )
        AuthoringType.HITORI -> ClueGridMiniBoard(draft = board.hitori, hasProblems = hasProblems, size = size)
        AuthoringType.NURITWIN ->
            RippleEffectMiniBoard(draft = board.nuritwin, hasProblems = hasProblems, size = size)
        AuthoringType.TENTAISHOW ->
            TentaishowMiniBoard(draft = board.tentaishow, hasProblems = hasProblems, size = size)
        AuthoringType.UNEQUAL_SUDOKU ->
            UnequalSudokuMiniBoard(draft = board.unequalSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.JOINT_SUDOKU ->
            JointSudokuMiniBoard(draft = board.jointSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.CALC_SUDOKU ->
            CalcSudokuMiniBoard(draft = board.calcSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.ZIGZAG_SUDOKU ->
            ZigzagSudokuMiniBoard(draft = board.zigzagSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.ARROW_SUDOKU ->
            ArrowSudokuMiniBoard(draft = board.arrowSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.FRAMED_SUDOKU ->
            FramedSudokuMiniBoard(draft = board.framedSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.DIAGONAL_SUDOKU ->
            DiagonalSudokuMiniBoard(draft = board.diagonalSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.DIFF_ONE_SUDOKU ->
            DiffOneSudokuMiniBoard(draft = board.diffOneSudoku, hasProblems = hasProblems, size = size)
        AuthoringType.CHAIN_SUDOKU ->
            ChainSudokuMiniBoard(draft = board.chainSudoku, hasProblems = hasProblems, size = size)
    }
}
