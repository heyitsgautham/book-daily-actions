package com.dailypage.v2.domain

import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StreakTest {
    private val today = LocalDate.parse("2026-05-20")

    private fun log(date: LocalDate, done: Int) = DayLog(date.toString(), done = done)

    private fun item(status: PlanItemStatus) = PlanItem(
        id = "i", planDate = today.toString(), orderIndex = 0,
        action = "x", bookId = "b", page = 1, chunkId = "c", sourceQuote = "",
        status = status
    )

    @Test fun empty_history_with_pending_today_is_zero() {
        val r = Streak.compute(today, emptyList(), listOf(item(PlanItemStatus.PENDING)))
        assertEquals(0, r.days)
        assertFalse(r.graceUsed)
    }

    @Test fun done_today_only_counts_one_day() {
        val r = Streak.compute(today, emptyList(), listOf(item(PlanItemStatus.DONE)))
        assertEquals(1, r.days)
    }

    @Test fun two_consecutive_days_done_counts_two() {
        val logs = listOf(log(today.minusDays(1), 1))
        val r = Streak.compute(today, logs, listOf(item(PlanItemStatus.DONE)))
        assertEquals(2, r.days)
    }

    @Test fun one_missed_day_uses_grace_streak_continues() {
        val logs = listOf(
            log(today.minusDays(1), 1), // yesterday done
            // 2 days ago: missing
            log(today.minusDays(3), 1),
            log(today.minusDays(4), 1)
        )
        val r = Streak.compute(today, logs, listOf(item(PlanItemStatus.DONE)))
        assertEquals(4, r.days)
        assertTrue(r.graceUsed)
    }

    @Test fun two_consecutive_misses_end_streak() {
        val logs = listOf(
            log(today.minusDays(1), 1),
            // miss 2 + 3
            log(today.minusDays(4), 1)
        )
        val r = Streak.compute(today, logs, listOf(item(PlanItemStatus.DONE)))
        // today + yesterday, then two misses: nothing was bridged, so no grace.
        assertEquals(2, r.days)
        assertFalse(r.graceUsed)
    }

    @Test fun a_streak_that_simply_starts_today_used_no_grace() {
        val r = Streak.compute(today, emptyList(), listOf(item(PlanItemStatus.DONE)))
        assertEquals(1, r.days)
        assertFalse(r.graceUsed)
    }

    @Test fun only_one_miss_is_forgiven() {
        val logs = listOf(
            log(today.minusDays(1), 1),
            // miss -2, bridged
            log(today.minusDays(3), 1),
            // miss -4, not bridged
            log(today.minusDays(5), 1)
        )
        val r = Streak.compute(today, logs, listOf(item(PlanItemStatus.DONE)))
        assertEquals(3, r.days)
        assertTrue(r.graceUsed)
    }
}
