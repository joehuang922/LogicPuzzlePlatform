package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.puzzle.RelayPlay
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.puzzleplatform.player.data.model.inTypeOrder
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.PuzzleType
import com.puzzleplatform.player.data.model.SizeTag
import com.puzzleplatform.player.data.model.sizeLabel
import com.puzzleplatform.player.data.model.sizeTag
import com.puzzleplatform.player.puzzle.PuzzleThumbnail
import com.puzzleplatform.player.ui.DIFFICULTY_LABELS
import com.puzzleplatform.player.ui.board.SolvedThumbnail

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun HomeScreen(
    onOpenAttempt: (puzzleId: String, attemptId: String) -> Unit,
    onOpenProfile: () -> Unit,
    onOpenAdmin: () -> Unit,
    /** A type to open in the type view (from a Profile mission), or null. */
    openTypeId: Int? = null,
    /** The collection to open inside [openTypeId], or null; read when the type is opened. */
    openTypeCollectionId: () -> Int? = { null },
    onOpenTypeHandled: () -> Unit = {},
    vm: HomeViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()

    // Re-read local progress whenever Home returns to the foreground. Finishing a
    // puzzle on the Play screen writes the solved state to Room, but this HomeViewModel
    // survives on the nav back stack, so its solved/thumbnail state would otherwise
    // stay stale until a pull-to-refresh. ON_RESUME also fires on first composition,
    // which the VM's own in-flight-load guard makes a no-op.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        vm.refreshLocalProgress()
        // A solve moves the focus book's count and milestones (counted by the server).
        if (state.activeFocusId != null) vm.refreshFocus()
    }

    // A mission's type link: Profile hands the type id back to Home.
    LaunchedEffect(openTypeId) {
        openTypeId?.let {
            vm.openType(it, openTypeCollectionId())
            onOpenTypeHandled()
        }
    }
    val listState = rememberLazyListState()
    val browseTypes = state.puzzleTypes
        .filter { (it.puzzleCount ?: 1) > 0 }
        .inTypeOrder()
    // Bring the linked type's row to the top once Home has its lists.
    LaunchedEffect(state.scrollToTypeId, state.loading, browseTypes.size) {
        val typeId = state.scrollToTypeId ?: return@LaunchedEffect
        if (state.loading || browseTypes.isEmpty()) return@LaunchedEffect
        val i = browseTypes.indexOfFirst { it.id == typeId }
        if (i >= 0) {
            val latest = if (state.puzzles.isNotEmpty()) 1 + state.puzzles.size else 0
            listState.animateScrollToItem(latest + 1 + i)
        }
        vm.typeScrolled()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Puzzles") },
                actions = {
                    IconButton(onClick = onOpenAdmin) {
                        Icon(Icons.Filled.Build, contentDescription = "Admin")
                    }
                    IconButton(onClick = onOpenProfile) {
                        Icon(Icons.Filled.Person, contentDescription = "Profile")
                    }
                },
            )
        },
    ) { padding ->
        when {
            state.loading -> Centered(Modifier.padding(padding)) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator()
                    // First launch with an empty cache has to wait on a cold backend;
                    // explain the delay so it doesn't read as a hang.
                    if (state.waking) {
                        Text(
                            "Waking up the server…",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 12.dp),
                        )
                    }
                }
            }
            state.error != null -> Centered(Modifier.padding(padding)) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Error: ${state.error}", color = MaterialTheme.colorScheme.error)
                    TextButton(onClick = { vm.load() }) { Text("Retry") }
                }
            }
            // Pull down to pull server-side puzzle edits into downloaded
            // collections, then re-read Home (see HomeViewModel.refresh).
            else -> PullToRefreshBox(
                isRefreshing = state.refreshing,
                onRefresh = { vm.refresh() },
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    // "Latest": the puzzles the player most recently worked on. Hidden
                    // entirely until there's at least one, so a fresh install isn't a
                    // lone empty header.
                    if (state.puzzles.isNotEmpty()) {
                        item { SectionHeader("Latest") }
                        items(state.puzzles, key = { it.id }) { p ->
                            PuzzleRow(p) { vm.selectPuzzle(p) }
                        }
                    }

                    // Below Latest: collections first (each opening onto its puzzles by
                    // type) or types first (each opening onto its puzzles by collection).
                    if (state.collections.isNotEmpty() || browseTypes.isNotEmpty()) {
                        item(key = "browse-header") {
                            BrowseHeader(state.browseMode, onModeChange = vm::setBrowseMode)
                        }
                    }

                    if (state.browseMode == HomeBrowseMode.COLLECTION && state.collections.isNotEmpty()) {
                        items(state.collections, key = { "col-${it.id}" }) { c ->
                            CollectionRow(
                                collection = c,
                                expanded = state.expandedCollectionId == c.id,
                                progressText = state.collectionProgress[c.id]?.let { "${it.solved}/${it.total}" },
                                downloaded = state.downloadedCollectionIds.contains(c.id),
                                downloading = state.downloadingCollectionIds.contains(c.id),
                                focused = state.activeFocusId == c.id,
                                onToggle = { vm.toggleCollection(c.id) },
                                onDownload = { vm.downloadCollection(c.id) },
                            )
                            if (state.expandedCollectionId == c.id) {
                                val isFocus = state.activeFocusId == c.id
                                val progress = state.collectionProgress[c.id]
                                val finished = progress != null && progress.total > 0 && progress.solved >= progress.total
                                // Only sealed collections can be the focus; a finished one has nothing left to steer.
                                if (c.sealed && (isFocus || !finished)) {
                                    FocusBar(
                                        focus = state.focus,
                                        isFocus = isFocus,
                                        busy = state.focusBusy,
                                        error = state.focusError,
                                        onFocus = { vm.changeFocus(c) },
                                        onStop = { vm.changeFocus(null) },
                                    )
                                }
                                if (state.refreshingCollectionPuzzles) {
                                    LinearProgressIndicator(
                                        Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(2.dp)
                                    )
                                }
                                if (state.loadingCollectionPuzzles) {
                                    Text("Loading questions…", modifier = Modifier.padding(start = 16.dp, bottom = 8.dp))
                                } else {
                                    remainingStretch(state.collectionPuzzles, state.solvedPuzzleIds, state.attemptedPuzzleIds)
                                        ?.let { left -> RemainingList(left, state.attemptedPuzzleIds) { vm.selectPuzzle(it) } }
                                    val relay = state.collectionRelay?.takeIf { r -> r.groups.any { it.srcCollection == c.id } }
                                    relay?.let { r ->
                                        RelayBlocks(r.groups, r.puzzles, state.solvedPuzzleIds, state.attemptedPuzzleIds) { vm.selectPuzzle(it) }
                                    }
                                    for (p in state.collectionPuzzles) {
                                        CollectionPuzzleRow(
                                            puzzle = p,
                                            solved = state.solvedPuzzleIds.contains(p.id),
                                            attempted = state.attemptedPuzzleIds.contains(p.id),
                                            locked = relay != null && p.id !in state.solvedPuzzleIds &&
                                                RelayPlay.lockOf(p.id, relay.groups, state.solvedPuzzleIds).isNotEmpty(),
                                            thumbnail = state.thumbnails[p.id],
                                            onRequestThumbnail = { vm.loadThumbnail(p.id) },
                                            onClick = { vm.selectPuzzle(p) },
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (state.browseMode == HomeBrowseMode.TYPE) {
                        items(browseTypes, key = { "type-${it.id}" }) { t ->
                            val expanded = state.expandedTypeId == t.id
                            // Collections under a type start folded; reopening the type folds them again.
                            var openTypeGroups by remember(t.id, expanded) { mutableStateOf(emptySet<String>()) }
                            // A focus mission's link: unfold its collection, then bring it into view
                            // once the scroll to the type's row is done.
                            val linkedView = remember(t.id) { BringIntoViewRequester() }
                            val linkedName = if (!expanded) null else state.linkedCollectionId?.let { id ->
                                state.typeGroups.find { g -> g.puzzles.any { it.srcCollection == id } }?.collectionName
                            }
                            val density = LocalDensity.current
                            LaunchedEffect(linkedName, state.scrollToTypeId) {
                                if (linkedName == null) return@LaunchedEffect
                                openTypeGroups = openTypeGroups + linkedName
                                if (state.scrollToTypeId != null) return@LaunchedEffect
                                try {
                                    withFrameNanos {} // let the unfolded rows lay out
                                    // The header and the first few puzzles under it.
                                    linkedView.bringIntoView(Rect(0f, 0f, 1f, with(density) { 320.dp.toPx() }))
                                } finally {
                                    vm.linkedCollectionShown()
                                }
                            }
                            val loaded = expanded && !state.loadingTypePuzzles
                            val typePuzzleIds = if (loaded) state.typeGroups.flatMap { g -> g.puzzles.map { it.id } } else emptyList()
                            TypeRow(
                                type = t,
                                expanded = expanded,
                                countText = when {
                                    loaded -> "${typePuzzleIds.count { it in state.typeSolvedIds }}/${typePuzzleIds.size}"
                                    else -> t.puzzleCount?.toString()
                                },
                                onToggle = { vm.toggleType(t.id) },
                            )
                            if (expanded) {
                                if (state.refreshingTypePuzzles) {
                                    LinearProgressIndicator(
                                        Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(2.dp)
                                    )
                                }
                                if (state.loadingTypePuzzles) {
                                    Text("Loading questions…", modifier = Modifier.padding(start = 16.dp, bottom = 8.dp))
                                } else if (state.typeGroups.isEmpty()) {
                                    Text("No questions of this type.", modifier = Modifier.padding(start = 16.dp, bottom = 8.dp))
                                } else {
                                    for (g in state.typeGroups) {
                                        val groupOpen = g.collectionName in openTypeGroups
                                        TypeGroupHeader(
                                            modifier = if (g.collectionName == linkedName) Modifier.bringIntoViewRequester(linkedView) else Modifier,
                                            group = g,
                                            open = groupOpen,
                                            sealed = state.collections.any { it.sealed && it.name == g.collectionName },
                                            solved = g.puzzles.count { it.id in state.typeSolvedIds },
                                            started = g.puzzles.any { it.id in state.typeSolvedIds || it.id in state.typeAttemptedIds },
                                            onToggle = {
                                                openTypeGroups = if (groupOpen) openTypeGroups - g.collectionName
                                                else openTypeGroups + g.collectionName
                                            },
                                        )
                                        if (groupOpen) for (p in g.puzzles) {
                                            CollectionPuzzleRow(
                                                puzzle = p,
                                                solved = state.typeSolvedIds.contains(p.id),
                                                attempted = state.typeAttemptedIds.contains(p.id),
                                                thumbnail = state.thumbnails[p.id],
                                                onRequestThumbnail = { vm.loadThumbnail(p.id) },
                                                onClick = { vm.selectPuzzle(p) },
                                                showType = false,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Switching the focus from another collection asks first; progress on the old one is kept.
    state.pendingFocusSwitch?.let { target ->
        AlertDialog(
            onDismissRequest = { vm.cancelFocusSwitch() },
            title = { Text("Switch focus?") },
            text = { Text("Switch your focus from \"${state.focus?.name}\" to \"${target.name}\"? Your progress on it is kept.") },
            confirmButton = { TextButton(onClick = { vm.confirmFocusSwitch() }) { Text("Switch") } },
            dismissButton = { TextButton(onClick = { vm.cancelFocusSwitch() }) { Text("Cancel") } },
        )
    }

    // A relay question that waits for an earlier one.
    state.relayLocked?.let { info ->
        AlertDialog(
            onDismissRequest = { vm.dismissRelayLocked() },
            title = { Text("🔒 ${info.puzzle.title ?: "Untitled"} is part of a relay") },
            text = { Text(info.message) },
            confirmButton = {
                info.givers.firstOrNull()?.let { giver ->
                    TextButton(onClick = { vm.dismissRelayLocked(); vm.selectPuzzle(giver) }) {
                        Text("Play ${giver.title ?: "the previous question"}")
                    }
                }
            },
            dismissButton = { TextButton(onClick = { vm.dismissRelayLocked() }) { Text("Close") } },
        )
    }

    // Start-puzzle choice dialog
    val selected = state.selectedPuzzle
    if (selected != null && state.previousAttempts == null) {
        val supported = vm.isSupported(selected.puzzleType)
        AlertDialog(
            onDismissRequest = { vm.dismissDialogs() },
            title = { Text(selected.title ?: "Untitled") },
            text = {
                if (supported) Text("How would you like to proceed?")
                else Text("${selected.puzzleTypeName} isn't playable in this version yet.")
            },
            confirmButton = {
                if (supported) {
                    TextButton(onClick = { vm.startNewAttempt(onOpenAttempt) }) { Text("New Attempt") }
                }
            },
            dismissButton = {
                Row {
                    if (supported && state.hasPreviousAttempts) {
                        TextButton(onClick = { vm.loadPreviousAttempts() }) { Text("Load Previous") }
                    }
                    TextButton(onClick = { vm.dismissDialogs() }) { Text("Cancel") }
                }
            },
        )
    }

    // Previous-attempts dialog
    val attempts = state.previousAttempts
    if (attempts != null) {
        AlertDialog(
            onDismissRequest = { vm.dismissDialogs() },
            title = { Text("Previous Attempts") },
            text = {
                if (attempts.isEmpty()) {
                    Text("No unfinished attempts found for this puzzle.")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        for (a in attempts) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { vm.openAttempt(a.id, onOpenAttempt) }
                                    .padding(vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text("${(a.latestProgress * 100).toInt()}%")
                                Text(com.puzzleplatform.player.ui.formatElapsed(a.latestElapsedSeconds))
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { vm.dismissDialogs() }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun SectionHeader(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(top = 12.dp, bottom = 4.dp),
    )
}

/** "Collections" / "Types" heading with the collection-first / type-first toggle. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BrowseHeader(mode: HomeBrowseMode, onModeChange: (HomeBrowseMode) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            if (mode == HomeBrowseMode.COLLECTION) "Collections" else "Types",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        val options = listOf(HomeBrowseMode.COLLECTION to "Collection", HomeBrowseMode.TYPE to "Type")
        SingleChoiceSegmentedButtonRow {
            options.forEachIndexed { index, (option, label) ->
                SegmentedButton(
                    selected = mode == option,
                    onClick = { onModeChange(option) },
                    shape = SegmentedButtonDefaults.itemShape(index, options.size),
                ) { Text(label) }
            }
        }
    }
}

@Composable
private fun TypeRow(
    type: PuzzleType,
    expanded: Boolean,
    countText: String?,
    onToggle: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth().clickable(onClick = onToggle)) {
        Row(
            Modifier.padding(12.dp).fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                (if (expanded) "▾ " else "▸ ") + type.jpLabel,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.weight(1f),
            )
            countText?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        }
    }
}

/** A collection's header inside an expanded type: fold arrow, name, sealed and completion pills. */
@Composable
private fun TypeGroupHeader(
    group: TypeCollectionGroup,
    open: Boolean,
    sealed: Boolean,
    solved: Int,
    started: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val total = group.puzzles.size
    val (label, color) = when {
        total > 0 && solved == total -> "Completed" to Color(0xFF4CAF50)
        started -> "In progress" to Color(0xFFF59E0B)
        else -> "Not started" to Color(0xFF9E9E9E)
    }
    Row(
        modifier
            .fillMaxWidth()
            .clickable(onClick = onToggle)
            .padding(start = 16.dp, top = 8.dp, bottom = 4.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            (if (open) "▾ " else "▸ ") + group.collectionName + " ($total)",
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.weight(1f, fill = false),
        )
        if (sealed) {
            Spacer(Modifier.width(8.dp))
            SealedPill()
        }
        Spacer(Modifier.width(8.dp))
        Text(
            "$label $solved/$total",
            color = Color.White,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(color)
                .padding(horizontal = 6.dp, vertical = 1.dp),
        )
    }
}

/** Title with the puzzle's BIG / GIANT pill after it, when it has one. */
@Composable
private fun TitleWithSizeTag(
    title: String,
    tag: SizeTag?,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.bodyLarge,
    fontWeight: FontWeight? = null,
) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = style, fontWeight = fontWeight, modifier = Modifier.weight(1f, fill = false))
        if (tag != null) {
            Spacer(Modifier.width(6.dp))
            SizePill(tag)
        }
    }
}

@Composable
private fun SizePill(tag: SizeTag) {
    val color = when (tag) {
        SizeTag.BIG -> Color(0xFFEF6C00)
        SizeTag.GIANT -> Color(0xFFC62828)
    }
    Text(
        tag.label,
        color = Color.White,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(color)
            .padding(horizontal = 6.dp, vertical = 1.dp),
    )
}

@Composable
private fun PuzzleRow(p: Puzzle, onClick: () -> Unit) {
    Card(modifier = Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Column(Modifier.padding(12.dp)) {
            TitleWithSizeTag(p.title ?: "Untitled", p.sizeTag(), fontWeight = FontWeight.Medium)
            val diff = DIFFICULTY_LABELS[p.difficulty] ?: "${p.difficulty}/5"
            val from = p.srcCollectionName?.let { " · $it" } ?: ""
            Text(
                "${p.puzzleTypeJpLabel} · $diff$from",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun CollectionRow(
    collection: Collection,
    expanded: Boolean,
    progressText: String?,
    downloaded: Boolean,
    downloading: Boolean,
    focused: Boolean,
    onToggle: () -> Unit,
    onDownload: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth().clickable(onClick = onToggle)) {
        Row(
            Modifier.padding(12.dp).fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Cover thumbnail (CloudFront). Skipped when the collection has none.
            collection.coverSrc?.let { url ->
                AsyncImage(
                    model = url,
                    contentDescription = "${collection.name} cover",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(width = 40.dp, height = 56.dp)
                        .clip(RoundedCornerShape(4.dp)),
                )
            }
            Column(Modifier.weight(1f)) {
                Text((if (expanded) "▾ " else "▸ ") + collection.name, fontWeight = FontWeight.Medium)
                if (collection.sealed || focused) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (collection.sealed) SealedPill(Modifier.padding(vertical = 2.dp))
                        if (focused) FocusPill(Modifier.padding(vertical = 2.dp))
                    }
                }
                collection.publisher?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text(progressText ?: "${collection.puzzleCount}", style = MaterialTheme.typography.bodySmall)
            // Offline download control: spinner while fetching, ✓ when available,
            // otherwise a download affordance. Stops row-toggle propagation.
            when {
                downloading -> CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                downloaded -> Icon(
                    Icons.Filled.CloudDone,
                    contentDescription = "Available offline",
                    tint = MaterialTheme.colorScheme.primary,
                )
                else -> IconButton(onClick = onDownload) {
                    Icon(Icons.Filled.Download, contentDescription = "Download for offline")
                }
            }
        }
    }
}

@Composable
private fun CollectionPuzzleRow(
    puzzle: Puzzle,
    solved: Boolean,
    attempted: Boolean,
    thumbnail: PuzzleThumbnail?,
    onRequestThumbnail: () -> Unit,
    onClick: () -> Unit,
    // False in the type-first view, where every row is the same type.
    showType: Boolean = true,
    // A relay question waiting for an earlier one.
    locked: Boolean = false,
) {
    // Kick off a lazy thumbnail load the first time a solved row composes; the VM
    // dedups and the repo memoizes, so scrolling this row in and out is cheap.
    if (solved) {
        LaunchedEffect(puzzle.id) { onRequestThumbnail() }
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(start = 20.dp, top = 6.dp, bottom = 6.dp, end = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            TitleWithSizeTag(puzzle.title ?: "(none)", puzzle.sizeTag(), style = MaterialTheme.typography.bodyMedium)
            val diff = DIFFICULTY_LABELS[puzzle.difficulty] ?: puzzle.difficulty
            val size = puzzle.sizeLabel()?.let { " · $it" } ?: ""
            val type = if (showType) "${puzzle.puzzleTypeJpLabel} · " else ""
            Text(
                "$type$diff$size",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Spacer(Modifier.width(8.dp))
        // Solved picture-puzzles show their emerging picture; other solved puzzles
        // keep the plain ✓. Attempted-but-unsolved stays a half-circle.
        when {
            thumbnail != null -> SolvedThumbnail(thumbnail, size = 40.dp)
            solved -> Text("✓", color = MaterialTheme.colorScheme.primary)
            locked -> Text("🔒")
            attempted -> Text("◐", color = MaterialTheme.colorScheme.tertiary)
        }
    }
}

@Composable
private fun Centered(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) { content() }
}
