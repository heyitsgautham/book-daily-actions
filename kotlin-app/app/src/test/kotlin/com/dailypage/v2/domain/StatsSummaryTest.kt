package com.dailypage.v2.domain

import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class StatsSummaryTest {

    private fun item(status: PlanItemStatus) = PlanItem(
        id = status.name + System.nanoTime(),
        planDate = "2026-03-10",
        orderIndex = 0,
        action = "Do it.",
        bookId = "b1",
        page = 1,
        chunkId = "c",
        sourceQuote = "",
        status = status,
    )

    private val pastLogs = listOf(
        DayLog("2026-03-08", done = 2, skipped = 1, postponed = 0),
        DayLog("2026-03-09", done = 0, skipped = 2, postponed = 1),
    )

    @Test fun todays_progress_counts_before_it_is_rolled_up() {
        val today = listOf(item(PlanItemStatus.DONE), item(PlanItemStatus.DONE), item(PlanItemStatus.PENDING))
        val totals = StatsSummary.compute(pastLogs, "2026-03-10", today)
        assertEquals(StatsSummary.Totals(done = 4, skipped = 3, postponed = 1, activeDays = 2), totals)
    }

    @Test fun a_logged_entry_for_today_is_not_counted_twice() {
        val logs = pastLogs + DayLog("2026-03-10", done = 1)
        val totals = StatsSummary.compute(logs, "2026-03-10", listOf(item(PlanItemStatus.DONE)))
        assertEquals(3, totals.done)
        assertEquals(2, totals.activeDays)
    }

    @Test fun no_plan_today_leaves_the_log_totals() {
        val totals = StatsSummary.compute(pastLogs, "2026-03-10", emptyList())
        assertEquals(StatsSummary.Totals(done = 2, skipped = 3, postponed = 1, activeDays = 1), totals)
    }
}
