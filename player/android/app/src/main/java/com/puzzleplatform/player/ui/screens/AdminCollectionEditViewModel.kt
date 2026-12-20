package com.puzzleplatform.player.ui.screens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.api.retryServerErrors
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.Publisher
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.parseDifficultyScaleInput
import com.puzzleplatform.player.data.model.UpdatePuzzleRequest
import com.puzzleplatform.player.puzzle.TitleNormalize
import com.puzzleplatform.player.data.model.UpdateCollectionRequest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

data class AdminCollectionEditUiState(
    val loading: Boolean = true,
    val collections: List<Collection> = emptyList(),
    val loadError: String? = null,
    // The picked collection; null until one is chosen.
    val selectedId: Int? = null,
    val name: String = "",
    val publishers: List<Publisher> = emptyList(),
    val publishersLoading: Boolean = false,
    val publishersError: String? = null,
    val publisherId: Int? = null,
    // Blank inherits the publisher's difficulty scale.
    val difficultyScale: String = "",
    // Plain YYYY-MM-DD text, as on the create screen.
    val publishAt: String = "",
    val coverSrc: String = "",
    val sealed: Boolean = false,
    val saving: Boolean = false,
    val error: String? = null,
    // Set once the server accepts the edit.
    val saved: Boolean = false,
    val normalizer: TitleNormalizerState? = null,
    // The collections shown are the device's cached copy; the server's list is still
    // loading (or [refreshFailed]). Saving waits for it, so an old copy never
    // overwrites a newer edit.
    val stale: Boolean = false,
    val refreshFailed: Boolean = false,
    // The picked collection changed on the server after editing had begun, so the
    // form was reset to the server's version.
    val serverChanged: Boolean = false,
)

/**
 * The "Normalize titles" panel: the picked collection's questions and the pattern
 * being tried. [puzzles] is null while they load.
 */
data class TitleNormalizerState(
    val puzzles: List<Puzzle>? = null,
    // [puzzles] are the device's cached copy; renaming waits for the server's list,
    // since each rename resends the question's other details.
    val stale: Boolean = false,
    val pattern: String = "",
    val applying: Boolean = false,
    val error: String? = null,
    val message: String? = null,
) {
    val patternError: String? get() = TitleNormalize.patternError(pattern)

    /** Every question's outcome; empty while loading or when the pattern is invalid. */
    val changes: List<TitleNormalize.Change>
        get() = if (puzzles == null || patternError != null) emptyList() else TitleNormalize.normalize(
            puzzles.map { TitleNormalize.Item(it.id, it.puzzleType, it.title) },
            pattern,
        )
}

/**
 * Edit a collection: pick one, change any property, Done saves. Android twin of the
 * web admin's EditCollectionForm. Sealed is set only here: a sealed collection drops
 * out of every create / move-to picker ([CollectionDropdown]) and the API refuses
 * puzzles into it.
 */
// Renames in flight at once; leaves room under the account's 10 concurrent Lambdas.
private const val RENAME_CONCURRENCY = 3

