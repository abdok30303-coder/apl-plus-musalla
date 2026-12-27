package com.instinct.ezcam;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Four cameras, one beat at a time.
 *
 * Asking every camera every three seconds would hammer the Wi-Fi and the battery, so the loop
 * takes one camera per beat and comes back round: with four cameras each one is looked at every
 * fourth beat. The comparison per camera is the same rule as a single camera (cells changed, not
 * average brightness). Two cameras moving in the same round become one card that names both,
 * because two cards for one walk across the yard is noise.
 */
public final class MultiMotion implements Runnable {

    public interface Sink {
        /** One card: the names joined for the title, and the picture of the first camera. */
        void onMotion(String names, String firstCamera, byte[] jpeg);
    }

    public static final class Stat {
        public String name = "", ip = "";
        public boolean ever = false;
        public long lastOk = 0, cards = 0;
        public int lastChanged = 0;
        public String lastWhy = "";
    }

    private final List<Cameras.Cam> cams;
    private final Sink sink;
    private final int beatMs;
    private final int threshold;
    private volatile boolean running = false;
    private Thread thread;

    private final Map<String, int[]> previous = new LinkedHashMap<String, int[]>();
    private final Map<String, Long> lastCard = new LinkedHashMap<String, Long>();
    private final Map<String, Stat> stats = new LinkedHashMap<String, Stat>();
    private final List<Cameras.Cam> batch = new ArrayList<Cameras.Cam>();
    private byte[] batchPicture;
    private long lastBatchCard = 0;

    public MultiMotion(List<Cameras.Cam> cams, Sink sink, int beatMs, int threshold) {
        this.cams = cams;
        this.sink = sink;
        this.beatMs = Math.max(700, beatMs);
        this.threshold = Math.max(1, threshold);
        for (Cameras.Cam c : cams) {
            Stat s = new Stat();
            s.name = c.name;
            s.ip = c.ip;
            stats.put(c.ip, s);
            lastCard.put(c.ip, 0L);
        }
    }

    public void start() {
        if (running || cams.isEmpty()) return;
        running = true;
        thread = new Thread(this, "ezviz-multi");
        thread.setDaemon(true);
        thread.start();
    }

    public void stop() { running = false; if (thread != null) thread.interrupt(); thread = null; }

    public boolean running() { return running; }

    private static volatile List<Stat> lastStats = new ArrayList<Stat>();

    public List<Stat> stats() { return new ArrayList<Stat>(stats.values()); }

    /** What the screen reads: the last state of every camera. */
    public static List<Stat> lastStats() { return lastStats; }

    public void run() {
        int i = 0;
        while (running) {
            try {
                Cameras.Cam cam = cams.get(i % cams.size());
                i++;
                look(cam);
                flushIfDue();
                lastStats = new ArrayList<Stat>(stats.values());
            } catch (Exception e) {
                // One bad beat is not the end of the loop.
            }
            sleep(beatMs);
        }
    }

    private void look(Cameras.Cam cam) {
        Stat st = stats.get(cam.ip);
        Onvif onvif = new Onvif("admin", cam.code);
        String url = "http://" + cam.ip + "/onvif/snapshot?" + (onvif.knownProfile == null ? "Profile_1" : onvif.knownProfile);
        byte[] jpeg = onvif.snapshot(url);
        if (jpeg == null) {
            if (st != null) st.lastWhy = "no picture (HTTP " + onvif.lastStatus + ")";
            return;
        }
        int[] grey = MotionWatch.shrink(jpeg);
        if (grey == null) {
            if (st != null) st.lastWhy = "not a JPEG";
            return;
        }
        int[] before = previous.get(cam.ip);
        int changed = before == null ? 0 : MotionWatch.changed(before, grey);
        boolean motion = before != null && MotionWatch.isMotion(before, grey, threshold);
        previous.put(cam.ip, grey);
        if (st != null) {
            st.ever = true;
            st.lastOk = System.currentTimeMillis();
            st.lastChanged = changed;
            st.lastWhy = motion ? "motion" : "still";
        }
        if (!motion) return;
        long now = System.currentTimeMillis();
        Long last = lastCard.get(cam.ip);
        if (last != null && now - last < MotionWatch.COOLDOWN_MS) return;
        lastCard.put(cam.ip, now);
        if (st != null) st.cards++;
        batch.add(cam);
        if (batchPicture == null) batchPicture = jpeg;
    }

    /** One card for everything that moved in this round, and not again for ten seconds. */
    private void flushIfDue() {
        if (batch.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (now - lastBatchCard < MotionWatch.COOLDOWN_MS) return;
        StringBuilder names = new StringBuilder();
        for (Cameras.Cam c : batch) {
            if (names.length() > 0) names.append(" + ");
            names.append(c.name);
        }
        String first = batch.get(0).name;
        byte[] pic = batchPicture;
        batch.clear();
        batchPicture = null;
        lastBatchCard = now;
        sink.onMotion(names.toString(), first, pic);
    }

    private void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }
}
