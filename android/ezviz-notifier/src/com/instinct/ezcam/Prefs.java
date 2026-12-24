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

    public void setIp(String v) { sp.edit().putString("ip", v.trim()).apply(); }
    public void setPort(int v) { sp.edit().putInt("port", v).apply(); }
    public void setToken(String v) { sp.edit().putString("token", v).apply(); }
    public void setPkg(String v) { sp.edit().putString("pkg", v.trim()).apply(); }
    public void setEnabled(boolean v) { sp.edit().putBoolean("enabled", v).apply(); }
}
