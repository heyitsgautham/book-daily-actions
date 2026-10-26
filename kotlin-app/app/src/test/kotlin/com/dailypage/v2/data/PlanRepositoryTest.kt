package com.dailypage.v2.data

import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.db.DayLogDao
import com.dailypage.v2.data.db.PlanDao
import com.dailypage.v2.data.db.RoutineDao
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.rag.GeminiClient
import com.dailypage.v2.rag.PlanGenerator
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.LocalDate

// Drives PlanRepository.generate the way TodayViewModel does, over fake DAOs,
// to check which items a new day's plan starts with.
class PlanRepositoryTest {

    private val today = LocalDate.of(2026, 3, 10)
    private val planDao = mockk<PlanDao>(relaxed = true)
    private val routineDao = mockk<RoutineDao>(relaxed = true)
    private val dayLogDao = mockk<DayLogDao>(relaxed = true)
    private val db = mockk<DailyPageDb>()
    private val generator = mockk<PlanGenerator>()
    private val saved = slot<List<PlanItem>>()

    private fun item(id: String, date: String, status: PlanItemStatus, carried: Boolean = false, postpones: Int = 0) =
        PlanItem(
            id = id,
            planDate = date,
            orderIndex = 0,
            action = "Do $id.",
            bookId = "b1",
            page = 1,
            chunkId = "c-$id",
            sourceQuote = "",
            status = status,
            carried = carried,
            postponeCount = postpones,
        )

    @Before fun setUp() {
        every { db.planDao() } returns planDao
        every { db.routineDao() } returns routineDao
        every { db.dayLogDao() } returns dayLogDao
        coEvery { planDao.replacePlan(any(), capture(saved)) } returns Unit
    }

    private fun repo() = PlanRepository(db, generator, clock = { today })

    @Test fun first_plan_of_the_day_brings_back_what_was_postponed_yesterday() = runTest {
        coEvery { planDao.itemsForDateOnce("2026-03-10") } returns emptyList()
        coEvery { planDao.itemsForDateOnce("2026-03-09") } returns listOf(
            item("put-off", "2026-03-09", PlanItemStatus.POSTPONED, postpones = 1),
            item("finished", "2026-03-09", PlanItemStatus.DONE),
        )

        val r = repo().generate(transcript = "", actionsPerDay = 1)

        assertTrue(r is GeminiClient.Result.Ok)
        val items = saved.captured
        assertEquals(listOf("c-put-off"), items.map { it.chunkId })
        assertEquals("2026-03-10", items.single().planDate)
        assertEquals(PlanItemStatus.PENDING, items.single().status)
        assertTrue(items.single().carried)
        // Filling the day from carried items alone needs no Gemini call.
        coVerify(exactly = 0) { generator.build(any(), any(), any(), any(), any(), any()) }
    }

    @Test fun regenerating_keeps_todays_carried_items_and_drops_todays_postponements() = runTest {
        coEvery { planDao.itemsForDateOnce("2026-03-10") } returns listOf(
            item("carried", "2026-03-10", PlanItemStatus.DONE, carried = true, postpones = 1),
            item("fresh-but-postponed", "2026-03-10", PlanItemStatus.POSTPONED, postpones = 1),
        )

        repo().generate(transcript = "", actionsPerDay = 1)

        val items = saved.captured
        assertEquals(listOf("carried"), items.map { it.id })
        assertEquals(PlanItemStatus.DONE, items.single().status)
        coVerify(exactly = 0) { planDao.itemsForDateOnce("2026-03-09") }
    }

    @Test fun rollup_logs_the_day_before_the_injected_clock() = runTest {
        coEvery { planDao.itemsForDateOnce("2026-03-09") } returns listOf(
            item("a", "2026-03-09", PlanItemStatus.DONE),
            item("b", "2026-03-09", PlanItemStatus.POSTPONED, postpones = 1),
        )
        repo().rollupYesterday()
        coVerify {
            dayLogDao.upsert(com.dailypage.v2.data.model.DayLog("2026-03-09", done = 1, skipped = 0, postponed = 1))
        }
    }
}
