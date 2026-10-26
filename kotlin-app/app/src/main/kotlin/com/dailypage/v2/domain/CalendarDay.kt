package com.dailypage.v2.domain

import java.time.LocalDate
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow

// The calendar day as a flow, so a screen left open past midnight moves to
// the new day instead of showing yesterday until the app restarts.
object CalendarDay {
    // Reading the clock once a minute also follows a change of time zone or
    // a manual clock change, which a timer set for midnight would miss.
    const val POLL_MS = 60_000L

    fun changes(clock: () -> LocalDate, pollMs: Long = POLL_MS): Flow<LocalDate> = flow {
        while (true) {
            emit(clock())
            delay(pollMs)
        }
    }.distinctUntilChanged()
}
