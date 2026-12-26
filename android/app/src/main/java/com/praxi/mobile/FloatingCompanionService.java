package com.praxi.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.graphics.Matrix;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.Animation;
import android.view.animation.TranslateAnimation;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.app.NotificationCompat;

import java.io.InputStream;
import java.util.Random;

public class FloatingCompanionService extends Service {
    private static final String CHANNEL = "praxi_companion";
    private static final int NOTIFICATION_ID = 7304;
    private static final long ACTIVE_TIMEOUT_MS = 15000L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable returnToDormant = this::exitToEyes;

    private WindowManager windowManager;
    private View companionView;
    private ImageView character;
    private ImageView eyesView;
    private TextView dismissButton;
    private FrameLayout dormantContainer;
    private TextView bubble;
    private WindowManager.LayoutParams params;
    private Animation hoverAnimation;
    private boolean active = false;
    private int startX;
    private int startY;
    private float downRawX;
    private float downRawY;
    private boolean dragged = false;
    private boolean longPressTriggered = false;
    private final Runnable revealDismissControl = () -> {
        if (!active && eyesView != null && dismissButton != null) {
            longPressTriggered = true;
            eyesView.setVisibility(View.GONE);
            dismissButton.setVisibility(View.VISIBLE);
        }
    };
    private String activeRoute = "home";
    private float petScale = 1f;
    private float animationSpeed = 1f;
    private float horizontalPosition = 0f;
    private float verticalPosition = 100f;
    private int eyeSizeDp = 90;
    private int activeBubbleWidth = 0;
    private boolean activeHasRhapsodyAction = false;
    private View rhapsodyActions;
    private int manualPromptIndex = -1;

