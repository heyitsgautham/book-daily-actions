package com.dailypage.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;

public class AllActionsWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "DailyPageWidget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) render(ctx, mgr, id);
    }

    // Re-render every placed widget — called after data writes.
    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, AllActionsWidgetProvider.class));
        if (ids.length == 0) return;
        for (int id : ids) render(ctx, mgr, id);
        mgr.notifyAppWidgetViewDataChanged(ids, R.id.widget_stack);
    }

    private static void render(Context ctx, AppWidgetManager mgr, int id) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean hasPlan = sp.getBoolean("hasPlan", false);
        int count = 0;
        try { count = new JSONArray(sp.getString("plan_items", "[]")).length(); } catch (Exception ignored) {}

        RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_all_actions);

        if (!hasPlan || count == 0) {
            rv.setViewVisibility(R.id.widget_stack, View.GONE);
            rv.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            rv.setTextViewText(R.id.widget_empty,
                hasPlan ? "Every action done. Rest easy." : "Open DailyPage to curate today.");
            mgr.updateAppWidget(id, rv);
            return;
        }

        rv.setViewVisibility(R.id.widget_empty, View.GONE);
        rv.setViewVisibility(R.id.widget_stack, View.VISIBLE);

        Intent svc = new Intent(ctx, AllActionsRemoteViewsService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        // Force factory recreation per widget id.
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        rv.setRemoteAdapter(R.id.widget_stack, svc);

        rv.setPendingIntentTemplate(R.id.widget_stack, WidgetActionReceiver.buildTemplate(ctx));
        rv.setEmptyView(R.id.widget_stack, R.id.widget_empty);

        mgr.updateAppWidget(id, rv);
    }
}
