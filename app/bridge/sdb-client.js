/*
 * sdb-client.js - a small client for the sdb wire protocol, for APL Bridge.
 *
 * INDEPENDENT IMPLEMENTATION. The protocol is the one Android's adb uses (CNXN / AUTH / OPEN / OKAY /
 * WRTE / CLSE framing over TCP, plus the "shell:" and "sync:" services); it is public and documented.
 * Nothing here is copied from another project's source - Samsung's TV-Store is GPL-3.0-only and this
 * package is MIT, so the protocol was implemented from the wire format, not from their file. On the
 * record on purpose: provenance matters more than the twenty lines it would have saved.
 *
 * Why the launcher needs it: on a TV the only door for a sideloaded package is sdbd, the same door
 * Apps2Samsung uses from a PC. A TV set answers the handshake with no key exchange at all when
 * Developer Mode's Host PC IP points at the TV itself (or 127.0.0.1), so a process ON the TV can open
 * 127.0.0.1:26101 and do exactly what a PC does: push a package and ask the TV to install it.
 * When a set DOES answer AUTH, this client stops with AUTH_REQUIRED and says what to change; it never
 * pretends to have installed anything.
 *
 * ES5 on purpose: Tizen 6.5-10 run an old Node, no arrow functions, no classes, no Buffer.from options.
 */
"use strict";

var net = require("net");

/* the four-byte command values, read as little-endian uint32 ("CNXN" = 0x43,0x4E,0x58,0x4E) */
var CMD = { AUTH: 0x48545541, CNXN: 0x4E584E43, OPEN: 0x4E45504F, OKAY: 0x59414B4F, WRTE: 0x45545257, CLSE: 0x45534C43 };
var VERSION = 0x01000000;
var MAXDATA = 256 * 1024;
var SYNC_CHUNK = 64 * 1024;
var HEADER = 24;

function sum32(buf) {
    var s = 0;
    for (var i = 0; i < buf.length; i++) s = (s + buf[i]) >>> 0;
    return s;
}

function frame(command, arg0, arg1, payload) {
    payload = payload || new Buffer(0);
    var h = new Buffer(HEADER);
    h.writeUInt32LE(command >>> 0, 0);
    h.writeUInt32LE(arg0 >>> 0, 4);
    h.writeUInt32LE(arg1 >>> 0, 8);
    h.writeUInt32LE(payload.length >>> 0, 12);
    h.writeUInt32LE(sum32(payload) >>> 0, 16);
    h.writeUInt32LE((command ^ 0xffffffff) >>> 0, 20);
    return Buffer.concat([h, payload]);
}

function u32(n) {
    var b = new Buffer(4);
    b.writeUInt32LE(n >>> 0, 0);
    return b;
}

function Client(host, port) {
    this.host = host || "127.0.0.1";
    this.port = port || 26101;
    this.sock = null;
    this.buf = new Buffer(0);
    this.nextId = 1;
    this.channels = {};
    this.connected = false;
    this.closed = false;
    this.firstFrame = "";      /* CNXN or AUTH: what the TV answered, for the log */
    this.trace = null;         /* function (line), optional */
}

function log(c, line) { if (c.trace) { try { c.trace(line); } catch (e) {} } }

/* connect: cb(err). err.code is AUTH_REQUIRED when the TV wants a key exchange we do not do. */
Client.prototype.connect = function (cb) {
    var self = this, done = false;
    function finish(err) { if (done) return; done = true; cb(err || null); }
    var sock;
    try { sock = net.connect(this.port, this.host); } catch (e) { return finish(e); }
    this.sock = sock;
    sock.setTimeout(15000);
    sock.on("connect", function () {
        log(self, "sdb: connected " + self.host + ":" + self.port);
        try { sock.write(frame(CMD.CNXN, VERSION, MAXDATA, new Buffer("host::sdb-net-client\u0000", "binary"))); } catch (e) { return finish(e); }
    });
    sock.on("timeout", function () {
        var e = new Error("sdbd did not answer on " + self.host + ":" + self.port);
        e.code = "TIMEOUT";
        finish(e);
        try { sock.destroy(); } catch (e2) {}
    });
    sock.on("error", function (e) { finish(e); });
    sock.on("close", function () {
        self.closed = true;
        if (!self.connected) finish(new Error("sdbd closed the connection before the handshake"));
        var ids = Object.keys(self.channels);
        for (var i = 0; i < ids.length; i++) {
            var ch = self.channels[ids[i]];
            delete self.channels[ids[i]];
            if (ch.onClose) ch.onClose(new Error("sdb connection closed"));
        }
    });
    sock.on("data", function (chunk) {
        self.buf = Buffer.concat([self.buf, chunk]);
        while (self.buf.length >= HEADER) {
            var len = self.buf.readUInt32LE(12);
            if (self.buf.length < HEADER + len) break;
            var command = self.buf.readUInt32LE(0);
            var arg0 = self.buf.readUInt32LE(4);
            var arg1 = self.buf.readUInt32LE(8);
            var payload = self.buf.slice(HEADER, HEADER + len);
            self.buf = self.buf.slice(HEADER + len);
            self._onFrame(command, arg0, arg1, payload, finish);
        }
    });
    return this;
};

