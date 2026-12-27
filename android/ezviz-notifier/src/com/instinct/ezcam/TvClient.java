package com.instinct.ezcam;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Talks to the launcher's receiver on the TV: one pairing call, then one signed call per
 * notification. Every call is HMAC-SHA256 over "timestamp.nonce.body", the same string the
 * receiver rebuilds, so a request cannot be changed or replayed on the way.
 */
public class TvClient {
    private boolean testCard = false;

    private final Prefs prefs;

    public TvClient(Prefs p) { this.prefs = p; }

    /** What the TV answered on the last call: 200 means the card was taken. */
    public int lastCode = 0;

    private static volatile long lastSent = 0;

    /** The notification path and the camera's own events can both fire for one motion. Five
        seconds is one motion, not two cards. */
    public static boolean allowed() {
        long now = System.currentTimeMillis();
        synchronized (TvClient.class) {
            if (now - lastSent < 5000) return false;
            lastSent = now;
            return true;
        }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    private static String hmac(String key, String msg) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return hex(mac.doFinal(msg.getBytes(StandardCharsets.UTF_8)));
    }

    /** Does something answer HTTP on this port? A TCP connect is not enough: his TV had a
        LISTEN socket whose process was gone - the connection succeeded and nothing ever replied
        (8.9.300). Only a real HTTP answer counts. */
    private boolean answers(int port) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("http://" + prefs.ip().trim() + ":" + port + "/pair-code").openConnection();
            c.setConnectTimeout(900);
            c.setReadTimeout(2000);
            c.setRequestMethod("GET");
            int code = c.getResponseCode();
            return code == 200 || code == 404;
        } catch (Exception e) {
            return false;
        } finally {
            try { if (c != null) c.disconnect(); } catch (Exception e2) {}
        }
    }

    /** The port the receiver is really on: the one we know, or the next free one it moved to. */
    private int workingPort() {
        int saved = prefs.port();
        if (answers(saved)) return saved;
        for (int q = 8931; q <= 8940; q++) {
            if (q == saved) continue;
            if (answers(q)) { prefs.setPort(q); return q; }
        }
        return saved;
    }

    private String base() throws Exception {
        String host = prefs.ip();
        if (host == null || host.trim().isEmpty()) throw new Exception("no TV address: type the address the TV shows");
        return "http://" + host.trim() + ":" + workingPort();
    }

    /** The 6-digit code shown on the TV, typed once. Answers the long token to keep. */
    public String pair(String code, String name) throws Exception {
        JSONObject body = new JSONObject();
        body.put("code", code);
        body.put("name", name);
        HttpURLConnection c = (HttpURLConnection) new URL(base() + "/pair").openConnection();
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Connection", "close");
        c.setDoOutput(true);
        c.setConnectTimeout(5000);
        c.setReadTimeout(8000);
        byte[] out = body.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = c.getOutputStream()) { os.write(out); }
        String text = read(c);
        if (c.getResponseCode() != 200) throw new Exception("pair refused: " + c.getResponseCode() + " " + text);
        String token = new JSONObject(text).optString("token", "");
        if (token.isEmpty()) throw new Exception("no token in the answer");
        prefs.setToken(token);
        return token;
    }

    /** One notification: the camera name, the text, and the picture as base64 when there is one.
        If the TV is not where it was, it is looked for once and the same saved pairing is used:
        the token lives on the TV, so a new address does not mean a new code. */
    /** v1.8.4: the test card travels the same way a real one does - same fields, same signature, same
     *  path - with one extra field that tells the TV this was a test (so the gap never blocks it). */
    public String notify(String camera, String text, String imageBase64) throws Exception {
        return notify(camera, text, imageBase64, false);
    }

    public String notify(String camera, String text, String imageBase64, boolean test) throws Exception {
        this.testCard = test;
        try {
            return send(camera, text, imageBase64);
        } catch (Exception e) {
            if (!lost(e)) throw e;
            String found = findTvAgain();
            if (found == null) throw e;
            prefs.setIp(found);
            return send(camera, text, imageBase64);
        }
    }

    /** A connection that never got an answer: the TV may simply be at another address. */
    private boolean lost(Exception e) {
        String m = String.valueOf(e == null ? "" : e.getMessage()).toLowerCase();
        return m.contains("failed to connect") || m.contains("econnrefused") || m.contains("timed out")
                || m.contains("unable to resolve") || m.contains("no route") || m.contains("unexpected end");
    }

    /** The TV's address now, or null. One short scan of this Wi-Fi, never a code. */
    private String findTvAgain() {
        try {
            final java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
            final java.util.List<Discovery.Device> seen = new java.util.ArrayList<Discovery.Device>();
            Discovery.scan(prefs.port(), new Discovery.Callback() {
                public void onFound(java.util.List<Discovery.Device> soFar) { synchronized (seen) { seen.clear(); seen.addAll(soFar); } }
                public void onDone(java.util.List<Discovery.Device> all) { synchronized (seen) { seen.clear(); seen.addAll(all); } done.countDown(); }
            });
            done.await(8, java.util.concurrent.TimeUnit.SECONDS);
            synchronized (seen) {
                if (seen.isEmpty()) return null;
                for (Discovery.Device d : seen) if (d.ready && d.ip != null && !d.ip.equals(prefs.ip())) return d.ip;
                return seen.get(0).ip;
            }
        } catch (Exception e) {
            return null;
        }
    }

    private String send(String camera, String text, String imageBase64) throws Exception {
        String token = prefs.token();
        if (token.isEmpty()) throw new Exception("not paired");
        String ts = String.valueOf(System.currentTimeMillis() / 1000);
        byte[] rnd = new byte[8];
        new SecureRandom().nextBytes(rnd);
        String nonce = hex(rnd);
        JSONObject body = new JSONObject();
        body.put("camera", camera);
        body.put("text", text);
        /* v1.8.1: the switch on the phone decides. On (the default) sends an explicit mute command that the
           TV executes and writes down; off sends no sound command at all, and the TV follows its own setting. */
        if (prefs.muteSound()) body.put("sndMode", "none");
        if (testCard) body.put("test", true);
        body.put("sound", prefs.cardSound());
        if (imageBase64 != null && !imageBase64.isEmpty()) body.put("image", imageBase64);
        String payload = body.toString();
        String sig = hmac(token, ts + "." + nonce + "." + payload);

        HttpURLConnection c = (HttpURLConnection) new URL(base() + "/notify").openConnection();
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("X-EZ-TS", ts);
        c.setRequestProperty("X-EZ-NONCE", nonce);
        c.setRequestProperty("X-EZ-SIG", sig);
        c.setRequestProperty("Connection", "close");
        c.setDoOutput(true);
        c.setConnectTimeout(8000);
        /* The receiver answers as soon as it takes the request, but on a slow TV the answer
           can still take a while: give it a minute instead of ten seconds. */
        c.setReadTimeout(60000);
        try (OutputStream os = c.getOutputStream()) { os.write(payload.getBytes(StandardCharsets.UTF_8)); }
        String answer = read(c);
        int code = c.getResponseCode();
        lastCode = code;
        if (code != 200) throw new Exception("TV refused: " + code + " " + answer);
        return answer;
    }

    private static String read(HttpURLConnection c) {
        try (InputStream in = c.getResponseCode() >= 400 ? c.getErrorStream() : c.getInputStream()) {
            if (in == null) return "";
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
