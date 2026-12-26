package com.instinct.ezcam;

import android.content.Context;
import android.content.SharedPreferences;

/** Everything the app remembers: the TV's address, the paired token and which package it listens to. */
public class Prefs {
    private final SharedPreferences sp;

    public Prefs(Context c) {
        sp = c.getSharedPreferences("ezcam", Context.MODE_PRIVATE);
    }

    public String ip() { return sp.getString("ip", ""); }
    public int port() { return sp.getInt("port", 8931); }
    public String token() { return sp.getString("token", ""); }
    public String pkg() { return sp.getString("pkg", "com.ezviz"); }
    public boolean enabled() { return sp.getBoolean("enabled", false); }
    /** The camera's verification code, typed once on this phone. */
    public String camCode() { return sp.getString("camCode", ""); }
    public void setCamCode(String v) { sp.edit().putString("camCode", v == null ? "" : v.trim()).apply(); }
    /** What the camera check found, kept so it can be read later. */
    public String camReport() { return sp.getString("camReport", ""); }
    public void setCamReport(String v) { sp.edit().putString("camReport", v == null ? "" : v).apply(); }

    /** What happened to the last notification, in words the owner can read. */
    public String last() { return sp.getString("last", ""); }

    public void setIp(String v) { sp.edit().putString("ip", v.trim()).apply(); }
    public void setPort(int v) { sp.edit().putInt("port", v).apply(); }
    public void setToken(String v) { sp.edit().putString("token", v).apply(); }
    public void setPkg(String v) { sp.edit().putString("pkg", v.trim()).apply(); }
    public void setEnabled(boolean v) { sp.edit().putBoolean("enabled", v).apply(); }
    /** The profile this camera answered with last time, so a silent GetProfiles is not fatal. */
    public String camProfile() { String v = sp.getString("camProfile", ""); return v == null ? "" : v; }
    public void setCamProfile(String v) { sp.edit().putString("camProfile", v == null ? "" : v).apply(); }

    /** One tick per notification, per package: the count that tells the real camera app apart
        from the one we guessed (his 25 Dec report: no com.ezviz notification was ever seen). */
    public void saw(String pkg) {
        if (pkg == null || pkg.isEmpty()) return;
        sp.edit().putInt("seen:" + pkg, sp.getInt("seen:" + pkg, 0) + 1)
                 .putLong("seenAt:" + pkg, System.currentTimeMillis()).apply();
    }

    public String seenTable() {
        StringBuilder b = new StringBuilder();
        for (String k : sp.getAll().keySet()) {
            if (!k.startsWith("seen:")) continue;
            String pkg = k.substring(5);
            int n = sp.getInt(k, 0);
            long at = sp.getLong("seenAt:" + pkg, 0);
            String when = at == 0 ? "" : new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date(at));
            if (b.length() > 0) b.append("\n");
            b.append("  ").append(pkg).append(" x").append(n).append(when.isEmpty() ? "" : " (last " + when + ")");
        }
        return b.toString();
    }

    /** How much change counts as motion: 0 high (5/255), 1 medium (9), 2 low (14). */
    public int motionLevel() { return sp.getInt("motionLevel", 1); }
    public void setMotionLevel(int v) { sp.edit().putInt("motionLevel", Math.max(0, Math.min(2, v))).apply(); }
    /** Cells that must change: high 30, medium 60, low 120 (out of 4096). */
    public int motionThreshold() { return new int[]{30, 60, 120}[motionLevel()]; }

    /* ---- v1.7.2: sending to the TV can be paused, for a while or for good ---- */

    /** Until when sending is paused, in epoch milliseconds; 0 when it is not paused. */
    public long pauseUntil() { return sp.getLong("pauseUntil", 0L); }
    public void setPauseUntil(long v) {
        sp.edit().putLong("pauseUntil", Math.max(0L, v)).putBoolean("pausedForever", false).apply();
    }
    public boolean pausedForever() { return sp.getBoolean("pausedForever", false); }
    public void setPausedForever(boolean v) {
        sp.edit().putBoolean("pausedForever", v).putLong("pauseUntil", 0L).apply();
    }
    public void clearPause() {
        sp.edit().putLong("pauseUntil", 0L).putBoolean("pausedForever", false).apply();
    }

    /** Is sending blocked right now? A pause that has run out clears itself here, so a missed alarm
        or a killed app can never keep the sending off. */
    public boolean paused() {
        if (pausedForever()) return true;
        long until = pauseUntil();
        if (until == 0L) return false;
        if (System.currentTimeMillis() >= until) { sp.edit().putLong("pauseUntil", 0L).apply(); return false; }
        return true;
    }

    /** Whether the card on the TV may make a sound. Off unless the owner turns it on. */
    /* v1.8.1 (his decision, 26 Dec): a switch on the phone that sends an explicit MUTE command with every
       notification. On by default, so "no sound, ever" stays the default; when it is off the phone sends
       no sound command at all and the TV uses its own setting. */
    public boolean muteSound() { return sp.getBoolean("muteSound", true); }
    public void setMuteSound(boolean v) { sp.edit().putBoolean("muteSound", v).apply(); }

    public boolean cardSound() { return sp.getBoolean("cardSound", false); }
    public void setCardSound(boolean v) { sp.edit().putBoolean("cardSound", v).apply(); }

    /** Which card shape the TV gets: 0 classic (untouched), 1 gold frame, 2 plaque, 3 paper. */
    public int cardTheme() { return sp.getInt("cardTheme", 0); }
    public void setCardTheme(int v) { sp.edit().putInt("cardTheme", Math.max(0, Math.min(3, v))).apply(); }

    /** The camera's own name, as the camera or its app said it. Never invented here. */
    public String camName() { String v = sp.getString("camName", ""); return v == null ? "" : v; }
    public void setCamName(String v) { sp.edit().putString("camName", v == null ? "" : v).apply(); }

    /** The cameras as one JSON string; see {@link Cameras}. */
    public String camList() { String v = sp.getString("camList", "[]"); return v == null || v.isEmpty() ? "[]" : v; }
    public void setCamList(String v) { sp.edit().putString("camList", v == null ? "[]" : v).apply(); }

    public void setLast(String v) { sp.edit().putString("last", v == null ? "" : v).apply(); }
}
