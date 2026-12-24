package com.praxi.mobile;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.media.AudioAttributes;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.Random;
import java.io.InputStream;

/**
 * Praxi's on-device reminders.
 *
 * The web layer owns the settings; this class just drains them into
 * the phone: it reads the same {@code settings} + {@code messages}
 * payload the app uses, schedules one-shot alarms for each enabled
 * reminder type, and posts a notification when one fires. Each alarm
 * re-arms the next one, so reminders keep flowing between app opens.
 *
 * Quiet hours are honoured (a fires-but-silent window), and the full
 * payload is remembered so reminders survive a reboot.
 */
public final class PraxiNotifications {

    public static final String CHANNEL_ID = "praxi_reminders";
    public static final String EXTRA_TYPE = "praxi_reminder_type";
    public static final String EXTRA_SNOOZE = "praxi_reminder_snooze";
    public static final String EXTRA_SNOOZE_REQUEST = "praxi_reminder_snooze_request";
    private static final long SNOOZE_DELAY_MS = 10 * 60 * 1000L;

    public static final String TYPE_BREAKS = "breaks";
    public static final String TYPE_RHAPSODY = "rhapsody";
    public static final String TYPE_GREETINGS = "greetings";
    public static final String TYPE_WORK = "work";
    public static final String TYPE_WEEKLY_INSIGHTS = "weekly_insights";
    private static final String TYPE_COMPANION_CASUAL = "companion_casual";

    // Late enough that a wrap means "start again tomorrow".
    private static final int RHAPSODY_DAY_END_HOUR = 21;

    private static final String[] ALL_TYPES = {
            TYPE_BREAKS, TYPE_RHAPSODY, TYPE_GREETINGS, TYPE_WORK, TYPE_WEEKLY_INSIGHTS
    };

    private PraxiNotifications() {
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
    }

    // ---------------------------------------------------------------
    // Public entry points (called from the JS bridge / receivers)
    // ---------------------------------------------------------------

