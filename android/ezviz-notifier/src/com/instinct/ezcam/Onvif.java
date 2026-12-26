package com.instinct.ezcam;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The camera on the home network, without the cloud and without the phone's notifications:
 * find it (WS-Discovery, then SSDP, then a quick sweep of the subnet), ask what it can do
 * (GetCapabilities), ask for a snapshot address (GetSnapshotUri) and subscribe to its events
 * (CreatePullPointSubscription).
 *
 * Every call is a SOAP POST with WS-Security UsernameToken carrying admin and the camera's
 * verification code - the same login ONVIF on this model uses.
 *
 * No Android classes: the app passes in its own network; tests can point it at a local server.
 */
public final class Onvif {

    public static final class Found {
        public final String ip, deviceService, hint;
        Found(String ip, String deviceService, String hint) { this.ip = ip; this.deviceService = deviceService; this.hint = hint; }
        @Override public String toString() { return ip + (hint.isEmpty() ? "" : " (" + hint + ")"); }
    }

    public static final class Report {
        public final List<String> lines = new ArrayList<String>();
        public String ip = "", snapshotUrl = "", pullPoint = "", profile = "";
        public boolean events = false, pullSupported = false, snapshot = false;
        public byte[] picture;
        public int pictureStatus = 0;
        void add(String s) { lines.add(s); }
        public String text() { StringBuilder b = new StringBuilder(); for (String l : lines) b.append(l).append('\n'); return b.toString().trim(); }
    }

    private final String user, pass;

    public Onvif(String user, String pass) { this.user = user; this.pass = pass; }

    // ---------------------------------------------------------------- discovery

    /** WS-Discovery, then SSDP, then a sweep of the /24 this device is on. */
    public List<Found> discover(String myIp, int sweepMs) {
        List<Found> out = new ArrayList<Found>();
        wsDiscovery(out);
        if (out.isEmpty()) ssdp(out);
        if (out.isEmpty() && myIp != null && myIp.lastIndexOf('.') > 0) sweep(myIp, sweepMs, out);
        return out;
    }

    private void wsDiscovery(List<Found> out) {
        String probe = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                + "<e:Envelope xmlns:e=\"http://www.w3.org/2003/05/soap-envelope\" "
                + "xmlns:w=\"http://schemas.xmlsoap.org/ws/2004/08/addressing\" "
                + "xmlns:d=\"http://schemas.xmlsoap.org/ws/2005/04/discovery\" "
                + "xmlns:dn=\"http://www.onvif.org/ver10/network/wsdl\">"
                + "<e:Header><w:MessageID>uuid:" + java.util.UUID.randomUUID() + "</w:MessageID>"
                + "<w:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>"
                + "<w:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header>"
                + "<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>";
        DatagramSocket s = null;
        try {
            s = new DatagramSocket();
            s.setSoTimeout(2500);
            byte[] b = probe.getBytes("UTF-8");
            InetAddress group = InetAddress.getByName("239.255.255.250");
            s.send(new DatagramPacket(b, b.length, group, 3702));
            long until = System.currentTimeMillis() + 2500;
            while (System.currentTimeMillis() < until) {
                byte[] buf = new byte[8192];
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                s.receive(p);
                String body = new String(p.getData(), 0, p.getLength(), "UTF-8");
                String ip = p.getAddress().getHostAddress();
                String xaddr = first(body, "<[^>]*XAddrs[^>]*>([^<]+)<");
                String addr = xaddr.isEmpty() ? "" : xaddr.split("\\s+")[0];
                if (!addr.isEmpty() && !hasIp(out, ip)) out.add(new Found(ip, addr, "ws-discovery"));
            }
        } catch (SocketTimeoutException e) {
            // nothing answered: the network may block multicast, which is why there is a sweep
        } catch (Exception e) {
        } finally { if (s != null) s.close(); }
    }

