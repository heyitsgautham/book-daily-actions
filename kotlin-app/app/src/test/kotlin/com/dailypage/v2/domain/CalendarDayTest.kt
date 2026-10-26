package com.dailypage.v2.domain

import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CalendarDayTest {
    private val tenth = LocalDate.of(2026, 3, 10)

    @Test fun emits_the_day_at_once_and_again_only_when_it_changes() = runTest {
        var now = tenth
        val days = mutableListOf<LocalDate>()
        backgroundScope.launch { CalendarDay.changes({ now }, pollMs = 60_000).toList(days) }
        runCurrent()
        assertEquals(listOf(tenth), days)

        advanceTimeBy(5 * 60_000L)
        assertEquals(listOf(tenth), days)

        now = tenth.plusDays(1)
        advanceTimeBy(60_001)
        assertEquals(listOf(tenth, tenth.plusDays(1)), days)
    }

    @Test fun follows_the_clock_backwards_too() = runTest {
        var now = tenth
        val days = mutableListOf<LocalDate>()
        backgroundScope.launch { CalendarDay.changes({ now }, pollMs = 1_000).toList(days) }
        runCurrent()
        now = tenth.minusDays(1)
        advanceTimeBy(1_001)
        assertEquals(listOf(tenth, tenth.minusDays(1)), days)
    }
}
