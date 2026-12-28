/* node tests/update-install-failures.test.js - the failure side of the second rung.

   Rounds 83, 85 and 86: a short push, a connection dropped while the installer runs, and a long
   silent install. Each case fails on the code before commit "Review rounds 1-24 and 83-97" (no size
   check, socket idle timeout left on) and passes on it. */
"use strict";
var net = require("net"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), zlib = require("zlib");
var CMD = { CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var UPD = require(path.join(__dirname, "..", "app", "bridge", "update-install.js"));
var SDB = require(path.join(__dirname, "..", "app", "bridge", "sdb-client.js"));

var fails = 0;
/* everything the test opens is tracked here, so the process can end when the last check is done */
var OPEN = { sockets: [], servers: [] };
var LIVE = 0;   /* sockets the fake daemon still holds open: must be 0 once the failures are done */
function track(sock) { OPEN.sockets.push(sock); sock.on("close", function () { var i = OPEN.sockets.indexOf(sock); if (i >= 0) OPEN.sockets.splice(i, 1); }); }
function shutdown() {
    OPEN.servers.forEach(function (s) { try { s.close(); } catch (e) {} });
    OPEN.sockets.forEach(function (s) { try { s.destroy(); } catch (e) {} });
    OPEN.sockets = []; OPEN.servers = [];
}
function ok(c, m) { if (!c) { console.log("FAIL " + m); fails++; } }

var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { var c = 0xffffffff; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(files) {
    var locals = [], central = [], off = 0;
    Object.keys(files).forEach(function (name) {
        var raw = new Buffer(files[name], "utf8"), def = zlib.deflateRawSync(raw), crc = crc32(raw), nm = new Buffer(name, "utf8");
        var lh = new Buffer(30);
        lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
        locals.push(lh, nm, def);
        var ch = new Buffer(46);
        ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24);
        ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
        central.push(ch, nm);
        off += 30 + nm.length + def.length;
    });
    var cd = Buffer.concat(central), eocd = new Buffer(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8);
    eocd.writeUInt16LE(Object.keys(files).length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
    return Buffer.concat([Buffer.concat(locals), cd, eocd]);
}
var V = "9.9.9";
var good = zip({
    "version.json": JSON.stringify({ version: V }),
    "config.xml": '<widget version="' + V + '"><tizen:application id="APLMusalla.Home" package="APLMusalla"/></widget>',
    "author-signature.xml": "<Signature xmlns=\"http://www.w3.org/2000/09/xmldsig#\"><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>", "signature1.xml": "<Signature xmlns=\"http://www.w3.org/2000/09/xmldsig#\"><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>", "index.html": "<html></html>"
});
var digest = crypto.createHash("sha256").update(good).digest("hex");
var LIST = "0 APLMusalla.Home " + V + " 0\n";

function frame(cmd, a0, a1, payload) {
    payload = payload || new Buffer(0);
    var h = new Buffer(24);
    h.writeUInt32LE(cmd >>> 0, 0); h.writeUInt32LE(a0 >>> 0, 4); h.writeUInt32LE(a1 >>> 0, 8); h.writeUInt32LE(payload.length, 12);
    var s = 0; for (var i = 0; i < payload.length; i++) s = (s + payload[i]) >>> 0;
    h.writeUInt32LE(s, 16); h.writeUInt32LE((cmd ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([h, payload]);
}

/* behaviour: { size: <n> (lie about the pushed size), drop: true (kill the socket at the installer),
   slow: <ms> (stay silent that long before answering the installer) } */
function daemon(behaviour, cb) {
    var seen = [];
    var srv = net.createServer(function (sock) {
        track(sock);
        LIVE++;
        sock.on("close", function () { LIVE--; });
        var buf = new Buffer(0);
        sock.on("data", function (d) {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 24) {
                var len = buf.readUInt32LE(12);
                if (buf.length < 24 + len) break;
                var cmd = buf.readUInt32LE(0), a0 = buf.readUInt32LE(4), payload = buf.slice(24, 24 + len);
                buf = buf.slice(24 + len);
                if (cmd === CMD.CNXN) sock.write(frame(CMD.CNXN, 0x01000000, 262144, new Buffer("device::\u0000")));
                else if (cmd === CMD.OPEN) {
                    var svc = payload.toString("binary").replace(/\u0000/g, "");
                    seen.push(svc);
                    sock.write(frame(CMD.OKAY, 0, a0));
                    if (svc.indexOf("shell:") !== 0) continue;
                    var c = svc.slice(6);
                    if (/^df -k/.test(c)) {
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(behaviour.df || "Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 1000000 100 900000 1% /tmp\n", "utf8")));
                        sock.write(frame(CMD.CLSE, 0, a0));
                    } else if (/^wc -c/.test(c)) {
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(String(behaviour.size != null ? behaviour.size : good.length) + "\n")));
                        sock.write(frame(CMD.CLSE, 0, a0));
                    } else if (/vd_appinstall/.test(c)) {
                        if (behaviour.drop) { try { sock.destroy(); } catch (e) {} }
                        else setTimeout(function () { try { sock.write(frame(CMD.WRTE, 0, a0, new Buffer("install end\n"))); sock.write(frame(CMD.CLSE, 0, a0)); } catch (e2) {} }, behaviour.slow || 0);
                    } else {
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(LIST)));
                        sock.write(frame(CMD.CLSE, 0, a0));
                    }
                } else if (cmd === CMD.WRTE) {
                    if (payload.slice(0, 4).toString("binary") === "DONE") sock.write(frame(CMD.WRTE, 0, a0, new Buffer("OKAY\u0000\u0000\u0000\u0000", "binary")));
                } else if (cmd === CMD.CLSE) sock.write(frame(CMD.CLSE, 0, a0));
            }
        });
    });
    OPEN.servers.push(srv);
    srv.listen(0, "127.0.0.1", function () { cb(srv, srv.address().port, seen); });
}

