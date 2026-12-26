package com.instinct.ezcam;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * v1.7.2: alarms do not survive a reboot, and the pause must. This only re-arms the alarm that is
 * still to come; the pause itself is in the preferences, so nothing is lost if this never runs.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
            Prefs p = new Prefs(ctx);
            long at = p.pauseUntil();
            if (at > System.currentTimeMillis() && !p.pausedForever()) Pause.arm(ctx, at);
        } catch (Throwable t) {}
    }
}
