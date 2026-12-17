package com.puzzleplatform.player.ui.screens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.puzzleplatform.player.data.PuzzleRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.Focus
import com.puzzleplatform.player.data.model.Mission
import com.puzzleplatform.player.data.model.PlayerXp
import com.puzzleplatform.player.data.model.ProfileAchievement
import com.puzzleplatform.player.data.model.ProfileCollectionRow
import com.puzzleplatform.player.data.model.ProfileQuestionStat
import com.puzzleplatform.player.data.model.ProfileResponse
import com.puzzleplatform.player.data.model.ShelfBook
import com.puzzleplatform.player.data.sync.SyncManager
import com.puzzleplatform.player.data.sync.SyncState
import com.puzzleplatform.player.puzzle.PuzzleEngines
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import com.puzzleplatform.player.ui.theme.Cosmetics

data class CollectionGroup(
    val collectionId: Int,
    val collectionName: String,
    val totalSolved: Int,
    val totalCount: Int,
    val types: List<TypeStat>,
) {
    data class TypeStat(val typeJpLabel: String, val solved: Int, val total: Int)
}

/** The Profile screen's inner tabs. */
enum class ProfileTab { MISSIONS, PLAYER, ACHIEVEMENTS, STYLE }

data class ProfileUiState(
    val tab: ProfileTab = ProfileTab.PLAYER,
    val loading: Boolean = true,
    val error: String? = null,
    val questionStats: List<ProfileQuestionStat> = emptyList(),
    val collectionGroups: List<CollectionGroup> = emptyList(),
    val achievements: List<ProfileAchievement> = emptyList(),
    val achievementSections: List<AchievementFolding.Section> = emptyList(),
    val bookshelf: List<ShelfBook> = emptyList(),
    /** null while loading; missions load on their own so a failure doesn't hide the profile. */
    val missions: List<Mission>? = null,
    val missionsError: String? = null,
    /** null until loaded; fetched after missions, whose load settles the completions XP counts. */
    val xp: PlayerXp? = null,
    val xpError: String? = null,
    /** The focus collection; [focusLoaded] false until cached or fetched (the card waits on it). */
    val focus: Focus? = null,
    val focusLoaded: Boolean = false,
    /** Set when an assigned mission puzzle couldn't be opened, or a refresh failed. */
    val openError: String? = null,
    /** The mission whose refresh is in flight. */
    val refreshingMissionId: Int? = null,
    val syncState: SyncState = SyncState(),
    /** Activity heat map: date -> puzzle type id -> solves; null until loaded. */
    val historyDays: Map<LocalDate, Map<Int, Int>>? = null,
    val historyError: String? = null,
    val today: LocalDate = LocalDate.now(),
    /** A server refresh is in flight over what's shown (cached or earlier data). */
    val refreshing: Boolean = false,
    /** Some refresh failed while cached data stayed on screen (offline or a server error). */
    val refreshFailed: Boolean = false,
)