class AdminCollectionEditViewModel(
    private val repo: AdminRepository = ServiceLocator.adminRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(AdminCollectionEditUiState())
    val state: StateFlow<AdminCollectionEditUiState> = _state.asStateFlow()

    init {
        loadCollections()
        loadPublishers()
    }

    /** Fetch the publisher list; a failure is shown under the picker, which can retry. */
    fun loadPublishers() {
        if (_state.value.publishersLoading) return
        _state.update { it.copy(publishersLoading = true, publishersError = null) }
        viewModelScope.launch {
            try {
                val list = repo.listPublishers()
                _state.update { it.copy(publishersLoading = false, publishers = list) }
            } catch (e: Exception) {
                _state.update { it.copy(publishersLoading = false, publishersError = repo.serverMessage(e)) }
            }
        }
    }

    /**
     * Local-first: the collections cached in Room show at once (pickable and editable),
     * then the server's list replaces them; saving waits for it ([AdminCollectionEditUiState.stale]).
     */
    fun loadCollections() {
        _state.update { it.copy(loadError = null, refreshFailed = false) }
        viewModelScope.launch {
            if (_state.value.collections.isEmpty()) {
                val cached = repo.cachedCollections()
                if (cached.isNotEmpty()) {
                    _state.update { it.copy(loading = false, collections = cached, stale = true) }
                }
            }
            try {
                val fresh = repo.listCollections()
                _state.update { s ->
                    val next = s.copy(loading = false, collections = fresh, stale = false)
                    val id = s.selectedId ?: return@update next
                    val shown = s.collections.firstOrNull { it.id == id }
                    val latest = fresh.firstOrNull { it.id == id }
                    when {
                        latest == null -> next.copy(selectedId = null)
                        // Same editable fields (a changed question count alone doesn't reset the form).
                        shown != null && formMatches(formOf(s, shown), latest) -> next
                        // The picked collection changed on the server: show its version.
                        else -> formOf(next, latest).copy(serverChanged = shown != null && !formMatches(s, shown))
                    }
                }
            } catch (e: Exception) {
                _state.update {
                    if (it.collections.isNotEmpty()) it.copy(refreshFailed = true)
                    else it.copy(loading = false, loadError = repo.serverMessage(e))
                }
            }
        }
    }

    /** Whether the form still holds [c]'s values (nothing edited yet). */
    private fun formMatches(s: AdminCollectionEditUiState, c: Collection): Boolean =
        s.name == c.name && s.publisherId == c.publisherId &&
            s.difficultyScale == c.difficultyScale?.toString().orEmpty() &&
            s.publishAt == c.publishAt?.take(10).orEmpty() &&
            s.coverSrc == c.coverSrc.orEmpty() && s.sealed == c.sealed

    private fun formOf(s: AdminCollectionEditUiState, c: Collection) = s.copy(
        selectedId = c.id,
        name = c.name,
        publisherId = c.publisherId,
        difficultyScale = c.difficultyScale?.toString().orEmpty(),
        publishAt = c.publishAt?.take(10).orEmpty(),
        coverSrc = c.coverSrc.orEmpty(),
        sealed = c.sealed,
        error = null,
        saved = false,
        serverChanged = false,
        normalizer = null,
    )

    fun select(id: Int) {
        val c = _state.value.collections.firstOrNull { it.id == id } ?: return
        _state.update { formOf(it, c) }
    }

    fun setName(v: String) = _state.update { it.copy(name = v, error = null, saved = false) }
    fun setPublisherId(v: Int?) = _state.update { it.copy(publisherId = v, saved = false) }
    fun setDifficultyScale(v: String) = _state.update { it.copy(difficultyScale = v, error = null, saved = false) }
    fun setPublishAt(v: String) = _state.update { it.copy(publishAt = v, saved = false) }
    fun setCoverSrc(v: String) = _state.update { it.copy(coverSrc = v, saved = false) }
    fun setSealed(v: Boolean) = _state.update { it.copy(sealed = v, saved = false) }

    // --- Title normalizer (twin of the web admin's TitleNormalizer) ---

    /**
     * Load the picked collection's questions and suggest the pattern most already follow.
     * The questions cached in Room show at once; the server's list replaces them, and
     * renaming waits for it.
     */
    fun openNormalizer() {
        val id = _state.value.selectedId ?: return
        _state.update { it.copy(normalizer = TitleNormalizerState()) }
        viewModelScope.launch {
            val cached = repo.cachedCollectionPuzzles(id)
            if (cached.isNotEmpty()) {
                updateNormalizer(id) {
                    it.copy(
                        puzzles = cached,
                        stale = true,
                        pattern = TitleNormalize.suggestPattern(cached.map { p -> p.title }),
                    )
                }
            }
            try {
                val puzzles = repo.listCollectionPuzzles(id)
                updateNormalizer(id) {
                    // Keep a pattern the user already changed from the cached suggestion.
                    val suggested = it.puzzles?.let { shown -> TitleNormalize.suggestPattern(shown.map { p -> p.title }) }
                    val pattern = if (it.puzzles == null || it.pattern == suggested) {
                        TitleNormalize.suggestPattern(puzzles.map { p -> p.title })
                    } else it.pattern
                    it.copy(puzzles = puzzles, stale = false, pattern = pattern)
                }
            } catch (e: Exception) {
                updateNormalizer(id) {
                    if (it.puzzles != null) it.copy(error = "Couldn't reach the server — renaming needs its list of questions.")
                    else it.copy(puzzles = emptyList(), error = repo.serverMessage(e))
                }
            }
        }
    }

    fun closeNormalizer() = _state.update { it.copy(normalizer = null) }

    fun setNormalizerPattern(v: String) =
        _state.update { s -> s.copy(normalizer = s.normalizer?.copy(pattern = v, error = null, message = null)) }

    /**
     * Rename every changed question. The PATCH carries all metadata, so each one
     * resends its own author / difficulty / collection / special; no board, so the
     * solver gate doesn't re-run. Refused while any rename would duplicate a title.
     */
    fun applyNormalizer() {
        val id = _state.value.selectedId ?: return
        val n = _state.value.normalizer ?: return
        val puzzles = n.puzzles ?: return
        if (n.applying || n.stale) return
        val changes = n.changes
        if (changes.any { it.conflict }) return
        val byId = puzzles.associateBy { it.id }
        val renames = changes.filter { it.renamed }
        if (renames.isEmpty()) return
        _state.update { it.copy(normalizer = n.copy(applying = true, error = null, message = null)) }
        viewModelScope.launch {
            // A few at a time, retrying throttles: all at once overruns the account's
            // Lambda concurrency cap and most renames come back 5xx.
            val permits = Semaphore(RENAME_CONCURRENCY)
            val results = renames.map { c ->
                async {
                    val p = byId.getValue(c.id)
                    permits.withPermit {
                        runCatching {
                            retryServerErrors {
                                repo.updatePuzzle(
                                    p.id,
                                    UpdatePuzzleRequest(
                                        title = c.newTitle.orEmpty(),
                                        author = p.author.orEmpty(),
                                        difficulty = p.difficulty,
                                        srcCollection = p.srcCollection ?: 0,
                                        special = p.special,
                                    ),
                                )
                            }
                        }
                    }
                }
            }.awaitAll()
            val done = results.mapNotNull { it.getOrNull() }.associateBy { it.id }
            val failed = results.count { it.isFailure }
            updateNormalizer(id) { st ->
                st.copy(
                    puzzles = st.puzzles?.map { done[it.id] ?: it },
                    applying = false,
                    error = if (failed > 0) "$failed of ${renames.size} renames failed" else null,
                    message = if (failed == 0) "Renamed ${renames.size} question(s)" else null,
                )
            }
        }
    }

    /** Update the panel only if it's still open on the same collection. */
    private fun updateNormalizer(collectionId: Int, f: (TitleNormalizerState) -> TitleNormalizerState) =
        _state.update { s ->
            if (s.selectedId != collectionId || s.normalizer == null) s else s.copy(normalizer = f(s.normalizer))
        }

    /** Save every field; blank optional ones are cleared. Name is required. */
    fun save() {
        val s = _state.value
        val id = s.selectedId ?: return
        if (s.saving || s.stale) return
        if (s.name.isBlank()) {
            _state.update { it.copy(error = "Name is required") }
            return
        }
        val scale = parseDifficultyScaleInput(s.difficultyScale)
        if (scale == null) {
            _state.update { it.copy(error = SCALE_RANGE_ERROR) }
            return
        }
        _state.update { it.copy(saving = true, error = null, saved = false) }
        viewModelScope.launch {
            try {
                val updated = repo.updateCollection(
                    id,
                    UpdateCollectionRequest(
                        name = s.name.trim(),
                        publisherId = s.publisherId ?: 0,
                        difficultyScale = scale,
                        publishAt = s.publishAt.trim().ifBlank { null },
                        coverSrc = s.coverSrc.trim().ifBlank { null },
                        sealed = s.sealed,
                    )
                )
                _state.update { st ->
                    st.copy(
                        saving = false,
                        saved = true,
                        collections = st.collections.map { if (it.id == id) updated else it },
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(saving = false, error = repo.serverMessage(e)) }
            }
        }
    }
}
