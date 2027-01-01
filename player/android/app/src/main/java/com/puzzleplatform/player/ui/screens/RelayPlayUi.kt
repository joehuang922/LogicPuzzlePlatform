package com.puzzleplatform.player.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.data.model.RelayGroup
import com.puzzleplatform.player.puzzle.RelayPlay
import kotlin.random.Random

/**
 * Relay play screens (docs/relay/relay.md, Phase 4), the Android twins of the web's: the
 * pane shown instead of a locked question's board, the "Next in relay" card of the solve
 * dialog, and the full-screen finale when a relay's last question is solved.
 */

private val RELAY_TINT = Color(0xFFF7F5FF)
private val RELAY_BORDER = Color(0xFFD9D2FF)

@Composable
fun RelayLockedPane(
    lock: List<RelayPlay.Link>,
    titles: Map<String, String?>,
    givers: List<Puzzle>,
    onOpen: (Puzzle) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text("🔒", fontSize = 40.sp)
        Spacer(Modifier.height(8.dp))
        Text("This question is part of a relay", style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(RelayPlay.lockMessage(lock, titles), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(16.dp))
        for (p in givers) {
            Button(onClick = { onOpen(p) }) { Text("Play ${p.title ?: "the previous question"} →") }
        }
    }
}

@Composable
fun RelayNextCard(next: RelayNext, onOpen: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = RELAY_TINT),
        modifier = Modifier.fillMaxWidth().border(1.dp, RELAY_BORDER, RoundedCornerShape(12.dp)),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val carried = next.carried.joinToString(", ") { h -> h.digit?.let { "${h.label} = $it" } ?: h.label }
            Text("🏃 $carried carried to ${next.puzzle.title ?: "the next question"}", color = Color(0xFF333333))
            Button(onClick = onOpen) { Text("Next in relay: ${next.puzzle.title ?: "next"} →") }
        }
    }
}

// --- The finale ----------------------------------------------------------------------

private const val STEP = 0.32f // seconds between lighting one question and the next
private val TILE_DIM = Color(0xFF2A2350)
private val TILE_LIT = Color(0xFF4B3AA6)
private val BORDER_DIM = Color(0xFF4A4180)
private val GOLD = Color(0xFFFFD54F)
private val NIGHT = Color(0xFF1A1433)
private val CONFETTI = listOf(0xFFFFD54F, 0xFFFF7043, 0xFF4FC3F7, 0xFF81C784, 0xFFBA68C8, 0xFFF06292, 0xFFFFF176).map { Color(it) }

private fun seg(t: Float, from: Float, length: Float): Float = ((t - from) / length).coerceIn(0f, 1f)

private class Confetto(val x: Float, val delay: Float, val duration: Float, val size: Float, val color: Color, val drift: Float, val spin: Float, val round: Boolean)

