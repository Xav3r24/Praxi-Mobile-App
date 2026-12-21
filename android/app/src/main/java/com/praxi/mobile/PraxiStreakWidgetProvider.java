package com.praxi.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONObject;
import org.json.JSONArray;

/** Dedicated Rhapsody reading-streak widget. */
public class PraxiStreakWidgetProvider extends AppWidgetProvider {
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
                new ComponentName(context, PraxiStreakWidgetProvider.class));
        for (int id : ids) render(context, manager, id);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id);
    }

    private static void render(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.praxi_widget_streak);
        int streak = 0;
        boolean readToday = false;
        JSONArray week = new JSONArray();
        String json = PraxiGoalsWidgetProvider.getMirroredData(context);
        if (json != null) {
            try {
                JSONObject data = new JSONObject(json);
                streak = Math.max(0, data.optInt("rhapsodyStreak", 0));
                readToday = data.optBoolean("rhapsodyRead", false);
                week = data.optJSONArray("rhapsodyWeek") == null
                        ? new JSONArray() : data.optJSONArray("rhapsodyWeek");
            } catch (Exception ignored) { }
        }
        views.setTextViewText(R.id.widget_streak_value, String.valueOf(streak));
        views.setTextViewText(R.id.widget_streak_caption,
                streak == 1 ? "day of consistency" : "days of consistency");
        StringBuilder marks = new StringBuilder();
        for (int i = 0; i < 7; i++) {
            boolean complete = week.optBoolean(i, false);
            marks.append(complete ? "✓" : "•");
            if (i < 6) marks.append("  ");
        }
        views.setTextViewText(R.id.widget_streak_marks, marks.toString());
        views.setTextViewText(R.id.widget_streak_status,
                readToday ? "Today's Rhapsody completed ✓" : "Today's reading is waiting");
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra("praxi_route", "rhapsody");
        PendingIntent pending = PendingIntent.getActivity(context, 43, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_streak_root, pending);
        manager.updateAppWidget(widgetId, views);
    }
}
