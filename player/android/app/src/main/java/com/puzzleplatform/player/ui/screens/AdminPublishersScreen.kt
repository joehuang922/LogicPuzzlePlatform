package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.puzzleplatform.player.data.AdminRepository
import com.puzzleplatform.player.data.ServiceLocator
import com.puzzleplatform.player.data.model.MAX_DIFFICULTY_SCALE
import com.puzzleplatform.player.data.model.MIN_DIFFICULTY_SCALE
import com.puzzleplatform.player.data.model.Publisher
import com.puzzleplatform.player.data.model.PublisherRequest
import com.puzzleplatform.player.data.model.parseDifficultyScaleInput
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal const val SCALE_HELP =
    "How many difficulty levels the source prints (5 for ★★☆☆☆, 10 for Lv.7/10). " +
        "The parser uses it when a page shows the level but not the maximum."

internal const val SCALE_RANGE_ERROR =
    "Difficulty scale must be a whole number from $MIN_DIFFICULTY_SCALE to $MAX_DIFFICULTY_SCALE"

/**
 * The publisher picker and difficulty scale field shared by the collection create
 * and edit screens. A blank scale inherits the picked publisher's, shown as the
 * placeholder.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PublisherScaleFields(
    publishers: List<Publisher>,
    publisherId: Int?,
    onPublisherId: (Int?) -> Unit,
    scale: String,
    onScale: (String) -> Unit,
    publishersLoading: Boolean = false,
    publishersError: String? = null,
    onReloadPublishers: () -> Unit = {},
) {
    var expanded by remember { mutableStateOf(false) }
    val picked = publishers.firstOrNull { it.id == publisherId }
    val publisherNote = when {
        publishersError != null -> "Couldn't load publishers: $publishersError"
        publishersLoading && publishers.isEmpty() -> "Loading publishers…"
        else -> null
    }
    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = {
            expanded = it
            // An empty list may be a failed first load (e.g. the database waking up): try again.
            if (it && publishers.isEmpty() && !publishersLoading) onReloadPublishers()
        },
    ) {
        OutlinedTextField(
            value = picked?.name ?: "None",
            onValueChange = {},
            readOnly = true,
            label = { Text("Publisher") },
            isError = publishersError != null,
            supportingText = if (publisherNote != null) { { Text(publisherNote) } } else null,
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier.fillMaxWidth().menuAnchor(MenuAnchorType.PrimaryNotEditable),
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text("None") }, onClick = { onPublisherId(null); expanded = false })
            for (p in publishers) {
                DropdownMenuItem(text = { Text(p.name) }, onClick = { onPublisherId(p.id); expanded = false })
            }
        }
    }
    if (publishersError != null && !publishersLoading) {
        TextButton(onClick = onReloadPublishers) { Text("Retry loading publishers") }
    }
    OutlinedTextField(
        value = scale,
        onValueChange = onScale,
        label = { Text("Difficulty scale") },
        placeholder = { Text(picked?.difficultyScale?.let { "$it (publisher)" } ?: "None") },
        isError = parseDifficultyScaleInput(scale) == null,
        supportingText = { Text("$SCALE_HELP Leave empty to use the publisher's.") },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
}

data class AdminPublishersUiState(
    val loading: Boolean = true,
    val publishers: List<Publisher> = emptyList(),
    val loadError: String? = null,
    // The add form.
    val name: String = "",
    val scale: String = "",
    // The publisher being edited inline, and its fields.
    val editId: Int? = null,
    val editName: String = "",
    val editScale: String = "",
    val busy: Boolean = false,
    val error: String? = null,
)

/**
 * Add, rename and delete publishers, and set each one's difficulty scale. Android
 * twin of the web admin's PublisherManager. A publisher with collections can't be
 * deleted (the server refuses too): move its collections first.
 */
