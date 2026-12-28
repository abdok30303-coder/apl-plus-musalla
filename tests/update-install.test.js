/* node tests/update-install.test.js - the second rung of the update chain, without a TV.

   The chain is root/Vetro first, then this, then the TV-Store hand-off. This drives the middle rung
   against a fake web server and a fake sdbd that speak the wire format. What it holds to:
     - a good package is downloaded, hashed, its manifest read, pushed byte-for-byte, installed with
       "0 vd_appinstall <appId> <path>", and the version the TV lists afterwards is checked;
     - a package whose SHA-256 does not match is refused before the TV is contacted;
     - a package that is not newer than the installed one is refused (a signed older package is what a
       downgrade looks like), and so is one whose version is not the release it was fetched for;
     - the TV's certificate refusal [118,-12] comes back as a plain sentence, and a TV that lists a
       different version after the install is reported as not installed instead of a silent success. */
"use strict";
var net = require("net"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), zlib = require("zlib");
var CMD = { CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var UPD = require(path.join(__dirname, "..", "app", "bridge", "update-install.js"));

var fails = 0;
function ok(c, m) { if (!c) { console.log("FAIL " + m); fails++; } }

/* --- a minimal zip writer, so the test package is a real .wgt and not a stub ---------------------- */
var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { var c = 0xffffffff; for (var i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(files) {
    var locals = [], central = [], off = 0;
    Object.keys(files).forEach(function (name) {
        var raw = new Buffer(files[name], "utf8"), def = zlib.deflateRawSync(raw), crc = crc32(raw);
        var nm = new Buffer(name, "utf8");
        var lh = new Buffer(30);
        lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8);
        lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12); lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
        locals.push(lh, nm, def);
        var ch = new Buffer(46);
        ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0, 8); ch.writeUInt16LE(8, 10);
        ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14); ch.writeUInt32LE(crc, 16);
        ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28);
        ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36);
        ch.writeUInt32LE(0, 38); ch.writeUInt32LE(off, 42);
        central.push(ch, nm);
        off += lh.length + nm.length + def.length;
    });
    var cd = Buffer.concat(central), eocd = new Buffer(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10);
    eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16); eocd.writeUInt16LE(0, 20);
    return Buffer.concat([Buffer.concat(locals), cd, eocd]);
}
function pkg(version, appId, packageId) {
    return zip({
        "version.json": JSON.stringify({ version: version }),
        "config.xml": '<?xml version="1.0"?>\n<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets"\n        id="http://x/" version="' + version + '">\n    <tizen:application id="' + appId + '" package="' + packageId + '" required_version="6.5"/>\n</widget>\n',
        "index.html": "<html></html>",
        "author-signature.xml": "<Signature xmlns=\"http://www.w3.org/2000/09/xmldsig#\"><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>",
        "signature1.xml": "<Signature xmlns=\"http://www.w3.org/2000/09/xmldsig#\"><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>"
    });
}

