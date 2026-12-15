package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.NonogramRepair
import com.puzzleplatform.player.puzzle.NonogramRepair.Check
import com.puzzleplatform.player.puzzle.NonogramRepair.Fix

/** Lines a check fixed: their clue fields are tinted this. */
val CHECK_FIXED_COLOR = Color(0xFF2E7D32)

/** Lines a stuck check suspects. */
val CHECK_SUSPECT_COLOR = Color(0xFFB07D00)

/** Lines to tint in the clue editor: fixed ones green, suspects amber. */
fun nonogramCheckMarks(check: Check?): Map<NonogramRepair.LineId, Color> = when (check) {
    is Check.Fixed -> check.fixes.associate { it.id to CHECK_FIXED_COLOR }
    is Check.Stuck -> (check.suspects + check.options.map { it.id }).associateWith { CHECK_SUSPECT_COLOR }
    else -> emptyMap()
}

/**
 * The parse self-check's report above a parsed nonogram's clues, the Android analog
 * of the web's NonogramParseCheck: what it fixed, each with an Undo, or the suspect
 * lines and candidate fixes when it couldn't decide. Fixes are already applied to the
 * draft; nothing is saved until the puzzle is created.
 */
@Composable
fun NonogramParseCheckPanel(
    check: Check?,
    onUndo: (Fix) -> Unit,
    onApply: (Fix) -> Unit,
    onRecheck: () -> Unit,
) {
    when (check) {
        null -> TextButton(onClick = onRecheck) { Text("Check the clues for misreads") }
        is Check.Running -> ReportCard(Color(0xFFF5F5F5)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                Text("Checking the clues… ${check.progress}", color = Color(0xFF555555), style = MaterialTheme.typography.bodySmall)
            }
        }
        is Check.Failed -> ReportCard(Color(0xFFFFF8E1)) {
            Text("Couldn't check the clues: ${check.message}", style = MaterialTheme.typography.bodySmall)
        }
        Check.Clean -> ReportCard(Color(0xFFF1F8E9)) {
            Text("✓ Clues check out: line logic solves the whole board.", color = CHECK_FIXED_COLOR, style = MaterialTheme.typography.bodySmall)
        }
        Check.Unfinished -> ReportCard(Color(0xFFF5F5F5)) {
            Text(
                "No contradiction in the clues, but line logic alone doesn't finish the board. The solver " +
                    "check on create decides if it has one answer.",
                color = Color(0xFF555555),
                style = MaterialTheme.typography.bodySmall,
            )
        }
        is Check.Fixed -> ReportCard(Color(0xFFF1F8E9)) {
            val n = check.fixes.size
            Text(
                "Auto-corrected $n misread line${if (n == 1) "" else "s"} (green below). Check against the photo:",
                color = CHECK_FIXED_COLOR,
                fontWeight = FontWeight.SemiBold,
                style = MaterialTheme.typography.bodySmall,
            )
            for (f in check.fixes) FixRow(f, "Undo") { onUndo(f) }
            if (!check.complete) {
                Text(
                    "Line logic still doesn't finish the board after these fixes.",
                    color = CHECK_SUSPECT_COLOR,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        is Check.Stuck -> ReportCard(Color(0xFFFFF8E1)) {
            Text(
                "The clues contradict each other; not fixed automatically.",
                color = CHECK_SUSPECT_COLOR,
                fontWeight = FontWeight.SemiBold,
                style = MaterialTheme.typography.bodySmall,
            )
            Text(check.reason, color = Color(0xFF555555), style = MaterialTheme.typography.bodySmall)
            if (check.suspects.isNotEmpty()) {
                Text(
                    "Suspect lines (amber below): " + check.suspects.take(12).joinToString(", ") { it.label } +
                        if (check.suspects.size > 12) ", …" else "",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            if (check.options.isNotEmpty()) {
                Text("Candidate fixes — apply the one the photo shows:", style = MaterialTheme.typography.bodySmall)
                for (o in check.options.take(10)) FixRow(o, "Apply", showWhy = false) { onApply(o) }
            }
        }
    }
}

@Composable
private fun ReportCard(background: Color, content: @Composable () -> Unit) {
    Surface(color = background, shape = RoundedCornerShape(6.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            content()
        }
    }
}

/** "Row 3: 8 1 → 3 1" with its action, and why the check chose it. */
@Composable
private fun FixRow(fix: Fix, action: String, showWhy: Boolean = true, onAction: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(fix.id.label) }
                append(": ${NonogramRepair.clueText(fix.from)} → ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(NonogramRepair.clueText(fix.to)) }
            },
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.weight(1f),
        )
        TextButton(onClick = onAction) { Text(action) }
    }
    if (showWhy && fix.why.isNotEmpty()) {
        Text(fix.why, color = Color(0xFF666666), style = MaterialTheme.typography.labelSmall)
    }
}
