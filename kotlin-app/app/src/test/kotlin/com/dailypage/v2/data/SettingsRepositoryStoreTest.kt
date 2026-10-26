package com.dailypage.v2.data

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

// Runs the real DataStore on Robolectric's application context.
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class SettingsRepositoryStoreTest {
    private val repo = SettingsRepository(ApplicationProvider.getApplicationContext())

    @Test fun a_fresh_install_has_the_defaults() = runTest {
        assertEquals(Settings(), repo.settings.first())
    }

    @Test fun actions_per_day_stays_between_three_and_ten() = runTest {
        repo.setActionsPerDay(1)
        assertEquals(3, repo.settings.first().actionsPerDay)
        repo.setActionsPerDay(42)
        assertEquals(10, repo.settings.first().actionsPerDay)
        repo.setActionsPerDay(6)
        assertEquals(6, repo.settings.first().actionsPerDay)
    }

    @Test fun a_malformed_reminder_time_keeps_the_previous_one() = runTest {
        repo.setNotify(true, "06:30")
        repo.setNotify(true, "6.30am")
        val s = repo.settings.first()
        assertTrue(s.notifyEnabled)
        assertEquals("06:30", s.notifyTime)
    }

    @Test fun theme_sound_key_and_onboarding_round_trip() = runTest {
        repo.setTheme(ThemeMode.DARK)
        repo.setSfxEnabled(false)
        repo.setApiKey("AIzaRoundTripRoundTripRound0")
        repo.markOnboarded()
        val s = repo.settings.first()
        assertEquals(ThemeMode.DARK, s.theme)
        assertFalse(s.sfxEnabled)
        assertEquals("AIzaRoundTripRoundTripRound0", s.apiKey)
        assertTrue(s.onboarded)
    }

    @Test fun an_unknown_stored_theme_falls_back_to_the_system_theme() {
        assertEquals(ThemeMode.SYSTEM, ThemeMode.from("sepia"))
        assertEquals(ThemeMode.LIGHT, ThemeMode.from("LIGHT"))
    }
}
