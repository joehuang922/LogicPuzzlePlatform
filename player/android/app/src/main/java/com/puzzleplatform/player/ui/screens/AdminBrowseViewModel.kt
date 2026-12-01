package com.puzzleplatform.player.ui.screens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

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
)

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
            _state.update { it.copy(expandedId = null, puzzles = emptyList(), puzzlesError = null, refreshingPuzzles = false) }
            return
        }
        _state.update { it.copy(expandedId = collectionId, puzzles = emptyList(), puzzlesError = null) }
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

    /** Grouped by type, then by title, as Home lists a collection. */
    private fun sortForBrowse(puzzles: List<Puzzle>): List<Puzzle> =
        puzzles.sortedWith(compareBy<Puzzle> { it.puzzleType }.thenBy { it.title?.lowercase() ?: "" })
}
