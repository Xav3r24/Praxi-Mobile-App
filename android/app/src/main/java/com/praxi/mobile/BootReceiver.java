package com.praxi.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;

/**
 * Alarms do not survive a reboot, so re-apply the last known reminder
 * payload once the device finishes booting.
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            PraxiNotifications.rescheduleSaved(context);
        } catch (Exception ignored) {
            // Nothing scheduled yet; harmless.
        }

        try {
            PraxiUsageMonitor.reschedule(context);
        } catch (Exception ignored) {
            // Usage monitoring is opt-in and may not have Usage Access yet.
        }

        // Restore the user-enabled companion after a device reboot.
        try {
            boolean enabled = context.getSharedPreferences(
                    MainActivity.PREFS, Context.MODE_PRIVATE)
                    .getBoolean("floatingCompanionEnabled", false);
            boolean overlayAllowed = Build.VERSION.SDK_INT < 23
                    || Settings.canDrawOverlays(context);
            if (enabled && overlayAllowed) {
                Intent companion = new Intent(context, FloatingCompanionService.class);
                if (Build.VERSION.SDK_INT >= 26) {
                    context.startForegroundService(companion);
                } else {
                    context.startService(companion);
                }
            }
        } catch (Exception ignored) {
            // The user can restart the companion from Praxi Settings.
        }
    }
}
