package com.dailypage.v2.ui.profile

import app.cash.turbine.test
import com.dailypage.v2.AppContainer
import com.dailypage.v2.data.Settings
import com.dailypage.v2.data.SettingsRepository
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProfileViewModelTest {
    private val storedKey = "AIzaStoredKeyStoredKeyStored0"
    private val newKey = "AIzaNewKeyNewKeyNewKeyNewKey00"
    private val stored = MutableStateFlow(Settings(apiKey = storedKey))
    private val settings = mockk<SettingsRepository>()
    private val container = mockk<AppContainer>(relaxed = true)

    @Before fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        every { settings.settings } returns stored
        coEvery { settings.setApiKey(any()) } answers {
            stored.value = stored.value.copy(apiKey = firstArg())
            mockk(relaxed = true)
        }
    }

    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun the_field_starts_with_the_stored_key() = runTest {
        val vm = ProfileViewModel(settings, container)
        vm.state.test {
            val state = expectMostRecentItem()
            assertEquals(storedKey, state.apiKeyDraft)
            assertTrue(state.apiKeyValid)
            cancelAndIgnoreRemainingEvents()
        }
        verify { container.setApiKey(storedKey) }
    }

    @Test fun clearing_the_field_leaves_it_empty() = runTest {
        val vm = ProfileViewModel(settings, container)
        vm.state.test {
            expectMostRecentItem()
            vm.editApiKey("")
            val state = expectMostRecentItem()
            assertEquals("", state.apiKeyDraft)
            assertFalse(state.apiKeyValid)
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun saving_without_an_edit_keeps_the_stored_key() = runTest {
        val vm = ProfileViewModel(settings, container)
        vm.state.test {
            expectMostRecentItem()
            vm.saveApiKey()
            assertEquals("Saved.", expectMostRecentItem().message)
            cancelAndIgnoreRemainingEvents()
        }
        coVerify { settings.setApiKey(storedKey) }
    }

    @Test fun saving_a_new_key_stores_it_and_shows_it() = runTest {
        val vm = ProfileViewModel(settings, container)
        vm.state.test {
            expectMostRecentItem()
            vm.editApiKey("  $newKey ")
            vm.saveApiKey()
            val state = expectMostRecentItem()
            assertEquals("Saved.", state.message)
            assertEquals(newKey, state.apiKeyDraft)
            cancelAndIgnoreRemainingEvents()
        }
        verify { container.setApiKey(newKey) }
    }

    @Test fun an_invalid_key_is_refused_and_not_stored() = runTest {
        val vm = ProfileViewModel(settings, container)
        vm.state.test {
            expectMostRecentItem()
            vm.editApiKey("sk-not-a-gemini-key")
            vm.saveApiKey()
            assertEquals("API key looks invalid.", expectMostRecentItem().message)
            vm.clearMessage()
            assertEquals(null, expectMostRecentItem().message)
            cancelAndIgnoreRemainingEvents()
        }
        coVerify(exactly = 0) { settings.setApiKey(any()) }
    }
}
