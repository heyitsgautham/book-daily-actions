package com.dailypage.v2.ui.stats

import app.cash.turbine.test
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.db.DayLogDao
import com.dailypage.v2.data.db.PlanDao
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StatsViewModelTest {
    private val today = LocalDate.of(2026, 3, 10)
    private val todayItems = MutableStateFlow<List<PlanItem>>(emptyList())
    private val db = mockk<DailyPageDb>()

    private fun item(id: String, status: PlanItemStatus) = PlanItem(
        id = id,
        planDate = today.toString(),
        orderIndex = 0,
        action = "Do $id.",
        bookId = "b1",
        page = 1,
        chunkId = "c-$id",
        sourceQuote = "",
        status = status
    )

    @Before fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        val planDao = mockk<PlanDao>()
        every { planDao.itemsForDate("2026-03-10") } returns todayItems
        val dayLogDao = mockk<DayLogDao>()
        coEvery { dayLogDao.all() } returns listOf(
            DayLog(date = "2026-03-08", done = 2, skipped = 1),
            DayLog(date = "2026-03-09", done = 0, postponed = 3)
        )
        every { db.planDao() } returns planDao
        every { db.dayLogDao() } returns dayLogDao
    }

    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun adds_todays_plan_to_the_logged_days_and_lists_the_newest_day_first() = runTest {
        todayItems.value = listOf(item("a", PlanItemStatus.DONE), item("b", PlanItemStatus.SKIPPED))
        val vm = StatsViewModel(db) { today }
        vm.state.test {
            val state = expectMostRecentItem()
            assertEquals(3, state.totalDone)
            assertEquals(2, state.totalSkipped)
            assertEquals(3, state.totalPostponed)
            assertEquals(2, state.activeDays)
            assertEquals(listOf("2026-03-09", "2026-03-08"), state.logs.map { it.date })
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun marking_an_action_done_today_updates_the_totals() = runTest {
        todayItems.value = listOf(item("a", PlanItemStatus.PENDING))
        val vm = StatsViewModel(db) { today }
        vm.state.test {
            assertEquals(2, expectMostRecentItem().totalDone)
            todayItems.value = listOf(item("a", PlanItemStatus.DONE))
            val state = expectMostRecentItem()
            assertEquals(3, state.totalDone)
            assertEquals(2, state.activeDays)
            cancelAndIgnoreRemainingEvents()
        }
    }
}
