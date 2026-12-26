package com.instinct.ezcam;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/**
 * Keeps the app awake enough to hear the camera while the screen is locked.
 *
 * A notification listener is bound by the system, but Samsung still lets a phone sleep an app
 * out of the picture when nothing keeps it up. One quiet, permanent notification says the app is
 * watching, and holding the process up is all this service does. Nothing here sends anything.
 */
public class EzService extends Service {

    private static final String CHANNEL = "ezcam-watch";
    private static final int ID = 41;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL,
                        "Camera alerts", NotificationManager.IMPORTANCE_MIN);
                ch.setShowBadge(false);
                ch.setSound(null, null);
                ch.enableVibration(false);
                nm.createNotificationChannel(ch);
            }
            PendingIntent open = PendingIntent.getActivity(this, 0,
                    new Intent(this, MainActivity.class),
                    Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            Notification n = (Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, CHANNEL)
                    : new Notification.Builder(this))
                    .setContentTitle("Watching for camera alerts")
                    .setContentText("The camera's notifications go to the TV.")
                    .setSmallIcon(R.drawable.ic_stat_ezcam)
                    .setOngoing(true)
                    .setContentIntent(open)
                    .build();
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(ID, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(ID, n);
            }
        } catch (Throwable t) {
            /* A phone that refuses the foreground service still has the listener: this is an
               extra, never the thing the feature depends on. */
            stopSelf();
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
