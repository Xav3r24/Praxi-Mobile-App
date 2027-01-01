package com.praxi.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DeviceUsageReceiver extends BroadcastReceiver {
    private static final ExecutorService EXECUTOR =
            Executors.newSingleThreadExecutor(runnable -> {
                Thread thread = new Thread(runnable, "Praxi-device-usage-check");
                thread.setDaemon(true);
                return thread;
            });

    @Override
    public void onReceive(Context context, Intent intent) {
        PendingResult pendingResult = goAsync();
        Context appContext = context.getApplicationContext();
        EXECUTOR.execute(() -> {
            try {
                PraxiUsageMonitor.check(appContext);
            } catch (Exception error) {
                android.util.Log.e("PraxiDeviceUsage", "Background usage check failed", error);
            } finally {
                pendingResult.finish();
            }
        });
    }
}
