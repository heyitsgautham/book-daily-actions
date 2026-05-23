package com.dailypage.v2.notifications

import org.junit.Assert.assertEquals
import org.junit.Test

class MorningReminderTest {

    @Test fun parseTime_default_seven_am() {
        assertEquals(7 to 0, MorningReminder.parseTime("07:00"))
    }

    @Test fun parseTime_normal_value() {
        assertEquals(14 to 30, MorningReminder.parseTime("14:30"))
    }

    @Test fun parseTime_invalid_returns_default_seven() {
        assertEquals(7 to 0, MorningReminder.parseTime("garbage"))
    }

    @Test fun parseTime_out_of_range_clamps() {
        assertEquals(23 to 59, MorningReminder.parseTime("99:99"))
    }

    @Test fun parseTime_empty_string_returns_default() {
        assertEquals(7 to 0, MorningReminder.parseTime(""))
    }
}