/**
 * The chain's questions light up one by one from the first, each carried letter
 * travelling on to the next with its digit, then confetti bursts on "Relay complete!".
 * Much bigger than a single solve's dialog, on purpose.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RelayCelebration(
    group: RelayGroup,
    name: String,
    puzzles: Map<String, Puzzle>,
    bonusXp: Int?,
    onContinue: () -> Unit,
) {
    val n = group.members.size
    val finale = n * STEP + 0.4f
    val total = finale + 5f
    val hops = remember(group, puzzles) {
        RelayPlay.hops(group) { id -> puzzles[id]?.let { it.puzzleType to it.canonRepr } }
    }
    val confetti = remember(group.id) {
        val rnd = Random(group.id)
        List(90) { i ->
            Confetto(
                x = rnd.nextFloat(),
                delay = finale + rnd.nextFloat() * 0.8f,
                duration = 2.4f + rnd.nextFloat() * 2f,
                size = 6f + rnd.nextFloat() * 8f,
                color = CONFETTI[i % CONFETTI.size],
                drift = (rnd.nextFloat() - 0.5f) * 160f,
                spin = rnd.nextFloat() * 720f - 360f,
                round = rnd.nextFloat() < 0.3f,
            )
        }
    }
    val clock = remember(group.id) { Animatable(0f) }
    LaunchedEffect(group.id) { clock.animateTo(total, tween((total * 1000).toInt(), easing = LinearEasing)) }
    val t = clock.value

    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false, dismissOnBackPress = false),
    ) {
        Box(
            Modifier.fillMaxSize().background(
                Brush.radialGradient(listOf(Color(0xFF3B2A6B), NIGHT, Color(0xFF0C0A1A)), radius = 1600f)
            ),
        ) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Text("QUESTION RELAY", color = Color(0xFFC5B8FF), fontSize = 12.sp, letterSpacing = 4.sp)
                Text(name, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                Spacer(Modifier.height(24.dp))

                FlowRow(
                    horizontalArrangement = Arrangement.Center,
                    verticalArrangement = Arrangement.spacedBy(20.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    group.members.forEachIndexed { i, m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Tile(puzzles[m.puzzleId], i, seg(t, i * STEP, 0.5f))
                            if (i < n - 1) Hop(hops.getOrNull(i).orEmpty(), t - (i * STEP + STEP * 0.3f))
                        }
                    }
                }

                val title = seg(t, finale, 0.7f)
                Spacer(Modifier.height(28.dp))
                Text(
                    "Relay complete!",
                    style = TextStyle(
                        brush = Brush.linearGradient(listOf(GOLD, Color(0xFFFF8A65), Color(0xFFF06292))),
                        fontSize = 38.sp,
                        fontWeight = FontWeight.ExtraBold,
                    ),
                    modifier = Modifier.alpha(title).scale(0.4f + 0.6f * overshoot(title)),
                )
                val stats = seg(t, finale + 0.3f, 0.5f)
                Spacer(Modifier.height(8.dp))
                Text(
                    "$n question${if (n == 1) "" else "s"} solved in a chain" + (bonusXp?.takeIf { it > 0 }?.let { " · +$it XP relay bonus" } ?: ""),
                    color = Color(0xFFE6E0FF),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.alpha(stats).offset(y = (12 * (1 - stats)).dp),
                )
                val button = seg(t, finale + 0.6f, 0.5f)
                Spacer(Modifier.height(24.dp))
                Button(
                    onClick = onContinue,
                    colors = ButtonDefaults.buttonColors(containerColor = GOLD, contentColor = NIGHT),
                    modifier = Modifier.alpha(button),
                ) { Text("Continue", fontWeight = FontWeight.SemiBold) }
            }

            Canvas(Modifier.fillMaxSize()) {
                for (c in confetti) {
                    val p = (t - c.delay) / c.duration
                    if (p <= 0f || p > 1f) continue
                    val x = c.x * size.width + c.drift * density * p
                    val y = -20f + p * (size.height + 40f)
                    val w = c.size * density
                    val h = if (c.round) w else w * 0.45f
                    rotate(c.spin * p, Offset(x, y)) {
                        if (c.round) drawCircle(c.color, w / 2, Offset(x, y))
                        else drawRect(c.color, Offset(x - w / 2, y - h / 2), Size(w, h))
                    }
                }
            }
        }
    }
}

/** 0 to 1 with a little overshoot at the end, like a spring settling. */
private fun overshoot(p: Float): Float {
    val s = 1.70158f * 1.2f
    val q = p - 1f
    return q * q * ((s + 1) * q + s) + 1f
}

