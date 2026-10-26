package com.dailypage.v2.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingsRepositoryTest {
    @Test fun valid_api_key_passes_regex() {
        assertTrue(SettingsRepository.isValidApiKey("AIzaSyDxxxxxxxxxxxxxxxxxxxxxxxxxxxx"))
    }

    @Test fun blank_key_invalid() {
        assertFalse(SettingsRepository.isValidApiKey(""))
    }

    @Test fun wrong_prefix_invalid() {
        assertFalse(SettingsRepository.isValidApiKey("sk-12345"))
    }

    @Test fun too_short_invalid() {
        assertFalse(SettingsRepository.isValidApiKey("AIza123"))
    }
}
