package com.dailypage.v2.ui.today

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.SettingsRepository
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.domain.Streak
import com.dailypage.v2.rag.GeminiClient
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class TodayUiState(
    val items: List<PlanItem> = emptyList(),
    val booksById: Map<String, Book> = emptyMap(),
    val transcript: String = "",
    val streak: Int = 0,
    val graceUsed: Boolean = false,
    val generating: Boolean = false,
    val error: String? = null,
    val toast: String? = null,
    val hasIndexedBooks: Boolean = false,
    val actionsPerDay: Int = 5
)

class TodayViewModel(private val planRepo: PlanRepository, private val settings: SettingsRepository, private val db: DailyPageDb) :
    ViewModel() {

    private val _generating = MutableStateFlow(false)
    private val _error = MutableStateFlow<String?>(null)
    private val _toast = MutableStateFlow<String?>(null)
    private val _transcript = MutableStateFlow("")

    val state: StateFlow<TodayUiState> = combine(
        planRepo.todayItems(),
        settings.settings,
        db.bookDao().all(),
        _generating,
        _error
    ) { items, set, books, gen, err ->
        val logs = db.dayLogDao().all()
        val streak = Streak.compute(LocalDate.now(), logs, items)
        TodayUiState(
            items = items,
            booksById = books.associateBy { it.id },
            transcript = _transcript.value,
            streak = streak.days,
            graceUsed = streak.graceUsed,
            generating = gen,
            error = err,
            toast = _toast.value,
            hasIndexedBooks = books.any { it.indexed },
            actionsPerDay = set.actionsPerDay
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TodayUiState())

    fun submitTranscript(transcript: String) {
        _transcript.value = transcript
        viewModelScope.launch {
            _generating.value = true
            _error.value = null
            val set = settings.settings.first()
            val r = planRepo.generate(transcript, set.actionsPerDay)
            _generating.value = false
            when (r) {
                is GeminiClient.Result.Err -> _error.value = r.message
                is GeminiClient.Result.Ok -> _toast.value = "Today's plan ready."
            }
        }
    }

    fun markStatus(item: PlanItem, status: PlanItemStatus) = viewModelScope.launch {
        planRepo.setStatus(item, status)
        _toast.value = when (status) {
            PlanItemStatus.DONE -> "Done."
            PlanItemStatus.SKIPPED -> "Skipped."
            PlanItemStatus.POSTPONED -> "Moved to tomorrow."
            else -> null
        }
    }

    fun regenerate(item: PlanItem) = viewModelScope.launch {
        _generating.value = true
        val r = planRepo.regenItem(item, _transcript.value)
        _generating.value = false
        when (r) {
            is GeminiClient.Result.Err -> _error.value = r.message
            is GeminiClient.Result.Ok -> _toast.value = "Swapped for a fresh one."
        }
    }

    fun clearToast() {
        _toast.value = null
    }
    fun clearError() {
        _error.value = null
    }
}
