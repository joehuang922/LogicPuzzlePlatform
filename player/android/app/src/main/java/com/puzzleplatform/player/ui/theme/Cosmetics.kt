package com.puzzleplatform.player.ui.theme

import android.content.Context
import android.content.res.Configuration
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.toArgb

/**
 * Cosmetics unlocked by XP (the API's lib/cosmetics.ts holds the catalog and the
 * unlock rules; ids match it and the web's src/cosmetics.ts).
 *
 * A board theme recolors every board without each board knowing its colors:
 * boards draw with literal neutral colors (white paper, near-black ink, grey grid
 * lines, BoardColors.ROOM_SHADE) passed through [themed], which maps each to the
 * theme's color for that role. Semantic colors (errors, paths, colored
 * highlights) pass through unchanged. A line style restyles the player's loop or
 * path, drawn with [drawPlayerLine].
 *
 * The chosen theme, line style, frame and title are kept on this device.
 */

/** The neutral roles a board's colors fall into; see the web's BoardPalette. */
data class BoardPalette(
    val paper: Color,
    val ink: Color,
    val soft: Color,
    val grid: Color,
    val muted: Color,
    /** ROOM_SHADE: mid-tone against [ink], so room walls read through shaded cells. */
    val shade: Color,
    val highlight: Color,
)

val PALETTES: Map<String, BoardPalette> = linkedMapOf(
    "classic" to BoardPalette(Color(0xFFFFFFFF), Color(0xFF222222), Color(0xFF555555), Color(0xFFBBBBBB), Color(0xFF888888), Color(0xFF9E9E9E), Color(0xFFE3F2FD)),
    "graphite" to BoardPalette(Color(0xFFF3EFE3), Color(0xFF2F2D29), Color(0xFF4A4740), Color(0xFFCFC6B0), Color(0xFF8F887A), Color(0xFFA49C8A), Color(0xFFEFE0B4)),
    "midnight" to BoardPalette(Color(0xFF12151C), Color(0xFFD5DBE8), Color(0xFFAAB3C5), Color(0xFF2F3644), Color(0xFF6B7488), Color(0xFF566177), Color(0xFF243049)),
    "sakura" to BoardPalette(Color(0xFFFDF3F5), Color(0xFF4B2833), Color(0xFF6D4450), Color(0xFFECD0D7), Color(0xFFB98D98), Color(0xFFD9A3B0), Color(0xFFE6F0DA)),
    "blueprint" to BoardPalette(Color(0xFF1F4F8F), Color(0xFFF2F6FF), Color(0xFFCFDCF2), Color(0xFF4F77AD), Color(0xFF8FB0DD), Color(0xFF5D87C0), Color(0xFF2D64A8)),
    "chalkboard" to BoardPalette(Color(0xFF2E4A3B), Color(0xFFEEF2E8), Color(0xFFCDD6C8), Color(0xFF4D6A5A), Color(0xFF8FA596), Color(0xFF6F8A7A), Color(0xFF3E5D4C)),
    "sumi" to BoardPalette(Color(0xFFF6F0E2), Color(0xFF1C1A17), Color(0xFF3D3A34), Color(0xFFD8CCB4), Color(0xFF9C8F78), Color(0xFF7D93BD), Color(0xFFF3DCD2)),
    "mono" to BoardPalette(Color(0xFFFAFAFA), Color(0xFF000000), Color(0xFF222222), Color(0xFF9A9A9A), Color(0xFF666666), Color(0xFFBDBDBD), Color(0xFFE6E6E6)),
    // Focus-collection (campaign) themes: one per publisher, and Library for 3 finished.
    "nagaoka" to BoardPalette(Color(0xFFF2F7FB), Color(0xFF14324A), Color(0xFF355A78), Color(0xFFC3D6E6), Color(0xFF7D9AB3), Color(0xFF8FB1CF), Color(0xFFFFF1C9)),
    "gakken" to BoardPalette(Color(0xFFF4F8EF), Color(0xFF233320), Color(0xFF44573F), Color(0xFFCDDBC4), Color(0xFF8AA081), Color(0xFFA3BD96), Color(0xFFFFF2C7)),
    "nikoli" to BoardPalette(Color(0xFFFBF7EC), Color(0xFF1A1A1A), Color(0xFF3B3833), Color(0xFFC9C0AA), Color(0xFF8A8170), Color(0xFFB0A690), Color(0xFFFDE3CF)),
    "cosmic" to BoardPalette(Color(0xFFF5F2FA), Color(0xFF2B2140), Color(0xFF4D4266), Color(0xFFD6CFE6), Color(0xFF9188AB), Color(0xFFA99BC9), Color(0xFFE3F4EC)),
    "library" to BoardPalette(Color(0xFF2B211A), Color(0xFFF1E6D2), Color(0xFFD6C7AD), Color(0xFF4A3A2C), Color(0xFF8F7A60), Color(0xFF6E5A44), Color(0xFF4A3826)),
)

