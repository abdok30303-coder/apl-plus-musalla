/* node tests/sdb-client.test.js - the launcher's own sdb client, against a fake daemon.

   What this proves without a TV: the framing is the protocol's (24-byte header, command, two args,
   length, checksum, inverted command), the handshake reads CNXN as "no auth needed" and AUTH as
   "this TV wants a key" instead of pretending, shell output is collected, and a sync: push sends
   SEND / DATA / DONE and reads the daemon's OKAY. The fake daemon below speaks the wire format and
   nothing else, so a frame the client builds wrong shows up here as a hang or a mismatch. */
"use strict";
var net = require("net"), fs = require("fs"), path = require("path"), os = require("os");
var CMD = { AUTH: 0x48545541, CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var SDB = require(path.join(__dirname, "..", "app", "bridge", "sdb-client.js"));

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

/* a daemon that answers the way the TV does, with a switch for the AUTH case */
function daemon(auth, cb, opts) {
    opts = opts || {};
    var got = { commands: [], shell: [], pushed: null };
    var srv = net.createServer(function (sock) {
        var buf = new Buffer(0), pushed = [];
        sock.on("data", function (d) {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 24) {
                var len = buf.readUInt32LE(12);
                if (buf.length < 24 + len) break;
                var cmd = buf.readUInt32LE(0), a0 = buf.readUInt32LE(4), a1 = buf.readUInt32LE(8);
                var payload = buf.slice(24, 24 + len);
                buf = buf.slice(24 + len);
                got.commands.push(cmd);
                if (cmd === CMD.CNXN) {
                    if (auth) { sock.write(frame(CMD.AUTH, 1, 0, new Buffer(0))); continue; }
                    sock.write(frame(CMD.CNXN, 0x01000000, 256 * 1024, new Buffer("device::ro.product.name=TV;\u0000", "binary")));
                } else if (cmd === CMD.OPEN) {
                    var svc = payload.toString("binary").replace(/\u0000/g, "");
                    got.shell.push(svc);
                    sock.write(frame(CMD.OKAY, a1, a0));
                    if (svc.indexOf("shell:") === 0) {
                        sock.write(frame(CMD.WRTE, a1, a0, new Buffer("ok\n", "utf8")));
                        sock.write(frame(CMD.CLSE, a1, a0));
                    }
                } else if (cmd === CMD.WRTE) {
                    var tag = payload.slice(0, 4).toString("binary");
                    if (tag === "SEND") got.pushed = { path: payload.slice(8).toString("utf8").split(",")[0], data: new Buffer(0) };
                    else if (tag === "DATA") got.pushed.data = Buffer.concat([got.pushed.data, payload.slice(8)]);
                    else if (tag === "DONE") {
                        var reply = frame(CMD.WRTE, a1, a0, new Buffer("OKAY\u0000\u0000\u0000\u0000", "binary"));
                        if (!opts.splitReply) { sock.write(reply); continue; }
                        /* a reply CAN arrive in pieces: two bytes now, the rest after a pause */
                        sock.write(reply.slice(0, 2));
                        setTimeout(function () { try { sock.write(reply.slice(2)); } catch (e) {} }, 40);
                    }
                } else if (cmd === CMD.CLSE) {
                    sock.write(frame(CMD.CLSE, a1, a0));
                }
            }
        });
    });
    srv.listen(0, "127.0.0.1", function () { cb(srv, srv.address().port, got); });
}

var src = path.join(os.tmpdir(), "sdb-client-test.bin");
var blob = new Buffer(200000); for (var i = 0; i < blob.length; i++) blob[i] = i % 251;
fs.writeFileSync(src, blob);

daemon(false, function (srv, port, got) {
    var c = new SDB.Client("127.0.0.1", port);
    c.connect(function (err) {
        ok(!err, "the handshake with no auth is accepted: " + (err && err.message));
        ok(c.firstFrame === "CNXN", "the TV's first frame is read as CNXN");
        c.exec("0 vd_appinstall /tmp/x.wgt", function (e2, out) {
            ok(!e2, "shell runs: " + (e2 && e2.message));
            ok(/ok/.test(out || ""), "the shell output comes back");
            ok(/vd_appinstall/.test(got.shell.join(" ")), "the command reached the daemon: " + got.shell.join(" | "));
            c.push(src, "/tmp/x.wgt", function (e3) {
                ok(!e3, "the push finishes: " + (e3 && e3.message));
                ok(got.pushed && got.pushed.path === "/tmp/x.wgt", "the file lands on the path asked for");
                ok(got.pushed && got.pushed.data.length === blob.length && got.pushed.data[199999] === blob[199999],
                   "every byte arrives, in order (" + (got.pushed ? got.pushed.data.length : -1) + " of " + blob.length + ")");
                c.close(); srv.close();
                authCase();
            });
        });
    });
});

/* the daemon's OKAY arrives in two chunks: the push must still finish, and the channel must be gone */
/* a daemon that starts the OKAY and never finishes it: the push must end by itself, not hang */
function silentCase() {
    var srv = net.createServer(function (sock) {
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
                    if (payload.toString("binary").indexOf("sync:") === 0) { /* say nothing more, ever */ }
                } else if (cmd === CMD.WRTE) {
                    if (payload.slice(0, 4).toString("binary") === "DONE") sock.write(frame(CMD.WRTE, 0, a0, new Buffer("OK", "binary")));
                }
            }
        });
    });
    srv.listen(0, "127.0.0.1", function () {
        var c = new SDB.Client("127.0.0.1", srv.address().port);
        c.connect(function (err) {
            ok(!err, "silent: the handshake works: " + (err && err.message));
            var started = Date.now();
            c.push(src, "/tmp/x.wgt", function (e) {
                ok(!!e && /did not finish within/.test(e.message), "silent: a reply that never completes ends the push by itself: " + (e && e.message));
                ok(Date.now() - started < 5000, "silent: and quickly, not after the TV session is over (" + (Date.now() - started) + " ms)");
                ok(Object.keys(c.channels).length === 0, "silent: with the channel cleared");
                c.close(); srv.close();
                if (fails) process.exit(1);
                console.log("ok   sdb-client: handshake, shell, sync push byte-for-byte, a reply split across chunks, a reply that never completes, the channel cleared, and AUTH refused with a reason");
            }, 400);
        });
    });
}

function splitCase() {
    daemon(false, function (srv3, port3, got3) {
        var c = new SDB.Client("127.0.0.1", port3);
        c.connect(function (err) {
            ok(!err, "split: the handshake works: " + (err && err.message));
            c.push(src, "/tmp/x.wgt", function (e) {
                ok(!e, "split: a reply that arrives in pieces still finishes the push: " + (e && e.message));
                ok(got3.pushed && got3.pushed.data.length === blob.length, "split: and every byte arrived (" + (got3.pushed ? got3.pushed.data.length : -1) + ")");
                ok(Object.keys(c.channels).length === 0, "split: the channel is cleared on success, not only on an error");
                c.close(); srv3.close();
                silentCase();
            });
        });
    }, { splitReply: true });
}

function authCase() {
    daemon(true, function (srv2, port2) {
        var c = new SDB.Client("127.0.0.1", port2);
        c.connect(function (err) {
            ok(!!err && err.code === "AUTH_REQUIRED", "a set that answers AUTH is reported as needing a key, not silently failed");
            ok(/Host PC IP/.test(String(err && err.message)), "and the message says what to change");
            c.close(); srv2.close();
            splitCase();
        });
    });
}
