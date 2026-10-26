package com.dailypage.v2.domain

import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus

// Totals for the Stats tab. Past days come from the day log, which
// PlanRepository.rollupYesterday fills on the first launch of each day.
// Today is not in the log yet, so its plan items are counted directly.
object StatsSummary {
    data class Totals(val done: Int, val skipped: Int, val postponed: Int, val activeDays: Int)

    fun compute(logs: List<DayLog>, today: String, todayItems: List<PlanItem>): Totals {
        val days = logs.filter { it.date != today } + DayLog(
            date = today,
            done = todayItems.count { it.status == PlanItemStatus.DONE },
            skipped = todayItems.count { it.status == PlanItemStatus.SKIPPED },
            postponed = todayItems.count { it.status == PlanItemStatus.POSTPONED },
        )
        return Totals(
            done = days.sumOf { it.done },
            skipped = days.sumOf { it.skipped },
            postponed = days.sumOf { it.postponed },
            activeDays = days.count { it.done > 0 },
        )
    }
}
