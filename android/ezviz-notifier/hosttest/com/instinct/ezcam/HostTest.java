package com.instinct.ezcam;

import android.content.Context;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Base64;

/** Drives the real TvClient against a desktop copy of the launcher's receiver. */
public class HostTest {
    public static void main(String[] a) throws Exception {
        String ip = a[0];
        int port = Integer.parseInt(a[1]);
        String code = a[2];
        String jpegPath = a[3];

        Prefs p = new Prefs(new Context());
        p.setIp(ip);
        p.setPort(port);
        p.setPkg("com.ezviz");
        p.setEnabled(true);

        boolean wrongRefused = false;
        try { new TvClient(p).pair("000000", "host-test"); } catch (Exception e) { wrongRefused = true; }
        System.out.println("WRONG_CODE_REFUSED=" + wrongRefused);

        boolean unpairedRefused = false;
        try { new TvClient(p).notify("x", "y", ""); } catch (Exception e) { unpairedRefused = true; }
        System.out.println("UNPAIRED_NOTIFY_REFUSED=" + unpairedRefused);

        String token = new TvClient(p).pair(code, "host-test");
        System.out.println("PAIRED=" + (token != null && token.matches("[a-f0-9]{48}")));
        System.out.println("TOKEN_SAVED=" + p.token().equals(token));

        byte[] jpeg = Files.readAllBytes(Paths.get(jpegPath));
        String img = Base64.getEncoder().encodeToString(jpeg);
        System.out.println("JPEG_BYTES=" + jpeg.length);
        System.out.println("NOTIFY_IMAGE=" + new TvClient(p).notify("الباب الأمامي", "حركة أمام الكاميرا", img));
        System.out.println("NOTIFY_PLAIN=" + new TvClient(p).notify("Camera alert", "Test from the phone", ""));

        // a timestamp 5 minutes old: the receiver's window is +-60 s
        String staleBody = "{\"camera\":\"door\",\"text\":\"old\"}";
        String[] stale = raw(p, staleBody, -300);
        System.out.println("STALE_STATUS=" + stale[0]);
        System.out.println("STALE_WHY_CLOCK=" + (stale[1] != null && stale[1].indexOf("clock") >= 0));

        // bytes that are not a JPEG at all
        byte[] junk = new byte[400];
        for (int i = 0; i < junk.length; i++) junk[i] = (byte) (i * 7 + 3);
        System.out.println("NOTIFY_CORRUPT_IMAGE=" + new TvClient(p).notify("door", "corrupt picture", Base64.getEncoder().encodeToString(junk)));

        // a JPEG far over the receiver's 90 KB ceiling
        byte[] big = new byte[150000];
        big[0] = (byte) 0xFF; big[1] = (byte) 0xD8;
        for (int i = 2; i < big.length; i++) big[i] = (byte) (i % 251);
        System.out.println("NOTIFY_OVERSIZE_IMAGE=" + new TvClient(p).notify("door", "big picture", Base64.getEncoder().encodeToString(big)));

        p.setToken("0123456789abcdef0123456789abcdef0123456789abcdef");
        boolean badTokenRefused = false;
        try { new TvClient(p).notify("x", "y", ""); } catch (Exception e) { badTokenRefused = true; }
        System.out.println("UNKNOWN_TOKEN_REFUSED=" + badTokenRefused);
    }

    /** A signed request built by hand, so the test can move the clock. Returns {status, body}. */
    static String[] raw(Prefs p, String body, long secondsOffset) throws Exception {
        String token = p.token();
        String ts = String.valueOf(System.currentTimeMillis() / 1000 + secondsOffset);
        String nonce = Long.toHexString(System.nanoTime()) + "abcdef";
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(token.getBytes("UTF-8"), "HmacSHA256"));
        byte[] d = mac.doFinal((ts + "." + nonce + "." + body).getBytes("UTF-8"));
        StringBuilder sig = new StringBuilder();
        for (byte x : d) sig.append(String.format("%02x", x));

        java.net.HttpURLConnection c = (java.net.HttpURLConnection)
                new java.net.URL("http://" + p.ip() + ":" + p.port() + "/notify").openConnection();
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Connection", "close");
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("X-EZ-TS", ts);
        c.setRequestProperty("X-EZ-NONCE", nonce);
        c.setRequestProperty("X-EZ-SIG", sig.toString());
        c.setDoOutput(true);
        c.getOutputStream().write(body.getBytes("UTF-8"));
        int code = c.getResponseCode();
        java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = "";
        if (in != null) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[2048];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            text = out.toString("UTF-8");
        }
        return new String[]{String.valueOf(code), text};
    }
}
