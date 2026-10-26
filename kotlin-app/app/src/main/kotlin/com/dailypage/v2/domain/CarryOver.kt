package com.dailypage.v2.domain

import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import java.util.UUID

// "Postpone" moves an action to tomorrow. When tomorrow's plan is built, the
// items postponed the day before come back as pending, marked carried.
// An action can be put off at most MAX_POSTPONES times in a row; after that
// it drops out instead of following the user around forever.
object CarryOver {
    const val MAX_POSTPONES = 2

    fun fromYesterday(
        yesterday: List<PlanItem>,
        today: String,
        newId: () -> String = { UUID.randomUUID().toString() },
    ): List<PlanItem> = yesterday
        .filter { it.status == PlanItemStatus.POSTPONED && it.postponeCount <= MAX_POSTPONES }
        // A fresh id keeps yesterday's row, and so yesterday's day log, intact.
        .map { it.copy(id = newId(), planDate = today, status = PlanItemStatus.PENDING, carried = true) }
}
