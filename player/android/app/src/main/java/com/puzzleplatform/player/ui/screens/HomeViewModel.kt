package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.puzzle.RelayPlay
import com.puzzleplatform.player.data.RelayContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.PuzzleRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.Attempt
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.CollectionProgress
import com.puzzleplatform.player.data.model.DEFAULT_COLLECTION_ID
import com.puzzleplatform.player.data.model.Focus
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.PuzzleType
import com.puzzleplatform.player.data.model.defaultCollection
import com.puzzleplatform.player.data.sync.SyncManager
import com.puzzleplatform.player.puzzle.PuzzleEngines
import com.puzzleplatform.player.puzzle.PuzzleThumbnail
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

/** How Home lists puzzles below Latest: by collection, or by puzzle type. */
enum class HomeBrowseMode { COLLECTION, TYPE }

/** One collection's puzzles inside an expanded type (type-first view). */
data class TypeCollectionGroup(
    val collectionName: String,
    val puzzles: List<Puzzle>,
)

/**
 * Groups one type's puzzles by collection, collections by name (Uncategorized
 * last) and puzzles by title within each, both case-insensitive.
 */
/** Why a tapped relay question is locked, and the questions to solve first. */
data class RelayLockInfo(val puzzle: Puzzle, val message: String, val givers: List<Puzzle>)

fun groupTypePuzzlesByCollection(puzzles: List<Puzzle>): List<TypeCollectionGroup> =
    puzzles.groupBy { it.srcCollectionName }
        .entries
        .sortedWith(compareBy(nullsLast<String>()) { e: Map.Entry<String?, List<Puzzle>> -> e.key?.lowercase() })
        .map { (name, items) ->
            TypeCollectionGroup(
                collectionName = name ?: defaultCollection(0).name,
                puzzles = items.sortedBy { it.title?.lowercase() ?: "" },
            )
        }

data class HomeUiState(
    val loading: Boolean = true,
    // True only while a first-launch load is blocked on the network (no local cache
    // yet). Drives the "waking up the server" hint, since a cold Aurora is slow.
    val waking: Boolean = false,
    val refreshing: Boolean = false,
    val error: String? = null,
    val puzzles: List<Puzzle> = emptyList(),
    val collections: List<Collection> = emptyList(),
    val puzzleTypes: List<PuzzleType> = emptyList(),
    val collectionProgress: Map<Int, CollectionProgress> = emptyMap(),
    val browseMode: HomeBrowseMode = HomeBrowseMode.COLLECTION,
    // Expanded type state (type-first view; one type open at a time)
    val expandedTypeId: Int? = null,
    /** One-shot: scroll the type view to this type's row (opened from a mission). */
    val scrollToTypeId: Int? = null,
    /** One-shot: open and scroll to this collection inside the open type (from a focus mission). */
    val linkedCollectionId: Int? = null,
    val typeGroups: List<TypeCollectionGroup> = emptyList(),
    val loadingTypePuzzles: Boolean = false,
    /** The open type shows its cached puzzles while the server list is fetched. */
    val refreshingTypePuzzles: Boolean = false,
    val typeSolvedIds: Set<String> = emptySet(),
    val typeAttemptedIds: Set<String> = emptySet(),
    // Expanded collection state
    val expandedCollectionId: Int? = null,
    val collectionPuzzles: List<Puzzle> = emptyList(),
    val loadingCollectionPuzzles: Boolean = false,
    /** The open collection shows its cached puzzles while the server list is fetched. */
    val refreshingCollectionPuzzles: Boolean = false,
    val solvedPuzzleIds: Set<String> = emptySet(),
    val attemptedPuzzleIds: Set<String> = emptySet(),
    // Solved-picture previews, lazily loaded per visible row (see loadThumbnail).
    val thumbnails: Map<String, PuzzleThumbnail> = emptyMap(),
    // Start-puzzle dialog
    val selectedPuzzle: Puzzle? = null,
    val hasPreviousAttempts: Boolean = false,
    // Previous-attempts dialog
    val previousAttempts: List<Attempt>? = null,
    // Offline availability
    val downloadedCollectionIds: Set<Int> = emptySet(),
    val downloadingCollectionIds: Set<Int> = emptySet(),
    // Focus collection: it adds its own missions. Null with no focus (or not loaded).
    val focus: Focus? = null,
    val focusBusy: Boolean = false,
    /** Why the last focus change failed (offline, not sealed, ...); shown in the focus bar. */
    val focusError: String? = null,
    /** A collection to switch the focus to, waiting on the player's OK (another is active). */
    val pendingFocusSwitch: Collection? = null,
    /** The open collection's relays (docs/relay/relay.md, Phase 4); null when it has none. */
    val collectionRelay: RelayContext? = null,
    /** A relay question the player tapped that waits for an earlier one. */
    val relayLocked: RelayLockInfo? = null,
) {
    /** The collection id of the active focus, if any. */
    val activeFocusId: Int? get() = focus?.takeIf { it.active }?.collectionId
}