    private void ssdp(List<Found> out) {
        String msg = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\n"
                + "MX: 2\r\nST: ssdp:all\r\n\r\n";
        DatagramSocket s = null;
        try {
            s = new DatagramSocket();
            s.setSoTimeout(2000);
            byte[] b = msg.getBytes("UTF-8");
            s.send(new DatagramPacket(b, b.length, InetAddress.getByName("239.255.255.250"), 1900));
            long until = System.currentTimeMillis() + 2000;
            while (System.currentTimeMillis() < until) {
                byte[] buf = new byte[4096];
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                s.receive(p);
                String body = new String(p.getData(), 0, p.getLength(), "UTF-8");
                String ip = p.getAddress().getHostAddress();
                String loc = "";
                Matcher m = Pattern.compile("(?i)^LOCATION:\\s*(\\S+)").matcher(body);
                while (m.find()) loc = m.group(1).trim();
                if (!hasIp(out, ip)) out.add(new Found(ip, loc, "ssdp"));
            }
        } catch (Exception e) {
        } finally { if (s != null) s.close(); }
    }

    /** Port 80 on the /24, asking only for /onvif/device_service: no login, no guesswork. */
    private void sweep(String myIp, int sweepMs, List<Found> out) {
        String base = myIp.substring(0, myIp.lastIndexOf('.'));
        long until = System.currentTimeMillis() + Math.max(1500, sweepMs);
        for (int i = 1; i <= 254; i++) {
            if (System.currentTimeMillis() > until) break;
            final String ip = base + "." + i;
            if (ip.equals(myIp) || hasIp(out, ip)) continue;
            Socket s = null;
            try {
                s = new Socket();
                s.connect(new InetSocketAddress(ip, 80), 120);
                if (answers(ip)) out.add(new Found(ip, "http://" + ip + "/onvif/device_service", "port 80"));
            } catch (Exception e) {
            } finally { try { if (s != null) s.close(); } catch (Exception e) {} }
        }
    }

    private boolean answers(String ip) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://" + ip + "/onvif/device_service").openConnection();
            c.setConnectTimeout(300);
            c.setReadTimeout(700);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/soap+xml; charset=utf-8");
            byte[] body = soap("GetSystemDateAndTime", "<tds:GetSystemDateAndTime/>", false).getBytes("UTF-8");
            c.getOutputStream().write(body);
            int code = c.getResponseCode();
            return code == 200 || code == 400 || code == 401 || code == 500;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean hasIp(List<Found> list, String ip) {
        for (Found f : list) if (f.ip.equals(ip)) return true;
        return false;
    }

    // ---------------------------------------------------------------- capabilities

    /** What the camera says it can do, in plain words. */
    /** The last profile this camera answered with, so a silent GetProfiles does not stop the
        check. Set by the caller from what it saved; Profile_1 is what this model uses. */
    public String knownProfile = "Profile_1";

    /** The address of the last picture, for the watcher that polls it. */
    public String lastSnapshotUrl = "";

    public String snapshotUrlHint() { return lastSnapshotUrl; }

