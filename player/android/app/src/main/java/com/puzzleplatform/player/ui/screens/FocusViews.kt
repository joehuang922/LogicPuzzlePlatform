package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import coil.compose.AsyncImage
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.puzzleplatform.player.data.model.Focus
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.ShelfBook
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

// The focus collection's amber, as on web.
internal val FOCUS_INK = Color(0xFF8A5A00)
internal val FOCUS_BORDER = Color(0xFFF0D48A)
private val FOCUS_FILL = Color(0xFFFFF4D6)
internal val FOCUS_REACHED = Color(0xFFF0B429)
internal val FOCUS_BOX = Color(0xFFFFFAF0)

/** "★ Focus" pill on the player's focus collection. */
@Composable
fun FocusPill(modifier: Modifier = Modifier) {
    Text(
        "★ Focus",
        color = FOCUS_INK,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(FOCUS_FILL)
            .border(1.dp, FOCUS_BORDER, RoundedCornerShape(50))
            .padding(horizontal = 6.dp, vertical = 1.dp),
    )
}

/**
 * Inside an open sealed collection: make it the focus, or stop focusing it.
 * Missions already drawn stay; new periods add the focus's own.
 */
@Composable
fun FocusBar(
    focus: Focus?,
    isFocus: Boolean,
    busy: Boolean,
    error: String?,
    onFocus: () -> Unit,
    onStop: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (isFocus && focus != null) {
            Text(
                "★ Your focus: it adds extra missions on top of your normal ones.",
                color = FOCUS_INK,
                style = MaterialTheme.typography.bodySmall,
            )
            MilestoneStamps(focus)
            TextButton(onClick = onStop, enabled = !busy) { Text("Stop focusing") }
        } else {
            OutlinedButton(onClick = onFocus, enabled = !busy) { Text("★ Make this my focus") }
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    }
}

/** The focus book's quarter milestones as stamps, the next one's reward, and the pace. */
@Composable
fun MilestoneStamps(focus: Focus) {
    val next = focus.nextMilestone
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            for (m in focus.milestones) {
                Text(
                    "${m.percent}%",
                    fontSize = 11.sp,
                    color = when {
                        m.reached -> Color.White
                        m.beforeFocus -> Color(0xFFBBBBBB)
                        else -> FOCUS_INK
                    },
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (m.reached) FOCUS_REACHED else Color.White)
                        .border(1.dp, FOCUS_BORDER, RoundedCornerShape(8.dp))
                        .padding(horizontal = 5.dp),
                )
            }
        }
        val parts = listOfNotNull(
            next?.let { "${it.count - focus.solved} to the next (+${"%,d".format(it.xp)} XP)" },
            focus.projectedFinish?.let { "at this pace: ${formatProjectedFinish(it)}" },
        )
        if (parts.isNotEmpty()) {
            Text(
                parts.joinToString(" · "),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/**
 * Above the missions on Profile: the focus book's progress, next milestone and pace,
 * or a pointer to Home's "Make this my focus" when there is none (or it's finished).
 */
@Composable
fun FocusCard(focus: Focus?, modifier: Modifier = Modifier) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(6.dp))
            .background(FOCUS_BOX)
            .border(1.dp, FOCUS_BORDER, RoundedCornerShape(6.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        val muted = Color(0xFF555555)
        if (focus == null || !focus.active) {
            if (focus?.status == "completed") {
                Text("🎉 You finished ${focus.name}!", fontWeight = FontWeight.Bold, color = Color.Black)
            }
            Text(
                (if (focus?.status == "completed") "Pick" else "No focus collection yet. Pick") +
                    " a sealed collection on Home (★ Make this my focus) to get extra missions from it.",
                style = MaterialTheme.typography.bodySmall,
                color = muted,
            )
            return@Column
        }
        Text("★ Focus: ${focus.name}", fontWeight = FontWeight.Bold, color = Color.Black)
        val pct = if (focus.total > 0) Math.round(focus.solved * 100.0 / focus.total) else 0
        Text(
            "${focus.solved} / ${focus.total} solved ($pct%) · since ${formatShortDate(focus.startedAt)}" +
                (if (focus.giant) " · one puzzle a week" else ""),
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
        val next = focus.nextMilestone
        val pace = focus.projectedFinish?.let { "at this pace: ${formatProjectedFinish(it)}" }
            ?: "finish date: a few more days and solves to tell"
        Text(
            if (next != null) {
                "Next milestone: ${next.percent}% at ${next.count} solved, ${next.count - focus.solved} to go " +
                    "(+${"%,d".format(next.xp)} XP) · $pace"
            } else "Every milestone reached · $pace",
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
    }
}

/** "Jan 20" (or "Jan 20, 2028" outside this year) for a "YYYY-MM-DD" projected finish. */
fun formatProjectedFinish(date: String): String {
    val d = runCatching { LocalDate.parse(date) }.getOrNull() ?: return date
    val pattern = if (d.year == LocalDate.now().year) "MMM d" else "MMM d, yyyy"
    return d.format(DateTimeFormatter.ofPattern(pattern, Locale.getDefault()))
}

/** The local date of a server timestamp ("2026-12-17T03:04:05.000Z" or "2026-12-17 03:04:05"). */
private fun formatShortDate(timestamp: String): String {
    val local = runCatching {
        OffsetDateTime.parse(timestamp).atZoneSameInstant(java.time.ZoneId.systemDefault()).toLocalDate()
    }.getOrNull() ?: runCatching { LocalDate.parse(timestamp.take(10)) }.getOrNull() ?: return timestamp
    return local.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM))
}

/**
 * The last stretch of a collection: its unsolved puzzles once 10 or fewer are left or
 * 90% is solved, tried-before first (those are the ones most likely stuck); else null.
 */
fun remainingStretch(puzzles: List<Puzzle>, solvedIds: Set<String>, attemptedIds: Set<String>): List<Puzzle>? {
    val left = puzzles.filter { it.id !in solvedIds }
    if (left.isEmpty() || (left.size > 10 && left.size > puzzles.size * 0.1)) return null
    return left.sortedByDescending { it.id in attemptedIds }
}

/** "N to go": the puzzles [remainingStretch] picked, each one tap to open. */
@Composable
fun RemainingList(left: List<Puzzle>, attemptedIds: Set<String>, onPuzzleClick: (Puzzle) -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 6.dp)
            .clip(RoundedCornerShape(6.dp))
            .background(FOCUS_BOX)
            .border(1.dp, FOCUS_BORDER, RoundedCornerShape(6.dp))
            .padding(horizontal = 12.dp, vertical = 6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("${left.size} to go", fontWeight = FontWeight.Bold, color = Color.Black)
            Text(
                " — the last stretch of this collection",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF666666),
            )
        }
        for (p in left) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .clickable { onPuzzleClick(p) }
                    .padding(vertical = 4.dp),
            ) {
                Text(
                    p.title ?: "Untitled",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(
                    " · ${p.puzzleTypeJpLabel}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFF666666),
                )
                if (p.id in attemptedIds) {
                    Text(" · tried before", style = MaterialTheme.typography.bodySmall, color = Color(0xFFC77700))
                }
            }
        }
    }
}

