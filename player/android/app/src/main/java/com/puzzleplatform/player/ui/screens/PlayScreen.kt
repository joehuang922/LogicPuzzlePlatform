package com.puzzleplatform.player.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import kotlinx.coroutines.delay
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import com.puzzleplatform.player.puzzle.RelayPlay
import com.puzzleplatform.player.ui.board.LocalRelayCells
import com.puzzleplatform.player.ui.board.RelayCells
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.ui.DIFFICULTY_LABELS
import com.puzzleplatform.player.ui.board.AkariBoard
import com.puzzleplatform.player.ui.board.HitoriBoard
import com.puzzleplatform.player.ui.board.MannequinGate2Board
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.EntryFocus
import com.puzzleplatform.player.ui.board.LocalBoardMaxSide
import com.puzzleplatform.player.ui.board.LocalEntryFocus
import com.puzzleplatform.player.ui.board.DoubleChocoBoard
import com.puzzleplatform.player.ui.board.NikuzukeBoard
import com.puzzleplatform.player.ui.board.HeyamaruBoard
import com.puzzleplatform.player.ui.board.FillominoBoard
import com.puzzleplatform.player.ui.board.FillominoMode
import com.puzzleplatform.player.ui.board.groupGestures
import com.puzzleplatform.player.ui.board.NumberPad
import com.puzzleplatform.player.ui.board.HellGolfBoard
import com.puzzleplatform.player.ui.board.HeyawakeBoard
import com.puzzleplatform.player.ui.board.KakuroBoard
import com.puzzleplatform.player.ui.board.LitsBoard
import com.puzzleplatform.player.ui.board.MasyuBoard
import com.puzzleplatform.player.ui.board.ColorNonogramBoard
import com.puzzleplatform.player.ui.board.ColorNonogramTools
import com.puzzleplatform.player.ui.board.NonogramBoard
import com.puzzleplatform.player.ui.board.NonogramMode
import com.puzzleplatform.player.ui.board.NonogramClueReadout
import com.puzzleplatform.player.ui.board.nonogramCoordinatesDefault
import com.puzzleplatform.player.ui.board.NumberLinkBoard
import com.puzzleplatform.player.ui.board.NurikabeBoard
import com.puzzleplatform.player.ui.board.SinkaminoBoard
import com.puzzleplatform.player.ui.board.BalanceLinkBoard
import com.puzzleplatform.player.ui.board.LRingBoard
import com.puzzleplatform.player.ui.board.HashiBoard
import com.puzzleplatform.player.ui.board.SkeletonPuzzleBoard
import com.puzzleplatform.player.ui.board.NumberSkeletonBoard
import com.puzzleplatform.player.ui.board.BalloonBoxBoard
import com.puzzleplatform.player.ui.board.PencilsBoard
import com.puzzleplatform.player.ui.board.ChocoBananaBoard
import com.puzzleplatform.player.ui.board.PictoLinkBoard
import com.puzzleplatform.player.ui.board.NorinoriBoard
import com.puzzleplatform.player.ui.board.NurimazeBoard
import com.puzzleplatform.player.ui.board.NuritwinBoard
import com.puzzleplatform.player.ui.board.RippleEffectBoard
import com.puzzleplatform.player.ui.board.ShakashakaBoard
import com.puzzleplatform.player.ui.board.ShikakuBoard
import com.puzzleplatform.player.ui.board.SlalomBoard
import com.puzzleplatform.player.ui.board.SlitherlinkBoard
import com.puzzleplatform.player.ui.board.ComboSudokuBoard
import com.puzzleplatform.player.ui.board.SudokuBoard
import com.puzzleplatform.player.ui.board.UnequalSudokuBoard
import com.puzzleplatform.player.ui.board.ZigzagSudokuBoard
import com.puzzleplatform.player.ui.board.ArrowSudokuBoard
import com.puzzleplatform.player.ui.board.FramedSudokuBoard
import com.puzzleplatform.player.ui.board.DiagonalSudokuBoard
import com.puzzleplatform.player.ui.board.DiffOneSudokuBoard
import com.puzzleplatform.player.ui.board.JointSudokuBoard
import com.puzzleplatform.player.ui.board.CalcSudokuBoard
import com.puzzleplatform.player.ui.board.ChainSudokuBoard
import com.puzzleplatform.player.ui.board.TentaishowBoard
import com.puzzleplatform.player.ui.board.YajilinBoard
import com.puzzleplatform.player.ui.board.KuralinBoard
import com.puzzleplatform.player.ui.board.MiddleLoopBoard
import com.puzzleplatform.player.ui.board.DotchiLoopBoard
import com.puzzleplatform.player.ui.board.KinkonkanBoard
import com.puzzleplatform.player.ui.board.IcebarnBoard
import com.puzzleplatform.player.ui.board.CountryRoadBoard
import com.puzzleplatform.player.ui.board.DumbbellBoard
import com.puzzleplatform.player.ui.board.OreDangoBoard
import com.puzzleplatform.player.ui.board.DotPlateBoard
import com.puzzleplatform.player.ui.board.StaringArrows2Board
import com.puzzleplatform.player.ui.board.FakeArrowBoard
import com.puzzleplatform.player.ui.board.YajilixBoard
import com.puzzleplatform.player.ui.board.MajorityYajilixBoard
import com.puzzleplatform.player.ui.board.HalfFullPaintBoard
import com.puzzleplatform.player.ui.board.MelonPieBoard
import com.puzzleplatform.player.ui.board.TetroChainKBoard
import com.puzzleplatform.player.ui.board.ThreeWayRoadBoard
import com.puzzleplatform.player.ui.board.ChainBlockBoard
import com.puzzleplatform.player.ui.board.KurodokoBoard
import com.puzzleplatform.player.ui.board.SUKORO_MARK_KEYS
import com.puzzleplatform.player.ui.board.SukoroBoard
import com.puzzleplatform.player.ui.board.YajisanKazusanBoard
import com.puzzleplatform.player.ui.board.TilePaintBoard
import com.puzzleplatform.player.ui.board.ZebraRopeBoard
import com.puzzleplatform.player.ui.board.PicturesqueMazeBoard
import com.puzzleplatform.player.ui.board.IrregularNonogramBoard
import com.puzzleplatform.player.ui.board.WhimsicalKnightBoard
import com.puzzleplatform.player.ui.board.OminoTreeBoard
import com.puzzleplatform.player.ui.board.MinusRoomBoard
import com.puzzleplatform.player.puzzle.MinusRoomEngine
import com.puzzleplatform.player.puzzle.ChainSudokuEngine
import com.puzzleplatform.player.puzzle.JointSudokuEngine
import com.puzzleplatform.player.puzzle.CalcSudokuEngine
import com.puzzleplatform.player.puzzle.NonogramEngine
import com.puzzleplatform.player.puzzle.NonogramHinter
import com.puzzleplatform.player.puzzle.PuzzleEngines
import com.puzzleplatform.player.puzzle.SudokuEngine
import com.puzzleplatform.player.puzzle.SukoroEngine
import com.puzzleplatform.player.puzzle.SudokuHinter
import com.puzzleplatform.player.ui.formatElapsed