@Composable
private fun Tile(puzzle: Puzzle?, index: Int, p: Float) {
    // Dim, then a flash (bigger, gold-rimmed), settling lit.
    val flash = if (p < 0.6f) p / 0.6f else 1f - (p - 0.6f) / 0.4f
    val lit = p.coerceIn(0f, 1f)
    Box(contentAlignment = Alignment.TopEnd) {
        Column(
            Modifier
                .size(76.dp)
                .scale(1f + 0.18f * flash)
                .alpha(0.35f + 0.65f * lit)
                .clip(RoundedCornerShape(12.dp))
                .background(lerp(TILE_DIM, TILE_LIT, lit))
                .border(2.dp, lerp(BORDER_DIM, GOLD, lit), RoundedCornerShape(12.dp)),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(puzzle?.title ?: "#${index + 1}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1)
            Text(
                puzzle?.puzzleTypeJpLabel.orEmpty(),
                color = Color(0xFFD8D0FF),
                fontSize = 10.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
        val check = ((p - 0.6f) / 0.4f).coerceIn(0f, 1f)
        if (check > 0f) {
            Box(
                Modifier.offset(x = 8.dp, y = (-8).dp).size(22.dp).scale(overshoot(check)).clip(CircleShape).background(Color(0xFF2E7D32)),
                contentAlignment = Alignment.Center,
            ) { Text("✓", color = Color.White, fontSize = 12.sp) }
        }
    }
}

@Composable
private fun Hop(hops: List<RelayPlay.Hop>, since: Float) {
    val line = seg(since, 0.05f, 0.3f)
    Box(Modifier.width(44.dp).height(76.dp), contentAlignment = Alignment.CenterStart) {
        Box(Modifier.padding(horizontal = 4.dp).width((36 * line).dp).height(3.dp).background(GOLD))
        hops.forEachIndexed { k, h ->
            val p = seg(since, k * 0.08f, 0.5f)
            if (p > 0f) {
                Text(
                    h.digit?.let { "${h.label} = $it" } ?: h.label,
                    color = NIGHT,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    modifier = Modifier
                        .offset(x = (-30 * (1 - p)).dp, y = (-14 - 20 * k).dp)
                        .alpha(minOf(1f, p * 3f))
                        .clip(RoundedCornerShape(8.dp))
                        .background(GOLD)
                        .padding(horizontal = 5.dp, vertical = 1.dp),
                )
            }
        }
    }
}

// --- Home: a collection's relays -------------------------------------------------------

private val COMPLETE_BORDER = Color(0xFFE0B000)
private val COMPLETE_FILL = Color(0xFFFFF8E1)

/** Each relay of the open collection as one block, its questions in chain order. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RelayBlocks(
    groups: List<RelayGroup>,
    puzzles: Map<String, Puzzle>,
    solved: Set<String>,
    attempted: Set<String>,
    onOpen: (Puzzle) -> Unit,
) {
    val titles = puzzles.mapValues { it.value.title }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (g in groups) {
            val done = RelayPlay.isComplete(g, solved)
            val count = g.members.count { it.puzzleId in solved }
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (done) COMPLETE_FILL else RELAY_TINT)
                    .border(if (done) 2.dp else 1.dp, if (done) COMPLETE_BORDER else RELAY_BORDER, RoundedCornerShape(10.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        (if (done) "🏆 " else "🏃 ") + RelayPlay.name(g, titles) + (if (done) " · Relay complete" else ""),
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF333333),
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Text("$count / ${g.members.size}", color = Color(0xFF555555), style = MaterialTheme.typography.bodySmall)
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    g.members.forEachIndexed { i, m ->
                        val p = puzzles[m.puzzleId]
                        val state = RelayPlay.memberState(m.puzzleId, groups, solved, attempted)
                        val (icon, tint) = when (state) {
                            RelayPlay.MemberState.SOLVED -> "✓" to Color(0xFF2E7D32)
                            RelayPlay.MemberState.STARTED -> "◐" to Color(0xFFF59E0B)
                            RelayPlay.MemberState.PLAYABLE -> "▶" to Color(0xFF1976D2)
                            RelayPlay.MemberState.LOCKED -> "🔒" to Color(0xFF999999)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (i > 0) Text("→ ", color = Color(0xFFAAAAAA), fontSize = 12.sp)
                            Text(
                                "$icon ${p?.title ?: "#${i + 1}"}",
                                fontSize = 13.sp,
                                color = if (state == RelayPlay.MemberState.LOCKED) Color(0xFF888888) else Color(0xFF333333),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(if (state == RelayPlay.MemberState.SOLVED) Color(0xFFE8F5E9) else Color.White)
                                    .border(1.dp, tint, RoundedCornerShape(50))
                                    .then(if (p != null) Modifier.clickable { onOpen(p) } else Modifier)
                                    .padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}
