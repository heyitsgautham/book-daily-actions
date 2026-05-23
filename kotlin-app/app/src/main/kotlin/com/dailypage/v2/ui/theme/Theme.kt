package com.dailypage.v2.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf

// Three-layer design tokens (paper / ink / accents) exposed via
// CompositionLocal so screens can reach Amber, Moss etc. without
// shoehorning them into MaterialTheme's primary / secondary slots.

data class DailyPageTokens(
    val paper: androidx.compose.ui.graphics.Color,
    val paper2: androidx.compose.ui.graphics.Color,
    val paper3: androidx.compose.ui.graphics.Color,
    val ink: androidx.compose.ui.graphics.Color,
    val inkSoft: androidx.compose.ui.graphics.Color,
    val amber: androidx.compose.ui.graphics.Color,
    val amberSoft: androidx.compose.ui.graphics.Color,
    val moss: androidx.compose.ui.graphics.Color,
    val crimson: androidx.compose.ui.graphics.Color,
    val rule: androidx.compose.ui.graphics.Color,
)

val LocalDailyPageTokens = staticCompositionLocalOf<DailyPageTokens> {
    error("DailyPageTokens not provided — wrap content in DailyPageTheme.")
}

@Composable
fun DailyPageTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val tokens = if (darkTheme) {
        DailyPageTokens(
            paper = DailyPagePalette.PaperDark,
            paper2 = DailyPagePalette.Paper2Dark,
            paper3 = DailyPagePalette.Paper3Dark,
            ink = DailyPagePalette.InkDark,
            inkSoft = DailyPagePalette.InkSoftDark,
            amber = DailyPagePalette.AmberSoft,
            amberSoft = DailyPagePalette.Amber,
            moss = DailyPagePalette.Moss,
            crimson = DailyPagePalette.Crimson,
            rule = DailyPagePalette.RuleDark,
        )
    } else {
        DailyPageTokens(
            paper = DailyPagePalette.Paper,
            paper2 = DailyPagePalette.Paper2,
            paper3 = DailyPagePalette.Paper3,
            ink = DailyPagePalette.Ink,
            inkSoft = DailyPagePalette.InkSoft,
            amber = DailyPagePalette.Amber,
            amberSoft = DailyPagePalette.AmberSoft,
            moss = DailyPagePalette.Moss,
            crimson = DailyPagePalette.Crimson,
            rule = DailyPagePalette.Rule,
        )
    }

    val colorScheme = if (darkTheme) {
        darkColorScheme(
            primary = tokens.amber,
            onPrimary = tokens.paper,
            background = tokens.paper,
            onBackground = tokens.ink,
            surface = tokens.paper2,
            onSurface = tokens.ink,
            error = tokens.crimson,
        )
    } else {
        lightColorScheme(
            primary = tokens.amber,
            onPrimary = tokens.paper,
            background = tokens.paper,
            onBackground = tokens.ink,
            surface = tokens.paper2,
            onSurface = tokens.ink,
            error = tokens.crimson,
        )
    }

    CompositionLocalProvider(LocalDailyPageTokens provides tokens) {
        MaterialTheme(colorScheme = colorScheme, content = content)
    }
}
