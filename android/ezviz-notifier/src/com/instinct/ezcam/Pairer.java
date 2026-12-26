package com.instinct.ezcam;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Pairing with nothing typed: the TV publishes its pairing code on its own receiver while the
 * launcher's pairing window is open, so the phone reads it and registers itself. The owner only
 * has to open the pairing row on the TV.
 */
public class Pairer {

    public interface Callback {
        void onResult(boolean paired, String name, String note);
    }

    /** The code the TV is showing, or null when its pairing window is closed. */
    static String codeFrom(Prefs prefs, String ip, int port) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://" + ip + ":" + port + "/pair-code").openConnection();
            c.setConnectTimeout(2500);
            c.setReadTimeout(2500);
            c.setRequestMethod("GET");
            if (c.getResponseCode() != 200) return null;
            String body = read(c.getInputStream());
            JSONObject o = new JSONObject(body);
            String code = o.optString("code", "");
            return code.matches("\\d{6}") ? code : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** What the TV answered when the phone asked it to show its pairing numbers. */
    public static final String ASKED = "asked";
    public static final String ASK_OLD_TV = "old-tv";
    public static final String ASK_TOO_SOON = "too-soon";
    public static final String ASK_NO_ANSWER = "no-answer";

    /** Asks the TV to put its pairing numbers on the screen. */
    public static String askScreen(String ip, int port) {
        /* Two tries, and a longer wait than a card: the receiver on this TV answers the card
           path quickly but can be busy with the card before it, and a three-second wait read as
           "no answer" when the TV was only slow (his 25 Dec report). */
        String last = ASK_NO_ANSWER;
        for (int attempt = 0; attempt < 2; attempt++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL("http://" + ip + ":" + port + "/pair-request").openConnection();
                c.setConnectTimeout(3000);
                c.setReadTimeout(10000);
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Length", "0");
                c.getOutputStream().close();
                int code = c.getResponseCode();
                if (code == 200) return ASKED;
                if (code == 429) return ASK_TOO_SOON;
                if (code == 404) return ASK_OLD_TV;
                last = ASK_NO_ANSWER + ":" + code;
            } catch (Exception e) {
                last = ASK_NO_ANSWER + ":" + e.getClass().getSimpleName();
            } finally {
                try { if (c != null) c.disconnect(); } catch (Exception e2) {}
            }
            try { Thread.sleep(700); } catch (InterruptedException e) { return last; }
        }
        return last;
    }

    /** The TV forgot this phone (a reinstalled build, a wiped list): ask the screen for its
        numbers, read them, and pair again - with no tap from the owner. */
    public static void repair(final Prefs prefs, final Callback cb) {
        final String host = prefs.ip();
        if (host == null || host.isEmpty()) { cb.onResult(false, "", "no TV address"); return; }
        new Thread(new Runnable() {
            public void run() {
                for (int i = 0; i < 4; i++) {
                    String asked = askScreen(host, prefs.port());
                    if (!ASKED.equals(asked) && !ASK_TOO_SOON.equals(asked)) {
                        try { Thread.sleep(3000); } catch (InterruptedException e) { return; }
                        continue;
                    }
                    try { Thread.sleep(4000); } catch (InterruptedException e) { return; }
                    autoPair(prefs, host, prefs.port(), cb);
                    try { Thread.sleep(6000); } catch (InterruptedException e) { return; }
                    if (!prefs.token().isEmpty()) return;
                }
            }
        }).start();
    }

    /** Reads the code and pairs in one go. Safe to call on any discovered address. */
    public static void autoPair(final Prefs prefs, final String ip, final int port, final Callback cb) {
        new Thread(new Runnable() {
            public void run() {
                String code = codeFrom(prefs, ip, port);
                if (code == null) {
                    cb.onResult(false, "", "The TV has no pairing window open. Open Pairing code on the TV, then try again.");
                    return;
                }
                prefs.setIp(ip);
                prefs.setPort(port);
                try {
                    String token = new TvClient(prefs).pair(code, android.os.Build.MODEL);
                    cb.onResult(token != null && !token.isEmpty(), ip, "Paired with " + ip);
                } catch (Exception e) {
                    String m = String.valueOf(e.getMessage());
                    if (m.contains("refused")) cb.onResult(false, ip, "The TV refused the code. Open Pairing code on the TV again.");
                    else if (m.contains("answer") || m.contains("connect") || m.contains("timed out")) cb.onResult(false, ip, "The TV did not answer. Check that it is on and on the same Wi-Fi.");
                    else cb.onResult(false, ip, "Pairing did not finish. Try again.");
                }
            }
        }).start();
    }

    private static String read(InputStream in) {
        try {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            in.close();
            return b.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
