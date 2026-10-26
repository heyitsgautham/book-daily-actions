package com.dailypage.v2.data.db

import androidx.room.TypeConverter
import com.dailypage.v2.data.model.PlanItemStatus

class Converters {
    @TypeConverter fun fromStatus(s: PlanItemStatus): String = s.name

    @TypeConverter fun toStatus(s: String): PlanItemStatus = PlanItemStatus.valueOf(s)
}
