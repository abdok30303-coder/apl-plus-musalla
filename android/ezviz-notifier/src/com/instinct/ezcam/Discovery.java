package com.instinct.ezcam;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Finds the TV on the same Wi-Fi: the launcher's receiver answers on one port, so a short TCP
 * connect to every address of the phone's own /24 finds it in a few seconds. Nothing leaves the
 * home network, nothing is sent to the internet, and a device is only listed when that port
 * accepts a connection.
 */
public class Discovery {

    /** One device that answered, and how it was found. */
    public static class Device {
        public final String ip;
        public final boolean ready;   // the launcher's receiver answered its own status on 8931
        public final String name;     // a name for the screen, or a plain word when none is known
        public final String code;     // the pairing code the TV published, when it published one
        public final String source;   // "SSDP", "mDNS" or "scan" - how the screen was found
        public final String note;     // why it is not ready, when it is not
        Device(String ip, boolean ready, String name, String code, String source, String note) {
            this.ip = ip; this.ready = ready; this.name = name;
            this.code = code == null ? "" : code;
            this.source = source == null ? "" : source;
            this.note = note == null ? "" : note;
        }
        Device(String ip, boolean ready, String name, String code) { this(ip, ready, name, code, "", ""); }
        Device(String ip, boolean ready, String name) { this(ip, ready, name, "", "", ""); }
        public String label() {
            return name + " \u2014 " + ip + (ready ? "  \u2713" : "") + (source.isEmpty() ? "" : "  [" + source + "]");
        }
    }

    /** The screen's name when the network knows one, else a plain word for what answered. */
    static String nameOf(String ip, boolean ready) {
        try {
            String n = java.net.InetAddress.getByName(ip).getCanonicalHostName();
            if (n != null && !n.isEmpty() && !n.equals(ip) && n.indexOf('.') < 0) return n;
            if (n != null && !n.isEmpty() && !n.equals(ip) && !n.matches("^[0-9.]+$")) return n;
        } catch (Exception e) {}
        return ready ? "Salah Launcher" : "TV";
    }

    public interface Callback {
        void onFound(List<Device> soFar);
        void onDone(List<Device> all);
    }

    /** "192.168.1.20" -> "192.168.1." — the /24 the phone is on. Empty when there is none. */
    static String prefixOf(String ip) {
        if (ip == null) return "";
        String[] p = ip.trim().split("\\.");
        if (p.length != 4) return "";
        for (String s : p) {
            try { int v = Integer.parseInt(s); if (v < 0 || v > 255) return ""; } catch (Exception e) { return ""; }
        }
        return p[0] + "." + p[1] + "." + p[2] + ".";
    }

    /** "192.168.8.6" -> "192.168.8.1-254": the range the sweep tries, said on screen. */
    static String rangeOf(String ip) {
        String p = prefixOf(ip);
        return p.isEmpty() ? "" : p + "1-254";
    }

    /**
     * True when this address is the phone's own. The phone is never the TV, and a field filled
     * with the phone's address sends the owner looking for a TV that was never there.
     */
    static boolean isOwn(String ip) { return isOwn(ip, localIp()); }

    static boolean isOwn(String ip, String own) {
        if (ip == null || own == null) return false;
        String a = ip.trim(), b = own.trim();
        return !a.isEmpty() && !b.isEmpty() && a.equals(b);
    }

