package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CollectionsBookmark
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Extension
import androidx.compose.material.icons.filled.GridOn
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.AdminStats
import com.puzzleplatform.player.data.model.SizeTag
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class AdminDashboardUiState(
    val stats: AdminStats? = null,
    val error: String? = null,
)

class AdminDashboardViewModel(
    private val repo: AdminRepository = ServiceLocator.adminRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AdminDashboardUiState())
    val state: StateFlow<AdminDashboardUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        _state.value = AdminDashboardUiState()
        viewModelScope.launch {
            _state.value = try {
                AdminDashboardUiState(stats = repo.adminStats())
            } catch (e: Exception) {
                AdminDashboardUiState(error = repo.serverMessage(e))
            }
        }
    }
}

/**
 * Platform content at a glance (questions, types, collections). Android twin of the
 * web's AdminDashboard; always from the server, as the Room cache has no type counts.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboardScreen(onBack: () -> Unit, vm: AdminDashboardViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Dashboard") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val stats = state.stats
            val error = state.error
            when {
                stats != null -> StatsTiles(stats)
                error != null -> {
                    Text(error, color = MaterialTheme.colorScheme.error)
                    OutlinedButton(onClick = vm::load) { Text("Retry") }
                }
                else -> CircularProgressIndicator()
            }
        }
    }
}

/** The figures as cards. Internal so a preview or test can draw it without the server. */
@Composable
internal fun StatsTiles(stats: AdminStats) {
    HeroCard(stats)
    stats.sizeCounts?.let { sizes ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SizeCard(SizeTag.BIG, sizes.big, stats.questionCount, Modifier.weight(1f))
            SizeCard(SizeTag.GIANT, sizes.giant, stats.questionCount, Modifier.weight(1f))
        }
    }
    if (stats.topTypes.isNotEmpty()) {
        SectionCard("Top types", Icons.Filled.EmojiEvents) {
            val top = stats.topTypes.first().count
            stats.topTypes.forEach { t ->
                BarRow(t.type.name, "${fmt(t.count)} (${pct(t.share)})", t.count.toFloat() / top)
            }
        }
    }
    SectionCard("Puzzle types", Icons.Filled.Extension, stats.typeCount) {
        SplitBar(
            "With questions", stats.typesWithQuestions,
            "Without", stats.typeCount - stats.typesWithQuestions,
        )
        StatRow("Incubating", fmt(stats.incubatingTypeCount))
    }
    SectionCard("Collections", Icons.Filled.CollectionsBookmark, stats.collectionCount) {
        SplitBar(
            "Sealed", stats.sealedCollectionCount,
            "Open", stats.collectionCount - stats.sealedCollectionCount,
        )
        StatRow("Questions in sealed", fmt(stats.sealedQuestionCount))
        StatRow("Empty", fmt(stats.emptyCollectionCount))
    }
}

/** The headline: every live question, on the theme's accent. */
@Composable
private fun HeroCard(stats: AdminStats) {
    val colors = MaterialTheme.colorScheme
    Surface(
        Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge,
        color = colors.primaryContainer,
        contentColor = colors.onPrimaryContainer,
    ) {
        Box {
            // Oversized grid glyph as a watermark, cut off by the card's corner.
            Icon(
                Icons.Filled.GridOn,
                contentDescription = null,
                tint = colors.primary.copy(alpha = 0.14f),
                modifier = Modifier.align(Alignment.CenterEnd).offset(x = 28.dp, y = 12.dp).size(148.dp),
            )
            Column(Modifier.padding(horizontal = 24.dp, vertical = 20.dp)) {
                Text("Questions", style = MaterialTheme.typography.titleMedium)
                Text(
                    fmt(stats.questionCount),
                    style = MaterialTheme.typography.displayLarge,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "${fmt(stats.uncollectedCount)} not in a collection",
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

/** A lighter surface than Card's default, so the bars and pills stand out. */
@Composable
private fun cardColors() =
    CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)

/** How many questions carry a BIG or GIANT pill. */
@Composable
private fun SizeCard(tag: SizeTag, count: Int, total: Int, modifier: Modifier = Modifier) {
    Card(modifier, shape = MaterialTheme.shapes.large, colors = cardColors()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SizePill(tag)
            Text(
                fmt(count),
                style = MaterialTheme.typography.headlineLarge,
                fontWeight = FontWeight.Bold,
            )
            Text(
                "${pct(if (total > 0) count.toDouble() / total else 0.0)} of questions",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/** A titled card with an icon badge and, when given, its total on the right. */
@Composable
private fun SectionCard(
    title: String,
    icon: ImageVector,
    total: Int? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Card(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, colors = cardColors()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    Modifier.size(40.dp).background(colors.secondaryContainer, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = colors.onSecondaryContainer,
                        modifier = Modifier.size(22.dp),
                    )
                }
                Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                if (total != null) {
                    Text(
                        fmt(total),
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
            content()
        }
    }
}

/** A labelled bar, [fraction] of the longest one's width. */
@Composable
private fun BarRow(label: String, value: String, fraction: Float) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        StatRow(label, value)
        Box(
            Modifier
                .fillMaxWidth(fraction.coerceIn(0.01f, 1f))
                .height(8.dp)
                .background(MaterialTheme.colorScheme.primary, BAR_SHAPE),
        )
    }
}

/** A total cut in two: the bar, then each part's name and count under its end. */
@Composable
private fun SplitBar(firstLabel: String, first: Int, restLabel: String, rest: Int) {
    val colors = MaterialTheme.colorScheme
    val restColor = colors.outlineVariant
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth().height(12.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            // weight() must be positive, so an empty part is left out.
            if (first > 0) Box(Modifier.weight(first.toFloat()).fillMaxHeight().background(colors.primary, BAR_SHAPE))
            if (rest > 0) Box(Modifier.weight(rest.toFloat()).fillMaxHeight().background(restColor, BAR_SHAPE))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            LegendItem(colors.primary, firstLabel, first)
            LegendItem(restColor, restLabel, rest)
        }
    }
}

@Composable
private fun LegendItem(color: Color, label: String, count: Int) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(Modifier.size(10.dp).background(color, CircleShape))
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Text(fmt(count), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun StatRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(value, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
    }
}

private val BAR_SHAPE = RoundedCornerShape(4.dp)

private fun fmt(n: Int): String = "%,d".format(n)

/** One decimal below 10%, as on the web. */
private fun pct(share: Double): String = (if (share < 0.1) "%.1f%%" else "%.0f%%").format(share * 100)
