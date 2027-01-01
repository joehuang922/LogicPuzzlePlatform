package com.puzzleplatform.player.data.model

import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonEncoder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Data classes mirroring the web client's API contract
 * (player/frontend/src/api/client.ts). Field names match the API's camelCase
 * JSON exactly, so no @SerialName is needed.
 */

@Serializable
data class Puzzle(
    val id: String,
    val puzzleType: Int,
    val puzzleTypeName: String,
    val puzzleTypeJpLabel: String,
    val title: String? = null,
    val author: String? = null,
    val difficulty: Int,
    val width: Int? = null,
    val height: Int? = null,
    // Arbitrary per-type puzzle JSON; parsed by the matching PuzzleEngine.
    // The API stores this stringified and passes it through untouched, so it
    // arrives over the wire as a JSON *string*, not a nested object.
    @Serializable(with = StringifiedJsonObjectSerializer::class)
    val canonRepr: JsonObject,
    val srcCollection: Int? = null,
    val srcCollectionName: String? = null,
    val srcCollectionCoverSrc: String? = null,
    // MySQL BOOLEAN comes back over the Data API as 0/1 or a bool; tolerate both.
    @Serializable(with = FlexibleBooleanSerializer::class)
    val special: Boolean = false,
    // Auto-solve gate output (docs/auto-solve). The stored solution, delivered like
    // canonRepr (stringified over the wire, so the same serializer applies); null for
    // types with no solver or puzzles predating the gate/backfill. Backs the offline
    // "reveal" fallback when the on-device hinter finds no logical next step.
    @Serializable(with = StringifiedJsonObjectSerializer::class)
    val solutionRepr: JsonObject? = null,
    // The gate's verdict: "unique", or "multiple" / "none" / "unknown" for a board flagged
    // for editorial review; null for types with no solver. Shown by the Admin browser only
    // (not cached in Room).
    val validationStatus: String? = null,
)

@Serializable
data class PuzzleResponse(val puzzle: Puzzle)

/** A label cell of a relay member (docs/relay); combo sudoku uses whole-board cells. */
@Serializable
data class RelayGroupLabel(
    val label: String,
    val r: Int,
    val c: Int,
    /** "out": the digit leaves this question; "in": it was carried in (a given). */
    val role: String,
)

@Serializable
data class RelayGroupMember(val puzzleId: String, val labels: List<RelayGroupLabel> = emptyList())

/** A question relay (GET /relay-groups): consecutive questions linked by label cells. */
@Serializable
data class RelayGroup(
    val id: Int,
    val srcCollection: Int,
    val name: String? = null,
    /** In chain order. */
    val members: List<RelayGroupMember> = emptyList(),
)

@Serializable
data class RelayGroupsResponse(val groups: List<RelayGroup> = emptyList())

/** A relay a solve completed, as the XP report gives it. */
@Serializable
data class RelayCompleted(
    val groupId: Int,
    val name: String? = null,
    val length: Int = 0,
    val members: Int = 0,
    val xp: Int = 0,
)

@Serializable
data class PuzzleListResponse(val puzzles: List<Puzzle>)

@Serializable
data class Collection(
    val id: Int,
    val name: String,
    val publisher: String? = null,
    val publishAt: String? = null,
    val coverSrc: String? = null,
    val puzzleCount: Int,
    // Closed to new puzzles: left out of the admin create / move-to pickers, and
    // tagged "Sealed" wherever a collection is listed. Room caches it.
    val sealed: Boolean = false,
    // Network only; the admin screens read them from the server.
    val publisherId: Int? = null,
    // The collection's own difficulty scale size; null inherits the publisher's.
    val difficultyScale: Int? = null,
    // [difficultyScale], else the publisher's: the scale the parser is told.
    val effectiveDifficultyScale: Int? = null,
)

@Serializable
data class CollectionListResponse(
    val collections: List<Collection>,
    // Puzzles with no collection; Home lists them as the default collection.
    val uncollectedCount: Int = 0,
)

// --- Admin authoring DTOs ---

/** POST /collections body. Mirrors createCollection in frontend/src/api/client.ts. */
@Serializable
data class CreateCollectionRequest(
    val name: String,
    val publisherId: Int? = null,
    val difficultyScale: Int? = null,
    // ISO date (YYYY-MM-DD), matching the web admin's date input.
    val publishAt: String? = null,
    val coverSrc: String? = null,
)