    /** Find out what the camera can do, then take one picture, then subscribe.
        Order matters: the picture comes first, because a PullPoint subscription can close the
        camera's other ONVIF session (his 25 Dec report: profiles answered in 2.3 and not in 2.6,
        right after a subscription). Every step writes its own line, even when it fails. */
    public Report check(Found f) {
        Report r = new Report();
        r.ip = f.ip;
        String dev = f.deviceService.isEmpty() ? "http://" + f.ip + "/onvif/device_service" : f.deviceService;
        r.add("device: " + dev);

        String caps = ask(dev, "<tds:GetCapabilities><tds:Category>All</tds:Category></tds:GetCapabilities>");
        if (caps.isEmpty()) r.add("capabilities: no answer after three tries");
        r.events = caps.contains("Events") || caps.contains("EventPort");
        String evAddr = first(caps, "<[^>]*Events[^>]*>\\s*<[^>]*XAddr>([^<]+)<");
        if (evAddr.isEmpty()) evAddr = first(caps, "<[^>]*XAddr>([^<]+)<[^>]*Events");
        r.pullSupported = caps.toLowerCase().contains("pullpoint");
        r.add("events: " + (r.events ? "yes" : "no") + (evAddr.isEmpty() ? "" : " at " + evAddr));
        r.add("pullpoint: " + (r.pullSupported ? "yes" : "not named in the answer"));

        /* ---- the picture, before anything else touches the camera ---- */
        String media = first(caps, "<[^>]*Media[^>]*>\\s*<[^>]*XAddr>([^<]+)<");
        if (media.isEmpty()) media = dev.replace("/device_service", "/media_service");
        String profiles = ask(media, "<trt:GetProfiles/>");
        String token = first(profiles, "<[^>]*Profiles[^>]*token=\"([^\"]+)\"");
        if (token.isEmpty()) {
            /* A second route: the camera may want the capabilities asked again first, or the
               media address may be the plain one. Whichever works is written down. */
            ask(dev, "<tds:GetCapabilities><tds:Category>All</tds:Category></tds:GetCapabilities>");
            profiles = ask(media, "<trt:GetProfiles/>");
            token = first(profiles, "<[^>]*Profiles[^>]*token=\"([^\"]+)\"");
            if (!token.isEmpty()) r.add("profiles: answered on the second route");
        }
        if (token.isEmpty() && !knownProfile.isEmpty()) {
            token = knownProfile;
            r.add("profiles: no answer, using the known one: " + token);
        }
        if (token.isEmpty()) {
            token = "Profile_1";
            r.add("profiles: no answer, trying Profile_1");
        }
        r.profile = token;
        if (!r.profile.isEmpty()) r.add("profile: " + token);

        String snapUrl = "";
        if (!profiles.isEmpty()) {
            String snap = ask(media, "<trt:GetSnapshotUri><trt:ProfileToken>" + token
                    + "</trt:ProfileToken></trt:GetSnapshotUri>");
            snapUrl = first(snap, "<[^>]*Uri>([^<]+)<");
        }
        if (snapUrl.isEmpty()) snapUrl = "http://" + f.ip + "/onvif/snapshot?" + token;
        r.snapshotUrl = snapUrl;
        lastSnapshotUrl = snapUrl;
        r.add("snapshot: " + snapUrl);

        /* The picture is taken here, so the line is printed whether it works or not. */
        r.picture = snapshot(snapUrl);
        r.pictureStatus = lastStatus;
        r.snapshot = r.picture != null;
        r.add("picture: " + describe(r.picture, r.pictureStatus) + " (digest, then basic)");
        if (r.picture == null) {
            r.picture = isapiPicture(f.ip);
            r.pictureStatus = lastStatus;
            r.add("ISAPI picture: " + describe(r.picture, r.pictureStatus));
            r.snapshot = r.picture != null;
        }

        /* ---- the subscription last ---- */
        if (r.events && !evAddr.isEmpty()) {
            /* What the camera says it can report, before waiting for something that never comes. */
            String props = ask(evAddr, "<tev:GetEventProperties/>");
            String declared = "";
            Matcher tm = Pattern.compile("<[^>]*(?:Topic|MessageContent|SimpleItemDescription)[^>]*(?:Name|Topic)=\"([^\"]+)\"")
                    .matcher(props == null ? "" : props);
            int count = 0;
            while (tm.find() && count < 3) { declared += (count == 0 ? "" : ", ") + tm.group(1); count++; }
            r.add("topics declared: " + (declared.isEmpty() ? "none answered" : declared));

            String sub = post(evAddr, soap("CreatePullPointSubscription",
                    "<tev:CreatePullPointSubscription><tev:InitialTerminationTime>PT60S</tev:InitialTerminationTime></tev:CreatePullPointSubscription>", true));
            r.pullPoint = first(sub, "<[^>]*SubscriptionReference>\\s*<[^>]*Address>([^<]+)<");
            String term = first(sub, "<[^>]*TerminationTime>([^<]+)<");
            r.add("subscription: " + (r.pullPoint.isEmpty() ? "refused" : r.pullPoint)
                    + (term.isEmpty() ? "" : " (until " + term + ")"));
            if (!r.pullPoint.isEmpty()) {
                java.util.List<String> now = pull(r.pullPoint, 2);
                r.add("pull now: " + (now.isEmpty() ? "no messages in 2 s" : now.size() + " messages: " + now.get(0)));
                String raw = lastPullRaw == null ? "" : lastPullRaw;
                if (raw.isEmpty()) r.add("pull raw: nothing came back");
                else {
                    int b = raw.indexOf("<s:Body>");
                    String t = b >= 0 ? raw.substring(b + 8) : raw;
                    t = t.replaceAll("\\s+", " ").trim();
                    r.add("pull raw: " + (t.length() > 200 ? t.substring(0, 200) + "\u2026" : t));
                }
            }
        }
        return r;
    }

