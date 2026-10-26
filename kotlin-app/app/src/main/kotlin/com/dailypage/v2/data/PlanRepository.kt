package com.dailypage.v2.data

import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.PlanEntity
import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import com.dailypage.v2.data.model.Routine
import com.dailypage.v2.domain.CarryOver
import com.dailypage.v2.rag.GeminiClient
import com.dailypage.v2.rag.PlanGenerator
import kotlinx.coroutines.flow.Flow
import java.time.LocalDate

class PlanRepository(
    private val db: DailyPageDb,
    private val generator: PlanGenerator,
    private val clock: () -> LocalDate = { LocalDate.now() },
) {
    fun todayItems(): Flow<List<PlanItem>> = db.planDao().itemsForDate(today())

    suspend fun loadOrEmpty(date: String): List<PlanItem> = db.planDao().itemsForDateOnce(date)

    suspend fun setStatus(item: PlanItem, status: PlanItemStatus) {
        val updated = item.copy(
            status = status,
            postponeCount = if (status == PlanItemStatus.POSTPONED) item.postponeCount + 1 else item.postponeCount,
        )
        db.planDao().updateItem(updated)
    }

    suspend fun rollupYesterday(yesterday: String = clock().minusDays(1).toString()) {
        val items = db.planDao().itemsForDateOnce(yesterday)
        if (items.isEmpty()) return
        val log = com.dailypage.v2.data.model.DayLog(
            date = yesterday,
            done = items.count { it.status == PlanItemStatus.DONE },
            skipped = items.count { it.status == PlanItemStatus.SKIPPED },
            postponed = items.count { it.status == PlanItemStatus.POSTPONED },
        )
        db.dayLogDao().upsert(log)
    }

    /** Generate today's plan via the LLM, persisting it on success. */
    suspend fun generate(
        transcript: String,
        actionsPerDay: Int,
        scopeBookIds: List<String>? = null,
    ): GeminiClient.Result<List<PlanItem>> {
        val date = today()
        // A first plan for the day picks up what was postponed yesterday. A
        // regenerated plan keeps the carried items it already has, with any
        // status the user gave them since.
        val existing = db.planDao().itemsForDateOnce(date)
        val carried = if (existing.isNotEmpty()) {
            existing.filter { it.carried }
        } else {
            CarryOver.fromYesterday(db.planDao().itemsForDateOnce(clock().minusDays(1).toString()), date)
        }
        val remaining = actionsPerDay - carried.size
        if (remaining <= 0) {
            val items = (carried).take(actionsPerDay).mapIndexed { i, it -> it.copy(orderIndex = i, planDate = date) }
            db.planDao().replacePlan(PlanEntity(date, transcript), items)
            db.routineDao().upsert(Routine(date, transcript))
            return GeminiClient.Result.Ok(items)
        }
        val books = db.bookDao().indexed()
        val bookIds = scopeBookIds ?: books.map { it.id }
        if (bookIds.isEmpty()) {
            return GeminiClient.Result.Err(
                GeminiClient.ErrorCode.EMPTY,
                "Add a book first — onboarding seeds, or import a PDF.",
            )
        }
        val chunks = db.chunkDao().byBooks(bookIds)
        val excluded = carried.map { it.chunkId }.toSet()
        return when (val r = generator.build(date, transcript, chunks, bookIds, remaining, excluded)) {
            is GeminiClient.Result.Ok -> {
                val merged = (carried + r.value).mapIndexed { i, it -> it.copy(orderIndex = i, planDate = date) }
                db.planDao().replacePlan(PlanEntity(date, transcript), merged)
                db.routineDao().upsert(Routine(date, transcript))
                GeminiClient.Result.Ok(merged)
            }
            is GeminiClient.Result.Err -> r
        }
    }

    suspend fun regenItem(item: PlanItem, transcript: String): GeminiClient.Result<PlanItem> {
        val books = db.bookDao().indexed()
        val bookIds = books.map { it.id }
        val chunks = db.chunkDao().byBooks(bookIds)
        val current = db.planDao().itemsForDateOnce(item.planDate)
        val excludeIds = current.map { it.chunkId }.toSet()
        val date = item.planDate
        return when (val r = generator.build(date, transcript, chunks, bookIds, 1, excludeIds)) {
            is GeminiClient.Result.Ok -> {
                val fresh = r.value.firstOrNull()
                    ?: return GeminiClient.Result.Err(GeminiClient.ErrorCode.EMPTY, "Regen returned no item.")
                val replaced = fresh.copy(id = item.id, orderIndex = item.orderIndex, planDate = item.planDate)
                db.planDao().updateItem(replaced)
                GeminiClient.Result.Ok(replaced)
            }
            is GeminiClient.Result.Err -> r
        }
    }

    private fun today(): String = clock().toString()
}
