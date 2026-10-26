package com.dailypage.v2.notifications

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.dailypage.v2.MainActivity
import com.dailypage.v2.R
import java.util.Calendar

// Schedules an exact alarm at the configured HH:mm. Receiver fires the
// notification, then re-arms for the next day. Idempotent — cancelling
// existing PendingIntent before scheduling avoids duplicates.

object MorningReminder {
    const val CHANNEL_ID = "morning_reminder"
    const val NOTIFICATION_ID = 4242
    const val ACTION_FIRE = "com.dailypage.v2.action.MORNING_FIRE"
    private const val REQUEST_CODE = 7001

    fun ensureChannel(ctx: Context) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Morning page", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Daily reminder to dictate your routine."
            }
        )
    }

    fun schedule(ctx: Context, hhmm: String) {
        ensureChannel(ctx)
        val (h, m) = parseTime(hhmm)
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = pendingIntent(ctx, flags = PendingIntent.FLAG_CANCEL_CURRENT or pendingIntentFlags())
        val target = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, h)
            set(Calendar.MINUTE, m)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, target.timeInMillis, pi)
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, target.timeInMillis, pi)
        }
    }

    fun cancel(ctx: Context) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(pendingIntent(ctx, flags = PendingIntent.FLAG_NO_CREATE or pendingIntentFlags()))
    }

    fun fire(ctx: Context) {
        ensureChannel(ctx)
        val launch = Intent(ctx, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val content = PendingIntent.getActivity(
            ctx,
            0,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or pendingIntentFlags()
        )
        val notif = NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_morning_notification)
            .setContentTitle("DailyPage")
            .setContentText("Tell me about your day.")
            .setAutoCancel(true)
            .setContentIntent(content)
            .build()
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, notif)
    }

    private fun pendingIntent(ctx: Context, flags: Int): PendingIntent {
        val intent = Intent(ctx, MorningReceiver::class.java).apply { action = ACTION_FIRE }
        return PendingIntent.getBroadcast(ctx, REQUEST_CODE, intent, flags)
    }

    private fun pendingIntentFlags(): Int = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0

    fun parseTime(hhmm: String): Pair<Int, Int> {
        val parts = hhmm.split(":")
        val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 7
        val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
        return h to m
    }
}

class MorningReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent?) {
        MorningReminder.fire(ctx)
        // Re-arm for next day by re-scheduling at the previously chosen time.
        // Settings are not directly available here without DI plumbing —
        // read the cached time from SharedPreferences via DataStore mirror.
        val prefs = ctx.getSharedPreferences("notify_mirror", Context.MODE_PRIVATE)
        val time = prefs.getString("time", "07:00") ?: "07:00"
        MorningReminder.schedule(ctx, time)
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent?) {
        val prefs = ctx.getSharedPreferences("notify_mirror", Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean("enabled", false)
        val time = prefs.getString("time", "07:00") ?: "07:00"
        if (enabled) MorningReminder.schedule(ctx, time)
    }
}
