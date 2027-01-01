package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.puzzle.RelayPlay
import com.puzzleplatform.player.data.model.RelayGroup
import com.puzzleplatform.player.data.RelayContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.PuzzleRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.AchievementUnlock
import com.puzzleplatform.player.data.model.SolveXp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.SnapshotSummary
import com.puzzleplatform.player.puzzle.ComboSudokuEngine
import com.puzzleplatform.player.puzzle.ComboSudokuHinter
import com.puzzleplatform.player.puzzle.ColorNonogramEngine
import com.puzzleplatform.player.puzzle.ColorNonogramHinter
import com.puzzleplatform.player.puzzle.NonogramEngine
import com.puzzleplatform.player.puzzle.NonogramHinter
import com.puzzleplatform.player.puzzle.PuzzleEngine
import com.puzzleplatform.player.puzzle.PuzzleEngines
import com.puzzleplatform.player.puzzle.ShadeCycle
import com.puzzleplatform.player.puzzle.ShadeMarkEngine
import com.puzzleplatform.player.puzzle.SudokuEngine
import com.puzzleplatform.player.puzzle.SudokuHinter
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuHinter
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine
import com.puzzleplatform.player.puzzle.ArrowSudokuEngine
import com.puzzleplatform.player.puzzle.ArrowSudokuHinter
import com.puzzleplatform.player.puzzle.FramedSudokuEngine
import com.puzzleplatform.player.puzzle.FramedSudokuHinter
import com.puzzleplatform.player.puzzle.DiagonalSudokuEngine
import com.puzzleplatform.player.puzzle.ChainSudokuEngine
import com.puzzleplatform.player.puzzle.ChainSudokuHinter
import com.puzzleplatform.player.puzzle.ZigzagSudokuHinter
import com.puzzleplatform.player.puzzle.DiagonalSudokuHinter
import com.puzzleplatform.player.puzzle.DiffOneSudokuEngine
import com.puzzleplatform.player.puzzle.DiffOneSudokuHinter
import com.puzzleplatform.player.puzzle.JointSudokuEngine
import com.puzzleplatform.player.puzzle.JointSudokuHinter
import com.puzzleplatform.player.puzzle.CalcSudokuEngine
import com.puzzleplatform.player.puzzle.CalcSudokuHinter
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PlayUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val puzzle: Puzzle? = null,
    // The puzzle type's rule text, for the info popup beside the type label. Null or
    // blank until loaded, or when the type has none: the info button is then hidden.
    val typeRule: String? = null,
    val userValues: Map<String, Int> = emptyMap(),
    val selectedCell: String? = null,
    val noteMode: Boolean = false,
    val liveValidate: Boolean = false,
    // "On track" check against the stored solution (PuzzleEngine.matchesSolution).
    // Off by default: it spoils the solve, so the player opts in when hunting a mistake.
    val solutionCheck: Boolean = false,
    val progress: Double = 0.0,
    val elapsedSeconds: Int = 0,
    val saving: Boolean = false,
    val toast: String? = null,
    // Load-previous dialog
    val snapshots: List<SnapshotSummary>? = null,
    // Completion dialog
    val showCongrats: Boolean = false,
    val finalTime: Int = 0,
    val newAchievements: List<AchievementUnlock> = emptyList(),
    /** What the solve earned; null until the push confirms it (or offline). */
    val solveXp: SolveXp? = null,
    val completionError: String? = null,
    val retrying: Boolean = false,
    // Non-destructive notice: the puzzle was edited server-side since this
    // attempt started. Current progress stays playable; reload is opt-in.
    val puzzleEdited: Boolean = false,
    val reloading: Boolean = false,
    // Offline Sudoku / Nonogram hint (docs/auto-solve). Null when none is being shown.
    val hint: HintView? = null,
    // Reverse (undo/redo) history, for every puzzle type. These reflect
    // whether a move can be stepped backward / forward from the current state.
    val canUndo: Boolean = false,
    val canRedo: Boolean = false,
    // Multi-digit number entry (Fillomino room sizes, Ripple Effect values): when true,
    // the next digit starts a new number (replacing the cell) rather than appending to
    // the one already shown. Set when a cell is freshly selected; cleared after the first
    // digit so 1 then 2 -> 12. In state so the number pad can show a typing cursor.
    val freshDigitEntry: Boolean = true,
    // The board as last saved (or restored / loaded / finished). Leaving the play
    // screen while [userValues] differs from it asks the player to save or discard.
    val savedValues: Map<String, Int> = emptyMap(),
    // The leave-with-unsaved-progress dialog is showing.
    val confirmExit: Boolean = false,
    // Relay play (docs/relay/relay.md, Phase 4): the puzzle's relays and progress (null
    // outside a relay), what must be solved first (empty: playable), the marks on its
    // board, whether its carried digits are shown arriving (first look after unlocking).
    val relay: RelayContext? = null,
    val relayLock: List<RelayPlay.Link> = emptyList(),
    val relayCells: List<RelayPlay.Cell> = emptyList(),
    val relayArriving: Boolean = false,
    // After the solve: the questions it opened (with the digits carried there), and the
    // relay it completed (its finale shows before the congrats dialog).
    val relayNext: List<RelayNext> = emptyList(),
    val relayDone: RelayGroup? = null,
) {
    val relayTitles: Map<String, String?>
        get() = relay?.puzzles?.mapValues { it.value.title }.orEmpty()

    /** The board has moves that leaving the screen would lose. */
    val hasUnsavedChanges: Boolean
        get() = puzzle != null && userValues != savedValues
}

