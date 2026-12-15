package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * "Sealed" pill beside a collection's name: a sealed collection is closed to new
 * puzzles. Twin of the web's SealedTag; same shape as the completion pills.
 */
@Composable
fun SealedPill(modifier: Modifier = Modifier) {
    Text(
        "🔒 Sealed",
        color = Color.White,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(Color(0xFF455A64))
            .padding(horizontal = 6.dp, vertical = 1.dp),
    )
}