/** [coverSrc] is the stored cover: an outside URL comes back as the server's own copy. */
@Serializable
data class CreateCollectionResponse(val id: Int, val coverSrc: String? = null)

/**
 * PATCH /collections/{id} body, the admin edit. Mirrors updateCollection in
 * frontend/src/api/client.ts. Every field is sent; a null optional one is cleared.
 */
@Serializable
data class UpdateCollectionRequest(
    val name: String,
    // 0 = none: the client's JSON leaves nulls out, and a left-out field is kept.
    val publisherId: Int,
    // 0 = none (inherit the publisher's).
    val difficultyScale: Int,
    val publishAt: String?,
    val coverSrc: String?,
    val sealed: Boolean,
)

@Serializable
data class UpdateCollectionResponse(val collection: Collection)

/**
 * POST /puzzles body. The server runs the solver gate and rejects a puzzle with
 * no / multiple / unprovable solution (400), so each create is self-validating.
 * canonRepr is the per-type puzzle JSON (sudoku: { hints: Int[9][9] }).
 */
@Serializable
data class CreatePuzzleRequest(
    val puzzleType: Int,
    val difficulty: Int,
    val canonRepr: JsonObject,
    val title: String? = null,
    val author: String? = null,
    val width: Int? = null,
    val height: Int? = null,
    val srcCollection: Int? = null,
    val special: Boolean? = null,
    // Admin override: skip the solver gate and register as "unknown" (flagged for review).
    val allowUnverified: Boolean? = null,
)

@Serializable
data class CreatePuzzleResponse(val id: String)

/**
 * PATCH /puzzles/{id} body. The API updates only the fields present, and the app's Json
 * drops nulls (explicitNulls = false), so a field that can be cleared is never null
 * here: the metadata is always sent, with a blank [title] / [author] and a 0
 * [srcCollection] stored as NULL (the API treats them as falsy). [canonRepr] (with its
 * [width] / [height]) is sent only when the board changed, so a metadata-only save
 * doesn't re-run the solver gate.
 */
@Serializable
data class UpdatePuzzleRequest(
    val title: String,
    val author: String,
    val difficulty: Int,
    val srcCollection: Int,
    val special: Boolean,
    val canonRepr: JsonObject? = null,
    val width: Int? = null,
    val height: Int? = null,
    // Admin override: skip the solver gate and store as "unknown" (flagged for review).
    val allowUnverified: Boolean? = null,
)

/**
 * PATCH /puzzles/{id} body for the admin browser's bulk actions: only the fields given
 * change (nulls are dropped), so a bulk difficulty or move never touches the title,
 * author or board. A 0 [srcCollection] stores NULL (uncollected), as in [UpdatePuzzleRequest].
 */
@Serializable
data class PuzzleFieldsPatch(
    val difficulty: Int? = null,
    val srcCollection: Int? = null,
)

/** POST <PARSER_URL> body: a base64 image + the puzzle type to parse it as. */
@Serializable
data class ParseImageRequest(
    val image: String,
    val puzzleType: Int,
    // The target collection's effectiveDifficultyScale: the scale size the parser
    // assumes when a page prints a difficulty level without its maximum.
    val difficultyScale: Int? = null,
)

/**
 * A publisher collections belong to. [difficultyScale] is how many difficulty
 * levels it prints (5 for ★★☆☆☆); its collections inherit it.
 */
@Serializable
data class Publisher(
    val id: Int,
    val name: String,
    val difficultyScale: Int? = null,
    val collectionCount: Int = 0,
)

@Serializable
data class PublisherListResponse(val publishers: List<Publisher>)

@Serializable
data class PublisherResponse(val publisher: Publisher)

/** POST /publishers and PATCH /publishers/{id}; difficultyScale 0 = none. */
@Serializable
data class PublisherRequest(val name: String, val difficultyScale: Int)

/** Difficulty scale sizes the API accepts (see player/api/src/lib/difficultyScale.ts). */
const val MIN_DIFFICULTY_SCALE = 3
const val MAX_DIFFICULTY_SCALE = 20

/** The difficulty scale typed in a field: blank is 0 (none), else a size in range, or null when invalid. */
fun parseDifficultyScaleInput(text: String): Int? {
    val t = text.trim()
    if (t.isEmpty()) return 0
    val n = t.toIntOrNull() ?: return null
    return n.takeIf { it in MIN_DIFFICULTY_SCALE..MAX_DIFFICULTY_SCALE }
}