/** A relay question a solve opened, and what it carried there ("B = 9"). */
data class RelayNext(val puzzle: Puzzle, val carried: List<RelayPlay.Hop>)

/**
 * A hint surfaced to the player. Mirrors the web client's HintView:
 *  - [NextCell] Sudoku / combo sudoku: the next cell to fill ("col,row" [key], human
 *    [label]), highlighted without its digit,
 *  - [Lines] a Nonogram step: highlight its focus lines; the cells it settles stay hidden
 *    until [Lines.showCells] (a reveal is a one-cell step here),
 *  - [Message] an informational note (e.g. conflicts present, or no step available).
 */
sealed interface HintView {
    data class NextCell(val key: String, val label: String) : HintView
    data class Lines(val step: NonogramHinter.Step, val showCells: Boolean = false) : HintView
    data class Message(val text: String) : HintView
}

class PlayViewModel(
    private val puzzleId: String,
    private val attemptId: String,
    private val repo: PuzzleRepository = ServiceLocator.repository,
) : ViewModel() {

    private val _state = MutableStateFlow(PlayUiState())
    val state: StateFlow<PlayUiState> = _state.asStateFlow()

    private var timerJob: Job? = null
    private var completed = false

    // Reverse (undo/redo) history for every puzzle type: one touch gesture (a tap or a
    // whole drag, grouped by the play screen via [beginStroke]/[endStroke]) is one
    // reverse step, a fresh move drops the redo future, capped at 100 moves. The engine
    // is [MoveHistory] (pure, unit-tested); this ViewModel only feeds it snapshots and
    // mirrors its canUndo/canRedo into UI state.
    private val history = MoveHistory(maxDepth = 100)

    private val engine: PuzzleEngine?
        get() = _state.value.puzzle?.let { PuzzleEngines.forType(it.puzzleType) }

    init { load() }

    private fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val puzzle = repo.getPuzzle(puzzleId)
                // Restore the latest snapshot for this attempt, if any.
                val restored = try {
                    val snapshot = repo.getAttemptSnapshot(attemptId)
                    val eng = PuzzleEngines.forType(puzzle.puzzleType)
                    val values = eng?.restoreUserValues(puzzle, repo.parseAnswer(snapshot.currentAnswer)) ?: emptyMap()
                    values to snapshot.elapsedSeconds
                } catch (_: Exception) {
                    emptyMap<String, Int>() to 0
                }
                val (values, elapsed) = restored
                history.reset()
                val progress = PuzzleEngines.forType(puzzle.puzzleType)?.computeProgress(puzzle, values) ?: 0.0
                val edited = try {
                    repo.isPuzzleEditedSinceAttempt(puzzleId, attemptId)
                } catch (_: Exception) {
                    false
                }
                loadRelay(puzzle)
                _state.update {
                    it.copy(
                        loading = false,
                        puzzle = puzzle,
                        userValues = values,
                        savedValues = values,
                        elapsedSeconds = elapsed,
                        progress = progress,
                        puzzleEdited = edited,
                    )
                }
                startTimer()
                loadTypeRule(puzzle.puzzleType)
                loadMissingSolution(puzzle)
                loadRelayOnline(puzzle)
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.message ?: "Failed to load puzzle") }
            }
        }
    }

    /** Apply the puzzle's relay state from [ctx]: its lock, its board marks, the arrival. */
    private fun applyRelay(puzzle: Puzzle, ctx: RelayContext?) {
        val mine = ctx?.takeIf { c -> c.groups.any { g -> g.members.any { it.puzzleId == puzzle.id } } }
        if (mine == null) {
            _state.update { it.copy(relay = null, relayLock = emptyList(), relayCells = emptyList()) }
            return
        }
        val lock = if (puzzle.id in mine.solved || completed) emptyList() else RelayPlay.lockOf(puzzle.id, mine.groups, mine.solved)
        val cells = RelayPlay.cellsOf(puzzle.id, mine.groups, puzzle.puzzleType, puzzle.canonRepr)
        // Once per puzzle on this device (the preference is taken here, outside update).
        val arriving = lock.isEmpty() && puzzle.id !in mine.solved && cells.any { it.carried } && repo.takeRelayArrival(puzzle.id)
        _state.update { it.copy(relay = mine, relayLock = lock, relayCells = cells, relayArriving = it.relayArriving || arriving) }
    }

    /**
     * Relays come from Room (so locks hold offline); once a session, the server is asked
     * too, so a relay made since Home last listed this collection still applies.
     */
    private suspend fun loadRelay(puzzle: Puzzle) {
        val ctx = try { repo.relayContext(puzzle.srcCollection, online = false) } catch (_: Exception) { null }
        applyRelay(puzzle, ctx)
    }

    private fun loadRelayOnline(puzzle: Puzzle) {
        val collection = puzzle.srcCollection ?: return
        if (!repo.firstRelayAsk(collection)) return
        viewModelScope.launch {
            val ctx = try { repo.relayContext(collection, online = true) } catch (_: Exception) { return@launch }
            if (!completed) applyRelay(puzzle, ctx)
        }
    }

    /** Start a fresh attempt on a relay question and hand its ids to [onReady] to open it. */
    fun openRelayPuzzle(target: Puzzle, onReady: (puzzleId: String, attemptId: String) -> Unit) {
        viewModelScope.launch {
            try {
                val engine = PuzzleEngines.forType(target.puzzleType)
                val initial = engine?.extractAnswer(target, emptyMap()) ?: kotlinx.serialization.json.JsonObject(emptyMap())
                onReady(target.id, repo.createAttempt(target.id, initial).attemptId)
            } catch (e: Exception) {
                _state.update { it.copy(toast = "Couldn't open ${target.title ?: "the question"}: ${e.message}") }
            }
        }
    }

    /** The relay finale is over: on to the usual congrats dialog. */
    fun finishRelayCelebration() = _state.update { it.copy(relayDone = null, showCongrats = true) }

    /**
     * The type's rule from the Room cache first (works offline), then refreshed from the
     * server, so an edited rule shows without waiting for Home to resync the types.
     */
    private fun loadTypeRule(puzzleType: Int) {
        viewModelScope.launch {
            runCatching { repo.getCachedPuzzleTypes() }.getOrNull()
                ?.find { it.id == puzzleType }?.rule
                ?.let { rule -> _state.update { it.copy(typeRule = rule) } }
            runCatching { repo.listPuzzleTypes() }.getOrNull()
                ?.find { it.id == puzzleType }?.rule
                ?.let { rule -> _state.update { it.copy(typeRule = rule) } }
        }
    }

    /** Shows the on-track check once a solution generated after caching has arrived. */
    private fun loadMissingSolution(puzzle: Puzzle) {
        if (puzzle.solutionRepr != null) return
        viewModelScope.launch {
            val solution = runCatching { repo.fetchMissingSolution(puzzle) }.getOrNull() ?: return@launch
            _state.update {
                // A reload may have swapped the board meanwhile.
                if (it.puzzle != puzzle) it else it.copy(puzzle = puzzle.copy(solutionRepr = solution))
            }
        }
    }

    private fun startTimer() {
        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (true) {
                delay(1000)
                _state.update { it.copy(elapsedSeconds = it.elapsedSeconds + 1) }
            }
        }
    }

    fun selectCell(key: String?) {
        // A freshly selected cell starts a new multi-digit number on the next digit.
        _state.update { it.copy(selectedCell = key, freshDigitEntry = true) }
    }

    fun toggleLiveValidate() = _state.update { it.copy(liveValidate = !it.liveValidate) }

    fun toggleSolutionCheck() = _state.update { it.copy(solutionCheck = !it.solutionCheck) }

    fun toggleNoteMode() = _state.update { it.copy(noteMode = !it.noteMode) }

    /**
     * Compute and show the next offline hint for Sudoku (type 1), combo sudoku (type 2),
     * unequal sudoku (type 29), zigzag sudoku (type 52), framed sudoku (type 65), chain sudoku (type 53), diagonal sudoku (type 63), joint sudoku (type 64), diff-1 sudoku (type 67), arrow sudoku (type 72) or Nonogram (type 6). The sudokus highlight the next cell whose digit can be worked
     * out (never the digit); Nonogram points at a line. No-op for types without a hinter.
     */
    fun requestHint() {
        val puzzle = _state.value.puzzle ?: return
        if (puzzle.puzzleType == NonogramEngine.puzzleType) {
            requestNonogramHint(puzzle)
            return
        }
        if (puzzle.puzzleType == ColorNonogramEngine.puzzleType) {
            requestColorNonogramHint(puzzle)
            return
        }
        val engine: PuzzleEngine = when (puzzle.puzzleType) {
            SudokuEngine.puzzleType -> SudokuEngine
            ComboSudokuEngine.puzzleType -> ComboSudokuEngine
            UnequalSudokuEngine.puzzleType -> UnequalSudokuEngine
            ZigzagSudokuEngine.puzzleType -> ZigzagSudokuEngine
            FramedSudokuEngine.puzzleType -> FramedSudokuEngine
            ArrowSudokuEngine.puzzleType -> ArrowSudokuEngine
            DiagonalSudokuEngine.puzzleType -> DiagonalSudokuEngine
            JointSudokuEngine.puzzleType -> JointSudokuEngine
            DiffOneSudokuEngine.puzzleType -> DiffOneSudokuEngine
            CalcSudokuEngine.puzzleType -> CalcSudokuEngine
            ChainSudokuEngine.puzzleType -> ChainSudokuEngine
            else -> return
        }
        val values = _state.value.userValues

        // A contradictory board makes candidate reasoning meaningless; ask the player to
        // fix conflicts first (mirrors the web client's guard).
        val conflicts = when (engine) {
            SudokuEngine -> SudokuEngine.findConflicts(puzzle, values)
            ComboSudokuEngine -> ComboSudokuEngine.findConflicts(puzzle, values)
            ZigzagSudokuEngine -> ZigzagSudokuEngine.findConflicts(puzzle, values)
            FramedSudokuEngine -> FramedSudokuEngine.findConflicts(puzzle, values)
            ArrowSudokuEngine -> ArrowSudokuEngine.findConflicts(puzzle, values)
            DiagonalSudokuEngine -> DiagonalSudokuEngine.findConflicts(puzzle, values)
            JointSudokuEngine -> JointSudokuEngine.findConflicts(puzzle, values)
            DiffOneSudokuEngine -> DiffOneSudokuEngine.findConflicts(puzzle, values)
            CalcSudokuEngine -> CalcSudokuEngine.findConflicts(puzzle, values)
            ChainSudokuEngine -> ChainSudokuEngine.findConflicts(puzzle, values)
            else -> UnequalSudokuEngine.findConflicts(puzzle, values)
        }
        if (conflicts.isNotEmpty()) {
            _state.update {
                it.copy(hint = HintView.Message("Fix the conflicting cells first, then ask for a hint."))
            }
            return
        }

        val next: Pair<String, String>? = when (engine) {
            SudokuEngine -> {
                val n = SudokuEngine.dims(puzzle).size
                SudokuHinter.nextPlacement(puzzle, values)?.placement
                    ?.let { SudokuHinter.cellKey(it.cell, n) to SudokuHinter.cellLabel(it.cell, n) }
            }
            ComboSudokuEngine -> ComboSudokuHinter.nextCell(puzzle, values)
            ZigzagSudokuEngine -> ZigzagSudokuHinter.nextPlacement(puzzle, values)?.placement
                ?.let { SudokuHinter.cellKey(it.cell) to SudokuHinter.cellLabel(it.cell) }
            ArrowSudokuEngine -> ArrowSudokuHinter.nextPlacement(puzzle, values)?.placement
                ?.let { SudokuHinter.cellKey(it.cell) to SudokuHinter.cellLabel(it.cell) }
            FramedSudokuEngine -> FramedSudokuHinter.nextPlacement(puzzle, values)?.placement
                ?.let { SudokuHinter.cellKey(it.cell) to SudokuHinter.cellLabel(it.cell) }
            DiagonalSudokuEngine -> DiagonalSudokuHinter.nextPlacement(puzzle, values)?.placement
                ?.let { SudokuHinter.cellKey(it.cell) to SudokuHinter.cellLabel(it.cell) }
            DiffOneSudokuEngine -> DiffOneSudokuHinter.nextPlacement(puzzle, values)?.placement
                ?.let { SudokuHinter.cellKey(it.cell) to SudokuHinter.cellLabel(it.cell) }
            JointSudokuEngine -> {
                val n = JointSudokuEngine.size(puzzle)
                JointSudokuHinter.nextPlacement(puzzle, values)?.placement
                    ?.let { SudokuHinter.cellKey(it.cell, n) to SudokuHinter.cellLabel(it.cell, n) }
            }
            CalcSudokuEngine -> {
                val n = CalcSudokuEngine.size(puzzle)
                CalcSudokuHinter.nextPlacement(puzzle, values)?.placement
                    ?.let { SudokuHinter.cellKey(it.cell, n) to SudokuHinter.cellLabel(it.cell, n) }
            }
            ChainSudokuEngine -> {
                val n = ChainSudokuEngine.size(puzzle)
                ChainSudokuHinter.nextPlacement(puzzle, values)?.placement
                    ?.let { SudokuHinter.cellKey(it.cell, n) to SudokuHinter.cellLabel(it.cell, n) }
            }
            else -> {
                val n = UnequalSudokuEngine.size(puzzle)
                UnequalSudokuHinter.nextPlacement(puzzle, values)?.placement
                    ?.let { SudokuHinter.cellKey(it.cell, n) to SudokuHinter.cellLabel(it.cell, n) }
            }
        }
        val hint = when {
            next != null -> HintView.NextCell(next.first, next.second)
            engine.isComplete(puzzle, values) -> HintView.Message("The board is already complete.")
            else -> HintView.Message("No hint is available from here.")
        }
        _state.update { it.copy(hint = hint) }
    }

    /**
     * Nonogram: point at the next line whose clue settles something. Hints take the marks
     * as correct, so when the stored solution shows a step builds on a wrong mark, flag
     * the mistake instead of teaching from it.
     */
    private fun requestNonogramHint(puzzle: Puzzle) {
        val values = _state.value.userValues
        val solution = NonogramEngine.parseSolution(puzzle)
        val cols = NonogramEngine.parseClues(puzzle).cols
        showLineHint(
            solved = NonogramEngine.isComplete(puzzle, values),
            nextStep = { NonogramHinter.nextHint(puzzle, values) ?: NonogramHinter.reveal(puzzle, values) },
            solutionMark = solution?.let { grid ->
                { cell -> if (grid[cell / cols][cell % cols] == 1) NonogramEngine.FILLED else NonogramEngine.CROSSED }
            },
        )
    }

    /** Color Nonogram: Nonogram's hints with colors as marks. */
    private fun requestColorNonogramHint(puzzle: Puzzle) {
        val values = _state.value.userValues
        val solution = ColorNonogramEngine.parseSolution(puzzle)
        val cols = ColorNonogramEngine.parseBoard(puzzle).cols
        showLineHint(
            solved = ColorNonogramEngine.isComplete(puzzle, values),
            nextStep = { ColorNonogramHinter.nextHint(puzzle, values) ?: ColorNonogramHinter.reveal(puzzle, values) },
            solutionMark = solution?.let { grid ->
                { cell -> grid[cell / cols][cell % cols].let { if (it == 0) ColorNonogramEngine.CROSSED else it } }
            },
        )
    }

    /** [solutionMark]: the mark each cell has in the stored solution, or null without one. */
    private fun showLineHint(solved: Boolean, nextStep: () -> NonogramHinter.Step?, solutionMark: ((Int) -> Int)?) {
        if (solved) {
            _state.update { it.copy(hint = HintView.Message("The puzzle is already solved.")) }
            return
        }
        val step = nextStep()
        if (step == null) {
            _state.update { it.copy(hint = HintView.Message("No further hints are available for this puzzle.")) }
            return
        }
        val wrong = solutionMark != null && step.placements.any { solutionMark(it.cell) != it.value }
        _state.update {
            it.copy(
                hint = if (wrong) {
                    HintView.Message(
                        "Your marks so far lead to a deduction that doesn't match the solution — one of them " +
                            "is a mistake. Try stepping back with Undo.",
                    )
                } else {
                    HintView.Lines(step)
                },
            )
        }
    }

    /** Nonogram: reveal the cells the shown hint settles, on the board. */
    fun showHintCells() = _state.update { s ->
        val hint = s.hint as? HintView.Lines ?: return@update s
        s.copy(hint = hint.copy(showCells = true))
    }

    /** Commit a hint's placement (a step placement or a reveal) and dismiss the hint. */
    fun applyHint() {
        // Only a (color) nonogram step has cells to commit (a Sudoku hint never shows its digit):
        // every settled cell as one move (one undo step).
        val hint = _state.value.hint as? HintView.Lines ?: return
        // Counts the column clues, whatever a clue holds, so it fits Color Nonogram too.
        val cols = _state.value.puzzle?.let { NonogramEngine.parseClues(it).cols } ?: return
        val next = _state.value.userValues +
            hint.step.placements.associate { NonogramHinter.cellKey(it.cell, cols) to it.value }
        _state.update { it.copy(hint = null) }
        updateValues(next, clearSelection = false)
    }

    fun clearHint() = _state.update { it.copy(hint = null) }

    /** A committed answer sits at "col,row"; a cell with one can't take notes. */
    private fun cellHasAnswer(values: Map<String, Int>, cell: String): Boolean =
        (values[cell] ?: 0) > 0

    fun enterDigit(digit: Int) {
        val cell = _state.value.selectedCell ?: return
        val values = _state.value.userValues
        if (_state.value.noteMode && !cellHasAnswer(values, cell)) {
            // Toggle the pencil mark; keep the cell selected so several can be marked.
            val key = SudokuEngine.noteKey(cell.split(",")[0].toInt(), cell.split(",")[1].toInt(), digit)
            val next = if (values[key] == 1) values - key else values + (key to 1)
            updateValues(next, clearSelection = false)
            return
        }
        // Answer mode: commit the digit and clear that cell's pencil marks.
        val next = (values.filterKeys { !it.startsWith("n:$cell:") }) + (cell to digit)
        updateValues(next, clearSelection = true)
    }

    /**
     * Enter a multi-digit number into the selected cell, shared by Fillomino (room
     * sizes, "c:col,row" keys) and Ripple Effect (cell values, "col,row" keys) — both
     * take values that can exceed 9. The first digit after selecting a cell replaces
     * it; subsequent digits append (tap 1 then 2 -> 12). A leading 0 is ignored (a
     * number can't start with 0), and the value is capped at the grid's cell count — no
     * room or Ripple value can exceed that, so a bigger entry is a typo and dropped.
     */
    fun enterMultiDigit(digit: Int) {
        val puzzle = _state.value.puzzle ?: return
        val cell = _state.value.selectedCell ?: return
        val values = _state.value.userValues
        val current = values[cell] ?: 0
        val next = if (_state.value.freshDigitEntry || current == 0) {
            if (digit == 0) return // can't start a number with 0
            digit
        } else {
            val combined = current * 10 + digit
            if (combined > maxCellValue(puzzle)) return // overshoot -> ignore
            combined
        }
        updateValues(values + (cell to next), clearSelection = false)
        _state.update { it.copy(freshDigitEntry = false) }
    }

    /** Clear the selected cell but keep it selected so the player can retype. */
    fun clearSelectedCellRetype() {
        val cell = _state.value.selectedCell ?: return
        _state.update { it.copy(freshDigitEntry = true) }
        updateValues(_state.value.userValues - cell, clearSelection = false)
    }

    /** Largest enterable value = total cell count (rows * cols) from the canon grid. */
    private fun maxCellValue(puzzle: Puzzle): Int {
        val cells = com.puzzleplatform.player.puzzle.FillominoEngine.parseCells(puzzle)
        val rows = cells.size
        val cols = cells.maxOfOrNull { it.size } ?: 0
        return (rows * cols).coerceAtLeast(1)
    }

    /**
     * Set or clear a single flat userValues entry. Used by loop/edge puzzles
     * (e.g. Masyu) whose input is drag-to-draw rather than tap-to-enter-a-digit:
     * the board decides the exact key ("h:r,c" / "v:r,c") and whether it's on.
     */
    fun setUserValue(key: String, on: Boolean) {
        val values = _state.value.userValues
        val next = if (on) values + (key to 1) else values - key
        if (next == values) return
        updateValues(next, clearSelection = false)
    }

    /**
     * Set an arbitrary flat userValues entry to an explicit integer, removing the key
     * when [value] is 0. Used by puzzles whose input isn't a "col,row" digit or a
     * boolean edge — e.g. Hell Golf, which stores each trail stop as
     * "t:<ball>:<step>" -> an encoded cell (always > 0).
     */
    fun putUserValue(key: String, value: Int) {
        val values = _state.value.userValues
        val next = if (value == 0) values - key else values + (key to value)
        if (next == values) return
        updateValues(next, clearSelection = false)
    }

    /**
     * Apply a batch of "col,row" -> state changes atomically, removing any key whose
     * state is 0. Used by room-level puzzles (e.g. Nurimaze) where one tap sets every
     * cell of a room at once: a single update keeps progress/completion recompute O(1)
     * per tap and avoids transient part-painted rooms.
     */
    fun putUserValues(changes: Map<String, Int>) {
        if (changes.isEmpty()) return
        val values = _state.value.userValues
        val next = values.toMutableMap()
        for ((key, state) in changes) {
            if (state == 0) next.remove(key) else next[key] = state
        }
        if (next == values) return
        updateValues(next, clearSelection = false)
    }

    /**
     * A tap on a shade/mark puzzle's cell (any [ShadeMarkEngine]: LITS, Nurikabe,
     * Nuritwin, Nurimaze, ...): cycle the tapped cell's group empty -> shaded -> marked ->
     * empty per [ShadeCycle.tap], applied as one atomic update. Reads the live userValues
     * here rather than taking them from the caller, so a tap never acts on a stale map.
     */
    fun tapShadeCell(col: Int, row: Int) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine as? ShadeMarkEngine ?: return
        putUserValues(ShadeCycle.tap(eng, puzzle, _state.value.userValues, col, row))
    }

    /**
     * Set a "col,row" cell to an explicit state, removing the key when [state] is 0.
     * Used by multi-state paint puzzles (e.g. Nonogram: 1 = filled, 2 = crossed) whose
     * input is drag-to-paint rather than digit entry.
     */
    fun setCellState(col: Int, row: Int, state: Int) {
        val key = "$col,$row"
        val values = _state.value.userValues
        val next = if (state == 0) values - key else values + (key to state)
        if (next == values) return
        updateValues(next, clearSelection = false)
    }

    fun clearCell() {
        val cell = _state.value.selectedCell ?: return
        val values = _state.value.userValues
        if (_state.value.noteMode && !cellHasAnswer(values, cell)) {
            updateValues(values.filterKeys { !it.startsWith("n:$cell:") }, clearSelection = false)
            return
        }
        updateValues(values - cell, clearSelection = true)
    }

    private fun updateValues(newValues: Map<String, Int>, clearSelection: Boolean) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine
        // Record a reverse snapshot before mutating (drag mutations collapse into one
        // step inside MoveHistory via the stroke hooks).
        history.record(_state.value.userValues)
        val progress = eng?.computeProgress(puzzle, newValues) ?: 0.0
        _state.update {
            it.copy(
                userValues = newValues,
                progress = progress,
                selectedCell = if (clearSelection) null else it.selectedCell,
                // The board moved on; a previously-shown hint may no longer apply.
                hint = null,
                canUndo = history.canUndo,
                canRedo = history.canRedo,
            )
        }
        // Auto-complete on a full, valid solution (mirrors the web boards' onComplete).
        if (!completed && eng != null && eng.isComplete(puzzle, newValues)) {
            handleComplete()
        }
    }

    /**
     * Mark the start of a touch gesture (the play screen calls these around every tap or
     * drag on the board) so all the changes it makes collapse into a single reverse step;
     * [endStroke] closes the group. Input outside the board (the digit bar, a hint's
     * Apply) records one step per change.
     */
    fun beginStroke() = history.beginStroke(_state.value.userValues)

    fun endStroke() = history.endStroke()

    /** Step one move backward: restore the last pre-move snapshot, saving the current one for redo. */
    fun undo() {
        val prev = history.undo(_state.value.userValues) ?: return
        applyHistorySnapshot(prev)
    }

    /** Step one move forward: re-apply a snapshot that was undone, saving the current one for undo. */
    fun redo() {
        val next = history.redo(_state.value.userValues) ?: return
        applyHistorySnapshot(next)
    }

    /**
     * Restore a history snapshot without touching the stacks (undo/redo already moved
     * the entry across). A reversed-into state may itself be the solution, so completion
     * is still checked — mirroring [updateValues].
     */
    private fun applyHistorySnapshot(values: Map<String, Int>) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine
        val progress = eng?.computeProgress(puzzle, values) ?: 0.0
        _state.update {
            it.copy(
                userValues = values,
                progress = progress,
                hint = null,
                canUndo = history.canUndo,
                canRedo = history.canRedo,
            )
        }
        if (!completed && eng != null && eng.isComplete(puzzle, values)) {
            handleComplete()
        }
    }

    fun save() {
        saveSnapshot(onSaved = null)
    }

    /**
     * Save a snapshot of the current board. [onSaved] runs after a successful save
     * (the leave dialog's "Save & exit"); on failure the player stays on the board.
     */
    private fun saveSnapshot(onSaved: (() -> Unit)?) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine ?: return
        if (_state.value.saving) return
        val values = _state.value.userValues
        _state.update { it.copy(saving = true) }
        viewModelScope.launch {
            try {
                repo.saveSnapshot(
                    attemptId = attemptId,
                    currentAnswer = eng.extractAnswer(puzzle, values),
                    progress = _state.value.progress / 100.0,
                    elapsedSeconds = _state.value.elapsedSeconds,
                )
                _state.update { it.copy(saving = false, savedValues = values, toast = "Progress saved.") }
                onSaved?.invoke()
            } catch (e: Exception) {
                _state.update { it.copy(saving = false, confirmExit = false, toast = "Save failed: ${e.message}") }
            }
        }
    }

    /**
     * Back was requested (system back gesture or the top bar arrow). Leaves at once
     * when nothing would be lost; otherwise asks first, so a stray swipe can't throw
     * away an unsaved solve.
     */
    fun requestExit(leave: () -> Unit) {
        if (_state.value.hasUnsavedChanges) {
            _state.update { it.copy(confirmExit = true) }
        } else {
            leave()
        }
    }

    fun dismissExit() = _state.update { it.copy(confirmExit = false) }

    /** Leave-dialog "Save & exit": save, then leave once the save succeeded. */
    fun saveAndExit(leave: () -> Unit) {
        saveSnapshot(onSaved = {
            _state.update { it.copy(confirmExit = false) }
            leave()
        })
    }

    fun clearToast() = _state.update { it.copy(toast = null) }

    fun openLoadDialog() {
        viewModelScope.launch {
            try {
                val snaps = repo.listSnapshots(attemptId)
                _state.update { it.copy(snapshots = snaps) }
            } catch (e: Exception) {
                _state.update { it.copy(toast = "Failed to list snapshots: ${e.message}") }
            }
        }
    }

    fun dismissLoadDialog() = _state.update { it.copy(snapshots = null) }

    fun loadSnapshot(snapshotId: String) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine ?: return
        viewModelScope.launch {
            try {
                val snap = repo.getSnapshotById(attemptId, snapshotId)
                val values = eng.restoreUserValues(puzzle, repo.parseAnswer(snap.currentAnswer))
                completed = false
                history.reset()
                _state.update {
                    it.copy(
                        userValues = values,
                        savedValues = values,
                        elapsedSeconds = snap.elapsedSeconds,
                        progress = eng.computeProgress(puzzle, values),
                        snapshots = null,
                        selectedCell = null,
                        showCongrats = false,
                        hint = null,
                        canUndo = false,
                        canRedo = false,
                    )
                }
                startTimer()
            } catch (e: Exception) {
                _state.update { it.copy(toast = "Load failed: ${e.message}") }
            }
        }
    }

    private fun handleComplete() {
        if (completed) return
        completed = true
        timerJob?.cancel()
        val finalTime = _state.value.elapsedSeconds
        // A relay question: what the solve opened, and whether it completed a relay
        // (its finale then comes first).
        val puzzle = _state.value.puzzle
        val relay = _state.value.relay
        var next = emptyList<RelayNext>()
        var done: RelayGroup? = null
        var solvedNow = relay?.solved.orEmpty()
        if (puzzle != null && relay != null) {
            solvedNow = relay.solved + puzzle.id
            next = RelayPlay.takersOf(puzzle.id, relay.groups).mapNotNull { t ->
                val taker = relay.puzzles[t.puzzleId] ?: return@mapNotNull null
                if (t.puzzleId in solvedNow || RelayPlay.lockOf(t.puzzleId, relay.groups, solvedNow).isNotEmpty()) return@mapNotNull null
                val cells = RelayPlay.cellsOf(t.puzzleId, relay.groups, taker.puzzleType, taker.canonRepr)
                RelayNext(taker, t.labels.map { label -> RelayPlay.Hop(label, cells.firstOrNull { it.carried && it.label == label }?.digit) })
            }
            done = RelayPlay.completedBy(puzzle.id, relay.groups, relay.solved).firstOrNull()
        }
        // The finished board is persisted right away (with a retry in the congrats
        // dialog), so leaving afterwards loses nothing.
        _state.update {
            it.copy(
                finalTime = finalTime,
                showCongrats = done == null,
                savedValues = it.userValues,
                relay = it.relay?.copy(solved = solvedNow),
                relayNext = next,
                relayDone = done,
            )
        }
        persistCompletion(finalTime)
    }

    private fun persistCompletion(finalTime: Int) {
        val puzzle = _state.value.puzzle ?: return
        val eng = engine ?: return
        viewModelScope.launch {
            try {
                val result = repo.saveSnapshot(
                    attemptId = attemptId,
                    currentAnswer = eng.extractAnswer(puzzle, _state.value.userValues),
                    progress = _state.value.progress / 100.0,
                    elapsedSeconds = finalTime,
                    finished = true,
                )
                _state.update {
                    it.copy(newAchievements = result.newAchievements, solveXp = result.xp ?: it.solveXp, completionError = null)
                }
            } catch (e: Exception) {
                _state.update { it.copy(completionError = e.message ?: "Save failed") }
            }
        }
    }

    fun retryCompletion() {
        _state.update { it.copy(retrying = true) }
        viewModelScope.launch {
            persistCompletion(_state.value.finalTime)
            _state.update { it.copy(retrying = false) }
        }
    }

    fun dismissCongrats() = _state.update { it.copy(showCongrats = false) }

    /** Dismiss the edited-puzzle notice; the current attempt stays as-is. */
    fun dismissEditedNotice() = _state.update { it.copy(puzzleEdited = false) }

    /**
     * Opt-in reload: start a fresh attempt on the updated puzzle and hand its
     * ids back via [onReady] so the caller can navigate. The old attempt and its
     * progress are never touched.
     */
    fun reloadUpdatedPuzzle(onReady: (puzzleId: String, attemptId: String) -> Unit) {
        val puzzle = _state.value.puzzle ?: return
        _state.update { it.copy(reloading = true) }
        viewModelScope.launch {
            try {
                val engine = PuzzleEngines.forType(puzzle.puzzleType)
                val initial = engine?.extractAnswer(puzzle, emptyMap()) ?: kotlinx.serialization.json.JsonObject(emptyMap())
                val result = repo.createAttempt(puzzle.id, initial)
                _state.update { it.copy(reloading = false, puzzleEdited = false) }
                onReady(puzzle.id, result.attemptId)
            } catch (e: Exception) {
                _state.update { it.copy(reloading = false, toast = "Reload failed: ${e.message}") }
            }
        }
    }

    override fun onCleared() {
        timerJob?.cancel()
        super.onCleared()
    }
}
