package com.instinct.ezcam;

import java.io.ByteArrayOutputStream;
import java.net.DatagramPacket;
import java.net.InetAddress;
import java.net.MulticastSocket;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * A small mDNS (DNS-SD) question: "who offers this service on this network?".
 *
 * The TV's launcher answers with a service record, so the phone finds the screen by name in
 * about a second, without scanning a single address. When nothing answers — an old build, or a
 * network that drops multicast — Discovery falls back to a port scan, so the phone still works.
 * No library is used: one question out, the answers read by hand.
 */
public class Mdns {

    /** One service instance the network answered with. */
    public static class Service {
        public String name = "";      // instance name, e.g. "Salah Launcher"
        public String host = "";      // SRV target
        public String ip = "";        // A record for that target
        public int port = 0;
        public Map<String, String> txt = new HashMap<String, String>();
    }

    private static final String GROUP = "224.0.0.251";
    private static final int PORT = 5353;

    /** Asks for every service of this type and returns what answered within the window. */
    public static List<Service> query(String serviceType, int waitMs) {
        return query(serviceType, waitMs, PORT);
    }

    /** The same question on another port, so it can be tested without touching 5353. */
    public static List<Service> query(String serviceType, int waitMs, int port) {
        List<Service> out = new ArrayList<Service>();
        MulticastSocket sock = null;
        try {
            /* Ask from a free port: a responder answers the asker's own port (RFC 6762 §6.7), and
               binding 5353 here would only fight with anything else already on this phone. */
            sock = new MulticastSocket(0);
            sock.setSoTimeout(250);
            sock.joinGroup(InetAddress.getByName(GROUP));
            byte[] q = buildQuery(serviceType);
            sock.send(new DatagramPacket(q, q.length, InetAddress.getByName(GROUP), port));

            long end = System.currentTimeMillis() + Math.max(500, waitMs);
            Map<String, Service> byInstance = new HashMap<String, Service>();
            Map<String, String> hostToIp = new HashMap<String, String>();
            Map<String, String> srvHost = new HashMap<String, String>();
            Map<String, Integer> srvPort = new HashMap<String, Integer>();

            while (System.currentTimeMillis() < end) {
                byte[] buf = new byte[9000];
                DatagramPacket in = new DatagramPacket(buf, buf.length);
                try { sock.receive(in); } catch (Exception timeout) { continue; }
                parse(in.getData(), in.getLength(), serviceType, byInstance, hostToIp, srvHost, srvPort);
            }

            for (Map.Entry<String, Service> e : byInstance.entrySet()) {
                Service s = e.getValue();
                if (s.host.isEmpty()) continue;
                s.ip = hostToIp.containsKey(s.host) ? hostToIp.get(s.host) : "";
                if (s.port == 0 && srvPort.containsKey(s.host)) s.port = srvPort.get(s.host);
                if (!s.ip.isEmpty()) out.add(s);
            }
        } catch (Exception e) {
            // no multicast on this network: an empty list, and Discovery scans instead
        } finally {
            try { if (sock != null) sock.close(); } catch (Exception e) {}
        }
        return out;
    }

    private static byte[] buildQuery(String serviceType) {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        b.write(0); b.write(0);          // id 0
        b.write(0); b.write(0);          // flags: a question
        b.write(0); b.write(1);          // one question
        for (int i = 0; i < 6; i++) b.write(0);
        for (String label : serviceType.split("\\.")) {
            if (label.isEmpty()) continue;
            b.write(label.length());
            for (int i = 0; i < label.length(); i++) b.write(label.charAt(i));
        }
        b.write(0);                      // end of name
        b.write(0); b.write(12);         // PTR
        b.write(0); b.write(1);          // IN
        return b.toByteArray();
    }

