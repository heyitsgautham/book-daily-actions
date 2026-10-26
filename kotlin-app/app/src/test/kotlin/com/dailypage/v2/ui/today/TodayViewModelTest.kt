package com.dailypage.v2.ui.today

import app.cash.turbine.test
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.Settings
import com.dailypage.v2.data.SettingsRepository
import com.dailypage.v2.data.db.BookDao
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.db.DayLogDao
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.rag.GeminiClient
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class TodayViewModelTest {

    private val item = PlanItem(
        id = "a",
        planDate = "2026-03-10",
        orderIndex = 0,
        action = "Walk at noon.",
        bookId = "b1",
        page = 1,
        chunkId = "c",
        sourceQuote = ""
    )
    private val items = MutableStateFlow(listOf(item))
    private val planRepo = mockk<PlanRepository>()
    private val settings = mockk<SettingsRepository>()
    private val db = mockk<DailyPageDb>()

    @Before fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        every { planRepo.todayItems() } returns items
        // Marking an item does not change the plan flow here, so any new state
        // can only come from the toast itself.
        coEvery { planRepo.setStatus(any(), any()) } returns Unit
        every { settings.settings } returns flowOf(Settings())
        val bookDao = mockk<BookDao>()
        every { bookDao.all() } returns flowOf(emptyList())
        val dayLogDao = mockk<DayLogDao>()
        coEvery { dayLogDao.all() } returns emptyList()
        every { db.bookDao() } returns bookDao
        every { db.dayLogDao() } returns dayLogDao
    }

    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun a_swap_that_works_clears_the_previous_swap_error() = runTest {
        coEvery { planRepo.regenItem(item, any()) } returnsMany listOf(
            GeminiClient.Result.Err(GeminiClient.ErrorCode.NETWORK, "No connection."),
            GeminiClient.Result.Ok(item.copy(action = "Stretch for five minutes."))
        )
        val vm = TodayViewModel(planRepo, settings, db)
        vm.state.test {
            expectMostRecentItem()
            vm.regenerate(item)
            assertEquals("No connection.", expectMostRecentItem().error)
            vm.regenerate(item)
            val state = expectMostRecentItem()
            assertNull(state.error)
            assertEquals("Swapped for a fresh one.", state.toast)
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun postponing_shows_a_toast_and_clearing_hides_it() = runTest {
        val vm = TodayViewModel(planRepo, settings, db)
        vm.state.test {
            val first = awaitItem()
            val ready = if (first.items.isEmpty()) awaitItem() else first
            assertEquals(listOf(item), ready.items)
            vm.markStatus(item, PlanItemStatus.POSTPONED)
            assertEquals("Moved to tomorrow.", awaitItem().toast)
            vm.clearToast()
            assertNull(awaitItem().toast)
            cancelAndIgnoreRemainingEvents()
        }
    }
}
