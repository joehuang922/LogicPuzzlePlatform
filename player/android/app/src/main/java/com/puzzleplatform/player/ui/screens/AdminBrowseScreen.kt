package com.puzzleplatform.player.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DriveFileMove
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.SelectAll
import androidx.compose.material.icons.filled.SignalCellularAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.BottomAppBar
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.puzzleplatform.player.data.model.Collection
import com.puzzleplatform.player.data.model.DEFAULT_COLLECTION_ID
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.sizeLabel
import com.puzzleplatform.player.ui.DIFFICULTY_LABELS

/**
 * Browse collections and pick a question to edit, like the web admin's collection
 * browser. Tap a collection to list its questions; tap a question to open
 * [AdminPuzzleEditScreen]. Questions the solver gate flagged carry a red badge.
 * Long-press a question to start selecting; the selection can then have its difficulty
 * set, be moved to another collection, or be deleted, like the web browser's bulk bar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminBrowseScreen(
    onBack: () -> Unit,
    onEditPuzzle: (puzzleId: String) -> Unit,
    vm: AdminBrowseViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()

    // Coming back from the editor: re-read counts and the open list so a save or
    // delete shows. Also fires on first composition, which the VM skips mid-load.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.refresh() }

    var dialog by remember { mutableStateOf<BulkDialog?>(null) }
    BackHandler(enabled = state.selecting) { vm.clearSelection() }
    val busy = state.bulkBusy != null

    Scaffold(
        topBar = {
            if (state.selecting) {
                TopAppBar(
                    title = { Text("${state.selected.size} selected") },
                    navigationIcon = {
                        IconButton(onClick = vm::clearSelection, enabled = !busy) {
                            Icon(Icons.Filled.Close, contentDescription = "Clear selection")
                        }
                    },
                    actions = {
                        IconButton(onClick = vm::selectAll, enabled = !busy) {
                            Icon(Icons.Filled.SelectAll, contentDescription = "Select all")
                        }
                    },
                )
            } else {
                TopAppBar(
                    title = { Text("Edit questions") },
                    navigationIcon = {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                    },
                )
            }
        },
        bottomBar = {
            if (state.selecting) {
                BottomAppBar {
                    TextButton(onClick = { dialog = BulkDialog.DIFFICULTY }, enabled = !busy, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Filled.SignalCellularAlt, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Difficulty")
                    }
                    TextButton(onClick = { dialog = BulkDialog.MOVE }, enabled = !busy, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Filled.DriveFileMove, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Move")
                    }
                    TextButton(onClick = { dialog = BulkDialog.DELETE }, enabled = !busy, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Filled.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                        Spacer(Modifier.width(4.dp))
                        Text("Delete", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
    ) { padding ->
        when {
            state.loading -> Column(
                Modifier.fillMaxSize().padding(padding),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) { CircularProgressIndicator() }
            state.error != null && state.collections.isEmpty() -> Column(
                Modifier.fillMaxSize().padding(padding),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text("Error: ${state.error}", color = MaterialTheme.colorScheme.error)
                TextButton(onClick = vm::load) { Text("Retry") }
            }
            else -> LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding).padding(horizontal = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                item {
                    if (state.refreshing || state.refreshingPuzzles) {
                        LinearProgressIndicator(Modifier.fillMaxWidth().height(2.dp))
                    } else if (state.refreshFailed) {
                        Text(
                            "Couldn't reach the server — showing the questions saved on this device.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }
                state.bulkBusy?.let { label ->
                    item {
                        Text(
                            "$label ${state.selected.size} question(s)…",
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }
                state.bulkMessage?.let { message ->
                    item {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                message,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (state.bulkFailed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                                modifier = Modifier.weight(1f),
                            )
                            TextButton(onClick = vm::dismissBulkMessage) { Text("OK") }
                        }
                    }
                }
                item {
                    Text(
                        "Tap a collection to list its questions, then a question to edit its board " +
                            "and details. Long-press questions to change several at once.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                }
                items(state.collections, key = { "col-${it.id}" }) { c ->
                    BrowseCollectionRow(
                        collection = c,
                        expanded = state.expandedId == c.id,
                        onToggle = { vm.toggle(c.id) },
                    )
                    if (state.expandedId == c.id) {
                        when {
                            state.loadingPuzzles -> Text(
                                "Loading questions…",
                                modifier = Modifier.padding(start = 16.dp, bottom = 8.dp),
                            )
                            state.puzzlesError != null -> Text(
                                "Error: ${state.puzzlesError}",
                                color = MaterialTheme.colorScheme.error,
                                modifier = Modifier.padding(start = 16.dp, bottom = 8.dp),
                            )
                            state.puzzles.isEmpty() -> Text(
                                "No questions in this collection.",
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(start = 16.dp, bottom = 8.dp),
                            )
                            else -> {
                                for (p in state.puzzles) {
                                    BrowsePuzzleRow(
                                        puzzle = p,
                                        selecting = state.selecting,
                                        selected = p.id in state.selected,
                                        onClick = { if (state.selecting) vm.toggleSelected(p.id) else onEditPuzzle(p.id) },
                                        onLongClick = { vm.toggleSelected(p.id) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    BulkDialogs(
        dialog = dialog,
        count = state.selected.size,
        moveTargets = state.collections.filter { it.id != DEFAULT_COLLECTION_ID && !it.sealed && it.id != state.expandedId },
        canMoveToNone = state.expandedId != DEFAULT_COLLECTION_ID,
        onDismiss = { dialog = null },
        onDifficulty = vm::bulkSetDifficulty,
        onMove = vm::bulkMove,
        onDelete = vm::bulkDelete,
    )
}

private enum class BulkDialog { DIFFICULTY, MOVE, DELETE }

@Composable
private fun BulkDialogs(
    dialog: BulkDialog?,
    count: Int,
    // Where the selection can go: the real, unsealed collections other than the open one.
    moveTargets: List<Collection>,
    canMoveToNone: Boolean,
    onDismiss: () -> Unit,
    onDifficulty: (Int) -> Unit,
    onMove: (Int) -> Unit,
    onDelete: () -> Unit,
) {
    when (dialog) {
        null -> Unit
        BulkDialog.DIFFICULTY -> AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("Set difficulty of $count question(s)") },
            text = {
                Column {
                    for (level in 1..5) {
                        Text(
                            DIFFICULTY_LABELS[level] ?: "$level",
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onDismiss(); onDifficulty(level) }
                                .padding(vertical = 12.dp),
                        )
                    }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        )
        BulkDialog.MOVE -> AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("Move $count question(s) to") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    if (canMoveToNone) {
                        Text(
                            "No collection",
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onDismiss(); onMove(DEFAULT_COLLECTION_ID) }
                                .padding(vertical = 12.dp),
                        )
                    }
                    for (c in moveTargets) {
                        Text(
                            c.name,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onDismiss(); onMove(c.id) }
                                .padding(vertical = 12.dp),
                        )
                    }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        )
        BulkDialog.DELETE -> AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("Delete $count question(s)?") },
            text = { Text("They will be removed from their collection. This cannot be undone here.") },
            confirmButton = {
                TextButton(onClick = { onDismiss(); onDelete() }) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        )
    }
}

@Composable
private fun BrowseCollectionRow(collection: Collection, expanded: Boolean, onToggle: () -> Unit) {
    Card(modifier = Modifier.fillMaxWidth().clickable(onClick = onToggle)) {
        Row(
            Modifier.padding(12.dp).fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text((if (expanded) "▾ " else "▸ ") + collection.name, fontWeight = FontWeight.Medium)
                if (collection.sealed) SealedPill(Modifier.padding(vertical = 2.dp))
                collection.publisher?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text("${collection.puzzleCount}", style = MaterialTheme.typography.bodySmall)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BrowsePuzzleRow(
    puzzle: Puzzle,
    selecting: Boolean,
    selected: Boolean,
    onClick: () -> Unit,
    onLongClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
            .padding(start = if (selecting) 4.dp else 20.dp, top = 6.dp, bottom = 6.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (selecting) {
            Checkbox(checked = selected, onCheckedChange = { onClick() })
        }
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(puzzle.title ?: "(none)", style = MaterialTheme.typography.bodyMedium)
                validationLabel(puzzle.validationStatus)?.let {
                    Spacer(Modifier.width(6.dp))
                    ValidationBadge(it)
                }
            }
            val diff = DIFFICULTY_LABELS[puzzle.difficulty] ?: puzzle.difficulty
            val size = puzzle.sizeLabel()?.let { " · $it" } ?: ""
            val author = puzzle.author?.let { " · $it" } ?: ""
            Text(
                "${puzzle.puzzleTypeJpLabel} · $diff$size$author",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (!selecting) {
            Icon(
                Icons.Filled.Edit,
                contentDescription = "Edit",
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/** A small red chip for a gate verdict that needs editorial review. */
@Composable
fun ValidationBadge(label: String) {
    Surface(
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer,
        shape = RoundedCornerShape(4.dp),
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp),
        )
    }
}

/**
 * The badge text for a flagged gate verdict, matching the web admin's ValidationBadge;
 * null for "unique" and unclassified questions, which show nothing.
 */
fun validationLabel(status: String?): String? = when (status) {
    "none" -> "No solution"
    "multiple" -> "Multiple solutions"
    "unknown" -> "Unsolved (timed out)"
    else -> null
}
