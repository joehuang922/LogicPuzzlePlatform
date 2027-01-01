package com.puzzleplatform.player.data

import android.content.Context
import com.puzzleplatform.player.data.api.PuzzleApi
import com.puzzleplatform.player.data.local.AppDatabase
import com.puzzleplatform.player.data.local.AttemptEntity
import com.puzzleplatform.player.data.local.SnapshotEntity
import com.puzzleplatform.player.data.local.toEntity
import com.puzzleplatform.player.data.local.toModel
import com.puzzleplatform.player.data.local.toSummary
import com.puzzleplatform.player.data.model.Attempt
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.CollectionProgress
import com.puzzleplatform.player.data.model.CreateAttemptResponse
import com.puzzleplatform.player.data.model.DEFAULT_COLLECTION_ID
import com.puzzleplatform.player.data.model.Focus
import com.puzzleplatform.player.data.model.FocusResponse
import com.puzzleplatform.player.data.model.SetFocusRequest
import com.puzzleplatform.player.data.model.defaultCollection
import com.puzzleplatform.player.data.model.HistoryResponse
import com.puzzleplatform.player.data.model.Mission
import com.puzzleplatform.player.data.model.MissionsResponse
import com.puzzleplatform.player.data.model.PlayerXp
import com.puzzleplatform.player.data.model.RefreshMissionRequest
import com.puzzleplatform.player.data.model.ProfileResponse
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.RelayGroup
import com.puzzleplatform.player.puzzle.RelayPlay
import com.puzzleplatform.player.data.model.PuzzleType
import com.puzzleplatform.player.data.model.SaveSnapshotResponse
import com.puzzleplatform.player.data.model.Snapshot
import com.puzzleplatform.player.data.model.SnapshotSummary
import com.puzzleplatform.player.data.model.SolvedQuestionsResponse
import com.puzzleplatform.player.data.model.sortedForDisplay
import com.puzzleplatform.player.data.sync.SyncClock
import com.puzzleplatform.player.data.sync.SyncManager
import com.puzzleplatform.player.data.sync.SyncWorker
import com.puzzleplatform.player.puzzle.PuzzleEngines
import com.puzzleplatform.player.puzzle.PuzzleThumbnail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.util.UUID

/** A collection's relays and the player's progress through them (PuzzleRepository.relayContext). */
data class RelayContext(
    val groups: List<RelayGroup>,
    val puzzles: Map<String, Puzzle>,
    val solved: Set<String>,
    val attempted: Set<String>,
)

/**
 * Local-first data access. Reads resolve from Room whenever possible so screens
 * never block on an Aurora cold start; writes go to Room immediately (with a
 * client-generated UUID) and are pushed upstream in the background.
 *
 * For reference data that hasn't been downloaded for offline use, reads fall
 * through to the network and cache the result, so browsing still works online.
 * The public API is unchanged from the network-only version, so ViewModels are
 * unaffected.
 */