class HomeViewModel(
    private val repo: PuzzleRepository = ServiceLocator.repository,
    private val syncManager: SyncManager = ServiceLocator.syncManager,
) : ViewModel() {

    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()

    init {
        load()
        observeDownloads()
        viewModelScope.launch {
            repo.getCachedFocus()?.let { f -> _state.update { it.copy(focus = f) } }
            refreshFocus()
        }
    }

    /** Re-read the focus from the server (its solved count and milestones move with solves). Silent offline. */
    fun refreshFocus() {
        viewModelScope.launch {
            runCatching { repo.getFocus() }.onSuccess { f -> _state.update { it.copy(focus = f) } }
        }
    }

    /**
     * Make [collection] the focus, or (null) stop focusing. Switching away from another
     * active focus asks first: the call parks it in [HomeUiState.pendingFocusSwitch]
     * until [confirmFocusSwitch] or [cancelFocusSwitch].
     */
    fun changeFocus(collection: Collection?) {
        val current = _state.value
        if (current.focusBusy) return
        if (collection != null && current.activeFocusId != null && current.activeFocusId != collection.id) {
            _state.update { it.copy(pendingFocusSwitch = collection) }
            return
        }
        applyFocus(collection?.id)
    }

    fun confirmFocusSwitch() {
        val target = _state.value.pendingFocusSwitch ?: return
        _state.update { it.copy(pendingFocusSwitch = null) }
        applyFocus(target.id)
    }

    fun cancelFocusSwitch() {
        _state.update { it.copy(pendingFocusSwitch = null) }
    }

    private fun applyFocus(collectionId: Int?) {
        _state.update { it.copy(focusBusy = true, focusError = null) }
        viewModelScope.launch {
            try {
                val f = repo.setFocus(collectionId)
                _state.update { it.copy(focus = f, focusBusy = false) }
            } catch (e: Exception) {
                _state.update { it.copy(focusBusy = false, focusError = e.message ?: "Couldn't change the focus") }
            }
        }
    }

    private fun observeDownloads() {
        viewModelScope.launch {
            syncManager.downloadedCollectionIds.collect { ids ->
                _state.update { it.copy(downloadedCollectionIds = ids.toSet()) }
            }
        }
    }

    /** Download a collection for offline play, then refresh Home progress. */
    fun downloadCollection(collectionId: Int) {
        if (_state.value.downloadingCollectionIds.contains(collectionId)) return
        _state.update { it.copy(downloadingCollectionIds = it.downloadingCollectionIds + collectionId) }
        viewModelScope.launch {
            try {
                repo.downloadCollection(collectionId)
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message ?: "Download failed") }
            } finally {
                _state.update { it.copy(downloadingCollectionIds = it.downloadingCollectionIds - collectionId) }
            }
        }
    }

    /**
     * Cache-first startup. Paints from Room immediately so a cold backend never blocks
     * the first render (the local-first promise), then refreshes reference data from the
     * network in the background. Only a genuine first launch — nothing cached yet —
     * falls through to a blocking network load, flagged [waking] so the UI can explain
     * the wait (Aurora Serverless cold-starts in ~10-25s).
     */
    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            val puzzles = repo.listRecentlyPlayed(limit = 3)
            val cachedCollections = repo.getCachedCollections()
            val cachedTypes = repo.getCachedPuzzleTypes()

            if (cachedCollections.isNotEmpty() || cachedTypes.isNotEmpty() || puzzles.isNotEmpty()) {
                // Have something local: render now, then refresh in the background.
                val progress = if (cachedCollections.isNotEmpty()) {
                    repo.getCollectionProgress(cachedCollections.map { it.id }).associateBy { it.collectionId }
                } else emptyMap()
                _state.update {
                    it.copy(
                        loading = false,
                        puzzles = puzzles,
                        collections = cachedCollections,
                        puzzleTypes = cachedTypes,
                        collectionProgress = progress,
                    )
                }
                backgroundRefreshReferenceData()
            } else {
                // First launch, empty cache: we must hit the network. Flag the wait.
                _state.update { it.copy(waking = true) }
                try {
                    fetchHome()
                    _state.update { it.copy(loading = false, waking = false) }
                } catch (e: Exception) {
                    _state.update { it.copy(loading = false, waking = false, error = e.message ?: "Failed to load") }
                }
            }
        }
    }

    /**
     * Refresh reference data (collections, types, progress) from the network after a
     * cache-first paint, updating state when it lands. Silent on failure: the cached
     * data already shown stays put, keeping the app usable offline.
     */
    private fun backgroundRefreshReferenceData() {
        viewModelScope.launch {
            try {
                fetchHome()
            } catch (_: Exception) {
                // Offline or cold-start timeout; the cached lists remain on screen.
            }
        }
    }

    /**
     * Pull-to-refresh: pull down server-side puzzle edits for every downloaded
     * collection, then re-read Home. This is the app's primary trigger for content
     * updates reaching the device (see PuzzleRepository.refreshDownloadedCollections).
     * If a collection is currently expanded, its puzzle list is refreshed too, so an
     * edited/added/removed puzzle shows immediately.
     */
    fun refresh() {
        if (_state.value.refreshing) return
        _state.update { it.copy(refreshing = true, error = null) }
        viewModelScope.launch {
            try {
                repo.refreshDownloadedCollections()
                fetchHome()
                _state.value.expandedCollectionId?.let { reloadCollectionPuzzles(it) }
                _state.value.expandedTypeId?.let { reloadTypePuzzles(it) }
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message ?: "Refresh failed") }
            } finally {
                _state.update { it.copy(refreshing = false) }
            }
        }
    }

    /**
     * Re-read Home from Room only (no network): Latest, the collections and their
     * counts, the open collection's or type's questions and their solved/attempted
     * marks. Called when Home returns to the foreground — after finishing a puzzle on
     * the Play screen, or creating, editing or deleting questions in Admin (which write
     * through to Room). The HomeViewModel survives that round trip on the nav back
     * stack, so without this those changes would appear only after a pull-to-refresh.
     *
     * Flipping [solvedPuzzleIds] is what makes a solved row's thumbnail load: the row's
     * LaunchedEffect(onRequestThumbnail) only runs once `solved` turns true. Skipped
     * while an initial load or pull-to-refresh is already in flight, and reads nothing
     * over the network so it's cheap enough to run on every resume.
     */
    fun refreshLocalProgress() {
        val current = _state.value
        if (current.loading || current.refreshing) return
        viewModelScope.launch {
            val recentlyPlayed = repo.listRecentlyPlayed(limit = 3)
            // Collections from Room too: one just created or filled on this device
            // (the admin screens write through) shows without a sync.
            val collections = repo.getCachedCollections().ifEmpty { current.collections }
            var progress = if (collections.isNotEmpty()) {
                repo.getCollectionProgress(collections.map { it.id }).associateBy { it.collectionId }
            } else emptyMap()
            // The open collection's and type's lists, brought up to date with Room: a
            // question created, moved or deleted on this device shows at once.
            val expandedId = current.expandedCollectionId
            val collectionPuzzles = if (expandedId != null && !current.loadingCollectionPuzzles) {
                repo.mergeWithCache(
                    current.collectionPuzzles,
                    repo.getCachedCollectionPuzzles(expandedId),
                ) { (it.srcCollection ?: DEFAULT_COLLECTION_ID) == expandedId }.sortedWith(
                    compareBy<Puzzle> { it.puzzleType }.thenBy { it.title?.lowercase() ?: "" }
                )
            } else null
            val solved = collectionPuzzles?.let { repo.getSolvedQuestions(it.map { p -> p.id }) }
            // Pin the open collection's count to the solved set we just computed, so its
            // header matches the ✓/thumbnail rows below it (as showCollectionPuzzles does).
            if (expandedId != null && collectionPuzzles != null && solved != null) {
                progress = progress + (expandedId to
                    CollectionProgress(expandedId, collectionPuzzles.size, solved.solvedQuestions.size))
            }
            val typeId = current.expandedTypeId
            val typePuzzles = if (typeId != null && !current.loadingTypePuzzles) {
                repo.mergeWithCache(
                    current.typeGroups.flatMap { it.puzzles },
                    repo.getCachedPuzzlesByType(typeId),
                ) { it.puzzleType == typeId }
            } else null
            val typeSolved = typePuzzles?.let { repo.getSolvedQuestions(it.map { p -> p.id }) }
            _state.update {
                it.copy(
                    puzzles = recentlyPlayed,
                    collections = collections,
                    collectionProgress = progress,
                    collectionPuzzles = if (collectionPuzzles != null && it.expandedCollectionId == expandedId) collectionPuzzles else it.collectionPuzzles,
                    solvedPuzzleIds = solved?.solvedQuestions?.toSet() ?: it.solvedPuzzleIds,
                    attemptedPuzzleIds = solved?.attemptedQuestions?.toSet() ?: it.attemptedPuzzleIds,
                    typeGroups = if (typePuzzles != null && it.expandedTypeId == typeId) groupTypePuzzlesByCollection(typePuzzles) else it.typeGroups,
                    typeSolvedIds = typeSolved?.solvedQuestions?.toSet() ?: it.typeSolvedIds,
                    typeAttemptedIds = typeSolved?.attemptedQuestions?.toSet() ?: it.typeAttemptedIds,
                )
            }
        }
    }

    /** Load the Home lists (Latest + collections + progress) into state. */
    private suspend fun fetchHome() {
        // "Latest" shows the puzzles the player most recently worked on
        // (by latest snapshot), capped at 3.
        val puzzles = repo.listRecentlyPlayed(limit = 3)
        val collections = repo.listHomeCollections()
        val types = repo.listPuzzleTypes()
        val progress = if (collections.isNotEmpty()) {
            repo.getCollectionProgress(collections.map { it.id }).associateBy { it.collectionId }
        } else emptyMap()
        _state.update {
            it.copy(
                puzzles = puzzles,
                collections = collections,
                puzzleTypes = types,
                collectionProgress = progress,
            )
        }
    }

    /**
     * Expand one collection (collapsing any other), or collapse it if already open.
     * Local-first like [toggleType]: the puzzles already on the device show at once and
     * the server's list replaces them when it lands. A downloaded collection is read
     * from Room anyway; only a collection with nothing cached waits on the network.
     */
    fun toggleCollection(collectionId: Int) {
        if (_state.value.expandedCollectionId == collectionId) {
            _state.update { it.copy(expandedCollectionId = null, refreshingCollectionPuzzles = false) }
            return
        }
        _state.update {
            it.copy(
                expandedCollectionId = collectionId,
                loadingCollectionPuzzles = true,
                refreshingCollectionPuzzles = false,
                collectionPuzzles = emptyList(),
            )
        }
        _state.update { it.copy(collectionRelay = null) }
        viewModelScope.launch {
            // Its relays: from the server (refreshing Room for offline play), else Room.
            val relay = try { repo.relayContext(collectionId, online = true) } catch (_: Exception) { null }
            _state.update { s -> if (s.expandedCollectionId == collectionId) s.copy(collectionRelay = relay) else s }
        }
        viewModelScope.launch {
            val cached = repo.getCachedCollectionPuzzles(collectionId)
            if (cached.isNotEmpty()) showCollectionPuzzles(collectionId, cached, refreshing = true)
            try {
                reloadCollectionPuzzles(collectionId)
            } catch (e: Exception) {
                _state.update { s ->
                    if (s.expandedCollectionId != collectionId) return@update s
                    // With cached puzzles on screen, a failed refresh stays silent.
                    if (cached.isNotEmpty()) s.copy(refreshingCollectionPuzzles = false)
                    else s.copy(loadingCollectionPuzzles = false, error = e.message)
                }
            }
        }
    }

    /** Fetch one collection's puzzles (Room when downloaded, else the server) and show them. */
    private suspend fun reloadCollectionPuzzles(collectionId: Int) {
        showCollectionPuzzles(
            collectionId,
            repo.listPuzzles(srcCollection = collectionId.toString()),
            refreshing = false,
        )
    }

    /** Show one collection's puzzles, sorted, plus solved/attempted state. */
    private suspend fun showCollectionPuzzles(collectionId: Int, unsorted: List<Puzzle>, refreshing: Boolean) {
        // Order the collection's puzzles by type, then by title, so like
        // puzzles group together and read alphabetically within a type.
        val puzzles = unsorted.sortedWith(
            compareBy<Puzzle> { it.puzzleType }
                .thenBy { it.title?.lowercase() ?: "" }
        )
        val solved = repo.getSolvedQuestions(puzzles.map { it.id })
        _state.update { s ->
            // A different collection may have been opened while this one loaded.
            if (s.expandedCollectionId != collectionId) return@update s
            s.copy(
                loadingCollectionPuzzles = false,
                refreshingCollectionPuzzles = refreshing,
                collectionPuzzles = puzzles,
                solvedPuzzleIds = solved.solvedQuestions.toSet(),
                attemptedPuzzleIds = solved.attemptedQuestions.toSet(),
                collectionProgress = s.collectionProgress + (collectionId to
                    CollectionProgress(collectionId, puzzles.size, solved.solvedQuestions.size)),
            )
        }
    }

    fun setBrowseMode(mode: HomeBrowseMode) {
        _state.update { it.copy(browseMode = mode) }
    }

    /**
     * Open the type view on [typeId] and scroll to it (a "solve a <type>" mission
     * on the Profile links here), with [collectionId] opened in it for a focus mission.
     */
    fun openType(typeId: Int, collectionId: Int? = null) {
        _state.update { it.copy(browseMode = HomeBrowseMode.TYPE, scrollToTypeId = typeId) }
        if (_state.value.expandedTypeId != typeId) toggleType(typeId)
        _state.update { it.copy(linkedCollectionId = collectionId) }
    }

    fun typeScrolled() = _state.update { it.copy(scrollToTypeId = null) }

    fun linkedCollectionShown() = _state.update { it.copy(linkedCollectionId = null) }

    /**
     * Expand one type (collapsing any other), or collapse it if already open.
     * Local-first: the type's puzzles already on the device show at once, and the
     * server's list replaces them when it lands, so a sleeping database never holds
     * the list behind "Loading questions…". Only a type with nothing cached waits.
     */
    fun toggleType(typeId: Int) {
        if (_state.value.expandedTypeId == typeId) {
            _state.update { it.copy(expandedTypeId = null, refreshingTypePuzzles = false, linkedCollectionId = null) }
            return
        }
        _state.update {
            it.copy(
                expandedTypeId = typeId,
                linkedCollectionId = null,
                loadingTypePuzzles = true,
                refreshingTypePuzzles = false,
                typeGroups = emptyList(),
            )
        }
        viewModelScope.launch {
            val cached = repo.getCachedPuzzlesByType(typeId)
            if (cached.isNotEmpty()) {
                showTypePuzzles(typeId, cached, refreshing = true)
            }
            try {
                reloadTypePuzzles(typeId)
            } catch (e: Exception) {
                _state.update { s ->
                    if (s.expandedTypeId != typeId) return@update s
                    // With cached puzzles on screen, a failed refresh stays silent.
                    if (cached.isNotEmpty()) s.copy(refreshingTypePuzzles = false)
                    else s.copy(loadingTypePuzzles = false, error = e.message)
                }
            }
        }
    }

    /** Fetch one type's puzzles from the server and show them. */
    private suspend fun reloadTypePuzzles(typeId: Int) {
        showTypePuzzles(typeId, repo.listPuzzlesByType(typeId), refreshing = false)
    }

    /** Show one type's puzzles, grouped by collection, plus solved/attempted state. */
    private suspend fun showTypePuzzles(typeId: Int, puzzles: List<Puzzle>, refreshing: Boolean) {
        val solved = repo.getSolvedQuestions(puzzles.map { it.id })
        _state.update { s ->
            // A different type may have been opened while this one loaded.
            if (s.expandedTypeId != typeId) return@update s
            s.copy(
                loadingTypePuzzles = false,
                refreshingTypePuzzles = refreshing,
                typeGroups = groupTypePuzzlesByCollection(puzzles),
                typeSolvedIds = solved.solvedQuestions.toSet(),
                typeAttemptedIds = solved.attemptedQuestions.toSet(),
            )
        }
    }

    // Puzzle ids whose thumbnail has been requested this session, so a row that
    // recomposes (scroll, re-expand) doesn't re-dispatch the load. The repo memoizes
    // the derived image itself; this just avoids redundant coroutine launches.
    private val requestedThumbnails = mutableSetOf<String>()

    /**
     * Lazily load one solved puzzle's picture thumbnail, invoked by a collection row
     * the first time it composes. No-op for a puzzle that isn't solved or whose type
     * has no picture — the repo returns nothing and the row shows its plain ✓ marker.
     */
    fun loadThumbnail(puzzleId: String) {
        if (!requestedThumbnails.add(puzzleId)) return
        viewModelScope.launch {
            try {
                val thumbs = repo.getSolvedThumbnails(listOf(puzzleId))
                val thumb = thumbs[puzzleId] ?: return@launch
                _state.update { it.copy(thumbnails = it.thumbnails + (puzzleId to thumb)) }
            } catch (_: Exception) {
                // A missing thumbnail is non-fatal; allow a later retry.
                requestedThumbnails.remove(puzzleId)
            }
        }
    }

    fun selectPuzzle(puzzle: Puzzle) {
        viewModelScope.launch {
            // A relay question waiting for an earlier one says so instead (Room: works offline).
            val relay = try { repo.relayContext(puzzle.srcCollection, online = false) } catch (_: Exception) { null }
            val lock = if (relay == null || puzzle.id in relay.solved) emptyList() else RelayPlay.lockOf(puzzle.id, relay.groups, relay.solved)
            if (relay != null && lock.isNotEmpty()) {
                _state.update {
                    it.copy(relayLocked = RelayLockInfo(
                        puzzle,
                        RelayPlay.lockMessage(lock, relay.puzzles.mapValues { e -> e.value.title }),
                        lock.mapNotNull { l -> relay.puzzles[l.puzzleId] },
                    ))
                }
                return@launch
            }
            openStartDialog(puzzle)
        }
    }

    fun dismissRelayLocked() = _state.update { it.copy(relayLocked = null) }

    private fun openStartDialog(puzzle: Puzzle) {
        _state.update { it.copy(selectedPuzzle = puzzle, hasPreviousAttempts = false) }
        viewModelScope.launch {
            try {
                val attempts = repo.listAttempts(puzzle.id)
                _state.update { it.copy(hasPreviousAttempts = attempts.isNotEmpty()) }
            } catch (_: Exception) { /* dialog still usable for New Attempt */ }
        }
    }

    fun dismissDialogs() {
        _state.update { it.copy(selectedPuzzle = null, previousAttempts = null) }
    }

    /** Create a fresh attempt and return its id via [onReady]. */
    fun startNewAttempt(onReady: (puzzleId: String, attemptId: String) -> Unit) {
        val puzzle = _state.value.selectedPuzzle ?: return
        viewModelScope.launch {
            try {
                val engine = PuzzleEngines.forType(puzzle.puzzleType)
                val initial: JsonObject = engine?.extractAnswer(puzzle, emptyMap()) ?: JsonObject(emptyMap())
                val result = repo.createAttempt(puzzle.id, initial)
                _state.update { it.copy(selectedPuzzle = null) }
                onReady(puzzle.id, result.attemptId)
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message ?: "Failed to start attempt") }
            }
        }
    }

    fun loadPreviousAttempts() {
        val puzzle = _state.value.selectedPuzzle ?: return
        viewModelScope.launch {
            try {
                val attempts = repo.listAttempts(puzzle.id)
                _state.update { it.copy(previousAttempts = attempts, selectedPuzzle = puzzle) }
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message) }
            }
        }
    }

    /** Open an existing attempt. The Play screen restores its own snapshot. */
    fun openAttempt(attemptId: String, onReady: (puzzleId: String, attemptId: String) -> Unit) {
        val puzzle = _state.value.selectedPuzzle ?: return
        _state.update { it.copy(previousAttempts = null, selectedPuzzle = null) }
        onReady(puzzle.id, attemptId)
    }

    fun isSupported(puzzleType: Int) = PuzzleEngines.isSupported(puzzleType)
}