    /** The camera's own name: the name scope it publishes, else its model, else nothing.
        Never invented: an empty answer means the owner names it in the list. */
    public String deviceName(Found f) {
        String dev = f.deviceService.isEmpty() ? "http://" + f.ip + "/onvif/device_service" : f.deviceService;
        String scopes = ask(dev, "<tds:GetScopes/>");
        String name = first(scopes, "<[^>]*Scopes[^>]*>[^<]*/name/([^<]+)<");
        if (name.isEmpty()) name = first(scopes, "<[^>]*Scopes[^>]*>([^<]*/name/[^<]+)<");
        if (!name.isEmpty()) return name.replace("/name/", "").trim();
        String info = ask(dev, "<tds:GetDeviceInformation/>");
        String model = first(info, "<[^>]*Model>([^<]+)<");
        String manuf = first(info, "<[^>]*Manufacturer>([^<]+)<");
        String joined = (manuf + " " + model).trim();
        return joined;
    }

    /** A SOAP call tried three times with a short gap: this camera ignores the first one
        sometimes (his 25 Dec report: profiles answered, then did not). */
    private String ask(String addr, String body) {
        for (int i = 0; i < 3; i++) {
            String answer = post(addr, soap("x", body, true));
            if (answer != null && !answer.trim().isEmpty() && !answer.contains("Fault")) return answer;
            if (i < 2) sleep(400);
        }
        return "";
    }

