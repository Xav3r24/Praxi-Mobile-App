package com.praxi.mobile;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * Praxi mobile host.
 *
 * Besides loading the web dashboard, this exposes a tiny native
 * bridge (window.PraxiNative) used only to keep the home-screen
 * widget in sync with the "Allow home-screen widget" setting.
 */
public class MainActivity extends BridgeActivity {

    public static final String PREFS = "praxi_native";
    public static final String KEY_WIDGET_ENABLED = "widgetEnabled";
    public static final String KEY_WIDGET_TYPE = "widgetType";
    public static final String WIDGET_DATA_PREFS = "praxi_widget_data";
    public static final String KEY_WIDGET_DATA = "widgetDataJson";

    /** Page to open when launched from a widget button (consumed by the web layer). */
    private String pendingRoute = null;
    private String pendingEventId = null;
    private String pendingAction = null;

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureRoute(intent);
        // The app may already be running, so the web layer has no way
        // to know a widget button / notification asked for a page.
        deliverPendingRoute();
    }

    private void captureRoute(Intent intent) {
        if (intent == null) {
            return;
        }
        String route = intent.getStringExtra("praxi_route");
        String eventId = intent.getStringExtra("praxi_event_id");
        String action = intent.getStringExtra("praxi_action");
        if (route != null && !route.isEmpty()) pendingRoute = route;
        if (eventId != null && !eventId.isEmpty()) pendingEventId = eventId;
        if (action != null && !action.isEmpty()) pendingAction = action;
    }

    /**
     * Ask the running web layer to consume a route that arrived while
     * the app was alive (widget button, notification tap).
     */
    private void deliverPendingRoute() {
        if (pendingRoute == null && pendingEventId == null) {
            return;
        }
        try {
            final WebView webView = getBridge().getWebView();
            if (webView == null) {
                return;
            }
            webView.postDelayed(new Runnable() {
                @Override
                public void run() {
                    try {
                        WebView wv = getBridge().getWebView();
                        if (wv != null) {
                            wv.evaluateJavascript(
                                    "window.PraxiConsumeRoute && window.PraxiConsumeRoute()",
                                    null);
                        }
                    } catch (Exception ignored) {
                        // Page not ready; the next launch will pick it up.
                    }
                }
            }, 350);
        } catch (Exception ignored) {
            // Bridge not ready yet.
        }
    }

    public static boolean isWidgetEnabled(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_WIDGET_ENABLED, true);
    }

    /** Exposed to the web layer as window.PraxiNative. */
    public class WidgetBridge {

        @JavascriptInterface
        public void setWidgetEnabled(boolean enabled) {
            getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_WIDGET_ENABLED, enabled)
                    .apply();
            // Re-render any widgets already placed on the home screen.
            PraxiWidgetProvider.refreshAll(MainActivity.this);
            PraxiGoalsWidgetProvider.refreshAll(MainActivity.this);
            PraxiStreakWidgetProvider.refreshAll(MainActivity.this);
        }

        @JavascriptInterface
        public boolean getWidgetEnabled() {
            return getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .getBoolean(KEY_WIDGET_ENABLED, true);
        }

        /** Which widget type the user selected for the home screen. */
        @JavascriptInterface
        public void setWidgetType(String widgetType) {
            String type = (widgetType == null || widgetType.trim().isEmpty())
                    ? "greetings"
                    : widgetType.trim();
            getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_WIDGET_TYPE, type)
                    .apply();
            PraxiWidgetProvider.refreshAll(MainActivity.this);
            PraxiGoalsWidgetProvider.refreshAll(MainActivity.this);
            PraxiStreakWidgetProvider.refreshAll(MainActivity.this);
        }

        @JavascriptInterface
        public String getWidgetType() {
            return getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .getString(KEY_WIDGET_TYPE, "greetings");
        }

        /**
         * Snapshot of today's goals + Rhapsody status mirrored from the
         * web layer (which owns the data) so widgets can render them.
         */
        @JavascriptInterface
        public void mirrorWidgetData(String payload) {
            if (payload == null) {
                return;
            }
            getSharedPreferences(WIDGET_DATA_PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_WIDGET_DATA, payload)
                    .apply();
            PraxiGoalsWidgetProvider.refreshAll(MainActivity.this);
            PraxiStreakWidgetProvider.refreshAll(MainActivity.this);
        }

        /**
         * Ask the system to pin the selected Praxi widget to the home
         * screen. Returns true when the launcher supports the request
         * (the user still confirms it) and false when it does not.
         */
        @JavascriptInterface
        public boolean requestPinWidget(String widgetType) {
            try {
                if (android.os.Build.VERSION.SDK_INT < 26) {
                    return false;
                }
                AppWidgetManager manager = AppWidgetManager.getInstance(MainActivity.this);
                if (manager == null || !manager.isRequestPinAppWidgetSupported()) {
                    return false;
                }
                Class<?> providerClass;
                if ("daily".equals(widgetType)) {
                    providerClass = PraxiGoalsWidgetProvider.class;
                } else if ("streak".equals(widgetType)) {
                    providerClass = PraxiStreakWidgetProvider.class;
                } else {
                    providerClass = PraxiWidgetProvider.class;
                }
                ComponentName name = new ComponentName(
                        MainActivity.this, providerClass);
                return manager.requestPinAppWidget(name, null, null);
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void openExternal(String url) {
            try {
                Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(view);
            } catch (Exception ignored) {
                // No handler for the link; nothing we can do.
            }
        }

        @JavascriptInterface
        public void setReaderOpen(boolean open) {
            readerOpen = open;
        }

        /**
         * Apply the reminder settings the web layer just saved. The
         * payload is { settings, messages } and drives the phone's
         * whole notification schedule.
         */
        @JavascriptInterface
        public void scheduleReminders(String payload) {
            PraxiNotifications.apply(MainActivity.this, payload);
        }

        /** Actual Android alarm times and recently delivered notifications. */
        @JavascriptInterface
        public String getNotificationSchedule() {
            return PraxiNotifications.getScheduleSnapshot(MainActivity.this);
        }

        /** Save device-awareness preferences and start/stop local usage checks. */
        @JavascriptInterface
        public void setDeviceAwarenessSettings(String payload) {
            PraxiUsageMonitor.saveSettings(MainActivity.this, payload);
        }

        @JavascriptInterface
        public boolean hasUsageAccess() {
            return PraxiUsageMonitor.hasUsageAccess(MainActivity.this);
        }

        @JavascriptInterface
        public void requestUsageAccess() {
            try {
                Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                startActivity(intent);
            } catch (Exception ignored) {
                // The user can enable Usage Access from Android Settings.
            }
        }

        /** Play one of Praxi's original local sound effects when sound is enabled. */
        @JavascriptInterface
        public void playPraxiSound(String kind) {
            SharedPreferences soundPrefs =
                    getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!soundPrefs.getBoolean("rem_sound_enabled", true)) return;
            int resource;
            if ("celebration".equals(kind)) resource = R.raw.praxi_celebration_ring;
            else if ("rhapsody".equals(kind)) resource = R.raw.praxi_rhapsody_ring;
            else if ("sad".equals(kind)) resource = R.raw.praxi_sad_ring;
            else resource = R.raw.praxi_default_notification;
            try {
                MediaPlayer player = MediaPlayer.create(MainActivity.this, resource);
                if (player == null) return;
                player.setOnCompletionListener(MediaPlayer::release);
                player.setOnErrorListener((mediaPlayer, what, extra) -> {
                    mediaPlayer.release();
                    return true;
                });
                player.start();
            } catch (Exception ignored) {}
        }

        /** Post an immediate sample notification. */
        @JavascriptInterface
        public void postTestNotification(String payload) {
            PraxiNotifications.postTest(MainActivity.this, payload);
        }

        /** Post a rich Android notification when a daily goal is completed. */
        @JavascriptInterface
        public void postDailyGoalCompletion(String title, int completed, int total, boolean allCompleted) {
            PraxiNotifications.postDailyGoalCompletion(
                    MainActivity.this, title, completed, total, allCompleted);
        }

        /** Return today's device usage totals for the home activity feed. */
        @JavascriptInterface
        public String getDeviceUsageSummary() {
            return PraxiUsageMonitor.getUsageSummary(MainActivity.this);
        }

        /** Celebrate a Rhapsody entry only after it has been saved successfully. */
        @JavascriptInterface
        public void postRhapsodyCompletion(int streak, String topic) {
            PraxiNotifications.markRhapsodyReadToday(MainActivity.this);
            PraxiNotifications.postRhapsodyCompletion(MainActivity.this, streak, topic);
        }

        /** Show the floating character in response to an in-app completion event. */
        @JavascriptInterface
        public void showFloatingCompanion(String message, String route,
                                          String artwork, boolean showRhapsodyAction) {
            SharedPreferences companionPrefs =
                    getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (!companionPrefs.getBoolean("floatingCompanionEnabled", false)) return;
            // Suppress accidental duplicate completion callbacks without
            // blocking a different achievement or a deliberate manual summon.
            String eventKey = String.valueOf(route) + "|" + String.valueOf(message);
            long now = System.currentTimeMillis();
            String previousKey = companionPrefs.getString("lastCompanionEventKey", "");
            long previousAt = companionPrefs.getLong("lastCompanionEventAt", 0L);
            if (eventKey.equals(previousKey) && now - previousAt < 120000L) return;
            companionPrefs.edit()
                    .putString("lastCompanionEventKey", eventKey)
                    .putLong("lastCompanionEventAt", now)
                    .apply();
            Intent summon = new Intent(MainActivity.this, FloatingCompanionService.class);
            summon.setAction("SHOW_EVENT");
            summon.putExtra("praxi_message", message);
            summon.putExtra("praxi_route", route);
            summon.putExtra("praxi_artwork", artwork);
            summon.putExtra("praxi_show_rhapsody_action", showRhapsodyAction);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(summon);
            else startService(summon);
        }

        @JavascriptInterface
        public boolean canDrawOverlays() {
            return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(MainActivity.this)) {
                try {
                    Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                    startActivity(intent);
                } catch (Exception ignored) {}
            }
        }

        @JavascriptInterface
        public void setFloatingCompanionPosition(float horizontal, float vertical,
                                                  int eyeSize, float petSize, float speed) {
            float h = Math.max(0f, Math.min(100f, horizontal));
            float v = Math.max(0f, Math.min(100f, vertical));
            float p = Math.max(0.55f, Math.min(1.35f, petSize));
            float s = Math.max(0.5f, Math.min(2f, speed));
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putFloat("companionHorizontal", h)
                .putFloat("companionVertical", v)
                .putInt("companionEyeSize", Math.max(50, Math.min(180, eyeSize)))
                .putFloat("companionPetScale", p)
                .putFloat("companionAnimationSpeed", s)
                .apply();
            if (getSharedPreferences(PREFS, MODE_PRIVATE)
                    .getBoolean("floatingCompanionEnabled", false)) {
                Intent update = new Intent(MainActivity.this, FloatingCompanionService.class);
                update.setAction("UPDATE_POSITION");
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(update);
                else startService(update);
            }
        }

        @JavascriptInterface
        public boolean setFloatingCompanionEnabled(boolean enabled) {
            if (enabled) {
                if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(MainActivity.this)) {
                    requestOverlayPermission();
                    return false;
                }
                getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putBoolean("floatingCompanionEnabled", true).apply();
                Intent service = new Intent(MainActivity.this, FloatingCompanionService.class);
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
                else startService(service);
                return true;
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putBoolean("floatingCompanionEnabled", false).apply();
            stopService(new Intent(MainActivity.this, FloatingCompanionService.class));
            return true;
        }

        @JavascriptInterface
        public String getLaunchRoute() {
            String route = pendingRoute;
            pendingRoute = null;
            return route;
        }

        @JavascriptInterface
        public String getLaunchEventId() {
            String eventId = pendingEventId;
            pendingEventId = null;
            return eventId;
        }

        @JavascriptInterface
        public String getLaunchAction() {
            String action = pendingAction;
            pendingAction = null;
            return action;
        }
    }

    // True while the in-app reader (Rhapsody / Pray-A-Thon) overlay is
    // showing, so the system Back gesture closes the reader instead of
    // leaving the app.
    private volatile boolean readerOpen = false;

    @Override
    public void onBackPressed() {
        if (readerOpen) {
            try {
                WebView webView = getBridge().getWebView();
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.PraxiReaderBack && window.PraxiReaderBack()", null);
                    return;
                }
            } catch (Exception ignored) {
                // Fall through to the default behaviour.
            }
        }
        super.onBackPressed();
    }

    private boolean nativeBridgeAttached = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        captureRoute(getIntent());
        attachNativeBridge();
        enableThirdPartyCookies();
        PraxiNotifications.ensureChannel(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        // The WebView can be (re)created after onCreate in some
        // Capacitor versions; make sure the bridge is present.
        attachNativeBridge();
        enableThirdPartyCookies();
        PraxiNotifications.ensureChannel(this);
        ensureNotificationPermission();
        ensureFloatingCompanionRunning();
        PraxiUsageMonitor.reschedule(this);
        deliverPendingRoute();
    }

    /** Resume the opted-in overlay when the app returns to the foreground. */
    private void ensureFloatingCompanionRunning() {
        try {
            boolean enabled = getSharedPreferences(PREFS, MODE_PRIVATE)
                    .getBoolean("floatingCompanionEnabled", false);
            if (!enabled) return;
            if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) return;
            Intent service = new Intent(this, FloatingCompanionService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
            else startService(service);
        } catch (Exception ignored) {
            // The user can re-enable it from Praxi Settings.
        }
    }

    /**
     * Android 13+ requires an explicit runtime grant before we may
     * post notifications. Ask once, up front.
     */
    private boolean notificationPermissionRequested = false;

    private void ensureNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return;
        }
        if (notificationPermissionRequested) {
            return;
        }
        try {
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED) {
                return;
            }
            notificationPermissionRequested = true;
            requestPermissions(
                    new String[] { android.Manifest.permission.POST_NOTIFICATIONS },
                    1001);
        } catch (Exception ignored) {
            // If the request fails the user can still enable it in Settings.
        }
    }

    /**
     * Let the in-app reader (Pray-A-Thon) keep its session and any
     * third-party media working inside its frame.
     */
    private void enableThirdPartyCookies() {
        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                CookieManager cookies = CookieManager.getInstance();
                cookies.setAcceptCookie(true);
                cookies.setAcceptThirdPartyCookies(webView, true);
            }
        } catch (Exception ignored) {
            // Cookie store not ready; safe to skip.
        }
    }

    private void attachNativeBridge() {
        if (nativeBridgeAttached) return;
        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.addJavascriptInterface(new WidgetBridge(), "PraxiNative");
                nativeBridgeAttached = true;
            }
        } catch (Exception ignored) {
            // Bridge not ready for some reason; widget control still
            // works through the default enabled state.
        }
    }
}
