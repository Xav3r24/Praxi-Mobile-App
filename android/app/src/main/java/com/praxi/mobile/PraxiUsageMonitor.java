package com.praxi.mobile;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.app.usage.UsageEvents;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;
import org.json.JSONArray;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public final class PraxiUsageMonitor {
    private static final String PREFS = "praxi_device_awareness";
    private static final String CHANNEL = "praxi_device_awareness";
    private static final String ACTION_CHECK = "com.praxi.mobile.DEVICE_USAGE_CHECK";
    private static final int ALARM_ID = 7391;
    private static final long CHECK_INTERVAL = 30L * 60L * 1000L;
    private static final String KEY_USAGE_SUMMARY_CACHE = "usage_summary_cache";
    private static final ExecutorService SUMMARY_EXECUTOR = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "Praxi-usage-summary");
        thread.setDaemon(true);
        return thread;
    });
    private static final AtomicBoolean SUMMARY_REFRESHING = new AtomicBoolean(false);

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

    /** Return the last background-computed snapshot without blocking the WebView. */
    public static String getUsageSummary(Context context) {
        return prefs(context).getString(KEY_USAGE_SUMMARY_CACHE, "{\"available\":false}");
    }

    /** Refresh usage data away from the UI thread and notify the WebView when ready. */
    public static void refreshUsageSummary(Context context, Runnable onComplete) {
        if (!SUMMARY_REFRESHING.compareAndSet(false, true)) return;
        Context appContext = context.getApplicationContext();
        SUMMARY_EXECUTOR.execute(() -> {
            try {
                String snapshot = buildUsageSummary(appContext);
                prefs(appContext).edit().putString(KEY_USAGE_SUMMARY_CACHE, snapshot).apply();
            } catch (Exception ignored) {
                // Keep the last good snapshot if Android usage reporting is temporarily unavailable.
            } finally {
                SUMMARY_REFRESHING.set(false);
                if (onComplete != null) {
                    try { onComplete.run(); } catch (Exception ignored) {}
                }
            }
        });
    }

    /** Build the usage snapshot off the WebView thread. */
    private static String buildUsageSummary(Context context) {
        JSONObject result = new JSONObject();
        try {
            result.put("available", hasUsageAccess(context));
            if (!hasUsageAccess(context)) return result.toString();
            long now = System.currentTimeMillis();
            Calendar start = Calendar.getInstance();
            start.set(Calendar.HOUR_OF_DAY, 0);
            start.set(Calendar.MINUTE, 0);
            start.set(Calendar.SECOND, 0);
            start.set(Calendar.MILLISECOND, 0);
            UsageStatsManager manager = (UsageStatsManager)
                    context.getSystemService(Context.USAGE_STATS_SERVICE);
            if (manager == null) return result.toString();
            List<UsageStats> stats = manager.queryUsageStats(
                    UsageStatsManager.INTERVAL_DAILY, start.getTimeInMillis(), now);
            List<UsageStats> ordered = stats == null
                    ? new ArrayList<>() : new ArrayList<>(stats);
            Collections.sort(ordered, (left, right) -> Long.compare(
                    right == null ? 0L : right.getTotalTimeInForeground(),
                    left == null ? 0L : left.getTotalTimeInForeground()));

            long total = 0L;
            org.json.JSONArray topApps = new org.json.JSONArray();
            PackageManager pm = context.getPackageManager();
            for (UsageStats item : ordered) {
                if (item == null) continue;
                String packageName = item.getPackageName();
                if (context.getPackageName().equals(packageName)) continue;
                long foreground = Math.max(0L, item.getTotalTimeInForeground());
                total += foreground;
                if (foreground <= 0L || topApps.length() >= 5) continue;
                if (pm.getLaunchIntentForPackage(packageName) == null) continue;
                try {
                    ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
                    String label = String.valueOf(pm.getApplicationLabel(info));
                    JSONObject app = new JSONObject();
                    app.put("name", label);
                    app.put("packageName", packageName);
                    app.put("minutes", Math.max(1L, foreground / 60000L));
                    app.put("foregroundMillis", foreground);
                    topApps.put(app);
                } catch (Exception ignored) {}
            }
            result.put("totalMinutes", Math.max(0L, total / 60000L));
            result.put("topApps", topApps);

            // Build a local seven-day usage rhythm from Android's daily buckets.
            // No package-level history is persisted by Praxi.
            Calendar weekStart = Calendar.getInstance();
            weekStart.setTimeInMillis(now);
            weekStart.set(Calendar.HOUR_OF_DAY, 0);
            weekStart.set(Calendar.MINUTE, 0);
            weekStart.set(Calendar.SECOND, 0);
            weekStart.set(Calendar.MILLISECOND, 0);
            weekStart.add(Calendar.DAY_OF_YEAR, -6);
            List<UsageStats> weekStats = manager.queryUsageStats(
                    UsageStatsManager.INTERVAL_DAILY, weekStart.getTimeInMillis(), now);
            java.text.SimpleDateFormat dayFormat =
                    new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US);
            java.util.Map<String, Long> dailyTotals = new java.util.LinkedHashMap<>();
            Calendar dayCursor = (Calendar) weekStart.clone();
            for (int i = 0; i < 7; i++) {
                dailyTotals.put(dayFormat.format(dayCursor.getTime()), 0L);
                dayCursor.add(Calendar.DAY_OF_YEAR, 1);
            }
            if (weekStats != null) {
                for (UsageStats item : weekStats) {
                    if (item == null || context.getPackageName().equals(item.getPackageName())) continue;
                    long lastUsed = item.getLastTimeUsed();
                    if (lastUsed <= 0L) continue;
                    String key = dayFormat.format(new Date(lastUsed));
                    if (dailyTotals.containsKey(key)) {
                        dailyTotals.put(key, dailyTotals.get(key)
                                + Math.max(0L, item.getTotalTimeInForeground()));
                    }
                }
            }
            JSONArray dailyUsage = new JSONArray();
            long completedDaysTotal = 0L;
            int completedDays = 0;
            for (java.util.Map.Entry<String, Long> entry : dailyTotals.entrySet()) {
                JSONObject day = new JSONObject();
                long minutes = Math.max(0L, entry.getValue() / 60000L);
                day.put("date", entry.getKey());
                day.put("minutes", minutes);
                dailyUsage.put(day);
                if (!entry.getKey().equals(dayFormat.format(new Date(now)))) {
                    completedDaysTotal += minutes;
                    completedDays++;
                }
            }
            result.put("dailyUsage", dailyUsage);
            result.put("weeklyAverageMinutes", completedDays == 0
                    ? 0L : completedDaysTotal / completedDays);
            result.put("timestamp", now);
        } catch (Exception ignored) {
            try { result.put("available", false); } catch (Exception alsoIgnored) {}
        }
        return result.toString();
    }

    public static void check(Context context) {
        if (!hasUsageAccess(context) || !isEnabled(context)) return;
        JSONObject config = getConfig(context);
        if (isQuietHours(config)) return;
        long now = System.currentTimeMillis();
        // Device-awareness prompts are helpful while the day is active, but
        // should never wake or interrupt someone overnight. This guard is
        // independent of custom quiet hours, so disabling those hours cannot
        // accidentally turn usage monitoring into a late-night notifier.
        if (!isAwarenessWindowOpen(now)) return;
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
            String message = pick(
                    "That's about " + formatMinutes(total) + " of screen time today. Let's give your eyes a little breathing room.",
                    "Your screen-time is adding up: " + formatMinutes(total) + " so far. A short pause could do you good.",
                    "We've had quite a bit of screen time today (" + formatMinutes(total) + "). Stretch, blink, and look into the distance for a moment.",
                    "A gentle nudge from me: you've spent around " + formatMinutes(total) + " on your device today. Time for a little reset?"
            );
            int screenTimeArtwork = randomArtwork(
                    R.drawable.praxi_evening_concerned,
                    R.drawable.praxi_evening_reflective,
                    R.drawable.praxi_night_curious
            );
            if (postWithCooldown(context, state, now, 8101, "A little breathing room?",
                    message, "screen-time", screenTimeArtwork)) {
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
                String appTime = formatMinutes(item.getTotalTimeInForeground());
                String appMessage = pick(
                        "You've spent about " + appTime + " in " + label + " today. Just checking: is this still how you want to spend your time?",
                        label + " has had quite a bit of your attention today (" + appTime + "). Fancy a quick pause?",
                        "A little time check: " + appTime + " in " + label + " so far today. Remember to make room for the things that matter offline, too."
                );
                int appArtwork = randomArtwork(
                        R.drawable.praxi_afternoon_curious,
                        R.drawable.praxi_afternoon_focused,
                        R.drawable.praxi_afternoon_chill
                );
                boolean posted = postWithCooldown(context, state, now,
                        8200 + Math.abs(packageName.hashCode() % 1000),
                        "A little time check", appMessage,
                        "app-usage", appArtwork);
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
        String duration = formatMinutes(elapsed);
        String message = pick(
                "We've been looking at a screen for " + duration + ". Let's give those eyes a little holiday. Look into the distance for a moment.",
                "A gentle pause, please? It's been " + duration + ". Relax your shoulders, blink slowly, and let your mind reset.",
                "Your eyes have been working hard for " + duration + ". Step away for a few minutes. I'll be right here when you're back.",
                "Screen-time check: " + duration + " in this session. A little stretch and a look out the window could feel good.",
                "Let's press pause for a moment. After " + duration + " together, your eyes and mind deserve a breather.",
                "You've been focused for " + duration + ". Unclench your jaw, stretch gently, and give your eyes something far away to look at."
        );
        int breakArtwork = randomArtwork(
                R.drawable.praxi_evening_tired,
                R.drawable.praxi_evening_concerned,
                R.drawable.praxi_sleepy,
                R.drawable.praxi_night_curious
        );
        if (postWithCooldown(context, state, nowMillis, 8102, "Your eyes need a breather",
                message, "screen-break", breakArtwork)) {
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
                "A little look back at today", message, "daily-recap",
                R.drawable.praxi_night_calm)) {
            state.edit().putString("dailyRecapDay", day).apply();
        }
    }

    private static boolean isAwarenessWindowOpen(long nowMillis) {
        Calendar now = Calendar.getInstance();
        now.setTimeInMillis(nowMillis);
        int minuteOfDay = now.get(Calendar.HOUR_OF_DAY) * 60
                + now.get(Calendar.MINUTE);
        return minuteOfDay >= 7 * 60 && minuteOfDay < 22 * 60;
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

    /** Whether a user-enabled session-break reminder may be used for a manual check-in. */
    public static boolean isManualBreakPromptEnabled(Context context) {
        if (!hasUsageAccess(context)) return false;
        JSONObject config = getConfig(context);
        return config.optBoolean("enabled", false)
                && config.optBoolean("sessionBreakEnabled", true);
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

    private static String channelId(Context context, String route) {
        boolean sound = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getBoolean("rem_sound_enabled", true);
        return CHANNEL + "_v4_" + route + (sound ? "_sound" : "_silent");
    }

    private static int soundResource(String route) {
        // Device-awareness alerts use the gentle default chime. The sad ring
        // is reserved for Praxi's explicit "Not yet" Rhapsody response.
        return R.raw.praxi_default_notification;
    }

    private static void createChannel(Context context, String route) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                String id = channelId(context, route);
                if (manager.getNotificationChannel(id) != null) return;
                boolean sound = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                        .getBoolean("rem_sound_enabled", true);
                NotificationChannel channel = new NotificationChannel(
                        id, "Praxi " + ("screen-break".equals(route) ? "screen breaks" : "device check-ins"),
                        NotificationManager.IMPORTANCE_DEFAULT);
                channel.setDescription("Expressive check-ins based on your device usage.");
                channel.enableVibration(true);
                if (sound) {
                    android.net.Uri uri = android.net.Uri.parse("android.resource://"
                            + context.getPackageName() + "/" + soundResource(route));
                    android.media.AudioAttributes attributes = new android.media.AudioAttributes.Builder()
                            .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                    channel.setSound(uri, attributes);
                } else {
                    channel.setSound(null, null);
                }
                manager.createNotificationChannel(channel);
            }
        }
    }

    private static String pick(String... options) {
        return options[new Random().nextInt(options.length)];
    }

    private static boolean postWithCooldown(Context context, SharedPreferences state, long now,
                                            int id, String title, String message, String route,
                                            int artworkResource) {
        long last = state.getLong("lastAwarenessNotificationAt", 0L);
        if (now - last < 60L * 60L * 1000L) return false;
        post(context, id, title, message, route, artworkResource);
        state.edit().putLong("lastAwarenessNotificationAt", now).apply();
        return true;
    }

    private static Bitmap decodeArtwork(Context context, int resourceId) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeResource(context.getResources(), resourceId, bounds);
        BitmapFactory.Options options = new BitmapFactory.Options();
        int largest = Math.max(bounds.outWidth, bounds.outHeight);
        int sample = 1;
        while (largest / (sample * 2) >= 512) sample *= 2;
        options.inSampleSize = sample;
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeResource(context.getResources(), resourceId, options);
    }

    private static void drawContained(Canvas canvas, Bitmap image, Rect area, Paint paint) {
        if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) return;
        float scale = Math.min(area.width() / (float) image.getWidth(),
                area.height() / (float) image.getHeight());
        int width = Math.max(1, Math.round(image.getWidth() * scale));
        int height = Math.max(1, Math.round(image.getHeight() * scale));
        int left = area.left + (area.width() - width) / 2;
        int top = area.top + (area.height() - height) / 2;
        canvas.drawBitmap(image, new Rect(0, 0, image.getWidth(), image.getHeight()),
                new Rect(left, top, left + width, top + height), paint);
    }

    private static int randomArtwork(int... resources) {
        if (resources == null || resources.length == 0) return R.drawable.praxi_evening_tired;
        return resources[new Random().nextInt(resources.length)];
    }

    private static Bitmap createAwarenessCard(Bitmap artwork, String title,
                                               String message, String route) {
        final int width = 960, height = 540;
        Bitmap card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(card);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        int accent = "screen-break".equals(route) ? Color.rgb(91, 205, 190)
                : "app-usage".equals(route) ? Color.rgb(169, 145, 255)
                : "daily-recap".equals(route) ? Color.rgb(245, 190, 112)
                : Color.rgb(105, 139, 255);

        paint.setColor(Color.rgb(13, 17, 29));
        canvas.drawRoundRect(new RectF(0, 0, width, height), 38, 38, paint);
        paint.setColor(accent);
        canvas.drawRoundRect(new RectF(0, 0, 18, height), 9, 9, paint);

        // A soft halo and dotted texture give the character panel depth.
        paint.setColor(Color.argb(24, 130, 158, 255));
        canvas.drawCircle(800, 270, 220, paint);
        paint.setColor(Color.argb(18, 157, 184, 255));
        canvas.drawCircle(820, 270, 155, paint);
        paint.setColor(Color.argb(34, 190, 205, 255));
        for (int x = 700; x <= 930; x += 38) {
            for (int y = 55; y <= 485; y += 38) canvas.drawCircle(x, y, 2.2f, paint);
        }
        // The decorative dots above leave Paint with a deliberately low alpha.
        // Restore a clean, fully opaque bitmap paint before drawing Praxi so the
        // character never inherits the texture's transparency.
        paint.setAlpha(255);
        paint.setColor(Color.WHITE);
        paint.setShader(null);
        drawContained(canvas, artwork, new Rect(625, 28, 930, 512), paint);
        paint.setShader(new android.graphics.LinearGradient(565, 0, 705, 0,
                new int[] { Color.rgb(13, 17, 29), Color.TRANSPARENT },
                null, android.graphics.Shader.TileMode.CLAMP));
        canvas.drawRect(565, 0, 705, height, paint);
        paint.setShader(null);

        // Compact icon badge: an eye motif for breaks, a pulse mark for other check-ins.
        paint.setColor(Color.argb(34, Color.red(accent), Color.green(accent), Color.blue(accent)));
        canvas.drawCircle(82, 76, 28, paint);
        paint.setColor(accent);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(4f);
        if ("screen-break".equals(route)) {
            canvas.drawOval(new RectF(66, 69, 98, 84), paint);
            paint.setStyle(Paint.Style.FILL);
            canvas.drawCircle(82, 76, 4.5f, paint);
        } else {
            canvas.drawCircle(82, 76, 12, paint);
            canvas.drawLine(82, 68, 82, 77, paint);
            canvas.drawLine(82, 77, 90, 82, paint);
        }
        paint.setStyle(Paint.Style.FILL);

        String eyebrow;
        if ("screen-break".equals(route)) eyebrow = "PRAXI  /  SCREEN BREAK";
        else if ("screen-time".equals(route)) eyebrow = "PRAXI  /  DAILY SCREEN TIME";
        else if ("app-usage".equals(route)) eyebrow = "PRAXI  /  APP CHECK-IN";
        else if ("daily-recap".equals(route)) eyebrow = "PRAXI  /  DAILY REFLECTION";
        else eyebrow = "PRAXI  /  DEVICE CHECK-IN";

        paint.setColor(accent);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextSize(25);
        canvas.drawText(eyebrow, 124, 85, paint);

        paint.setColor(Color.WHITE);
        paint.setTextSize(45);
        String heading = title == null ? "A little check-in" : title;
        while (heading.length() > 8 && paint.measureText(heading) > 500) {
            heading = heading.substring(0, heading.length() - 1);
        }
        canvas.drawText(heading, 58, 178, paint);

        paint.setColor(Color.rgb(226, 232, 244));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        float messageSize = message.length() > 190 ? 23f
                : message.length() > 135 ? 26f : 30f;
        paint.setTextSize(messageSize);
        int lineSpacing = Math.round(messageSize * 1.42f);
        int y = 250, offset = 0;
        while (offset < message.length() && y < 450) {
            int count = paint.breakText(message, offset, message.length(), true, 490, null);
            if (count <= 0) break;
            int end = offset + count;
            if (end < message.length()) {
                int space = message.lastIndexOf(' ', end);
                if (space > offset) end = space;
            }
            canvas.drawText(message.substring(offset, end).trim(), 58, y, paint);
            offset = end;
            while (offset < message.length() && message.charAt(offset) == ' ') offset++;
            y += lineSpacing;
        }

        paint.setColor(Color.argb(220, 190, 202, 225));
        paint.setTextSize(19);
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        String footer = "screen-break".equals(route) ? "LOOK AWAY  •  STRETCH  •  RESET"
                : "A GENTLE NUDGE FROM PRAXI";
        canvas.drawText(footer, 58, 500, paint);
        return card;
    }

    private static void post(Context context, int id, String title, String message,
                             String route, int artworkResource) {
        Intent open = new Intent(context, MainActivity.class);
        open.putExtra("praxi_route", "home");
        open.putExtra("praxi_event_id", eventIdForRoute(route));
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Bitmap artwork = decodeArtwork(context, artworkResource);
        Bitmap card = createAwarenessCard(artwork, title, message, route);
        createChannel(context, route);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId(context, route))
                .setSmallIcon(R.drawable.ic_praxi_notify)
                .setLargeIcon(artwork)
                .setContentTitle(title)
                .setContentText(message)
                .setStyle(new NotificationCompat.BigPictureStyle()
                        .bigPicture(card)
                        .bigLargeIcon((Bitmap) null)
                        .setSummaryText(message)
                        .showBigPictureWhenCollapsed(true))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setOnlyAlertOnce(false)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(id, builder.build());
            PraxiNotifications.recordDelivery(context, route, title, message);
        }
    }

    private static String eventIdForRoute(String route) {
        if ("screen-break".equals(route)) return "device.screenBreak";
        if ("screen-time".equals(route)) return "device.screenTime";
        if ("app-usage".equals(route)) return "device.appUsage";
        if ("daily-recap".equals(route)) return "device.dailyRecap";
        return "device.general";
    }

    public static void reschedule(Context context) {
        if (isEnabled(context) && hasUsageAccess(context)) schedule(context);
    }
}
