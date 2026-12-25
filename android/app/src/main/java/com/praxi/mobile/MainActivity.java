package com.praxi.mobile;

import android.app.Dialog;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.graphics.Color;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.json.JSONObject;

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
        if (pendingRoute == null && pendingEventId == null && pendingAction == null) {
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
            PraxiWidgetProvider.refreshAll(MainActivity.this);
            PraxiGoalsWidgetProvider.refreshAll(MainActivity.this);
            PraxiStreakWidgetProvider.refreshAll(MainActivity.this);
            PraxiQuickActionsWidgetProvider.refreshAll(MainActivity.this);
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
            PraxiQuickActionsWidgetProvider.refreshAll(MainActivity.this);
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
            PraxiWidgetProvider.refreshAll(MainActivity.this);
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
                } else if ("quick".equals(widgetType) || "quickActions".equals(widgetType)) {
                    providerClass = PraxiQuickActionsWidgetProvider.class;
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
        public void onRhapsodyStudyData(final String payload) {
            if (payload == null || payload.length() > 200000) return;
            runOnUiThread(() -> {
                try {
                    WebView appWebView = getBridge().getWebView();
                    if (appWebView != null) {
                        appWebView.evaluateJavascript(
                                "window.PraxiReceiveRhapsodyStudy && window.PraxiReceiveRhapsodyStudy("
                                        + JSONObject.quote(payload) + ")",
                                null);
                    }
                } catch (Exception ignored) {
                    // The main Praxi page may be transitioning.
                }
            });
        }

        @JavascriptInterface
        public void openInAppBrowser(final String url, final String title) {
            runOnUiThread(() -> showInAppBrowser(url, title));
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

        /** Keep native notification and companion playback in sync with the app setting. */
        @JavascriptInterface
        public void setSoundEnabled(boolean enabled) {
            getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit().putBoolean("rem_sound_enabled", enabled).apply();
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
                AudioAttributes attributes = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                MediaPlayer player = MediaPlayer.create(MainActivity.this, resource, attributes, 0);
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

        /** Post a rich notification for a newly unlocked achievement. */
        @JavascriptInterface
        public void postAchievementUnlock(String payload) {
            PraxiNotifications.postAchievementUnlock(MainActivity.this, payload);
        }

        /** Let the native companion avoid casual pop-ups during an active Focus session. */
        @JavascriptInterface
        public void setFocusSessionActive(boolean active, long endAtMillis) {
            getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean("focusSessionActive", active)
                    .putLong("focusSessionEndAt", active ? Math.max(0L, endAtMillis) : 0L)
                    .apply();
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
    private Dialog inAppBrowserDialog;
    private WebView inAppBrowserView;
    private TextView inAppBrowserTitle;

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    /** Full-site browser surface, hosted inside Praxi rather than an iframe. */
    private void showInAppBrowser(final String url, String title) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return;
        try {
            if (inAppBrowserDialog != null && inAppBrowserDialog.isShowing()) {
                inAppBrowserView.loadUrl(url);
                return;
            }
            final Dialog dialog = new Dialog(this);
            inAppBrowserDialog = dialog;
            LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setBackgroundColor(Color.WHITE);
            LinearLayout bar = new LinearLayout(this);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setPadding(dp(8), dp(6), dp(8), dp(6));
            bar.setBackgroundColor(Color.rgb(15, 24, 43));

            Button back = new Button(this);
            back.setText("‹");
            back.setTextSize(28);
            back.setTextColor(Color.WHITE);
            bar.addView(back, new LinearLayout.LayoutParams(dp(48), dp(48)));

            inAppBrowserTitle = new TextView(this);
            inAppBrowserTitle.setText(title == null ? "Browser" : title);
            inAppBrowserTitle.setTextColor(Color.WHITE);
            inAppBrowserTitle.setTextSize(15);
            inAppBrowserTitle.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            inAppBrowserTitle.setSingleLine(true);
            inAppBrowserTitle.setGravity(Gravity.CENTER_VERTICAL);
            bar.addView(inAppBrowserTitle, new LinearLayout.LayoutParams(0, dp(48), 1f));

            root.addView(bar, new LinearLayout.LayoutParams(-1, dp(60)));

            ProgressBar progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            progress.setMax(100);
            root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));

            final WebView web = new WebView(this);
            inAppBrowserView = web;
            if (Build.VERSION.SDK_INT >= 23) {
                web.setOnScrollChangeListener((v, x, y, oldX, oldY) -> {
                    if (y != oldY && web == inAppBrowserView) extractRhapsodyStudyData(web, 0);
                });
            }
            android.webkit.WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setLoadsImagesAutomatically(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            settings.setSupportMultipleWindows(false);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setBuiltInZoomControls(true);
            settings.setDisplayZoomControls(false);
            if (Build.VERSION.SDK_INT >= 21) {
                settings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
                CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
            }
            web.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView view, String finishedUrl) {
                    super.onPageFinished(view, finishedUrl);
                    try {
                        Uri page = Uri.parse(finishedUrl);
                        if (page.getHost() != null && ("rhapsodyofrealities.org".equalsIgnoreCase(page.getHost()) || page.getHost().toLowerCase(java.util.Locale.US).endsWith(".rhapsodyofrealities.org"))) {
                            extractRhapsodyStudyData(view, 0);
                        }
                    } catch (Exception ignored) {
                        // Ignore non-Rhapsody or malformed navigation targets.
                    }
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    String scheme = request.getUrl().getScheme();
                    return !("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme));
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view, String target) {
                    return target == null || !(target.startsWith("https://") || target.startsWith("http://"));
                }
            });
            web.setWebChromeClient(new WebChromeClient() {
                @Override public void onProgressChanged(WebView view, int value) {
                    progress.setProgress(value);
                    progress.setVisibility(value >= 100 ? View.GONE : View.VISIBLE);
                }
                @Override public void onReceivedTitle(WebView view, String pageTitle) {
                    if (inAppBrowserTitle != null && pageTitle != null && !pageTitle.trim().isEmpty()) {
                        inAppBrowserTitle.setText(pageTitle);
                    }
                }
            });
            root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1f));
            dialog.setContentView(root);
            dialog.setOnDismissListener(d -> {
                readerOpen = false;
                if (inAppBrowserView != null) {
                    inAppBrowserView.stopLoading();
                    inAppBrowserView.destroy();
                }
                inAppBrowserView = null;
                inAppBrowserTitle = null;
                inAppBrowserDialog = null;
            });
            back.setOnClickListener(v -> closeInAppBrowserAndReturn());
            readerOpen = true;
            dialog.show();
            if (dialog.getWindow() != null) dialog.getWindow().setLayout(-1, -1);
            web.loadUrl(url);
        } catch (Exception ignored) {
            readerOpen = false;
        }
    }


    /** Date of the last successful on-page Rhapsody extraction. */
    private volatile String rhapsodyStudyFetchedForDate = null;
    private volatile String rhapsodyStudyDeliveryInProgressForDate = null;

    /** Read the visible devotional document; no separate API or clipboard is needed. */
    private void extractRhapsodyStudyData(final WebView page, final int attempt) {
        if (page == null || page != inAppBrowserView) return;
        final String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
                .format(java.util.Calendar.getInstance().getTime());
        if (today.equals(rhapsodyStudyFetchedForDate)) return;
        final String script = "(function(){var parts=[];function add(doc){try{if(doc&&doc.body){var value=doc.body.innerText||doc.body.textContent||'';if(value)parts.push(value);}}catch(e){}}add(document);Array.prototype.forEach.call(document.querySelectorAll('iframe'),function(frame){try{add(frame.contentDocument);}catch(e){}});return JSON.stringify(parts.join('\\n'));})()";
        page.evaluateJavascript(script, result -> {
            String pageText = "";
            try {
                Object decoded = new org.json.JSONTokener(result == null ? "\"\"" : result).nextValue();
                if (decoded instanceof String) pageText = (String) decoded;
            } catch (Exception ignored) { }
            org.json.JSONObject payload = buildRhapsodyStudyPayload(pageText, today);
            if (payload != null) {
                if (!today.equals(rhapsodyStudyDeliveryInProgressForDate)) {
                    rhapsodyStudyDeliveryInProgressForDate = today;
                    deliverRhapsodyStudyPayload(payload, today, 0);
                }
                return;
            }
            if (attempt < 30 && page == inAppBrowserView) {
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
                        () -> extractRhapsodyStudyData(page, attempt + 1), 1000);
            } else {
                android.util.Log.w("PraxiRhapsody", "Rhapsody study extraction incomplete after waiting for all three reference sections.");
            }
        });
    }

    /** Deliver only when Praxi's main WebView confirms that all references were rendered. */
    private void deliverRhapsodyStudyPayload(final org.json.JSONObject payload,
                                             final String date,
                                             final int attempt) {
        if (payload == null || date.equals(rhapsodyStudyFetchedForDate)) return;
        WebView appWebView = null;
        try {
            appWebView = getBridge().getWebView();
        } catch (Exception ignored) { }
        if (appWebView == null) {
            retryRhapsodyStudyDelivery(payload, date, attempt);
            return;
        }
        final String javascript =
                "(function(){if(typeof window.PraxiReceiveRhapsodyStudy!=='function')return false;"
                + "return window.PraxiReceiveRhapsodyStudy("
                + org.json.JSONObject.quote(payload.toString())
                + ")===true;})()";
        try {
            appWebView.evaluateJavascript(javascript, result -> {
                if ("true".equals(result)) {
                    rhapsodyStudyFetchedForDate = date;
                    rhapsodyStudyDeliveryInProgressForDate = null;
                    android.util.Log.i("PraxiRhapsody", "Praxi confirmed that all three study-reference sections were received and rendered.");
                } else {
                    retryRhapsodyStudyDelivery(payload, date, attempt);
                }
            });
        } catch (Exception error) {
            retryRhapsodyStudyDelivery(payload, date, attempt);
        }
    }

    private void retryRhapsodyStudyDelivery(final org.json.JSONObject payload,
                                             final String date,
                                             final int attempt) {
        if (attempt < 60) {
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
                    () -> deliverRhapsodyStudyPayload(payload, date, attempt + 1), 1000);
        } else {
            rhapsodyStudyDeliveryInProgressForDate = null;
            android.util.Log.e("PraxiRhapsody", "Could not hand the extracted references to Praxi after 60 attempts.");
        }
    }

    /** Extract the reference after a heading, including pages that put it on the same line. */
    private String findRhapsodyReference(String pageText, String heading) {
        if (pageText == null || pageText.trim().isEmpty()) return "";
        String[] lines = pageText.replace("\r", "").split("\n");
        String target = heading.toLowerCase(java.util.Locale.US);
        for (int i = 0; i < lines.length; i++) {
            String raw = lines[i].trim();
            String normalized = raw.toLowerCase(java.util.Locale.US)
                    .replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim();
            boolean match;
            String prefixPattern;
            if (target.startsWith("one year")) {
                match = normalized.equals("one year bible reading plan")
                        || normalized.equals("one year bible reading")
                        || normalized.equals("1 year bible reading plan")
                        || normalized.equals("1 year bible reading")
                        || normalized.startsWith("one year bible reading ")
                        || normalized.startsWith("1 year bible reading ");
                prefixPattern = "(?i)^\\s*(?:one|1)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\s*[:：-]?\\s*";
            } else if (target.startsWith("two year")) {
                match = normalized.equals("two year bible reading plan")
                        || normalized.equals("two year bible reading")
                        || normalized.equals("2 year bible reading plan")
                        || normalized.equals("2 year bible reading")
                        || normalized.startsWith("two year bible reading ")
                        || normalized.startsWith("2 year bible reading ");
                prefixPattern = "(?i)^\\s*(?:two|2)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\s*[:：-]?\\s*";
            } else {
                match = normalized.equals("further study") || normalized.startsWith("further study ");
                prefixPattern = "(?i)^\\s*further\\s+study\\s*[:：-]?\\s*";
            }
            if (!match) continue;
            String inline = raw.replaceFirst(prefixPattern, "").trim();
            if (!inline.isEmpty()) return inline.length() > 240 ? inline.substring(0, 240).trim() : inline;
            for (int j = i + 1; j < lines.length; j++) {
                String candidate = lines[j].trim().replaceAll("\\s+", " ");
                if (candidate.isEmpty()) continue;
                String lower = candidate.toLowerCase(java.util.Locale.US)
                        .replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim();
                if (lower.startsWith("further study")
                        || lower.startsWith("one year bible reading")
                        || lower.startsWith("1 year bible reading")
                        || lower.startsWith("two year bible reading")
                        || lower.startsWith("2 year bible reading")) break;
                return candidate.length() > 240 ? candidate.substring(0, 240).trim() : candidate;
            }
        }
        return "";
    }

    private org.json.JSONObject buildRhapsodyStudyPayload(String pageText, String date) {
        String further = findRhapsodyReference(pageText, "further study");
        String oneYear = findRhapsodyReference(pageText, "one year bible reading plan");
        String twoYear = findRhapsodyReference(pageText, "two year bible reading plan");
        if (further.isEmpty() || oneYear.isEmpty() || twoYear.isEmpty()) return null;
        try {
            org.json.JSONObject payload = new org.json.JSONObject();
            payload.put("upload_date", date);
            payload.put("title", "Today's Rhapsody");
            payload.put("further_study_title", "Further Study");
            payload.put("further_study", further);
            payload.put("one_yearbb_title", "One-Year Bible Reading Plan");
            payload.put("one_yearbb", oneYear);
            payload.put("two_yearbb_title", "Two-Year Bible Reading Plan");
            payload.put("two_yearbb", twoYear);
            return payload;
        } catch (Exception ignored) { return null; }
    }

    /** Close the native devotional reader and hand control back to Praxi's
     * existing Rhapsody reflection/completion flow. The reader's visible
     * Back control and Android system Back intentionally share this path. */
    private void closeInAppBrowserAndReturn() {
        if (inAppBrowserDialog != null && inAppBrowserDialog.isShowing()) {
            inAppBrowserDialog.dismiss();
        }
        try {
            WebView appWebView = getBridge().getWebView();
            if (appWebView != null) {
                appWebView.evaluateJavascript(
                        "window.PraxiReaderBack && window.PraxiReaderBack()", null);
            }
        } catch (Exception ignored) {
            // The reader is already closed; do not block normal navigation.
        }
    }

    @Override
    public void onBackPressed() {
        if (inAppBrowserDialog != null && inAppBrowserDialog.isShowing()) {
            closeInAppBrowserAndReturn();
            return;
        }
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
