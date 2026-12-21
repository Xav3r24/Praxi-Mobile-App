package com.praxi.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class DeviceUsageReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        PraxiUsageMonitor.check(context);
    }
}