class AdminPublishersViewModel(
    private val repo: AdminRepository = ServiceLocator.adminRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AdminPublishersUiState())
    val state: StateFlow<AdminPublishersUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        _state.update { it.copy(loadError = null) }
        viewModelScope.launch {
            try {
                val list = repo.listPublishers()
                _state.update { it.copy(loading = false, publishers = list) }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, loadError = repo.serverMessage(e)) }
            }
        }
    }

    fun setName(v: String) = _state.update { it.copy(name = v, error = null) }
    fun setScale(v: String) = _state.update { it.copy(scale = v, error = null) }
    fun setEditName(v: String) = _state.update { it.copy(editName = v, error = null) }
    fun setEditScale(v: String) = _state.update { it.copy(editScale = v, error = null) }

    fun startEdit(p: Publisher) = _state.update {
        it.copy(editId = p.id, editName = p.name, editScale = p.difficultyScale?.toString().orEmpty(), error = null)
    }

    fun cancelEdit() = _state.update { it.copy(editId = null, error = null) }

    /** Validate a name and scale field pair; null when invalid (the error is set). */
    private fun request(name: String, scale: String): PublisherRequest? {
        if (name.isBlank()) {
            _state.update { it.copy(error = "Name is required") }
            return null
        }
        val n = parseDifficultyScaleInput(scale)
        if (n == null) {
            _state.update { it.copy(error = SCALE_RANGE_ERROR) }
            return null
        }
        return PublisherRequest(name.trim(), n)
    }

    private fun run(action: suspend () -> Unit, after: (AdminPublishersUiState) -> AdminPublishersUiState) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                action()
                val list = repo.listPublishers()
                _state.update { after(it).copy(busy = false, publishers = list) }
            } catch (e: Exception) {
                _state.update { it.copy(busy = false, error = repo.serverMessage(e)) }
            }
        }
    }

    fun add() {
        val s = _state.value
        val req = request(s.name, s.scale) ?: return
        run({ repo.createPublisher(req) }) { it.copy(name = "", scale = "") }
    }

    fun save() {
        val s = _state.value
        val id = s.editId ?: return
        val req = request(s.editName, s.editScale) ?: return
        run({ repo.updatePublisher(id, req) }) { it.copy(editId = null) }
    }

    fun delete(id: Int) = run({ repo.deletePublisher(id) }) { it }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminPublishersScreen(
    onBack: () -> Unit,
    vm: AdminPublishersViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Publishers") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "$SCALE_HELP Each collection uses its publisher's scale unless it sets its own.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            when {
                state.loading -> Text("Loading…")
                state.loadError != null -> {
                    Text("Error: ${state.loadError}", color = MaterialTheme.colorScheme.error)
                    Button(onClick = vm::load) { Text("Retry") }
                }
            }
            for (p in state.publishers) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (state.editId == p.id) {
                            OutlinedTextField(
                                value = state.editName,
                                onValueChange = vm::setEditName,
                                label = { Text("Name") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            OutlinedTextField(
                                value = state.editScale,
                                onValueChange = vm::setEditScale,
                                label = { Text("Difficulty scale") },
                                placeholder = { Text("None") },
                                isError = parseDifficultyScaleInput(state.editScale) == null,
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = vm::save, enabled = !state.busy) { Text("Save") }
                                OutlinedButton(onClick = vm::cancelEdit, enabled = !state.busy) { Text("Cancel") }
                            }
                        } else {
                            Text(p.name, style = MaterialTheme.typography.titleMedium)
                            Text(
                                "Difficulty scale: ${p.difficultyScale ?: "—"} · " +
                                    "${p.collectionCount} collection${if (p.collectionCount == 1) "" else "s"}",
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                TextButton(onClick = { vm.startEdit(p) }, enabled = !state.busy) { Text("Edit") }
                                TextButton(
                                    onClick = { vm.delete(p.id) },
                                    enabled = !state.busy && p.collectionCount == 0,
                                ) { Text("Delete") }
                                if (p.collectionCount > 0) {
                                    Text(
                                        "Move its collections first",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Text("New publisher", style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(
                value = state.name,
                onValueChange = vm::setName,
                label = { Text("Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = state.scale,
                    onValueChange = vm::setScale,
                    label = { Text("Difficulty scale") },
                    placeholder = { Text("None") },
                    isError = parseDifficultyScaleInput(state.scale) == null,
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.width(180.dp),
                )
                Button(onClick = vm::add, enabled = !state.busy && state.name.isNotBlank()) { Text("Add") }
            }
            state.error?.let { Text("Error: $it", color = MaterialTheme.colorScheme.error) }
        }
    }
}
