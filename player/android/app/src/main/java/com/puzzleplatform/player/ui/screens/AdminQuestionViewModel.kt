package com.puzzleplatform.player.ui.screens

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.CreatePuzzleRequest
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.BatchRules
import com.puzzleplatform.player.puzzle.BoardDraft
import com.puzzleplatform.player.puzzle.ItemStatus
import com.puzzleplatform.player.puzzle.NonogramRepair
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

/**
 * One tile in the batch: an image and everything derived from it. The parsed grid
 * rides in [board], whose field for the batch's [AuthoringType] is the live one (a
 * sudoku's givens in its `userValues`, a nonogram's clue lists in its `nonogram`, ...).
 * Metadata is per-item except the shared source collection and the default difficulty
 * (a null [difficulty] inherits the batch default).
 */
data class BatchItem(
    val id: String,
    val uri: Uri,
    val status: ItemStatus = ItemStatus.PENDING,
    val board: BoardDraft = BoardDraft(),
    val title: String = "",
    val author: String = "",
    val difficulty: Int? = null,
    val special: Boolean = false,
    val createdId: String? = null,
    val error: String? = null,
    // The create was rejected only because the solver timed out; the review screen
    // offers an override.
    val gateTimedOut: Boolean = false,
    // The admin overrode that timeout: the next create sends allowUnverified (skips the
    // solver gate). Cleared by a grid edit, so changed clues get checked again.
    val allowUnverified: Boolean = false,
    // Nonogram: the parse self-check (misread clues found and fixed by line logic, see
    // [NonogramRepair]). Fixes it found are already applied to [board].
    val nonogramCheck: NonogramRepair.Check? = null,
    // After the gate proved the board unsolvable: the parser's suspects for the misread
    // clue (see [DiagnosisState]). Dropped by any edit.
    val diagnosis: DiagnosisState? = null,
)

/** What the type's misread check finds wrong with this tile's grid (see [BoardDraft.problems]). */
fun BatchItem.problems(type: AuthoringType): List<String> = board.problems(type)

/** The un-overridable part of [problems] (see [BoardDraft.formatProblems]). */
fun BatchItem.formatProblems(type: AuthoringType): List<String> = board.formatProblems(type)

data class AdminQuestionUiState(
    // What every tile in the batch is parsed and created as.
    val type: AuthoringType = AuthoringType.SUDOKU,
    val items: List<BatchItem> = emptyList(),
    val parserConfigured: Boolean = true,
    // True while any tile is parsing (drives the "Parse all" spinner).
    val parsing: Boolean = false,
    // Upload the photos at their original size instead of shrinking them to 2000px:
    // the admin's call for a giant board whose cells would get too few pixels.
    val originalSize: Boolean = false,
    val creating: Boolean = false,
    // Shared across the batch.
    val defaultDifficulty: Int = 3,
    val collections: List<Collection> = emptyList(),
    val srcCollectionId: Int? = null,
    // The tile whose review sheet is open, and the selected cell within it.
    val reviewItemId: String? = null,
    val selectedCell: String? = null,
) {
    /** Tiles that the next "Create all valid" press would send. */
    val eligibleCount: Int
        get() = items.count { isEligible(it) }

    /** Parsed, uncreated red tiles that "Create all valid" skips. */
    val skippedCount: Int
        get() = items.count {
            it.status == ItemStatus.PARSED && it.createdId == null && it.problems(type).isNotEmpty()
        }

    // Not while the nonogram check runs: it may be about to fix a misread clue.
    fun isEligible(item: BatchItem): Boolean =
        BatchRules.isEligibleToCreate(item.status, item.createdId, item.problems(type).isNotEmpty()) &&
            item.nonogramCheck !is NonogramRepair.Check.Running

    fun canCreateAnyway(item: BatchItem): Boolean = BatchRules.canCreateAnyway(
        item.status,
        item.createdId,
        hasProblems = item.problems(type).isNotEmpty(),
        hasFormatProblems = item.formatProblems(type).isNotEmpty(),
    )

    val createdCount: Int get() = items.count { it.status == ItemStatus.CREATED }
    val failedCount: Int
        get() = items.count { it.status == ItemStatus.PARSE_FAILED || it.status == ItemStatus.CREATE_FAILED }

    /** The open tile, if any. */
    val reviewItem: BatchItem? get() = items.firstOrNull { it.id == reviewItemId }
}

