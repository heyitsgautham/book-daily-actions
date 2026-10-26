package com.dailypage.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

// Bridge between the web layer and the swipeable home-screen widget.
// update() writes the full plan items array (with statuses) into
// SharedPreferences and clears any pending widget-side done taps — the JS
// push is authoritative. drainDoneQueue() returns and clears any in-widget
// mark-done taps the user made while the app was closed.
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(AllActionsWidgetProvider.PREFS, Context.MODE_PRIVATE);

        boolean hasPlan = Boolean.TRUE.equals(call.getBoolean("hasPlan", false));
        JSArray items = call.getArray("items");
        SharedPreferences.Editor ed = sp.edit().putBoolean("hasPlan", hasPlan);
        if (items != null) {
            ed.putString("plan_items", items.toString())
              .remove("done_queue");
        }
        ed.apply();

        AllActionsWidgetProvider.refreshAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void drainDoneQueue(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(AllActionsWidgetProvider.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("done_queue", "[]");
        sp.edit().remove("done_queue").apply();

        JSArray ids = new JSArray();
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) ids.put(arr.getString(i));
        } catch (Exception ignored) {}

        JSObject ret = new JSObject();
        ret.put("ids", ids);
        call.resolve(ret);
    }
}