class PuzzleRepository(
    private val api: PuzzleApi,
    private val db: AppDatabase,
    private val sync: SyncManager,
    private val json: Json,
    private val context: Context,
) {
    // Session-lifetime memo of derived solved-picture thumbnails, keyed by
    // "puzzleId@updatedAt" so a server-side canonRepr edit invalidates. Bounded
    // implicitly by the number of solved picture-puzzles browsed this session.
    private val thumbnailCache = java.util.concurrent.ConcurrentHashMap<String, PuzzleThumbnail>()

    // --- Reads (local-first with network fallback for non-downloaded data) ---

    suspend fun listPuzzles(
        puzzleType: String? = null,
        srcCollection: String? = null,
        limit: Int? = null,
    ): List<Puzzle> {
        if (srcCollection != null && srcCollection != "none") {
            val collectionId = srcCollection.toIntOrNull()
            if (collectionId != null && isDownloaded(collectionId)) {
                return db.puzzleDao().listByCollection(collectionId).map { it.toModel(json) }
            }
        }
        // Not downloaded (or a general/type listing): fetch online, cache, and
        // fall back to whatever is local if the network is unavailable.
        return try {
            val puzzles = api.listPuzzles(puzzleType, srcCollection, limit).puzzles
            db.puzzleDao().upsertAll(puzzles.map { it.toEntity(json, updatedAt = null, deletedAt = null) })
            puzzles
        } catch (e: Exception) {
            val cid = srcCollection?.toIntOrNull()
            when {
                cid != null -> db.puzzleDao().listByCollection(cid).map { it.toModel(json) }
                limit != null -> db.puzzleDao().listRecent(limit).map { it.toModel(json) }
                else -> throw e
            }
        }
    }

    /**
     * One collection's puzzles already in Room, local-only (no network). Home paints
     * these the moment a collection is opened, then replaces them with [listPuzzles]'s
     * answer; for a collection that isn't downloaded it may miss puzzles this device
     * has never listed.
     */
    suspend fun getCachedCollectionPuzzles(collectionId: Int): List<Puzzle> =
        db.puzzleDao().listByCollection(collectionId).map { it.toModel(json) }

    /**
     * A list on screen brought up to date with Room, local-only: puzzles deleted or
     * moved away locally (an admin edit) drop out, and [cached] puzzles not shown yet
     * (one just created on this device) join. Shown puzzles Room doesn't hold stay,
     * so a server listing longer than the cache isn't cut short.
     */
    suspend fun mergeWithCache(
        shown: List<Puzzle>,
        cached: List<Puzzle>,
        belongs: (Puzzle) -> Boolean,
    ): List<Puzzle> {
        val rows = if (shown.isEmpty()) emptyMap() else
            shown.map { it.id }.chunked(500).flatMap { db.puzzleDao().getByIds(it) }.associateBy { it.id }
        val kept = shown.filter { p ->
            val row = rows[p.id] ?: return@filter true
            row.deletedAt == null && belongs(row.toModel(json))
        }
        val keptIds = kept.map { it.id }.toSet()
        return kept + cached.filter { it.id !in keptIds }
    }

    /**
     * The puzzles of one type already in Room, local-only (no network). Home paints
     * these the moment a type is opened, then replaces them with [listPuzzlesByType]'s
     * answer; it may miss puzzles this device has never listed.
     */
    suspend fun getCachedPuzzlesByType(puzzleType: Int): List<Puzzle> =
        db.puzzleDao().listByType(puzzleType).map { it.toModel(json) }

    /**
     * Every puzzle of one type, across collections (Home's type-first view). Online
     * first so new puzzles show, caching what it fetches; offline it falls back to
     * the puzzles of that type already in Room.
     */
    suspend fun listPuzzlesByType(puzzleType: Int): List<Puzzle> =
        try {
            val puzzles = api.listPuzzles(puzzleType = puzzleType.toString()).puzzles
            db.puzzleDao().insertMissing(puzzles.map { it.toEntity(json, updatedAt = null, deletedAt = null) })
            puzzles
        } catch (e: Exception) {
            db.puzzleDao().listByType(puzzleType).map { it.toModel(json) }.takeIf { it.isNotEmpty() } ?: throw e
        }

    /**
     * The [limit] puzzles the player most recently worked on (by latest snapshot),
     * newest first. Progress is local-first, so this reads only from Room — an empty
     * list simply means nothing has been played yet.
     */
    suspend fun listRecentlyPlayed(limit: Int): List<Puzzle> =
        db.puzzleDao().listRecentlyPlayed(limit).map { it.toModel(json) }

    suspend fun getPuzzle(id: String): Puzzle {
        db.puzzleDao().getById(id)?.let { return it.toModel(json) }
        val puzzle = api.getPuzzle(id).puzzle
        db.puzzleDao().upsert(puzzle.toEntity(json, updatedAt = null, deletedAt = null))
        return puzzle
    }

    /**
     * The solution the server now holds for [puzzle], or null when there is none; throws
     * offline. A puzzle cached before its solution was generated (a solver added later, a
     * timeout settled in the background) otherwise keeps the old row unless its collection
     * is downloaded. Ignored when the board itself changed: that solution is for the
     * edited puzzle, which reaches the device by sync.
     */
    suspend fun fetchMissingSolution(puzzle: Puzzle): JsonObject? {
        if (puzzle.solutionRepr != null) return null
        val fresh = api.getPuzzle(puzzle.id).puzzle
        val solution = fresh.solutionRepr ?: return null
        if (fresh.canonRepr != puzzle.canonRepr) return null
        db.puzzleDao().setSolution(puzzle.id, json.encodeToString(JsonObject.serializer(), solution))
        return solution
    }

    /**
     * Reference data already cached in Room, local-only (no network). Empty until the
     * first successful sync. Home reads these to paint immediately, so a cold backend
     * never blocks the first render; [listPuzzleTypes]/[listCollections] then refresh
     * from the network in the background.
     */
    suspend fun getCachedPuzzleTypes(): List<PuzzleType> =
        db.puzzleTypeDao().getAll().map { it.toModel() }

    /** Home's cached collections, default collection included, in display order. */
    suspend fun getCachedCollections(): List<Collection> =
        db.collectionDao().getAll().map { it.toModel() }.sortedForDisplay()

    suspend fun listPuzzleTypes(): List<PuzzleType> {
        return try {
            val types = api.listPuzzleTypes().puzzleTypes
            db.puzzleTypeDao().upsertAll(types.map { it.toEntity() })
            types
        } catch (e: Exception) {
            db.puzzleTypeDao().getAll().takeIf { it.isNotEmpty() }?.map { it.toModel() } ?: throw e
        }
    }

    /** The real collections (no default collection), e.g. for assigning a puzzle. */
    suspend fun listCollections(): List<Collection> =
        listHomeCollections().filter { it.id != DEFAULT_COLLECTION_ID }

    /**
     * Collections for Home: the real ones plus, when any puzzle has no collection,
     * the default collection holding them, in display order. The default collection is
     * cached in Room with the rest so it shows and plays offline too.
     */
    suspend fun listHomeCollections(): List<Collection> {
        return try {
            val res = api.listCollections()
            val collections = if (res.uncollectedCount > 0) {
                res.collections + defaultCollection(res.uncollectedCount)
            } else res.collections
            db.collectionDao().upsertAll(collections.map { it.toEntity() })
            if (res.uncollectedCount == 0) db.collectionDao().deleteById(DEFAULT_COLLECTION_ID)
            collections.sortedForDisplay()
        } catch (e: Exception) {
            getCachedCollections().takeIf { it.isNotEmpty() } ?: throw e
        }
    }

    suspend fun listAttempts(question: String, finished: Boolean? = null): List<Attempt> =
        db.attemptDao().listByQuestion(question, finished).map { entity ->
            entity.toModel(db.snapshotDao().latestForAttempt(entity.id))
        }

    suspend fun getSolvedQuestions(questionIds: List<String>): SolvedQuestionsResponse {
        if (questionIds.isEmpty()) return SolvedQuestionsResponse()
        val solved = db.attemptDao().solvedQuestions(questionIds)
        val attempted = db.attemptDao().attemptedQuestions(questionIds).filter { it !in solved }
        return SolvedQuestionsResponse(solvedQuestions = solved, attemptedQuestions = attempted)
    }

    suspend fun getCollectionProgress(collectionIds: List<Int>): List<CollectionProgress> =
        collectionIds.map { cid ->
            val puzzles = db.puzzleDao().listByCollection(cid)
            val ids = puzzles.map { it.id }
            val solved = if (ids.isEmpty()) emptyList() else db.attemptDao().solvedQuestions(ids)
            CollectionProgress(collectionId = cid, total = puzzles.size, solved = solved.size)
        }

    suspend fun getAttemptSnapshot(attemptId: String): Snapshot =
        db.snapshotDao().latestForAttempt(attemptId)?.toModel()
            ?: throw NoSuchElementException("No snapshot found for attempt $attemptId")

    suspend fun listSnapshots(attemptId: String): List<SnapshotSummary> =
        db.snapshotDao().listForAttempt(attemptId).map { it.toSummary() }

    suspend fun getSnapshotById(attemptId: String, snapshotId: String): Snapshot =
        db.snapshotDao().getById(snapshotId)?.toModel()
            ?: throw NoSuchElementException("Snapshot $snapshotId not found")

    // --- Writes (local-first; pushed upstream in the background) ---

    /** Create an attempt locally with a client-generated id and its initial snapshot. */
    suspend fun createAttempt(question: String, initialAnswer: JsonObject): CreateAttemptResponse {
        val attemptId = UUID.randomUUID().toString()
        val snapshotId = UUID.randomUUID().toString()
        val now = SyncClock.nowDatetime()
        val puzzleUpdatedAt = db.puzzleDao().getById(question)?.updatedAt

        db.attemptDao().upsert(
            AttemptEntity(
                id = attemptId,
                question = question,
                createdAt = now,
                finishedAt = null,
                synced = false,
                puzzleUpdatedAt = puzzleUpdatedAt,
            )
        )
        db.snapshotDao().upsert(
            SnapshotEntity(
                id = snapshotId,
                attempt = attemptId,
                currentAnswer = json.encodeToString(JsonObject.serializer(), initialAnswer),
                progress = 0.0,
                elapsedSeconds = 0,
                finished = false,
                createdAt = now,
                synced = false,
            )
        )
        SyncWorker.enqueue(context)
        return CreateAttemptResponse(attemptId = attemptId, snapshotId = snapshotId)
    }

    /**
     * Append a snapshot locally. On completion, sets the attempt's finished_at
     * and pushes immediately so the server can confirm any newly-unlocked
     * achievements; otherwise a background push is enqueued.
     */
    suspend fun saveSnapshot(
        attemptId: String,
        currentAnswer: JsonObject,
        progress: Double,
        elapsedSeconds: Int,
        finished: Boolean? = null,
    ): SaveSnapshotResponse {
        val snapshotId = UUID.randomUUID().toString()
        val now = SyncClock.nowDatetime()
        val isFinished = finished == true

        db.snapshotDao().upsert(
            SnapshotEntity(
                id = snapshotId,
                attempt = attemptId,
                currentAnswer = json.encodeToString(JsonObject.serializer(), currentAnswer),
                progress = progress,
                elapsedSeconds = elapsedSeconds,
                finished = isFinished,
                createdAt = now,
                synced = false,
            )
        )
        if (isFinished) {
            db.attemptDao().setFinishedAt(attemptId, now)
            // Try to sync now so achievements and XP come back; fall back to background.
            val pushed = try {
                sync.push()
            } catch (_: Exception) {
                SyncWorker.enqueue(context)
                null
            }
            return SaveSnapshotResponse(
                snapshotId = snapshotId,
                newAchievements = pushed?.newAchievements ?: emptyList(),
                xp = pushed?.xp,
            )
        }
        SyncWorker.enqueue(context)
        return SaveSnapshotResponse(snapshotId = snapshotId)
    }

    /**
     * Solved-picture thumbnails for the given puzzles, for the collection view. Only
     * puzzles that are (a) locally finished and (b) of a picture-type whose engine
     * produces a thumbnail appear in the result; everything else is silently absent.
     *
     * Derivation (JSON parse + engine render, e.g. a Tentaishow flood-fill) runs off the
     * main thread and is memoized in [thumbnailCache], keyed by puzzle id + the puzzle's
     * updatedAt so a server-side canonRepr edit (which changes the derived picture)
     * invalidates the cached image. A finished answer is itself immutable, so nothing
     * else can stale the entry.
     */
    suspend fun getSolvedThumbnails(puzzleIds: List<String>): Map<String, PuzzleThumbnail> =
        withContext(Dispatchers.Default) {
            if (puzzleIds.isEmpty()) return@withContext emptyMap()
            val answers = db.snapshotDao().finishedAnswersByQuestion(puzzleIds).associateBy { it.question }
            buildMap {
                for (id in puzzleIds) {
                    val answer = answers[id] ?: continue
                    val puzzleEntity = db.puzzleDao().getById(id) ?: continue
                    val engine = PuzzleEngines.forType(puzzleEntity.puzzleType) ?: continue
                    val key = "$id@${puzzleEntity.updatedAt}"
                    val cached = thumbnailCache[key]
                    if (cached != null) {
                        put(id, cached)
                        continue
                    }
                    val parsed = try {
                        parseAnswer(answer.currentAnswer)
                    } catch (_: Exception) {
                        continue // corrupt saved answer; skip its thumbnail
                    }
                    // Engine has no picture for this type -> leave the row without one.
                    val rendered = engine.renderThumbnail(puzzleEntity.toModel(json), parsed) ?: continue
                    thumbnailCache[key] = rendered
                    put(id, rendered)
                }
            }
        }

    // --- Profile (server-computed; the last answer is cached so the screen paints at once) ---

    private val profileCache by lazy { context.getSharedPreferences("profile", Context.MODE_PRIVATE) }

    private fun <T> cachePut(key: String, serializer: KSerializer<T>, value: T) {
        profileCache.edit().putString(key, json.encodeToString(serializer, value)).apply()
    }

    private fun <T> cacheGet(key: String, serializer: KSerializer<T>): T? {
        val raw = profileCache.getString(key, null) ?: return null
        return runCatching { json.decodeFromString(serializer, raw) }.getOrNull()
    }

    /** Fetch the profile from the server, caching it for [getCachedProfile]. */
    suspend fun getProfile(): ProfileResponse =
        api.getProfile(PLAYER_ID).also { cachePut(KEY_PROFILE, ProfileResponse.serializer(), it) }

    /** The last fetched profile, local-only; null before the first fetch. */
    suspend fun getCachedProfile(): ProfileResponse? = withContext(Dispatchers.IO) {
        cacheGet(KEY_PROFILE, ProfileResponse.serializer())
    }

    suspend fun getHistory(from: String, to: String, tz: String): HistoryResponse =
        api.getHistory(PLAYER_ID, from, to, tz).also { cachePut(KEY_HISTORY, HistoryResponse.serializer(), it) }

    /** The last fetched activity history, local-only (its range may end before today). */
    suspend fun getCachedHistory(): HistoryResponse? = withContext(Dispatchers.IO) {
        cacheGet(KEY_HISTORY, HistoryResponse.serializer())
    }

    /** Total XP, overall level and per-type mastery (counted by the server), cached for [getCachedXp]. */
    suspend fun getXp(): PlayerXp =
        api.getXp(PLAYER_ID).also { cachePut(KEY_XP, PlayerXp.serializer(), it) }

    /** The last fetched XP, local-only; null before the first fetch. */
    suspend fun getCachedXp(): PlayerXp? = withContext(Dispatchers.IO) {
        cacheGet(KEY_XP, PlayerXp.serializer())
    }

    /** The focus collection (counted by the server), cached for [getCachedFocus]. */
    suspend fun getFocus(): Focus? =
        api.getFocus(PLAYER_ID).also { cachePut(KEY_FOCUS, FocusResponse.serializer(), it) }.focus

    /** The last fetched focus, local-only; null before the first fetch or with no focus. */
    suspend fun getCachedFocus(): Focus? = withContext(Dispatchers.IO) {
        cacheGet(KEY_FOCUS, FocusResponse.serializer())?.focus
    }

    /**
     * Make a sealed collection the focus (pausing the current one), or clear it with
     * null. Online only; throws with the API's reason ("not sealed", ...).
     */
    suspend fun setFocus(collectionId: Int?): Focus? {
        val res = try {
            api.setFocus(SetFocusRequest(PLAYER_ID, collectionId))
        } catch (e: retrofit2.HttpException) {
            throw IllegalStateException(apiErrorMessage(e) ?: e.message(), e)
        }
        cachePut(KEY_FOCUS, FocusResponse.serializer(), res)
        return res.focus
    }

    /** The "error" field of an API error body, if any. */
    private fun apiErrorMessage(e: retrofit2.HttpException): String? {
        val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull() ?: return null
        return runCatching {
            (json.parseToJsonElement(raw) as JsonObject)["error"]
                ?.let { el -> (el as kotlinx.serialization.json.JsonPrimitive).content }
        }.getOrNull()
    }

    private val missionCache by lazy { context.getSharedPreferences("missions", Context.MODE_PRIVATE) }

    /**
     * Current day/week/month missions in the device's time zone, with local solves
     * merged in ([withLocalProgress]). Offline, the last fetched set still running is
     * shown from the cache.
     */
    suspend fun getMissions(): List<Mission> {
        val missions = try {
            api.getMissions(PLAYER_ID, java.time.ZoneId.systemDefault().id).missions
                .also(::cacheMissions)
        } catch (e: Exception) {
            cachedMissions() ?: throw e
        }
        return withLocalProgress(missions)
    }

    /**
     * The last fetched missions whose period hasn't ended, with local solves merged in;
     * local-only, null before the first fetch. The Profile paints these before [getMissions]
     * answers.
     */
    suspend fun getCachedMissions(): List<Mission>? {
        val cached = withContext(Dispatchers.IO) { cachedMissions() } ?: return null
        return withLocalProgress(cached)
    }

    /**
     * Fetch into Room every puzzle [missions] assign that isn't there yet, so opening
     * one from the Profile starts at once instead of waiting on the server. Best-effort:
     * a failed fetch is skipped (opening that puzzle then fetches it as before).
     */
    suspend fun prefetchMissionPuzzles(missions: List<Mission>) {
        for (id in missions.mapNotNull { it.questionId }.distinct()) {
            if (db.puzzleDao().getById(id) != null) continue
            runCatching {
                val puzzle = api.getPuzzle(id).puzzle
                db.puzzleDao().insertMissing(listOf(puzzle.toEntity(json, updatedAt = null, deletedAt = null)))
            }
        }
    }

    /** Swap one mission for another (once per period, server-side); answers with the current missions. */
    suspend fun refreshMission(missionId: Int): List<Mission> {
        val missions = try {
            api.refreshMission(
                RefreshMissionRequest(PLAYER_ID, missionId, java.time.ZoneId.systemDefault().id)
            ).missions
        } catch (e: retrofit2.HttpException) {
            // Surface the API's reason ("already used", "nothing left to swap to").
            throw IllegalStateException(apiErrorMessage(e) ?: e.message(), e)
        }
        cacheMissions(missions)
        return withLocalProgress(missions)
    }

    /**
     * [missions] with progress counted from local attempts too, so a solve on this
     * device shows at once, before its sync lands (see [LocalMissionProgress]).
     */
    suspend fun withLocalProgress(missions: List<Mission>): List<Mission> {
        if (missions.isEmpty()) return missions
        val starts = missions.mapNotNull { LocalMissionProgress.toSqlDateTime(it.startsAt) }
        val ends = missions.mapNotNull { LocalMissionProgress.toSqlDateTime(it.endsAt) }
        if (starts.isEmpty() || ends.isEmpty()) return missions
        val finishes = db.attemptDao().finishesBetween(starts.min(), ends.max()).map {
            LocalMissionProgress.Finish(it.question, it.typeId, it.difficulty, it.finishedAt, it.collection)
        }
        val assigned = missions.mapNotNull { it.questionId }.distinct()
        val latest = if (assigned.isEmpty()) emptyMap() else
            db.snapshotDao().latestProgressByQuestion(assigned).associate { it.question to it.progress }
        return missions.map { LocalMissionProgress.apply(it, finishes, latest) }
    }

    private fun cacheMissions(missions: List<Mission>) {
        missionCache.edit()
            .putString("missions", json.encodeToString(MissionsResponse.serializer(), MissionsResponse(missions)))
            .apply()
    }

    /** The cached missions whose period hasn't ended; null when there's no cache. */
    private fun cachedMissions(): List<Mission>? {
        val raw = missionCache.getString("missions", null) ?: return null
        val cached = runCatching { json.decodeFromString(MissionsResponse.serializer(), raw).missions }
            .getOrNull() ?: return null
        val now = java.time.Instant.now()
        return cached.filter { m ->
            runCatching { java.time.Instant.parse(m.endsAt).isAfter(now) }.getOrDefault(false)
        }
    }

    /** Parse a snapshot's stringified currentAnswer into a JsonObject. */
    fun parseAnswer(currentAnswer: String): JsonObject =
        json.parseToJsonElement(currentAnswer) as JsonObject

    // --- Offline collection management (delegate to the sync engine) ---

    suspend fun downloadCollection(collectionId: Int) = sync.downloadCollection(collectionId)

    suspend fun refreshCollection(collectionId: Int) = sync.refreshCollection(collectionId)

    /**
     * Best-effort two-way sync of every offline-downloaded collection: push any
     * local progress upstream first, then refresh each collection's reference data
     * (server-side puzzle edits/additions/deletions), then pull cross-device
     * progress for every puzzle in one incremental request. This is the primary path by which both content edits and progress
     * made on another device reach an already-downloaded puzzle. A failure on one
     * collection is swallowed so the rest still refresh.
     */
    suspend fun refreshDownloadedCollections() {
        // Push local progress first so a round-trip pull sees our latest state too.
        try {
            sync.push()
        } catch (_: Exception) {
            // Offline or cold start; the pull below is still non-destructive.
        }
        for (id in db.collectionDownloadDao().getAll().map { it.collectionId }) {
            try {
                sync.refreshCollection(id)
            } catch (_: Exception) {
                // Offline or a transient server error; leave this collection as-is.
            }
        }
        try {
            sync.pullProgress()
        } catch (_: Exception) {
            // Offline or transient; the cursor didn't move, so the next pull retries.
        }
    }

    /**
     * True if the puzzle has been edited server-side since this attempt started
     * (local puzzle updatedAt is newer than the attempt's recorded version).
     * Drives the non-destructive "puzzle was updated" notice on the Play screen.
     */
    suspend fun isPuzzleEditedSinceAttempt(puzzleId: String, attemptId: String): Boolean {
        val attempt = db.attemptDao().getById(attemptId) ?: return false
        val puzzle = db.puzzleDao().getById(puzzleId) ?: return false
        val started = attempt.puzzleUpdatedAt
        val current = puzzle.updatedAt
        return started != null && current != null && current > started
    }

    /** Refresh the attempt's recorded puzzle version after an opt-in reload. */
    suspend fun currentPuzzleUpdatedAt(puzzleId: String): String? =
        db.puzzleDao().getById(puzzleId)?.updatedAt

    // --- Question relays (docs/relay/relay.md, Phase 4) ---

    /**
     * A collection's relays: from the server when [online] (Room then holds exactly
     * them), else from Room; a network failure falls back to Room too. An offline
     * device knows the relays of every collection it opened or downloaded online.
     */
    suspend fun relayGroups(collectionId: Int, online: Boolean): List<RelayGroup> = withContext(Dispatchers.IO) {
        val dao = db.relayGroupDao()
        if (online) {
            try {
                val groups = api.listRelayGroups(collectionId).groups
                dao.replaceCollection(collectionId, groups.map { it.toEntity(json) })
                return@withContext groups
            } catch (_: Exception) {
                // Offline, or relays not set up on the server: what Room has.
            }
        }
        dao.listByCollection(collectionId).mapNotNull { it.toModel(json) }
    }

    /**
     * What relay play needs for a collection: its relays (live members only), their
     * puzzles, and what the player has solved and started among them, all from Room
     * (progress is local-first). Null when the collection has no relay.
     * [online]: refresh the relays from the server first (Home); Play reads Room, and
     * asks the server in the background once a session ([firstRelayAsk]).
     */
    suspend fun relayContext(collectionId: Int?, online: Boolean): RelayContext? {
        if (collectionId == null || collectionId <= 0) return null
        val groups = relayGroups(collectionId, online)
        if (groups.isEmpty()) return null
        val ids = groups.flatMap { g -> g.members.map { it.puzzleId } }.distinct()
        val rows = ids.chunked(500).flatMap { db.puzzleDao().getByIds(it) }.associateBy { it.id }
        val puzzles = LinkedHashMap<String, Puzzle>()
        val unknown = mutableSetOf<String>()
        for (id in ids) {
            val row = rows[id]
            when {
                row == null -> runCatching { getPuzzle(id) }.onSuccess { puzzles[id] = it }.onFailure { unknown += id }
                row.deletedAt == null -> puzzles[id] = row.toModel(json)
            }
        }
        // A member this device can't read (offline, never listed) still counts, so the
        // chain around it keeps its locks.
        val live = RelayPlay.liveGroups(groups, puzzles.keys + unknown)
        if (live.isEmpty()) return null
        val progress = getSolvedQuestions(ids)
        return RelayContext(live, puzzles, progress.solvedQuestions.toSet(), progress.attemptedQuestions.toSet())
    }

    // Collections whose relays Play has already asked the server for this session.
    private val relaysAsked = java.util.concurrent.ConcurrentHashMap.newKeySet<Int>()

    /** True the first time this session Play asks about [collectionId]'s relays. */
    fun firstRelayAsk(collectionId: Int): Boolean = relaysAsked.add(collectionId)

    /** Whether a relay question's carried digits still have to be shown arriving (once). */
    fun takeRelayArrival(puzzleId: String): Boolean {
        val prefs = context.getSharedPreferences("relay", Context.MODE_PRIVATE)
        val key = "arrived.$puzzleId"
        if (prefs.getBoolean(key, false)) return false
        prefs.edit().putBoolean(key, true).apply()
        return true
    }

    private suspend fun isDownloaded(collectionId: Int): Boolean =
        db.collectionDownloadDao().getById(collectionId) != null

    companion object {
        // No auth on the backend; the web client hardcodes player id = 1, so we match it.
        const val PLAYER_ID = 1

        private const val KEY_PROFILE = "profile"
        private const val KEY_XP = "xp"
        private const val KEY_FOCUS = "focus"
        private const val KEY_HISTORY = "history"
    }
}