/**
 * Parser response: { canon: <per-type puzzle JSON>, metadata: { title, author, difficulty } }
 * (sudoku canon: { hints: ... }). [metadata] is absent from older parser builds.
 */
@Serializable
data class ParseImageResponse(val canon: JsonObject, val metadata: ParsedMetadata? = null)

/**
 * Best-effort title / author / difficulty (1..5) the parser read from around the
 * board; any may be null.
 */
/**
 * POST <PARSER_URL> body asking which clues of a board the solver gate proved unsolvable
 * were misread (parsers/src/puzzle_parsers/diagnose). [mode] is always "diagnose".
 */
@Serializable
data class DiagnoseRequest(val mode: String, val puzzleType: Int, val canon: JsonObject)

/** [diagnosis] is null for a puzzle type the parser can't diagnose. */
@Serializable
data class DiagnoseResponse(val diagnosis: Diagnosis? = null)

/**
 * [suspects]: clues that, if misread alone, explain the rejection, each with the values
 * that would fit there instead (type-specific JSON, closest to the read first).
 * [conflict]: a small set of clues that can't all hold; the misreads are among them.
 * Both 0-based (row, col).
 */
@Serializable
data class Diagnosis(
    val suspects: List<DiagnosisSuspect> = emptyList(),
    val conflict: List<DiagnosisCell> = emptyList(),
)

@Serializable
data class DiagnosisSuspect(val row: Int, val col: Int, val fits: List<JsonObject> = emptyList())

@Serializable
data class DiagnosisCell(val row: Int, val col: Int)

@Serializable
data class ParsedMetadata(val title: String? = null, val author: String? = null, val difficulty: Int? = null)

@Serializable
data class PuzzleType(
    val id: Int,
    val name: String,
    val jpLabel: String,
    val rule: String,
    // Live puzzles of the type; null when read from the Room cache, which doesn't
    // store it (Home's type view then lists every type).
    val puzzleCount: Int? = null,
    // Experimental, reader-invented type from a single magazine appearance (few puzzles,
    // not published periodically). Listed after every other type.
    val incubating: Boolean = false,
)

/** Type order for every list: regular types by id, then incubating ones by id. */
fun List<PuzzleType>.inTypeOrder(): List<PuzzleType> = sortedWith(compareBy({ it.incubating }, { it.id }))

@Serializable
data class PuzzleTypeListResponse(val puzzleTypes: List<PuzzleType>)

@Serializable
data class Attempt(
    val id: String,
    val createdAt: String,
    val latestProgress: Double = 0.0,
    val latestElapsedSeconds: Int = 0,
)

@Serializable
data class AttemptListResponse(val attempts: List<Attempt>)

@Serializable
data class SolvedQuestionsResponse(
    val solvedQuestions: List<String> = emptyList(),
    val attemptedQuestions: List<String> = emptyList(),
)

@Serializable
data class CollectionProgress(
    val collectionId: Int,
    val total: Int,
    val solved: Int,
)

@Serializable
data class CollectionProgressResponse(val collectionProgress: List<CollectionProgress>)

@Serializable
data class CreateAttemptRequest(
    val player: Int,
    val question: String,
    val initialAnswer: JsonObject,
    // Client-generated ids so an attempt can be created offline and replayed.
    val attemptId: String? = null,
    val snapshotId: String? = null,
)

@Serializable
data class CreateAttemptResponse(
    val attemptId: String,
    val snapshotId: String,
)

@Serializable
data class Snapshot(
    val id: String,
    val attempt: String,
    // Stored as a stringified JSON column server-side; parse on demand.
    val currentAnswer: String,
    val progress: Double = 0.0,
    val elapsedSeconds: Int = 0,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val finished: Boolean = false,
    val createdAt: String,
)

@Serializable
data class SnapshotResponse(val snapshot: Snapshot)

@Serializable
data class SnapshotSummary(
    val id: String,
    val progress: Double = 0.0,
    val elapsedSeconds: Int = 0,
    val createdAt: String,
)

@Serializable
data class SnapshotSummaryListResponse(val snapshots: List<SnapshotSummary>)

@Serializable
data class SaveSnapshotRequest(
    val currentAnswer: JsonObject,
    val progress: Double,
    val elapsedSeconds: Int,
    val finished: Boolean? = null,
    // Client-generated id so an offline save replays idempotently on sync.
    val snapshotId: String? = null,
)

// --- Offline sync DTOs ---

