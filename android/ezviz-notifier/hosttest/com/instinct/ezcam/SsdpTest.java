package com.instinct.ezcam;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Drives the real Ssdp against a real responder on this machine: a socket that answers every
 * M-SEARCH the way a printer does first and the way a Samsung screen does second. Both run in
 * this process, because this sandbox drops UDP between processes.
 */
public class SsdpTest {
    public static void main(String[] a) throws Exception {
        final DatagramSocket responder = new DatagramSocket(0, InetAddress.getByName("127.0.0.1"));
        responder.setSoTimeout(200);
        final int port = responder.getLocalPort();
        final AtomicInteger searches = new AtomicInteger();
        final String printer = "HTTP/1.1 200 OK\r\nSERVER: HP LaserJet 2000 UPnP/1.1\r\nST: upnp:rootdevice\r\n"
                + "USN: uuid:printer-1::upnp:rootdevice\r\nLOCATION: http://127.0.0.1:8080/desc.xml\r\n\r\n";
        final String samsung = "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\n"
                + "SERVER: Linux/9.0 UPnP/1.0 Samsung UPnP SDK/1.0\r\nST: urn:dial-multiscreen-org:service:dial:1\r\n"
                + "USN: uuid:7c9a3f11::urn:dial-multiscreen-org:service:dial:1\r\nLOCATION: http://192.168.8.5:9197/dmr\r\n\r\n";

        Thread t = new Thread(new Runnable() {
            public void run() {
                long end = System.currentTimeMillis() + 6000;
                byte[] buf = new byte[2048];
                while (System.currentTimeMillis() < end) {
                    DatagramPacket in = new DatagramPacket(buf, buf.length);
                    try { responder.receive(in); } catch (Exception e) { continue; }
                    String text = new String(in.getData(), 0, in.getLength());
                    if (!text.startsWith("M-SEARCH")) continue;
                    searches.incrementAndGet();
                    try {
                        byte[] p = printer.getBytes("UTF-8"), s = samsung.getBytes("UTF-8");
                        responder.send(new DatagramPacket(p, p.length, in.getAddress(), in.getPort()));
                        responder.send(new DatagramPacket(s, s.length, in.getAddress(), in.getPort()));
                    } catch (Exception e) { }
                }
            }
        });
        t.setDaemon(true);
        t.start();

        List<Ssdp.Reply> all = Ssdp.queryTo("127.0.0.1", port, 2000);
        System.out.println("SEARCHES=" + searches.get());
        System.out.println("REPLY_COUNT=" + all.size());
        String ip = "", samsungFlag = "false", server = "";
        for (Ssdp.Reply r : all) { ip = r.ip; samsungFlag = String.valueOf(r.samsung()); server = r.server; }
        System.out.println("REPLY_IP=" + ip);
        System.out.println("REPLY_SAMSUNG=" + samsungFlag);
        System.out.println("REPLY_SERVER=" + server);

        java.util.Map<String, String> h = Ssdp.headers(samsung);
        System.out.println("HDR_SERVER=" + h.get("server"));
        System.out.println("HDR_LOCATION=" + h.get("location"));
        Ssdp.Reply r2 = new Ssdp.Reply("192.168.8.5", h.get("server"), h.get("location"), h.get("st"), h.get("usn"));
        System.out.println("HDR_SAMSUNG=" + r2.samsung());
        responder.close();
    }
}
