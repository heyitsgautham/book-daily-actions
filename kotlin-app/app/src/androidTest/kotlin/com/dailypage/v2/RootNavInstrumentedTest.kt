package com.dailypage.v2

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

// Runs on emulator. Boots MainActivity, asserts Today renders, then taps
// each tab and verifies the matching root is shown.
@RunWith(AndroidJUnit4::class)
class RootNavInstrumentedTest {

    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun boots_to_today_then_switches_through_each_tab() {
        compose.onNodeWithTag("today-root").assertIsDisplayed()

        compose.onNodeWithTag("tab-library").performClick()
        compose.waitForIdle()
        compose.onNodeWithTag("library-root").assertIsDisplayed()

        compose.onNodeWithTag("tab-stats").performClick()
        compose.waitForIdle()
        compose.onNodeWithTag("stats-root").assertIsDisplayed()

        compose.onNodeWithTag("tab-profile").performClick()
        compose.waitForIdle()
        compose.onNodeWithTag("profile-root").assertIsDisplayed()

        compose.onNodeWithTag("tab-today").performClick()
        compose.waitForIdle()
        compose.onNodeWithTag("today-root").assertIsDisplayed()
    }
}
