package com.praxi.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Compact launcher widget for Praxi's four most-used destinations. */
public class PraxiQuickActionsWidgetProvider extends AppWidgetProvider {
    private static final String[] ROUTES = {"daily-goals", "rhapsody", "focus", "home"};
    private static final int[] VIEW_IDS = {
            R.id.quick_action_goals,
            R.id.quick_action_rhapsody,
            R.id.quick_action_focus,
            R.id.quick_action_home
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(),
                    R.layout.praxi_widget_quick_actions);
            for (int i = 0; i < ROUTES.length; i++) {
                Intent open = new Intent(context, MainActivity.class);
                open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                open.putExtra("praxi_route", ROUTES[i]);
                PendingIntent pending = PendingIntent.getActivity(
                        context, 7400 + i, open,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                views.setOnClickPendingIntent(VIEW_IDS[i], pending);
            }
            manager.updateAppWidget(widgetId, views);
        }
    }
}
