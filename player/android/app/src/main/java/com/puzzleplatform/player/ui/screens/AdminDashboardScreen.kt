package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.AdminStats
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

@Composable
private fun StatsTiles(stats: AdminStats) {
    StatTile("Questions", stats.questionCount) {
        Text(
            "Top types",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        stats.topTypes.forEachIndexed { i, t ->
            StatRow("${i + 1}. ${t.type.name}", "${fmt(t.count)} (${pct(t.share)})")
        }
        StatRow("Not in a collection", fmt(stats.uncollectedCount))
    }
    StatTile("Puzzle types", stats.typeCount) {
        StatRow("With questions", fmt(stats.typesWithQuestions))
        StatRow("Without questions", fmt(stats.typeCount - stats.typesWithQuestions))
        StatRow("Incubating", fmt(stats.incubatingTypeCount))
    }
    StatTile("Collections", stats.collectionCount) {
        StatRow("Sealed", fmt(stats.sealedCollectionCount))
        StatRow("Open", fmt(stats.collectionCount - stats.sealedCollectionCount))
        StatRow("Questions in sealed", fmt(stats.sealedQuestionCount))
        StatRow("Empty", fmt(stats.emptyCollectionCount))
    }
}

@Composable
private fun StatTile(label: String, value: Int, rows: @Composable () -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                label,
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(fmt(value), style = MaterialTheme.typography.headlineLarge)
            HorizontalDivider()
            rows()
        }
    }
}

@Composable
private fun StatRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(value, style = MaterialTheme.typography.bodyMedium)
    }
}

private fun fmt(n: Int): String = "%,d".format(n)

/** One decimal below 10%, as on the web. */
private fun pct(share: Double): String = (if (share < 0.1) "%.1f%%" else "%.0f%%").format(share * 100)
