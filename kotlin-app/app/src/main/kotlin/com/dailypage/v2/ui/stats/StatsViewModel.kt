package com.dailypage.v2.ui.stats

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.domain.StatsSummary
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import java.time.LocalDate

data class StatsUiState(
    val totalDone: Int = 0,
    val totalSkipped: Int = 0,
    val totalPostponed: Int = 0,
    val activeDays: Int = 0,
    val logs: List<DayLog> = emptyList(),
)

class StatsViewModel(
    private val db: DailyPageDb,
    private val clock: () -> LocalDate = { LocalDate.now() },
) : ViewModel() {
    private val today = clock().toString()

    // Follows today's plan, so marking an action done updates the totals.
    val state: StateFlow<StatsUiState> = db.planDao().itemsForDate(today)
        .map { todayItems ->
            val logs = db.dayLogDao().all()
            val totals = StatsSummary.compute(logs, today, todayItems)
            StatsUiState(
                totalDone = totals.done,
                totalSkipped = totals.skipped,
                totalPostponed = totals.postponed,
                activeDays = totals.activeDays,
                logs = logs.sortedByDescending { it.date },
            )
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StatsUiState())
}
