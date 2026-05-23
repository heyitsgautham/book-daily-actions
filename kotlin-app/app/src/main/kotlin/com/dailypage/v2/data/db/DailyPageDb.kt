package com.dailypage.v2.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.data.model.Chunk
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanEntity
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.Routine

@Database(
    entities = [Book::class, Chunk::class, PlanEntity::class, PlanItem::class, Routine::class, DayLog::class],
    version = 1,
    exportSchema = false,
)
@TypeConverters(Converters::class)
abstract class DailyPageDb : RoomDatabase() {
    abstract fun bookDao(): BookDao
    abstract fun chunkDao(): ChunkDao
    abstract fun planDao(): PlanDao
    abstract fun routineDao(): RoutineDao
    abstract fun dayLogDao(): DayLogDao

    companion object {
        @Volatile private var INSTANCE: DailyPageDb? = null

        fun get(ctx: Context): DailyPageDb = INSTANCE ?: synchronized(this) {
            INSTANCE ?: Room.databaseBuilder(ctx.applicationContext, DailyPageDb::class.java, "dailypage.db")
                .fallbackToDestructiveMigration()
                .build()
                .also { INSTANCE = it }
        }
    }
}
