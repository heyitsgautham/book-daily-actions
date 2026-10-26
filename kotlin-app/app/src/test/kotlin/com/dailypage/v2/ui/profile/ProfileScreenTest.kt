package com.dailypage.v2.ui.profile

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.dailypage.v2.AppContainer
import com.dailypage.v2.data.Settings
import com.dailypage.v2.data.SettingsRepository
import com.dailypage.v2.ui.theme.DailyPageTheme
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.flow.flowOf
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class ProfileScreenTest {
    @get:Rule val compose = createComposeRule()

    @Test fun the_api_key_field_is_a_masked_password_field() {
        val settings = mockk<SettingsRepository>()
        every { settings.settings } returns flowOf(Settings(apiKey = "AIzaMaskedMaskedMaskedMasked0"))
        val vm = ProfileViewModel(settings, mockk<AppContainer>(relaxed = true))
        compose.setContent {
            DailyPageTheme(darkTheme = false) {
                ProfileScreen(ProfileUiState(apiKeyDraft = "AIzaMaskedMaskedMaskedMasked0"), vm)
            }
        }
        compose.onNodeWithTag("api-key-input")
            .assert(SemanticsMatcher.keyIsDefined(SemanticsProperties.Password))
    }
}
