package com.puzzleplatform.player.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.BoardDraft
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/**
 * Shown when the server turns a board down: copies the board exactly as it is sent
 * (type, size and canonRepr) to the clipboard, so a rejected parse can be pasted
 * somewhere and run through the solver offline to find the misread clue.
 */
@Composable
internal fun CopyBoardJsonButton(type: AuthoringType, board: BoardDraft) {
    val context = LocalContext.current
    var label by remember(board) { mutableStateOf("Copy board JSON") }
    OutlinedButton(onClick = {
        label = runCatching {
            val (canon, width, height) = board.toCanon(type)
            val json = buildJsonObject {
                put("puzzleType", JsonPrimitive(type.puzzleType))
                put("width", JsonPrimitive(width))
                put("height", JsonPrimitive(height))
                put("canonRepr", canon)
            }.toString()
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Board JSON", json))
            "Copied"
        }.getOrElse { "Couldn't build JSON: ${it.message}" }
    }) {
        Text(label)
    }
}