private enum class Role { PAPER, INK, SOFT, GRID, MUTED, SHADE, HIGHLIGHT }

/** The literal colors boards draw with, by role (opaque RGB). Matches the web's ROLE_COLORS. */
private val ROLE_OF: Map<Int, Role> = buildMap {
    fun put(role: Role, vararg rgb: Int) = rgb.forEach { put((0xFF000000 or it.toLong()).toInt(), role) }
    put(Role.PAPER, 0xFFFFFF, 0xFAFAFA, 0xF1F1F1, 0xF0F0F0, 0xEEEEEE, 0xF5F2F6)
    put(Role.INK, 0x000000, 0x111111, 0x222222, 0x333333, 0x3A2430)
    put(Role.SOFT, 0x444444, 0x555555, 0x4B5563, 0x374151, 0x1F2937)
    put(Role.GRID, 0xCCCCCC, 0xDDDDDD, 0xD9D9D9, 0xD0D0D0, 0xBBBBBB, 0xAAAAAA, 0xA8A8A8, 0xC9B8CF)
    put(Role.MUTED, 0x999999, 0x9A9A9A, 0x888888, 0x8C8C8C, 0x777777, 0x6F6F6F, 0x666666, 0x9CA3AF)
    put(Role.SHADE, 0x9E9E9E)
    put(
        Role.HIGHLIGHT, 0xE3F2FD, 0xE0E8FF, 0xDDE8FF, 0xDBE8FF, 0xDBE8FB, 0xE8F2FC, 0xBBDEFB,
        0xFFF8E1, 0xFFF59D, 0xFFE082, 0xFFF6C2, 0xFFF3C4, 0xFFF3B0,
    )
}

private fun BoardPalette.of(role: Role): Color = when (role) {
    Role.PAPER -> paper
    Role.INK -> ink
    Role.SOFT -> soft
    Role.GRID -> grid
    Role.MUTED -> muted
    Role.SHADE -> shade
    Role.HIGHLIGHT -> highlight
}

/**
 * A board color in the player's theme: a neutral literal becomes the theme's
 * color for its role (keeping its alpha), anything else is returned as is. Reads
 * snapshot state, so boards redraw when the theme changes.
 */
fun themed(color: Color): Color {
    val theme = Cosmetics.boardTheme
    if (theme == "classic") return color
    val palette = PALETTES[theme] ?: return color
    val role = ROLE_OF[color.copy(alpha = 1f).toArgb()] ?: return color
    val mapped = palette.of(role)
    return if (color.alpha < 1f) mapped.copy(alpha = color.alpha) else mapped
}

/** A line style; [color] null means the board's own color. */
data class LineStyle(
    val color: Color?,
    /** Multiplies the board's own line width. */
    val widthScale: Float,
    val alpha: Float = 1f,
    /** Drawn wide and faint under the line. */
    val glow: Color? = null,
    /** Use the theme's ink instead of [color]. */
    val ink: Boolean = false,
    /** Use the theme's soft ink instead of [color]. */
    val soft: Boolean = false,
)

val LINE_STYLES: Map<String, LineStyle?> = linkedMapOf(
    "classic" to null,
    "pencil" to LineStyle(color = null, widthScale = 0.6f, alpha = 0.85f, soft = true),
    "marker" to LineStyle(color = Color(0xFFE0583A), widthScale = 1.9f, alpha = 0.85f),
    "ink" to LineStyle(color = null, widthScale = 1.4f, ink = true),
    "neon" to LineStyle(color = Color(0xFF5EF0FF), widthScale = 1f, glow = Color(0xFF22D3EE)),
    "gold" to LineStyle(color = Color(0xFFD4A72C), widthScale = 1.4f, glow = Color(0xFF7A5000)),
    "bookmark" to LineStyle(color = Color(0xFFB3261E), widthScale = 1.25f),
    "laurel" to LineStyle(color = Color(0xFF2E7D32), widthScale = 1.4f, glow = Color(0xFFA5D6A7)),
    "giant" to LineStyle(color = null, widthScale = 2.4f, ink = true),
)

/** Ring and accent colors of a level frame; null for no frame. */
data class FrameColors(val ring: Color, val accent: Color? = null)