/** True inside the landscape (two-pane) layout, where pieces like the clue readout move to the header pane. */
private val LocalLandscapePlay = compositionLocalOf { false }

/** Narrowest the header pane gets in landscape (two-pane) layout. */
private val LANDSCAPE_HEADER_MIN = 260.dp
/** Scrollable margin kept on each side of the board in landscape. */
private val LANDSCAPE_GUTTER = 24.dp

private class PlayViewModelFactory(
    private val puzzleId: String,
    private val attemptId: String,
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T =
        PlayViewModel(puzzleId, attemptId) as T
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PlayScreen(
    puzzleId: String,
    attemptId: String,
    onBack: () -> Unit,
    onOpenAttempt: (puzzleId: String, attemptId: String) -> Unit,
) {
    val vm: PlayViewModel = viewModel(
        key = "play-$puzzleId-$attemptId",
        factory = remember(puzzleId, attemptId) { PlayViewModelFactory(puzzleId, attemptId) },
    )
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.toast) {
        state.toast?.let {
            snackbarHostState.showSnackbar(it)
            vm.clearToast()
        }
    }

    // Back (the system gesture or the top bar arrow) never silently drops unsaved
    // moves: with any, it asks to save, discard or keep playing.
    val requestBack: () -> Unit = { vm.requestExit(onBack) }
    BackHandler(onBack = requestBack)

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(state.puzzle?.title ?: "Play") },
                navigationIcon = {
                    IconButton(onClick = requestBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
        bottomBar = {
            val selected = state.selectedCell
            if (selected != null) {
                val type = state.puzzle?.puzzleType
                if (type == 14 || type == 25) {
                    // Fillomino room numbers / Ripple Effect cell values: both are
                    // multi-digit, so they get the keypad with a 0 key (the cell shows
                    // the number as it's typed), and no pencil notes.
                    NumberPad(
                        onDigit = vm::enterMultiDigit,
                        onClear = vm::clearSelectedCellRetype,
                        onDismiss = { vm.selectCell(null) },
                    )
                } else {
                    // Only the sudokus (types 1, 2, 29, 52, 53, 64, 65, 67, 72) offer pencil-mark notes; a cell
                    // that already holds a committed answer can't take notes, so disable
                    // the toggle.
                    val notesEnabled = type == 1 || type == 2 || type == 29 || type == 52 || type == 53 || type == 64 || type == 65 || type == 67 || type == 72
                    val cellHasAnswer = (state.userValues[selected] ?: 0) > 0
                    // A sudoku takes digits up to N (an unequal sudoku mini 1-6, a big
                    // sudoku up to 30); above 9 the bar becomes a
                    // pad of 1..N, marking the selected cell's pencil marks in note mode.
                    // Minus Room takes 1..max, the puzzle's own range.
                    val maxDigit = when (type) {
                        1, 29 -> state.puzzle?.let { SudokuEngine.dims(it).size } ?: 9
                        39 -> state.puzzle?.let { MinusRoomEngine.parseBoard(it).max } ?: 9
                        53 -> state.puzzle?.let { ChainSudokuEngine.size(it) } ?: 6
                        64 -> state.puzzle?.let { JointSudokuEngine.size(it) } ?: 7
                        66 -> state.puzzle?.let { CalcSudokuEngine.size(it) } ?: 9
                        74 -> SukoroEngine.MAX
                        else -> 9
                    }
                    val noteMode = state.noteMode && !cellHasAnswer
                    DigitBar(
                        onDigit = vm::enterDigit,
                        onClear = vm::clearCell,
                        onDismiss = { vm.selectCell(null) },
                        noteMode = noteMode,
                        onToggleNoteMode = if (notesEnabled) vm::toggleNoteMode else null,
                        noteModeDisabled = cellHasAnswer,
                        max = maxDigit,
                        extra = if (type == 74) SUKORO_MARK_KEYS else emptyList(),
                        marked = if (noteMode && maxDigit > 9) {
                            (1..maxDigit).filterTo(HashSet()) { state.userValues["n:$selected:$it"] == 1 }
                        } else {
                            emptySet()
                        },
                    )
                }
            }
        },
    ) { padding ->
        when {
            state.loading -> Box(Modifier.padding(padding)) { CircularProgressIndicator() }
            state.error != null -> Box(Modifier.padding(padding)) {
                Text("Error: ${state.error}", color = MaterialTheme.colorScheme.error)
            }
            state.puzzle != null && state.relayLock.isNotEmpty() -> RelayLockedPane(
                lock = state.relayLock,
                titles = state.relayTitles,
                givers = state.relayLock.mapNotNull { state.relay?.puzzles?.get(it.puzzleId) },
                onOpen = { vm.openRelayPuzzle(it, onOpenAttempt) },
                modifier = Modifier.padding(padding),
            )
            state.puzzle != null -> {
                val puzzle = state.puzzle!!
                // Relay play: the carried digits fly in the first time the board opens.
                val arrival = remember(puzzle.id) { Animatable(if (state.relayArriving) 0f else 1f) }
                LaunchedEffect(puzzle.id, state.relayArriving) {
                    if (state.relayArriving && arrival.value < 1f) {
                        delay(300)
                        arrival.animateTo(1f, tween(1600, easing = LinearEasing))
                    }
                }
                val relayCells = if (state.relayCells.isEmpty()) null else RelayCells(state.relayCells, arrival.value)
                // Nonogram row/column coordinates at the thick lines: on by default for
                // big boards; toggled from the Options menu.
                var nonogramCoordinates by remember(puzzle.id) {
                    mutableStateOf(
                        (puzzle.puzzleType == 6 || puzzle.puzzleType == 71) &&
                            NonogramEngine.parseClues(puzzle).let { nonogramCoordinatesDefault(it.rows, it.cols) },
                    )
                }
                // Kinkonkan: every clue's light drawn through the mirrors, from the Options menu.
                var kinkonkanLight by remember(puzzle.id) { mutableStateOf(false) }
                // Icebarn: arrowheads where the line's direction is known, from the Options menu.
                var icebarnDirection by remember(puzzle.id) { mutableStateOf(false) }
                // Nonogram: the clue line tapped on a band, shown whole in a readout under
                // the board (in landscape, at the foot of the header pane, where there's room).
                var nonogramClue by remember(puzzle.id) { mutableStateOf<NonogramHinter.Line?>(null) }
                val clueReadout: @Composable () -> Unit = {
                    nonogramClue?.let { line ->
                        NonogramClueReadout(
                            puzzle = puzzle,
                            userValues = state.userValues,
                            liveValidate = state.liveValidate,
                            line = line,
                            onClose = { nonogramClue = null },
                        )
                    }
                }
                // The play screen is the header (info, timer, actions, progress,
                // undo/redo) and the board. Portrait stacks them in one scroll; landscape
                // (wider than tall) puts the header in a left pane and the board in a
                // right pane sized to the screen height, see the layout at the end.
                val header: @Composable () -> Unit = {
                    // Non-destructive notice when the puzzle was edited server-side
                    // since this attempt started. Progress stays; reload is opt-in.
                    if (state.puzzleEdited) {
                        EditedPuzzleBanner(
                            reloading = state.reloading,
                            onReload = { vm.reloadUpdatedPuzzle(onOpenAttempt) },
                            onDismiss = vm::dismissEditedNotice,
                        )
                    }

                    // Info line, with the collection cover thumbnail (CloudFront) when present.
                    val diff = DIFFICULTY_LABELS[puzzle.difficulty] ?: "${puzzle.difficulty}/5"
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        puzzle.srcCollectionCoverSrc?.let { url ->
                            AsyncImage(
                                model = url,
                                contentDescription = "${puzzle.srcCollectionName ?: "Collection"} cover",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(width = 44.dp, height = 62.dp)
                                    .clip(RoundedCornerShape(4.dp)),
                            )
                        }
                        Column {
                            puzzle.srcCollectionName?.let {
                                Text(it, style = MaterialTheme.typography.bodyMedium)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    "${puzzle.puzzleTypeJpLabel} · $diff" + (puzzle.author?.let { " · by $it" } ?: ""),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.weight(1f, fill = false),
                                )
                                RuleInfoButton(puzzle.puzzleTypeJpLabel, state.typeRule)
                            }
                        }
                    }

                    // Timer + actions
                    // A FlowRow so it wraps in the narrow landscape header pane.
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            formatElapsed(state.elapsedSeconds),
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.align(Alignment.CenterVertically),
                        )
                        OutlinedButton(onClick = vm::save, enabled = !state.saving) {
                            Text(if (state.saving) "Saving…" else "Save")
                        }
                        OutlinedButton(onClick = vm::openLoadDialog) { Text("Load") }
                        // Opt-in display aids live together in one menu rather than as
                        // chips scattered around the board's input controls.
                        PlayOptionsMenu(
                            options = buildList {
                                add(PlayOption("Show errors", state.liveValidate, vm::toggleLiveValidate))
                                if (puzzle.puzzleType == 6 || puzzle.puzzleType == 71) {
                                    add(PlayOption("Coordinates", nonogramCoordinates) { nonogramCoordinates = !nonogramCoordinates })
                                }
                                if (puzzle.puzzleType == 78) {
                                    add(PlayOption("Show light", kinkonkanLight) { kinkonkanLight = !kinkonkanLight })
                                }
                                if (puzzle.puzzleType == 79) {
                                    add(PlayOption("Show direction", icebarnDirection) { icebarnDirection = !icebarnDirection })
                                }
                            },
                            modifier = Modifier.align(Alignment.CenterVertically),
                        )
                    }

                    // Progress bar
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        LinearProgressIndicator(
                            progress = { (state.progress / 100.0).toFloat().coerceIn(0f, 1f) },
                            modifier = Modifier.weight(1f),
                        )
                        Text("%.1f %%".format(state.progress), fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall)
                    }

                    // Reverse (undo/redo) controls, for every puzzle type: they step back
                    // and forth through the last 100 moves and sit above the board, clear
                    // of the frequently-tapped controls below it. A FlowRow so the check
                    // chip wraps below on narrow phones.
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = vm::undo, enabled = state.canUndo) { Text("↶ Undo") }
                        OutlinedButton(onClick = vm::redo, enabled = state.canRedo) { Text("↷ Redo") }
                        // Sits with undo/redo on purpose: with it on, step back until it
                        // reads "On track" to land on the move where a mistake began.
                        // Hidden for types without a stored-solution check.
                        SolutionCheckChip(
                            puzzle = puzzle,
                            userValues = state.userValues,
                            enabled = state.solutionCheck,
                            onToggle = vm::toggleSolutionCheck,
                            modifier = Modifier.align(Alignment.CenterVertically),
                        )
                    }

                    if (LocalLandscapePlay.current && puzzle.puzzleType == 6) clueReadout()
                }

                val board: @Composable () -> Unit = {
                    // Board, dispatched by puzzle type. Every touch gesture in here (a tap
                    // or a whole drag, whatever the board does with it) is one undo step.
                    // While a cell is selected the entry pad covers the bottom of the
                    // screen; the board scrolls that cell into view above it.
                    val entryFocus = state.selectedCell?.let {
                        EntryFocus(it, padding.calculateBottomPadding())
                    }
                    CompositionLocalProvider(LocalEntryFocus provides entryFocus, LocalRelayCells provides relayCells) {
                        Column(
                            Modifier.fillMaxWidth().groupGestures(onStart = vm::beginStroke, onEnd = vm::endStroke),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            when (puzzle.puzzleType) {
                                1 -> {
                                    val h = state.hint
                                    SudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                2 -> {
                                    val h = state.hint
                                    ComboSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                29 -> {
                                    val h = state.hint
                                    UnequalSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                52 -> {
                                    val h = state.hint
                                    ZigzagSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                65 -> {
                                    val h = state.hint
                                    FramedSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                72 -> {
                                    val h = state.hint
                                    ArrowSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                63 -> {
                                    val h = state.hint
                                    DiagonalSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                67 -> {
                                    val h = state.hint
                                    DiffOneSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                64 -> {
                                    val h = state.hint
                                    JointSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                66 -> {
                                    val h = state.hint
                                    CalcSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                53 -> {
                                    val h = state.hint
                                    ChainSudokuBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        hintCell = (h as? HintView.NextCell)?.key,
                                    )
                                    HintControls(hint = h, onRequest = vm::requestHint, onApply = vm::applyHint, onClear = vm::clearHint, onShowCells = {})
                                }
                                // Block Kakuro's canon adds blocks, which KakuroBoard draws.
                                12, 62 -> KakuroBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    selectedCell = state.selectedCell,
                                    onSelectCell = vm::selectCell,
                                )
                                7 -> MasyuBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onSetEdge = vm::setUserValue,
                                )
                                // Shade/mark: a tap on any cell, clues included, cycles it.
                                16 -> ChocoBananaBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                // Drag draws trails, a tap by a grid line toggles an edge, a tap
                                // on a cell picks a head's direction.
                                8 -> PencilsBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                )
                                // Masyu's loop drawing and keys; arrows turn red with Errors on.
                                33 -> LRingBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onSetEdge = vm::setUserValue,
                                )
                                // Shade/mark tap cycle; lines that break a rule turn red with Errors on.
                                43 -> MannequinGate2Board(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onTapCell = vm::tapShadeCell,
                                )
                                // L-Ring plus the corner rule; bad corners get a red dot with Errors on.
                                42 -> LRingBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onSetEdge = vm::setUserValue,
                                    perfect = true,
                                )
                                // Two L-Ring loops that may cross; bad cells and loops turn red with Errors on.
                                68 -> LRingBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onSetEdge = vm::setUserValue,
                                    double = true,
                                )
                                // Drag island to island to cycle a bridge; over-full islands turn red with Errors on.
                                34 -> HashiBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onApplyChanges = vm::putUserValues,
                                )
                                // Tap a slot, pick a fitting word; the word list sits below.
                                35 -> SkeletonPuzzleBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                )
                                // Number Skeleton: the same slot picker, with numbers.
                                69 -> NumberSkeletonBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                )
                                // Balloon Box: drag draws strings; a tap on the dashed line between two
                                // grey cells toggles a balloon wall.
                                70 -> BalloonBoxBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                5 -> SlitherlinkBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Edges are tri-state (0 empty, 1 line, 2 cross); putUserValue
                                    // sets the explicit state and drops the key when it cycles to 0.
                                    onCycleEdge = { key, next -> vm.putUserValue(key, next) },
                                )
                                // Shade/mark puzzles (LITS, Nurikabe, Nuritwin, Nurimaze, ...) all share
                                // tap-to-cycle input: the engine decides what a tap covers (one cell,
                                // a whole room, or nothing for a clue) and tapShadeCell applies it.
                                3 -> NurimazeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                9 -> NuritwinBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                21 -> HeyawakeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                23 -> NorinoriBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                14 -> {
                                    var fillominoMode by remember(puzzle.id) { mutableStateOf(FillominoMode.NUMBER) }
                                    FillominoBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        mode = fillominoMode,
                                        selectedCell = state.selectedCell,
                                        onSelectCell = vm::selectCell,
                                        onSetEdge = vm::setUserValue,
                                    )
                                    // Number / Wall input-mode toggle (one is numbers, the other
                                    // draws room borders). Leaving Number mode drops any cell
                                    // selection so the digit pad hides.
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        FilterChip(
                                            selected = fillominoMode == FillominoMode.NUMBER,
                                            onClick = { fillominoMode = FillominoMode.NUMBER },
                                            label = { Text("Number") },
                                        )
                                        FilterChip(
                                            selected = fillominoMode == FillominoMode.WALL,
                                            onClick = {
                                                fillominoMode = FillominoMode.WALL
                                                vm.selectCell(null)
                                            },
                                            label = { Text("Wall") },
                                        )
                                    }
                                }
                                17 -> NumberLinkBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Edge-based paths keyed "h:r,c"/"v:r,c"; putUserValue writes the
                                    // segment and drops the key when it's erased (0).
                                    onSetEdge = { key, state -> vm.putUserValue(key, state) },
                                )
                                // Number Link's drawing and keys; a tap clears a cell's segments.
                                32 -> BalanceLinkBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onSetEdge = { key, state -> vm.putUserValue(key, state) },
                                )
                                27 -> PictoLinkBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Segments "h:r,c"/"v:r,c" and filled 1-clues "s:r,c" -> 1; a tap
                                    // that clears a path cell's segments lands as one batch.
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                19 -> HellGolfBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onPutValue = vm::putUserValue,
                                )
                                20 -> TentaishowBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Walls keyed "h:r,c"/"v:r,c" -> 1 (web convention); setUserValue
                                    // drops the key when a wall is toggled off.
                                    onSetEdge = vm::setUserValue,
                                )
                                4 -> DoubleChocoBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Borders keyed "h:r,c"/"v:r,c" -> 1 (web convention); setUserValue
                                    // drops the key when a border is toggled off.
                                    onSetEdge = vm::setUserValue,
                                )
                                25 -> RippleEffectBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // The room partition is fixed in the canon, so there's no wall
                                    // mode: tap a non-clue cell to select it, then the DigitBar
                                    // enters a (multi-digit) value keyed "col,row".
                                    selectedCell = state.selectedCell,
                                    onSelectCell = vm::selectCell,
                                )
                                22 -> ShikakuBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Rectangles keyed "rect:r,c" -> encodeWH(w,h); draw/resize/erase
                                    // apply as an atomic batch (a 0 value drops the key), so a resize
                                    // that moves the top-left can retire the old key in one update.
                                    onApplyChanges = vm::putUserValues,
                                )
                                11 -> ShakashakaBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Triangles/marks keyed "col,row" -> 1..5; the board picks the
                                    // next state from the tapped quadrant, putUserValue drops 0.
                                    onPutValue = vm::putUserValue,
                                )
                                24 -> NurikabeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                // Corner chain shares Nurikabe's canon and board; its engine
                                // holds the different rules.
                                30 -> NurikabeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                // Sinkamino's "shaded" state is a placed square.
                                31 -> SinkaminoBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                26 -> HitoriBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                18 -> AkariBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    liveValidate = state.liveValidate,
                                    onTapCell = vm::tapShadeCell,
                                )
                                6 -> {
                                    var nonogramMode by remember(puzzle.id) { mutableStateOf(NonogramMode.FILL) }
                                    val lines = state.hint as? HintView.Lines
                                    NonogramBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        mode = nonogramMode,
                                        hintLines = lines?.step?.focusLines ?: emptyList(),
                                        hintCells = if (lines != null && lines.showCells) {
                                            val cols = NonogramEngine.parseClues(puzzle).cols
                                            lines.step.placements.associate { NonogramHinter.cellKey(it.cell, cols) to it.value }
                                        } else {
                                            emptyMap()
                                        },
                                        onSetCell = vm::setCellState,
                                        showCoordinates = nonogramCoordinates,
                                        selectedClue = nonogramClue,
                                        // Tapping the shown clue again closes it.
                                        onTapClue = { nonogramClue = if (nonogramClue == it) null else it },
                                    )
                                    if (!LocalLandscapePlay.current) clueReadout()
                                    // Fill / cross paint-mode toggle (touch has no right-click), kept
                                    // next to the board where paint-mode switching happens.
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        FilterChip(
                                            selected = nonogramMode == NonogramMode.FILL,
                                            onClick = { nonogramMode = NonogramMode.FILL },
                                            label = { Text("■ Fill") },
                                        )
                                        FilterChip(
                                            selected = nonogramMode == NonogramMode.CROSS,
                                            onClick = { nonogramMode = NonogramMode.CROSS },
                                            label = { Text("✕ Cross") },
                                        )
                                    }
                                    HintControls(
                                        hint = state.hint,
                                        onRequest = vm::requestHint,
                                        onApply = vm::applyHint,
                                        onClear = vm::clearHint,
                                        onShowCells = vm::showHintCells,
                                    )
                                }
                                // Color Nonogram: Nonogram's board with one paint button per color.
                                71 -> {
                                    var tool by remember(puzzle.id) { mutableStateOf(1) }
                                    val lines = state.hint as? HintView.Lines
                                    ColorNonogramBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        liveValidate = state.liveValidate,
                                        tool = tool,
                                        onSetCell = vm::setCellState,
                                        hintLines = lines?.step?.focusLines ?: emptyList(),
                                        hintCells = if (lines?.showCells == true) lines.step.placements else emptyList(),
                                        showCoordinates = nonogramCoordinates,
                                    )
                                    ColorNonogramTools(puzzle = puzzle, tool = tool, onTool = { tool = it })
                                    HintControls(
                                        hint = state.hint,
                                        onRequest = vm::requestHint,
                                        onApply = vm::applyHint,
                                        onClear = vm::clearHint,
                                        onShowCells = vm::showHintCells,
                                    )
                                }
                                15 -> LitsBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                )
                                // Yajilin: a tap shades (shared shade/mark cycle), a drag draws the
                                // loop; a loop step and the marks it clears land as one batch.
                                // Slalom: drag-only trail drawing ("h:r,c"/"v:r,c" -> 1), applied
                                // as batches like Yajilin's loop.
                                10 -> SlalomBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                )
                                13 -> YajilinBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                )
                                // Kuralin: Yajilin's input (tap shades, drag draws the loop), with
                                // live validation outlining circles whose count has failed.
                                28 -> KuralinBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Zebra Rope: the shared shade/mark tap cycle on every cell, ropes and
                                // circles drawn over it, the shaded picture previewed above.
                                36 -> ZebraRopeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Picturesque Maze: one path from the entrance, dragged through
                                // open passages ("h:r,c"/"v:r,c" segments, as Picto Link); a tap
                                // on a path cell cuts the path after it.
                                // Irregular Nonogram: Nonogram's fill / cross painting on an
                                // irregular board ("col,row" -> 1 / 2), no hints yet.
                                45 -> {
                                    var irregularMode by remember(puzzle.id) { mutableStateOf(NonogramMode.FILL) }
                                    IrregularNonogramBoard(
                                        puzzle = puzzle,
                                        userValues = state.userValues,
                                        mode = irregularMode,
                                        onSetCell = vm::setCellState,
                                        liveValidate = state.liveValidate,
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        FilterChip(
                                            selected = irregularMode == NonogramMode.FILL,
                                            onClick = { irregularMode = NonogramMode.FILL },
                                            label = { Text("■ Fill") },
                                        )
                                        FilterChip(
                                            selected = irregularMode == NonogramMode.CROSS,
                                            onClick = { irregularMode = NonogramMode.CROSS },
                                            label = { Text("✕ Cross") },
                                        )
                                    }
                                }
                                44 -> PicturesqueMazeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Whimsical Knight: drag dot to dot (orthogonal or knight's move) to
                                // toggle segments, tap a segment to erase it.
                                37 -> WhimsicalKnightBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                38 -> OminoTreeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // Walls keyed "h:r,c"/"v:r,c" -> 1, as in Double Choco.
                                    onSetEdge = vm::setUserValue,
                                    liveValidate = state.liveValidate,
                                )
                                39 -> MinusRoomBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    // As Ripple Effect: tap a non-given cell, the DigitBar (1..max)
                                    // enters its number keyed "col,row".
                                    selectedCell = state.selectedCell,
                                    onSelectCell = vm::selectCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Tile Paint: the shared shade/mark tap cycle, applied to the whole tile.
                                40 -> TilePaintBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Country Road: drag draws the loop; a tap cycles the cell's mark
                                // (none -> × -> •) through the shared shade/mark cycle.
                                41 -> CountryRoadBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Yajilix: drag draws the loop (never through a clue); a tap cycles an
                                // empty cell's mark (none -> × -> •) through the shared shade/mark cycle.
                                46 -> YajilixBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Chain Block: a tap cycles unset -> shaded -> dot (shared cycle);
                                // clue cells take no input.
                                51 -> ChainBlockBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                73 -> KurodokoBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                75 -> YajisanKazusanBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Middle Loop: drag draws the loop; a tap cycles the cell's mark
                                // (none -> × -> •) through the shared shade/mark cycle.
                                76 -> MiddleLoopBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Dotchi Loop: drag draws the loop; a tap cycles an empty cell's mark
                                // (none -> × -> •) through the shared shade/mark cycle.
                                77 -> DotchiLoopBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Kinkonkan: a tap cycles none -> / -> \ -> • -> none; one on a clue
                                // follows its light.
                                78 -> KinkonkanBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onSetCell = vm::putUserValue,
                                    showLight = kinkonkanLight,
                                    liveValidate = state.liveValidate,
                                )
                                // Icebarn: drag draws the line; a tap cycles a cell's mark (none -> × -> •)
                                // through the shared shade/mark cycle.
                                79 -> IcebarnBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    showDirection = icebarnDirection,
                                    liveValidate = state.liveValidate,
                                )
                                // Sukoro: tap a cell without a given; the DigitBar has 1-4, ○ and ×.
                                74 -> SukoroBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    selectedCell = state.selectedCell,
                                    onSelectCell = vm::selectCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Heyamaru: a tap cycles unset -> ○ -> ◎ -> dot -> unset.
                                55 -> HeyamaruBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onSetCell = vm::putUserValue,
                                    liveValidate = state.liveValidate,
                                )
                                // Nikuzuke: a tap toggles the border on the nearest interior line.
                                54 -> NikuzukeBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onSetEdge = vm::setUserValue,
                                    liveValidate = state.liveValidate,
                                )
                                // Dumbbell: a drag along a row or column places a dumbbell; a tap removes
                                // the one there or toggles the cell's ×.
                                57 -> DumbbellBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Ore Dango: a tap on a circle cycles unset -> black -> dot (shared cycle); empty points take no input.
                                58 -> OreDangoBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Dot Plate: a tap cycles the nearest edge empty -> line -> cross (Slitherlink's
                                // cycle); given lines take no input.
                                59 -> DotPlateBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onCycleEdge = { key, next -> vm.putUserValue(key, next) },
                                    liveValidate = state.liveValidate,
                                )
                                // Fake Arrow: drag draws the loop; a tap cycles the cell through the shared
                                // shade/mark cycle (arrow: white -> black fake -> •; plain cell: × -> •).
                                61 -> FakeArrowBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Staring Arrows 2: drag places a facing pair (or one arrow), a tap dots / clears.
                                60 -> StaringArrows2Board(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onSetValues = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Three-way Road: a tap cycles unset -> shaded -> dot (shared cycle); ▽ cells take no input.
                                56 -> ThreeWayRoadBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Tetro Chain K: a tap cycles unset -> shaded -> dot (shared cycle).
                                50 -> TetroChainKBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Melon Pie: drag point to point draws lines; a tap marks a segment ×.
                                49 -> MelonPieBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                // Half-Full Paint: a tap cycles unset -> shaded -> dot through the
                                // shared shade/mark cycle; picture preview above the board.
                                48 -> HalfFullPaintBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    liveValidate = state.liveValidate,
                                )
                                // Majority Yajilix: Yajilix's board and input.
                                47 -> MajorityYajilixBoard(
                                    puzzle = puzzle,
                                    userValues = state.userValues,
                                    onTapCell = vm::tapShadeCell,
                                    onApplyChanges = vm::putUserValues,
                                    liveValidate = state.liveValidate,
                                )
                                else -> Text("This puzzle type isn't playable in this version yet.")
                            }
                        }
                    }
                }

                BoxWithConstraints(Modifier.fillMaxSize().padding(padding)) {
                    // Size boards from the height without the entry pad: the pad comes
                    // and goes with the selected cell, and a board that resized with it
                    // would reset its zoom on every tap. The pad covers the bottom of the
                    // board instead, and the board scrolls the typed-in cell above it.
                    val fullHeight = maxHeight + padding.calculateBottomPadding()
                    if (maxWidth > fullHeight) {
                        // Landscape: the board pane keeps a gutter beside the board so a
                        // one-finger drag there still scrolls the pane (on drawing boards
                        // a drag on the board itself draws), and the header pane gets
                        // what's left, at least LANDSCAPE_HEADER_MIN wide.
                        val boardPaneWidth = maxOf(maxWidth - LANDSCAPE_HEADER_MIN, maxWidth * 0.5f)
                        val side = minOf(fullHeight - 16.dp, boardPaneWidth - LANDSCAPE_GUTTER * 2)
                        Row(Modifier.fillMaxSize()) {
                          CompositionLocalProvider(LocalLandscapePlay provides true) {
                            Column(
                                Modifier
                                    .weight(1f)
                                    .fillMaxHeight()
                                    .verticalScroll(rememberScrollState())
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) { header() }
                            Column(
                                Modifier
                                    .width(boardPaneWidth)
                                    .fillMaxHeight()
                                    .verticalScroll(rememberScrollState())
                                    .padding(vertical = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CompositionLocalProvider(LocalBoardMaxSide provides side) { board() }
                            }
                          }
                        }
                    } else {
                        Column(
                            Modifier
                                .fillMaxSize()
                                .padding(horizontal = 12.dp)
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            header()
                            CompositionLocalProvider(LocalBoardMaxSide provides fullHeight) { board() }
                        }
                    }
                }
            }
        }
    }

    // Leave with unsaved progress
    if (state.confirmExit) {
        AlertDialog(
            onDismissRequest = vm::dismissExit,
            title = { Text("Leave this puzzle?") },
            text = { Text("You have moves that aren't saved. Save them before leaving?") },
            confirmButton = {
                Column(horizontalAlignment = Alignment.End) {
                    TextButton(onClick = { vm.saveAndExit(onBack) }, enabled = !state.saving) {
                        Text(if (state.saving) "Saving…" else "Save & exit")
                    }
                    TextButton(onClick = { vm.dismissExit(); onBack() }, enabled = !state.saving) {
                        Text("Exit without saving", color = MaterialTheme.colorScheme.error)
                    }
                    TextButton(onClick = vm::dismissExit, enabled = !state.saving) {
                        Text("Keep playing")
                    }
                }
            },
        )
    }

    // Load-snapshot dialog
    val snapshots = state.snapshots
    if (snapshots != null) {
        AlertDialog(
            onDismissRequest = vm::dismissLoadDialog,
            title = { Text("Load Snapshot") },
            text = {
                if (snapshots.isEmpty()) {
                    Text("No snapshots found for this attempt.")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        for (s in snapshots) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { vm.loadSnapshot(s.id) }
                                    .padding(vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text("${(s.progress * 100).toInt()}%")
                                Text(formatElapsed(s.elapsedSeconds))
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = vm::dismissLoadDialog) { Text("Cancel") } },
        )
    }

    // A relay's last question solved: its finale first, then the congrats dialog.
    state.relayDone?.let { group ->
        val relay = state.relay
        RelayCelebration(
            group = group,
            name = RelayPlay.name(group, state.relayTitles),
            puzzles = relay?.puzzles.orEmpty(),
            bonusXp = state.solveXp?.relaysCompleted?.firstOrNull { it.groupId == group.id }?.xp,
            onContinue = vm::finishRelayCelebration,
        )
    }

    // Congratulations dialog
    if (state.showCongrats) {
        AlertDialog(
            onDismissRequest = vm::dismissCongrats,
            title = { Text("Congratulations!") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("You solved the puzzle in ${formatElapsed(state.finalTime)}!")
                    state.completionError?.let {
                        Text("Your solve couldn't be saved: $it", color = MaterialTheme.colorScheme.error)
                        Button(onClick = vm::retryCompletion, enabled = !state.retrying) {
                            Text(if (state.retrying) "Retrying…" else "Retry save")
                        }
                    }
                    for (next in state.relayNext) {
                        RelayNextCard(next, onOpen = { vm.dismissCongrats(); vm.openRelayPuzzle(next.puzzle, onOpenAttempt) })
                    }
                    state.solveXp?.let { SolveXpSection(it) }
                    if (state.newAchievements.isNotEmpty()) {
                        Text("Achievements Unlocked!", fontWeight = FontWeight.Bold)
                        for (a in state.newAchievements) {
                            Text("${a.icon}  ${AchievementFolding.unlockTitle(a.name, a.seriesName, a.tier, a.tierCount)} — ${a.description}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { vm.dismissCongrats(); onBack() }) { Text("Back to Puzzles") }
            },
            dismissButton = {
                TextButton(onClick = vm::dismissCongrats) { Text("Close") }
            },
        )
    }
}

/**
 * Offline Sudoku / Nonogram hint affordance (docs/auto-solve): a "Hint" button, and when
 * a hint is showing, an explanation card with an apply action for placements/reveals
 * (and, for a Nonogram line hint, a "Show cells" step before it). Fully client-side —
 * works in airplane mode.
 */
@Composable
private fun HintControls(
    hint: HintView?,
    onRequest: () -> Unit,
    onApply: () -> Unit,
    onClear: () -> Unit,
    onShowCells: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onRequest) { Text("Hint") }
            if (hint != null) {
                TextButton(onClick = onClear) { Text("Clear hint") }
            }
        }

        if (hint == null) return@Column
        val explanation: String
        val applyLabel: String?
        when (hint) {
            is HintView.NextCell -> {
                explanation = "Next cell: ${hint.label}. Its digit can be worked out from the board as it stands."
                applyLabel = null
            }
            is HintView.Lines -> {
                explanation = hint.step.explanation
                applyLabel = if (hint.step.placements.isNotEmpty()) "Fill them in" else null
            }
            is HintView.Message -> {
                explanation = hint.text
                applyLabel = null
            }
        }
        val canShowCells = hint is HintView.Lines && !hint.showCells && hint.step.placements.isNotEmpty()

        Card(
            Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
        ) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(explanation, style = MaterialTheme.typography.bodyMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (canShowCells) {
                        OutlinedButton(onClick = onShowCells) { Text("Show cells") }
                    }
                    if (applyLabel != null) {
                        Button(onClick = onApply) { Text(applyLabel) }
                    }
                }
            }
        }
    }
}

