package com.dailypage.v2.ui.theme

import androidx.compose.ui.graphics.Color

// Kinfolk-magazine palette ported from public-mobile/styles.css.
// Light = the canonical look; dark mirrors the night theme.

object DailyPagePalette {
    // Paper tones — base surfaces
    val Paper = Color(0xFFF5EFE3)        // cream main bg
    val Paper2 = Color(0xFFEDE5D6)       // softer card bg
    val Paper3 = Color(0xFFE3DAC8)       // muted divider tint
    val PaperDark = Color(0xFF14110E)    // dark mode bg
    val Paper2Dark = Color(0xFF1F1B16)
    val Paper3Dark = Color(0xFF2B2620)

    // Ink — primary text
    val Ink = Color(0xFF14110E)
    val InkSoft = Color(0xFF6B6258)
    val InkDark = Color(0xFFF0E8D6)
    val InkSoftDark = Color(0xFFB8AE9E)

    // Accents
    val Amber = Color(0xFFC8551E)        // burnt sienna — emphasis
    val AmberSoft = Color(0xFFE08A4A)    // softer amber
    val Moss = Color(0xFF5B6A3A)         // done / success
    val Crimson = Color(0xFFA8401C)      // errors

    // Rule line
    val Rule = Color(0x1A14110E)
    val RuleDark = Color(0x1AF0E8D6)
}