/* 90's residual: a synchronous throw before any callback must still release the one-at-a-time flag,
   or every later update is refused for the life of the service. No sockets needed for this one. */
(function () {
    var st = { running: false, step: "", ok: null, error: "", at: 0 };
    UPD.runOnce(st, function () { throw new Error("plan blew up"); }, function (e) {
        ok(!!e && /blew up/.test(e.message), "a throw before the callback comes back as an error: " + (e && e.message));
        ok(st.running === false, "and the flag is released, so the next update is not refused for ever");
        ok(st.ok === false && /blew up/.test(st.error), "and the state says why");
        var held = { running: true, step: "", ok: null, error: "", at: 0 };
        UPD.runOnce(held, function () { ok(false, "a second update must not start while one runs"); }, function (e2) {
            ok(!!e2 && /already running/.test(e2.message), "a second call while one is running is refused: " + (e2 && e2.message));
            ok(held.running === true, "and the running one keeps its flag");
        });
    });
})();

var web = http.createServer(function (q, r) { r.writeHead(200); r.end(good); });
web.on("connection", track);
OPEN.servers.push(web);
web.listen(0, "127.0.0.1", function () {
    var url = "http://127.0.0.1:" + web.address().port + "/p.wgt", n = 0;
    function run(port, cb) {
        UPD.install({ url: url, sha256: digest, appId: "APLMusalla.Home", version: V, installed: "9.9.8", sdbPort: port,
                      allowHttp: true, hostsOk: { "127.0.0.1": 1 },
                      dir: path.join(os.tmpdir(), "upd-fail-" + (++n)) }, cb);
    }

    /* 83: the TV holds fewer bytes than we pushed */
    daemon({ size: good.length - 500 }, function (s1, p1, seen1) {
        run(p1, function (e1) {
            ok(!!e1 && /bytes of the package/.test(e1.message), "83 a short push is caught: " + (e1 && e1.message));
            ok(seen1.filter(function (c) { return /vd_appinstall/.test(c); }).length === 0, "83 and the installer is never asked");
            s1.close();

            /* 84b: not enough room on the TV for the package */
            daemon({ df: "Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 40000 39000 1000 98% /tmp\n" }, function (s1b, p1b, seen1b) {
                run(p1b, function (e1b) {
                    ok(!!e1b && /free where the package goes/.test(e1b.message), "a TV without room is refused with the numbers: " + (e1b && e1b.message));
                    ok(seen1b.filter(function (c) { return /vd_appinstall/.test(c); }).length === 0, "and nothing is installed on a full TV");
                    s1b.close();

            /* 85: the connection drops while the installer runs */
            daemon({ drop: true }, function (s2, p2) {
                run(p2, function (e2, r2) {
                    /* the installer channel dies, but the TV did install it: the report must follow the TV, not the socket */
                    ok(!e2 && r2 && r2.reconciled === true && r2.confirmed === V, "85 a dropped connection is reconciled with the TV and reported as installed when it is: " + (e2 && e2.message));
                    s2.close();

                    /* 86: a quiet installer, and the socket's own idle guard switched off */
                    daemon({ slow: 1200 }, function (s3, p3) {
                        var c = new SDB.Client("127.0.0.1", p3);
                        c.connect(function (e3) {
                            ok(!e3, "86 the handshake works: " + (e3 && e3.message));
                            ok(c.sock && c.sock.timeout === 0, "86 the socket's idle timeout is off after the handshake (was 15000)");
                            c.close();
                            run(p3, function (e4, r4) {
                                ok(!e4, "86 a 1.2 s quiet install completes instead of being killed: " + (e4 && e4.message));
                                ok(r4 && r4.confirmed === V, "86 and the TV's own list confirms the version");
                                /* a refused size used to leave the sdb socket open - one leak per failed update,
                                   invisible until a TV had been running for months */
                                setTimeout(function () {
                                    ok(LIVE === 0, "no sdb socket is left open after a failure (still open: " + LIVE + ")");
                                    shutdown();
                                    if (fails) { process.exitCode = 1; return; }
                                    console.log("ok   update-install failures: short push, dropped connection, quiet install, idle guard off, no leaked socket");
                                    /* a test that hangs is a broken build: if anything the test opened is still alive,
                                       end anyway - every assertion above is already done */
                                    setTimeout(function () { process.exit(process.exitCode || 0); }, 2000).unref();
                                }, 150);
            });
            });
                            });
                        });
                    });
                });
            });
        });
    });
});
