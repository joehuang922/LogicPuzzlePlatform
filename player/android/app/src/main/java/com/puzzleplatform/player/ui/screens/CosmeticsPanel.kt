package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.puzzleplatform.player.data.model.CosmeticView
import com.puzzleplatform.player.data.model.PlayerXp
import com.puzzleplatform.player.ui.theme.BoardPalette
import com.puzzleplatform.player.ui.theme.Cosmetics
import com.puzzleplatform.player.ui.theme.DARK_THEMES
import com.puzzleplatform.player.ui.theme.FRAME_COLORS
import com.puzzleplatform.player.ui.theme.LINE_STYLES
import com.puzzleplatform.player.ui.theme.PALETTES
import com.puzzleplatform.player.ui.theme.SAME_THEME

private val ACCENT = Color(0xFF7E57C2)

/** The level in the chosen frame's ring; plain "Lv N" with no frame. */
@Composable
fun LevelBadge(level: Int, frame: String, size: Dp = 48.dp) {
    val f = FRAME_COLORS[frame]
    if (f == null) {
        Text("Lv $level", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = ACCENT)
        return
    }
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2
            drawCircle(Color.White, r - 3.dp.toPx())
            drawCircle(f.ring, r - 3.dp.toPx(), style = Stroke(4.dp.toPx()))
            f.accent?.let {
                val dash = if (frame == "grid") PathEffect.dashPathEffect(floatArrayOf(6f, 6f)) else null
                drawCircle(it, r - 0.75.dp.toPx(), style = Stroke(1.5.dp.toPx(), pathEffect = dash))
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Lv", fontSize = 8.sp, color = Color(0xFF666666), lineHeight = 8.sp)
            Text("$level", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ACCENT, lineHeight = 16.sp)
        }
    }
}

// --- Previews ---------------------------------------------------------------

private val ROOMS = listOf("AABBC", "AABDC", "EEEDC", "EFFDD", "GFFHH")
private val SHADED = setOf(0 to 2, 1 to 4, 2 to 1, 3 to 3, 4 to 0)
private val DOTS = listOf(1 to 1, 2 to 3, 4 to 2)

private fun DrawScope.themePreview(p: BoardPalette) {
    val n = 5
    val pad = size.width * 0.05f
    val s = (size.width - 2 * pad) / n
    drawRect(p.paper)
    fun at(r: Int, c: Int) = Offset(pad + c * s, pad + r * s)
    drawRect(p.highlight, at(3, 1), androidx.compose.ui.geometry.Size(s, s))
    for ((r, c) in SHADED) drawRect(p.shade, at(r, c), androidx.compose.ui.geometry.Size(s, s))
    for (i in 1 until n) {
        drawLine(p.grid, at(0, i), at(n, i), 1f)
        drawLine(p.grid, at(i, 0), at(i, n), 1f)
    }
    val wall = s * 0.1f
    for (r in 0 until n) for (c in 0 until n) {
        if (c < n - 1 && ROOMS[r][c] != ROOMS[r][c + 1]) drawLine(p.ink, at(r, c + 1), at(r + 1, c + 1), wall)
        if (r < n - 1 && ROOMS[r][c] != ROOMS[r + 1][c]) drawLine(p.ink, at(r + 1, c), at(r + 1, c + 1), wall)
    }
    drawRect(p.ink, at(0, 0), androidx.compose.ui.geometry.Size(n * s, n * s), style = Stroke(wall * 1.3f))
    for ((r, c) in DOTS) drawCircle(p.muted, s * 0.1f, at(r, c) + Offset(s / 2, s / 2))
    // Clue marks: short ink bars stand in for digits.
    for ((r, c) in listOf(0 to 0, 2 to 2, 4 to 3)) {
        val o = at(r, c)
        drawLine(p.ink, o + Offset(s * 0.5f, s * 0.25f), o + Offset(s * 0.5f, s * 0.75f), s * 0.12f, cap = StrokeCap.Round)
    }
}

private val LOOP = listOf(0 to 0, 3 to 0, 3 to 1, 4 to 1, 4 to 3, 1 to 3, 1 to 2, 0 to 2)

private fun DrawScope.linePreview(line: String, p: BoardPalette) {
    drawRect(p.paper)
    val g = size.width / 5f
    val q = g / 2
    fun pt(c: Int, r: Int) = Offset(q + c * g, q + r * g)
    for (r in 0..3) for (c in 0..4) drawCircle(p.muted, 2f, pt(c, r))
    val style = LINE_STYLES[line]
    val base = g * 0.14f
    val color = when {
        style == null -> p.muted
        style.ink -> p.ink
        style.soft -> p.soft
        else -> style.color ?: p.muted
    }
    val w = base * (style?.widthScale ?: 1f)
    for (i in LOOP.indices) {
        val (c1, r1) = LOOP[i]
        val (c2, r2) = LOOP[(i + 1) % LOOP.size]
        style?.glow?.let {
            drawLine(it.copy(alpha = 0.25f), pt(c1, r1), pt(c2, r2), w * 3.2f, cap = StrokeCap.Round)
            drawLine(it.copy(alpha = 0.45f), pt(c1, r1), pt(c2, r2), w * 1.9f, cap = StrokeCap.Round)
        }
        drawLine(color.copy(alpha = style?.alpha ?: 1f), pt(c1, r1), pt(c2, r2), w, cap = StrokeCap.Round)
    }
}

