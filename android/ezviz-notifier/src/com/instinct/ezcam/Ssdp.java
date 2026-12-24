package com.instinct.ezcam;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * SSDP discovery: one M-SEARCH to the UPnP multicast group, and whatever answers.
 *
 * This is the same way a phone's own "screen mirroring" list finds a Samsung TV: the set
 * answers with its SERVER and LOCATION headers, so the address is known without scanning
 * anything. A reply is only kept when it looks like a Samsung screen (SERVER/ST/USN mention
 * Samsung or Tizen) or when the caller asks for everything - a printer or a router answers
 * SSDP too, and it is not a TV.
 *
 * Nothing leaves the home network: the search goes to 239.255.255.250 and the replies come
 * from devices on the same link.
 */
public class Ssdp {

    /** One answer to the search. */
    public static class Reply {
        public final String ip;
        public final String server;    // the SERVER header, e.g. "Linux/9.0 UPnP/1.0 Samsung UPnP SDK/1.0"
        public final String location;  // the description URL, usually http://<ip>:9197/dmr
        public final String st;        // the search target the device answered for
        public final String usn;
        Reply(String ip, String server, String location, String st, String usn) {
            this.ip = ip;
            this.server = server == null ? "" : server;
            this.location = location == null ? "" : location;
            this.st = st == null ? "" : st;
            this.usn = usn == null ? "" : usn;
        }
        /** True when the answer names a Samsung screen. */
        public boolean samsung() {
            String all = (server + " " + st + " " + usn + " " + location).toLowerCase();
            return all.contains("samsung") || all.contains("tizen") || all.contains("smarttv");
        }
        public String label() {
            if (samsung()) return "Samsung TV";
            if (server.toLowerCase().contains("linux")) return "UPnP device";
            return "device";
        }
    }

    public static final String GROUP = "239.255.255.250";
    public static final int PORT = 1900;

    private static String search(String st) {
        return "M-SEARCH * HTTP/1.1\r\n" +
               "HOST: " + GROUP + ":" + PORT + "\r\n" +
               "MAN: \"ssdp:discover\"\r\n" +
               "MX: 2\r\n" +
               "ST: " + st + "\r\n" +
               "USER-AGENT: SalahLauncher/1.0 UPnP/1.1\r\n\r\n";
    }

    /** The three targets worth asking for: everything, DIAL (what TVs use for casting) and a renderer. */
    static final String[] TARGETS = {
            "ssdp:all",
            "urn:dial-multiscreen-org:service:dial:1",
            "urn:schemas-upnp-org:device:MediaRenderer:1"
    };

    public static List<Reply> query() { return queryTo(GROUP, PORT, 2200); }

    /**
     * Sends the searches and reads the answers for {@code timeoutMs}. Duplicates (the same
     * device answering three targets) collapse into one reply per address.
     */
    public static List<Reply> query(int port, int timeoutMs) { return queryTo(GROUP, port, timeoutMs); }

    /** The same search sent to one address: the multicast group in real use, this machine in a test. */
    public static List<Reply> queryTo(String target, int port, int timeoutMs) {
        Map<String, Reply> byIp = new LinkedHashMap<String, Reply>();
        DatagramSocket sock = null;
        try {
            sock = new DatagramSocket();
            sock.setBroadcast(true);
            sock.setSoTimeout(250);
            InetAddress group = InetAddress.getByName(target);
            for (String st : TARGETS) {
                byte[] out = search(st).getBytes("UTF-8");
                try { sock.send(new DatagramPacket(out, out.length, group, port)); } catch (Exception e) { }
            }
            long end = System.currentTimeMillis() + timeoutMs;
            byte[] buf = new byte[4096];
            while (System.currentTimeMillis() < end) {
                DatagramPacket in = new DatagramPacket(buf, buf.length);
                try {
                    sock.receive(in);
                } catch (Exception timeout) {
                    continue;
                }
                if (in.getAddress() == null) continue;
                String ip = in.getAddress().getHostAddress();
                String text = new String(in.getData(), 0, in.getLength(), "UTF-8");
                Map<String, String> h = headers(text);
                Reply r = new Reply(ip, h.get("server"), h.get("location"), h.get("st"), h.get("usn"));
                Reply seen = byIp.get(ip);
                /* keep the answer that names a Samsung screen if one of the three does */
                if (seen == null || (!seen.samsung() && r.samsung())) byIp.put(ip, r);
            }
        } catch (Exception e) {
            /* no SSDP here (a network that blocks multicast, or no permission): an empty answer */
        } finally {
            if (sock != null) try { sock.close(); } catch (Exception e) { }
        }
        return new ArrayList<Reply>(byIp.values());
    }

    /** "HTTP/1.1 200 OK\r\nSERVER: x\r\n..." -> the header map, keys lower case. */
    static Map<String, String> headers(String text) {
        Map<String, String> m = new LinkedHashMap<String, String>();
        String[] lines = String.valueOf(text).split("\r?\n");
        for (String line : lines) {
            int c = line.indexOf(':');
            if (c <= 0) continue;
            String k = line.substring(0, c).trim().toLowerCase();
            String v = line.substring(c + 1).trim();
            if (!k.isEmpty() && !m.containsKey(k)) m.put(k, v);
        }
        return m;
    }
}
