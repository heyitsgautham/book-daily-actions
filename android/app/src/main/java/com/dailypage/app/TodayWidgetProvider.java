package com.dailypage.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

// Home-screen widget showing today's first undone action.
// Data lives in SharedPreferences, written by WidgetPlugin from the web layer.
public class TodayWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "DailyPageWidget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) render(ctx, mgr, id);
    }

    // Re-render every placed widget — called by WidgetPlugin after a data change.
    static void renderAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TodayWidgetProvider.class));
        for (int id : ids) render(ctx, mgr, id);
    }

    private static void render(Context ctx, AppWidgetManager mgr, int id) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean hasPlan = sp.getBoolean("hasPlan", false);
        String action = sp.getString("action", "");
        String book = sp.getString("book", "");

        RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        if (hasPlan && !action.isEmpty()) {
            rv.setTextViewText(R.id.widget_action, action);
            rv.setTextViewText(R.id.widget_book, book);
            rv.setViewVisibility(R.id.widget_book, book.isEmpty() ? View.GONE : View.VISIBLE);
        } else {
            rv.setTextViewText(R.id.widget_action, "Open DailyPage to curate today.");
            rv.setViewVisibility(R.id.widget_book, View.GONE);
        }

        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, launch, flags);
        rv.setOnClickPendingIntent(R.id.widget_root, pi);

        mgr.updateAppWidget(id, rv);
    }
}
