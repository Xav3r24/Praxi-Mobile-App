package com.praxi.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

/** Responsive launcher widget with two, four, or six Praxi shortcuts. */
public class PraxiQuickActionsWidgetProvider extends AppWidgetProvider {
    private static final String[] ROUTES = {
            "daily-goals", "rhapsody", "focus",
            "quick-notes", "notifications", "home"
    };
    private static final int[] VIEW_IDS = {
            R.id.quick_action_goals,
            R.id.quick_action_rhapsody,
            R.id.quick_action_focus,
            R.id.quick_action_notes,
            R.id.quick_action_notifications,
            R.id.quick_action_home
    };

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
                new ComponentName(context, PraxiQuickActionsWidgetProvider.class));
        for (int id : ids) updateWidget(context, manager, id);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) updateWidget(context, manager, widgetId);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager,
                                          int appWidgetId, Bundle newOptions) {
        updateWidget(context, manager, appWidgetId);
        super.onAppWidgetOptionsChanged(context, manager, appWidgetId, newOptions);
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        Bundle options = manager.getAppWidgetOptions(widgetId);
        int heightDp = options == null ? 120
                : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120);
        int visibleActions = heightDp < 135 ? 2 : heightDp < 205 ? 4 : 6;

        RemoteViews views = new RemoteViews(context.getPackageName(),
                R.layout.praxi_widget_quick_actions);
        views.setViewVisibility(R.id.quick_actions_row_two,
                visibleActions >= 4 ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.quick_actions_row_three,
                visibleActions >= 6 ? View.VISIBLE : View.GONE);

        for (int i = 0; i < ROUTES.length; i++) {
            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            open.putExtra("praxi_route", ROUTES[i]);
            PendingIntent pending = PendingIntent.getActivity(
                    context, 7500 + i, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(VIEW_IDS[i], pending);
        }
        manager.updateAppWidget(widgetId, views);
    }
}
