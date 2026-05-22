package com.dailypage.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Bridge: the web layer pushes today's plan summary into SharedPreferences,
// then this triggers a re-render of every placed home-screen widget.
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(TodayWidgetProvider.PREFS, Context.MODE_PRIVATE);
        sp.edit()
            .putString("action", call.getString("action", ""))
            .putString("book", call.getString("book", ""))
            .putBoolean("hasPlan", Boolean.TRUE.equals(call.getBoolean("hasPlan", false)))
            .apply();
        TodayWidgetProvider.renderAll(ctx);
        call.resolve();
    }
}
