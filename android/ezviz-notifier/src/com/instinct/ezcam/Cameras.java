package com.instinct.ezcam;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The cameras this phone watches: a name to say on the card, an address, and the verification
 * code that camera was given. Saved as one string in the app's own settings, so a reboot or an
 * update never asks for them again.
 */
public final class Cameras {

    public static final class Cam {
        public String name, ip, code;
        public Cam(String name, String ip, String code) {
            this.name = name == null ? "" : name;
            this.ip = ip == null ? "" : ip;
            this.code = code == null ? "" : code;
        }
    }

    private Cameras() {}

    public static List<Cam> load(Prefs p) {
        List<Cam> out = new ArrayList<Cam>();
        try {
            JSONArray a = new JSONArray(p.camList());
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String ip = o.optString("ip", "");
                if (ip.isEmpty()) continue;
                out.add(new Cam(o.optString("name", "Camera"), ip, o.optString("code", "")));
            }
        } catch (Exception e) {
            // An empty or old list is simply no cameras: the single-camera path still works.
        }
        return out;
    }

    public static void save(Prefs p, List<Cam> list) {
        JSONArray a = new JSONArray();
        try {
            for (Cam c : list) {
                JSONObject o = new JSONObject();
                o.put("name", c.name);
                o.put("ip", c.ip);
                o.put("code", c.code);
                a.put(o);
            }
        } catch (Exception e) {
            return;
        }
        p.setCamList(a.toString());
    }

    /** Adds a camera once: the same address twice is the same camera. */
    public static boolean add(Prefs p, Cam cam) {
        List<Cam> list = load(p);
        for (Cam c : list) if (c.ip.equals(cam.ip)) return false;
        list.add(cam);
        save(p, list);
        return true;
    }

    public static void remove(Prefs p, String ip) {
        List<Cam> list = load(p);
        for (int i = list.size() - 1; i >= 0; i--) if (list.get(i).ip.equals(ip)) list.remove(i);
        save(p, list);
    }
}