/**
 * Every sealed collection's cover: grey until finished (past completions count),
 * the focus book in progress with an amber edge, a ★ on books finished as the focus.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Bookshelf(books: List<ShelfBook>) {
    val grey = remember { ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) }
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.padding(vertical = 4.dp),
    ) {
        for (b in books) {
            val lit = b.finished || b.focus
            val pct = if (b.total > 0) Math.round(b.solved * 100.0 / b.total).toInt() else 0
            Column(Modifier.width(64.dp)) {
                Box(
                    Modifier
                        .size(width = 64.dp, height = 90.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(Color(0xFFEEEEEE))
                        .border(
                            if (b.focus) 2.dp else 1.dp,
                            if (b.focus) FOCUS_REACHED else Color(0xFFDDDDDD),
                            RoundedCornerShape(4.dp),
                        ),
                ) {
                    if (b.coverSrc != null) {
                        AsyncImage(
                            model = b.coverSrc,
                            contentDescription = "${b.name} cover",
                            contentScale = ContentScale.Crop,
                            colorFilter = if (lit) null else grey,
                            alpha = if (lit) 1f else 0.55f,
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        Text(b.name, fontSize = 9.sp, color = Color(0xFF555555), modifier = Modifier.padding(4.dp))
                    }
                    if (b.campaignCompleted) {
                        Text(
                            "★",
                            color = Color.White,
                            fontSize = 10.sp,
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(2.dp)
                                .clip(RoundedCornerShape(50))
                                .background(FOCUS_REACHED)
                                .padding(horizontal = 4.dp),
                        )
                    }
                    if (!b.finished) {
                        Box(
                            Modifier
                                .align(Alignment.BottomStart)
                                .height(4.dp)
                                .fillMaxWidth(pct / 100f)
                                .background(if (b.focus) FOCUS_REACHED else Color(0xFF888888)),
                        )
                    }
                }
                Text(
                    (if (b.finished) "✓ " else "$pct% ") + b.name,
                    fontSize = 10.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    color = if (b.finished) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
