package com.instinct.ezcam;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * v1.7.2 (his decision): stop SENDING to the TV for a while, or for good, without stopping the
 * camera's notifications from reaching the phone. The least it takes to work with the app closed
 * and after a reboot: one inexact alarm (no permission at all), one manifest receiver, and the
 * pause itself in the app's own preferences. No foreground service, no exact-alarm permission.
 *
 * The alarm is only the tidy-up. The real guarantee is that the listener asks
 * {@link Prefs#paused()} on every notification, and that call clears a pause that has run out -
 * so a late alarm, or a phone that killed the app, can never keep the sending off.
 */
final class Pause {
    private Pause() {}

    static final long MIN_15 = 15L * 60L * 1000L;
    static final long MIN_30 = 30L * 60L * 1000L;
    static final long HOUR = 60L * 60L * 1000L;
    static final long HOURS_2 = 2L * 60L * 60L * 1000L;

    /** The next 07:00 on this phone: today when it is still to come, tomorrow when it has passed. */
    static long morning() {
        Calendar now = Calendar.getInstance();
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, 7);
        at.set(Calendar.MINUTE, 0);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= now.getTimeInMillis()) at.add(Calendar.DAY_OF_YEAR, 1);
        return at.getTimeInMillis();
    }

    static void forAWhile(Context ctx, Prefs p, long millis) {
        until(ctx, p, System.currentTimeMillis() + Math.max(60L * 1000L, millis));
    }

    static void until(Context ctx, Prefs p, long atMillis) {
        p.setPauseUntil(atMillis);
        arm(ctx, atMillis);
    }

    static void forever(Prefs p) {
        p.setPausedForever(true);
    }

    static void resume(Context ctx, Prefs p) {
        p.clearPause();
        cancel(ctx);
    }

    /** Inexact on purpose: putting the sending back does not need second precision, and an inexact
        alarm needs no permission and no "Alarms &amp; reminders" switch from the owner. */
    static void arm(Context ctx, long atMillis) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            am.set(AlarmManager.RTC_WAKEUP, atMillis, pending(ctx));
        } catch (Throwable t) { /* no alarm is not a lost pause: the listener still checks every card */ }
    }

    static void cancel(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(pending(ctx));
        } catch (Throwable t) {}
    }

    private static PendingIntent pending(Context ctx) {
        Intent i = new Intent(ctx, PauseReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, 7, i, flags);
    }

    /** The one line the screen shows, and the same words the app uses anywhere else. */
    static String text(Prefs p) {
        if (p.pausedForever()) return "Stopped for good — nothing is sent to the TV";
        long u = p.pauseUntil();
        if (u > 0 && p.paused()) {
            return "Paused until " + new SimpleDateFormat("HH:mm", Locale.US).format(new Date(u));
        }
        return "Notifications are on";
    }
}