/** One puzzle's change-detection info from GET /collections/{id}/manifest. */
@Serializable
data class ManifestPuzzle(
    val id: String,
    val updatedAt: String? = null,
    val deletedAt: String? = null,
)

@Serializable
data class CollectionManifestResponse(val puzzles: List<ManifestPuzzle> = emptyList())

@Serializable
data class SyncSnapshotInput(
    val id: String,
    val currentAnswer: JsonObject,
    val progress: Double,
    val elapsedSeconds: Int,
    val finished: Boolean = false,
    val createdAt: String,
)

@Serializable
data class SyncAttemptInput(
    val id: String,
    val question: String,
    val createdAt: String,
    val snapshots: List<SyncSnapshotInput> = emptyList(),
)

@Serializable
data class SyncRequest(
    val player: Int,
    val attempts: List<SyncAttemptInput> = emptyList(),
)

/** One attempt from GET /sync whose row changed in the pulled window. */
@Serializable
data class ChangedAttempt(
    val id: String,
    val question: String,
    val createdAt: String,
    val finishedAt: String? = null,
)

/**
 * One page of GET /sync: the player's progress changed in (since, until].
 * Attempts come on the first page; snapshots are paged, [next] is the cursor
 * for the following page and null on the last one.
 */
@Serializable
data class ProgressChangesResponse(
    val attempts: List<ChangedAttempt> = emptyList(),
    val snapshots: List<Snapshot> = emptyList(),
    val until: String,
    val next: String? = null,
)

@Serializable
data class SyncResponse(
    val syncedAttemptIds: List<String> = emptyList(),
    val syncedSnapshotIds: List<String> = emptyList(),
    val newAchievements: List<AchievementUnlock> = emptyList(),
    /** The XP report for the puzzles this push finished; null when none. */
    val xp: SolveXp? = null,
)

@Serializable
data class AchievementUnlock(
    val id: String,
    val name: String,
    val description: String,
    val icon: String,
    val category: String,
    /** The series this level belongs to ("Puzzles solved"); tier is its 1-based level. */
    val seriesName: String? = null,
    val tier: Int? = null,
    val tierCount: Int? = null,
    val unlockedAt: String? = null,
)

@Serializable
data class SaveSnapshotResponse(
    val snapshotId: String,
    val newAchievements: List<AchievementUnlock> = emptyList(),
    val xp: SolveXp? = null,
)

@Serializable
data class ProfileQuestionStat(
    val typeId: Int,
    val typeName: String,
    val typeJpLabel: String,
    val total: Int,
    val solved: Int,
    val tried: Int,
)

@Serializable
data class ProfileCollectionRow(
    val collectionId: Int,
    val collectionName: String,
    val typeId: Int,
    val typeName: String,
    val typeJpLabel: String,
    val total: Int,
    val solved: Int,
)

@Serializable
data class ProfileAchievement(
    val id: String,
    val name: String,
    val description: String,
    val icon: String,
    val category: String,
    /** Series id; levels of one series fold into one row (AchievementFolding). */
    val series: String = "",
    /** 1-based level within the series, unlocked once its progress reaches threshold. */
    val tier: Int = 1,
    val threshold: Int = 1,
    val unlocked: Boolean = false,
    val unlockedAt: String? = null,
)

@Serializable
data class ProfileAchievementSeries(
    val id: String,
    val name: String,
    val category: String,
    /** The series' measure today (puzzles solved, types tried, ...). */
    val progress: Int = 0,
)

/** A periodic mission (GET /profile/missions); period is "day", "week" or "month". */
@Serializable
data class Mission(
    val id: Int,
    val period: String,
    val slot: Int = 0,
    val periodStart: String,
    val startsAt: String,
    val endsAt: String,
    val kind: String,
    val typeId: Int? = null,
    val description: String,
    /** Assigned-puzzle missions only: the puzzle to open, its title and size pill ("BIG" / "GIANT"). */
    val questionId: String? = null,
    val questionTitle: String? = null,
    val size: String? = null,
    val progress: Int,
    val target: Int,
    /** Assigned-puzzle missions only: progress on the puzzle (0..1) from its latest snapshot. */
    val puzzleProgress: Double? = null,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val completed: Boolean = false,
    val completedAt: String? = null,
    /** This mission was refreshed (the period's one refresh). */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val refreshed: Boolean = false,
    /** Changeable (a type or an assigned puzzle), open, and the period's refresh unused. */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val refreshable: Boolean = false,
    /** XP the mission earns. */
    val xp: Int = 0,
    /** Drawn from the player's focus collection: only its solves count. */
    val collectionId: Int? = null,
    val collectionName: String? = null,
    /** Added by the focus collection on top of the normal set; the set bonus doesn't need it. */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val extra: Boolean = false,
)

