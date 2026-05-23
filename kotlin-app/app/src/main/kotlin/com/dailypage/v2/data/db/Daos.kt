package com.dailypage.v2.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.dailypage.v2.data.model.Book
import com.dailypage.v2.data.model.Chunk
import com.dailypage.v2.data.model.DayLog
import com.dailypage.v2.data.model.PlanEntity
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.data.model.Routine
import kotlinx.coroutines.flow.Flow

@Dao
interface BookDao {
    @Query("SELECT * FROM books ORDER BY added_at DESC")
    fun all(): Flow<List<Book>>

    @Query("SELECT * FROM books WHERE id = :id")
    suspend fun byId(id: String): Book?

    @Query("SELECT * FROM books WHERE indexed = 1")
    suspend fun indexed(): List<Book>

    @Query("SELECT seed_slug FROM books WHERE seed_slug IS NOT NULL")
    suspend fun seedSlugs(): List<String>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(book: Book)

    @Update
    suspend fun update(book: Book)

    @Query("DELETE FROM books WHERE id = :id")
    suspend fun delete(id: String)
}

@Dao
interface ChunkDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(chunks: List<Chunk>)

    @Query("SELECT * FROM chunks WHERE book_id IN (:bookIds)")
    suspend fun byBooks(bookIds: List<String>): List<Chunk>

    @Query("SELECT * FROM chunks WHERE book_id = :bookId")
    suspend fun byBook(bookId: String): List<Chunk>

    @Query("SELECT COUNT(*) FROM chunks WHERE book_id = :bookId")
    suspend fun countForBook(bookId: String): Int

    @Query("DELETE FROM chunks WHERE book_id = :bookId")
    suspend fun deleteByBook(bookId: String)
}

@Dao
interface PlanDao {
    @Query("SELECT * FROM plans WHERE date = :date")
    suspend fun byDate(date: String): PlanEntity?

    @Query("SELECT * FROM plans ORDER BY date DESC LIMIT 1")
    suspend fun latest(): PlanEntity?

    @Query("SELECT * FROM plan_items WHERE plan_date = :date ORDER BY order_index")
    fun itemsForDate(date: String): Flow<List<PlanItem>>

    @Query("SELECT * FROM plan_items WHERE plan_date = :date ORDER BY order_index")
    suspend fun itemsForDateOnce(date: String): List<PlanItem>

    @Query("SELECT * FROM plan_items WHERE plan_date = :date AND status = :status ORDER BY order_index")
    suspend fun itemsByStatus(date: String, status: PlanItemStatus): List<PlanItem>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPlan(plan: PlanEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertItems(items: List<PlanItem>)

    @Update
    suspend fun updateItem(item: PlanItem)

    @Query("DELETE FROM plans WHERE date = :date")
    suspend fun deletePlan(date: String)

    @Transaction
    suspend fun replacePlan(plan: PlanEntity, items: List<PlanItem>) {
        deletePlan(plan.date)
        upsertPlan(plan)
        upsertItems(items)
    }
}

@Dao
interface RoutineDao {
    @Query("SELECT * FROM routines WHERE date = :date")
    suspend fun byDate(date: String): Routine?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(routine: Routine)

    @Query("DELETE FROM routines WHERE date = :date")
    suspend fun delete(date: String)
}

@Dao
interface DayLogDao {
    @Query("SELECT * FROM day_log")
    suspend fun all(): List<DayLog>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(log: DayLog)
}
