package com.instinct.ezcam;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

/**
 * Motion without ONVIF events and without the camera app's notification: the picture itself.
 *
 * This camera declares no motion topic on ONVIF (his 25 Dec report: only Source, State,
 * HardDisk), so the only thing left that is always true is the picture. One snapshot every few
 * seconds, shrunk to 64x64 grey, compared with the one before. A real change - a person, a car -
 * moves many cells by a lot; light drifting or sensor noise moves few by a little.
 *
 * Cheap on purpose: one authenticated HTTP GET per beat, one small decode, no video stream.
 */
public final class MotionWatch implements Runnable {

    public interface Sink {
        void onMotion(byte[] jpeg);
    }

    private final Onvif onvif;
    private final Sink sink;
    private final String ip;
    private final int intervalMs;
    private volatile boolean running = false;
    private Thread thread;
    private int[] previous;
    private long lastCard = 0;

    /* Motion is counted in cells that changed by more than this, not in average brightness:
       a passing cloud moves every cell by a little and must not ring, a person moves a few
       hundred cells by a lot and must. Measured on a simulated scene: stillness and slow light
       drift change 0 cells, a person walking changes 288, a cat at the far wall 36, and a noisy
       sensor changes at most 1. */
    public static final int CELL_DELTA = 35;
    public static final int THRESHOLD = 60;      // cells, the medium setting
    private int threshold = THRESHOLD;

    /* What the screen can read back: how many pictures were compared, how much the last two
       differed, and whether a card was sent for the change that is on screen now. */
    private static volatile long frames = 0;
    private static volatile int lastDiff = 0;
    private static volatile int lastChanged = 0;
    private static volatile long lastCardAt = 0;

    public void setThreshold(int t) { threshold = Math.max(1, t); }
    public static long frames() { return frames; }
    public static int lastDiff() { return lastDiff; }
    public static int lastChanged() { return lastChanged; }
    public static boolean motionRecently() { return System.currentTimeMillis() - lastCardAt < 60000; }
    /** A card at most this often, however busy the scene is. */
    public static final long COOLDOWN_MS = 10000;

    public MotionWatch(Onvif onvif, Sink sink, int intervalMs, String ip) {
        this.onvif = onvif;
        this.ip = ip == null ? "" : ip;
        this.sink = sink;
        this.intervalMs = Math.max(1500, intervalMs);
    }

    public void start() {
        if (running) return;
        running = true;
        thread = new Thread(this, "ezviz-motion");
        thread.setDaemon(true);
        thread.start();
    }

    public void stop() { running = false; if (thread != null) thread.interrupt(); thread = null; }

    public boolean running() { return running; }

    public void run() {
        String url = "";
        int misses = 0;
        while (running) {
            try {
                if (url.isEmpty()) url = url();
                byte[] jpeg = onvif.snapshot(url);
                if (jpeg == null) {
                    misses++;
                    if (misses >= 3) { url = ""; misses = 0; }     // take the address again
                    sleep(intervalMs);
                    continue;
                }
                misses = 0;
                int[] grey = shrink(jpeg);
                if (grey != null) {
                    int d = previous == null ? 0 : diff(previous, grey);
                    int c = previous == null ? 0 : changed(previous, grey);
                    boolean motion = previous != null && isMotion(previous, grey, threshold);
                    previous = grey;
                    frames++;
                    lastDiff = d;
                    lastChanged = c;
                    long now = System.currentTimeMillis();
                    if (motion && now - lastCard > COOLDOWN_MS) {
                        lastCard = now;
                        lastCardAt = now;
                        sink.onMotion(jpeg);
                    }
                }
            } catch (Exception e) {
                sleep(intervalMs);
            }
            sleep(intervalMs);
        }
    }

    /** The camera's own snapshot address when it gave one, this model's address otherwise. */
    private String url() {
        String u = onvif.snapshotUrlHint();
        if (u != null && !u.isEmpty()) return u;
        String profile = onvif.knownProfile == null || onvif.knownProfile.isEmpty() ? "Profile_1" : onvif.knownProfile;
        return "http://" + ip + "/onvif/snapshot?" + profile;
    }

    /** 64x64 grey, or null when the bytes are not a picture. */
    static int[] shrink(byte[] jpeg) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 8;
            Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, o);
            if (b == null) return null;
            Bitmap small = Bitmap.createScaledBitmap(b, 64, 64, true);
            int[] out = new int[64 * 64];
            for (int y = 0; y < 64; y++) {
                for (int x = 0; x < 64; x++) {
                    int p = small.getPixel(x, y);
                    int r = (p >> 16) & 0xFF, g = (p >> 8) & 0xFF, bl = p & 0xFF;
                    out[y * 48 + x] = (r * 30 + g * 59 + bl * 11) / 100;
                }
            }
            return out;
        } catch (Throwable t) {
            return null;
        }
    }

    /** The whole rule: enough cells changed, and not the whole picture at once. A light coming
        on changes nearly every cell and is not a person; the IR switching at dusk must not ring. */
    public static boolean isMotion(int[] before, int[] after, int threshold) {
        if (before == null || after == null || before.length != after.length || before.length == 0) return false;
        int c = changed(before, after);
        if (c > (before.length * 9) / 10) return false;
        return c >= threshold;
    }

    /** How many cells changed by more than CELL_DELTA: the number that decides motion. */
    public static int changed(int[] a, int[] b) {
        if (a == null || b == null || a.length != b.length || a.length == 0) return 0;
        int n = 0;
        for (int i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > CELL_DELTA) n++;
        return n;
    }

    /** The mean change per cell, 0..255. Pure arithmetic, so it is tested off the phone. */
    public static int diff(int[] a, int[] b) {
        if (a == null || b == null || a.length != b.length || a.length == 0) return 0;
        long sum = 0;
        for (int i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
        return (int) (sum / a.length);
    }

    private void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }
}
