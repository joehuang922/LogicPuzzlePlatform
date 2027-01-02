package com.puzzleplatform.player.ui.screens

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material3.Switch
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.contentColorFor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.BatchRules
import com.puzzleplatform.player.puzzle.BoardDraft
import com.puzzleplatform.player.puzzle.ItemStatus
import com.puzzleplatform.player.puzzle.NonogramRepair
import com.puzzleplatform.player.ui.DIFFICULTY_LABELS
import com.puzzleplatform.player.ui.board.ZoomableImage

/**
 * Create one *or many* questions from album photos. The puzzle type (sudoku,
 * nonogram, kakuro, slitherlink, nurikabe, heyawake, picto link, yajilin, ripple effect, masyu, slalom, shakashaka, akari, number link, shikaku, fillomino, kuralin, norinori, double choco, LITS, nurimaze, hitori, nuritwin, tentaishow, unequal sudoku, corner chain, sinkamino, balance link, L-Ring, Hashi, skeleton puzzle, pencils, choco banana or hell golf, see [AuthoringType]) is picked from a dropdown and applies to the whole
 * batch. A single pick is just a batch of one — same flow throughout. Steps:
 * pick images → Parse all (OCR each) → review/fix any tile (full-screen, with the
 * source photo beside it: sudoku on the real player board, nonogram as editable clue
 * lines, the grid types as a cell-by-cell editor on the player board) → Create all valid, which runs the server's per-question checks on each.
 * The create button is re-runnable: created tiles drop out, so fixing a rejected
 * board and pressing again sends only the remainder.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AdminQuestionScreen(
    onBack: () -> Unit,
    vm: AdminQuestionViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()

    // A tile under review takes over the whole screen so the source photo and the
    // board are both visible without a cramped sheet. Same VM, so edits persist.
    val reviewItem = state.reviewItem
    if (reviewItem != null) {
        ReviewScreen(
            type = state.type,
            item = reviewItem,
            selectedCell = state.selectedCell,
            defaultDifficulty = state.defaultDifficulty,
            onDone = vm::closeReview,
            onSelectCell = vm::selectCell,
            onTitle = { vm.setItemTitle(reviewItem.id, it) },
            onAuthor = { vm.setItemAuthor(reviewItem.id, it) },
            onDifficulty = { vm.setItemDifficulty(reviewItem.id, it) },
            onSpecial = { vm.setItemSpecial(reviewItem.id, it) },
            onRemove = { vm.removeItem(reviewItem.id) },
            onEditBoard = { vm.editBoard(reviewItem.id, it) },
            onOverrideGate = { vm.overrideGate(reviewItem.id) },
            canCreateAnyway = state.canCreateAnyway(reviewItem),
            hasFormatProblems = reviewItem.formatProblems(state.type).isNotEmpty(),
            onCreateAnyway = { vm.createAnyway(reviewItem.id) },
            overrideEnabled = !state.creating,
            onUndoNonogramFix = { vm.undoNonogramFix(reviewItem.id, it) },
            onApplyNonogramFix = { vm.applyNonogramFix(reviewItem.id, it) },
            onRecheckNonogram = { vm.recheckNonogram(reviewItem.id) },
        )
        return
    }

    val picker = rememberLauncherForActivityResult(
        // No-arg = the system's own max-selection limit; avoids the IllegalArgument
        // crash a hardcoded maxItems can hit on devices with a lower limit.
        ActivityResultContracts.PickMultipleVisualMedia()
    ) { uris -> if (uris.isNotEmpty()) vm.setImages(uris) }

    val toParse = state.items.count {
        it.status == ItemStatus.PENDING || it.status == ItemStatus.PARSE_FAILED
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Create question(s)") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
        bottomBar = {
            if (state.items.isNotEmpty()) {
                CreateFooter(
                    eligibleCount = state.eligibleCount,
                    summary = batchSummary(state),
                    busy = state.creating,
                    enabled = state.eligibleCount > 0 && !state.creating && !state.parsing,
                    onCreate = vm::createAllValid,
                )
            }
        },
    ) { padding ->
        LazyVerticalGrid(
            columns = GridCells.Adaptive(minSize = 120.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            contentPadding = PaddingValues(vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header: picker + shared controls + parse. Spans the whole width so it
            // scrolls with the tiles below it.
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    TypeDropdown(
                        selected = state.type,
                        enabled = !state.parsing && !state.creating,
                        onSelect = vm::setType,
                    )

                    OutlinedButton(
                        onClick = {
                            picker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(if (state.items.isEmpty()) "Pick images from album" else "Pick different images")
                    }

                    if (state.items.isEmpty()) {
                        Text(
                            "Pick one or several ${state.type.label.lowercase()} photos. Each becomes " +
                                "a tile you can parse, review, and create.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        // Shared across every tile.
                        CollectionDropdown(
                            collections = state.collections,
                            selectedId = state.srcCollectionId,
                            onSelect = vm::setSrcCollection,
                        )

                        Text("Default difficulty", fontWeight = FontWeight.Medium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            for (level in 1..5) {
                                FilterChip(
                                    selected = state.defaultDifficulty == level,
                                    onClick = { vm.setDefaultDifficulty(level) },
                                    label = { Text(DIFFICULTY_LABELS[level] ?: "$level") },
                                )
                            }
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Original size", fontWeight = FontWeight.Medium)
                                Text(
                                    "For giant boards: send the photos unshrunk so small cells stay sharp.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Switch(
                                checked = state.originalSize,
                                onCheckedChange = vm::setOriginalSize,
                                enabled = !state.parsing,
                            )
                        }

                        Button(
                            onClick = vm::parse,
                            enabled = state.parserConfigured && !state.parsing && toParse > 0,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            if (state.parsing) {
                                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                            } else {
                                Text(if (toParse > 0) "Parse all ($toParse)" else "All parsed")
                            }
                        }
                        if (!state.parserConfigured) {
                            Text(
                                "No parser URL configured — set PARSER_URL to enable OCR.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (state.parsing) {
                            Text(
                                "Parsing… a cold parser can take up to a minute.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Text(
                            when (state.type) {
                                AuthoringType.SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits, and set its title."
                                AuthoringType.COMBO_SUDOKU ->
                                    "Tap a tile to review its photo and boards side by side, fix mis-read " +
                                        "digits or a misplaced board, and set its title. A red tile has " +
                                        "digits repeated in a row, column or box."
                                AuthoringType.NONOGRAM ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "clues or phantom lines, and set its title. A red tile has clues " +
                                        "the server will reject."
                                AuthoringType.KAKURO ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "cells and sums, and set its title. A red tile has sums that " +
                                        "can't be right."
                                AuthoringType.BLOCK_KAKURO ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "cells, sums and blocks, and set its title. A red tile has sums " +
                                        "or blocks that can't be right."
                                AuthoringType.SLITHERLINK ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "clues or phantom lines, and set its title. A red tile has clues " +
                                        "that can't be right."
                                AuthoringType.NURIKABE ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "clues or phantom lines, and set its title. A red tile has clues " +
                                        "that can't be right."
                                AuthoringType.HEYAWAKE ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "clues, walls or phantom lines, and set its title. A red tile has " +
                                        "rooms or clues that can't be right."
                                AuthoringType.PICTO_LINK ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "clues or phantom lines, and set its title. A red tile has clues " +
                                        "that can't all be paired."
                                AuthoringType.YAJILIN ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "arrows, counts or phantom lines, and set its title. A red tile has " +
                                        "clues that can't be right."
                                AuthoringType.RIPPLE_EFFECT ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "numbers, walls or phantom lines, and set its title. A red tile has " +
                                        "walls or numbers that can't be right."
                                AuthoringType.MASYU ->
                                    "Tap a tile to review its photo and circles side by side, fix mis-read " +
                                        "circles or phantom lines, and set its title. A red tile has " +
                                        "circles that can't be right."
                                AuthoringType.SLALOM ->
                                    "Tap a tile to review its photo and gates side by side, fix mis-read " +
                                        "walls, gates, numbers or phantom lines, and set its title. A red " +
                                        "tile has gates or a start that can't be right."
                                AuthoringType.SHAKASHAKA ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "black cells, numbers or phantom lines, and set its title. A red " +
                                        "tile has numbers that can't be right."
                                AuthoringType.AKARI ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls, numbers or phantom lines, and set its title. A red " +
                                        "tile has numbers that can't be right."
                                AuthoringType.NUMBER_LINK ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers or phantom lines, and set its title. A red tile has " +
                                        "a number without exactly one partner."
                                AuthoringType.SHIKAKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "areas or phantom lines, and set its title. A red tile has areas " +
                                        "that can't tile the grid."
                                AuthoringType.FILLOMINO ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers or phantom lines, and set its title. A red tile has " +
                                        "numbers that can't fit their rooms."
                                AuthoringType.KURALIN ->
                                    "Tap a tile to review its photo and circles side by side, fix mis-read " +
                                        "circles or a miscounted grid, and set its title. A red tile has " +
                                        "no circles."
                                AuthoringType.NORINORI ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "walls or phantom lines, and set its title. A red tile has " +
                                        "walls or rooms that can't be right."
                                AuthoringType.DOUBLE_CHOCO ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "colors, numbers or phantom lines, and set its title. A red tile " +
                                        "has colors or numbers that can't be right."
                                AuthoringType.LITS ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "walls or phantom lines, and set its title. A red tile has " +
                                        "walls or rooms that can't be right."
                                AuthoringType.NURIMAZE ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "walls, symbols or phantom lines, and set its title. A red tile has " +
                                        "walls or a start/goal that can't be right."
                                AuthoringType.HITORI ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers or phantom lines, and set its title. A red tile has " +
                                        "blank cells or numbers that can't be right."
                                AuthoringType.NURITWIN ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "walls, numbers or phantom lines, and set its title. A red tile has " +
                                        "walls, rooms or numbers that can't be right."
                                AuthoringType.TENTAISHOW ->
                                    "Tap a tile to review its photo and dots side by side, fix mis-read " +
                                        "dots or a miscounted grid, and set its title. A red tile has no " +
                                        "dots or dots that share a cell."
                                AuthoringType.UNEQUAL_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or signs, and set its title. A red tile has givens that " +
                                        "repeat or break a sign, or gaps with no sign."
                                AuthoringType.CALC_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits, signs or numbers, and set its title. A red tile has a number " +
                                        "out of range, givens that repeat, or givens that break a clue."
                                AuthoringType.JOINT_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or joints, and set its title. A red tile has no givens, " +
                                        "givens that repeat, or neighbouring givens that break their joint."
                                AuthoringType.DIAGONAL_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits, and set its title. A red tile has givens that repeat in a " +
                                        "row, column, box or diagonal, or no givens."
                                AuthoringType.DIFF_ONE_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or double lines, and set its title. A red tile has no givens, " +
                                        "givens that repeat, or neighbouring givens that break their edge."
                                AuthoringType.ZIGZAG_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or room walls, and set its title. A red tile has rooms that " +
                                        "aren't nine cells each, or givens that repeat."
                                AuthoringType.ARROW_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or arrows, and set its title. A red tile has arrows that share " +
                                        "a cell or can't add up, or givens that repeat."
                                AuthoringType.FRAMED_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits, cage walls or sums, and set its title. A red tile has cages " +
                                        "without exactly one sum on their first cell, sums that miss 405, or " +
                                        "givens that repeat."
                                AuthoringType.CHAIN_SUDOKU ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "digits or links, and set its title. A red tile has cells outside " +
                                        "a chain, chains that aren't N cells, or givens that repeat."
                                AuthoringType.CORNER_CHAIN ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "clues or phantom lines, and set its title. A red tile has clues " +
                                        "that can't be right."
                                AuthoringType.CHAIN_BLOCK ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "numbers or ? clues and phantom lines, and set its title. A red tile has " +
                                        "no clues, clues side by side or a number bigger than the board."
                                AuthoringType.KURODOKO ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "numbers and phantom lines, and set its title. A red tile has " +
                                        "no clues, a 1, or a number bigger than its row and column allow."
                                AuthoringType.SUKORO ->
                                    "Tap a tile to review its photo and numbers side by side, fix mis-read " +
                                        "numbers and phantom lines, and set its title. A red tile has no " +
                                        "givens, two equal ones side by side, or one too big for its place."
                                AuthoringType.YAJISAN_KAZUSAN ->
                                    "Tap a tile to review its photo and clues side by side, fix mis-read " +
                                        "arrows, numbers or phantom lines, and set its title. A red tile has no " +
                                        "clues, an arrow off the board, or a number as big as the board."
                                AuthoringType.MIDDLE_LOOP ->
                                    "Tap a tile to review its photo and dots side by side, fix mis-read " +
                                        "dots or a miscounted grid, and set its title. A red tile has no dots."
                                AuthoringType.DOTCHI_LOOP ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "circles or walls, and set its title. A red tile has a wall that ends " +
                                        "inside a room, no white circles or only one room."
                                AuthoringType.KINKONKAN ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "clues or walls, and set its title. A red tile has a wall that ends inside " +
                                        "a room, a letter without its twin, or a letter with two numbers."
                                AuthoringType.ICEBARN ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "ice, arrows or the IN and OUT tags, and set its title. A red tile has no " +
                                        "ice or arrows, IN and OUT at one place, or two arrows that clash."
                                AuthoringType.HEYAMARU ->
                                    "Tap a tile to review its photo and rooms side by side, fix mis-read " +
                                        "clues, walls or phantom lines, and set its title. A red tile has " +
                                        "rooms that can't be right, a clue over twice its room, or no clues."
                                AuthoringType.NIKUZUKE ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "clues, skeletons or phantom lines, and set its title. A red tile has no " +
                                        "clues, clues that don't add up to the board, or a skeleton through two clues."
                                AuthoringType.SINKAMINO ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "black cells, squares or arrows, and set its title. A red tile has " +
                                        "no arrows or an arrow that can't be right."
                                AuthoringType.BALANCE_LINK ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "black cells or symbols, and set its title. A red tile has a symbol " +
                                        "that can't be paired."
                                AuthoringType.L_RING, AuthoringType.PERFECT_L_RING, AuthoringType.DOUBLE_L_RING ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "arrows, and set its title. A red tile has no arrows or an arrow " +
                                        "pointing off the board."
                                AuthoringType.HASHI ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "islands, and set its title. A red tile has no islands, an odd total " +
                                        "or an island its neighbours can't satisfy."
                                AuthoringType.SKELETON_PUZZLE ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "cells or words, and set its title. A red tile's slots and words " +
                                        "don't match by length."
                                AuthoringType.NUMBER_SKELETON ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "blocks or numbers, and set its title. A red tile's slots and numbers " +
                                        "don't match by length."
                                AuthoringType.BALLOON_BOX ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "grey cells or numbers, and set its title. A red tile has no numbers, " +
                                        "or its numbers don't add up to its grey cells."
                                AuthoringType.PENCILS ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers or heads, and set its title. A red tile has no clues or a " +
                                        "head with no room for its body."
                                AuthoringType.CHOCO_BANANA ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers, and set its title. A red tile has no clues or a clue " +
                                        "bigger than the grid."
                                AuthoringType.HELL_GOLF ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "balls, goals or lakes, and set its title. A red tile has no balls, " +
                                        "a ball count that differs from its goals, or a ball that can't move."
                                AuthoringType.ZEBRA_ROPE ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "ropes or circles, and set its title. A red tile has no clues or a " +
                                        "rope or circle that can't be right."
                                AuthoringType.MANNEQUIN_GATE_2 ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "gray lines, and set its title. A red tile has no lines or a line " +
                                        "that can't be right."
                                AuthoringType.WHIMSICAL_KNIGHT ->
                                    "Tap a tile to review its photo and dots side by side, fix mis-read " +
                                        "gray squares, circles or squares, and set its title. A red tile has " +
                                        "no clues or a clue that can't be right."
                                AuthoringType.OMINO_TREE ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "numbers or arrows, and set its title. A red tile has no arrows or an " +
                                        "arrow that can't be right."
                                AuthoringType.MINUS_ROOM ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls, numbers, circles or the 1〜N range, and set its title. A red " +
                                        "tile has a wall that ends inside a room or a value out of range."
                                AuthoringType.TILE_PAINT ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls, clue cells or clue numbers, and set its title. A red tile has a " +
                                        "wall that ends inside a tile, a clue with no cells or one too big for them."
                                AuthoringType.TETRO_CHAIN_K ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "circles, and set its title. A red tile has no circles or a misplaced circle."
                                AuthoringType.THREE_WAY_ROAD ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "triangles or circles, and set its title. A red tile has no clues, a " +
                                        "misplaced clue or a triangle in a corner."
                                AuthoringType.MELON_PIE ->
                                    "Tap a tile to review its photo and lattice side by side, fix mis-read " +
                                        "circles, and set its title. A red tile has no circles, a colour with an " +
                                        "odd count, or two circles on one point."
                                AuthoringType.HALF_FULL_PAINT ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls or circles, and set its title. A red tile has a wall that ends " +
                                        "inside a room, a misplaced circle, no circles or only one room."
                                AuthoringType.MAJORITY_YAJILIX ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "clues (letter or arrow), and set its title. A red tile has no clues " +
                                        "or a clue with no cells in its direction."
                                AuthoringType.YAJILIX ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "clues (letter, number or arrow), and set its title. A red tile has no " +
                                        "clues or a clue counting more cells than lie in its direction."
                                AuthoringType.COUNTRY_ROAD ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls or numbers, and set its title. A red tile has a wall that ends " +
                                        "inside a room, two numbers in one room or a number too big for its room."
                                AuthoringType.DUMBBELL ->
                                    "Tap a tile to review its photo and grid side by side, fix mis-read " +
                                        "walls or numbers, and set its title. A red tile has a wall that ends " +
                                        "inside a room, two numbers in one room, a number under 3 or a room " +
                                        "that can't hold a dumbbell."
                                AuthoringType.ORE_DANGO ->
                                    "Tap a tile to review its photo and circles side by side, fix mis-read " +
                                        "circles, numbers or lines, and set its title. A red tile has a line " +
                                        "that isn't straight, a branching or looping skewer, two numbers on a " +
                                        "skewer, a number bigger than its skewer, or no numbers."
                                AuthoringType.DOT_PLATE ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "dots or given lines, and set its title. A red tile has a dot on a " +
                                        "corner, a dot with more than 3 lines, or no dots."
                                AuthoringType.STARING_ARROWS_2 ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "black cells or numbers, and set its title. A red tile has a number " +
                                        "bigger than its white neighbours, no numbers, or no white cells."
                                AuthoringType.FAKE_ARROW ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "arrows or walls, and set its title. A red tile has a wall that " +
                                        "doesn't close off a room, a room with no arrow, or only one room."
                                AuthoringType.PICTURESQUE_MAZE ->
                                    "Tap a tile to review its photo and maze side by side, fix mis-read " +
                                        "walls or openings, and set its title. A red tile has no route, a tied " +
                                        "shortest route, or loops or sealed cells (usually a misread wall)."
                                AuthoringType.COLOR_NONOGRAM ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "numbers or colors, and set its title. A red tile has a clue too long for " +
                                        "its line, or rows and columns with different counts of a color."
                                AuthoringType.IRREGULAR_NONOGRAM ->
                                    "Tap a tile to review its photo and board side by side, fix mis-read " +
                                        "clues or cells of the shape, and set its title. A red tile has a clue " +
                                        "that doesn't fit its piece, overlapping clues, or a piece with no clue."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            items(state.items, key = { it.id }) { item ->
                BatchTile(
                    type = state.type,
                    item = item,
                    defaultDifficulty = state.defaultDifficulty,
                    onClick = { vm.openReview(item.id) },
                )
            }
        }
    }
}

/**
 * One image in the grid: its mini-board (or picked photo while un-parsed) + a status badge,
 * then its title / status and, once parsed, its difficulty and author.
 */
