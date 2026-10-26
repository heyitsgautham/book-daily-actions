package com.dailypage.v2.domain

import com.dailypage.v2.data.model.PlanItem
import com.dailypage.v2.data.model.PlanItemStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CarryOverTest {

    private fun item(id: String, status: PlanItemStatus, postponeCount: Int = 0) = PlanItem(
        id = id,
        planDate = "2026-03-09",
        orderIndex = 0,
        action = "Do $id.",
        bookId = "b1",
        page = 1,
        chunkId = "c-$id",
        sourceQuote = "",
        status = status,
        postponeCount = postponeCount,
    )

    private fun ids(): () -> String {
        var n = 0
        return { "new-${++n}" }
    }

    @Test fun postponed_items_come_back_pending_and_carried() {
        val out = CarryOver.fromYesterday(listOf(item("a", PlanItemStatus.POSTPONED, 1)), "2026-03-10", ids())
        assertEquals(1, out.size)
        val carried = out.single()
        assertEquals("new-1", carried.id)
        assertEquals("2026-03-10", carried.planDate)
        assertEquals(PlanItemStatus.PENDING, carried.status)
        assertTrue(carried.carried)
        assertEquals(1, carried.postponeCount)
        assertEquals("c-a", carried.chunkId)
    }

    @Test fun done_skipped_and_pending_items_stay_behind() {
        val yesterday = listOf(
            item("done", PlanItemStatus.DONE),
            item("skipped", PlanItemStatus.SKIPPED),
            item("pending", PlanItemStatus.PENDING),
        )
        assertEquals(emptyList<PlanItem>(), CarryOver.fromYesterday(yesterday, "2026-03-10", ids()))
    }

    @Test fun an_item_put_off_more_than_twice_drops_out() {
        val yesterday = listOf(
            item("second", PlanItemStatus.POSTPONED, CarryOver.MAX_POSTPONES),
            item("third", PlanItemStatus.POSTPONED, CarryOver.MAX_POSTPONES + 1),
        )
        val out = CarryOver.fromYesterday(yesterday, "2026-03-10", ids())
        assertEquals(listOf("c-second"), out.map { it.chunkId })
    }
}
