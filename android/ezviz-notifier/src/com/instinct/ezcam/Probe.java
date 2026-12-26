package com.instinct.ezcam;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;

/**
 * Why the TV did not answer, in facts instead of a guess.
 *
 * One line per fact: did the port accept a connection, what each path answered, how long it
 * took, and the first characters of the body. Written for the owner to read off the screen and
 * send back, so the next build is built on the answer and not on a theory.
 */
public final class Probe {

    private static final int TIMEOUT_MS = 3000;

    public static String report(String ip, int port) {
        StringBuilder b = new StringBuilder();
        String host = ip == null ? "" : ip.trim();
        b.append("TV ").append(host).append(":").append(port).append('\n');
        if (host.isEmpty()) return b.append("no address saved").toString();

        long t0 = System.currentTimeMillis();
        try {
            Socket s = new Socket();
            s.connect(new InetSocketAddress(host, port), TIMEOUT_MS);
            s.close();
            b.append("connect: ok (").append(System.currentTimeMillis() - t0).append(" ms)\n");
        } catch (Exception e) {
            long ms = System.currentTimeMillis() - t0;
            b.append("connect: ").append(e.getClass().getSimpleName()).append(" after ").append(ms).append(" ms\n");
            b.append("the launcher is not running on the screen right now\n");
            return b.toString();
        }

        b.append(get(host, port, "/bridge-info"));
        b.append(get(host, port, "/pair-ask"));
        b.append(get(host, port, "/ez-config"));
        b.append(post(host, port, "/pair-request"));
        return b.toString();
    }

    private static String get(String host, int port, String path) {
        return call(host, port, path, false);
    }

    private static String post(String host, int port, String path) {
        return call(host, port, path, true);
    }

    /** Two tries, three seconds each: a slow TV is given the same chance twice, not ten. */
    private static String call(String host, int port, String path, boolean isPost) {
        StringBuilder b = new StringBuilder();
        for (int attempt = 1; attempt <= 2; attempt++) {
            long t0 = System.currentTimeMillis();
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL("http://" + host + ":" + port + path).openConnection();
                c.setConnectTimeout(TIMEOUT_MS);
                c.setReadTimeout(TIMEOUT_MS);
                c.setUseCaches(false);
                if (isPost) {
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Length", "0");
                    OutputStream o = c.getOutputStream();
                    o.close();
                }
                int code = c.getResponseCode();
                String body = text(code >= 400 ? c.getErrorStream() : c.getInputStream());
                if (body.length() > 100) body = body.substring(0, 100) + "…";
                b.append(path).append(": HTTP ").append(code).append(" in ")
                        .append(System.currentTimeMillis() - t0).append(" ms  ").append(body).append('\n');
                return b.toString();
            } catch (Exception e) {
                long ms = System.currentTimeMillis() - t0;
                if (attempt == 2) {
                    b.append(path).append(": ").append(e.getClass().getSimpleName())
                            .append(" after ").append(ms).append(" ms\n");
                }
            } finally {
                try { if (c != null) c.disconnect(); } catch (Exception e2) {}
            }
        }
        return b.toString();
    }

    private static String text(InputStream in) {
        try {
            if (in == null) return "";
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[2048];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8").replace('\n', ' ').trim();
        } catch (Exception e) {
            return "";
        }
    }
}