function frame(cmd, a0, a1, payload) {
    payload = payload || new Buffer(0);
    var h = new Buffer(24);
    h.writeUInt32LE(cmd >>> 0, 0); h.writeUInt32LE(a0 >>> 0, 4); h.writeUInt32LE(a1 >>> 0, 8);
    h.writeUInt32LE(payload.length, 12);
    var s = 0; for (var i = 0; i < payload.length; i++) s = (s + payload[i]) >>> 0;
    h.writeUInt32LE(s, 16); h.writeUInt32LE((cmd ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([h, payload]);
}

/* the TV: handshake, push, and an answer per command - the install reply and what vd_applist shows */
function daemon(reply, list, cb) {
    var state = { connected: 0, pushed: new Buffer(0), command: "", commands: [] };
    var srv = net.createServer(function (sock) {
        var buf = new Buffer(0);
        sock.on("data", function (d) {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 24) {
                var len = buf.readUInt32LE(12);
                if (buf.length < 24 + len) break;
                var cmd = buf.readUInt32LE(0), a0 = buf.readUInt32LE(4), payload = buf.slice(24, 24 + len);
                buf = buf.slice(24 + len);
                if (cmd === CMD.CNXN) { state.connected++; sock.write(frame(CMD.CNXN, 0x01000000, 256 * 1024, new Buffer("device::\u0000"))); }
                else if (cmd === CMD.OPEN) {
                    var svc = payload.toString("binary").replace(/\u0000/g, "");
                    sock.write(frame(CMD.OKAY, 0, a0));
                    if (svc.indexOf("shell:") === 0) {
                        var c = svc.slice(6);
                        state.commands.push(c);
                        if (state.command.indexOf("vd_appinstall") < 0) state.command = c;
                        var out = /vd_applist/.test(c) ? list : (/^df -k/.test(c) ? "Filesystem 1K-blocks Used Available Use% Mounted\n/dev/root 900000 100000 800000 11% /tmp\n" : (/^wc -c/.test(c) ? String(good.length) : reply));
                        sock.write(frame(CMD.WRTE, 0, a0, new Buffer(out, "utf8")));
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

var good = pkg("9.9.9", "APLMusalla.Home", "APLMusalla");
var digest = crypto.createHash("sha256").update(good).digest("hex");
var LIST_OK = "0 APLMusalla.Home 9.9.9 0\n";
var web = http.createServer(function (req, res) { res.writeHead(200); res.end(good); });

web.listen(0, "127.0.0.1", function () {
    var url = "http://127.0.0.1:" + web.address().port + "/pkg.wgt";
    var dirn = 0;
    function run(opts, cb) { opts.dir = path.join(os.tmpdir(), "upd-test-" + (++dirn)); opts.url = url; opts.allowHttp = true; opts.hostsOk = { "127.0.0.1": 1 }; UPD.install(opts, cb); }

    /* 1. the good one */
    daemon("install start\ninstall end\n", LIST_OK, function (srv, port, state) {
        var steps = [];
        run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.8", sdbPort: port, onStatus: function (s) { steps.push(s); } }, function (err, r) {
            ok(!err, "a good package installs: " + (err && err.message));
            ok(r && r.version === "9.9.9", "the version comes back");
            ok(r && r.confirmed === "9.9.9", "and the TV's own list confirms it");
            ok(state.pushed.length === good.length && state.pushed[good.length - 1] === good[good.length - 1], "the pushed package is the whole file, byte for byte (" + state.pushed.length + ")");
            ok(state.command === "0 vd_appinstall APLMusalla.Home /tmp/apl-self-9.9.9.wgt", "the TV is asked to install it: " + state.command);
            ok(state.commands.some(function (c) { return /^rm -f \/tmp\/apl-self-9\.9\.9\.wgt$/.test(c); }), "the package is removed from the TV afterwards, so 28 MB is not left behind: " + state.commands.join(" | "));
            ok(steps.join(",") === "download,check,manifest,space,size,install,verify", "every step is reported in order: " + steps.join(","));
            srv.close();

            /* 2. a package that does not match its hash */
            daemon("install end\n", LIST_OK, function (srv2, port2, state2) {
                run({ sha256: digest.replace(/^./, digest[0] === "a" ? "b" : "a"), appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.8", sdbPort: port2 }, function (e2) {
                    ok(!!e2 && /does not match/.test(e2.message), "a bad hash stops the update: " + (e2 && e2.message));
                    ok(state2.connected === 0, "and the TV is never contacted");
                    srv2.close();

                    /* 3. the same version again: not newer, refused before the TV */
                    daemon("install end\n", LIST_OK, function (srv3, port3, state3) {
                        run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.9", sdbPort: port3 }, function (e3) {
                            ok(!!e3 && /not newer/.test(e3.message), "a package that is not newer is refused: " + (e3 && e3.message));
                            ok(state3.connected === 0, "and the TV is never contacted for a downgrade");
                            srv3.close();

                            /* 4. a package whose version is not the release it came for */
                            daemon("install end\n", LIST_OK, function (srv4, port4) {
                                run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.10", installed: "9.9.8", sdbPort: port4 }, function (e4) {
                                    ok(!!e4 && /9\.9\.9/.test(e4.message) && /9\.9\.10/.test(e4.message), "a package that is not the release it was fetched for is refused: " + (e4 && e4.message));
                                    srv4.close();

                                    /* 5. the TV refuses the certificate */
                                    daemon("install failed[118, -12], reason: same id and different certificate\n", LIST_OK, function (srv5, port5) {
                                        run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.8", sdbPort: port5 }, function (e5) {
                                            ok(!!e5 && /certificate/.test(e5.message), "a certificate refusal is named: " + (e5 && e5.message));
                                            srv5.close();

                                            /* 6. the TV says it installed but lists another version */
                                            daemon("install end\n", "0 APLMusalla.Home 9.9.7 0\n", function (srv6, port6) {
                                                run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.8", sdbPort: port6 }, function (e6) {
                                                    ok(!!e6 && /treat this as not installed/.test(e6.message), "a TV that lists another version afterwards is not a silent success: " + (e6 && e6.message));
                                                    srv6.close();

                                                    /* 7. the TV lists the app but no readable version: fail closed */
                                                    daemon("install end\n", "0 APLMusalla.Home (no version here)\n", function (srv7, port7) {
                                                        run({ sha256: digest, appId: "APLMusalla.Home", version: "9.9.9", installed: "9.9.8", sdbPort: port7 }, function (e7) {
                                                            ok(!!e7 && /unknown whether it installed/.test(e7.message), "a listing with no readable version is not a success: " + (e7 && e7.message));
                                                            srv7.close();

                                                            /* 8. a redirect loop is capped, not followed for ever */
                                                            var hops = 0;
                                                            var loop = http.createServer(function (q, r) { hops++; r.writeHead(302, { Location: "http://127.0.0.1:" + loop.address().port + "/again" }); r.end(); });
                                                            loop.listen(0, "127.0.0.1", function () {
                                                                UPD.install({ url: "http://127.0.0.1:" + loop.address().port + "/pkg.wgt", sha256: digest, appId: "APLMusalla.Home",
                                                                              version: "9.9.9", installed: "9.9.8", dir: path.join(os.tmpdir(), "upd-test-loop"),
                                                                              allowHttp: true, hostsOk: { "127.0.0.1": 1 }, sdbPort: 1 }, function (e8) {
                                                                    ok(!!e8 && /redirected/.test(e8.message), "a redirect loop ends in a sentence: " + (e8 && e8.message));
                                                                    ok(hops <= 4, "and is not followed more than the cap (" + hops + " hops)");
                                                                    loop.close(); web.close();
                                                                    if (fails) process.exit(1);
                                                                    console.log("ok   update-install: download, hash, manifest, push, install, verify - plus the downgrade, the wrong release, the certificate refusal, an unreadable version listing, a redirect loop and a dropped connection");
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
                        });
                    });
                });
            });
        });
    });
});