    /** Parse a payload, remember it, and (re)schedule everything. */
    public static void apply(Context ctx, String payload) {
        try {
            JSONObject root = new JSONObject(payload == null ? "{}" : payload);
            SharedPreferences savedPrefs = prefs(ctx);
            savedPrefs.edit().putString("rem_payload", payload).apply();

            // Older installs may already have a completed reading in the
            // web store before this native reminder state was introduced.
            // Import today's completion before rebuilding the alarm schedule.
            JSONObject rhapsody = root.optJSONObject("rhapsody");
            if (rhapsody != null && rhapsody.optBoolean("read", false)) {
                String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US)
                        .format(new Date());
                if (today.equals(rhapsody.optString("date", ""))) {
                    savedPrefs.edit().putString("rhapsody_read_date", today).apply();
                }
            }

            schedule(
                    ctx,
                    root.optJSONObject("settings"),
                    root.optJSONObject("messages")
            );
        } catch (Exception ignored) {
            // A malformed payload just leaves the previous schedule.
        }
    }

    /** Re-apply the last payload (used after a reboot). */
    public static void rescheduleSaved(Context ctx) {
        String payload = prefs(ctx).getString("rem_payload", null);
        if (payload != null) {
            apply(ctx, payload);
        }
    }

    /** Post an immediate sample notification so the user can see it work. */
    public static void postTest(Context ctx, String payload) {
        try {
            JSONObject root = new JSONObject(payload == null ? "{}" : payload);
            JSONObject messages = root.optJSONObject("messages");
            JSONObject settings = root.optJSONObject("settings");
            prefs(ctx).edit()
                    .putString("rem_payload", payload)
                    .putString("rem_messages", messages == null ? "{}" : messages.toString())
                    .putString("user_name", settings == null ? "" : settings.optString("userName", "").trim())
                    .putBoolean("rem_sound_enabled", settings == null || settings.optBoolean("soundEnabled", true))
                    .apply();
        } catch (Exception ignored) {
            // Fall back to whatever messages we already had.
        }
        show(
                ctx,
                "test",
                "\uD83D\uDC4B Praxi",
                "Your reminders are working. This is what a Praxi "
                        + "notification will look like.",
                "home"
        );
    }

    /** Mark today's reading as complete and silence every pending Rhapsody reminder. */
    public static void markRhapsodyReadToday(Context ctx) {
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        SharedPreferences p = prefs(ctx);
        p.edit().putString("rhapsody_read_date", today).apply();

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(alarmIntent(ctx, TYPE_RHAPSODY));
            am.cancel(snoozeIntent(ctx, TYPE_RHAPSODY));
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(requestCode(TYPE_RHAPSODY));

        // Keep the schedule alive, but the next Rhapsody reminder is tomorrow.
        if (p.getBoolean("rem_enabled_" + TYPE_RHAPSODY, false)) {
            long next = tomorrowRhapsodyStart(System.currentTimeMillis(),
                    p.getString("rem_rhapsody_start", "07:00"));
            p.edit().putLong("rem_next_" + TYPE_RHAPSODY, next).apply();
            setAlarm(ctx, TYPE_RHAPSODY, next);
        }
    }

    private static boolean hasReadRhapsodyToday(SharedPreferences p) {
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        return today.equals(p.getString("rhapsody_read_date", ""));
    }

    /** Celebrate a newly recorded Rhapsody reading with a composed 16:9 card. */
    public static void postRhapsodyCompletion(Context ctx, int streak, String topic) {
        ensureChannel(ctx, "celebration");
        int safeStreak = Math.max(1, streak);
        String headline = "Rhapsody completed";
        String detail = "You're on a " + safeStreak + "-day reading streak.";
        Bitmap artwork = decodeNotificationAsset(ctx, "InShot_20261221_215139755.png");
        Bitmap card = createCompletionCard(artwork, safeStreak, topic);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("praxi_route", "rhapsody");
        PendingIntent content = PendingIntent.getActivity(
                ctx, 2601, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId(ctx, "celebration"))
                .setSmallIcon(R.drawable.ic_praxi_notify)
                .setLargeIcon(artwork)
                .setContentTitle("\uD83C\uDF89 " + headline)
                .setContentText(detail)
                .setStyle(new NotificationCompat.BigPictureStyle()
                        .bigPicture(card)
                        .bigLargeIcon((Bitmap) null)
                        .setSummaryText(detail))
                .setContentIntent(content)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .addAction(new NotificationCompat.Action.Builder(
                        R.drawable.ic_praxi_notify, "View Rhapsody", content).build());

        applyLegacyNotificationSound(builder, ctx, "celebration");
        NotificationManager manager =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(2601, builder.build());
    }

    /** Post a rich notification for an individual goal and, when appropriate, the daily total. */
    public static void postDailyGoalCompletion(Context ctx, String goalTitle,
                                               int completed, int total, boolean allCompleted) {
        ensureChannel(ctx, "celebration");
        Bitmap artwork = decodeNotificationAsset(ctx, "InShot_20261221_215139755.png");
        String safeGoal = goalTitle == null || goalTitle.trim().isEmpty()
                ? "Your daily goal" : goalTitle.trim();

        // Every checked goal gets its own notification, including the final goal.
        int individualId = 20000 + Math.abs(safeGoal.hashCode() % 10000);
        postGoalCard(ctx, individualId, "🎯 Goal completed",
                safeGoal + " is complete. One more step forward!",
                "Nicely done!", artwork);

        // Completing the full list earns a second, distinct celebration.
        if (allCompleted && total > 0) {
            String detail = "You completed all " + total
                    + " goals today. What a beautiful finish!";
            postGoalCard(ctx, 2603, "🎉 Daily goals completed!",
                    detail, "All done today!", artwork);
        }
    }

    private static void postGoalCard(Context ctx, int notificationId, String headline,
                                     String detail, String cardTitle, Bitmap artwork) {
        Bitmap card = createNotificationCard(artwork, cardTitle, detail);
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("praxi_route", "daily-goals");
        PendingIntent content = PendingIntent.getActivity(
                ctx, notificationId, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId(ctx, "celebration"))
                .setSmallIcon(R.drawable.ic_praxi_notify)
                .setLargeIcon(artwork)
                .setContentTitle(headline)
                .setContentText(detail)
                .setStyle(new NotificationCompat.BigPictureStyle()
                        .bigPicture(card)
                        .bigLargeIcon((Bitmap) null)
                        .setSummaryText(detail))
                .setContentIntent(content)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .addAction(new NotificationCompat.Action.Builder(
                        R.drawable.ic_praxi_notify, "View Daily Goals", content).build());
        applyLegacyNotificationSound(builder, ctx, "celebration");
        NotificationManager manager =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(notificationId, builder.build());
    }


    /** Post a one-time notification for a newly earned Praxi achievement. */
    public static void postAchievementUnlock(Context ctx, String payload) {
        try {
            JSONObject event = new JSONObject(payload == null ? "{}" : payload);
            String eventId = event.optString("id", "").trim();
            if (eventId.isEmpty()) return;
            String name = event.optString("achievementName", "A new achievement");
            String detail = event.optString("description", "A new milestone is yours.");
            String collectionId = event.optString("collectionId", "");
            String medallionPath = event.optString("medallionSrc", "");
            if (medallionPath.startsWith("assets/")) {
                medallionPath = medallionPath.substring("assets/".length());
            }
            Bitmap character = decodeNotificationAsset(ctx, "praxi-excited.jpg");
            Bitmap medallion = medallionPath.isEmpty()
                    ? decodeNotificationAsset(ctx, "achievements/progression/progression-bronze.png")
                    : decodeNotificationAsset(ctx, medallionPath);
            Bitmap card = createAchievementCard(character, medallion, name, detail, collectionId);

            int notificationId = 31000 + Math.abs(eventId.hashCode() % 10000);
            Intent open = new Intent(ctx, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            open.putExtra("praxi_route", "home");
            open.putExtra("praxi_event_id", eventId);
            PendingIntent content = PendingIntent.getActivity(
                    ctx, notificationId, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            String title = "Achievement unlocked!";
            NotificationCompat.Builder builder = new NotificationCompat.Builder(
                    ctx, channelId(ctx, "celebration"))
                    .setSmallIcon(R.drawable.ic_praxi_notify)
                    .setLargeIcon(character)
                    .setContentTitle(title)
                    .setContentText(name)
                    .setStyle(new NotificationCompat.BigPictureStyle()
                            .bigPicture(card)
                            .bigLargeIcon((Bitmap) null)
                            .setSummaryText(detail))
                    .setContentIntent(content)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .addAction(new NotificationCompat.Action.Builder(
                            R.drawable.ic_praxi_notify, "Celebrate", content).build());
            applyLegacyNotificationSound(builder, ctx, "celebration");
            NotificationManager manager =
                    (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(notificationId, builder.build());
        } catch (Exception error) {
            android.util.Log.w("PraxiNotifications", "Could not post achievement notification", error);
        }
    }

    private static Bitmap createAchievementCard(Bitmap character, Bitmap medallion,
                                                String achievementName, String detail,
                                                String collectionId) {
        final int width = 960;
        final int height = 540;
        Bitmap card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(card);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.rgb(12, 17, 31));
        canvas.drawRoundRect(new RectF(0, 0, width, height), 34, 34, paint);
        paint.setColor(Color.rgb(82, 115, 232));
        canvas.drawRoundRect(new RectF(0, 0, 16, height), 8, 8, paint);
        paint.setColor(Color.argb(28, 105, 137, 255));
        canvas.drawCircle(785, 255, 250, paint);
        if (character != null) {
            drawBitmapContained(canvas, character, new Rect(565, 22, 940, 518), paint);
            paint.setShader(new android.graphics.LinearGradient(
                    500, 0, 660, 0,
                    new int[] { Color.rgb(12, 17, 31), Color.TRANSPARENT },
                    null, android.graphics.Shader.TileMode.CLAMP));
            canvas.drawRect(500, 0, 665, height, paint);
            paint.setShader(null);
        }

        paint.setColor(Color.rgb(157, 184, 255));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextSize(27);
        canvas.drawText("PRAXI  /  NEW DISTINCTION", 58, 82, paint);

        paint.setColor(Color.WHITE);
        paint.setTextSize(48);
        String heading = achievementName == null ? "Achievement unlocked" : achievementName;
        while (heading.length() > 8 && paint.measureText(heading) > 455) {
            heading = heading.substring(0, heading.length() - 1);
        }
        if (!heading.equals(achievementName)) heading += "…";
        canvas.drawText(heading, 58, 190, paint);

        paint.setColor(Color.rgb(220, 228, 245));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        paint.setTextSize(31);
        int y = 258;
        int offset = 0;
        String message = detail == null ? "" : detail;
        while (offset < message.length() && y < 455) {
            int count = paint.breakText(message, offset, message.length(), true, 455, null);
            if (count <= 0) break;
            int end = offset + count;
            if (end < message.length()) {
                int space = message.lastIndexOf(' ', end);
                if (space > offset) end = space;
            }
            canvas.drawText(message.substring(offset, end).trim(), 58, y, paint);
            offset = end;
            while (offset < message.length() && message.charAt(offset) == ' ') offset++;
            y += 44;
        }

        if (medallion != null) {
            float cx = 500, cy = 410, radius = 72;
            paint.setColor(Color.argb(80, 112, 145, 255));
            canvas.drawCircle(cx, cy, radius + 12, paint);
            paint.setColor(Color.rgb(208, 174, 91));
            canvas.drawCircle(cx, cy, radius + 5, paint);
            paint.setColor(Color.rgb(21, 28, 46));
            canvas.drawCircle(cx, cy, radius, paint);
            int save = canvas.save();
            android.graphics.Path clip = new android.graphics.Path();
            clip.addCircle(cx, cy, radius - 8, android.graphics.Path.Direction.CW);
            canvas.clipPath(clip);
            drawBitmapContained(canvas, medallion,
                    new Rect((int) (cx - radius + 2), (int) (cy - radius + 2),
                            (int) (cx + radius - 2), (int) (cy + radius - 2)), paint);
            canvas.restoreToCount(save);
        }
        return card;
    }

    /** Draw artwork inside a fixed region without changing its aspect ratio. */
    private static void drawBitmapContained(Canvas canvas, Bitmap bitmap, Rect area, Paint paint) {
        float scale = Math.min(area.width() / (float) bitmap.getWidth(),
                area.height() / (float) bitmap.getHeight());
        int drawWidth = Math.max(1, Math.round(bitmap.getWidth() * scale));
        int drawHeight = Math.max(1, Math.round(bitmap.getHeight() * scale));
        int left = area.left + (area.width() - drawWidth) / 2;
        int top = area.top + (area.height() - drawHeight) / 2;
        Rect destination = new Rect(left, top, left + drawWidth, top + drawHeight);
        canvas.drawBitmap(bitmap, new Rect(0, 0, bitmap.getWidth(), bitmap.getHeight()),
                destination, paint);
    }

    private static Bitmap createNotificationCard(Bitmap artwork, String title, String body) {
        final int width = 960;
        final int height = 540;
        Bitmap card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(card);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.rgb(17, 24, 39));
        canvas.drawRoundRect(new RectF(0, 0, width, height), 34, 34, paint);
        paint.setColor(Color.rgb(82, 115, 232));
        canvas.drawRoundRect(new RectF(0, 0, 16, height), 8, 8, paint);

        // Subtle decorative geometry gives the card depth without competing
        // with the message or the character.
        paint.setColor(Color.argb(22, 130, 158, 255));
        canvas.drawCircle(790, 265, 215, paint);
        paint.setColor(Color.argb(18, 157, 184, 255));
        canvas.drawCircle(835, 270, 155, paint);
        paint.setColor(Color.argb(34, 157, 184, 255));
        for (int x = 690; x <= 930; x += 40) {
            for (int y = 55; y <= 485; y += 40) {
                canvas.drawCircle(x, y, 2.2f, paint);
            }
        }

        if (artwork != null) {
            // Contain the full source image in a fixed character area. Never
            // stretch it to the card's aspect ratio.
            Rect area = new Rect(625, 38, 930, 502);
            paint.setColor(Color.WHITE);
            paint.setAlpha(255);
            paint.setShader(null);
            drawBitmapContained(canvas, artwork, area, paint);
            paint.setShader(new android.graphics.LinearGradient(
                    565, 0, 700, 0,
                    new int[] { Color.rgb(17, 24, 39), Color.TRANSPARENT },
                    null, android.graphics.Shader.TileMode.CLAMP));
            canvas.drawRect(565, 0, 705, height, paint);
            paint.setShader(null);
        }

        paint.setColor(Color.rgb(157, 184, 255));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextSize(28);
        canvas.drawText("PRAXI  /  A LITTLE CHECK-IN", 58, 92, paint);

        paint.setColor(Color.WHITE);
        paint.setTextSize(48);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        String heading = title == null ? "Praxi" : title;
        if (paint.measureText(heading) > 500) {
            while (heading.length() > 8 && paint.measureText(heading + "...") > 500) {
                heading = heading.substring(0, heading.length() - 1);
            }
            heading += "...";
        }
        canvas.drawText(heading, 58, 190, paint);

        paint.setColor(Color.rgb(226, 232, 244));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        paint.setTextSize(34);
        String message = body == null ? "" : body;
        int y = 265;
        int offset = 0;
        while (offset < message.length() && y < 455) {
            int count = paint.breakText(message, offset, message.length(), true, 480, null);
            if (count <= 0) break;
            int end = offset + count;
            if (end < message.length()) {
                int space = message.lastIndexOf(' ', end);
                if (space > offset) end = space;
            }
            canvas.drawText(message.substring(offset, end).trim(), 58, y, paint);
            offset = end;
            while (offset < message.length() && message.charAt(offset) == ' ') offset++;
            y += 48;
        }
        return card;
    }

    private static Bitmap createCompletionCard(Bitmap artwork, int streak, String topic) {
        final int width = 960;
        final int height = 540;
        Bitmap card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(card);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.rgb(17, 24, 39));
        canvas.drawRoundRect(new RectF(0, 0, width, height), 34, 34, paint);

        paint.setColor(Color.rgb(82, 115, 232));
        canvas.drawRoundRect(new RectF(0, 0, 18, height), 9, 9, paint);

        paint.setColor(Color.argb(22, 130, 158, 255));
        canvas.drawCircle(790, 265, 215, paint);
        paint.setColor(Color.argb(18, 157, 184, 255));
        canvas.drawCircle(835, 270, 155, paint);
        if (artwork != null) {
            Rect area = new Rect(625, 38, 930, 502);
            paint.setColor(Color.WHITE);
            paint.setAlpha(255);
            paint.setShader(null);
            drawBitmapContained(canvas, artwork, area, paint);
            paint.setShader(new android.graphics.LinearGradient(
                    565, 0, 700, 0,
                    new int[] { Color.rgb(17, 24, 39), Color.TRANSPARENT },
                    null, android.graphics.Shader.TileMode.CLAMP));
            canvas.drawRect(565, 0, 705, height, paint);
            paint.setShader(null);
        }

        paint.setColor(Color.rgb(157, 184, 255));
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextSize(30);
        canvas.drawText("PRAXI  /  RHAPSODY", 64, 92, paint);

        paint.setColor(Color.WHITE);
        paint.setTextSize(58);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        canvas.drawText("Reading complete!", 64, 205, paint);

        paint.setColor(Color.rgb(235, 239, 249));
        paint.setTextSize(38);
        canvas.drawText(streak + "-day streak", 64, 282, paint);

        paint.setColor(Color.rgb(190, 201, 226));
        paint.setTextSize(26);
        String safeTopic = topic == null ? "" : topic.trim();
        if (safeTopic.length() > 38) safeTopic = safeTopic.substring(0, 35) + "...";
        if (!safeTopic.isEmpty()) canvas.drawText(safeTopic, 64, 355, paint);
        canvas.drawText("Keep growing, one day at a time.", 64, 430, paint);
        return card;
    }

    /** Re-post a reminder from its one-off snooze alarm. */
    public static void postSnoozed(Context ctx, String type) {
        SharedPreferences p = prefs(ctx);
        if (type == null || !p.getBoolean("rem_enabled_" + type, false)) {
            return;
        }
        if (!isQuietNow(p)) {
            post(ctx, type);
        }
    }

    /** Schedule a one-off snooze without changing the recurring reminder. */
    private static PendingIntent snoozeIntent(Context ctx, String type) {
        Intent intent = new Intent(ctx, ReminderReceiver.class);
        intent.setAction("com.praxi.mobile.REMINDER_SNOOZE");
        intent.putExtra(EXTRA_TYPE, type);
        intent.putExtra(EXTRA_SNOOZE, true);
        return PendingIntent.getBroadcast(
                ctx,
                requestCode(type) + 500,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /** Called when the user taps the notification's snooze action. */
    public static void requestSnooze(Context ctx, String type) {
        NotificationManager manager =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(requestCode(type));
        }
        scheduleSnooze(ctx, type);
    }

    private static PendingIntent snoozeRequestIntent(Context ctx, String type) {
        Intent intent = new Intent(ctx, ReminderReceiver.class);
        intent.setAction("com.praxi.mobile.REMINDER_SNOOZE_REQUEST");
        intent.putExtra(EXTRA_TYPE, type);
        intent.putExtra(EXTRA_SNOOZE_REQUEST, true);
        return PendingIntent.getBroadcast(
                ctx,
                requestCode(type) + 600,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleSnooze(Context ctx, String type) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long triggerAt = System.currentTimeMillis() + SNOOZE_DELAY_MS;
        PendingIntent pending = snoozeIntent(ctx, type);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                    || am.canScheduleExactAlarms())) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending);
                return;
            }
        } catch (SecurityException ignored) {
            // Fall back to an inexact alarm if exact alarms are unavailable.
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending);
    }

    // ---------------------------------------------------------------
    // Scheduling
    // ---------------------------------------------------------------

    public static void schedule(Context ctx, JSONObject settings, JSONObject messages) {
        ensureChannel(ctx);
        cancelAll(ctx);

        SharedPreferences p = prefs(ctx);
        SharedPreferences.Editor e = p.edit();

        e.putString("rem_messages", messages == null ? "{}" : messages.toString());
        e.putString("user_name", settings == null ? "" : settings.optString("userName", "").trim());
        e.putBoolean("rem_sound_enabled",
                settings == null || settings.optBoolean("soundEnabled", true));

        JSONObject reminders = settings != null ? settings.optJSONObject("reminders") : null;
        JSONObject quiet = settings != null ? settings.optJSONObject("quietHours") : null;

        int breakMin = clamp(settings != null ? settings.optInt("breakIntervalMinutes", 20) : 20, 1, 240);
        int workMin = settings != null && settings.has("workIntervalMinutes")
                ? clamp(settings.optInt("workIntervalMinutes", 120), 1, 720)
                : clamp(settings != null ? settings.optInt("workIntervalHours", 2) : 2, 1, 12) * 60;
        int rhapsMin = settings != null && settings.has("rhapsodyIntervalMinutes")
                ? clamp(settings.optInt("rhapsodyIntervalMinutes", 60), 1, 720)
                : clamp(settings != null ? settings.optInt("rhapsodyIntervalHours", 1) : 1, 1, 12) * 60;
        String rhapsStart = settings != null
                ? settings.optString("rhapsodyStartTime", "07:00")
                : "07:00";

        e.putBoolean("quiet_enabled", quiet != null && quiet.optBoolean("enabled", false));
        e.putString("quiet_start", quiet != null ? quiet.optString("start", "22:00") : "22:00");
        e.putString("quiet_end", quiet != null ? quiet.optString("end", "07:00") : "07:00");

        e.putString("rem_rhapsody_start", rhapsStart);
        e.putLong("rem_interval_" + TYPE_BREAKS, breakMin * 60_000L);
        e.putLong("rem_interval_" + TYPE_WORK, workMin * 60_000L);
        e.putLong("rem_interval_" + TYPE_RHAPSODY, rhapsMin * 60_000L);
        e.putLong("rem_interval_" + TYPE_GREETINGS, 0L);

        long now = System.currentTimeMillis();

        for (String type : ALL_TYPES) {
            boolean on = TYPE_WEEKLY_INSIGHTS.equals(type)
                    ? (reminders == null || !reminders.has(type) || isEnabled(reminders, type))
                    : isEnabled(reminders, type);
            e.putBoolean("rem_enabled_" + type, on);

            if (!on) {
                e.remove("rem_next_" + type);
                continue;
            }

            long next;
            if (TYPE_RHAPSODY.equals(type)) {
                next = hasReadRhapsodyToday(p)
                        ? tomorrowRhapsodyStart(now, rhapsStart)
                        : nextRhapsodyStart(now, rhapsStart);
            } else if (TYPE_GREETINGS.equals(type)) {
                next = nextGreeting(now);
            } else if (TYPE_WORK.equals(type)) {
                next = now + workMin * 60_000L;
            } else if (TYPE_WEEKLY_INSIGHTS.equals(type)) {
                next = nextWeeklyInsights(now);
            } else {
                next = now + breakMin * 60_000L;
            }

            e.putLong("rem_next_" + type, next);
            setAlarm(ctx, type, next);
        }

        e.apply();
        boolean companionEnabled = settings != null
                ? settings.optBoolean("floatingCompanionEnabled", false)
                : p.getBoolean("floatingCompanionEnabled", false);
        int companionMinutes = settings != null && settings.has("floatingCompanionIntervalMinutes")
                ? clamp(settings.optInt("floatingCompanionIntervalMinutes", 240), 1, 720)
                : clamp(settings != null ? settings.optInt("floatingCompanionIntervalHours", 4) : 4, 1, 12) * 60;
        scheduleCasualCompanion(ctx, companionEnabled, companionMinutes);
    }

    /** Called by {@link ReminderReceiver} when an alarm fires. */
    public static void onFired(Context ctx, String type) {
        SharedPreferences p = prefs(ctx);
        if (TYPE_COMPANION_CASUAL.equals(type)) {
            if (!p.getBoolean("floatingCompanionEnabled", false)) return;
        message = personalize(ctx, message);
            long now = System.currentTimeMillis();
            if (!isQuietNow(p)) {
                JSONObject messages = parseJson(p.getString("rem_messages", "{}"));
                summonFloatingCompanion(ctx, greetingMessage(messages), "home", TYPE_GREETINGS);
            }
            long interval = p.getLong("companion_casual_interval_ms", 4L * 3_600_000L);
            if (interval < 60_000L) interval = 60_000L;
            long next = nextCasualCompanionAt(now, interval);
            p.edit().putLong("companion_casual_next", next).apply();
            setAlarm(ctx, TYPE_COMPANION_CASUAL, next);
            return;
        }
        if (type == null || !p.getBoolean("rem_enabled_" + type, false)) {
            return;
        }

        long now = System.currentTimeMillis();

        boolean rhapsodyAlreadyRead = TYPE_RHAPSODY.equals(type) && hasReadRhapsodyToday(p);
        if (!rhapsodyAlreadyRead && !isQuietNow(p)) {
            post(ctx, type);
        }

        long next;
        if (TYPE_WEEKLY_INSIGHTS.equals(type)) {
            next = nextWeeklyInsights(now + 1000L);
        } else if (TYPE_GREETINGS.equals(type)) {
            next = nextGreeting(now);
        } else if (TYPE_RHAPSODY.equals(type)) {
            if (rhapsodyAlreadyRead) {
                next = nextRhapsodyStart(now, p.getString("rem_rhapsody_start", "07:00"));
            } else {
                long interval = p.getLong("rem_interval_" + type, 3_600_000L);
                if (interval <= 0) interval = 3_600_000L;
                next = now + interval;
            }
            // Stop nagging overnight: wrap back to tomorrow's start.
            Calendar c = Calendar.getInstance();
            if (c.get(Calendar.HOUR_OF_DAY) >= RHAPSODY_DAY_END_HOUR) {
                next = nextRhapsodyStart(
                        now,
                        p.getString("rem_rhapsody_start", "07:00")
                );
            }
        } else {
            long interval = p.getLong("rem_interval_" + type, 0L);
            if (interval <= 0) interval = 3_600_000L;
            next = now + interval;
        }

        p.edit().putLong("rem_next_" + type, next).apply();
        setAlarm(ctx, type, next);
    }

    public static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (String type : ALL_TYPES) {
            am.cancel(alarmIntent(ctx, type));
            am.cancel(snoozeIntent(ctx, type));
        }
        am.cancel(alarmIntent(ctx, TYPE_COMPANION_CASUAL));
    }

    /**
     * Return the actual next-alarm state used by Android, not a UI-generated
     * estimate. The Notifications page uses this snapshot as its source of truth.
     */
    public static String getScheduleSnapshot(Context ctx) {
        SharedPreferences p = prefs(ctx);
        JSONObject snapshot = new JSONObject();
        JSONArray items = new JSONArray();
        long now = System.currentTimeMillis();
        try {
            snapshot.put("checkedAt", now);
            snapshot.put("rhapsodyReadToday", hasReadRhapsodyToday(p));
            JSONObject quiet = new JSONObject();
            quiet.put("enabled", p.getBoolean("quiet_enabled", false));
            quiet.put("start", p.getString("quiet_start", "22:00"));
            quiet.put("end", p.getString("quiet_end", "07:00"));
            snapshot.put("quietHours", quiet);

            for (String type : ALL_TYPES) {
                JSONObject item = new JSONObject();
                boolean enabled = p.getBoolean("rem_enabled_" + type, false);
                long nextAt = enabled ? p.getLong("rem_next_" + type, 0L) : 0L;
                item.put("type", type);
                item.put("enabled", enabled);
                item.put("nextAt", nextAt);
                item.put("intervalMs", p.getLong("rem_interval_" + type, 0L));
                item.put("title",
                        TYPE_BREAKS.equals(type) ? "Break reminders"
                        : TYPE_RHAPSODY.equals(type) ? "Rhapsody reminders"
                        : TYPE_GREETINGS.equals(type) ? "Greetings"
                        : TYPE_WEEKLY_INSIGHTS.equals(type) ? "Weekly growth review"
                        : "Work check-ins");
                item.put("state", !enabled ? "off" : nextAt > now ? "scheduled" : "awaiting");
                items.put(item);
            }
            snapshot.put("items", items);
            snapshot.put("history", new JSONArray(p.getString("notification_history", "[]")));
        } catch (Exception ignored) {
            // Return the most useful partial snapshot available.
        }
        return snapshot.toString();
    }

    /** Persist a compact record only after a notification has been posted. */
    public static void recordDelivery(Context ctx, String type, String title, String message) {
        SharedPreferences p = prefs(ctx);
        try {
            JSONArray previous = new JSONArray(p.getString("notification_history", "[]"));
            JSONArray history = new JSONArray();
            int first = Math.max(0, previous.length() - 29);
            for (int i = first; i < previous.length(); i++) {
                history.put(previous.get(i));
            }
            JSONObject entry = new JSONObject();
            entry.put("type", type == null ? "general" : type);
            entry.put("title", title == null ? "Praxi" : title);
            entry.put("message", message == null ? "" : message);
            entry.put("timestamp", System.currentTimeMillis());
            history.put(entry);
            p.edit().putString("notification_history", history.toString()).apply();
        } catch (Exception ignored) {
            // History is helpful but must never interrupt notification delivery.
        }
    }

    // ---------------------------------------------------------------
    // Posting
    // ---------------------------------------------------------------

    private static void post(Context ctx, String type) {
        JSONObject messages = parseJson(prefs(ctx).getString("rem_messages", "{}"));

        String title;
        String text;
        String route = "home";

        if (TYPE_WEEKLY_INSIGHTS.equals(type)) {
            title = "\uD83D\uDCCA Your weekly growth review";
            text = "Your review of last week is ready. Open Praxi to see your recorded progress, patterns and milestones.";
            route = "growth";
        } else if (TYPE_RHAPSODY.equals(type)) {
            title = "\uD83D\uDCD6 Rhapsody of Realities";
            int streak = currentRhapsodyStreak(ctx);
            text = streak > 0
                    ? "Your " + streak + "-day reading streak is waiting. Have you read today's Rhapsody?"
                    : pick(messages.optJSONArray("rhapsody"), "Have you read today's Rhapsody?");
            route = "rhapsody";
        } else if (TYPE_BREAKS.equals(type)) {
            title = "\u2615 Time for a break";
            text = pick(messages.optJSONArray("breaks"), "Take five. You're doing well.");
        } else if (TYPE_WORK.equals(type)) {
            title = "\uD83D\uDCBC Work check-in";
            text = pick(messages.optJSONArray("work"), "Still going? Keep at it.");
        } else {
            title = "\uD83D\uDC4B Praxi";
            text = greetingMessage(messages);
        }

        show(ctx, type, title, text, route);
        if (!TYPE_GREETINGS.equals(type)) {
            summonFloatingCompanion(ctx, text, route, type);
        }
    }

    private static int currentRhapsodyStreak(Context ctx) {
        try {
            String json = PraxiGoalsWidgetProvider.getMirroredData(ctx);
            if (json == null) return 0;
            return Math.max(0, new JSONObject(json).optInt("rhapsodyStreak", 0));
        } catch (Exception ignored) {
            return 0;
        }
    }

    /**
     * When the user has opted in, scheduled reminders bring the full
     * companion directly onto the screen. The service is already running
     * in the foreground while this preference is enabled.
     */
    private static void summonFloatingCompanion(Context ctx, String message, String route, String type) {
        SharedPreferences p = ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("floatingCompanionEnabled", false)) return;
        if (Build.VERSION.SDK_INT >= 23 && !android.provider.Settings.canDrawOverlays(ctx)) return;
        try {
            Intent summon = new Intent(ctx, FloatingCompanionService.class);
            summon.setAction("SHOW_SCHEDULED");
            summon.putExtra("praxi_message", message);
            summon.putExtra("praxi_route", route);
            summon.putExtra("praxi_event_id", eventIdForReminder(type));
            summon.putExtra("praxi_artwork", companionArtworkForReminder(type));
            ctx.startService(summon);
        } catch (IllegalStateException ignored) {
            // The OS may have stopped the opted-in service; the notification remains available.
        } catch (SecurityException ignored) {
            // Overlay permission can be revoked independently in Android Settings.
        }
    }

    private static String personalize(Context ctx, String value) {
        String name = prefs(ctx).getString("user_name", "").trim();
        if (name.isEmpty()) name = "there";
        return String.valueOf(value == null ? "" : value)
                .replace("{{name}}", name).replace("{name}", name)
                .replaceAll("(?i)\\bXavier\\b", java.util.regex.Matcher.quoteReplacement(name));
    }

    private static String companionArtworkForReminder(String type) {
        if (TYPE_RHAPSODY.equals(type)) return "morningAwake2.png";
        if (TYPE_BREAKS.equals(type)) return "afternoonChill.png";
        if (TYPE_WORK.equals(type)) return "afternoonFocused.png";

        switch (periodKey(Calendar.getInstance().get(Calendar.HOUR_OF_DAY))) {
            case "lateNight": return "praxi-deep sleep.png";
            case "earlyMorning":
            case "lateMorning": return "morningAwake.png";
            case "earlyAfternoon":
            case "lateAfternoon": return "afternoonCurious.png";
            case "evening": return "eveningReflective.png";
            case "veryLate":
            case "night": return "nightCalm.png";
            default: return "morningAwake.png";
        }
    }

    /**
     * Select the native artwork for a reminder. These resource choices mirror
     * the event IDs and artwork families in www/js/personality.js.
     */
    private static int notificationArtwork(String type) {
        if (TYPE_WEEKLY_INSIGHTS.equals(type)) {
            return R.drawable.praxi_morning_awake;
        }
        if (TYPE_RHAPSODY.equals(type)) {
            return R.drawable.praxi_morning_awake2;
        }
        if (TYPE_BREAKS.equals(type)) {
            return R.drawable.praxi_afternoon_chill;
        }
        if (TYPE_WORK.equals(type)) {
            return R.drawable.praxi_afternoon_focused;
        }

        String period = periodKey(Calendar.getInstance().get(Calendar.HOUR_OF_DAY));
        switch (period) {
            case "lateNight":
                return R.drawable.praxi_deep_sleep;
            case "earlyMorning":
            case "lateMorning":
                return R.drawable.praxi_morning_awake;
            case "earlyAfternoon":
            case "lateAfternoon":
                return R.drawable.praxi_afternoon_curious;
            case "evening":
                return R.drawable.praxi_evening_reflective;
            case "veryLate":
            case "night":
                return R.drawable.praxi_night_calm;
            default:
                return R.drawable.praxi_morning_awake;
        }
    }

    /** Decode the shared Praxi celebration PNG from the same bundled asset used by the WebView. */
    private static Bitmap decodeNotificationAsset(Context ctx, String assetName) {
        String path = "public/assets/" + assetName;
        try (InputStream boundsStream = ctx.getAssets().open(path)) {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeStream(boundsStream, null, bounds);
            BitmapFactory.Options options = new BitmapFactory.Options();
            int largest = Math.max(bounds.outWidth, bounds.outHeight);
            int sample = 1;
            while (largest / (sample * 2) >= 512) sample *= 2;
            options.inSampleSize = sample;
            options.inPreferredConfig = Bitmap.Config.ARGB_8888;
            try (InputStream imageStream = ctx.getAssets().open(path)) {
                return BitmapFactory.decodeStream(imageStream, null, options);
            }
        } catch (Exception error) {
            android.util.Log.w("PraxiNotifications", "Could not load shared celebration artwork: " + assetName, error);
            return null;
        }
    }

    /** Decode artwork at a modest size for notification memory efficiency. */
    private static Bitmap decodeNotificationArtwork(Context ctx, int resourceId) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeResource(ctx.getResources(), resourceId, bounds);

        BitmapFactory.Options options = new BitmapFactory.Options();
        int largest = Math.max(bounds.outWidth, bounds.outHeight);
        int sample = 1;
        while (largest / (sample * 2) >= 512) {
            sample *= 2;
        }
        options.inSampleSize = sample;
        options.inPreferredConfig = Bitmap.Config.RGB_565;
        return BitmapFactory.decodeResource(ctx.getResources(), resourceId, options);
    }

    /** Stable event identifier shared with the web personality registry. */
    private static String eventIdForReminder(String type) {
        if (TYPE_WEEKLY_INSIGHTS.equals(type)) return "growth.weeklyReview";
        if (TYPE_RHAPSODY.equals(type)) return "reminder.rhapsody";
        if (TYPE_BREAKS.equals(type)) return "reminder.break";
        if (TYPE_WEEKLY_INSIGHTS.equals(type)) return "growth.weeklyReview";
        if (TYPE_WORK.equals(type)) return "reminder.work";
        if (TYPE_GREETINGS.equals(type)) {
            return "greeting.time." + periodKey(
                    Calendar.getInstance().get(Calendar.HOUR_OF_DAY));
        }
        return "default";
    }

    private static void show(Context ctx, String type, String title, String text, String route) {
        title = personalize(ctx, title);
        text = personalize(ctx, text);
        ensureChannel(ctx, type);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("praxi_route", route);
        open.putExtra("praxi_event_id", eventIdForReminder(type));

        PendingIntent content = PendingIntent.getActivity(
                ctx,
                requestCode(type) + 100,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Bitmap artwork = decodeNotificationArtwork(
                ctx, notificationArtwork(type));
        Bitmap card = createNotificationCard(artwork, title, text);

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(ctx, channelId(ctx, type))
                        .setSmallIcon(R.drawable.ic_praxi_notify)
                        .setLargeIcon(artwork)
                        .setContentTitle(title)
                        .setContentText(text)
                         .setStyle(new NotificationCompat.BigPictureStyle()
                                .bigPicture(card)
                                .bigLargeIcon((Bitmap) null)
                                .setSummaryText(text))
                        .setAutoCancel(true)
                        .setContentIntent(content)
                        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                        .addAction(new NotificationCompat.Action.Builder(
                                R.drawable.ic_praxi_notify,
                                "Snooze 10 min",
                                snoozeRequestIntent(ctx, type)
                        ).build());

        applyLegacyNotificationSound(builder, ctx, type);
        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            // Give each test its own ID so repeated taps are fresh alerts, not silent in-place updates.
            int notificationId = "test".equals(type)
                    ? 30_000 + (int) (System.currentTimeMillis() % 1_000_000L)
                    : requestCode(type);
            nm.notify(notificationId, builder.build());
            recordDelivery(ctx, type, title, text);
        }
    }

    public static void ensureChannel(Context ctx) {
        ensureChannel(ctx, "default");
    }

    private static int soundResourceForType(String type) {
        if (TYPE_RHAPSODY.equals(type)) return R.raw.praxi_rhapsody_ring;
        if ("celebration".equals(type)) return R.raw.praxi_celebration_ring;
        return R.raw.praxi_default_notification;
    }

    private static void applyLegacyNotificationSound(NotificationCompat.Builder builder,
                                                     Context ctx, String type) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) return;
        if (!prefs(ctx).getBoolean("rem_sound_enabled", true)) {
            builder.setSound(null);
            return;
        }
        Uri sound = Uri.parse("android.resource://" + ctx.getPackageName()
                + "/" + soundResourceForType(type));
        builder.setSound(sound).setVibrate(new long[] { 0, 250, 150, 250 });
    }

    private static String channelId(Context ctx, String type) {
        boolean enabled = prefs(ctx).getBoolean("rem_sound_enabled", true);
        String safeType = type == null ? "default" : type.replaceAll("[^a-zA-Z0-9_]", "_");
        return "praxi_reminders_v6_" + safeType + (enabled ? "_sound" : "_silent");
    }

    private static void ensureChannel(Context ctx, String type) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        String id = channelId(ctx, type);
        if (nm.getNotificationChannel(id) != null) return;

        boolean enabled = prefs(ctx).getBoolean("rem_sound_enabled", true);
        NotificationChannel channel = new NotificationChannel(
                id,
                "Praxi " + ("celebration".equals(type) ? "celebrations"
                        : TYPE_RHAPSODY.equals(type) ? "Rhapsody reminders"
                        : TYPE_BREAKS.equals(type) ? "break reminders"
                        : "notifications"),
                NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Praxi notifications with their matching sound effects.");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 250, 150, 250 });
        if (enabled) {
            Uri sound = Uri.parse("android.resource://" + ctx.getPackageName()
                    + "/" + soundResourceForType(type));
            AudioAttributes attributes = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(sound, attributes);
        } else {
            channel.setSound(null, null);
        }
        nm.createNotificationChannel(channel);
    }

    /** Schedule casual full-body greetings independently of notification reminders. */
    private static void scheduleCasualCompanion(Context ctx, boolean enabled, int intervalMinutes) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pending = alarmIntent(ctx, TYPE_COMPANION_CASUAL);
        if (!enabled) {
            am.cancel(pending);
            prefs(ctx).edit().remove("companion_casual_next").apply();
            return;
        }
        long interval = clamp(intervalMinutes, 1, 720) * 60_000L;
        long next = nextCasualCompanionAt(System.currentTimeMillis(), interval);
        prefs(ctx).edit().putLong("companion_casual_interval_ms", interval)
                .putLong("companion_casual_next", next).apply();
        setAlarm(ctx, TYPE_COMPANION_CASUAL, next);
    }

    /** Keep casual pop-ups in the daytime window, 9 AM through 9 PM. */
    private static long nextCasualCompanionAt(long now, long intervalMs) {
        Calendar candidate = Calendar.getInstance();
        candidate.setTimeInMillis(now + intervalMs);
        int hour = candidate.get(Calendar.HOUR_OF_DAY);
        if (hour >= 21 || hour < 9) {
            if (hour >= 21) candidate.add(Calendar.DAY_OF_YEAR, 1);
            candidate.set(Calendar.HOUR_OF_DAY, 9);
            candidate.set(Calendar.MINUTE, 0);
            candidate.set(Calendar.SECOND, 0);
            candidate.set(Calendar.MILLISECOND, 0);
        }
        return candidate.getTimeInMillis();
    }

    // ---------------------------------------------------------------
    // Alarms
    // ---------------------------------------------------------------

    private static void setAlarm(Context ctx, String type, long triggerAt) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        PendingIntent pi = alarmIntent(ctx, type);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                boolean exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                        || am.canScheduleExactAlarms();
                if (exact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    return;
                }
            }
        } catch (SecurityException ignored) {
            // Exact alarms not permitted; fall through to the inexact one.
        }

        // Inexact but needs no special permission at all.
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
    }

    private static PendingIntent alarmIntent(Context ctx, String type) {
        Intent intent = new Intent(ctx, ReminderReceiver.class);
        intent.setAction("com.praxi.mobile.REMINDER");
        intent.putExtra(EXTRA_TYPE, type);
        return PendingIntent.getBroadcast(
                ctx,
                requestCode(type),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    private static boolean isEnabled(JSONObject reminders, String type) {
        if (reminders == null) return false;
        Object value = reminders.opt(type);
        if (value instanceof JSONObject) {
            return ((JSONObject) value).optBoolean("enabled", false);
        }
        if (value instanceof Boolean) {
            return (Boolean) value;
        }
        return false;
    }

    private static boolean isQuietNow(SharedPreferences p) {
        if (!p.getBoolean("quiet_enabled", false)) return false;

        int[] start = parseTime(p.getString("quiet_start", "22:00"), 22, 0);
        int[] end = parseTime(p.getString("quiet_end", "07:00"), 7, 0);

        Calendar now = Calendar.getInstance();
        int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int startMin = start[0] * 60 + start[1];
        int endMin = end[0] * 60 + end[1];

        if (startMin == endMin) return false;
        if (startMin < endMin) return nowMin >= startMin && nowMin < endMin;
        // Wraps midnight (e.g. 22:00 -> 07:00).
        return nowMin >= startMin || nowMin < endMin;
    }

    private static long tomorrowRhapsodyStart(long now, String start) {
        int[] hm = parseTime(start, 7, 0);
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(now);
        c.add(Calendar.DAY_OF_YEAR, 1);
        c.set(Calendar.HOUR_OF_DAY, hm[0]);
        c.set(Calendar.MINUTE, hm[1]);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    private static long nextRhapsodyStart(long now, String start) {
        int[] hm = parseTime(start, 7, 0);
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(now);
        c.set(Calendar.HOUR_OF_DAY, hm[0]);
        c.set(Calendar.MINUTE, hm[1]);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (c.getTimeInMillis() <= now) {
            c.add(Calendar.DAY_OF_YEAR, 1);
        }
        return c.getTimeInMillis();
    }

    private static long nextWeeklyInsights(long now) {
        Calendar next = Calendar.getInstance();
        next.setTimeInMillis(now);
        next.set(Calendar.HOUR_OF_DAY, 9);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        int daysUntilMonday = (Calendar.MONDAY - next.get(Calendar.DAY_OF_WEEK) + 7) % 7;
        next.add(Calendar.DAY_OF_YEAR, daysUntilMonday);
        if (next.getTimeInMillis() <= now) next.add(Calendar.DAY_OF_YEAR, 7);
        return next.getTimeInMillis();
    }

    private static long nextGreeting(long now) {
        long best = Long.MAX_VALUE;
        // One greeting at the opening of each distinct part of the day.
        // The user controls this entire stream with the Greetings toggle.
        int[][] slots = {
                { 0, 0 }, { 5, 0 }, { 8, 0 }, { 12, 0 },
                { 14, 0 }, { 17, 0 }, { 20, 0 }, { 22, 0 }
        };
        for (int[] hm : slots) {
            Calendar c = Calendar.getInstance();
            c.setTimeInMillis(now);
            c.set(Calendar.HOUR_OF_DAY, hm[0]);
            c.set(Calendar.MINUTE, hm[1]);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            if (c.getTimeInMillis() <= now) {
                c.add(Calendar.DAY_OF_YEAR, 1);
            }
            best = Math.min(best, c.getTimeInMillis());
        }
        return best;
    }

    private static String greetingMessage(JSONObject messages) {
        if (messages == null) return "Hello from Praxi. \uD83D\uDC4B";

        String key = periodKey(Calendar.getInstance().get(Calendar.HOUR_OF_DAY));
        JSONObject time = messages.optJSONObject("timeMessages");
        if (time != null) {
            String m = pick(time.optJSONArray(key), null);
            if (m != null) return m;
        }

        String g = pick(messages.optJSONArray("greetings"), null);
        return g != null ? g : "Hello from Praxi. \uD83D\uDC4B";
    }

    private static String periodKey(int hour) {
        if (hour < 5) return "lateNight";
        if (hour < 8) return "earlyMorning";
        if (hour < 12) return "lateMorning";
        if (hour < 14) return "earlyAfternoon";
        if (hour < 17) return "lateAfternoon";
        if (hour < 20) return "evening";
        if (hour < 22) return "veryLate";
        return "night";
    }

    private static String pick(JSONArray pool, String fallback) {
        if (pool == null || pool.length() == 0) return fallback;
        return pool.optString(new Random().nextInt(pool.length()), fallback);
    }

    private static JSONObject parseJson(String json) {
        try {
            return new JSONObject(json == null ? "{}" : json);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static int[] parseTime(String value, int defHour, int defMin) {
        try {
            String[] parts = String.valueOf(value).split(":");
            int h = Integer.parseInt(parts[0].trim());
            int m = parts.length > 1 ? Integer.parseInt(parts[1].trim()) : 0;
            return new int[] { clamp(h, 0, 23), clamp(m, 0, 59) };
        } catch (Exception e) {
            return new int[] { defHour, defMin };
        }
    }

    private static int clamp(int value, int min, int max) {
        if (value < min) return min;
        if (value > max) return max;
        return value;
    }

    private static int requestCode(String type) {
        if (TYPE_BREAKS.equals(type)) return 2001;
        if (TYPE_RHAPSODY.equals(type)) return 2002;
        if (TYPE_GREETINGS.equals(type)) return 2003;
        if (TYPE_WORK.equals(type)) return 2004;
        if (TYPE_COMPANION_CASUAL.equals(type)) return 2005;
        if (TYPE_WEEKLY_INSIGHTS.equals(type)) return 2006;
        return 2099;
    }
}
