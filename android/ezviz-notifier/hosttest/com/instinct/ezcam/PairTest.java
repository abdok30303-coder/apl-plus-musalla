package com.instinct.ezcam;

import android.content.Context;
import java.util.List;
import java.util.concurrent.CountDownLatch;

/** Drives the real discovery and pairing code against a desktop copy of the TV's receiver. */
public class PairTest {
    public static void main(String[] a) throws Exception {
        String ip = a[0];
        int port = Integer.parseInt(a[1]);
        int mdnsPort = Integer.parseInt(a[2]);

        final Prefs p = new Prefs(new Context());

        System.out.println("ASK=" + Pairer.askScreen(ip, port));

        String code = Pairer.codeFrom(p, ip, port);
        System.out.println("CODE_READ=" + (code == null ? "" : code));

        final CountDownLatch pairLatch = new CountDownLatch(1);
        final boolean[] paired = {false};
        final String[] note = {""};
        Pairer.autoPair(p, ip, port, new Pairer.Callback() {
            public void onResult(boolean ok, String name, String why) {
                paired[0] = ok; note[0] = why; pairLatch.countDown();
            }
        });
        pairLatch.await();
        System.out.println("AUTO_PAIRED=" + paired[0]);
        System.out.println("AUTO_NOTE=" + note[0]);
        System.out.println("TOKEN_SAVED=" + p.token().matches("[a-f0-9]{48}"));
        System.out.println("IP_SAVED=" + p.ip().equals(ip));

        /* the sweep, over an explicit prefix so it runs without a phone */
        final CountDownLatch scanLatch = new CountDownLatch(1);
        final StringBuilder found = new StringBuilder();
        Discovery.scanRange("127.0.0.", port, new Discovery.Callback() {
            public void onFound(List<Discovery.Device> soFar) { }
            public void onDone(List<Discovery.Device> all) {
                for (Discovery.Device d : all) found.append(d.ip).append("/").append(d.ready).append("/").append(d.name).append(" ");
                scanLatch.countDown();
            }
        });
        scanLatch.await();
        System.out.println("SCAN_FOUND=" + found.toString().trim());

        /* mDNS: what the launcher advertises, read by the phone's own querier */
        List<Mdns.Service> svcs = Mdns.query("_salah._tcp.local", 2000, mdnsPort);
        StringBuilder md = new StringBuilder();
        for (Mdns.Service s : svcs) {
            md.append(s.name).append("@").append(s.ip).append(":").append(s.port)
              .append(" name=").append(s.txt.get("name")).append(" code=").append(s.txt.get("code")).append(" ");
        }
        System.out.println("MDNS_FOUND=" + md.toString().trim());
    }
}
