package com.instinct.ezcam;

import android.app.Notification;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Bundle;
import android.os.Parcelable;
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
    private Watcher watcher;
    private MotionWatch motion;
    private MultiMotion multi;
    private Thread finder;

    /* The last few notifications this service met, and what it did with each one: the only way
       to tell "the notification never arrived" from "it arrived and was refused" (his 25 Dec
       report: the camera notified the phone and nothing reached the TV). */
    private static final java.util.ArrayDeque<String> SEEN = new java.util.ArrayDeque<String>();

    static void seen(String line) {
        synchronized (SEEN) {
            SEEN.addFirst(line);
            while (SEEN.size() > 3) SEEN.removeLast();
        }
    }

    public static String[] seenLines() {
        synchronized (SEEN) { return SEEN.toArray(new String[0]); }
    }

    private static String clock() {
        return new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date());
    }

    /** The camera's own events are watched from here, so they keep coming with the screen closed. */
    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        startWatch();
    }

    @Override
    public void onDestroy() {
        if (watcher != null) watcher.stop();
        if (motion != null) motion.stop();
        if (multi != null) multi.stop();
        watcher = null;
        motion = null;
        multi = null;
        super.onDestroy();
    }

    /** One discovery, one subscription, then the camera's events become cards. */
    private void startWatch() {
        try {
            final Prefs prefs = new Prefs(this);
            final String host = prefs.ip();
            if (!prefs.enabled() || prefs.camCode().isEmpty()) return;
            if (watcher != null && watcher.running()) return;
            final Onvif onvif = new Onvif("admin", prefs.camCode());
            Watcher w = new Watcher(onvif, new Watcher.Sink() {
                public void onEvent(String camera, String line, String image) {
                    try {
                        if (!TvClient.allowed()) return;
                        if (prefs.paused()) { seen("paused " + clock() + " -> not sent (event)"); return; }
                        new TvClient(prefs).notify(camera, line, image);
                        int kb = image == null || image.isEmpty() ? 0 : image.length() * 3 / 4 / 1024;
                        prefs.setLast(kb == 0 ? getString(R.string.last_no_picture) : getString(R.string.last_picture, kb));
                        Log.i(TAG, "event card sent, picture=" + (kb == 0 ? "none" : kb + "KB"));
                    } catch (Exception e) {
                        prefs.setLast("event card not sent: " + e.getClass().getSimpleName());
                        Log.w(TAG, "event card not sent: " + e.getClass().getSimpleName());
                    }
                }
                public void onNote(String note) { Log.i(TAG, note); }
            });
            watcher = w;
            finder = new Thread(new Runnable() {
                public void run() {
                    try {
                        java.util.List<Onvif.Found> found = onvif.discover(Discovery.localIp(), 6000);
                        if (found.isEmpty()) return;
                        final String camIp = found.get(0).ip;
                        try {
                            String own = onvif.deviceName(found.get(0));
                            if (!own.isEmpty() && prefs.camName().isEmpty()) prefs.setCamName(own);
                        } catch (Exception e2) {
                            // the camera's name is a nicety; the watcher must start regardless
                        }
                        w.start(found.get(0));
                        /* With a list of cameras, one beat each in turn; otherwise the single
                           camera that was found, exactly as before. */
                        java.util.List<Cameras.Cam> list = Cameras.load(prefs);
                        if (!list.isEmpty()) {
                            if (multi == null || !multi.running()) {
                                MultiMotion mm = new MultiMotion(list, new MultiMotion.Sink() {
                                    public void onMotion(String names, String first, byte[] jpeg) {
                                        send(first, names, jpeg);
                                    }
                                }, 1000, prefs.motionThreshold());
                                multi = mm;
                                mm.start();
                            }
                            return;
                        }
                        if (motion == null || !motion.running()) {
                            MotionWatch m = new MotionWatch(onvif, new MotionWatch.Sink() {
                                public void onMotion(byte[] jpeg) {
                                    try {
                                        if (!TvClient.allowed()) return;
                                        String image = android.util.Base64.encodeToString(jpeg, android.util.Base64.NO_WRAP);
                                        String name = prefs.camName().isEmpty() ? "Camera" : prefs.camName();
                                        if (prefs.paused()) { seen("paused " + clock() + " -> not sent (camera watch)"); return; }
                                        new TvClient(prefs).notify(name, "Motion detected · " + clock(), image);
                                        int kb = image.length() * 3 / 4 / 1024;
                                        prefs.setLast(getString(R.string.last_picture, kb));
                                        Log.i(TAG, "motion card sent, picture=" + kb + "KB");
                                    } catch (Exception e) {
                                        Log.w(TAG, "motion card not sent: " + e.getClass().getSimpleName());
                                    }
                                }
                            }, 3000, camIp);
                            m.setThreshold(prefs.motionThreshold());
                            motion = m;
                            m.start();
                        }
                    } catch (Exception e) {
                        Log.w(TAG, "watch not started: " + e.getClass().getSimpleName());
                    }
                }
            }, "ezviz-find");
            finder.setDaemon(true);
            finder.start();
        } catch (Throwable t) {
            Log.w(TAG, "watch setup failed: " + t.getClass().getSimpleName());
        }
    }

    /** What the TV said about the picture, in the status line: the only proof it was taken. */
    private void noteImage(Prefs prefs, String answer, String image) {
        try {
            String a = answer == null ? "" : answer;
            int i = a.indexOf("\"image\"");
            if (i >= 0) {
                int c = a.indexOf(':', i);
                int q = a.indexOf('"', c + 1);
                int e = q < 0 ? -1 : a.indexOf('"', q + 1);
                if (q > 0 && e > q) prefs.setLast("TV picture: " + a.substring(q + 1, e));
            }
        } catch (Throwable t) {
            // the status line is a convenience
        }
    }

    /** One card, with the theme drawn on it and the name of what moved. */
    private void send(String camera, String what, byte[] jpeg) {
        try {
            if (!TvClient.allowed()) return;
            Prefs prefs = new Prefs(this);
            if (prefs.paused()) { seen("paused " + clock() + " -> not sent (motion)"); return; }
            String when = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).format(new java.util.Date());
            String image = jpeg == null ? "" : android.util.Base64.encodeToString(jpeg, android.util.Base64.NO_WRAP);
            String answer = new TvClient(prefs).notify(camera, what + " · " + when, image);
            noteImage(prefs, answer, image);
            int kb = image.isEmpty() ? 0 : image.length() * 3 / 4 / 1024;
            prefs.setLast(kb == 0 ? getString(R.string.last_no_picture) : getString(R.string.last_picture, kb));
            Log.i(TAG, "card sent: " + camera + " picture=" + (kb == 0 ? "none" : kb + "KB"));
        } catch (Exception e) {
            Log.w(TAG, "card not sent: " + e.getClass().getSimpleName());
        }
    }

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

            String pkg = sbn.getPackageName();
            if (getPackageName().equals(pkg)) return;      // our own status line is not news

            /* Counted per channel as well as per app: Android mutes one channel at a time, so the
               channel is what tells which one is still ringing (his 25 Dec report). */
            String channel = "";
            try {
                if (android.os.Build.VERSION.SDK_INT >= 26) channel = n.getChannelId();
            } catch (Throwable t) { channel = ""; }
            prefs.saw(channel == null || channel.isEmpty() ? pkg : pkg + " · " + channel);
            startWatch();
            String why = Filter.skip(prefs.pkg(), prefs.enabled(), pkg, n.flags,
                    Notification.FLAG_ONGOING_EVENT, n.category,
                    Notification.CATEGORY_SERVICE, title, text);
            /* A notification we did not expect, but whose words are a camera's, is written down
               in full: that is how the real package name is found instead of guessed. */
            if (why != null && !Filter.wanted(prefs.pkg(), pkg) && Filter.looksLikeCamera(title, text)) {
                String t = title.length() > 40 ? title.substring(0, 40) + "…" : title;
                String x = text.length() > 80 ? text.substring(0, 80) + "…" : text;
                seen("camera-ish " + pkg + " " + clock() + " | " + t + " | " + x);
            } else if (why != null) {
                return;      // counted above; only camera words earn a line of their own
            }
            if (why != null) return;

            /* The picture lives in one of several places, depending on how the camera app built
               its notification (his 8.9.303 report: the card had no picture because nothing was
               ever read from the notification itself). Tried in order: the big picture, the large
               icon as a bitmap, the large icon as an Icon, the picture icon, then any picture
               carried by a MessagingStyle message. */
            Bitmap pic = picture(n, ex);
            String image = pic == null ? "" : shrink(pic);

            String camera = title.isEmpty() ? "Camera" : title;
            String line = text.isEmpty() ? "Motion detected" : text;
            /* v1.7.1: the card always carries the time, so a card with no picture still says when */
            String hhmm = clock();
            if (line.indexOf(hhmm) < 0) line = line + " · " + hhmm;
            if (line.length() > 90) line = line.substring(0, 90);
            int kb = image.isEmpty() ? 0 : (image.length() * 3 / 4 / 1024);
            prefs.setLast(image.isEmpty()
                    ? getString(R.string.last_no_picture)
                    : getString(R.string.last_picture, kb));
            lastPic = image.isEmpty() ? "none" : (lastW + "x" + lastH + " " + kb + "KB");
            Log.i(TAG, "picture=" + lastPic);
            if (!TvClient.allowed()) return;
            /* v1.7.2: paused means "do not send to the TV", not "stop listening". The camera's
               notification still arrives and is still counted; it is only not sent. The check also
               clears a pause that has run out, so this alone is enough even if the alarm never ran. */
            if (prefs.paused()) {
                seen("paused " + clock() + " -> not sent to the TV");
                prefs.setLast(getString(R.string.paused_note));
                return;
            }
            TvClient tv = new TvClient(prefs);
            tv.notify(camera, line, image);
            seen("notif " + sbn.getPackageName() + " " + clock() + " -> sent, HTTP " + tv.lastCode
                    + (image.isEmpty() ? ", no picture" : ", picture " + kb + "KB"));
        } catch (Exception e) {
            String msg = String.valueOf(e.getMessage());
            /* A pairing the TV no longer knows is repaired here, by itself: ask the screen for its
               numbers, read them, pair again. The owner taps nothing (his 25 Dec rule: the pairing
               must never break, not even after a restart or an update). */
            if (msg.contains("refused: 401") || msg.contains("refused: 403")) {
                final Prefs p2 = new Prefs(this);
                p2.setToken("");
                Pairer.repair(p2, new Pairer.Callback() {
                    public void onResult(boolean paired, String name, String note) {
                        Log.i(TAG, "repair " + (paired ? "paired" : "not paired yet"));
                    }
                });
            }
            // Only the failure's kind is logged: never the notification's text or the token.
            seen("notif " + (sbn == null ? "?" : sbn.getPackageName()) + " " + clock()
                    + " -> failed: " + e.getClass().getSimpleName());
            Log.w(TAG, "not sent: " + e.getClass().getSimpleName());
        }
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString().trim(); }

    /** The picture of a notification, from whichever place the app put it, or null. */
    private Bitmap picture(Notification n, Bundle ex) {
        try {
            Object big = ex.get(Notification.EXTRA_PICTURE);
            if (big instanceof Bitmap) return (Bitmap) big;
        } catch (Throwable t) {}
        try {
            Object large = ex.get(Notification.EXTRA_LARGE_ICON_BIG);
            if (large instanceof Bitmap) return (Bitmap) large;
        } catch (Throwable t) {}
        try {
            Object large = ex.get("android.largeIcon");
            if (large instanceof Bitmap) return (Bitmap) large;
            if (large instanceof Icon) return fromIcon((Icon) large);
        } catch (Throwable t) {}
        try {
            Object pIcon = ex.get("android.pictureIcon");
            if (pIcon instanceof Bitmap) return (Bitmap) pIcon;
            if (pIcon instanceof Icon) return fromIcon((Icon) pIcon);
        } catch (Throwable t) {}
        try {
            Icon li = n.getLargeIcon();
            if (li != null) return fromIcon(li);
        } catch (Throwable t) {}
        /* A conversation-style notification keeps its pictures on the messages themselves. */
        try {
            Parcelable[] msgs = ex.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (msgs != null) {
                for (int i = msgs.length - 1; i >= 0; i--) {
                    Bundle b = (Bundle) msgs[i];
                    String uri = b.getString("uri");
                    if (uri != null && !uri.isEmpty()) {
                        Bitmap fromUri = decode(Uri.parse(uri));
                        if (fromUri != null) return fromUri;
                    }
                    Object pic = b.get("picture");
                    if (pic instanceof Bitmap) return (Bitmap) pic;
                }
            }
        } catch (Throwable t) {}
        return null;
    }

    /** An Icon as a bitmap, without the hidden API: load it as a drawable and read or draw it. */
    private Bitmap fromIcon(Icon ic) {
        try {
            android.graphics.drawable.Drawable d = ic.loadDrawable(this);
            if (d instanceof android.graphics.drawable.BitmapDrawable) return ((android.graphics.drawable.BitmapDrawable) d).getBitmap();
            if (d != null) {
                int w = Math.max(1, d.getIntrinsicWidth()), h = Math.max(1, d.getIntrinsicHeight());
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                android.graphics.Canvas c = new android.graphics.Canvas(b);
                d.setBounds(0, 0, w, h);
                d.draw(c);
                return b;
            }
        } catch (Throwable t) {}
        return null;
    }

    private Bitmap decode(Uri uri) {
        try {
            java.io.InputStream in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            Bitmap b = BitmapFactory.decodeStream(in);
            try { in.close(); } catch (Throwable t) {}
            return b;
        } catch (Throwable t) {
            return null;
        }
    }

    /* v1.7.1 (his decision): no 640 px cap - the card is not made bigger, the picture is made
       sharper. The picture is centre-cropped to exactly 16:9 (never stretched, so nothing is
       distorted) and then kept at the camera's own resolution; only the BYTES are capped, at
       380 KB, because bridge/service.js drops anything over 400 KB and a dropped picture leaves
       the card without one. Quality first, then size in 15 % steps, until it fits. */
    /* what the last picture really was, in pixels - shown on the phone so the numbers are visible */
    private static String lastPic = "none";
    private static int lastW = 0, lastH = 0;
    static String lastPicture() { return lastPic; }

    /* v8.9.371: the cap is on what actually goes over the wire, not on the JPEG. The picture travels
       base64 inside a JSON body that the bridge refuses above 1,500,000 bytes (service.js:1304, 413 at
       :1568), and base64 is 4/3 of the file plus the rest of the JSON. A JPEG under the old 1,200,000
       cap arrived as 1.6 MB and was answered 413 - the card then had no picture at all, which is the
       "no picture" he reports. The ceiling is computed on the encoded body so a picture this passes
       cannot be refused on arrival. */
    private static final int BRIDGE_BODY_MAX = 1500000;
    private static final int BODY_RESERVE = 60000;   /* camera, text, signature and JSON punctuation */
    static boolean fitsBody(int jpegBytes) {
        long b64 = 4L * ((jpegBytes + 2L) / 3L);
        return b64 + BODY_RESERVE <= BRIDGE_BODY_MAX;
    }

    static String shrink(Bitmap src) {
        if (src == null) return "";
        int w = src.getWidth(), h = src.getHeight();
        if (w <= 0 || h <= 0) return "";
        int cw = w, ch = w * 9 / 16;              /* the widest 16:9 band the source allows */
        if (ch > h) { ch = h; cw = h * 16 / 9; }
        Bitmap crop;
        try { crop = Bitmap.createBitmap(src, (w - cw) / 2, (h - ch) / 2, cw, ch); }
        catch (Throwable t) { crop = src; cw = w; ch = h; }
        /* v1.8.0 (his decision, 26 Dec): the card follows the content, so the picture is sent at the
           camera's own resolution - no 1920 cap. Only the bytes are capped, at 1.2 MB, because the
           bridge keeps up to 1.5 MB and a dropped picture leaves the card without one. */
        int cap = cw;
        for (int pass = 0; pass < 4; pass++) {
            int tw = cap * (100 - pass * 20) / 100;
            int th = Math.max(2, tw * 9 / 16);
            Bitmap scaled = (tw == cw && th == ch) ? crop : Bitmap.createScaledBitmap(crop, tw, th, true);
            for (int q = 92; q >= 40; q -= 6) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                scaled.compress(Bitmap.CompressFormat.JPEG, q, out);
                if (fitsBody(out.size())) { lastW = tw; lastH = th; return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP); }
            }
        }
        return "";
    }
}