    private static void parse(byte[] d, int len, String type,
                              Map<String, Service> byInstance,
                              Map<String, String> hostToIp,
                              Map<String, String> srvHost,
                              Map<String, Integer> srvPort) {
        try {
            int qd = u16(d, 4), an = u16(d, 6) + u16(d, 8) + u16(d, 10);
            int p = 12;
            for (int i = 0; i < qd; i++) {
                p = skipName(d, p);
                p += 4;
            }
            for (int i = 0; i < an && p + 10 < len; i++) {
                Name n = readName(d, p);
                p = n.next;
                int rtype = u16(d, p), rdlen = u16(d, p + 8);
                p += 10;
                int rdStart = p;
                if (rtype == 12) {                              // PTR
                    Name target = readName(d, rdStart);
                    if (target.value.toLowerCase().endsWith(type.toLowerCase())) {
                        Service s = byInstance.get(target.value);
                        if (s == null) {
                            s = new Service();
                            s.name = target.value.split("\\.")[0];
                            byInstance.put(target.value, s);
                        }
                    }
                } else if (rtype == 33) {                       // SRV
                    Name inst = n;
                    int port = u16(d, rdStart + 4);
                    Name target = readName(d, rdStart + 6);
                    Service s = byInstance.get(inst.value);
                    if (s == null) { s = new Service(); s.name = inst.value.split("\\.")[0]; byInstance.put(inst.value, s); }
                    s.port = port;
                    s.host = target.value;
                    srvHost.put(inst.value, target.value);
                    srvPort.put(target.value, port);
                } else if (rtype == 16) {                       // TXT
                    Service s = byInstance.get(n.value);
                    if (s == null) { s = new Service(); s.name = n.value.split("\\.")[0]; byInstance.put(n.value, s); }
                    int q = rdStart;
                    while (q < rdStart + rdlen) {
                        int l = d[q] & 0xFF;
                        q++;
                        if (l <= 0 || q + l > len) break;
                        String kv = new String(d, q, l, "UTF-8");
                        q += l;
                        int eq = kv.indexOf('=');
                        if (eq > 0) s.txt.put(kv.substring(0, eq), kv.substring(eq + 1));
                        else if (!kv.isEmpty()) s.txt.put(kv, "");
                    }
                } else if (rtype == 1 && rdlen == 4) {          // A
                    String ip = (d[rdStart] & 0xFF) + "." + (d[rdStart + 1] & 0xFF) + "." +
                                (d[rdStart + 2] & 0xFF) + "." + (d[rdStart + 3] & 0xFF);
                    hostToIp.put(n.value, ip);
                }
                p = rdStart + rdlen;
            }
        } catch (Exception e) {
            // a malformed packet is ignored: the next answer may be the good one
            if (System.getenv("EZDBG") != null) { System.out.println("PARSE_FAIL " + e); }
        }
    }

    private static class Name {
        String value; int next;
        Name(String v, int n) { value = v; next = n; }
    }

    private static Name readName(byte[] d, int p) {
        StringBuilder out = new StringBuilder();
        int next = p;
        boolean jumped = false;
        int guard = 0;
        while (p < d.length && guard++ < 128) {
            int l = d[p] & 0xFF;
            if (l == 0) { p++; if (!jumped) next = p; break; }
            if ((l & 0xC0) == 0xC0) {
                int off = ((l & 0x3F) << 8) | (d[p + 1] & 0xFF);
                if (!jumped) { next = p + 2; jumped = true; }
                p = off;
                continue;
            }
            p++;
            if (out.length() > 0) out.append('.');
            out.append(new String(d, p, l, java.nio.charset.StandardCharsets.UTF_8));
            p += l;
        }
        return new Name(out.toString(), jumped ? next : p);
    }

    private static int skipName(byte[] d, int p) {
        int guard = 0;
        while (p < d.length && guard++ < 128) {
            int l = d[p] & 0xFF;
            if (l == 0) return p + 1;
            if ((l & 0xC0) == 0xC0) return p + 2;
            p += l + 1;
        }
        return p;
    }

    private static int u16(byte[] d, int p) { return ((d[p] & 0xFF) << 8) | (d[p + 1] & 0xFF); }
}