    @Override public void onCreate() {
        super.onCreate();
        createChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return;
        }
        if (!getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
                .getBoolean("floatingCompanionEnabled", false)) {
            stopSelf();
            return;
        }
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        readCompanionSettings();
        showDormantEyes();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (!getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
                .getBoolean("floatingCompanionEnabled", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        readCompanionSettings();
        if (intent != null && "SHOW_SCHEDULED".equals(intent.getAction())) {
            android.content.SharedPreferences focusPrefs =
                    getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
            boolean focusActive = focusPrefs.getBoolean("focusSessionActive", false);
            long focusEndAt = focusPrefs.getLong("focusSessionEndAt", 0L);
            if (focusActive && focusEndAt > System.currentTimeMillis()) {
                // Keep the dormant companion available, but let an active Focus
                // session remain interruption-free. Explicit events still pass.
                if (active) exitToEyes();
                return START_STICKY;
            }
            if (focusActive) {
                focusPrefs.edit().putBoolean("focusSessionActive", false)
                        .putLong("focusSessionEndAt", 0L).apply();
            }
        }
        if (intent != null && "SUMMON".equals(intent.getAction())) {
            showManualCompanion();
        } else if (intent != null && ("SHOW_SCHEDULED".equals(intent.getAction())
                || "SHOW_EVENT".equals(intent.getAction()))) {
            String message = intent.getStringExtra("praxi_message");
            String route = intent.getStringExtra("praxi_route");
            String artwork = intent.getStringExtra("praxi_artwork");
            boolean showRhapsodyAction = intent.getBooleanExtra(
                    "praxi_show_rhapsody_action", "rhapsody".equals(route));
            showActiveCompanion(
                message == null ? "I'm here. Ready when you are." : message,
                route == null ? "home" : route,
                artwork,
                showRhapsodyAction
            );
        } else if (intent != null && "UPDATE_POSITION".equals(intent.getAction())) {
            if (companionView != null && params != null) {
                applyDockedPosition();
                if (active) {
                    applyActiveSizeIfNeeded();
                    restartHoverAnimation();
                } else {
                    params.width = dp(eyeSizeDp);
                    params.height = dp(eyeSizeDp);
                    updateDormantArtwork();
                    applyDockedPosition();
                }
                try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
            }
        }
        return START_STICKY;
    }

    private void readCompanionSettings() {
        android.content.SharedPreferences p =
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        horizontalPosition = p.getFloat("companionHorizontal", 0f);
        verticalPosition = p.getFloat("companionVertical", 100f);
        eyeSizeDp = clamp(p.getInt("companionEyeSize", 90), 50, 180);
        petScale = Math.max(0.55f, Math.min(1.35f, p.getFloat("companionPetScale", 1f)));
        animationSpeed = Math.max(0.5f, Math.min(2f, p.getFloat("companionAnimationSpeed", 1f)));
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, "Praxi companion", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps the floating Praxi companion available.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, 7305, open,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Praxi is nearby")
            .setContentText("Tap to open Praxi settings.")
            .setContentIntent(pending)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
    }

    private Bitmap loadAsset(String name) {
        try (InputStream stream = getAssets().open("public/assets/" + name)) {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 2;
            options.inPreferredConfig = Bitmap.Config.ARGB_8888;
            return BitmapFactory.decodeStream(stream, null, options);
        } catch (Exception ignored) {
            return null;
        }
    }

    private Bitmap rotateBitmap(Bitmap source, float degrees) {
        if (source == null) return null;
        Matrix matrix = new Matrix();
        matrix.postRotate(degrees);
        try {
            Bitmap rotated = Bitmap.createBitmap(source, 0, 0, source.getWidth(),
                source.getHeight(), matrix, true);
            if (rotated != source) source.recycle();
            return rotated;
        } catch (Exception ignored) {
            return source;
        }
    }

    private int screenWidth() {
        android.util.DisplayMetrics metrics = new android.util.DisplayMetrics();
        windowManager.getDefaultDisplay().getRealMetrics(metrics);
        return metrics.widthPixels;
    }

    private int screenHeight() {
        android.util.DisplayMetrics metrics = new android.util.DisplayMetrics();
        windowManager.getDefaultDisplay().getRealMetrics(metrics);
        return metrics.heightPixels;
    }

    private void applyDockedPosition() {
        if (params == null) return;
        // Use the physical display bounds so the overlay can sit flush against
        // either edge on phones with different resolutions and densities.
        int displayWidth = screenWidth();
        int displayHeight = screenHeight();
        int maxX = Math.max(0, displayWidth - params.width);
        int maxY = Math.max(0, displayHeight - params.height);
        boolean dockRight = horizontalPosition >= 50f;
        params.gravity = Gravity.TOP | Gravity.LEFT;
        params.x = dockRight ? maxX : 0;
        params.y = Math.max(0, Math.min(maxY,
            Math.round(maxY * Math.max(0f, Math.min(100f, verticalPosition)) / 100f)));
    }

    /** Removes transparent padding from the source artwork so its visible edge,
     * rather than an invisible PNG margin, reaches the physical screen edge. */
    private Bitmap cropTransparentPadding(Bitmap source) {
        if (source == null) return null;
        int width = source.getWidth();
        int height = source.getHeight();
        int[] pixels = new int[width * height];
        source.getPixels(pixels, 0, width, 0, 0, width, height);
        int left = width, top = height, right = -1, bottom = -1;
        for (int y = 0; y < height; y++) {
            int row = y * width;
            for (int x = 0; x < width; x++) {
                if (((pixels[row + x] >>> 24) & 0xFF) > 8) {
                    if (x < left) left = x;
                    if (x > right) right = x;
                    if (y < top) top = y;
                    if (y > bottom) bottom = y;
                }
            }
        }
        if (right < left || bottom < top) return source;
        int cropWidth = right - left + 1;
        int cropHeight = bottom - top + 1;
        if (left == 0 && top == 0 && cropWidth == width && cropHeight == height) return source;
        Bitmap cropped = Bitmap.createBitmap(source, left, top, cropWidth, cropHeight);
        if (cropped != source) source.recycle();
        return cropped;
    }

    private Bitmap prepareDormantArtwork(String assetName) {
        Bitmap raw = cropTransparentPadding(loadAsset(assetName));
        boolean dockRight = horizontalPosition >= 50f;
        // Reverse the previous mapping: the two sides were facing inward the
        // wrong way in the device test.
        Bitmap rotated = rotateBitmap(raw, dockRight ? 90f : 270f);
        return cropTransparentPadding(rotated);
    }

    private WindowManager.LayoutParams newParams(int width, int height) {
        int type = Build.VERSION.SDK_INT >= 26
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
            width, height, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT;
        return p;
    }

    private void removeView() {
        handler.removeCallbacks(returnToDormant);
        handler.removeCallbacks(revealDismissControl);
        if (companionView != null && windowManager != null) {
            companionView.clearAnimation();
            if (character != null) character.clearAnimation();
            try { windowManager.removeView(companionView); } catch (Exception ignored) {}
        }
        companionView = null;
        character = null;
        bubble = null;
        eyesView = null;
        dismissButton = null;
        dormantContainer = null;
        longPressTriggered = false;
        hoverAnimation = null;
        rhapsodyActions = null;
    }

    private void updateDormantArtwork() {
        if (eyesView == null) return;
        setDormantArtwork("praxi-eyes-open.png");
    }

    private void setDormantArtwork(String assetName) {
        Bitmap bitmap = prepareDormantArtwork(assetName);
        if (bitmap == null) return;
        eyesView.setImageBitmap(bitmap);
        // Keep the artwork's natural proportions. eyeSizeDp is the longest
        // dimension, so the visible artwork fills the edge without stretching.
        float aspect = bitmap.getWidth() / (float) bitmap.getHeight();
        int maxSide = dp(eyeSizeDp);
        int width = aspect >= 1f ? maxSide : Math.max(1, Math.round(maxSide * aspect));
        int height = aspect >= 1f ? Math.max(1, Math.round(maxSide / aspect)) : maxSide;
        if (params != null) {
            params.width = width;
            params.height = height;
            if (companionView != null && windowManager != null) {
                try { windowManager.updateViewLayout(companionView, params); }
                catch (Exception ignored) {}
            }
        }
    }

    private void restoreDormantEyesAfterOutsideTouch() {
        if (eyesView == null || dismissButton == null) return;
        eyesView.setVisibility(View.VISIBLE);
        dismissButton.setVisibility(View.GONE);
        longPressTriggered = false;
        updateDormantArtwork();
    }

    private void showDormantEyes() {
        if (windowManager == null || !Settings.canDrawOverlays(this)) return;
        active = false;
        removeView();
        ImageView eyes = new ImageView(this);
        eyesView = eyes;
        eyes.setScaleType(ImageView.ScaleType.FIT_CENTER);
        eyes.setPadding(0, 0, 0, 0);
        eyes.setAdjustViewBounds(false);
        int size = dp(eyeSizeDp);
        FrameLayout container = new FrameLayout(this);
        dormantContainer = container;
        container.setClipChildren(false);
        container.setClipToPadding(false);
        FrameLayout.LayoutParams eyeLayout = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        container.addView(eyes, eyeLayout);

        TextView close = new TextView(this);
        dismissButton = close;
        close.setText("×");
        close.setTextColor(Color.WHITE);
        close.setTextSize(25);
        close.setGravity(Gravity.CENTER);
        close.setIncludeFontPadding(false);
        close.setContentDescription("Disable floating Praxi companion");
        close.setVisibility(View.GONE);
        GradientDrawable closeBackground = new GradientDrawable();
        closeBackground.setShape(GradientDrawable.OVAL);
        closeBackground.setColor(Color.rgb(220, 48, 62));
        closeBackground.setStroke(dp(2), Color.WHITE);
        close.setBackground(closeBackground);
        close.setElevation(dp(8));
        FrameLayout.LayoutParams closeLayout = new FrameLayout.LayoutParams(dp(36), dp(36),
                Gravity.TOP | (horizontalPosition >= 50f ? Gravity.LEFT : Gravity.RIGHT));
        closeLayout.setMargins(dp(2), dp(2), dp(2), dp(2));
        container.addView(close, closeLayout);
        container.setOnTouchListener((view, event) -> {
            if (!longPressTriggered) return false;
            int action = event.getAction();
            if (action == MotionEvent.ACTION_OUTSIDE || action == MotionEvent.ACTION_DOWN) {
                restoreDormantEyesAfterOutsideTouch();
                return true;
            }
            return true;
        });
        close.setOnClickListener(v -> {
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit()
                    .putBoolean("floatingCompanionEnabled", false).apply();
            stopSelf();
        });

        companionView = container;
        params = newParams(size, size);
        // Allow taps outside this small overlay to reach the app underneath,
        // while still notifying this window so the Dormant Eye can return.
        params.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        setDormantArtwork("praxi-eyes-open.png");
        applyDockedPosition();
        eyes.setOnTouchListener((view, event) -> {
            switch (event.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    handler.removeCallbacks(revealDismissControl);
                    longPressTriggered = false;
                    setDormantArtwork("praxi-eyes-blink.png");
                    startX = params.x;
                    startY = params.y;
                    downRawX = event.getRawX();
                    downRawY = event.getRawY();
                    dragged = false;
                    handler.postDelayed(revealDismissControl, 550L);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = event.getRawX() - downRawX;
                    float dy = event.getRawY() - downRawY;
                    if (Math.abs(dx) > dp(8) || Math.abs(dy) > dp(8)) {
                        dragged = true;
                        handler.removeCallbacks(revealDismissControl);
                    }
                    if (dragged) {
                        params.y = startY + Math.round(dy);
                        params.x = horizontalPosition >= 50f
                            ? Math.max(0, screenWidth() - params.width) : 0;
                        params.y = Math.max(0, Math.min(params.y, screenHeight() - params.height));
                        try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    handler.removeCallbacks(revealDismissControl);
                    updateDormantArtwork();
                    if (dragged) {
                        verticalPosition = screenHeight() <= params.height ? 100f
                            : (params.y * 100f / (screenHeight() - params.height));
                        getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit()
                            .putFloat("companionVertical", verticalPosition).apply();
                    } else if (!longPressTriggered) {
                        showManualCompanion();
                    }
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    handler.removeCallbacks(revealDismissControl);
                    updateDormantArtwork();
                    return true;
                default:
                    return true;
            }
        });
        try { windowManager.addView(companionView, params); } catch (Exception ignored) { stopSelf(); }
    }

    private String pickMessagePool(String key, String[] fallback) {
        try {
            String raw = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
                    .getString("rem_messages", "{}");
            org.json.JSONObject messages = new org.json.JSONObject(raw);
            org.json.JSONArray pool = messages.optJSONArray(key);
            if (pool != null && pool.length() > 0) {
                String choice = pool.optString(new Random().nextInt(pool.length()), "");
                if (!choice.trim().isEmpty()) return choice;
            }
        } catch (Exception ignored) {}
        return fallback[new Random().nextInt(fallback.length)];
    }

    private void showManualCompanion() {
        android.content.SharedPreferences prefs =
                getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        android.content.SharedPreferences dataPrefs =
                getSharedPreferences(MainActivity.WIDGET_DATA_PREFS, MODE_PRIVATE);
        String snapshot = dataPrefs.getString(MainActivity.KEY_WIDGET_DATA, "{}");

        boolean rhapsodyRead = false;
        int goalsDone = 0;
        int goalsTotal = 0;
        String nextGoal = "";
        boolean snapshotIsCurrent = false;
        try {
            org.json.JSONObject data = new org.json.JSONObject(snapshot);
            java.util.Calendar today = java.util.Calendar.getInstance();
            String todayKey = String.format(java.util.Locale.US, "%04d-%02d-%02d",
                    today.get(java.util.Calendar.YEAR),
                    today.get(java.util.Calendar.MONTH) + 1,
                    today.get(java.util.Calendar.DAY_OF_MONTH));
            long updatedAt = data.optLong("updatedAt", 0L);
            snapshotIsCurrent = updatedAt > 0L
                    && System.currentTimeMillis() - updatedAt <= 24L * 60L * 60L * 1000L;
            if (snapshotIsCurrent) {
                rhapsodyRead = data.optBoolean("rhapsodyRead", false)
                        && todayKey.equals(data.optString("rhapsodyDate", ""));
                if (todayKey.equals(data.optString("goalsToday", ""))) {
                    goalsDone = Math.max(0, data.optInt("goalsDone", 0));
                    goalsTotal = Math.max(0, data.optInt("goalsTotal", 0));
                    nextGoal = data.optString("nextGoalTitle", "").trim();
                }
            }
        } catch (Exception ignored) {
            // Missing or malformed widget data is never treated as progress.
        }

        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        long now = System.currentTimeMillis();
        long lastContextPrompt = prefs.getLong("manual_context_prompt_at", 0L);
        boolean contextPromptAllowed =
                now - lastContextPrompt >= 4L * 60L * 60L * 1000L;
        String message;
        String route = "home";
        String artwork;
        boolean showRhapsodyAction = false;

        // A user-requested check-in respects an active Focus session first.
        boolean focusActive = prefs.getBoolean("focusSessionActive", false);
        long focusEndAt = prefs.getLong("focusSessionEndAt", 0L);
        if (focusActive && focusEndAt > now) {
            message = "You're in the middle of a Focus session. I'm here when you need me. 💙";
            route = "focus";
            artwork = "afternoonFocused.png";
            showActiveCompanion(message, route, artwork, false);
            return;
        }

        // Break prompts are grounded in today's device-usage total and are
        // rate-limited. If Usage Access is unavailable, Praxi does not guess.
        if (contextPromptAllowed && hour >= 8 && hour < 22
                && PraxiUsageMonitor.isManualBreakPromptEnabled(this)) {
            try {
                org.json.JSONObject usage =
                        new org.json.JSONObject(PraxiUsageMonitor.getUsageSummary(this));
                long usageMinutes = usage.optLong("totalMinutes", 0L);
                long lastBreakPrompt = prefs.getLong("manual_break_prompt_at", 0L);
                if (usage.optBoolean("available", false)
                        && usageMinutes >= 90L
                        && now - lastBreakPrompt >= 6L * 60L * 60L * 1000L) {
                    message = pickMessagePool("breaks", new String[] {
                        "Your screen time has added up today. A short pause could be refreshing. 💙",
                        "A little pause might help. Stretch, rest your eyes, then come back when ready.",
                        "Let's give your eyes and mind a moment away from the screen. ☁️"
                    });
                    prefs.edit()
                            .putLong("manual_break_prompt_at", now)
                            .putLong("manual_context_prompt_at", now)
                            .apply();
                    artwork = "afternoonChill.png";
                    showActiveCompanion(message, route, artwork, false);
                    return;
                }
            } catch (Exception ignored) {
                // Usage awareness is optional; never block a normal check-in.
            }
        }

        // Only refer to an actual unfinished goal, and avoid repeating the
        // same nudge on every tap. Empty or stale goal data falls through.
        long lastGoalsPrompt = prefs.getLong("manual_goals_prompt_at", 0L);
        if (contextPromptAllowed && snapshotIsCurrent && hour >= 7 && hour < 21
                && goalsTotal > 0 && goalsDone < goalsTotal
                && !nextGoal.isEmpty()
                && now - lastGoalsPrompt >= 4L * 60L * 60L * 1000L) {
            message = "When you're ready, " + nextGoal + " is the next goal you left unfinished. 🎯";
            prefs.edit()
                    .putLong("manual_goals_prompt_at", now)
                    .putLong("manual_context_prompt_at", now)
                    .apply();
            route = "daily-goals";
            artwork = "afternoonFocused.png";
            showActiveCompanion(message, route, artwork, false);
            return;
        }

        // Rhapsody is a reminder only while today's reading is genuinely
        // outstanding. A completed-reading reaction is reserved for the
        // actual completion event, never a manual tap.
        long lastRhapsodyPrompt = prefs.getLong("manual_rhapsody_prompt_at", 0L);
        if (contextPromptAllowed && snapshotIsCurrent && !rhapsodyRead
                && hour >= 7 && hour < 21
                && now - lastRhapsodyPrompt >= 4L * 60L * 60L * 1000L) {
            message = pickMessagePool("rhapsody", new String[] {
                "Have you spent a little time with today's Rhapsody? 📖",
                "Today's message is waiting whenever you're ready."
            });
            prefs.edit()
                    .putLong("manual_rhapsody_prompt_at", now)
                    .putLong("manual_context_prompt_at", now)
                    .apply();
            route = "rhapsody";
            showRhapsodyAction = true;
            artwork = "morningAwake2.png";
            showActiveCompanion(message, route, artwork, showRhapsodyAction);
            return;
        }

        // Neutral check-ins are the safe default. Message variation happens
        // only inside the time-of-day greeting pool, never across categories.
        message = pickTimeGreeting(hour);
        artwork = greetingArtwork(hour);
        showActiveCompanion(message, "home", artwork, false);
    }

    private String pickTimeGreeting(int hour) {
        try {
            String raw = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
                    .getString("rem_messages", "{}");
            org.json.JSONObject messages = new org.json.JSONObject(raw);
            org.json.JSONObject timeMessages = messages.optJSONObject("timeMessages");
            String period = hour < 5 ? "lateNight"
                    : hour < 8 ? "earlyMorning"
                    : hour < 12 ? "lateMorning"
                    : hour < 14 ? "earlyAfternoon"
                    : hour < 17 ? "lateAfternoon"
                    : hour < 20 ? "evening"
                    : hour < 22 ? "veryLate" : "night";
            if (timeMessages != null) {
                org.json.JSONArray pool = timeMessages.optJSONArray(period);
                if (pool != null && pool.length() > 0) {
                    String choice = pool.optString(new Random().nextInt(pool.length()), "");
                    if (!choice.trim().isEmpty()) return choice;
                }
            }
        } catch (Exception ignored) {}
        return pickMessagePool("greetings", new String[] {
            "Hi there. How are you doing?",
            "Just checking in. How is your day going?",
            "What are we getting into today?"
        });
    }

    private String greetingArtwork(int hour) {
        if (hour < 5) return "praxi-deep sleep.png";
        if (hour < 12) return "morningAwake.png";
        if (hour < 17) return "afternoonCurious.png";
        if (hour < 20) return "eveningReflective.png";
        return "nightCalm.png";
    }

    /**
     * Keep both companion actions readable on narrow Android screens.
     * Remove the default Button minimum width and use compact two-line labels
     * so Android's built-in insets cannot clip the text in half-width slots.
     */
    private void styleCompanionActionButton(Button button) {
        button.setAllCaps(false);
        button.setTextSize(10);
        button.setGravity(Gravity.CENTER);
        button.setSingleLine(false);
        button.setMaxLines(2);
        button.setHorizontallyScrolling(false);
        button.setIncludeFontPadding(false);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setMinHeight(dp(44));
        button.setMinimumHeight(dp(44));
        button.setPadding(dp(3), dp(3), dp(3), dp(3));
    }

    private String personalizeUserText(String value) {
        String name = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
                .getString("user_name", "").trim();
        if (name.isEmpty()) name = "there";
        return String.valueOf(value == null ? "" : value)
                .replace("{{name}}", name).replace("{name}", name)
                .replaceAll("(?i)\\bXavier\\b", java.util.regex.Matcher.quoteReplacement(name));
    }

    private void showActiveCompanion(String message, String route, String artwork, boolean showRhapsodyAction) {
        message = personalizeUserText(message);
        if (windowManager == null || !Settings.canDrawOverlays(this)) return;
        active = true;
        activeRoute = route == null ? "home" : route;
        removeView();

        activeHasRhapsodyAction = showRhapsodyAction;
        float scale = activeScale();
        int characterWidth = Math.round(dp(190) * scale);
        int characterHeight = Math.round(dp(230) * scale);
        int bubbleWidth = Math.max(dp(150), Math.min(dp(250), Math.round(dp(190) * Math.max(0.75f, petScale))));
        activeBubbleWidth = bubbleWidth;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(6), dp(4), dp(6), dp(4));

        bubble = new TextView(this);
        bubble.setText(message == null ? "I'm here." : message);
        bubble.setTextColor(0xFFFFFFFF);
        bubble.setTextSize(13 * Math.max(0.85f, petScale));
        bubble.setGravity(Gravity.CENTER);
        bubble.setBackgroundColor(0xE61A2030);
        bubble.setPadding(dp(12), dp(8), dp(12), dp(8));
        root.addView(bubble, new LinearLayout.LayoutParams(bubbleWidth, -2));

        if (showRhapsodyAction) {
            LinearLayout actionRow = new LinearLayout(this);
            actionRow.setOrientation(LinearLayout.HORIZONTAL);
            actionRow.setGravity(Gravity.CENTER);
            Button readButton = new Button(this);
            readButton.setText("Read Rhapsody");
            styleCompanionActionButton(readButton);
            readButton.setOnClickListener(v -> openRoute("rhapsody"));
            Button notYetButton = new Button(this);
            notYetButton.setText("Not yet");
            styleCompanionActionButton(notYetButton);
            notYetButton.setOnClickListener(v -> showNotYetResponse());
            LinearLayout.LayoutParams readParams =
                new LinearLayout.LayoutParams(0, dp(48), 1f);
            readParams.setMargins(dp(2), 0, dp(2), 0);
            LinearLayout.LayoutParams notYetParams =
                new LinearLayout.LayoutParams(0, dp(48), 1f);
            notYetParams.setMargins(dp(2), 0, dp(2), 0);
            actionRow.addView(readButton, readParams);
            actionRow.addView(notYetButton, notYetParams);
            LinearLayout.LayoutParams actionParams =
                new LinearLayout.LayoutParams(bubbleWidth, dp(52));
            actionParams.topMargin = dp(4);
            root.addView(actionRow, actionParams);
            rhapsodyActions = actionRow;
        }

        if (!showRhapsodyAction && "daily-goals".equals(activeRoute)) {
            LinearLayout actionRow = new LinearLayout(this);
            actionRow.setOrientation(LinearLayout.HORIZONTAL);
            actionRow.setGravity(Gravity.CENTER);

            Button viewGoalsButton = new Button(this);
            viewGoalsButton.setText("View goals");
            styleCompanionActionButton(viewGoalsButton);
            viewGoalsButton.setOnClickListener(v -> openRoute("daily-goals"));

            Button addGoalButton = new Button(this);
            addGoalButton.setText("Add a goal");
            styleCompanionActionButton(addGoalButton);
            addGoalButton.setOnClickListener(v -> openRoute("daily-goals", "add-goal"));

            LinearLayout.LayoutParams firstParams =
                new LinearLayout.LayoutParams(0, dp(48), 1f);
            firstParams.setMargins(dp(2), 0, dp(2), 0);
            LinearLayout.LayoutParams secondParams =
                new LinearLayout.LayoutParams(0, dp(48), 1f);
            secondParams.setMargins(dp(2), 0, dp(2), 0);
            actionRow.addView(viewGoalsButton, firstParams);
            actionRow.addView(addGoalButton, secondParams);

            LinearLayout.LayoutParams actionParams =
                new LinearLayout.LayoutParams(bubbleWidth, dp(52));
            actionParams.topMargin = dp(4);
            root.addView(actionRow, actionParams);
            rhapsodyActions = actionRow;
        }

        character = new ImageView(this);
        character.setScaleType(ImageView.ScaleType.FIT_CENTER);
        Bitmap art = artwork == null || artwork.isEmpty()
            ? loadCurrentCharacter()
            : loadAsset(artwork);
        // Never leave a message bubble floating alone if an expression asset
        // is missing or has a different filename/extension in the asset pack.
        if (art == null) art = loadCurrentCharacter();
        if (art == null) art = loadAsset("praxi.png");
        if (art != null) character.setImageBitmap(art);
        LinearLayout.LayoutParams characterParams =
            new LinearLayout.LayoutParams(characterWidth, characterHeight);
        root.addView(character, characterParams);

        companionView = root;
        // Measure the actual content after the bubble has wrapped. A fixed
        // bubble-height estimate clipped Praxi whenever a message used 2+ lines.
        root.measure(
            View.MeasureSpec.makeMeasureSpec(screenWidth() - dp(12), View.MeasureSpec.AT_MOST),
            View.MeasureSpec.makeMeasureSpec(screenHeight() - dp(24), View.MeasureSpec.AT_MOST)
        );
        int measuredWidth = Math.max(Math.max(bubbleWidth, characterWidth), root.getMeasuredWidth());
        int measuredHeight = Math.max(root.getMeasuredHeight(), dp(120));
        params = newParams(measuredWidth, measuredHeight);
        applyDockedPosition();

        character.setOnTouchListener(this::handleActiveTouch);
        bubble.setOnTouchListener(this::handleActiveTouch);
        root.setOnTouchListener(this::handleActiveTouch);

        try {
            windowManager.addView(companionView, params);
            playCompanionSound(activeRoute);
            restartHoverAnimation();
            handler.removeCallbacks(returnToDormant);
            handler.postDelayed(returnToDormant, ACTIVE_TIMEOUT_MS);
        } catch (Exception ignored) { stopSelf(); }
    }

    /** Play an audible cue whenever the full-body companion appears. */
    private void playCompanionSound(String route) {
        android.content.SharedPreferences soundPrefs =
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        if (!soundPrefs.getBoolean("rem_sound_enabled", true)) return;
        int resource = "rhapsody".equals(route) ? R.raw.praxi_rhapsody_ring
            : "daily-goals".equals(route) ? R.raw.praxi_celebration_ring
            : R.raw.praxi_default_notification;
        try {
            AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            MediaPlayer player = MediaPlayer.create(this, resource, attributes, 0);
            if (player == null) return;
            player.setOnCompletionListener(MediaPlayer::release);
            player.setOnErrorListener((mediaPlayer, what, extra) -> {
                mediaPlayer.release();
                return true;
            });
            player.start();
        } catch (Exception error) {
            android.util.Log.w("PraxiCompanion", "Could not play companion appearance sound", error);
        }
    }

    private void showNotYetResponse() {
        if (bubble == null || character == null) return;
        String[] responses = {
            "That's alright. Today's message is still waiting for you. Let's find a little time for it. 💙",
            "No worries. When you're ready, let's make a quiet moment for the Word. 📖",
            "It's okay. One small step at a time. I'll be cheering you on when you get to it. ☁️"
        };
        bubble.setText(personalizeUserText(pickMessagePool("rhapsodyNotYet", responses)));
        Bitmap sad = loadAsset("praxi-sad.png");
        if (sad != null) character.setImageBitmap(sad);
        if (rhapsodyActions != null) rhapsodyActions.setVisibility(View.GONE);
        applyActiveSizeIfNeeded();
        try {
            if (windowManager != null && companionView != null && params != null) {
                windowManager.updateViewLayout(companionView, params);
            }
        } catch (Exception ignored) {}

        android.content.SharedPreferences soundPrefs =
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        if (soundPrefs.getBoolean("rem_sound_enabled", true)) {
            try {
                MediaPlayer player = MediaPlayer.create(this, R.raw.praxi_sad_ring);
                if (player != null) {
                    player.setOnCompletionListener(MediaPlayer::release);
                    player.start();
                }
            } catch (Exception ignored) {}
        }

        handler.removeCallbacks(returnToDormant);
        handler.postDelayed(returnToDormant, 6500L);
    }

    private boolean handleActiveTouch(View view, MotionEvent event) {
        switch (event.getAction()) {
            case MotionEvent.ACTION_DOWN:
                startX = params.x;
                startY = params.y;
                downRawX = event.getRawX();
                downRawY = event.getRawY();
                dragged = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                float dx = event.getRawX() - downRawX;
                float dy = event.getRawY() - downRawY;
                if (Math.abs(dx) > dp(8) || Math.abs(dy) > dp(8)) dragged = true;
                if (dragged) {
                    params.y = Math.max(0, Math.min(startY + Math.round(dy), screenHeight() - params.height));
                    params.x = horizontalPosition >= 50f
                        ? Math.max(0, screenWidth() - params.width) : 0;
                    try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
                }
                return true;
            case MotionEvent.ACTION_UP:
                if (dragged) {
                    verticalPosition = screenHeight() <= params.height ? 100f
                        : (params.y * 100f / (screenHeight() - params.height));
                    getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit()
                        .putFloat("companionVertical", verticalPosition).apply();
                } else {
                    exitToEyes();
                }
                return true;
            case MotionEvent.ACTION_CANCEL:
                return true;
            default:
                return true;
        }
    }

    private void openRoute(String route) {
        openRoute(route, null);
    }

    private void openRoute(String route, String action) {
        exitToEyes();
        try {
            Intent open = new Intent(this, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("praxi_route", route);
            if (action != null && !action.isEmpty()) {
                open.putExtra("praxi_action", action);
            }
            startActivity(open);
        } catch (Exception ignored) {}
    }

    private Bitmap loadCurrentCharacter() {
        java.util.Calendar c = java.util.Calendar.getInstance();
        int hour = c.get(java.util.Calendar.HOUR_OF_DAY);
        String asset = hour >= 5 && hour < 12 ? "morningAwake.png"
            : hour < 17 ? "afternoonFocused.png"
            : hour < 20 ? "eveningReflective.png"
            : hour < 22 ? "nightCalm.png" : "praxi-deep sleep.png";
        return loadAsset(asset);
    }

    private float activeScale() {
        float scale = Math.max(0.45f, Math.min(2.6f, petScale * (eyeSizeDp / 90f)));
        float widthLimit = Math.max(0.45f, (screenWidth() - dp(24)) / (float) dp(190));
        float heightLimit = Math.max(0.45f, (screenHeight() - dp(150)) / (float) dp(230));
        return Math.min(scale, Math.min(widthLimit, heightLimit));
    }

    private void applyActiveSizeIfNeeded() {
        if (!active || character == null || params == null) return;
        float scale = activeScale();
        int width = Math.round(dp(190) * scale);
        int height = Math.round(dp(230) * scale);
        ViewGroupLayoutUpdate(width, height);
        if (companionView != null) {
            companionView.measure(
                View.MeasureSpec.makeMeasureSpec(screenWidth() - dp(12), View.MeasureSpec.AT_MOST),
                View.MeasureSpec.makeMeasureSpec(screenHeight() - dp(24), View.MeasureSpec.AT_MOST)
            );
            params.width = Math.max(width, companionView.getMeasuredWidth());
            params.height = companionView.getMeasuredHeight();
        } else {
            params.width = Math.max(activeBubbleWidth, width) + dp(12);
            params.height = height + dp(48);
        }
        applyDockedPosition();
    }

    private void ViewGroupLayoutUpdate(int width, int height) {
        if (character.getLayoutParams() != null) {
            character.getLayoutParams().width = width;
            character.getLayoutParams().height = height;
            character.requestLayout();
        }
    }

    private void restartHoverAnimation() {
        if (!active || companionView == null || character == null) return;
        companionView.clearAnimation();
        character.clearAnimation();
        // Keep the message bubble steady while Praxi herself gently floats.
        // One up/down cycle lasts about 2.6 seconds, matching desktop.
        hoverAnimation = new TranslateAnimation(0, 0, 0, dp(-5));
        hoverAnimation.setDuration(Math.max(650L, Math.round(1300f / animationSpeed)));
        hoverAnimation.setRepeatMode(Animation.REVERSE);
        hoverAnimation.setRepeatCount(Animation.INFINITE);
        character.startAnimation(hoverAnimation);
    }

    private void exitToEyes() {
        if (!active) return;
        active = false;
        handler.removeCallbacks(returnToDormant);
        if (companionView != null) {
            companionView.animate().alpha(0f).setDuration(220).withEndAction(this::showDormantEyes).start();
        } else {
            showDormantEyes();
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    @Override public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        removeView();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
