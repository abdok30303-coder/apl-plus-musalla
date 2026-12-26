package com.instinct.ezcam;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * v1.7.2: the alarm that ends a temporary pause. It only asks the preferences whether the pause is
 * over - the same question the notification listener asks on every card - so it needs no state of
 * its own and a late delivery changes nothing.
 */
public class PauseReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try { new Prefs(ctx).paused(); } catch (Throwable t) {}
    }
}