class ProfileViewModel(
    private val repo: PuzzleRepository = ServiceLocator.repository,
    private val syncManager: SyncManager = ServiceLocator.syncManager,
) : ViewModel() {

    private val _state = MutableStateFlow(ProfileUiState())
    val state: StateFlow<ProfileUiState> = _state.asStateFlow()

    init {
        load()
        observeSync()
    }

    private fun observeSync() {
        viewModelScope.launch {
            syncManager.syncState.collect { s ->
                _state.update { it.copy(syncState = s) }
            }
        }
    }

    fun selectTab(tab: ProfileTab) = _state.update { it.copy(tab = tab) }

    /**
     * Local-first: paint the last fetched profile, XP, missions and activity from the
     * device at once, then refresh each from the server. A cold backend (~20s) or no
     * network then only delays the update, not the screen; an error shows only for a
     * part that has nothing cached.
     */
    fun load() {
        _state.update {
            it.copy(error = null, missionsError = null, xpError = null, historyError = null, refreshFailed = false)
        }
        viewModelScope.launch {
            // Cache first, then the network, so a slow cache read never overwrites fresh data.
            showCached()
            _state.update { it.copy(refreshing = true) }
            val profile = launch { refreshProfile() }
            val history = launch { refreshHistory() }
            val missionsAndXp = launch {
                // Missions first: loading them settles completions that XP then counts.
                refreshMissions()
                loadXp(keepOnError = true)
            }
            val focus = launch { loadFocus() }
            joinAll(profile, history, missionsAndXp, focus)
            _state.update { it.copy(refreshing = false) }
        }
    }

    private suspend fun showCached() {
        val profile = runCatching { repo.getCachedProfile() }.getOrNull()
        val xp = runCatching { repo.getCachedXp() }.getOrNull()
        val missions = runCatching { repo.getCachedMissions() }.getOrNull()
        val history = runCatching { repo.getCachedHistory() }.getOrNull()
        val focus = runCatching { repo.getCachedFocus() }.getOrNull()
        val today = LocalDate.now(ZoneId.systemDefault())
        _state.update { s ->
            var next = s.copy(today = today)
            if (profile != null) next = next.withProfile(profile)
            if (xp != null) next = next.copy(xp = xp)
            if (missions != null) next = next.copy(missions = missions)
            if (history != null) next = next.copy(historyDays = ActivityCalendar.parseDays(history.days))
            if (focus != null) next = next.copy(focus = focus, focusLoaded = true)
            next
        }
    }

    private fun ProfileUiState.withProfile(profile: ProfileResponse) = copy(
        loading = false,
        error = null,
        questionStats = profile.questionStats,
        collectionGroups = groupCollectionStats(profile.collectionStats),
        achievements = profile.achievements,
        achievementSections = AchievementFolding.fold(profile.achievements, profile.achievementSeries),
        bookshelf = profile.bookshelf,
    )

    private suspend fun refreshProfile() {
        try {
            val profile = repo.getProfile()
            _state.update { it.withProfile(profile) }
        } catch (e: Exception) {
            _state.update {
                // Keep the cached profile on screen; only a first-ever load shows the error.
                if (!it.loading) it.copy(refreshFailed = true)
                else it.copy(loading = false, error = e.message ?: "Failed to load profile")
            }
        }
    }

    private suspend fun refreshMissions() {
        try {
            val missions = repo.getMissions()
            _state.update { it.copy(missions = missions, missionsError = null) }
            // After painting: fetch assigned puzzles ahead, so tapping one doesn't wait.
            repo.prefetchMissionPuzzles(missions)
        } catch (e: Exception) {
            _state.update {
                if (it.missions != null) it.copy(refreshFailed = true)
                else it.copy(missionsError = e.message ?: "Failed to load missions")
            }
        }
    }

    /**
     * Recount the shown missions from local attempts (on returning to the screen),
     * so a puzzle just solved on this device counts without waiting for its sync.
     */
    fun recountMissionsLocally() {
        val shown = _state.value.missions ?: return
        // A solve that already synced shows in the level too; offline the last level stays.
        viewModelScope.launch { loadXp(keepOnError = true) }
        viewModelScope.launch { loadFocus() }
        viewModelScope.launch {
            val recounted = runCatching { repo.withLocalProgress(shown) }.getOrNull() ?: return@launch
            // Skip if a reload or refresh replaced the list meanwhile.
            _state.update { if (it.missions === shown) it.copy(missions = recounted) else it }
        }
    }

    /** The focus collection; offline, the cached one (or the card stays hidden). */
    private suspend fun loadFocus() {
        runCatching { repo.getFocus() }.onSuccess { f -> _state.update { it.copy(focus = f, focusLoaded = true) } }
    }

    private suspend fun loadXp(keepOnError: Boolean = false) {
        try {
            val xp = repo.getXp()
            // An older cached answer has no cosmetics: keep the choice rather than reset it.
            if (xp.cosmetics.isNotEmpty()) {
                Cosmetics.dropLocked(xp.cosmetics.filter { it.unlocked }.groupBy({ it.kind }, { it.id }).mapValues { it.value.toSet() })
            }
            _state.update { it.copy(xp = xp, xpError = null) }
        } catch (e: Exception) {
            _state.update {
                if (keepOnError && it.xp != null) it.copy(refreshFailed = true) else it.copy(xpError = e.message ?: "Failed to load XP")
            }
        }
    }

    /** Swap [missionId] for another mission (the period's one refresh). */
    fun refreshMission(missionId: Int) {
        if (_state.value.refreshingMissionId != null) return
        _state.update { it.copy(refreshingMissionId = missionId, openError = null) }
        viewModelScope.launch {
            try {
                val missions = repo.refreshMission(missionId)
                _state.update { it.copy(missions = missions, refreshingMissionId = null) }
                runCatching { repo.prefetchMissionPuzzles(missions) }
            } catch (e: Exception) {
                _state.update {
                    it.copy(refreshingMissionId = null, openError = "Couldn't swap the mission: ${e.message ?: "unknown error"}")
                }
            }
        }
    }

    /** The heat map's year of solves, in the device's time zone; a cached map stays on failure. */
    private suspend fun refreshHistory() {
        val tz = ZoneId.systemDefault()
        val today = LocalDate.now(tz)
        try {
            val from = ActivityCalendar.rangeStart(today)
            val res = repo.getHistory(from.toString(), today.toString(), tz.id)
            _state.update { it.copy(today = today, historyDays = ActivityCalendar.parseDays(res.days), historyError = null) }
        } catch (e: Exception) {
            _state.update {
                if (it.historyDays != null) it.copy(refreshFailed = true)
                else it.copy(historyError = e.message ?: "Failed to load activity")
            }
        }
    }

    /**
     * Open an assigned mission puzzle: resume its newest unfinished attempt,
     * else start one (fetching the puzzle when it isn't cached).
     */
    fun openMissionPuzzle(questionId: String, onReady: (puzzleId: String, attemptId: String) -> Unit) {
        _state.update { it.copy(openError = null) }
        viewModelScope.launch {
            try {
                repo.listAttempts(questionId, finished = false).firstOrNull()?.let {
                    onReady(questionId, it.id)
                    return@launch
                }
                val puzzle = repo.getPuzzle(questionId)
                val engine = PuzzleEngines.forType(puzzle.puzzleType)
                if (engine == null) {
                    _state.update { it.copy(openError = "This puzzle type can't be played in the app yet") }
                    return@launch
                }
                val result = repo.createAttempt(puzzle.id, engine.extractAnswer(puzzle, emptyMap()))
                onReady(puzzle.id, result.attemptId)
            } catch (e: Exception) {
                _state.update { it.copy(openError = "Couldn't open the puzzle: ${e.message ?: "unknown error"}") }
            }
        }
    }

    private fun groupCollectionStats(rows: List<ProfileCollectionRow>): List<CollectionGroup> {
        val map = LinkedHashMap<Int, MutableList<ProfileCollectionRow>>()
        for (row in rows) map.getOrPut(row.collectionId) { mutableListOf() }.add(row)
        return map.map { (_, group) ->
            CollectionGroup(
                collectionId = group.first().collectionId,
                collectionName = group.first().collectionName,
                totalSolved = group.sumOf { it.solved },
                totalCount = group.sumOf { it.total },
                types = group.map { CollectionGroup.TypeStat(it.typeJpLabel, it.solved, it.total) },
            )
        }
    }
}
