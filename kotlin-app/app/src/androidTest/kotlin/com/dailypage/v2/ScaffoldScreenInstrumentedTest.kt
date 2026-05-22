package com.dailypage.v2

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

// Espresso / Compose-test instrumentation — runs on the emulator.
// This file proves the emulator integration layer (Layer 2) works for the scaffold.
@RunWith(AndroidJUnit4::class)
class ScaffoldScreenInstrumentedTest {

    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun main_activity_launches_and_shows_greeting() {
        compose.onNodeWithTag("eyebrow").assertIsDisplayed()
        compose.onNodeWithTag("title").assertIsDisplayed()
        compose.onNodeWithTag("body").assertIsDisplayed()
    }
}
