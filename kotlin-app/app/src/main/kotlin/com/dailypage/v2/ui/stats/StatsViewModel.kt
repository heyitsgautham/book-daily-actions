package com.dailypage.v2.ui.stats

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.DayLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class StatsUiState(
    val totalDone: Int = 0,
    val totalSkipped: Int = 0,
    val totalPostponed: Int = 0,
    val activeDays: Int = 0,
    val logs: List<DayLog> = emptyList(),
)

class StatsViewModel(private val db: DailyPageDb) : ViewModel() {
    private val _state = MutableStateFlow(StatsUiState())
    val state: StateFlow<StatsUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val logs = db.dayLogDao().all()
            _state.value = StatsUiState(
                totalDone = logs.sumOf { it.done },
                totalSkipped = logs.sumOf { it.skipped },
                totalPostponed = logs.sumOf { it.postponed },
                activeDays = logs.count { it.done > 0 },
                logs = logs.sortedByDescending { it.date },
            )
        }
    }
}
