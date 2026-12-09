package com.puzzleplatform.player.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect

private val LightColors = lightColorScheme()
private val DarkColors = darkColorScheme()

@Composable
fun PuzzlePlayerTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    // Boards pick their dark-mode theme from this (Cosmetics.boardTheme).
    SideEffect { Cosmetics.systemDark = darkTheme }
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
