package com.puzzleplatform.player.ui.screens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.DEFAULT_COLLECTION_ID
import com.puzzleplatform.player.data.model.PuzzleFieldsPatch
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import retrofit2.HttpException

data class AdminBrowseUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val collections: List<Collection> = emptyList(),
    // The expanded collection and its questions.
    val expandedId: Int? = null,
    val puzzles: List<Puzzle> = emptyList(),
    val loadingPuzzles: Boolean = false,
    val puzzlesError: String? = null,
    // A cached list is on screen while the server's is fetched.
    val refreshing: Boolean = false,
    val refreshingPuzzles: Boolean = false,
    // The server couldn't be reached; the lists shown are the device's saved copy.
    val refreshFailed: Boolean = false,
    // Multi-select in the open collection (long-press a question to start).
    val selected: Set<String> = emptySet(),
    // The bulk action in flight ("Updating", "Moving", "Deleting"), and the last one's outcome.
    val bulkBusy: String? = null,
    val bulkMessage: String? = null,
    val bulkFailed: Boolean = false,
) {
    val selecting: Boolean get() = selected.isNotEmpty()
}

/**
 * The Admin collection browser, the Android counterpart of the web admin's
 * CollectionBrowser: every collection (plus the uncollected default one), expandable
 * to its questions, each of which opens the question editor. Local-first: the lists
 * cached in Room paint at once, then the server's lists (what's live, including
 * questions on collections not downloaded) replace them.
 */
