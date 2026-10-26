package com.dailypage.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

// Backing adapter for the AdapterViewFlipper. One RemoteViews per plan item.
// Done shows a filled tick; pending shows an outline tick. Postponed/skipped
// just mute. Prev/next arrows are baked into each card and dispatch through
// the shared WidgetActionReceiver template — they call showNext/showPrevious
// on the flipper, scoped to this widget id.
public class AllActionsRemoteViewsService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        int widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        return new Factory(getApplicationContext(), widgetId);
    }

    private static class Factory implements RemoteViewsService.RemoteViewsFactory {
        private final Context ctx;
        private final int widgetId;
        private JSONArray items = new JSONArray();

        Factory(Context ctx, int widgetId) {
            this.ctx = ctx;
            this.widgetId = widgetId;
        }

        @Override public void onCreate() {}
        @Override public void onDestroy() {}

        @Override
        public void onDataSetChanged() {
            SharedPreferences sp = ctx.getSharedPreferences(AllActionsWidgetProvider.PREFS, Context.MODE_PRIVATE);
            String raw = sp.getString("plan_items", "[]");
            try { items = new JSONArray(raw); } catch (Exception e) { items = new JSONArray(); }
        }

        @Override
        public int getCount() { return items.length(); }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_all_actions_card);
            JSONObject it = items.optJSONObject(position);
            if (it == null) return rv;
            String id = it.optString("id", "");
            String action = it.optString("action", "");
            String book = it.optString("book", "");
            String status = it.optString("status", "pending");
            boolean done = status.equals("done");
            int total = items.length();

            String tag = !status.equals("pending") && !done
                ? " · " + status.toUpperCase()
                : "";
            rv.setTextViewText(R.id.card_eyebrow, "TODAY · " + (position + 1) + " / " + total + tag);
            rv.setTextViewText(R.id.card_action, action);
            rv.setTextViewText(R.id.card_book, book);

            // Visual state per status.
            if (done) {
                rv.setTextColor(R.id.card_action, Color.parseColor("#8A8378"));
                rv.setInt(R.id.card_action, "setPaintFlags",
                    Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG);
                rv.setInt(R.id.card_done_bg, "setBackgroundResource", R.drawable.widget_done_bg);
                rv.setViewVisibility(R.id.card_done_check, View.VISIBLE);
            } else if (status.equals("pending")) {
                rv.setTextColor(R.id.card_action, Color.parseColor("#14110E"));
                rv.setInt(R.id.card_action, "setPaintFlags", Paint.ANTI_ALIAS_FLAG);
                rv.setInt(R.id.card_done_bg, "setBackgroundResource", R.drawable.widget_tick_outline);
                rv.setViewVisibility(R.id.card_done_check, View.GONE);
            } else {
                // skipped / postponed — mute without strikethrough.
                rv.setTextColor(R.id.card_action, Color.parseColor("#8A8378"));
                rv.setInt(R.id.card_action, "setPaintFlags", Paint.ANTI_ALIAS_FLAG);
                rv.setInt(R.id.card_done_bg, "setBackgroundResource", R.drawable.widget_tick_outline);
                rv.setViewVisibility(R.id.card_done_check, View.GONE);
            }

            // Tap card body → open the app.
            Intent openFill = new Intent();
            openFill.putExtra(WidgetActionReceiver.EXTRA_DO, "open");
            rv.setOnClickFillInIntent(R.id.card_body, openFill);

            // Tick toggles done ↔ pending.
            Intent doneFill = new Intent();
            doneFill.putExtra(WidgetActionReceiver.EXTRA_DO, "toggle");
            doneFill.putExtra(WidgetActionReceiver.EXTRA_ID, id);
            rv.setOnClickFillInIntent(R.id.card_done, doneFill);

            // Prev / next page the flipper. Scoped to this widget instance.
            Intent prevFill = new Intent();
            prevFill.putExtra(WidgetActionReceiver.EXTRA_DO, "prev");
            prevFill.putExtra(WidgetActionReceiver.EXTRA_WIDGET_ID, widgetId);
            rv.setOnClickFillInIntent(R.id.card_prev, prevFill);

            Intent nextFill = new Intent();
            nextFill.putExtra(WidgetActionReceiver.EXTRA_DO, "next");
            nextFill.putExtra(WidgetActionReceiver.EXTRA_WIDGET_ID, widgetId);
            rv.setOnClickFillInIntent(R.id.card_next, nextFill);

            return rv;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return false; }
    }
}
