package com.instinct.ezcam;

import java.util.List;

/**
 * The real thing: the camera's own events, on the home network, with no cloud and no account.
 *
 * One subscription to the camera's ONVIF event service, then a long poll on it. Every
 * notification that means a camera event (motion, human, intrusion, doorbell - the list lives
 * in Events) makes one picture, and that picture goes to the TV with the camera's name and the
 * time. A dropped subscription is remade; a camera that stops answering is retried slowly and
 * never in a tight loop.
 */
public final class Watcher implements Runnable {

    public interface Sink {
        void onEvent(String camera, String line, String imageBase64);
        void onNote(String note);
    }

    private final Onvif onvif;
    private final Sink sink;
    private volatile boolean running = false;
    private volatile String subscription = "", eventsAddr = "";
    private Thread thread;
    private long sent = 0;

    public Watcher(Onvif onvif, Sink sink) { this.onvif = onvif; this.sink = sink; }

    public void start(Onvif.Found camera) {
        if (running) return;
        running = true;
        subscription = "";
        eventsAddr = "";
        this.camera = camera;
        live = this;
        thread = new Thread(this, "ezviz-watch");
        thread.setDaemon(true);
        thread.start();
    }

    public void stop() { running = false; if (thread != null) thread.interrupt(); thread = null; }

    public boolean running() { return running; }
    public long sent() { return sent; }

    /* The last few things the camera actually said, kept where the screen can read them. */
    private static final java.util.ArrayDeque<String> RAW = new java.util.ArrayDeque<String>();
    private static volatile long events = 0;

    static void keep(String line) {
        synchronized (RAW) {
            RAW.addFirst(line);
            while (RAW.size() > 3) RAW.removeLast();
        }
    }

    public static String[] rawLines() {
        synchronized (RAW) { return RAW.toArray(new String[0]); }
    }

    public static long events() { return events; }

    /** Whether the listener service has a watcher alive right now. */
    public static boolean isWatching() { return live != null && live.running(); }

    private static volatile Watcher live;

    private volatile Onvif.Found camera;
    private volatile String snapshotUrl = "";

    public void run() {
        int backoff = 2000;
        while (running) {
            try {
                if (eventsAddr.isEmpty()) {
                    Onvif.Report r = onvif.check(camera);
                    snapshotUrl = r.snapshotUrl;
                    eventsAddr = r.events ? firstEventAddress(r) : "";
                    if (eventsAddr.isEmpty()) { note("The camera offers no events."); sleep(60000); continue; }
                }
                if (subscription.isEmpty()) {
                    subscription = onvif.subscribe(eventsAddr);
                    if (subscription.isEmpty()) { note("The camera refused a subscription."); sleep(30000); continue; }
                    note("Listening to the camera.");
                    backoff = 2000;
                }
                List<String> topics = onvif.pull(subscription, 20);
                String raw = onvif.lastPullRaw;
                for (String t : topics) keep(t + "  ←  " + shortRaw(raw));
                if (topics.isEmpty()) continue;
                boolean wanted = false;
                for (String t : topics) if (interesting(t)) { wanted = true; break; }
                if (!wanted) continue;
                byte[] pic = onvif.snapshot(snapshotUrl());
                if (pic == null) pic = onvif.isapiPicture(camera.ip);
                /* v8.9.371: this path sent the camera's snapshot as it came. A JPEG over the bridge's
                   body limit was answered 413 and the card arrived with no picture, every time. The
                   same crop and the same base64-aware cap the notification path uses are applied here
                   (EzListener.shrink); if the bytes cannot be decoded the picture is dropped rather
                   than sent raw - a picture that cannot be drawn is no better than none. */
                String image = "";
                if (pic != null) {
                    android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeByteArray(pic, 0, pic.length);
                    if (bmp != null) {
                        image = EzListener.shrink(bmp);
                        bmp.recycle();
                    }
                }
                sink.onEvent("Front balcony", "Motion detected", image);
                sent++;
                events++;
            } catch (Exception e) {
                subscription = "";
                note("Event link dropped: " + e.getClass().getSimpleName());
                sleep(backoff);
                backoff = Math.min(60000, backoff * 2);
            }
        }
    }

    /** A topic that means a camera event rather than housekeeping. */
    public static boolean interesting(String topic) {
        if (topic == null) return false;
        String t = topic.toLowerCase();
        if (t.contains("cellmotiondetector") || t.contains("motion") || t.contains("human")
                || t.contains("intrusion") || t.contains("doorbell") || t.contains("tamper")
                || t.contains("linecross") || t.contains("fielddetector")) return true;
        return false;
    }

    /** The address the camera gave for its picture, or the one this model uses. Never another
        full check: that would cost the event a second and can close the camera's other session. */
    private String snapshotUrl() {
        if (snapshotUrl == null || snapshotUrl.isEmpty()) {
            return "http://" + camera.ip + "/onvif/snapshot?" + (onvif.knownProfile.isEmpty() ? "Profile_1" : onvif.knownProfile);
        }
        return snapshotUrl;
    }

    private static String firstEventAddress(Onvif.Report r) {
        for (String l : r.lines) if (l.startsWith("events: yes at ")) return l.substring("events: yes at ".length()).trim();
        return "";
    }

    /** Enough of the camera's own words to see what it sends, never the whole document. */
    static String shortRaw(String raw) {
        if (raw == null || raw.isEmpty()) return "(empty)";
        String t = raw;
        int body = t.indexOf("<s:Body>");
        if (body >= 0) t = t.substring(body + 8);
        t = t.replaceAll("\\s+", " ").trim();
        return t.length() > 220 ? t.substring(0, 220) + "…" : t;
    }

    private void note(String s) { try { sink.onNote(s); } catch (Exception e) {} }

    private void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }
}
