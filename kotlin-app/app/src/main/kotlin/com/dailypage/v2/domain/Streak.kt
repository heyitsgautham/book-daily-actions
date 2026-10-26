package com.dailypage.v2.domain

import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import java.time.LocalDate

// Streak counts contiguous days with at least one done action.
// One "grace day" is allowed — a missed day breaks streak only when there
// is already a grace inside the current run.

object Streak {
    data class Result(val days: Int, val graceUsed: Boolean)

    fun compute(today: LocalDate, logs: List<DayLog>, todayItems: List<PlanItem>): Result {
        val byDate = logs.associateBy { it.date }
        val todayHasDone = todayItems.any { it.status == PlanItemStatus.DONE }
        var date = today
        var streak = 0
        var grace = false
        // A skipped-over miss only counts as grace once an earlier done day
        // shows the streak really continued past it.
        var pendingGrace = false
        while (true) {
            val key = date.toString()
            val isToday = date == today
            val done = if (isToday) todayHasDone else (byDate[key]?.done ?: 0) > 0
            if (done) {
                streak++
                if (pendingGrace) {
                    grace = true
                    pendingGrace = false
                }
                date = date.minusDays(1)
                continue
            }
            if (isToday) {
                // Today not yet done — streak is yesterday-anchored.
                date = date.minusDays(1)
                continue
            }
            // Grace only kicks in after at least one day of streak earned.
            if (streak > 0 && !grace && !pendingGrace) {
                pendingGrace = true
                date = date.minusDays(1)
                continue
            }
            break
        }
        return Result(streak, grace)
    }
}