Client.prototype._onFrame = function (command, arg0, arg1, payload, finish) {
    var ch;
    if (command === CMD.CNXN) {
        this.firstFrame = "CNXN";
        if (!this.connected) {
            this.connected = true;
            /* the 15 s guard is for a dead handshake only: vd_appinstall on a 28 MB package says nothing for
               minutes, and killing the socket there would report a failure the TV may well have finished */
            try { this.sock.setTimeout(0); } catch (eT) {}
            finish(null);
        }
        return;
    }
    if (command === CMD.AUTH) {
        /* the set wants the RSA key exchange: it happens when Host PC IP is not the TV itself */
        this.firstFrame = "AUTH";
        var e = new Error("sdbd wants key authentication on this TV; Developer Mode's Host PC IP must be the TV's own address or 127.0.0.1");
        e.code = "AUTH_REQUIRED";
        finish(e);
        try { this.sock.destroy(); } catch (e2) {}
        return;
    }
    if (command === CMD.OKAY) {
        ch = this.channels[arg1];
        if (ch && ch.onReady) { var r = ch.onReady; ch.onReady = null; r(null); }
        return;
    }
    if (command === CMD.WRTE) {
        ch = this.channels[arg1];
        if (!ch) return;
        try { this.sock.write(frame(CMD.OKAY, ch.localId, ch.remoteId)); } catch (e) {}
        if (ch.onData) ch.onData(payload);
        return;
    }
    if (command === CMD.CLSE) {
        ch = this.channels[arg1];
        if (!ch) return;
        delete this.channels[arg1];
        if (ch.onClose) ch.onClose(null);
    }
};

Client.prototype._send = function (command, arg0, arg1, payload) {
    if (!this.sock || this.closed) throw new Error("sdb connection is not open");
    return this.sock.write(frame(command, arg0, arg1, payload));   /* false = the buffer is full */
};

/* open one stream for a service string ("shell:ls\0", "sync:\0"); cb(err, channel) */
Client.prototype.open = function (service, handlers, cb) {
    var self = this, id = this.nextId++;
    var ch = { localId: id, remoteId: 0, onData: handlers && handlers.onData, onClose: handlers && handlers.onClose, onReady: null };
    this.channels[id] = ch;
    ch.onReady = function (err) { cb(err, ch); };
    try { this._send(CMD.OPEN, id, 0, new Buffer(service, "binary")); } catch (e) { delete this.channels[id]; cb(e); }
    return ch;
};

Client.prototype.send = function (ch, data) { return this._send(CMD.WRTE, ch.localId, ch.remoteId, data); };

Client.prototype.end = function (ch) {
    try { this._send(CMD.CLSE, ch.localId, ch.remoteId); } catch (e) {}
    delete this.channels[ch.localId];
};

Client.prototype.close = function () {
    try { if (this.sock) this.sock.destroy(); } catch (e) {}
    this.closed = true;
    this.channels = {};
};

/* shell: run one command, collect its output, cb(err, output) */
Client.prototype.exec = function (command, cb, timeoutMs) {
    var self = this, out = [], done = false, timer = null;
    function finish(err, text) {
        if (done) return; done = true;
        if (timer) { clearTimeout(timer); timer = null; }
        cb(err, text);
    }
    var ch = this.open("shell:" + command + "\u0000", {
        onData: function (d) { out.push(d); },
        onClose: function (err) { finish(err, Buffer.concat(out).toString("utf8")); }
    }, function (err) {
        if (err) { delete self.channels[ch.localId]; finish(err); }
    });
    /* the command's own budget, not the socket's: a quiet install is not a dead connection */
    timer = setTimeout(function () {
        var e = new Error("the command did not answer within " + Math.round((timeoutMs || 120000) / 1000) + " s");
        e.code = "TIMEOUT";
        try { self.end(ch); } catch (e2) {}
        finish(e);
    }, timeoutMs || 120000);
    if (timer.unref) timer.unref();
};

