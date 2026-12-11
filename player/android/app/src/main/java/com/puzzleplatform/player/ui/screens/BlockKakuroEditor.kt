package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.BlockKakuroAuthoring
import com.puzzleplatform.player.puzzle.KakuroAuthoring
import com.puzzleplatform.player.puzzle.KakuroDraft
import com.puzzleplatform.player.puzzle.KakuroEngine
import com.puzzleplatform.player.ui.board.KakuroBoard

private val SELECTED_BLOCK = Color(0xFF4A7BFF)
private val PROBLEM_BLOCK = Color(0xFFCC0000)

/**
 * Review body for a Block Kakuro (type 62), the Android analog of the web
 * KakuroEditor with blocks. Two modes: **Cells** is the kakuro cell editor (blocks
 * shown), **Blocks** edits the blocks: drag a rectangle to add one, then type its
 * sum; tap a block's sum cell (its bottom-right) to renumber or delete it; a tap
 * elsewhere adds a one-cell block to grow from. Any layout is allowed mid-edit; the
 * block problems are listed (and their blocks drawn red) and block saving.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BlockKakuroEditor(
    draft: KakuroDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((KakuroDraft) -> KakuroDraft) -> Unit,
) {
    var blocksMode by remember { mutableStateOf(false) }
    var selectedBlock by remember { mutableStateOf<Int?>(null) }
    var dragFrom by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    var dragTo by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    val problems = BlockKakuroAuthoring.blockProblems(draft)
    val block = selectedBlock?.let { draft.blocks.getOrNull(it) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !blocksMode, onClick = { blocksMode = false }, label = { Text("Cells") })
            FilterChip(
                selected = blocksMode,
                onClick = {
                    blocksMode = true
                    onSelectCell(null)
                },
                label = { Text("Blocks") },
            )
        }
        if (problems.isNotEmpty()) {
            Text("Fix before saving:", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            for (p in problems) {
                Text(p.text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
        } else if (draft.blocks.isEmpty()) {
            Text("No blocks", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        if (!blocksMode) {
            KakuroCellEditor(
                draft = draft,
                selectedCell = selectedCell,
                onSelectCell = onSelectCell,
                onChange = onChange,
                previewPuzzle = BlockKakuroAuthoring::previewPuzzle,
            )
            return@Column
        }

        if (draft.rows > 0 && draft.cols > 0) {
            val colors = buildMap {
                for (p in problems) put(p.block, PROBLEM_BLOCK)
                selectedBlock?.let { put(it, SELECTED_BLOCK) }
            }
            val from = dragFrom
            val to = dragTo
            KakuroBoard(
                puzzle = BlockKakuroAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                liveValidate = false,
                selectedCell = null,
                onSelectCell = { key ->
                    val (c, r) = key?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
                        ?: return@KakuroBoard
                    val hit = BlockKakuroAuthoring.blockAt(draft, c, r)
                    if (hit != null) {
                        selectedBlock = if (selectedBlock == hit) null else hit
                    } else if (draft.cellAt(c, r) == KakuroEngine.Cell.Empty) {
                        onChange { BlockKakuroAuthoring.addBlock(it, c, r, c, r) }
                        selectedBlock = draft.blocks.size
                    }
                },
                selectAnyCell = true,
                blockColors = colors,
                pendingBlock = if (from != null && to != null && from != to) {
                    BlockKakuroAuthoring.rectangle(from.first, from.second, to.first, to.second)
                } else null,
                onDrawStart = { cell ->
                    dragFrom = cell
                    dragTo = cell
                },
                onDrawTo = { cell -> if (cell != null) dragTo = cell },
                onDrawEnd = {
                    val a = dragFrom
                    val b = dragTo
                    if (a != null && b != null && a != b) {
                        onChange { BlockKakuroAuthoring.addBlock(it, a.first, a.second, b.first, b.second) }
                        selectedBlock = draft.blocks.size
                    }
                    dragFrom = null
                    dragTo = null
                },
            )
        }

        val index = selectedBlock
        if (block == null || index == null) {
            Text(
                "Drag across cells to add a block, or tap a block's sum cell to edit it.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text(
                "Block at row ${block.top + 1}, column ${block.left + 1} (${block.rows} × ${block.cols})",
                fontWeight = FontWeight.Medium,
            )
            // Re-key per block so each selection starts the field from that block's sum.
            key(index, draft.blocks.size) {
                BlockSumField(
                    sum = block.sum,
                    onSum = { v -> onChange { BlockKakuroAuthoring.setSum(it, index, v) } },
                )
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = {
                    selectedBlock = null
                    onChange { BlockKakuroAuthoring.deleteBlock(it, index) }
                }) { Text("Delete block") }
                TextButton(onClick = { selectedBlock = null }) { Text("Done") }
            }
        }
    }
}

/** A block's sum; blank means none yet. The typed text re-syncs only when [sum] changes underneath it. */
@Composable
private fun BlockSumField(sum: Int?, onSum: (Int?) -> Unit) {
    var text by remember { mutableStateOf(sum?.toString() ?: "") }
    LaunchedEffect(sum) {
        if (KakuroAuthoring.parseSum(text) != sum) text = sum?.toString() ?: ""
    }
    OutlinedTextField(
        value = text,
        onValueChange = {
            text = it.filter { ch -> ch.isDigit() }.take(2)
            onSum(KakuroAuthoring.parseSum(text))
        },
        label = { Text("Sum") },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
}
