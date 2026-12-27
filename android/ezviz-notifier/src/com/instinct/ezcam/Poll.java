package com.instinct.ezcam;

/**
 * How often the alarm feed is asked. The owner's numbers, as one small state machine so the
 * rules can be tested off the phone:
 *
 *   - never faster than 15 seconds, whatever anyone asks for,
 *   - 30 seconds is the normal pace while things are happening (what a maintained integration
 *     uses against the same cloud), 60 then 120 then 300 while nothing happens,
 *   - back to 30 the moment something happens,
 *   - a 429 or a login challenge stops the polling for 15 minutes and comes back slowly,
 *   - every wait carries a little jitter, so the requests never line up on a second boundary.
 *
 * No Android classes: the app reads nextDelay() and calls back into onAlarm()/onEmpty().
 */
public final class Poll {
    public static final int FLOOR_MS = 15000;
    private static final int[] STEPS = { 30000, 60000, 120000, 300000 };
    private static final long STOP_MS = 15 * 60 * 1000;
    private static final int QUIET_PER_STEP = 3;

    private int step = 0;
    private int quiet = 0;
    private long stoppedUntil = 0;
    private int requests = 0;
    private int alarms = 0;
    private String lastReason = "";

    /** Something happened: back to the normal pace. */
    public void onAlarm() {
        step = 0;
        quiet = 0;
        alarms++;
        lastReason = "an alarm arrived";
    }

    /** Nothing in this look: move one step slower after a few of them. */
    public void onEmpty() {
        quiet++;
        if (quiet >= QUIET_PER_STEP && step < STEPS.length - 1) { step++; quiet = 0; }
    }

    /** The cloud said 429, or asked us to log in again: stop for a while. */
    public void onThrottled(String why) {
        stoppedUntil = System.currentTimeMillis() + STOP_MS;
        step = STEPS.length - 1;
        quiet = 0;
        lastReason = why == null ? "throttled" : why;
    }

    /** A plain failure (network, 5xx): one step slower, but no long stop. */
    public void onError() {
        if (step < STEPS.length - 1) step++;
        quiet = 0;
        lastReason = "error";
    }

    /** How long to wait before the next look, in milliseconds, jitter included. */
    public long nextDelay() {
        long now = System.currentTimeMillis();
        if (stoppedUntil > now) return Math.max(FLOOR_MS, stoppedUntil - now);
        int base = STEPS[step];
        /* two seconds of jitter either way, and never below the floor. */
        long jitter = (long) ((Math.random() * 4000) - 2000);
        long d = base + jitter;
        return Math.max(FLOOR_MS, d);
    }

    public void countRequest() { requests++; }

    public int step() { return step; }
    public int requests() { return requests; }
    public int alarms() { return alarms; }
    public boolean stopped() { return System.currentTimeMillis() < stoppedUntil; }
    public String why() { return lastReason; }
}
