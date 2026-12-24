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
    private final Prefs prefs;

    public TvClient(Prefs p) { this.prefs = p; }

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

    private String base() {
        return "http://" + prefs.ip() + ":" + prefs.port();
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

    /** One notification: the camera name, the text, and the picture as base64 when there is one. */
    public String notify(String camera, String text, String imageBase64) throws Exception {
        String token = prefs.token();
        if (token.isEmpty()) throw new Exception("not paired");
        String ts = String.valueOf(System.currentTimeMillis() / 1000);
        byte[] rnd = new byte[8];
        new SecureRandom().nextBytes(rnd);
        String nonce = hex(rnd);
        JSONObject body = new JSONObject();
        body.put("camera", camera);
        body.put("text", text);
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
        c.setConnectTimeout(5000);
        c.setReadTimeout(10000);
        try (OutputStream os = c.getOutputStream()) { os.write(payload.getBytes(StandardCharsets.UTF_8)); }
        String answer = read(c);
        int code = c.getResponseCode();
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
