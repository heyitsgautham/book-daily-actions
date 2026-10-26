package com.dailypage.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

// Single receiver for every click on the all-actions widget. "do" extra
// dispatches: open (launch app), toggle (flip done ↔ pending for an item),
// next / prev (page the flipper).
public class WidgetActionReceiver extends BroadcastReceiver {
    public static final String ACTION = "com.dailypage.app.WIDGET_ACTION";
    public static final String EXTRA_DO = "do";
    public static final String EXTRA_ID = "id";
    public static final String EXTRA_WIDGET_ID = "widgetId";

    static PendingIntent buildTemplate(Context ctx) {
        Intent intent = new Intent(ctx, WidgetActionReceiver.class);
        intent.setAction(ACTION);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_MUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, 0, intent, flags);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String op = intent.getStringExtra(EXTRA_DO);
        if (op == null) return;

        if (op.equals("open")) {
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (launch == null) return;
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(launch);
            return;
        }

        if (op.equals("next") || op.equals("prev")) {
            int widgetId = intent.getIntExtra(EXTRA_WIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return;
            RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_all_actions);
            if (op.equals("next")) rv.showNext(R.id.widget_stack);
            else rv.showPrevious(R.id.widget_stack);
            AppWidgetManager.getInstance(ctx).partiallyUpdateAppWidget(widgetId, rv);
            return;
        }

        if (op.equals("toggle")) {
            String id = intent.getStringExtra(EXTRA_ID);
            if (id == null) return;
            SharedPreferences sp = ctx.getSharedPreferences(AllActionsWidgetProvider.PREFS, Context.MODE_PRIVATE);

            // Flip the item's status in plan_items.
            JSONArray updated = new JSONArray();
            try {
                JSONArray current = new JSONArray(sp.getString("plan_items", "[]"));
                for (int i = 0; i < current.length(); i++) {
                    JSONObject obj = current.getJSONObject(i);
                    if (obj.optString("id").equals(id)) {
                        String s = obj.optString("status", "pending");
                        obj.put("status", s.equals("done") ? "pending" : "done");
                    }
                    updated.put(obj);
                }
            } catch (Exception ignored) {}

            // Toggle id presence in the queue so an even number of taps net to
            // zero on next JS drain.
            JSONArray queue = new JSONArray();
            boolean removed = false;
            try {
                JSONArray current = new JSONArray(sp.getString("done_queue", "[]"));
                for (int i = 0; i < current.length(); i++) {
                    String qid = current.getString(i);
                    if (qid.equals(id) && !removed) { removed = true; continue; }
                    queue.put(qid);
                }
            } catch (Exception ignored) {}
            if (!removed) queue.put(id);

            sp.edit()
                .putString("plan_items", updated.toString())
                .putString("done_queue", queue.toString())
                .apply();

            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, AllActionsWidgetProvider.class));
            mgr.notifyAppWidgetViewDataChanged(ids, R.id.widget_stack);
        }
    }
}
