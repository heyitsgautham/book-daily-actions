package com.dailypage.v2.data.model

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "books")
data class Book(
    @PrimaryKey val id: String,
    val title: String,
    val author: String,
    val pages: Int,
    @ColumnInfo(name = "cover_url") val coverUrl: String? = null,
    @ColumnInfo(name = "indexed") val indexed: Boolean = false,
    @ColumnInfo(name = "seed_slug") val seedSlug: String? = null,
    @ColumnInfo(name = "added_at") val addedAt: Long = System.currentTimeMillis(),
    @ColumnInfo(name = "chunk_count") val chunkCount: Int = 0,
)

@Entity(
    tableName = "chunks",
    foreignKeys = [
        ForeignKey(
            entity = Book::class,
            parentColumns = ["id"],
            childColumns = ["book_id"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index("book_id")],
)
data class Chunk(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "book_id") val bookId: String,
    val text: String,
    val page: Int,
    /** Embedding as raw bytes (FloatArray packed little-endian). */
    val embedding: ByteArray,
) {
    override fun equals(other: Any?): Boolean = other is Chunk && other.id == id
    override fun hashCode(): Int = id.hashCode()
}

@Entity(tableName = "plans")
data class PlanEntity(
    @PrimaryKey val date: String,            // ISO yyyy-MM-dd
    val transcript: String,
)

@Entity(
    tableName = "plan_items",
    foreignKeys = [
        ForeignKey(
            entity = PlanEntity::class,
            parentColumns = ["date"],
            childColumns = ["plan_date"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index("plan_date")],
)
data class PlanItem(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "plan_date") val planDate: String,
    @ColumnInfo(name = "order_index") val orderIndex: Int,
    val action: String,
    @ColumnInfo(name = "book_id") val bookId: String,
    val page: Int,
    @ColumnInfo(name = "chunk_id") val chunkId: String,
    @ColumnInfo(name = "source_quote") val sourceQuote: String,
    val status: PlanItemStatus = PlanItemStatus.PENDING,
    val carried: Boolean = false,
    @ColumnInfo(name = "postpone_count") val postponeCount: Int = 0,
)

enum class PlanItemStatus { PENDING, DONE, SKIPPED, POSTPONED }

@Entity(tableName = "routines")
data class Routine(
    @PrimaryKey val date: String,
    val transcript: String,
)

@Entity(tableName = "day_log")
data class DayLog(
    @PrimaryKey val date: String,
    val done: Int = 0,
    val skipped: Int = 0,
    val postponed: Int = 0,
)