class AdminQuestionViewModel(
    private val repo: AdminRepository = ServiceLocator.adminRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(
        AdminQuestionUiState(parserConfigured = repo.parserConfigured)
    )
    val state: StateFlow<AdminQuestionUiState> = _state.asStateFlow()

    init {
        // Collection picker options: the cached names at once, then the server's list.
        // Silent on failure (puzzles can still be created / saved without one).
        viewModelScope.launch {
            repo.pickerCollections().collect { collections ->
                _state.update { it.copy(collections = collections) }
            }
        }
    }

    /** Replace an item in the list by id, leaving the rest untouched. */
    private fun updateItem(id: String, transform: (BatchItem) -> BatchItem) {
        _state.update { s ->
            s.copy(items = s.items.map { if (it.id == id) transform(it) else it })
        }
    }

    /** A fresh pick resets the whole batch (ids are index-based and stable per pick). */
    fun setImages(uris: List<Uri>) {
        cancelChecks()
        val items = uris.mapIndexed { index, uri -> BatchItem(id = "item-$index", uri = uri) }
        _state.update {
            it.copy(items = items, reviewItemId = null, selectedCell = null)
        }
    }

    /**
     * Switch the batch's puzzle type. Parsed grids are type-specific, so every tile
     * goes back to un-parsed (the picked images are kept). Ignored mid-parse/create.
     */
    fun setType(type: AuthoringType) {
        val s = _state.value
        if (type == s.type || s.parsing || s.creating) return
        cancelChecks()
        _state.update {
            it.copy(
                type = type,
                items = it.items.map { item -> BatchItem(id = item.id, uri = item.uri) },
                reviewItemId = null,
                selectedCell = null,
            )
        }
    }

    /**
     * Parse every not-yet-parsed tile concurrently, capped at [PARSE_CONCURRENCY] so a
     * big batch doesn't open a dozen slow (cold-start) parser calls at once. Tiles flip
     * to PARSED (grid seeded) or PARSE_FAILED individually as each lands, so the grid
     * fills in live. Re-runnable: it only touches PENDING / PARSE_FAILED tiles.
     */
    fun parse() {
        val s = _state.value
        if (s.parsing || !s.parserConfigured) return
        val targets = s.items.filter {
            it.status == ItemStatus.PENDING || it.status == ItemStatus.PARSE_FAILED
        }
        if (targets.isEmpty()) return

        // The batch collection's difficulty scale, for pages that print a level but no maximum.
        val scale = s.collections.firstOrNull { it.id == s.srcCollectionId }?.effectiveDifficultyScale
        _state.update { it.copy(parsing = true) }
        viewModelScope.launch {
            val gate = Semaphore(PARSE_CONCURRENCY)
            try {
                coroutineScope {
                    for (item in targets) {
                        launch {
                            gate.withPermit { parseOne(item.id, item.uri, s.type, scale, s.originalSize) }
                        }
                    }
                }
            } finally {
                _state.update { it.copy(parsing = false) }
            }
        }
    }

    private suspend fun parseOne(
        id: String,
        uri: Uri,
        type: AuthoringType,
        difficultyScale: Int?,
        originalSize: Boolean,
    ) {
        updateItem(id) { it.copy(status = ItemStatus.PARSING, error = null) }
        try {
            val res = repo.parseImage(uri, type.puzzleType, difficultyScale, originalSize)
            val canon = res.canon
            updateItem(id) {
                it.copy(
                    board = BoardDraft.fromCanon(type, canon),
                    status = ItemStatus.PARSED,
                    error = null,
                    // Pre-fill from the scan, but never overwrite what the admin typed.
                    title = it.title.ifBlank { res.metadata?.title.orEmpty() },
                    author = it.author.ifBlank { res.metadata?.author.orEmpty() },
                    // Unread (null) keeps inheriting the batch default.
                    difficulty = it.difficulty ?: res.metadata?.difficulty?.takeIf { d -> d in 1..5 },
                    nonogramCheck = null,
                )
            }
            if (type == AuthoringType.NONOGRAM) startNonogramCheck(id)
        } catch (e: Exception) {
            updateItem(id) { it.copy(status = ItemStatus.PARSE_FAILED, error = repo.serverMessage(e)) }
        }
    }

    // --- Review sheet ---

    fun openReview(id: String) = _state.update { it.copy(reviewItemId = id, selectedCell = null) }
    fun closeReview() = _state.update { it.copy(reviewItemId = null, selectedCell = null) }
    fun selectCell(key: String?) = _state.update { it.copy(selectedCell = key) }

    /**
     * Apply a grid edit (see the type's `*Authoring`) to tile [id], re-arming a
     * previously create-failed tile (see BatchRules.afterEdit).
     */
    fun editBoard(id: String, transform: (BoardDraft) -> BoardDraft) {
        // An edit mid-check makes its findings stale: stop it.
        if (_state.value.items.firstOrNull { it.id == id }?.nonogramCheck is NonogramRepair.Check.Running) {
            checkJobs.remove(id)?.cancel()
            updateItem(id) { it.copy(nonogramCheck = null) }
        }
        editItem(id) { it.copy(board = transform(it.board)) }
    }

    // --- Nonogram parse self-check ---

    private val checkJobs = mutableMapOf<String, Job>()

    private fun cancelChecks() {
        checkJobs.values.forEach { it.cancel() }
        checkJobs.clear()
        diagnoseJobs.values.forEach { it.cancel() }
        diagnoseJobs.clear()
    }

    /**
     * Run [NonogramRepair] on tile [id]'s clues off the main thread (a big board takes
     * seconds on a phone) and apply what it settles on, unless the clues were edited
     * or the puzzle created meanwhile.
     */
    private fun startNonogramCheck(id: String) {
        val draft = _state.value.items.firstOrNull { it.id == id }?.board?.nonogram ?: return
        checkJobs.remove(id)?.cancel()
        updateItem(id) { it.copy(nonogramCheck = NonogramRepair.Check.Running()) }
        checkJobs[id] = viewModelScope.launch {
            val (fixed, check) = withContext(Dispatchers.Default) {
                var lastProgress = 0L
                try {
                    NonogramRepair.check(
                        draft,
                        onProgress = { what ->
                            val now = System.currentTimeMillis()
                            if (now - lastProgress > PROGRESS_INTERVAL_MS) {
                                lastProgress = now
                                updateItem(id) {
                                    if (it.nonogramCheck is NonogramRepair.Check.Running)
                                        it.copy(nonogramCheck = NonogramRepair.Check.Running(what))
                                    else it
                                }
                            }
                        },
                        checkCancelled = { ensureActive() },
                    )
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    draft to NonogramRepair.Check.Failed(e.message ?: e.toString())
                }
            }
            updateItem(id) {
                if (it.board.nonogram != draft || it.createdId != null) it.copy(nonogramCheck = null)
                else it.copy(board = it.board.copy(nonogram = fixed), nonogramCheck = check)
            }
            checkJobs.remove(id)
        }
    }

    /** Put back the line a check fix changed; drop the fix from the report. */
    fun undoNonogramFix(id: String, fix: NonogramRepair.Fix) = editItem(id) { item ->
        val check = item.nonogramCheck as? NonogramRepair.Check.Fixed
        val rest = check?.fixes?.filterNot { it.id == fix.id }.orEmpty()
        item.copy(
            board = item.board.copy(nonogram = NonogramRepair.setLine(item.board.nonogram, fix.id, fix.from)),
            nonogramCheck = if (check != null && rest.isNotEmpty()) check.copy(fixes = rest) else null,
        )
    }

    /**
     * Apply a candidate fix the check offered, then check again: it may be one half
     * of a pair, and checking again finds the rest.
     */
    fun applyNonogramFix(id: String, fix: NonogramRepair.Fix) {
        editItem(id) {
            it.copy(
                board = it.board.copy(nonogram = NonogramRepair.setLine(it.board.nonogram, fix.id, fix.to)),
                nonogramCheck = null,
            )
        }
        startNonogramCheck(id)
    }

    /** Check tile [id]'s clues again (after hand edits). */
    fun recheckNonogram(id: String) = startNonogramCheck(id)

    private fun editItem(id: String, transform: (BatchItem) -> BatchItem) {
        updateItem(id) {
            transform(it).copy(
                status = BatchRules.afterEdit(it.status),
                error = if (it.status == ItemStatus.CREATE_FAILED) null else it.error,
                allowUnverified = false,
                diagnosis = null,
            )
        }
    }

    // --- Misread-clue diagnosis (after a "no solution" rejection) ---

    private val diagnoseJobs = mutableMapOf<String, Job>()

    /**
     * Ask the parser which clue of tile [id]'s rejected [canon] was misread. Its answer is
     * dropped if the board was edited (or re-sent) meanwhile.
     */
    private fun startDiagnosis(id: String, type: AuthoringType, canon: JsonObject, board: BoardDraft) {
        if (!repo.parserConfigured) return
        diagnoseJobs.remove(id)?.cancel()
        updateItem(id) { it.copy(diagnosis = DiagnosisState.Running) }
        diagnoseJobs[id] = viewModelScope.launch {
            val result: DiagnosisState? = try {
                repo.diagnose(type.puzzleType, canon)?.let { DiagnosisState.Done(it) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                DiagnosisState.Failed(repo.serverMessage(e))
            }
            updateItem(id) {
                if (it.board != board || it.status != ItemStatus.CREATE_FAILED) it else it.copy(diagnosis = result)
            }
            diagnoseJobs.remove(id)
        }
    }

    fun setItemTitle(id: String, v: String) = updateItem(id) { it.copy(title = v) }
    fun setItemAuthor(id: String, v: String) = updateItem(id) { it.copy(author = v) }
    fun setItemDifficulty(id: String, v: Int?) = updateItem(id) { it.copy(difficulty = v) }
    fun setItemSpecial(id: String, v: Boolean) = updateItem(id) { it.copy(special = v) }

    /** Drop a tile from the batch entirely. Closes the review if it was the open one. */
    fun removeItem(id: String) {
        checkJobs.remove(id)?.cancel()
        _state.update { s ->
            s.copy(
                items = s.items.filterNot { it.id == id },
                reviewItemId = if (s.reviewItemId == id) null else s.reviewItemId,
                selectedCell = if (s.reviewItemId == id) null else s.selectedCell,
            )
        }
    }

    // --- Shared metadata ---

    fun setDefaultDifficulty(v: Int) = _state.update { it.copy(defaultDifficulty = v) }
    fun setSrcCollection(id: Int?) = _state.update { it.copy(srcCollectionId = id) }
    fun setOriginalSize(v: Boolean) = _state.update { it.copy(originalSize = v) }

    /**
     * Create every eligible tile (parsed, not already created, not red). Each is
     * POSTed on its own through the server's solver gate; a tile flips to CREATED (with
     * its id) or CREATE_FAILED (with the gate's message). Already-created tiles are
     * skipped, so the button can be pressed again after fixing the failures and sends
     * only the remainder. Sequential — the gate is a fast JSON call and ordered updates
     * keep the grid legible.
     */
    fun createAllValid() {
        val s = _state.value
        if (s.creating) return
        val targets = s.items.filter(s::isEligible)
        if (targets.isEmpty()) return

        _state.update { it.copy(creating = true) }
        viewModelScope.launch {
            try {
                for (item in targets) createItem(s, item, allowUnverified = item.allowUnverified)
            } finally {
                _state.update { it.copy(creating = false) }
            }
        }
    }

    /**
     * Create one red tile that "Create all valid" skipped, because the admin judged its
     * problems a false alarm. Not offered for format problems. The server's checks (and
     * solver gate, where the type has one) still run.
     */
    fun createAnyway(itemId: String) {
        val s = _state.value
        if (s.creating) return
        val item = s.items.firstOrNull { it.id == itemId } ?: return
        if (!s.canCreateAnyway(item)) return

        _state.update { it.copy(creating = true) }
        viewModelScope.launch {
            try {
                createItem(s, item, allowUnverified = item.allowUnverified)
            } finally {
                _state.update { it.copy(creating = false) }
            }
        }
    }

    /**
     * Dismiss a rejection that was only the solver timing out. Nothing is sent: the tile
     * goes back to PARSED (eligible again), and "Create all valid" then POSTs it with
     * allowUnverified, so the server skips the gate and stores it as "unknown" (it stays
     * in the flagged review list).
     */
    fun overrideGate(itemId: String) = updateItem(itemId) {
        if (it.status != ItemStatus.CREATE_FAILED || !it.gateTimedOut) it
        else it.copy(status = ItemStatus.PARSED, error = null, gateTimedOut = false, allowUnverified = true)
    }

    /**
     * POST one tile through the gate; it flips to CREATED or CREATE_FAILED. A grid with
     * format problems is refused here without a request, whatever path got it here.
     */
    private suspend fun createItem(s: AdminQuestionUiState, item: BatchItem, allowUnverified: Boolean) {
        diagnoseJobs.remove(item.id)?.cancel()
        updateItem(item.id) {
            it.copy(status = ItemStatus.CREATING, error = null, gateTimedOut = false, diagnosis = null)
        }
        var sent: JsonObject? = null
        try {
            item.formatProblems(s.type).firstOrNull()?.let { error("Fix the grid first: $it") }
            val (canon, width, height) = item.board.toCanon(s.type)
            sent = canon
            val id = repo.createPuzzle(
                CreatePuzzleRequest(
                    puzzleType = s.type.puzzleType,
                    difficulty = BatchRules.resolveDifficulty(item.difficulty, s.defaultDifficulty),
                    canonRepr = canon,
                    title = item.title.trim().ifBlank { null },
                    author = item.author.trim().ifBlank { null },
                    width = width,
                    height = height,
                    srcCollection = s.srcCollectionId,
                    special = if (item.special) true else null,
                    allowUnverified = if (allowUnverified) true else null,
                )
            )
            updateItem(item.id) {
                it.copy(status = ItemStatus.CREATED, createdId = id, error = null)
            }
        } catch (e: Exception) {
            val err = repo.serverError(e)
            updateItem(item.id) {
                it.copy(
                    status = ItemStatus.CREATE_FAILED,
                    error = err.message,
                    gateTimedOut = err.isGateTimeout,
                )
            }
            if (err.isGateNone && sent != null) startDiagnosis(item.id, s.type, sent, item.board)
        }
    }

    private companion object {
        /** Max concurrent parser calls — a cold parse is slow, so cap the fan-out. */
        const val PARSE_CONCURRENCY = 3

        /** Least time between progress updates of a running nonogram check. */
        const val PROGRESS_INTERVAL_MS = 300L
    }
}
