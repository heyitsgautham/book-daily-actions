package com.dailypage.v2.ui.stats

import app.cash.turbine.test
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.db.DayLogDao
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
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
    private val plan = MutableStateFlow(PlanRepository.DayPlan("2026-03-10", emptyList()))
    private val logs = mutableListOf(
        DayLog(date = "2026-03-08", done = 2, skipped = 1),
        DayLog(date = "2026-03-09", done = 0, postponed = 3)
    )
    private val planRepo = mockk<PlanRepository>()
    private val db = mockk<DailyPageDb>()

    private fun item(id: String, status: PlanItemStatus) = PlanItem(
        id = id,
        planDate = "2026-03-10",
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
        every { planRepo.todayPlan() } returns plan
        val dayLogDao = mockk<DayLogDao>()
        coEvery { dayLogDao.all() } answers { logs.toList() }
        every { db.dayLogDao() } returns dayLogDao
    }

    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun adds_todays_plan_to_the_logged_days_and_lists_the_newest_day_first() = runTest {
        plan.value = plan.value.copy(items = listOf(item("a", PlanItemStatus.DONE), item("b", PlanItemStatus.SKIPPED)))
        val vm = StatsViewModel(planRepo, db)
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
        plan.value = plan.value.copy(items = listOf(item("a", PlanItemStatus.PENDING)))
        val vm = StatsViewModel(planRepo, db)
        vm.state.test {
            assertEquals(2, expectMostRecentItem().totalDone)
            plan.value = plan.value.copy(items = listOf(item("a", PlanItemStatus.DONE)))
            val state = expectMostRecentItem()
            assertEquals(3, state.totalDone)
            assertEquals(2, state.activeDays)
            cancelAndIgnoreRemainingEvents()
        }
    }

    @Test fun after_midnight_the_new_days_actions_count_and_yesterday_counts_once() = runTest {
        plan.value = plan.value.copy(items = listOf(item("a", PlanItemStatus.DONE)))
        val vm = StatsViewModel(planRepo, db)
        vm.state.test {
            assertEquals(3, expectMostRecentItem().totalDone)
            // The plan flow logs the 10th, then moves to the 11th.
            logs += DayLog(date = "2026-03-10", done = 1)
            val eleventh = item("b", PlanItemStatus.DONE).copy(planDate = "2026-03-11")
            plan.value = PlanRepository.DayPlan("2026-03-11", listOf(eleventh))
            val state = expectMostRecentItem()
            assertEquals(4, state.totalDone)
            assertEquals(3, state.activeDays)
            assertEquals(listOf("2026-03-10", "2026-03-09", "2026-03-08"), state.logs.map { it.date })
            cancelAndIgnoreRemainingEvents()
        }
    }
}
