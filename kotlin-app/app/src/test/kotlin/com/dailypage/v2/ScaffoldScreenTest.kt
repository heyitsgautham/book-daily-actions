package com.dailypage.v2

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

// Robolectric runs Compose on the JVM — no emulator needed.
// This file proves the JVM unit-test layer (Layer 1) works for the scaffold.
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ScaffoldScreenTest {

    @get:Rule val compose = createComposeRule()

    @Test
    fun eyebrow_title_and_body_all_render() {
        compose.setContent { DailyPageTheme { ScaffoldScreen() } }

        compose.onNodeWithTag("eyebrow").assertIsDisplayed()
        compose.onNodeWithTag("title").assertIsDisplayed()
        compose.onNodeWithTag("body").assertIsDisplayed()
    }

    @Test
    fun title_string_is_the_expected_v2_greeting() {
        compose.setContent { DailyPageTheme { ScaffoldScreen() } }

        compose.onNodeWithText("Native rewrite, scaffold up.").assertIsDisplayed()
    }
}