// --- Panel ------------------------------------------------------------------

@Composable
private fun Tile(item: CosmeticView, selected: Boolean, onSelect: () -> Unit, preview: @Composable () -> Unit) {
    OutlinedCard(
        modifier = Modifier.width(104.dp).clickable(enabled = item.unlocked, onClick = onSelect),
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) ACCENT else MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(6.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Box(Modifier.fillMaxWidth().alpha(if (item.unlocked) 1f else 0.7f)) { preview() }
            Text(item.name + if (selected) " ✓" else "", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
            Text(
                if (item.unlocked) "Unlocked" else "🔒 ${item.requirement}",
                style = MaterialTheme.typography.labelSmall,
                color = if (item.unlocked) Color(0xFF4CAF50) else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CosmeticsPanel(xp: PlayerXp) {
    val choice = Cosmetics.choice
    // Only what this build can draw: a newer server may list themes or lines it doesn't know.
    fun of(kind: String) = xp.cosmetics.filter {
        it.kind == kind && when (kind) {
            "theme" -> it.id in PALETTES
            "line" -> it.id in LINE_STYLES
            "frame" -> it.id in FRAME_COLORS
            else -> true
        }
    }
    val palette = PALETTES[choice.theme] ?: PALETTES.getValue("classic")
    val unlockedCount = xp.cosmetics.count { it.unlocked }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(vertical = 8.dp)) {
        Text(
            "Unlocked $unlockedCount of ${xp.cosmetics.size}. Reach higher levels, master types and finish focus collections to unlock more. " +
                "Your choices are saved on this device.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Text("Board theme", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (t in of("theme")) {
                Tile(t, choice.theme == t.id, { Cosmetics.save(choice.copy(theme = t.id)) }) {
                    val p = PALETTES[t.id] ?: PALETTES.getValue("classic")
                    Canvas(Modifier.fillMaxWidth().aspectRatio(1f)) { themePreview(p) }
                }
            }
        }

        Text("In dark mode", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        Text(
            "Switch boards to a dark theme while your phone is in dark mode.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(
                selected = choice.darkTheme == SAME_THEME,
                onClick = { Cosmetics.save(choice.copy(darkTheme = SAME_THEME)) },
                label = { Text("Keep my theme", style = MaterialTheme.typography.labelMedium) },
            )
            for (t in of("theme").filter { it.id in DARK_THEMES }) {
                FilterChip(
                    selected = choice.darkTheme == t.id,
                    enabled = t.unlocked,
                    onClick = { Cosmetics.save(choice.copy(darkTheme = t.id)) },
                    label = {
                        Text(if (t.unlocked) t.name else "🔒 ${t.name} · ${t.requirement}", style = MaterialTheme.typography.labelMedium)
                    },
                )
            }
        }

        Text("Line style", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(
            "For loop and path puzzles: Masyu, Slitherlink, Country Road, Number Link and others.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (l in of("line")) {
                Tile(l, choice.line == l.id, { Cosmetics.save(choice.copy(line = l.id)) }) {
                    Canvas(Modifier.fillMaxWidth().aspectRatio(5f / 4f)) { linePreview(l.id, palette) }
                }
            }
        }

        Text("Level frame", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (f in of("frame")) {
                Tile(f, choice.frame == f.id, { Cosmetics.save(choice.copy(frame = f.id)) }) {
                    Box(Modifier.fillMaxWidth().height(56.dp), contentAlignment = Alignment.Center) { LevelBadge(xp.level, f.id) }
                }
            }
        }

        Text("Title", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (t in of("title")) {
                FilterChip(
                    selected = choice.title == t.id,
                    enabled = t.unlocked,
                    onClick = { Cosmetics.save(choice.copy(title = t.id)) },
                    label = {
                        Text(if (t.unlocked) t.name else "🔒 ${t.name} · ${t.requirement}", style = MaterialTheme.typography.labelMedium)
                    },
                )
            }
        }
    }
}

/** The chosen title's name when it's unlocked (not "No title"), else null. */
fun chosenTitleName(xp: PlayerXp): String? {
    val id = Cosmetics.choice.title
    if (id == "none") return null
    return xp.cosmetics.firstOrNull { it.kind == "title" && it.id == id && it.unlocked }?.name
}

/** The chosen frame when unlocked, else "none". */
fun chosenFrame(xp: PlayerXp): String {
    val id = Cosmetics.choice.frame
    return if (xp.cosmetics.any { it.kind == "frame" && it.id == id && it.unlocked }) id else "none"
}
