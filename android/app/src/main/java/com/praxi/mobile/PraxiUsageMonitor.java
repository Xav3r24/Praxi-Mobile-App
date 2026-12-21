package com.praxi.mobile;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.app.usage.UsageEvents;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public final class PraxiUsageMonitor {
    private static final String PREFS = "praxi_device_awareness";
    private static final String CHANNEL = "praxi_device_awareness";
    private static final String ACTION_CHECK = "com.praxi.mobile.DEVICE_USAGE_CHECK";
    private static final int ALARM_ID = 7391;
    private static final long CHECK_INTERVAL = 30L * 60L * 1000L;

    private PraxiUsageMonitor() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static boolean hasUsageAccess(Context context) {
        try {
            android.app.AppOpsManager appOps =
                    (android.app.AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            int mode = appOps.checkOpNoThrow(
                    android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(), context.getPackageName());
            return mode == android.app.AppOpsManager.MODE_ALLOWED;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void saveSettings(Context context, String json) {
        try {
            JSONObject data = new JSONObject(json == null ? "{}" : json);
            prefs(context).edit()
                    .putString("settings", data.toString())
                    .apply();
            if (data.optBoolean("enabled", false)) schedule(context);
            else cancel(context);
        } catch (Exception ignored) {
            // Invalid settings never replace the last working configuration.
        }
    }

    public static void schedule(Context context) {
        if (!hasUsageAccess(context) || !isEnabled(context)) return;
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Intent intent = new Intent(context, DeviceUsageReceiver.class).setAction(ACTION_CHECK);
        PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_ID, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long first = System.currentTimeMillis() + 2L * 60L * 1000L;
        alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, first,
                CHECK_INTERVAL, pending);
    }

    public static void cancel(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Intent intent = new Intent(context, DeviceUsageReceiver.class).setAction(ACTION_CHECK);
        PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_ID, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(pending);
        pending.cancel();
    }

    public static void check(Context context) {
        if (!hasUsageAccess(context) || !isEnabled(context)) return;
        createChannel(context);
        JSONObject config = getConfig(context);
        if (isQuietHours(config)) return;
        long now = System.currentTimeMillis();
        Calendar start = Calendar.getInstance();
        start.set(Calendar.HOUR_OF_DAY, 0);
        start.set(Calendar.MINUTE, 0);
        start.set(Calendar.SECOND, 0);
        start.set(Calendar.MILLISECOND, 0);
        UsageStatsManager manager =
                (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
        if (manager == null) return;
        List<UsageStats> stats = manager.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY, start.getTimeInMillis(), now);
        if (stats == null || stats.isEmpty()) return;
        stats = new ArrayList<>(stats);

        Collections.sort(stats, (left, right) -> {
            long leftTime = left == null ? 0L : left.getTotalTimeInForeground();
            long rightTime = right == null ? 0L : right.getTotalTimeInForeground();
            return Long.compare(rightTime, leftTime);
        });
        long total = 0L;
        for (UsageStats item : stats) {
            if (item == null || context.getPackageName().equals(item.getPackageName())) continue;
            long duration = item.getTotalTimeInForeground();
            if (duration > 0) total += duration;
        }

        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));
        SharedPreferences state = prefs(context);
        if (config.optBoolean("sessionBreakEnabled", true)) {
            postSessionBreakIfDue(context, manager, state, config, now);
        }
        long totalLimit = Math.max(30, config.optInt("dailyLimitMinutes", 240)) * 60L * 1000L;
        if (config.optBoolean("screenTimeEnabled", true)
                && total >= totalLimit
                && !day.equals(state.getString("totalNotifiedDay", ""))) {
            if (postWithCooldown(context, state, now, 8101, "A little screen break?",
                    "You've used your device for about " + formatMinutes(total)
                            + " today. Give your eyes and mind a short reset.",
                    "screen-time")) {
                state.edit().putString("totalNotifiedDay", day).apply();
            }
        }

        if (config.optBoolean("appUsageEnabled", true)) {
            long appLimit = Math.max(10, config.optInt("appLimitMinutes", 60)) * 60L * 1000L;
            PackageManager pm = context.getPackageManager();
            int appAlertsToday = state.getInt("appAlertsCount_" + day, 0);
            for (UsageStats item : stats) {
                if (appAlertsToday >= 2) break;
                if (item == null || context.getPackageName().equals(item.getPackageName())
                        || item.getTotalTimeInForeground() < appLimit) continue;
                String packageName = item.getPackageName();
                if (isExcluded(config, packageName) || !isUserLaunchableApp(pm, packageName)) continue;
                String key = "appNotified_" + day + "_" + packageName;
                if (state.getBoolean(key, false)) continue;
                String label = packageName;
                try {
                    ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
                    label = String.valueOf(pm.getApplicationLabel(info));
                } catch (Exception ignored) {}
                boolean posted = postWithCooldown(context, state, now,
                        8200 + Math.abs(packageName.hashCode() % 1000),
                        "A quick check-in", "You've spent about "
                                + formatMinutes(item.getTotalTimeInForeground())
                                + " in " + label + " today. Is this still where you want your time to go?",
                        "app-usage");
                if (!posted) break;
                state.edit().putBoolean(key, true)
                        .putInt("appAlertsCount_" + day, ++appAlertsToday).apply();
            }
        }

        if (config.optBoolean("dailyRecapEnabled", true)) {
            postDailyRecapIfDue(context, state, day, now, total);
        }
    }

    private static void postSessionBreakIfDue(Context context, UsageStatsManager manager,
                                              SharedPreferences state, JSONObject config,
                                              long nowMillis) {
        if (Build.VERSION.SDK_INT < 28) return;
        long sessionStart = 0L;
        long lastScreenOff = 0L;
        try {
            UsageEvents events = manager.queryEvents(nowMillis - 24L * 60L * 60L * 1000L, nowMillis);
            UsageEvents.Event event = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(event);
                if (event.getEventType() == UsageEvents.Event.SCREEN_INTERACTIVE) {
                    sessionStart = event.getTimeStamp();
                } else if (event.getEventType() == UsageEvents.Event.SCREEN_NON_INTERACTIVE) {
                    lastScreenOff = event.getTimeStamp();
                }
            }
        } catch (Exception ignored) {
            return;
        }
        if (sessionStart <= lastScreenOff || sessionStart <= 0L) return;
        long limit = Math.max(20, config.optInt("sessionLimitMinutes", 90)) * 60L * 1000L;
        long elapsed = nowMillis - sessionStart;
        if (elapsed < limit) return;
        String key = "sessionNotifiedStart";
        if (state.getLong(key, 0L) == sessionStart) return;
        if (postWithCooldown(context, state, nowMillis, 8102, "Time for a screen break?",
                "You've been using your screen for about " + formatMinutes(elapsed)
                        + ". Give your eyes and mind a short reset, then come back refreshed.",
                "screen-break")) {
            state.edit().putLong(key, sessionStart).apply();
        }
    }

    private static void postDailyRecapIfDue(Context context, SharedPreferences state,
                                            String day, long nowMillis, long totalScreenTime) {
        Calendar now = Calendar.getInstance();
        now.setTimeInMillis(nowMillis);
        if (now.get(Calendar.HOUR_OF_DAY) < 20
                || (now.get(Calendar.HOUR_OF_DAY) == 20 && now.get(Calendar.MINUTE) < 30)
                || day.equals(state.getString("dailyRecapDay", ""))) return;

        String snapshot = context.getSharedPreferences(
                MainActivity.WIDGET_DATA_PREFS, Context.MODE_PRIVATE)
                .getString(MainActivity.KEY_WIDGET_DATA, "{}");
        int done = 0;
        int total = 0;
        boolean rhapsodyRead = false;
        try {
            JSONObject data = new JSONObject(snapshot);
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(nowMillis));
            if (today.equals(data.optString("goalsToday", ""))) {
                done = Math.max(0, data.optInt("goalsDone", 0));
                total = Math.max(0, data.optInt("goalsTotal", 0));
            }
            rhapsodyRead = data.optBoolean("rhapsodyRead", false)
                    && today.equals(data.optString("rhapsodyDate", ""));
        } catch (Exception ignored) {}

        String devotional = rhapsodyRead
                ? "Rhapsody: completed."
                : "Rhapsody: not marked complete yet.";
        String goals = total > 0
                ? "Goals: " + done + " of " + total + " completed."
                : "No daily goals were set today.";
        String message = "A gentle look back at today. " + devotional + " " + goals
                + " Device use: about " + formatMinutes(totalScreenTime)
                + ". Rest well, and give tomorrow a fresh start. 💙";
        if (postWithCooldown(context, state, nowMillis, 8301,
                "Your daily Praxi check-in", message, "daily-recap")) {
            state.edit().putString("dailyRecapDay", day).apply();
        }
    }

    private static boolean isQuietHours(JSONObject config) {
        JSONObject quiet = config.optJSONObject("quietHours");
        if (quiet == null || !quiet.optBoolean("enabled", false)) return false;
        String start = quiet.optString("start", "22:00");
        String end = quiet.optString("end", "07:00");
        Calendar now = Calendar.getInstance();
        int current = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int from = parseMinutes(start, 22 * 60);
        int to = parseMinutes(end, 7 * 60);
        if (from == to) return false;
        return from < to ? current >= from && current < to
                : current >= from || current < to;
    }

    private static int parseMinutes(String value, int fallback) {
        try {
            String[] parts = value.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private static boolean isUserLaunchableApp(PackageManager pm, String packageName) {
        try {
            Intent launch = pm.getLaunchIntentForPackage(packageName);
            return launch != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean isExcluded(JSONObject config, String packageName) {
        org.json.JSONArray excluded = config.optJSONArray("excludedPackages");
        if (excluded == null) return false;
        for (int i = 0; i < excluded.length(); i++) {
            if (packageName.equals(excluded.optString(i))) return true;
        }
        return false;
    }

    private static boolean isEnabled(Context context) {
        return getConfig(context).optBoolean("enabled", false);
    }

    private static JSONObject getConfig(Context context) {
        try {
            return new JSONObject(prefs(context).getString("settings", "{}"));
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private static String formatMinutes(long millis) {
        long minutes = millis / 60000L;
        long hours = minutes / 60L;
        long remainder = minutes % 60L;
        return hours > 0 ? hours + "h " + remainder + "m" : minutes + " minutes";
    }

    private static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL, "Praxi device awareness", NotificationManager.IMPORTANCE_DEFAULT);
                channel.setDescription("Gentle reminders based on your device usage.");
                manager.createNotificationChannel(channel);
            }
        }
    }

    private static boolean postWithCooldown(Context context, SharedPreferences state, long now,
                                            int id, String title, String message, String route) {
        long last = state.getLong("lastAwarenessNotificationAt", 0L);
        if (now - last < 60L * 60L * 1000L) return false;
        post(context, id, title, message, route);
        state.edit().putLong("lastAwarenessNotificationAt", now).apply();
        return true;
    }

    private static void post(Context context, int id, String title, String message, String route) {
        Intent open = new Intent(context, MainActivity.class);
        open.putExtra("praxi_route", "home");
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(message)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(id, builder.build());
    }

    public static void reschedule(Context context) {
        if (isEnabled(context) && hasUsageAccess(context)) schedule(context);
    }
}
