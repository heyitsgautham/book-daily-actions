package com.dailypage.v2.ui.stats

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.domain.StatsSummary
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class StatsUiState(
    val totalDone: Int = 0,
    val totalSkipped: Int = 0,
    val totalPostponed: Int = 0,
    val activeDays: Int = 0,
    val logs: List<DayLog> = emptyList()
)

class StatsViewModel(private val planRepo: PlanRepository, private val db: DailyPageDb) : ViewModel() {
    // Follows today's plan, so marking an action done updates the totals, and
    // the calendar day, so a Stats tab left open past midnight counts the new
    // day. The plan flow logs the old day before it moves on.
    val state: StateFlow<StatsUiState> = planRepo.todayPlan()
        .map { plan ->
            val logs = db.dayLogDao().all()
            val totals = StatsSummary.compute(logs, plan.date, plan.items)
            StatsUiState(
                totalDone = totals.done,
                totalSkipped = totals.skipped,
                totalPostponed = totals.postponed,
                activeDays = totals.activeDays,
                logs = logs.sortedByDescending { it.date }
            )
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StatsUiState())
}