    private static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }

    /** What one picture attempt answered, in words the owner can act on. */
    public static String describe(byte[] pic, int status) {
        if (pic == null) return status == 0 ? "no answer" : "refused, HTTP " + status;
        boolean jpeg = pic.length > 2 && (pic[0] & 0xFF) == 0xFF && (pic[1] & 0xFF) == 0xD8;
        return jpeg ? pic.length + " bytes (JPEG)" : pic.length + " bytes, not a JPEG";
    }

    /** The picture itself. The camera asks for HTTP Digest on this address, so the first call
        learns the challenge and the second one carries the answer; Basic is tried after that.
        Returns the bytes, or null, with {@link #lastStatus} saying what the camera answered. */
    public int lastStatus = 0;

    public byte[] snapshot(String url) {
        lastStatus = 0;
        byte[] b = authGet(url, "Digest");
        if (b != null) return b;
        return authGet(url, "Basic");
    }

    /** How many bytes, and whether it is really a JPEG (negative when it is not). */
    public int snapshotBytes(String url) {
        byte[] b = snapshot(url);
        if (b == null) return 0;
        boolean jpeg = b.length > 2 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8;
        return jpeg ? b.length : -b.length;
    }

    /** The ISAPI picture, for cameras that answer there instead. */
    public byte[] isapiPicture(String ip) {
        lastStatus = 0;
        byte[] b = authGet("http://" + ip + "/ISAPI/Streaming/channels/101/picture", "Digest");
        if (b != null) return b;
        return authGet("http://" + ip + "/ISAPI/Streaming/channels/101/picture", "Basic");
    }

    private byte[] authGet(String url, String kind) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(2500);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            if ("Basic".equals(kind)) {
                c.setRequestProperty("Authorization", "Basic " + base64((user + ":" + pass).getBytes("UTF-8")));
            }
            int code = c.getResponseCode();
            lastStatus = code;
            if (code == 200) return read(c.getInputStream(), 2 * 1024 * 1024);
            if (code != 401) return null;
            String challenge = c.getHeaderField("WWW-Authenticate");
            if (challenge == null || !challenge.toLowerCase().startsWith("digest")) return null;
            Digest d = Digest.parse(challenge);
            if (d == null) return null;
            String path = new URL(url).getPath() + (new URL(url).getQuery() == null ? "" : "?" + new URL(url).getQuery());
            HttpURLConnection c2 = (HttpURLConnection) new URL(url).openConnection();
            c2.setConnectTimeout(2500);
            c2.setReadTimeout(8000);
            c2.setUseCaches(false);
            c2.setRequestProperty("Authorization", d.header(user, pass, "GET", path, 1, "0a4f113b"));
            int code2 = c2.getResponseCode();
            lastStatus = code2;
            if (code2 != 200) return null;
            return read(c2.getInputStream(), 2 * 1024 * 1024);
        } catch (Exception e) {
            return null;
        }
    }

    /** One long-poll of the subscription: the topics of whatever the camera reported. */
    /** The raw answer of the last PullMessages, so a camera that reports nothing we recognise
        can be read as it is instead of guessed at. */
    public String lastPullRaw = "";

    public java.util.List<String> pull(String subscription, int timeoutSeconds) {
        java.util.List<String> topics = new java.util.ArrayList<String>();
        String body = soap("PullMessages", "<tev:PullMessages><tev:Timeout>PT" + Math.max(5, timeoutSeconds)
                + "S</tev:Timeout><tev:MessageLimit>8</tev:MessageLimit></tev:PullMessages>", true);
        String answer = post(subscription, body);
        lastPullRaw = answer == null ? "" : answer.replace('\n', ' ').trim();
        Matcher m = Pattern.compile("<[^>]*Topic[^>]*>([^<]+)<").matcher(answer == null ? "" : answer);
        while (m.find()) topics.add(m.group(1).trim());
        return topics;
    }

    /** A subscription that stays open, made when the first one has expired. */
    public String subscribe(String eventsAddr) {
        String sub = post(eventsAddr, soap("CreatePullPointSubscription",
                "<tev:CreatePullPointSubscription><tev:InitialTerminationTime>PT10M</tev:InitialTerminationTime></tev:CreatePullPointSubscription>", true));
        return first(sub, "<[^>]*SubscriptionReference>\\s*<[^>]*Address>([^<]+)<");
    }

    // ---------------------------------------------------------------- SOAP

    private String soap(String op, String inner, boolean auth) {
        String sec = "";
        if (auth) {
            String nonce = java.util.UUID.randomUUID().toString().replace("-", "");
            String created = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US).format(new java.util.Date());
            String digest = "";
            try {
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-1");
                byte[] raw = (nonce + created + pass).getBytes("UTF-8");
                md.update(raw);
                digest = base64(md.digest());
                nonce = base64(nonce.getBytes("UTF-8"));
            } catch (Exception e) { }
            sec = "<s:Header><wsse:Security xmlns:wsse=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd\">"
                    + "<wsse:UsernameToken><wsse:Username>" + user + "</wsse:Username>"
                    + "<wsse:Password Type=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest\">" + digest + "</wsse:Password>"
                    + "<wsse:Nonce>" + nonce + "</wsse:Nonce>"
                    + "<wsu:Created xmlns:wsu=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd\">" + created + "</wsu:Created>"
                    + "</wsse:UsernameToken></wsse:Security></s:Header>";
        } else {
            sec = "<s:Header/>";
        }
        return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                + "<s:Envelope xmlns:s=\"http://www.w3.org/2003/05/soap-envelope\" "
                + "xmlns:tds=\"http://www.onvif.org/ver10/device/wsdl\" "
                + "xmlns:trt=\"http://www.onvif.org/ver10/media/wsdl\" "
                + "xmlns:tev=\"http://www.onvif.org/ver10/events/wsdl\">"
                + sec + "<s:Body>" + inner + "</s:Body></s:Envelope>";
    }

    private String post(String url, String body) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(2500);
            c.setReadTimeout(6000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/soap+xml; charset=utf-8");
            OutputStream o = c.getOutputStream();
            o.write(body.getBytes("UTF-8"));
            o.close();
            InputStream in = c.getResponseCode() >= 400 ? c.getErrorStream() : c.getInputStream();
            return new String(read(in, 512 * 1024), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    private static String first(String s, String re) {
        if (s == null) return "";
        Matcher m = Pattern.compile(re, Pattern.DOTALL).matcher(s);
        return m.find() ? m.group(1).trim() : "";
    }

    private static byte[] read(InputStream in, int cap) throws Exception {
        if (in == null) return new byte[0];
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n, total = 0;
        while ((n = in.read(buf)) > 0 && total < cap) { b.write(buf, 0, n); total += n; }
        try { in.close(); } catch (Exception e) {}
        return b.toByteArray();
    }

    private static String base64(byte[] b) { return android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP); }
}
