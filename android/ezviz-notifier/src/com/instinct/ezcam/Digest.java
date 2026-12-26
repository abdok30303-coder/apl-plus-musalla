package com.instinct.ezcam;

import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

/**
 * HTTP Digest, which is what the camera asks for on its snapshot and ISAPI addresses.
 *
 * Kept apart from Android and tested against the worked example in RFC 2617 (Mufasa /
 * Circle Of Life), so the arithmetic is proven before it ever meets a camera.
 */
public final class Digest {

    public final String realm, nonce, qop, opaque, algorithm;

    private Digest(String realm, String nonce, String qop, String opaque, String algorithm) {
        this.realm = realm; this.nonce = nonce; this.qop = qop; this.opaque = opaque; this.algorithm = algorithm;
    }

    /** Reads a WWW-Authenticate header, or null when it is not a Digest challenge. */
    public static Digest parse(String header) {
        if (header == null) return null;
        String h = header.trim();
        if (!h.regionMatches(true, 0, "Digest ", 0, 7)) return null;
        Map<String, String> kv = new HashMap<String, String>();
        String rest = h.substring(7);
        int i = 0;
        while (i < rest.length()) {
            int eq = rest.indexOf('=', i);
            if (eq < 0) break;
            String key = rest.substring(i, eq).trim().replace(",", "").trim();
            int q1 = rest.indexOf('"', eq);
            String val;
            if (q1 >= 0 && rest.substring(eq + 1, q1).trim().isEmpty()) {
                int q2 = rest.indexOf('"', q1 + 1);
                if (q2 < 0) q2 = rest.length();
                val = rest.substring(q1 + 1, q2);
                i = q2 + 1;
            } else {
                int comma = rest.indexOf(',', eq);
                if (comma < 0) comma = rest.length();
                val = rest.substring(eq + 1, comma).trim();
                i = comma + 1;
            }
            kv.put(key.toLowerCase(), val);
        }
        return new Digest(kv.get("realm"), kv.get("nonce"), kv.get("qop"), kv.get("opaque"), kv.get("algorithm"));
    }

    /** The Authorization header value for one request. */
    public String header(String user, String pass, String method, String uri, int nc, String cnonce) {
        String ha1 = md5(user + ":" + realm + ":" + pass);
        String ha2 = md5(method + ":" + uri);
        String ncHex = String.format("%08x", nc);
        String response;
        if (qop != null && qop.toLowerCase().contains("auth")) {
            response = md5(ha1 + ":" + nonce + ":" + ncHex + ":" + cnonce + ":auth:" + ha2);
            return "Digest username=\"" + user + "\", realm=\"" + realm + "\", nonce=\"" + nonce + "\", uri=\"" + uri
                    + "\", qop=auth, nc=" + ncHex + ", cnonce=\"" + cnonce + "\", response=\"" + response + "\""
                    + (opaque == null ? "" : ", opaque=\"" + opaque + "\"")
                    + (algorithm == null ? "" : ", algorithm=" + algorithm);
        }
        response = md5(ha1 + ":" + nonce + ":" + ha2);
        return "Digest username=\"" + user + "\", realm=\"" + realm + "\", nonce=\"" + nonce + "\", uri=\"" + uri
                + "\", response=\"" + response + "\""
                + (opaque == null ? "" : ", opaque=\"" + opaque + "\"");
    }

    static String md5(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] d = md.digest(s.getBytes("UTF-8"));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) {
            return "";
        }
    }
}