/* sync: push a local file to a path on the TV, cb(err).

   Three things this gets right, each one a bug that shipped:
   - the channel is cleared on the success path too, not only on an error (a successful update used to
     leave its channel behind for the life of the service);
   - the daemon's OKAY/FAIL is ACCUMULATED: a reply can arrive in pieces, and assuming the first chunk
     holds all of it meant done() was never called on a fragmented link, so the push hung and the
     one-at-a-time flag stayed up for ever;
   - writes honour backpressure: 28 MB is 437 chunks, and writing them all at once buffers the whole
     package on the socket when the TV reads slowly. When write() says stop, we wait for drain. */
Client.prototype.push = function (localPath, remotePath, cb, timeoutMs) {
    var budget = timeoutMs || 600000;   /* the caller may shorten it; a TV uses the default */
    var fs = require("fs");
    var self = this, size, fd, sent = 0, answered = false, replyBuf = new Buffer(0), timer = null, ch = null;

    try { size = fs.statSync(localPath).size; } catch (e) { return cb(e); }
    try { fd = fs.openSync(localPath, "r"); } catch (e2) { return cb(e2); }

    function done(err) {
        if (answered) return;
        answered = true;
        if (timer) { clearTimeout(timer); timer = null; }
        try { fs.closeSync(fd); } catch (e3) {}
        if (ch) delete self.channels[ch.localId];      /* every path, success included */
        cb(err || null);
    }
    function packet(tag, payload) {
        return self.send(ch, Buffer.concat([new Buffer(tag, "binary"), u32(payload ? payload.length : 0), payload || new Buffer(0)]));
    }
    function resume() {
        try { self.sock.removeListener("drain", resume); } catch (e4) {}
        step();
    }
    function step() {
        if (answered) return;
        if (sent >= size) {
            /* DONE carries the modification time; the daemon answers OKAY or FAIL */
            self.send(ch, Buffer.concat([new Buffer("DONE", "binary"), u32(Math.floor(Date.now() / 1000))]));
            return;
        }
        var want = Math.min(SYNC_CHUNK, size - sent), buf = new Buffer(want), got = 0;
        try { got = fs.readSync(fd, buf, 0, want, sent); } catch (e5) { return done(e5); }
        if (got <= 0) return done(new Error("the package ended early"));
        sent += got;
        var flushed = packet("DATA", buf.slice(0, got));
        if (flushed === false) { try { self.sock.once("drain", resume); } catch (e6) {} return; }
        step();
    }

    ch = this.open("sync:\u0000", {
        onData: function (d) {
            replyBuf = Buffer.concat([replyBuf, d]);
            if (replyBuf.length < 4) return;
            var tag = replyBuf.slice(0, 4).toString("binary");
            if (tag === "OKAY") return done(null);
            if (tag === "FAIL") {
                if (replyBuf.length < 8) return;
                var n = replyBuf.readUInt32LE(4);
                if (replyBuf.length < 8 + n) return;      /* the message itself can arrive in pieces too */
                return done(new Error("the TV refused the file: " + replyBuf.slice(8, 8 + n).toString("utf8")));
            }
            done(new Error("the TV answered the push with something else: " + tag));
        },
        onClose: function (err) { done(err || new Error("the TV closed the push before it answered")); }
    }, function (err) {
        if (err) return done(err);
        /* SEND "<path>,<mode>" */
        packet("SEND", new Buffer(remotePath + ",33188", "binary"));   /* 0644 */
        step();
    });
    /* a push that never hears back must not hang the updater for ever */
    timer = setTimeout(function () {
        var e7 = new Error("the push did not finish within " + Math.round(budget / 1000) + " s");
        e7.code = "TIMEOUT";
        try { self.end(ch); } catch (e8) {}
        done(e7);
    }, budget);
    if (timer.unref) timer.unref();
};

module.exports = { Client: Client, CMD: CMD, frame: frame };
