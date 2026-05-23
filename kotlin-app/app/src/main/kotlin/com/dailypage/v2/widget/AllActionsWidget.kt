package com.dailypage.v2.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.unit.ColorProvider
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.state.GlanceStateDefinition
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import androidx.compose.ui.graphics.Color as ComposeColor
import com.dailypage.v2.data.PlanRepository
import com.dailypage.v2.data.db.DailyPageDb
import com.dailypage.v2.data.model.PlanItemStatus
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import java.time.LocalDate

// Glance-based widget paging through today's actions one at a time.
// Page index lives in widget Preferences state. Prev/next + tick =
// ActionCallback's that update state, mutate Room, then call updateAll.

class AllActionsWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val today = LocalDate.now().toString()
        val db = DailyPageDb.get(context)
        val items = db.planDao().itemsForDateOnce(today)
        val books = db.bookDao().all()

        provideContent {
            GlanceTheme {
                val prefs = currentState<androidx.datastore.preferences.core.Preferences>()
                val pageIdx = (prefs[PageKey] ?: 0).coerceIn(0, (items.size - 1).coerceAtLeast(0))
                WidgetBody(items, pageIdx, today)
            }
        }
    }

    companion object {
        val PageKey = intPreferencesKey("page_idx")

        suspend fun refresh(context: Context) {
            AllActionsWidget().updateAll(context)
        }
    }
}

class AllActionsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = AllActionsWidget()
}

@Composable
private fun WidgetBody(
    items: List<com.dailypage.v2.data.model.PlanItem>,
    pageIdx: Int,
    today: String,
) {
    val paper = ComposeColor(0xFFF5EFE3)
    val ink = ComposeColor(0xFF14110E)
    val inkSoft = ComposeColor(0xFF6B6258)
    val amber = ComposeColor(0xFFC8551E)
    val moss = ComposeColor(0xFF5B6A3A)
    val rule = ComposeColor(0xFFE3DAC8)

    if (items.isEmpty()) {
        Box(
            modifier = GlanceModifier
                .fillMaxSize()
                .background(ColorProvider(paper))
                .cornerRadius(16.dp)
                .padding(18.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                "Open DailyPage to curate today.",
                style = TextStyle(color = ColorProvider(ink), fontSize = 13.sp),
            )
        }
        return
    }

    val item = items[pageIdx.coerceIn(0, items.lastIndex)]
    val done = item.status == PlanItemStatus.DONE
    val total = items.size

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(ColorProvider(paper))
            .cornerRadius(16.dp)
            .padding(18.dp),
    ) {
        Text(
            "TODAY · ${pageIdx + 1} / $total" + if (done) " · DONE" else "",
            style = TextStyle(color = ColorProvider(amber), fontSize = 10.sp, fontWeight = FontWeight.Bold),
        )
        Spacer(GlanceModifier.height(8.dp))
        Text(
            item.action,
            style = TextStyle(
                color = ColorProvider(if (done) inkSoft else ink),
                fontSize = 15.sp,
                textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None,
            ),
            maxLines = 5,
        )
        Spacer(GlanceModifier.defaultWeight())
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ArrowButton("◀", inkSoft) { actionRunCallback<PrevPageAction>() }
            Spacer(GlanceModifier.width(8.dp))
            ArrowButton("▶", inkSoft) { actionRunCallback<NextPageAction>() }
            Spacer(GlanceModifier.defaultWeight())
            TickButton(
                done = done,
                color = if (done) moss else rule,
                ringColor = if (done) moss else inkSoft,
                onAction = actionRunCallback<ToggleDoneAction>(actionParametersOf(ItemIdKey to item.id)),
            )
        }
    }
}

@Composable
private fun ArrowButton(label: String, color: ComposeColor, onAction: () -> androidx.glance.action.Action) {
    Box(
        modifier = GlanceModifier
            .size(36.dp)
            .clickable(onAction()),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, style = TextStyle(color = ColorProvider(color), fontSize = 18.sp))
    }
}

@Composable
private fun TickButton(
    done: Boolean,
    color: ComposeColor,
    ringColor: ComposeColor,
    onAction: androidx.glance.action.Action,
) {
    val fill = if (done) color else ComposeColor(0x00000000)
    Box(
        modifier = GlanceModifier
            .size(36.dp)
            .background(ColorProvider(fill))
            .cornerRadius(18.dp)
            .clickable(onAction),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            if (done) "✓" else "○",
            style = TextStyle(
                color = ColorProvider(if (done) ComposeColor(0xFFF5EFE3) else ringColor),
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            ),
        )
    }
}

// --- Actions

val ItemIdKey = ActionParameters.Key<String>("itemId")

class PrevPageAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val db = DailyPageDb.get(context)
        val total = db.planDao().itemsForDateOnce(LocalDate.now().toString()).size.coerceAtLeast(1)
        updateAppWidgetState(context, glanceId) { prefs ->
            val cur = prefs[AllActionsWidget.PageKey] ?: 0
            prefs[AllActionsWidget.PageKey] = ((cur - 1) + total) % total
        }
        AllActionsWidget().update(context, glanceId)
    }
}

class NextPageAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val db = DailyPageDb.get(context)
        val total = db.planDao().itemsForDateOnce(LocalDate.now().toString()).size.coerceAtLeast(1)
        updateAppWidgetState(context, glanceId) { prefs ->
            val cur = prefs[AllActionsWidget.PageKey] ?: 0
            prefs[AllActionsWidget.PageKey] = (cur + 1) % total
        }
        AllActionsWidget().update(context, glanceId)
    }
}

class ToggleDoneAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[ItemIdKey] ?: return
        val db = DailyPageDb.get(context)
        val items = db.planDao().itemsForDateOnce(LocalDate.now().toString())
        val item = items.firstOrNull { it.id == id } ?: return
        val next = if (item.status == PlanItemStatus.DONE) PlanItemStatus.PENDING else PlanItemStatus.DONE
        db.planDao().updateItem(item.copy(status = next))
        AllActionsWidget().update(context, glanceId)
    }
}