/**
 * Toggle for the "on track" check (PuzzleEngine.matchesSolution): when on, it reads
 * whether every mark so far agrees with the stored solution, without saying where it
 * doesn't. Hidden when the puzzle has no stored solution to check against.
 */
@Composable
private fun SolutionCheckChip(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    enabled: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val engine = PuzzleEngines.forType(puzzle.puzzleType) ?: return
    // An empty board always agrees with a solution, so null here means "no check".
    if (engine.matchesSolution(puzzle, emptyMap()) == null) return
    // Computed only while the check is on, so an off toggle never peeks at the answer.
    val onTrack = if (enabled) engine.matchesSolution(puzzle, userValues) else null
    FilterChip(
        selected = enabled,
        onClick = onToggle,
        modifier = modifier,
        label = {
            when (onTrack) {
                true -> Text("✓ On track", color = ON_TRACK, fontWeight = FontWeight.Bold)
                false -> Text("✗ Off track", color = OFF_TRACK, fontWeight = FontWeight.Bold)
                null -> Text("Check: Off")
            }
        },
    )
}

private val ON_TRACK = Color(0xFF2E7D32)
private val OFF_TRACK = Color(0xFFC62828)

@Composable
private fun EditedPuzzleBanner(
    reloading: Boolean,
    onReload: () -> Unit,
    onDismiss: () -> Unit,
) {
    Card(
        Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("This puzzle was updated", fontWeight = FontWeight.Bold)
            Text(
                "A newer version is available. Your current progress is kept — you can keep playing it, or start a fresh attempt on the updated puzzle.",
                style = MaterialTheme.typography.bodySmall,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onReload, enabled = !reloading) {
                    Text(if (reloading) "Loading…" else "Reload updated version")
                }
                TextButton(onClick = onDismiss) { Text("Keep playing") }
            }
        }
    }
}

@Composable
private fun Box(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) { content() }
}