@Composable
private fun BatchTile(type: AuthoringType, item: BatchItem, defaultDifficulty: Int, onClick: () -> Unit) {
    Column(
        modifier = Modifier.clickable(onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.size(120.dp)) {
            val hasGrid = item.status in GRID_STATUSES
            if (hasGrid) {
                BoardDraftMiniBoard(type = type, board = item.board, size = 120.dp)
            } else {
                AsyncImage(
                    model = item.uri,
                    contentDescription = "Picked puzzle image",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(120.dp),
                )
            }
            if (item.status == ItemStatus.PARSING || item.status == ItemStatus.CREATING ||
                item.nonogramCheck is NonogramRepair.Check.Running
            ) {
                CircularProgressIndicator(Modifier.size(28.dp), strokeWidth = 3.dp)
            }
            StatusBadge(
                item = item,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(4.dp),
            )
        }
        Text(
            text = tileCaption(item),
            style = MaterialTheme.typography.bodySmall,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            color = if (item.status == ItemStatus.PARSE_FAILED || item.status == ItemStatus.CREATE_FAILED)
                MaterialTheme.colorScheme.error
            else
                MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (item.status in GRID_STATUSES) {
            // One line, difficulty first, so a long author is what gets cut off.
            Text(
                text = tileDetails(item, defaultDifficulty),
                style = MaterialTheme.typography.labelSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.width(120.dp),
            )
        }
    }
}

/** "Hard · Author": the difficulty it will be created with (the batch default if unread), then any author. */
private fun tileDetails(item: BatchItem, defaultDifficulty: Int): String {
    val level = BatchRules.resolveDifficulty(item.difficulty, defaultDifficulty)
    val difficulty = DIFFICULTY_LABELS[level] ?: "$level"
    val author = item.author.trim()
    return if (author.isEmpty()) difficulty else "$difficulty · $author"
}

@Composable
private fun StatusBadge(item: BatchItem, modifier: Modifier = Modifier) {
    val (label, color) = when (item.status) {
        ItemStatus.CREATED -> "✓" to MaterialTheme.colorScheme.primary
        ItemStatus.PARSE_FAILED, ItemStatus.CREATE_FAILED -> "!" to MaterialTheme.colorScheme.error
        ItemStatus.PARSED -> when (item.nonogramCheck) {
            is NonogramRepair.Check.Running -> "checking" to MaterialTheme.colorScheme.secondary
            is NonogramRepair.Check.Fixed -> "fixed" to CHECK_FIXED_COLOR
            is NonogramRepair.Check.Stuck -> "check" to CHECK_SUSPECT_COLOR
            else -> "ready" to MaterialTheme.colorScheme.secondary
        }
        else -> return
    }
    // The check's own colors aren't theme roles: white text on them.
    val onColor = if (color == CHECK_FIXED_COLOR || color == CHECK_SUSPECT_COLOR) Color.White else contentColorFor(color)
    Surface(color = color, contentColor = onColor, shape = RoundedCornerShape(50), modifier = modifier) {
        Text(
            label,
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
        )
    }
}

/** The create bar pinned to the bottom; summary reflects progress across the batch. */
@Composable
private fun CreateFooter(
    eligibleCount: Int,
    summary: String?,
    busy: Boolean,
    enabled: Boolean,
    onCreate: () -> Unit,
) {
    Surface(tonalElevation = 3.dp) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (summary != null) {
                Text(
                    summary,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Button(
                onClick = onCreate,
                enabled = enabled,
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (busy) {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                } else {
                    Text("Create all valid ($eligibleCount)")
                }
            }
        }
    }
}

/**
 * Full-screen review for a single tile: the zoomable source photo on top (so the user
 * can read the original closely) and the type's [BoardDraftEditor] below.
 * A pinned top bar and a bottom button both say Done — every edit is already saved
 * to state as it's typed, so "Done" just returns to the grid.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun ReviewScreen(
    type: AuthoringType,
    item: BatchItem,
    selectedCell: String?,
    defaultDifficulty: Int,
    onDone: () -> Unit,
    onSelectCell: (String?) -> Unit,
    onTitle: (String) -> Unit,
    onAuthor: (String) -> Unit,
    onDifficulty: (Int?) -> Unit,
    onSpecial: (Boolean) -> Unit,
    onRemove: () -> Unit,
    onEditBoard: ((BoardDraft) -> BoardDraft) -> Unit,
    onOverrideGate: () -> Unit,
    canCreateAnyway: Boolean,
    hasFormatProblems: Boolean,
    onCreateAnyway: () -> Unit,
    overrideEnabled: Boolean,
    onUndoNonogramFix: (NonogramRepair.Fix) -> Unit,
    onApplyNonogramFix: (NonogramRepair.Fix) -> Unit,
    onRecheckNonogram: () -> Unit,
) {
    // System back closes the review rather than leaving the authoring screen.
    BackHandler(onBack = onDone)

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Review") },
                navigationIcon = {
                    IconButton(onClick = onDone) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Done")
                    }
                },
                actions = {
                    IconButton(onClick = onRemove) {
                        Icon(Icons.Filled.Delete, contentDescription = "Remove from batch")
                    }
                    TextButton(onClick = onDone) {
                        Icon(Icons.Filled.Check, contentDescription = null)
                        Text("Done")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                when (type) {
                    AuthoringType.SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit. Conflicts show in red."
                    AuthoringType.COMBO_SUDOKU ->
                        "Compare the photo with the boards — pinch to zoom either, tap a cell to fix a " +
                            "mis-read digit, or pick a board to move or remove it. Conflicts show in red."
                    AuthoringType.NONOGRAM ->
                        "Compare the photo with the clues — pinch to zoom the photo, edit a line's clue " +
                            "as numbers separated by spaces, delete a phantom line, or add a missed one."
                    AuthoringType.KAKURO ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to switch " +
                            "it between clue and white or fix its sums."
                    AuthoringType.BLOCK_KAKURO ->
                        "Compare the photo with the grid — pinch to zoom the photo. Cells: tap a cell to " +
                            "switch it between clue and white or fix its sums. Blocks: drag to add a block, " +
                            "tap a block's sum cell to fix its sum or delete it."
                    AuthoringType.SLITHERLINK ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its clue, delete a phantom line, or add a missed one."
                    AuthoringType.NURIKABE ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its island clue, delete a phantom line, or add a missed one."
                    AuthoringType.HEYAWAKE ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its room's clue or walls, delete a phantom line, or add a missed one."
                    AuthoringType.PICTO_LINK ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its clue (10+ are often mis-read), delete a phantom line, or add a missed one."
                    AuthoringType.YAJILIN ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its arrow or count, delete a phantom line, or add a missed one."
                    AuthoringType.RIPPLE_EFFECT ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its number or walls, delete a phantom line, or add a missed one."
                    AuthoringType.MASYU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its circle, delete a phantom line, or add a missed one."
                    AuthoringType.SLALOM ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its wall, gate or gate number, move the start, delete a phantom line, or add " +
                            "a missed one."
                    AuthoringType.SHAKASHAKA ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make " +
                            "it white or black or fix its number, delete a phantom line, or add a missed one."
                    AuthoringType.AKARI ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make " +
                            "it white or a wall or fix its number, delete a phantom line, or add a missed one."
                    AuthoringType.NUMBER_LINK ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its number, delete a phantom line, or add a missed one."
                    AuthoringType.SHIKAKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its area clue, delete a phantom line, or add a missed one."
                    AuthoringType.FILLOMINO ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its number, delete a phantom line, or add a missed one."
                    AuthoringType.KURALIN ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a grid line or " +
                            "corner to cycle its circle, or add or remove a row or column at the edge."
                    AuthoringType.MIDDLE_LOOP ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell's center or the " +
                            "line between two cells to add or remove a dot, or add or remove a row or column at the edge."
                    AuthoringType.DOTCHI_LOOP ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Circles, tap a cell to " +
                            "cycle its circle; in Walls, tap a line between two cells to toggle its wall. " +
                            "Add or remove a row or column at the edge."
                    AuthoringType.KINKONKAN ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Clues, tap beside " +
                            "the border to type a clue; in Walls, tap a line between two cells to toggle " +
                            "its wall. Add or remove a row or column at the edge."
                    AuthoringType.ICEBARN ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Ice, tap a cell to " +
                            "toggle it; in Arrows, tap a line between two cells to cycle its arrow; in IN and " +
                            "OUT, tap at the border to move the tag. Add or remove a row or column at the edge."
                    AuthoringType.NORINORI ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its walls, delete a phantom line, or add a missed one."
                    AuthoringType.DOUBLE_CHOCO ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make " +
                            "it white or gray or fix its number, delete a phantom line, or add a missed one."
                    AuthoringType.LITS ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its walls, delete a phantom line, or add a missed one."
                    AuthoringType.NURIMAZE ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its symbol (S, G, circle, triangle) or walls, delete a phantom line, or add a missed one."
                    AuthoringType.HITORI ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its number, delete a phantom line, or add a missed one."
                    AuthoringType.NURITWIN ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its room's number or walls, delete a phantom line, or add a missed one."
                    AuthoringType.TENTAISHOW ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell center, " +
                            "edge or corner to cycle its dot, or add or remove a row or column at the edge."
                    AuthoringType.UNEQUAL_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or tap the gap between two cells to cycle its sign."
                    AuthoringType.CALC_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or tap the gap between two cells to cycle its sign or type its number."
                    AuthoringType.JOINT_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or tap the gap between two cells to add or remove its joint."
                    AuthoringType.DIAGONAL_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit. Both diagonals must hold 1–9 too."
                    AuthoringType.DIFF_ONE_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or tap near the edge between two cells to add or remove its double line."
                    AuthoringType.ZIGZAG_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or switch to Walls and tap a cell edge to fix a room wall."
                    AuthoringType.ARROW_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or switch to Arrows: drag from a circle to the arrowhead to " +
                            "draw an arrow, or tap an arrow to delete it."
                    AuthoringType.FRAMED_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or switch to Cages: tap a cell edge to fix a cage wall, or a " +
                            "cell to type its sum."
                    AuthoringType.CHAIN_SUDOKU ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix a " +
                            "mis-read digit, or tap a gap to cycle its link (black, grey, white, none)."
                    AuthoringType.CORNER_CHAIN ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its island clue, delete a phantom line, or add a missed one."
                    AuthoringType.CHAIN_BLOCK ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to type its " +
                            "block size or set it to ?, delete a phantom line, or add a missed one."
                    AuthoringType.KURODOKO ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to type its " +
                            "number (blank for none), delete a phantom line, or add a missed one."
                    AuthoringType.SUKORO ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to pick its " +
                            "number (✕ for none), delete a phantom line, or add a missed one."
                    AuthoringType.YAJISAN_KAZUSAN ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix " +
                            "its arrow or number, delete a phantom line, or add a missed one."
                    AuthoringType.HEYAMARU ->
                        "Compare the photo with the rooms — pinch to zoom the photo, tap a cell to fix " +
                            "its room's clue (up to twice its cells) or walls, delete a phantom line, or add a missed one."
                    AuthoringType.NIKUZUKE ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Clues, tap a cell to " +
                            "type its number or delete its row or column; in Skeletons, drag from a cell centre " +
                            "to a neighbour (diagonals too) to draw or erase a gray segment."
                    AuthoringType.SINKAMINO ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Cells, tap a cell to " +
                            "cycle white, black and given square; in Arrows, drag from tail to head to draw an " +
                            "arrow, or tap one to delete it."
                    AuthoringType.BALANCE_LINK ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make it " +
                            "empty or black or pick its symbol's shape and colour, delete a phantom line, or add a missed one."
                    AuthoringType.L_RING, AuthoringType.PERFECT_L_RING, AuthoringType.DOUBLE_L_RING ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make it " +
                            "empty or pick its arrow's direction, delete a phantom line, or add a missed one."
                    AuthoringType.HASHI ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a point to make it " +
                            "empty or set its island's number, delete a phantom line, or add a missed one."
                    AuthoringType.SKELETON_PUZZLE ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a square to make it a " +
                            "cell or not or mark it, fix the word list below, delete a phantom line, or add a missed one."
                    AuthoringType.NUMBER_SKELETON ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a square to make it " +
                            "white or black, fix the number list below, delete a phantom line, or add a missed one."
                    AuthoringType.BALLOON_BOX ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to make it grey " +
                            "or white or to type its number, or add or remove a row or column."
                    AuthoringType.PENCILS ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to type its " +
                            "number or pick a head's direction, delete a phantom line, or add a missed one."
                    AuthoringType.CHOCO_BANANA ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to fix its " +
                            "number, delete a phantom line, or add a missed one."
                    AuthoringType.HELL_GOLF ->
                        "Compare the photo with the grid — pinch to zoom the photo, tap a cell to type its " +
                            "ball's number or make it a lake or goal, delete a phantom line, or add a missed one."
                    AuthoringType.ZEBRA_ROPE ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Circles, tap a grid " +
                            "line or corner to cycle its circle; in Ropes, drag through cells to draw a rope, " +
                            "or tap one to delete it. Add or remove a row or column at the edge."
                    AuthoringType.MANNEQUIN_GATE_2 ->
                        "Compare the photo with the grid — pinch to zoom the photo, drag cell to cell " +
                            "(diagonals too) to draw a missed line, switch to Delete and tap a cell to remove " +
                            "a wrong line, or add or remove a row or column at the edge."
                    AuthoringType.WHIMSICAL_KNIGHT ->
                        "Compare the photo with the dots — pinch to zoom the photo, tap between four dots " +
                            "to toggle a gray square, tap a dot or between two dots to cycle its clue, or add " +
                            "or remove a row or column of dots at the edge."
                    AuthoringType.OMINO_TREE ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Numbers, tap a cell " +
                            "to type its number; in Arrows, tap an edge to cycle its arrow. Add or remove a " +
                            "row or column at the edge."
                    AuthoringType.COLOR_NONOGRAM ->
                        "Compare the photo with the board — pinch to zoom the photo. Fix a clue by typing its " +
                            "runs as length and color letter (3b 1k 8b), or a misnamed color in the color " +
                            "list. Delete a row or column that isn't there, or add a missing one at an edge."
                    AuthoringType.IRREGULAR_NONOGRAM ->
                        "Compare the photo with the board — pinch to zoom the photo. In Clues, tap a board " +
                            "cell and fix its row and column clues or flip their sides; in Shape, tap a cell to " +
                            "add it to the board or take it out."
                    AuthoringType.MINUS_ROOM ->
                        "Compare the photo with the grid — pinch to zoom the photo, check the range (Max). " +
                            "In Numbers, tap a cell to type its given; in Walls, tap a line to toggle a wall; " +
                            "in Circles, tap a line and type its difference. Add or remove a row or column at the edge."
                    AuthoringType.TILE_PAINT ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Walls, tap a line " +
                            "between two tile cells to toggle its wall; in Clues, tap a cell to select it, toggle " +
                            "it between tile and clue cell, and type its right and down numbers. Add or remove " +
                            "a row or column at the edge."
                    AuthoringType.TETRO_CHAIN_K ->
                        "Compare the photo with the grid — pinch to zoom the photo. Tap an edge midpoint or " +
                            "corner to cycle its circle (none, white, gray, black). Add or remove a row or column " +
                            "at the edge."
                    AuthoringType.THREE_WAY_ROAD ->
                        "Compare the photo with the grid — pinch to zoom the photo. Tap a cell centre to toggle " +
                            "its ▽; tap an edge midpoint or corner to cycle its circle (none, white, gray, black). " +
                            "Add or remove a row or column at the edge."
                    AuthoringType.MELON_PIE ->
                        "Compare the photo with the lattice — pinch to zoom the photo. Tap a grid point to " +
                            "cycle its circle (none, white, gray, black). Add or remove a row or column at the edge."
                    AuthoringType.HALF_FULL_PAINT ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Walls, tap a line " +
                            "between two cells to toggle its wall; in Circles, tap an edge midpoint or corner " +
                            "to cycle its circle (none, white, gray, black). Add or remove a row or column at " +
                            "the edge."
                    AuthoringType.MAJORITY_YAJILIX ->
                        "Compare the photo with the grid — pinch to zoom the photo. Tap a cell to select it, " +
                            "then pick its letter (or Empty) and its arrow. Add or remove a row or column at " +
                            "the edge."
                    AuthoringType.YAJILIX ->
                        "Compare the photo with the grid — pinch to zoom the photo. Tap a cell to select it, " +
                            "then pick its letter (or Empty), its arrow, and step its number. Add or remove a " +
                            "row or column at the edge."
                    AuthoringType.COUNTRY_ROAD ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Walls, tap a line " +
                            "between two cells to toggle its wall; in Numbers, tap a cell and type its number. " +
                            "Add or remove a row or column at the edge."
                    AuthoringType.DUMBBELL ->
                        "Compare the photo with the grid — pinch to zoom the photo. In Walls, tap a line " +
                            "between two cells to toggle its wall; in Numbers, tap a cell and type its number. " +
                            "Add or remove a row or column at the edge."
                    AuthoringType.ORE_DANGO ->
                        "Compare the photo with the circles — pinch to zoom the photo. In Circles, tap a " +
                            "point to cycle empty → circle → 0 … 9 → empty; in Lines, drag from circle to " +
                            "circle to draw or erase a line. Add or remove a row or column at the edge."
                    AuthoringType.DOT_PLATE ->
                        "Compare the photo with the board — pinch to zoom the photo. In Dots, tap a grid " +
                            "point to add or remove its dot; in Lines, tap an edge to toggle a given line. " +
                            "Add or remove a row or column at the edge."
                    AuthoringType.STARING_ARROWS_2 ->
                        "Compare the photo with the board — pinch to zoom the photo. Tap a cell to cycle " +
                            "it white → black → 0 … 4 → white. Add or remove a row or column at the edge."
                    AuthoringType.FAKE_ARROW ->
                        "Compare the photo with the board — pinch to zoom the photo. In Arrows, tap a cell " +
                            "to cycle none → ↑ → → → ↓ → ←; in Walls, tap a line between two cells to toggle " +
                            "its wall. Add or remove a row or column at the edge."
                    AuthoringType.PICTURESQUE_MAZE ->
                        "Compare the photo with the maze — pinch to zoom the photo. Route shows the shortest " +
                            "route (its picture should look right); tap a line between two cells to toggle its " +
                            "wall, or the border to move the entrance (or exit, in Exit mode). Add or remove a " +
                            "row or column at the edge."
                },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            // Source photo: a 4:3 window the user can pinch/pan to read closely.
            Surface(
                tonalElevation = 1.dp,
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                ZoomableImage(
                    model = item.uri,
                    contentDescription = "Source puzzle photo",
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(4f / 3f),
                )
            }

            if (type == AuthoringType.NONOGRAM && item.createdId == null) {
                NonogramParseCheckPanel(
                    check = item.nonogramCheck,
                    onUndo = onUndoNonogramFix,
                    onApply = onApplyNonogramFix,
                    onRecheck = onRecheckNonogram,
                )
            }

            BoardDraftEditor(
                type = type,
                board = item.board,
                selectedCell = selectedCell,
                onSelectCell = onSelectCell,
                onChange = onEditBoard,
                nonogramMarks = nonogramCheckMarks(item.nonogramCheck),
                markedCells = item.diagnosis.markedCells(),
            )

            item.error?.let {
                // A parse failure is about the photo; "Rejected" is the server's
                // create gate turning the board down.
                val label = if (item.status == ItemStatus.PARSE_FAILED) "Parse failed" else "Rejected"
                Text("$label: $it", color = MaterialTheme.colorScheme.error)
            }
            // The server rejected the board (no / multiple / unproven solution): copy it
            // so the misread can be found offline. Not exported anywhere else.
            if (item.status == ItemStatus.CREATE_FAILED) {
                // After a "no solution" rejection: which clue the parser thinks was misread.
                DiagnosisPanel(
                    type = type,
                    state = item.diagnosis,
                    onSelectCell = onSelectCell,
                    onEditBoard = onEditBoard,
                )
                CopyBoardJsonButton(type = type, board = item.board)
            }
            // The solver only timed out (it couldn't prove or disprove uniqueness):
            // let the admin register the board anyway; it stays flagged for review.
            if (item.status == ItemStatus.CREATE_FAILED && item.gateTimedOut) {
                OutlinedButton(onClick = onOverrideGate, enabled = overrideEnabled) {
                    Text("Override solver timeout")
                }
            }
            if (item.allowUnverified && item.createdId == null) {
                Text(
                    "Solver check overridden: \"Create all valid\" will create it unverified.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            // "Create all valid" skips a red tile; if its problems are a false alarm, the
            // admin can send this one on purpose. Format problems can't be overridden.
            if (hasFormatProblems) {
                Text(
                    "This grid can't be created until its format problems above are fixed.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            } else if (canCreateAnyway) {
                Text(
                    "Create all valid skips this tile because of the problems above.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedButton(onClick = onCreateAnyway, enabled = overrideEnabled) {
                    Text("Create anyway")
                }
            }

            HorizontalDivider()

            OutlinedTextField(
                value = item.title,
                onValueChange = onTitle,
                label = { Text("Title") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = item.author,
                onValueChange = onAuthor,
                label = { Text("Author") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Text("Difficulty", fontWeight = FontWeight.Medium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(
                    selected = item.difficulty == null,
                    onClick = { onDifficulty(null) },
                    label = { Text("Default (${DIFFICULTY_LABELS[defaultDifficulty] ?: defaultDifficulty})") },
                )
                for (level in 1..5) {
                    FilterChip(
                        selected = item.difficulty == level,
                        onClick = { onDifficulty(level) },
                        label = { Text(DIFFICULTY_LABELS[level] ?: "$level") },
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Special", fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                Switch(checked = item.special, onCheckedChange = onSpecial)
            }

            Button(onClick = onDone, modifier = Modifier.fillMaxWidth()) {
                Text("Done")
            }
        }
    }
}

/**
 * The batch's puzzle type. Switching resets every tile to un-parsed (see
 * [AdminQuestionViewModel.setType]), so it's locked while a parse or create is running.
 * Types show their Japanese name ([AuthoringType.jpLabel]), like the web admin.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TypeDropdown(
    selected: AuthoringType,
    enabled: Boolean,
    onSelect: (AuthoringType) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }

    ExposedDropdownMenuBox(
        expanded = expanded && enabled,
        onExpandedChange = { if (enabled) expanded = it },
    ) {
        OutlinedTextField(
            value = selected.jpLabel,
            onValueChange = {},
            readOnly = true,
            enabled = enabled,
            label = { Text("Puzzle type") },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded && enabled) },
            modifier = Modifier
                .fillMaxWidth()
                .menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled),
        )
        ExposedDropdownMenu(
            expanded = expanded && enabled,
            onDismissRequest = { expanded = false },
        ) {
            for (t in AuthoringType.ordered) {
                DropdownMenuItem(
                    text = { Text(t.jpLabel) },
                    onClick = { onSelect(t); expanded = false },
                )
            }
        }
    }
}

/**
 * Optional source-collection picker: shared across the batch here, and per question in
 * [AdminPuzzleEditScreen]. "None" leaves the puzzles uncollected (the common case for a
 * quick one-off), matching the web admin's optional field. Sealed collections take no
 * new puzzles, so they're left out, except the current selection (a puzzle already in
 * one still shows where it is).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CollectionDropdown(
    collections: List<com.puzzleplatform.player.data.model.Collection>,
    selectedId: Int?,
    onSelect: (Int?) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val selectedName = collections.firstOrNull { it.id == selectedId }?.name ?: "None"
    val options = collections.filter { !it.sealed || it.id == selectedId }

    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = { expanded = it },
    ) {
        OutlinedTextField(
            value = selectedName,
            onValueChange = {},
            readOnly = true,
            label = { Text("Source collection") },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier
                .fillMaxWidth()
                .menuAnchor(MenuAnchorType.PrimaryNotEditable),
        )
        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
        ) {
            DropdownMenuItem(
                text = { Text("None") },
                onClick = { onSelect(null); expanded = false },
            )
            for (c in options) {
                DropdownMenuItem(
                    text = { Text(c.name) },
                    onClick = { onSelect(c.id); expanded = false },
                )
            }
        }
    }
}

/** Statuses whose tile shows the parsed mini-board rather than the raw photo. */
private val GRID_STATUSES = setOf(
    ItemStatus.PARSED,
    ItemStatus.CREATING,
    ItemStatus.CREATED,
    ItemStatus.CREATE_FAILED,
)

/** The one-line caption under a tile: its title if set, else its status/error. */
private fun tileCaption(item: BatchItem): String {
    val title = item.title.trim()
    if (title.isNotEmpty()) return title
    return when (item.status) {
        ItemStatus.PENDING -> "Not parsed"
        ItemStatus.PARSING -> "Parsing…"
        ItemStatus.PARSED -> when (val check = item.nonogramCheck) {
            is NonogramRepair.Check.Running -> "Checking clues…"
            is NonogramRepair.Check.Fixed -> "Auto-corrected ${check.fixes.size} line(s)"
            is NonogramRepair.Check.Stuck -> "Clues contradict: review"
            else -> "Ready"
        }
        ItemStatus.PARSE_FAILED -> item.error?.let { "Parse failed: $it" } ?: "Parse failed"
        ItemStatus.CREATING -> "Creating…"
        ItemStatus.CREATED -> item.createdId?.let { "Created #$it" } ?: "Created"
        ItemStatus.CREATE_FAILED -> item.error?.let { "Rejected: $it" } ?: "Rejected"
    }
}

/** "8 created · 1 failed · 2 skipped (red)" — null when nothing noteworthy has happened yet. */
private fun batchSummary(state: AdminQuestionUiState): String? {
    val parts = buildList {
        if (state.createdCount > 0) add("${state.createdCount} created")
        if (state.failedCount > 0) add("${state.failedCount} failed")
        if (state.skippedCount > 0) add("${state.skippedCount} skipped (red)")
    }
    return parts.takeIf { it.isNotEmpty() }?.joinToString(" · ")
}