/**
 * The player's focus collection (GET/PUT /profile/focus): a sealed collection that
 * adds missions of its own to each new period. status is "active", "paused" or "completed".
 */
@Serializable
data class Focus(
    val collectionId: Int,
    val name: String,
    val coverSrc: String? = null,
    val publisher: String? = null,
    val status: String,
    val startedAt: String,
    val completedAt: String? = null,
    val solved: Int = 0,
    val total: Int = 0,
    val solvedAtStart: Int = 0,
    /** Mostly BIG/GIANT puzzles: missions ask for one of them a week. */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val giant: Boolean = false,
    /** Puzzles first solved since the focus started. */
    val solvedSinceStart: Int = 0,
    /** "YYYY-MM-DD" at the pace since it started; null while too early to tell. */
    val projectedFinish: String? = null,
    /** The book's total solve XP, and its quarter milestones. */
    val bookXp: Int = 0,
    val milestones: List<FocusMilestone> = emptyList(),
) {
    val active: Boolean get() = status == "active"

    /** The next milestone that still pays, if any. */
    val nextMilestone: FocusMilestone? get() = milestones.firstOrNull { !it.reached && !it.beforeFocus }
}

/** A quarter of the focus book: solving [count] puzzles pays [xp] (0 if passed before the focus). */
@Serializable
data class FocusMilestone(
    val percent: Int,
    val count: Int,
    val xp: Int = 0,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val reached: Boolean = false,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val beforeFocus: Boolean = false,
)

@Serializable
data class FocusResponse(val focus: Focus? = null)

/** PUT /profile/focus body; a null [collectionId] clears the focus. */
@Serializable
data class SetFocusRequest(val player: Int, val collectionId: Int?)

@Serializable
data class MissionsResponse(val missions: List<Mission> = emptyList())

/** A puzzle type's mastery (GET /profile/xp): XP from its solves and the level it reached. */
@Serializable
data class TypeMastery(
    val typeId: Int,
    val label: String,
    val xp: Int,
    val solved: Int,
    val level: Int,
    val levelStartXp: Int,
    val nextLevelXp: Int,
)

/** XP for one mission and for a whole period's set, keyed "day" / "week" / "month". */
@Serializable
data class XpRewards(
    val mission: Map<String, Int> = emptyMap(),
    val setBonus: Map<String, Int> = emptyMap(),
)

/** GET /profile/xp: total XP and overall level; levelStartXp / nextLevelXp bound the current level. */
@Serializable
data class PlayerXp(
    val total: Int,
    val level: Int,
    val levelStartXp: Int,
    val nextLevelXp: Int,
    val fromSolves: Int = 0,
    val fromMissions: Int = 0,
    val fromSetBonuses: Int = 0,
    /** Focus-collection milestones. */
    val fromCampaigns: Int = 0,
    /** Completed question relays. */
    val fromRelays: Int = 0,
    /** Types with at least one solve, most XP first. */
    val mastery: List<TypeMastery> = emptyList(),
    val rewards: XpRewards = XpRewards(),
    /** Themes, line styles, frames and titles, with what unlocks each. */
    val cosmetics: List<CosmeticView> = emptyList(),
)

/** The finished puzzle's type in a [SolveXp]: its mastery now and the level before. */
@Serializable
data class SolveTypeXp(
    val typeId: Int,
    val label: String,
    val xp: Int,
    val earned: Int = 0,
    val level: Int,
    val levelStartXp: Int,
    val nextLevelXp: Int,
    val previousLevel: Int,
)

/**
 * What finishing a puzzle earned (sent back with the sync push that finished it):
 * the XP gained, the overall level now and before, the type's mastery, and the
 * cosmetics the gain unlocked.
 */
@Serializable
data class SolveXp(
    /** All XP gained: solve XP plus missions and set bonuses the solve completed. */
    val earned: Int,
    val fromSolves: Int = 0,
    val fromMissions: Int = 0,
    /** Focus-collection milestones these solves reached. */
    val fromCampaigns: Int = 0,
    /** Relay bonuses these solves earned, and the relays they completed (docs/relay). */
    val fromRelays: Int = 0,
    val relaysCompleted: List<RelayCompleted> = emptyList(),
    val total: Int,
    val level: Int,
    val levelStartXp: Int,
    val nextLevelXp: Int,
    val previousLevel: Int,
    val type: SolveTypeXp,
    val unlocked: List<CosmeticView> = emptyList(),
)

