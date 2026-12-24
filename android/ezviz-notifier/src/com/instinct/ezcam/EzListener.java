package com.instinct.ezcam;

import android.app.Notification;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Base64;
import android.util.Log;

import java.io.ByteArrayOutputStream;

/**
 * Reads the notifications of one app only — the camera app — and hands each one to the TV.
 * No Accessibility service is used or asked for. Everything else on the phone is ignored
 * before its content is read: the package is checked first.
 */
public class EzListener extends NotificationListenerService {
    private static final String TAG = "ezcam";

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            Prefs prefs = new Prefs(this);
            if (sbn == null || sbn.getNotification() == null) return;
            Notification n = sbn.getNotification();
            Bundle ex = n.extras;
            String title = str(ex.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(ex.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_TEXT));
            if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_SUMMARY_TEXT));

            // The gate: one app, real alerts only, never a verification code.
            if (Filter.skip(prefs.pkg(), prefs.enabled(), sbn.getPackageName(), n.flags,
                    Notification.FLAG_ONGOING_EVENT, n.category,
                    Notification.CATEGORY_SERVICE, title, text) != null) return;

            Bitmap pic = null;
            Object big = ex.get(Notification.EXTRA_PICTURE);
            if (big instanceof Bitmap) pic = (Bitmap) big;
            if (pic == null) {
                Object large = ex.get(Notification.EXTRA_LARGE_ICON_BIG);
                if (large instanceof Bitmap) pic = (Bitmap) large;
            }
            String image = pic == null ? "" : shrink(pic);

            String camera = title.isEmpty() ? "Camera" : title;
            String line = text.isEmpty() ? "Motion detected" : text;
            if (line.length() > 90) line = line.substring(0, 90);
            new TvClient(prefs).notify(camera, line, image);
        } catch (Exception e) {
            // Only the failure's kind is logged: never the notification's text or the token.
            Log.w(TAG, "not sent: " + e.getClass().getSimpleName());
        }
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    /** Down to 640 px wide, JPEG, and under 60 KB: the card only needs a small picture. */
    private static String shrink(Bitmap src) {
        int w = src.getWidth(), h = src.getHeight();
        if (w > 640) { h = h * 640 / w; w = 640; }
        Bitmap small = Bitmap.createScaledBitmap(src, w, h, true);
        for (int q = 70; q >= 30; q -= 10) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            small.compress(Bitmap.CompressFormat.JPEG, q, out);
            if (out.size() <= 60000) return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        }
        return "";
    }
}