val FRAME_COLORS: Map<String, FrameColors?> = linkedMapOf(
    "none" to null,
    "bronze" to FrameColors(Color(0xFFB07A4B)),
    "silver" to FrameColors(Color(0xFFA9B1C0), Color(0xFFD5DAE3)),
    "gold" to FrameColors(Color(0xFFD4AB2F), Color(0xFFF1D77A)),
    "grid" to FrameColors(Color(0xFF7E57C2), Color(0xFFE7E9F0)),
)

/** Error strokes stay red: a reddish color is never restyled. */
private fun Color.isErrorRed() = red > 0.6f && green < 0.4f && blue < 0.4f

/**
 * Draws a segment of the player's loop or path in the chosen line style (as
 * drawLine with the board's color and width when the style is classic, or for
 * an error segment).
 */
fun DrawScope.drawPlayerLine(
    color: Color,
    start: Offset,
    end: Offset,
    strokeWidth: Float,
    cap: StrokeCap = StrokeCap.Round,
) {
    val style = LINE_STYLES[Cosmetics.choice.line]
    if (style == null || color.isErrorRed()) {
        drawLine(color, start, end, strokeWidth, cap = cap)
        return
    }
    val palette = PALETTES[Cosmetics.boardTheme] ?: PALETTES.getValue("classic")
    val c = when {
        style.ink -> palette.ink
        style.soft -> palette.soft
        else -> style.color ?: color
    }
    val w = strokeWidth * style.widthScale
    style.glow?.let { glow ->
        drawLine(glow.copy(alpha = 0.25f), start, end, w * 3.2f, cap = StrokeCap.Round)
        drawLine(glow.copy(alpha = 0.45f), start, end, w * 1.9f, cap = StrokeCap.Round)
    }
    drawLine(c.copy(alpha = c.alpha * style.alpha), start, end, w, cap = cap)
}

data class CosmeticChoice(
    val theme: String = "classic",
    val line: String = "classic",
    val frame: String = "none",
    /** A title id from the API's catalog; "none" for no title. */
    val title: String = "none",
    /** The theme boards use while the device is in dark mode, or [SAME_THEME] for [theme]. */
    val darkTheme: String = SAME_THEME,
) {
    /** The theme boards use, given whether the device is in dark mode. */
    fun boardTheme(systemDark: Boolean): String = if (systemDark && darkTheme != SAME_THEME) darkTheme else theme
}

/** [CosmeticChoice.darkTheme] for "keep the day theme in dark mode". */
const val SAME_THEME = "same"

/** The themes offered for dark mode: those drawn on a dark board. */
val DARK_THEMES = listOf("midnight", "blueprint", "chalkboard", "library")

/** The player's choice, saved in SharedPreferences and held as snapshot state. */
object Cosmetics {
    private const val PREFS = "cosmetics"

    var choice by mutableStateOf(CosmeticChoice())
        private set

    /** Whether the device is in dark mode; kept up to date by PuzzlePlayerTheme. */
    var systemDark by mutableStateOf(false)

    /** The theme boards draw in now. Reads snapshot state, so boards redraw on a change. */
    val boardTheme: String get() = choice.boardTheme(systemDark)

    private var context: Context? = null

    fun init(context: Context) {
        this.context = context.applicationContext
        systemDark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        choice = CosmeticChoice(
            theme = p.getString("theme", null)?.takeIf { it in PALETTES } ?: "classic",
            line = p.getString("line", null)?.takeIf { it in LINE_STYLES } ?: "classic",
            frame = p.getString("frame", null)?.takeIf { it in FRAME_COLORS } ?: "none",
            title = p.getString("title", null) ?: "none",
            darkTheme = p.getString("darkTheme", null)?.takeIf { it in DARK_THEMES } ?: SAME_THEME,
        )
    }

    fun save(next: CosmeticChoice) {
        choice = next
        context?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.edit()
            ?.putString("theme", next.theme)
            ?.putString("line", next.line)
            ?.putString("frame", next.frame)
            ?.putString("title", next.title)
            ?.putString("darkTheme", next.darkTheme)
            ?.apply()
    }

    /** Puts back the default for any choice that isn't among [unlocked] (kind to ids). */
    fun dropLocked(unlocked: Map<String, Set<String>>) {
        fun ok(kind: String, id: String) = unlocked[kind]?.contains(id) == true
        val fixed = CosmeticChoice(
            theme = if (ok("theme", choice.theme)) choice.theme else "classic",
            line = if (ok("line", choice.line)) choice.line else "classic",
            frame = if (ok("frame", choice.frame)) choice.frame else "none",
            title = if (ok("title", choice.title)) choice.title else "none",
            darkTheme = if (ok("theme", choice.darkTheme)) choice.darkTheme else SAME_THEME,
        )
        if (fixed != choice) save(fixed)
    }
}