/** A cosmetic and whether the player has unlocked it (ids: see ui/theme/Cosmetics.kt). */
@Serializable
data class CosmeticView(
    val id: String,
    /** "theme", "line", "frame" or "title". */
    val kind: String,
    val name: String,
    /** What unlocks it, e.g. "Level 12" or "Nonogram mastery 8". */
    val requirement: String,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val unlocked: Boolean = false,
)

/** POST /profile/missions/refresh: swap one mission for another, once per period. */
@Serializable
data class RefreshMissionRequest(val player: Int, val missionId: Int, val tz: String)

@Serializable
data class ProfilePlayer(val id: Int, val name: String)

@Serializable
data class ProfileResponse(
    val player: ProfilePlayer,
    val questionStats: List<ProfileQuestionStat> = emptyList(),
    val collectionStats: List<ProfileCollectionRow> = emptyList(),
    val achievements: List<ProfileAchievement> = emptyList(),
    val achievementSeries: List<ProfileAchievementSeries> = emptyList(),
    /** Every sealed collection, for the profile's bookshelf. */
    val bookshelf: List<ShelfBook> = emptyList(),
)

/** A sealed collection on the bookshelf: in colour once finished (whenever). */
@Serializable
data class ShelfBook(
    val collectionId: Int,
    val name: String,
    val coverSrc: String? = null,
    val publisher: String? = null,
    val solved: Int = 0,
    val total: Int = 0,
    @Serializable(with = FlexibleBooleanSerializer::class)
    val finished: Boolean = false,
    /** The player's focus now. */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val focus: Boolean = false,
    /** Finished while it was the focus. */
    @Serializable(with = FlexibleBooleanSerializer::class)
    val campaignCompleted: Boolean = false,
)

/**
 * The RDS Data API returns MySQL BOOLEAN as 0/1, but the same field may be a
 * real JSON boolean elsewhere. Accept integers, booleans, or numeric strings.
 */
object FlexibleBooleanSerializer : KSerializer<Boolean> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("FlexibleBoolean", PrimitiveKind.BOOLEAN)

    override fun deserialize(decoder: Decoder): Boolean {
        val jsonDecoder = decoder as? JsonDecoder
            ?: return decoder.decodeBoolean()
        val element = jsonDecoder.decodeJsonElement()
        val primitive = element as? JsonPrimitive ?: return false
        primitive.booleanOrNull?.let { return it }
        primitive.intOrNull?.let { return it != 0 }
        return primitive.content.equals("true", ignoreCase = true) || primitive.content == "1"
    }

    override fun serialize(encoder: Encoder, value: Boolean) {
        encoder.encodeBoolean(value)
    }
}

/**
 * Reads a JSON object that the API may deliver either inline (a real object) or
 * stringified (a JSON string whose contents are the object). The `canonRepr`
 * column is stored stringified server-side and passed through untouched, so it
 * arrives as a string; other paths may inline it. Accept both.
 */
object StringifiedJsonObjectSerializer : KSerializer<JsonObject> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("StringifiedJsonObject", PrimitiveKind.STRING)

    override fun deserialize(decoder: Decoder): JsonObject {
        val jsonDecoder = decoder as? JsonDecoder
            ?: throw SerializationException("StringifiedJsonObjectSerializer requires a JSON input")
        return when (val element = jsonDecoder.decodeJsonElement()) {
            is JsonObject -> element
            is JsonPrimitive -> jsonDecoder.json.parseToJsonElement(element.content) as? JsonObject
                ?: throw SerializationException("Expected a JSON object, got: ${element.content}")
            else -> throw SerializationException("Expected an object or stringified object, got: $element")
        }
    }

    override fun serialize(encoder: Encoder, value: JsonObject) {
        val jsonEncoder = encoder as? JsonEncoder
            ?: throw SerializationException("StringifiedJsonObjectSerializer requires a JSON output")
        jsonEncoder.encodeJsonElement(value)
    }
}

/** GET /history: solves per day (YYYY-MM-DD in [tz]) per puzzle type id; idle days absent. */
@Serializable
data class HistoryResponse(
    val from: String,
    val to: String,
    val tz: String,
    val metric: String,
    val days: Map<String, Map<String, Int>> = emptyMap(),
)
