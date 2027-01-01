package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.SolveXp

private val XP_PURPLE = Color(0xFF7E57C2)
private val LEVEL_UP_BG = Color(0xFFEDE7F6)

private val KIND_LABELS = mapOf(
    "theme" to "Board theme",
    "line" to "Line style",
    "frame" to "Level frame",
    "title" to "Title",
)

/**
 * The XP part of the solved dialog: what the solve earned, how far the overall
 * level and the type's mastery are from their next level, and on a level-up a
 * congratulation with the rewards it unlocked.
 */
@Composable
fun SolveXpSection(xp: SolveXp) {
    val levelUp = xp.level > xp.previousLevel
    val masteryUp = xp.type.level > xp.type.previousLevel
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (levelUp || masteryUp) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(LEVEL_UP_BG, RoundedCornerShape(6.dp))
                    .border(1.dp, XP_PURPLE, RoundedCornerShape(6.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    "🎉 " + if (levelUp) "Level up! You reached level ${xp.level}" else "Mastery up!",
                    fontWeight = FontWeight.Bold,
                    color = XP_PURPLE,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (masteryUp) {
                    Text(
                        "${xp.type.label} mastery reached level ${xp.type.level}",
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (xp.unlocked.isNotEmpty()) {
                    Text("Rewards unlocked", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                    for (c in xp.unlocked) {
                        Text(
                            "• ${KIND_LABELS[c.kind] ?: c.kind}: ${c.name}",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    Text(
                        "Pick them in your profile's Style tab.",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        val detail = when {
            xp.earned == 0 -> " (already solved before)"
            xp.fromMissions > 0 || xp.fromCampaigns > 0 || xp.fromRelays > 0 -> " (" + listOfNotNull(
                "${"%,d".format(xp.fromSolves)} from the solve",
                if (xp.fromMissions > 0) "${"%,d".format(xp.fromMissions)} from missions" else null,
                if (xp.fromCampaigns > 0) "${"%,d".format(xp.fromCampaigns)} from a focus milestone" else null,
                if (xp.fromRelays > 0) "${"%,d".format(xp.fromRelays)} relay bonus" else null,
            ).joinToString(", ") + ")"
            else -> ""
        }
        Text(
            (if (xp.earned > 0) "+${"%,d".format(xp.earned)} XP" else "No new XP") + detail,
            fontWeight = FontWeight.Bold,
            color = XP_PURPLE,
        )
        XpProgressRow("Level", xp.level, xp.total, xp.levelStartXp, xp.nextLevelXp)
        XpProgressRow("${xp.type.label} mastery", xp.type.level, xp.type.xp, xp.type.levelStartXp, xp.type.nextLevelXp)
    }
}

@Composable
private fun XpProgressRow(label: String, level: Int, xp: Int, start: Int, next: Int) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("$label · Lv $level", fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
            Text(
                "${"%,d".format(next - xp)} XP to Lv ${level + 1}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        LinearProgressIndicator(
            progress = { if (next > start) ((xp - start).toFloat() / (next - start)).coerceIn(0f, 1f) else 0f },
            modifier = Modifier.fillMaxWidth(),
            color = XP_PURPLE,
        )
    }
}
