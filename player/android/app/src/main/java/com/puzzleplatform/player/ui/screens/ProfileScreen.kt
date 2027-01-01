package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.puzzleplatform.player.data.model.Mission
import com.puzzleplatform.player.data.model.PlayerXp
import com.puzzleplatform.player.data.model.TypeMastery

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    onBack: () -> Unit,
    onOpenAttempt: (puzzleId: String, attemptId: String) -> Unit,
    /** A "solve a <type>" mission was tapped: browse that type on Home, in its collection for a focus mission. */
    onOpenType: (typeId: Int, collectionId: Int?) -> Unit = { _, _ -> },
    vm: ProfileViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    // Back from a puzzle: count its solve from the local DB right away.
    LifecycleResumeEffect(Unit) {
        vm.recountMissionsLocally()
        onPauseOrDispose { }
    }
    var confirmRefresh by remember { mutableStateOf<Mission?>(null) }
    // Achievements tab: sections toggled from their default (Per type starts closed), and the open series.
    var openSections by remember { mutableStateOf(emptySet<String>()) }
    var expandedSeries by remember { mutableStateOf<String?>(null) }
    confirmRefresh?.let { m ->
        AlertDialog(
            onDismissRequest = { confirmRefresh = null },
            title = { Text("Swap this mission?") },
            text = { Text("\"${m.description}\" will be replaced by another. You get one swap per period.") },
            confirmButton = {
                TextButton(onClick = { vm.refreshMission(m.id); confirmRefresh = null }) { Text("Swap") }
            },
            dismissButton = { TextButton(onClick = { confirmRefresh = null }) { Text("Cancel") } },
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Profile") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        when {
            state.loading -> Column(
                Modifier.fillMaxSize().padding(padding),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) { CircularProgressIndicator() }

            state.error != null -> Column(Modifier.padding(padding).padding(16.dp)) {
                Text("Error: ${state.error}", color = MaterialTheme.colorScheme.error)
            }

            else -> Column(Modifier.fillMaxSize().padding(padding)) {
                val unlocked = state.achievements.count { it.unlocked }
                val tabs = listOf("Missions", "Player", "Achievements ($unlocked / ${state.achievements.size})", "Style")
                // Cached data is on screen; show that a server refresh is under way, or failed.
                if (state.refreshing) {
                    LinearProgressIndicator(Modifier.fillMaxWidth().height(2.dp))
                } else if (state.refreshFailed) {
                    Text(
                        "Couldn't reach the server — showing the last saved profile.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                    )
                }
                Box(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                    val xp = state.xp
                    when {
                        xp != null -> LevelCard(xp)
                        state.xpError != null -> Text(
                            "Couldn't load XP: ${state.xpError}",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        else -> Text("Loading level…", style = MaterialTheme.typography.bodySmall)
                    }
                }
                PrimaryScrollableTabRow(selectedTabIndex = state.tab.ordinal, edgePadding = 0.dp) {
                    ProfileTab.entries.forEachIndexed { i, t ->
                        Tab(
                            selected = state.tab == t,
                            onClick = { vm.selectTab(t) },
                            text = { Text(tabs[i], maxLines = 1) },
                        )
                    }
                }
                LazyColumn(
                    Modifier.fillMaxSize().padding(horizontal = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    item { Spacer(Modifier.height(6.dp)) }
                    if (state.tab == ProfileTab.MISSIONS) {
                        val missions = state.missions
                        if (state.focusLoaded) item(key = "focus") { FocusCard(state.focus) }
                        when {
                            state.missionsError != null -> item {
                                Text(
                                    "Couldn't load missions: ${state.missionsError}",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                            missions == null -> item {
                                Text("Loading missions…", style = MaterialTheme.typography.bodySmall)
                            }
                            missions.isEmpty() -> item {
                                Text("No missions right now.", style = MaterialTheme.typography.bodySmall)
                            }
                            else -> {
                                state.openError?.let { err ->
                                    item {
                                        Text(
                                            err,
                                            color = MaterialTheme.colorScheme.error,
                                            style = MaterialTheme.typography.bodySmall,
                                        )
                                    }
                                }
                                for (period in listOf("day", "week", "month")) {
                                    val group = missions.filter { it.period == period }
                                    if (group.isEmpty()) continue
                                    item(key = "mh-$period") {
                                        MissionPeriodHeader(period, group, state.xp?.rewards?.setBonus?.get(period))
                                    }
                                    items(group, key = { "m-${it.id}" }) { m ->
                                        MissionCard(
                                            m,
                                            refreshing = state.refreshingMissionId == m.id,
                                            onPlay = { qid -> vm.openMissionPuzzle(qid, onOpenAttempt) },
                                            onRefresh = { confirmRefresh = m },
                                            onOpenType = onOpenType,
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (state.tab == ProfileTab.PLAYER) {
                        item { SyncStatusRow(state.syncState) }
                        val mastery = state.xp?.mastery.orEmpty()
                        if (mastery.isNotEmpty()) {
                            item { Header("Mastery") }
                            items(mastery, key = { "mastery-${it.typeId}" }) { MasteryRow(it) }
                        }
                        item {
                            val solved = state.questionStats.sumOf { it.solved }
                            val tried = state.questionStats.sumOf { it.tried }
                            Row(verticalAlignment = Alignment.Bottom, modifier = Modifier.padding(top = 8.dp)) {
                                Text("$solved", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                                Text(
                                    " puzzles solved · $tried tried, unsolved",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(bottom = 4.dp),
                                )
                            }
                        }
                        if (state.bookshelf.isNotEmpty()) {
                            item {
                                Header("Bookshelf (${state.bookshelf.count { it.finished }} / ${state.bookshelf.size} finished)")
                            }
                            item { Bookshelf(state.bookshelf) }
                        }
                        item { Header("Activity") }
                        item {
                            val days = state.historyDays
                            when {
                                days != null -> ActivityHeatmap(
                                    days = days,
                                    today = state.today,
                                    typeLabels = state.questionStats.associate { it.typeId to it.typeJpLabel },
                                )
                                state.historyError != null -> Text(
                                    "Activity: ${state.historyError}",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                else -> Text("Loading activity…", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        item { Header("Question Stats") }
                        items(state.questionStats, key = { "q-${it.typeId}" }) { s ->
                            Row(
                                Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(s.typeJpLabel)
                                Text("${s.solved} solved · ${s.tried} tried · ${s.total} total", style = MaterialTheme.typography.bodySmall)
                            }
                        }

                        if (state.collectionGroups.isNotEmpty()) {
                            item { Header("Collection Stats") }
                            items(state.collectionGroups, key = { "cg-${it.collectionId}" }) { cg ->
                                Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                    Text("${cg.collectionName} (${cg.totalSolved} / ${cg.totalCount})", fontWeight = FontWeight.Medium)
                                    for (t in cg.types) {
                                        Row(Modifier.fillMaxWidth().padding(start = 12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(t.typeJpLabel, style = MaterialTheme.typography.bodySmall)
                                            Text("${t.solved} / ${t.total}", style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (state.tab == ProfileTab.STYLE) {
                        item(key = "style") {
                            val xp = state.xp
                            when {
                                xp != null -> CosmeticsPanel(xp)
                                state.xpError != null -> Text(
                                    "Couldn't load your unlocks: ${state.xpError}",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                else -> Text("Loading…", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    if (state.tab == ProfileTab.ACHIEVEMENTS) {
                        for (section in state.achievementSections) {
                            // Per type is long (8 levels for every puzzle type): closed until asked for.
                            val open = section.category in openSections != (section.category == "type")
                            item(key = "ach-section-${section.category}") {
                                Row(
                                    Modifier.fillMaxWidth()
                                        .clickable {
                                            openSections = if (section.category in openSections) openSections - section.category
                                            else openSections + section.category
                                        }
                                        .padding(top = 8.dp, bottom = 2.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(if (open) "▾" else "▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(section.label, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        "${section.unlocked} / ${section.total}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                            if (open) {
                                items(section.rows, key = { "ach-${it.id}" }) { row ->
                                    AchievementSeriesCard(
                                        row = row,
                                        expanded = expandedSeries == row.id,
                                        onToggle = { expandedSeries = if (expandedSeries == row.id) null else row.id },
                                    )
                                }
                                if (section.notStarted.isNotEmpty()) {
                                    item(key = "ach-not-started-${section.category}") {
                                        val n = section.notStarted.size
                                        Text(
                                            "$n type${if (n > 1) "s" else ""} not started: ${section.notStarted.joinToString { it.name }}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(12.dp)) }
                }
            }
        }
    }
}

/**
 * A compact "local ↔ remote sync" status line. Backed by a live Room count, so
 * it works offline and flips to "all synced" automatically once a push lands.
 */
@Composable
private fun SyncStatusRow(sync: com.puzzleplatform.player.data.sync.SyncState) {
    val (icon, text) = when {
        sync.syncing -> "⟳" to "Syncing…"
        sync.pendingCount == 0 -> "✓" to buildString {
            append("All progress synced")
            sync.lastSyncedAt?.let { append(" · ${formatRelativeTime(it)}") }
        }
        else -> "⭯" to "${sync.pendingCount} change${if (sync.pendingCount == 1) "" else "s"} waiting to sync"
    }
    val color = if (sync.pendingCount == 0 && !sync.syncing) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.onSurfaceVariant
    }
    Card(Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(icon, color = color)
            Text(text, style = MaterialTheme.typography.bodyMedium, color = color)
        }
    }
}

/** "just now" / "5 min ago" / "2 h ago" for the last-synced timestamp. */
private fun formatRelativeTime(epochMillis: Long): String {
    val deltaSec = (System.currentTimeMillis() - epochMillis) / 1000
    return when {
        deltaSec < 60 -> "just now"
        deltaSec < 3600 -> "${deltaSec / 60} min ago"
        deltaSec < 86400 -> "${deltaSec / 3600} h ago"
        else -> "${deltaSec / 86400} d ago"
    }
}

private val PERIOD_LABELS = mapOf("day" to "Today", "week" to "This week", "month" to "This month")

@Composable
private fun MissionPeriodHeader(period: String, group: List<Mission>, setBonusXp: Int?) {
    val done = group.count { it.completed }
    Column(Modifier.fillMaxWidth().padding(top = 4.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(PERIOD_LABELS[period] ?: period, fontWeight = FontWeight.SemiBold)
            Text(
                "$done / ${group.size} done · ${missionTimeLeft(group.first().endsAt)}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        // The set bonus needs the normal missions only, not the focus collection's extras.
        val normal = group.filter { !it.extra }
        if (setBonusXp != null && normal.isNotEmpty()) {
            val allDone = normal.all { it.completed }
            val label = if (normal.size < group.size) "All normal missions done" else "All done"
            Text(
                (if (allDone) "✓ " else "") + "$label: +$setBonusXp XP",
                style = MaterialTheme.typography.labelSmall,
                color = if (allDone) MaterialTheme.colorScheme.primary else XP_COLOR,
            )
        }
    }
}

private val XP_COLOR = Color(0xFF7E57C2)

/** Fraction of the way from a level's start to the next level. */
private fun levelFraction(xp: Int, start: Int, next: Int): Float =
    if (next > start) ((xp - start).toFloat() / (next - start)).coerceIn(0f, 1f) else 0f

@Composable
private fun LevelCard(xp: PlayerXp) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            chosenTitleName(xp)?.let {
                Text(it, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = XP_COLOR)
            }
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                LevelBadge(xp.level, chosenFrame(xp))
                LinearProgressIndicator(
                    progress = { levelFraction(xp.total, xp.levelStartXp, xp.nextLevelXp) },
                    modifier = Modifier.weight(1f),
                    color = XP_COLOR,
                )
            }
            Text(
                "${"%,d".format(xp.total - xp.levelStartXp)} / ${"%,d".format(xp.nextLevelXp - xp.levelStartXp)} XP to level ${xp.level + 1}" +
                    " · ${"%,d".format(xp.total)} XP total",
                style = MaterialTheme.typography.bodySmall,
            )
            Text(
                "XP from solves ${"%,d".format(xp.fromSolves)} · missions ${"%,d".format(xp.fromMissions)} · set bonuses ${"%,d".format(xp.fromSetBonuses)}" +
                    (if (xp.fromCampaigns > 0) " · focus milestones ${"%,d".format(xp.fromCampaigns)}" else "") +
                    (if (xp.fromRelays > 0) " · relays ${"%,d".format(xp.fromRelays)}" else ""),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun MasteryRow(m: TypeMastery) {
    Column(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(m.label, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Text(
                "${m.xp} XP · ${m.solved} solved",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text("Lv ${m.level}", fontWeight = FontWeight.Bold, color = XP_COLOR)
        }
        LinearProgressIndicator(
            progress = { levelFraction(m.xp, m.levelStartXp, m.nextLevelXp) },
            modifier = Modifier.fillMaxWidth(),
            color = XP_COLOR,
        )
    }
}

private val SIZE_PILL_COLORS = mapOf("BIG" to Color(0xFFEF6C00), "GIANT" to Color(0xFFC62828))

@Composable
private fun MissionCard(
    m: Mission,
    refreshing: Boolean,
    onPlay: (questionId: String) -> Unit,
    onRefresh: () -> Unit,
    onOpenType: (typeId: Int, collectionId: Int?) -> Unit,
) {
    // A type mission opens that type's puzzles on Home.
    val typeId = m.typeId.takeIf { m.kind == "solve_type" }
    // Focus collection missions wear the focus amber, completed or not.
    val fromFocus = m.collectionId != null
    val doneColor = if (fromFocus) FOCUS_INK else MaterialTheme.colorScheme.primary
    Card(
        Modifier.fillMaxWidth().then(
            if (typeId != null) Modifier.clickable { onOpenType(typeId, m.collectionId) } else Modifier
        ),
        colors = if (fromFocus) CardDefaults.cardColors(containerColor = FOCUS_BOX, contentColor = Color.Black)
        else CardDefaults.cardColors(),
        border = if (fromFocus) androidx.compose.foundation.BorderStroke(1.dp, FOCUS_BORDER) else null,
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (fromFocus) Text("★", color = FOCUS_REACHED)
                m.size?.let { size ->
                    Text(
                        size,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        modifier = Modifier
                            .background(SIZE_PILL_COLORS[size] ?: Color.Gray, RoundedCornerShape(4.dp))
                            .padding(horizontal = 5.dp, vertical = 1.dp),
                    )
                }
                Text(m.description, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text(
                    (if (m.completed) "✓ " else "") + "+${m.xp} XP",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = if (m.completed) doneColor else XP_COLOR,
                )
                if (m.refreshable) {
                    if (refreshing) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        IconButton(onClick = onRefresh, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Filled.Refresh, contentDescription = "Swap this mission (once per period)")
                        }
                    }
                }
            }
            m.questionTitle?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Assigned puzzles show how far the player has got on the board, not 0 / 1.
                val puzzleProgress = m.puzzleProgress
                LinearProgressIndicator(
                    progress = {
                        when {
                            puzzleProgress != null -> puzzleProgress.toFloat()
                            m.target > 0 -> m.progress.toFloat() / m.target
                            else -> 0f
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                Text(
                    if (puzzleProgress != null) "${(puzzleProgress * 100).toInt()}%" else "${m.progress} / ${m.target}",
                    style = MaterialTheme.typography.bodySmall,
                )
                if (m.questionId != null && !m.completed) {
                    TextButton(onClick = { onPlay(m.questionId) }) { Text("Play") }
                }
            }
        }
    }
}

/** "3 h left" / "2 d left" until the mission's period ends. */
private fun missionTimeLeft(endsAt: String): String {
    val end = runCatching { java.time.Instant.parse(endsAt).toEpochMilli() }.getOrNull() ?: return ""
    val ms = end - System.currentTimeMillis()
    if (ms <= 0) return "ended"
    val h = ms / 3_600_000
    return when {
        h < 1 -> "${maxOf(1, ms / 60_000)} min left"
        h < 48 -> "$h h left"
        else -> "${h / 24} d left"
    }
}

@Composable
private fun Header(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(top = 12.dp, bottom = 4.dp),
    )
}

/**
 * One achievement series folded into a card: the highest level reached and progress to
 * the next; tapping lists every level. A one-level series shows as a plain achievement.
 */
@Composable
private fun AchievementSeriesCard(row: AchievementFolding.SeriesRow, expanded: Boolean, onToggle: () -> Unit) {
    val single = row.levels.size == 1
    val shown = row.current ?: row.levels.first()
    val lit = row.reached > 0
    val target = row.next?.threshold
    Card(Modifier.fillMaxWidth().then(if (single) Modifier else Modifier.clickable(onClick = onToggle))) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(shown.icon, modifier = Modifier.graphicsLayer { alpha = if (lit) 1f else 0.4f })
                Column(Modifier.weight(1f)) {
                    Text(if (single) shown.name else row.name, fontWeight = FontWeight.Bold)
                    Text(
                        if (single) shown.description
                        else "Level ${row.reached} of ${row.levels.size}" + (row.current?.let { " · ${it.name}" } ?: ""),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    if (!(single && lit)) {
                        Row(
                            Modifier.padding(top = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            LinearProgressIndicator(
                                progress = { if (target == null) 1f else (row.progress.toFloat() / target).coerceIn(0f, 1f) },
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                if (target == null) "Complete" else "${row.progress} / $target",
                                style = MaterialTheme.typography.labelSmall,
                            )
                        }
                    }
                }
                if (!single) Text(if (expanded) "▾" else "▸", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (expanded) {
                for (l in row.levels) {
                    Row(
                        Modifier.graphicsLayer { alpha = if (l.unlocked) 1f else 0.5f },
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(l.icon)
                        Column {
                            Text("Level ${l.tier} · ${l.name}", fontWeight = FontWeight.SemiBold)
                            Text(
                                l.description + (l.unlockedAt?.let { " · ${it.take(10)}" }
                                    ?: " · ${minOf(row.progress, l.threshold)} / ${l.threshold}"),
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
        }
    }
}
