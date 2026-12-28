/* node tests/update-install-space.test.js - the free-space guard, on its own.

   The guard must mean "the package plus a margin", not "the margin": 6 MB free is plenty for the
   margin and nothing like enough for a 2 MB package plus it. And a df it cannot read must refuse,
   not pass - a guard that silently passes when it cannot read the TV is not a guard. */
"use strict";
var net = require("net"), http = require("http"), path = require("path"), os = require("os"), crypto = require("crypto"), zlib = require("zlib");
var CMD = { CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var UPD = require(path.join(__dirname, "..", "app", "bridge", "update-install.js"));

var fails = 0;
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
        central.push(ch, nm); off += 30 + nm.length + def.length;
    });
    var cd = Buffer.concat(central), eocd = new Buffer(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8);
    eocd.writeUInt16LE(Object.keys(files).length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
    return Buffer.concat([Buffer.concat(locals), cd, eocd]);
}

var V = "9.9.9";
var pkg = zip({
    "version.json": JSON.stringify({ version: V }),
    "config.xml": '<widget version="' + V + '"><tizen:application id="APLMusalla.Home" package="APLMusalla"/></widget>',
    "author-signature.xml": "<Signature><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>",
    "signature1.xml": "<Signature><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>",
    "pad.bin": crypto.randomBytes(2000000).toString("base64")   /* ~2 MB, so "package + margin" differs from "margin" */
});
var digest = crypto.createHash("sha256").update(pkg).digest("hex");

function frame(cmd, a0, a1, payload) {
    payload = payload || new Buffer(0);
    var h = new Buffer(24);
    h.writeUInt32LE(cmd >>> 0, 0); h.writeUInt32LE(a0 >>> 0, 4); h.writeUInt32LE(a1 >>> 0, 8); h.writeUInt32LE(payload.length, 12);
    var s = 0; for (var i = 0; i < payload.length; i++) s = (s + payload[i]) >>> 0;
    h.writeUInt32LE(s, 16); h.writeUInt32LE((cmd ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([h, payload]);
}

var servers = [], socks = [];
function daemon(df, cb, opts) {
    opts = opts || {};
    var srv = net.createServer(function (sock) {
        socks.push(sock);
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
                    sock.write(frame(CMD.OKAY, 0, a0));
                    var c = payload.toString("binary").replace(/\u0000/g, "");
                    if (c.indexOf("shell:") === 0) {
                        if (opts.dropOnInstall && /vd_appinstall/.test(c)) {
                            try { sock.destroy(); } catch (e) {}
                            if (opts.thenClose) { try { srv.close(); } catch (e2) {} }
                            return;
                        }
                        var out = /^shell:df/.test(c) ? df : (/^shell:wc -c/.test(c) ? String(pkg.length) + "\n" : "0 APLMusalla.Home " + V + " 0\n");
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(out, "utf8")));
                        sock.write(frame(CMD.CLSE, 0, a0));
                    }
                } else if (cmd === CMD.WRTE) {
                    if (payload.slice(0, 4).toString("binary") === "DONE") sock.write(frame(CMD.WRTE, 0, a0, new Buffer("OKAY\u0000\u0000\u0000\u0000", "binary")));
                } else if (cmd === CMD.CLSE) sock.write(frame(CMD.CLSE, 0, a0));
            }
        });
    });
    servers.push(srv);
    srv.listen(0, "127.0.0.1", function () { cb(srv.address().port); });
}

var web = http.createServer(function (q, r) { r.writeHead(200); r.end(pkg); });
servers.push(web);
web.listen(0, "127.0.0.1", function () {
    var url = "http://127.0.0.1:" + web.address().port + "/p.wgt", n = 0;
    function run(port, cb) {
        UPD.install({ url: url, sha256: digest, appId: "APLMusalla.Home", version: V, installed: "9.9.8", sdbPort: port,
                      allowHttp: true, hostsOk: { "127.0.0.1": 1 }, dir: path.join(os.tmpdir(), "space-" + (++n)) }, cb);
    }

    /* 6 MB free: more than the 5 MB margin, less than 2 MB + 5 MB */
    daemon("Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 900000 893856 6144 99% /tmp\n", function (p1) {
        run(p1, function (e1) {
            ok(!!e1 && /free where the package goes/.test(e1.message), "6 MB free is refused for a 2 MB package: " + (e1 && e1.message));
            ok(!!e1 && /needs [6-9]\d{3} KB/.test(e1.message), "the requirement includes the package, not just the margin: " + (e1 && e1.message));

            /* an unreadable df refuses */
            daemon("no numbers here at all\n", function (p2) {
                run(p2, function (e2) {
                    ok(!!e2 && /could not read the free space/.test(e2.message), "an unreadable df refuses instead of passing: " + (e2 && e2.message));

                    /* and a roomy TV still installs */
                    daemon("Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 900000 100000 800000 11% /tmp\n", function (p3) {
                        run(p3, function (e3, r3) {
                            ok(!e3, "a TV with room installs: " + (e3 && e3.message));
                            ok(r3 && r3.confirmed === V, "and the version is confirmed");
                            /* the connection drops during the install and the TV cannot be asked afterwards:
                               that must say so plainly, not guess "failed" or "done" */
                            daemon("Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 900000 100000 800000 11% /tmp\n", function (p4) {
                                run(p4, function (e4) {
                                    ok(!!e4 && /could not be asked what it has now/.test(e4.message), "85b a dropped connection that cannot be checked is reported as unknown: " + (e4 && e4.message));
                                    servers.forEach(function (s) { try { s.close(); } catch (e) {} });
                            socks.forEach(function (s) { try { s.destroy(); } catch (e) {} });
                            if (fails) process.exitCode = 1;
                            else console.log("ok   update-install space: package + margin, unreadable df refused, roomy TV installs");
                            setTimeout(function () { process.exit(process.exitCode || 0); }, 1500).unref();
                        });
                            }, { dropOnInstall: true, thenClose: true });
                        });
                    });
                });
            });
        });
    });
});