    /** The phone's own address on Wi-Fi, from the interfaces it actually has. */
    static String localIp() {
        try {
            Enumeration<NetworkInterface> all = NetworkInterface.getNetworkInterfaces();
            while (all != null && all.hasMoreElements()) {
                NetworkInterface n = all.nextElement();
                if (!n.isUp() || n.isLoopback()) continue;
                String name = n.getName() == null ? "" : n.getName();
                if (!(name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("eth"))) continue;
                Enumeration<java.net.InetAddress> addrs = n.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    java.net.InetAddress a = addrs.nextElement();
                    String h = a.getHostAddress();
                    if (a instanceof java.net.Inet4Address && !a.isLoopbackAddress() && prefixOf(h).length() > 0) return h;
                }
            }
        } catch (Exception e) {}
        return "";
    }

    private static boolean portOpen(String ip, int port, int timeoutMs) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(ip, port), timeoutMs);
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            try { s.close(); } catch (Exception e) {}
        }
    }

    /**
     * True when the launcher's own receiver answers on that address. It answers /pair-code
     * with 200 while a pairing window is open and 404 when it is closed: either way it is our
     * receiver, and anything else on the port is not a TV.
     */
    private static boolean receiverThere(String ip, int port) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://" + ip + ":" + port + "/pair-code").openConnection();
            c.setConnectTimeout(1200);
            c.setReadTimeout(1500);
            c.setRequestMethod("GET");
            int code = c.getResponseCode();
            try { if (code >= 400 && c.getErrorStream() != null) c.getErrorStream().close(); } catch (Exception e) {}
            return code == 200 || code == 404;
        } catch (Exception e) {
            return false;
        }
    }

    /** The two ports that say "this is a Samsung TV", the same pair Apps2Samsung looks for:
        the SDB debug port (26101, open when Developer Mode is on) and the TV's REST API (8001). */
    static final int SDB_PORT = 26101;
    static final int TV_API_PORT = 8001;

    /** True when either Samsung port answers: a screen, even when our receiver is not listening. */
    static boolean samsungThere(String ip) {
        return portOpen(ip, SDB_PORT, 350) || portOpen(ip, TV_API_PORT, 350);
    }

    /** The reason a Samsung screen cannot be used yet, said in words. */
    static String notReadyNote(boolean sdb, boolean api) {
        if (sdb) return "Samsung TV: the launcher's receiver is not answering on its port";
        if (api) return "Samsung TV without Developer Mode, and the receiver is not answering";
        return "Samsung TV: the receiver is not answering";
    }

    /**
     * Scans the phone's /24 in parallel. onFound fires as devices answer, onDone once when the
     * whole range has been tried — a few seconds at most.
     */
    /** The TV's own service, as the launcher advertises it. */
    static final String SERVICE = "_salah._tcp.local";

    /** Adds a device, keeping the better answer for the same address (ready beats not ready). */
    static void add(List<Device> list, Device d) {
        for (int i = 0; i < list.size(); i++) {
            Device e = list.get(i);
            if (!e.ip.equals(d.ip)) continue;
            if (!e.ready && d.ready) list.set(i, d);
            return;
        }
        list.add(d);
    }

    /** All three ways at once: mDNS, then SSDP, then the sweep of the ranges. */
    public static void scan(final int port, final Callback cb) {
        new Thread(new Runnable() {
            public void run() {
                final List<Device> merged = new ArrayList<Device>();

                /* 1) mDNS: the launcher's own service, when the screen advertises it. */
                try {
                    for (Mdns.Service svc : Mdns.query(SERVICE, 2200)) {
                        String nm = svc.txt.containsKey("name") ? svc.txt.get("name") : svc.name;
                        add(merged, new Device(svc.ip, true, nm == null || nm.isEmpty() ? "Salah Launcher" : nm,
                                svc.txt.containsKey("code") ? svc.txt.get("code") : "", "mDNS", ""));
                    }
                } catch (Exception e) { }
                if (!merged.isEmpty()) cb.onFound(new ArrayList<Device>(merged));

                /* 2) SSDP: one search, and every screen on the link answers with its own address.
                   A router or a printer answers too, so only a Samsung/Tizen answer is kept, and
                   only when something on that address really answers afterwards. */
                try {
                    for (Ssdp.Reply r : Ssdp.query()) {
                        if (!r.samsung()) continue;
                        boolean ready = receiverThere(r.ip, port);
                        boolean sdb = !ready && portOpen(r.ip, SDB_PORT, 350);
                        boolean api = !ready && !sdb && portOpen(r.ip, TV_API_PORT, 350);
                        if (!ready && !sdb && !api) continue;
                        add(merged, new Device(r.ip, ready, ready ? nameOf(r.ip, true) : "Samsung TV", "",
                                "SSDP", ready ? "" : notReadyNote(sdb, api)));
                    }
                } catch (Exception e) { }
                if (!merged.isEmpty()) cb.onFound(new ArrayList<Device>(merged));

                /* 3) The sweep. One /24 is a guess: the phone's own first, then the ranges home
                   routers almost always use and the 10.x range. The whole sweep is capped at
                   nine seconds. */
                List<String> ranges = new ArrayList<String>();
                String own = prefixOf(localIp());
                if (!own.isEmpty()) ranges.add(own);
                for (String r : new String[]{"192.168.0.", "192.168.1.", "10.0.0."}) if (!ranges.contains(r)) ranges.add(r);
                final long deadline = System.currentTimeMillis() + 9000;
                for (final String range : ranges) {
                    if (System.currentTimeMillis() >= deadline) break;
                    final CountDownLatch done = new CountDownLatch(1);
                    scanRange(range, port, deadline, new Callback() {
                        public void onFound(List<Device> soFar) { }
                        public void onDone(List<Device> found) {
                            for (Device d : found) add(merged, d);
                            cb.onFound(new ArrayList<Device>(merged));
                            done.countDown();
                        }
                    });
                    try { done.await(6, java.util.concurrent.TimeUnit.SECONDS); } catch (Exception e) { }
                }
                cb.onDone(merged);
            }
        }).start();
    }

    /** The sweep on its own, over an explicit prefix, so it can be tested without a phone. */
    public static void scanRange(final String prefix, final int port, final Callback cb) {
        scanRange(prefix, port, System.currentTimeMillis() + 12000, cb);
    }

    /** The same sweep with a deadline, so several ranges together still end quickly. */
    public static void scanRange(final String prefix, final int port, final long deadline, final Callback cb) {
        new Thread(new Runnable() {
            public void run() {
                final List<Device> found = Collections.synchronizedList(new ArrayList<Device>());
                if (prefix == null || prefix.isEmpty()) { cb.onDone(found); return; }
                ExecutorService pool = Executors.newFixedThreadPool(64);
                final AtomicInteger left = new AtomicInteger(254);
                for (int i = 1; i <= 254; i++) {
                    final String ip = prefix + i;
                    pool.execute(new Runnable() {
                        public void run() {
                            try {
                                if (found.size() >= 12 || System.currentTimeMillis() >= deadline) return;   // a list, not a flood
                                if (portOpen(ip, port, 400) && receiverThere(ip, port)) {
                                    boolean ready = true;
                                    found.add(new Device(ip, ready, nameOf(ip, ready), "", "scan", ""));
                                    cb.onFound(new ArrayList<Device>(found));
                                } else if (samsungThere(ip)) {
                                    /* a Samsung screen whose receiver is not answering: worth showing,
                                       with the reason, instead of "no TV found" */
                                    boolean sdb = portOpen(ip, SDB_PORT, 300);
                                    boolean api = !sdb && portOpen(ip, TV_API_PORT, 300);
                                    found.add(new Device(ip, false, "Samsung TV", "", "scan", notReadyNote(sdb, api)));
                                    cb.onFound(new ArrayList<Device>(found));
                                }
                            } finally {
                                left.decrementAndGet();
                            }
                        }
                    });
                }
                pool.shutdown();
                try { pool.awaitTermination(6, TimeUnit.SECONDS); } catch (Exception e) {}
                cb.onDone(new ArrayList<Device>(found));
            }
        }).start();
    }
}