class AdminBrowseViewModel(
    private val repo: AdminRepository = ServiceLocator.adminRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(AdminBrowseUiState())
    val state: StateFlow<AdminBrowseUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        _state.update { it.copy(error = null, refreshFailed = false) }
        viewModelScope.launch {
            if (_state.value.collections.isEmpty()) {
                val cached = repo.cachedBrowsableCollections()
                if (cached.isNotEmpty()) _state.update { it.copy(loading = false, collections = cached) }
            }
            _state.update { it.copy(refreshing = true) }
            try {
                val collections = repo.listBrowsableCollections()
                _state.update { it.copy(loading = false, refreshing = false, collections = collections) }
            } catch (e: Exception) {
                _state.update {
                    if (it.collections.isNotEmpty()) it.copy(refreshing = false, refreshFailed = true)
                    else it.copy(loading = false, refreshing = false, error = repo.serverMessage(e))
                }
            }
        }
    }

    /**
     * Re-read the collection counts and the open collection's questions — on returning
     * from the editor, so a save or delete shows at once. Quiet: the lists stay up.
     */
    fun refresh() {
        if (_state.value.loading) return
        load()
        _state.value.expandedId?.let { loadPuzzles(it, quiet = true) }
    }

    fun toggle(collectionId: Int) {
        if (_state.value.expandedId == collectionId) {
            _state.update {
                it.copy(expandedId = null, puzzles = emptyList(), puzzlesError = null, refreshingPuzzles = false, selected = emptySet(), bulkMessage = null)
            }
            return
        }
        _state.update {
            it.copy(expandedId = collectionId, puzzles = emptyList(), puzzlesError = null, selected = emptySet(), bulkMessage = null)
        }
        loadPuzzles(collectionId, quiet = false)
    }

    private fun loadPuzzles(collectionId: Int, quiet: Boolean) {
        viewModelScope.launch {
            var shown = quiet
            if (!quiet) {
                val cached = sortForBrowse(repo.cachedCollectionPuzzles(collectionId))
                shown = cached.isNotEmpty()
                _state.update {
                    if (it.expandedId != collectionId) it
                    else if (shown) it.copy(loadingPuzzles = false, puzzles = cached)
                    else it.copy(loadingPuzzles = true)
                }
            }
            _state.update { if (it.expandedId != collectionId) it else it.copy(refreshingPuzzles = true) }
            try {
                val puzzles = sortForBrowse(repo.listCollectionPuzzles(collectionId))
                _state.update {
                    if (it.expandedId != collectionId) it
                    else it.copy(loadingPuzzles = false, refreshingPuzzles = false, puzzles = puzzles, puzzlesError = null)
                }
            } catch (e: Exception) {
                _state.update {
                    if (it.expandedId != collectionId) it
                    // A list already on screen stays, with the saved-copy note.
                    else if (shown) it.copy(refreshingPuzzles = false, refreshFailed = true)
                    else it.copy(loadingPuzzles = false, refreshingPuzzles = false, puzzlesError = repo.serverMessage(e))
                }
            }
        }
    }

    fun toggleSelected(puzzleId: String) {
        if (_state.value.bulkBusy != null) return
        _state.update {
            it.copy(selected = if (puzzleId in it.selected) it.selected - puzzleId else it.selected + puzzleId, bulkMessage = null)
        }
    }

    /** Select every listed question, or clear the selection when all already are. */
    fun selectAll() {
        if (_state.value.bulkBusy != null) return
        _state.update {
            val all = it.puzzles.map { p -> p.id }.toSet()
            it.copy(selected = if (it.selected.containsAll(all)) emptySet() else all)
        }
    }

    fun clearSelection() {
        if (_state.value.bulkBusy != null) return
        _state.update { it.copy(selected = emptySet()) }
    }

    fun dismissBulkMessage() = _state.update { it.copy(bulkMessage = null) }

    fun bulkSetDifficulty(level: Int) =
        runBulk("Updating", "Updated") { repo.patchPuzzleFields(it, PuzzleFieldsPatch(difficulty = level)) }

    /** Move the selection to [collectionId]; [DEFAULT_COLLECTION_ID] leaves them uncollected. */
    fun bulkMove(collectionId: Int) =
        runBulk("Moving", "Moved") { repo.patchPuzzleFields(it, PuzzleFieldsPatch(srcCollection = collectionId)) }

    fun bulkDelete() = runBulk("Deleting", "Deleted") { repo.deletePuzzle(it) }

    /**
     * One request per selected question, [BULK_CONCURRENCY] at a time (the API's Lambdas
     * share a small concurrency cap), retrying server-side failures. The ones that failed
     * stay selected so the action can be run again; then the lists are re-read.
     */
    private fun runBulk(busyLabel: String, doneLabel: String, task: suspend (String) -> Unit) {
        val ids = _state.value.selected.toList()
        if (ids.isEmpty() || _state.value.bulkBusy != null) return
        _state.update { it.copy(bulkBusy = busyLabel, bulkMessage = null) }
        viewModelScope.launch {
            val gate = Semaphore(BULK_CONCURRENCY)
            val errors = coroutineScope {
                ids.map { id ->
                    async { gate.withPermit { runCatching { withRetry { task(id) } }.exceptionOrNull() } }
                }.awaitAll()
            }
            val failed = ids.filterIndexed { i, _ -> errors[i] != null }
            val message = if (failed.isEmpty()) {
                "$doneLabel ${ids.size} question(s)"
            } else {
                val reason = errors.firstNotNullOf { it }.let { repo.serverMessage(it) }
                "${failed.size} of ${ids.size} failed (left selected): $reason"
            }
            _state.update {
                it.copy(bulkBusy = null, selected = failed.toSet(), bulkMessage = message, bulkFailed = failed.isNotEmpty())
            }
            refresh()
        }
    }

    /** Retry [block] on a 5xx or no response, backing off 1s, 2s, 4s; a 4xx throws at once. */
    private suspend fun <T> withRetry(block: suspend () -> T): T {
        var attempt = 0
        while (true) {
            try {
                return block()
            } catch (e: Exception) {
                val clientError = e is HttpException && e.code() < 500
                if (clientError || attempt >= 3) throw e
                delay(1000L shl attempt)
                attempt++
            }
        }
    }

    /** Grouped by type, then by title, as Home lists a collection. */
    private fun sortForBrowse(puzzles: List<Puzzle>): List<Puzzle> =
        puzzles.sortedWith(compareBy<Puzzle> { it.puzzleType }.thenBy { it.title?.lowercase() ?: "" })

    private companion object {
        const val BULK_CONCURRENCY = 3
    }
}
