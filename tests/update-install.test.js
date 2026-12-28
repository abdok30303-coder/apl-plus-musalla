/* node tests/update-install.test.js - the second rung of the update chain, without a TV.

   The real chain is root/Vetro first, then this, then the TV-Store hand-off. This drives the middle
   rung against a fake web server and a fake sdbd that speak the wire format: a good package is
   downloaded, hashed, pushed byte-for-byte and installed with "0 vd_appinstall <appId> <path>"; a
   package whose SHA-256 does not match is refused before any connection to the TV; and the TV's
   certificate refusal [118,-12] comes back as a plain sentence instead of a silent failure. */
"use strict";
var net = require("net"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
var CMD = { CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var UPD = require(path.join(__dirname, "..", "app", "bridge", "update-install.js"));

var fails = 0;
function ok(c, m) { if (!c) { console.log("FAIL " + m); fails++; } }
function frame(cmd, a0, a1, payload) {
    payload = payload || new Buffer(0);
    var h = new Buffer(24);
    h.writeUInt32LE(cmd >>> 0, 0); h.writeUInt32LE(a0 >>> 0, 4); h.writeUInt32LE(a1 >>> 0, 8);
    h.writeUInt32LE(payload.length, 12);
    var s = 0; for (var i = 0; i < payload.length; i++) s = (s + payload[i]) >>> 0;
    h.writeUInt32LE(s, 16); h.writeUInt32LE((cmd ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([h, payload]);
}

var pkg = new Buffer(300000); for (var i = 0; i < pkg.length; i++) pkg[i] = (i * 7) % 253;
var digest = crypto.createHash("sha256").update(pkg).digest("hex");

/* the TV: accepts the handshake, the push, and answers the install with whatever `reply` says */
function daemon(reply, cb) {
    var state = { connected: 0, pushed: new Buffer(0), command: "" };
    var srv = net.createServer(function (sock) {
        var buf = new Buffer(0);
        sock.on("data", function (d) {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 24) {
                var len = buf.readUInt32LE(12);
                if (buf.length < 24 + len) break;
                var cmd = buf.readUInt32LE(0), a0 = buf.readUInt32LE(4), a1 = buf.readUInt32LE(8), payload = buf.slice(24, 24 + len);
                buf = buf.slice(24 + len);
                if (cmd === CMD.CNXN) { state.connected++; sock.write(frame(CMD.CNXN, 0x01000000, 256 * 1024, new Buffer("device::\u0000"))); }
                else if (cmd === CMD.OPEN) {
                    var svc = payload.toString("binary").replace(/\u0000/g, "");
                    sock.write(frame(CMD.OKAY, 0, a0));
                    if (svc.indexOf("shell:") === 0) {
                        state.command = svc.slice(6);
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(reply, "utf8")));
                        sock.write(frame(CMD.CLSE, 0, a0));
                    }
                } else if (cmd === CMD.WRTE) {
                    var tag = payload.slice(0, 4).toString("binary");
                    if (tag === "DATA") state.pushed = Buffer.concat([state.pushed, payload.slice(8)]);
                    else if (tag === "DONE") sock.write(frame(CMD.WRTE, 0, a0, new Buffer("OKAY\u0000\u0000\u0000\u0000", "binary")));
                } else if (cmd === CMD.CLSE) sock.write(frame(CMD.CLSE, 0, a0));
            }
        });
    });
    srv.listen(0, "127.0.0.1", function () { cb(srv, srv.address().port, state); });
}

var web = http.createServer(function (req, res) { res.writeHead(200, { "Content-Type": "application/octet-stream" }); res.end(pkg); });
web.listen(0, "127.0.0.1", function () {
    var url = "http://127.0.0.1:" + web.address().port + "/pkg.wgt";

    /* 1. a good package */
    daemon("install start\ninstall end\n", function (srv, port, state) {
        var steps = [];
        UPD.install({ url: url, sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", dir: path.join(os.tmpdir(), "upd-test-1"),
                      sdbPort: port, onStatus: function (s) { steps.push(s); } }, function (err, r) {
            ok(!err, "a good package installs: " + (err && err.message));
            ok(r && r.version === "9.9.9", "the version comes back");
            ok(state.pushed.length === pkg.length, "the pushed package is the whole file (" + state.pushed.length + " of " + pkg.length + ")");
            ok(state.pushed[299999] === pkg[299999], "and the last byte matches");
            ok(/^0 vd_appinstall APLMusalla\.Home \/tmp\/apl-self-9\.9\.9\.wgt$/.test(state.command), "the TV is asked to install it: " + state.command);
            ok(steps.join(",") === "download,check,push,install", "every step is reported in order: " + steps.join(","));
            srv.close();

            /* 2. a package that does not match its hash: never reaches the TV */
            daemon("install end\n", function (srv2, port2, state2) {
                UPD.install({ url: url, sha256: digest.replace(/^./, digest[0] === "a" ? "b" : "a"), appId: "APLMusalla.Home", version: "9.9.9",
                              dir: path.join(os.tmpdir(), "upd-test-2"), sdbPort: port2 }, function (e2) {
                    ok(!!e2 && /does not match/.test(e2.message), "a bad hash stops the update: " + (e2 && e2.message));
                    ok(state2.connected === 0, "and the TV is never contacted");
                    srv2.close();

                    /* 3. the TV refuses the certificate */
                    daemon("install failed[118, -12], reason: same id and different certificate\n", function (srv3, port3) {
                        UPD.install({ url: url, sha256: digest, appId: "APLMusalla.Home", version: "9.9.9",
                                      dir: path.join(os.tmpdir(), "upd-test-3"), sdbPort: port3 }, function (e3) {
                            ok(!!e3 && /certificate/.test(e3.message), "a certificate refusal is named: " + (e3 && e3.message));
                            srv3.close(); web.close();
                            if (fails) process.exit(1);
                            console.log("ok   update-install: download, hash, push, vd_appinstall, and the two refusals");
                        });
                    });
                });
            });
        });
    });
});
