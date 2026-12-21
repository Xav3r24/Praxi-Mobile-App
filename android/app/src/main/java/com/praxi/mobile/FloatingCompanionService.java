package com.praxi.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.Animation;
import android.view.animation.TranslateAnimation;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.app.NotificationCompat;

import java.io.InputStream;

public class FloatingCompanionService extends Service {
    private static final String CHANNEL = "praxi_companion";
    private static final int NOTIFICATION_ID = 7304;
    private WindowManager windowManager;
    private View companionView;
    private ImageView character;
    private TextView bubble;
    private WindowManager.LayoutParams params;
    private boolean active = false;
    private int startX;
    private int startY;
    private String activeRoute = "rhapsody";
    private float downRawX;
    private float downRawY;
    private boolean dragged = false;

    @Override public void onCreate() {
        super.onCreate();
        createChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return;
        }
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        showDormantEyes();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "SUMMON".equals(intent.getAction())) {
            showActiveCompanion("Hey! Need a moment?", "rhapsody", null);
        } else if (intent != null && "SHOW_SCHEDULED".equals(intent.getAction())) {
            String message = intent.getStringExtra("praxi_message");
            String route = intent.getStringExtra("praxi_route");
            String artwork = intent.getStringExtra("praxi_artwork");
            showActiveCompanion(
                message == null ? "I'm here. Ready when you are." : message,
                route == null ? "home" : route,
                artwork
            );
        } else if (intent != null && "UPDATE_POSITION".equals(intent.getAction())) {
            if (companionView != null && params != null) {
                params.x = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).getInt("companionX", params.x);
                params.y = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).getInt("companionY", params.y);
                try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
            }
        }
        return START_STICKY;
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

    private void clampToScreen() {
        if (params == null || windowManager == null) return;
        android.util.DisplayMetrics metrics = new android.util.DisplayMetrics();
        windowManager.getDefaultDisplay().getRealMetrics(metrics);
        int maxX = Math.max(0, metrics.widthPixels - Math.max(0, params.width));
        int maxY = Math.max(0, metrics.heightPixels - Math.max(0, params.height));
        params.x = Math.max(0, Math.min(params.x, maxX));
        params.y = Math.max(0, Math.min(params.y, maxY));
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
        p.x = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).getInt("companionX", 24);
        p.y = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).getInt("companionY", 220);
        p.windowAnimations = android.R.style.Animation_Toast;
        return p;
    }

    private void removeView() {
        if (companionView != null && windowManager != null) {
            try { windowManager.removeView(companionView); } catch (Exception ignored) {}
        }
        companionView = null;
        character = null;
        bubble = null;
    }

    private void showDormantEyes() {
        if (windowManager == null || !Settings.canDrawOverlays(this)) return;
        removeView();
        ImageView eyes = new ImageView(this);
        eyes.setImageBitmap(loadAsset("praxi-eyes-open.png"));
        eyes.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int eyeDp = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
            .getInt("companionEyeSize", 90);
        int size = dp(Math.max(50, Math.min(180, eyeDp)));
        companionView = eyes;
        params = newParams(size, size);
        clampToScreen();
        eyes.setOnTouchListener((view, event) -> {
            switch (event.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    eyes.setImageBitmap(loadAsset("praxi-eyes-blink.png"));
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
                        params.x = startX + Math.round(dx);
                        params.y = startY + Math.round(dy);
                        clampToScreen();
                        try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    eyes.setImageBitmap(loadAsset("praxi-eyes-open.png"));
                    if (dragged) {
                        getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit()
                            .putInt("companionX", params.x)
                            .putInt("companionY", params.y).apply();
                    } else {
                        showActiveCompanion("Hey! Need a moment?", "rhapsody");
                    }
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    eyes.setImageBitmap(loadAsset("praxi-eyes-open.png"));
                    return true;
                default:
                    return true;
            }
        });
        try { windowManager.addView(companionView, params); } catch (Exception ignored) { stopSelf(); }
    }

    private void showActiveCompanion(String message, String route) {
        showActiveCompanion(message, route, null);
    }

    private void showActiveCompanion(String message, String route, String artwork) {
        if (windowManager == null || !Settings.canDrawOverlays(this)) return;
        active = true;
        activeRoute = route == null ? "home" : route;
        removeView();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(8), dp(4), dp(8), dp(4));

        bubble = new TextView(this);
        bubble.setText(message == null ? "I'm here." : message);
        bubble.setTextColor(0xFFFFFFFF);
        bubble.setTextSize(13);
        bubble.setBackgroundColor(0xE61A2030);
        bubble.setPadding(dp(12), dp(8), dp(12), dp(8));
        root.addView(bubble, new LinearLayout.LayoutParams(dp(190), -2));

        character = new ImageView(this);
        character.setScaleType(ImageView.ScaleType.FIT_CENTER);
        Bitmap art = artwork == null || artwork.isEmpty()
            ? loadCurrentCharacter()
            : loadAsset(artwork);
        if (art != null) character.setImageBitmap(art);
        root.addView(character, new LinearLayout.LayoutParams(dp(190), dp(230)));

        companionView = root;
        params = newParams(dp(210), dp(290));
        params.x = startX > 0 ? startX : params.x;
        params.y = startY > 0 ? startY : params.y;
        clampToScreen();
        root.setOnTouchListener((view, event) -> {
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
                        params.x = startX + Math.round(dx);
                        params.y = startY + Math.round(dy);
                        clampToScreen();
                        try { windowManager.updateViewLayout(companionView, params); } catch (Exception ignored) {}
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                    if (dragged) {
                        getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit()
                            .putInt("companionX", params.x)
                            .putInt("companionY", params.y).apply();
                    } else {
                        openRouteFromCompanion();
                    }
                    return true;
                default:
                    return true;
            }
        });
        TranslateAnimation bob = new TranslateAnimation(0, 0, 0, dp(-5));
        bob.setDuration(1300);
        bob.setRepeatMode(Animation.REVERSE);
        bob.setRepeatCount(Animation.INFINITE);
        root.startAnimation(bob);
        try { windowManager.addView(companionView, params); } catch (Exception ignored) { stopSelf(); }
    }

    private void openRouteFromCompanion() {
        String route = activeRoute;
        exitToEyes();
        try {
            Intent open = new Intent(this, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            open.putExtra("praxi_route", route);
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

    private void exitToEyes() {
        active = false;
        if (companionView != null) {
            companionView.animate().alpha(0f).setDuration(220).withEndAction(this::showDormantEyes).start();
        } else {
            showDormantEyes();
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override public void onDestroy() {
        removeView();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}