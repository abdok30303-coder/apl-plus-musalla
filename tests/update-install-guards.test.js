/* node tests/update-install-guards.test.js - the refusals that happen before anything reaches the TV.

   Three from the review: an author-signature.xml that is present but empty must not count as signed;
   a package that names no application id must be refused; and a download larger than the ceiling must
   stop instead of filling the TV. Each is its own small case, so one failing does not hide the others. */
"use strict";
var net = require("net"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), zlib = require("zlib");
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
function make(opts) {
    opts = opts || {};
    var files = {
        "version.json": JSON.stringify({ version: V }),
        "config.xml": '<widget version="' + V + '"><tizen:application' + (opts.noAppId ? "" : ' id="APLMusalla.Home"') + ' package="APLMusalla"/></widget>',
        "index.html": "<html></html>"
    };
    if (opts.pad) files["pad.bin"] = crypto.randomBytes(opts.pad).toString("base64");
    if (opts.sig === "empty") files["author-signature.xml"] = "<Signature/>";
    else if (opts.sig !== "none") files["author-signature.xml"] = "<Signature><SignatureValue>" + new Array(400).join("A") + "</SignatureValue></Signature>";
    return zip(files);
}

/* the TV is never contacted in these cases, so no daemon is needed: port 1 refuses instantly */
function run(pkgBuf, extra, cb) {
    var digest = crypto.createHash("sha256").update(pkgBuf).digest("hex");
    var web = http.createServer(function (q, r) { r.writeHead(200); r.end(pkgBuf); });
    web.listen(0, "127.0.0.1", function () {
        var o = { url: "http://127.0.0.1:" + web.address().port + "/p.wgt", sha256: digest, appId: "APLMusalla.Home",
                  version: V, installed: "9.9.8", sdbPort: 1, allowHttp: true, hostsOk: { "127.0.0.1": 1 },
                  dir: path.join(os.tmpdir(), "guard-" + Math.random().toString(36).slice(2)) };
        Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
        UPD.install(o, function (err) { web.close(); cb(err); });
    });
}

/* 1. present but empty is not signed */
run(make({ sig: "empty" }), null, function (e1) {
    ok(!!e1 && /not a signature/.test(e1.message), "an empty author-signature.xml is refused: " + (e1 && e1.message));

    /* 2. no application id in the package */
    run(make({ noAppId: true }), null, function (e2) {
        ok(!!e2 && /does not name its application id/.test(e2.message), "a package that names no app id is refused: " + (e2 && e2.message));

        /* 3. a download over the ceiling */
        run(make({ pad: 200000 }), { maxBytes: 100000 }, function (e3) {
            ok(!!e3 && /ceiling/.test(e3.message), "a download over the ceiling stops: " + (e3 && e3.message));

            /* and the ceiling is far above a real release, not below it */
            var src = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "update-install.js"), "utf8");
            var m = /var MAX_BYTES = (\d+) \* 1024 \* 1024/.exec(src);
            ok(!!m && parseInt(m[1], 10) >= 100, "the ceiling is well above a 28-30 MB release: " + (m && m[1]) + " MB");

            /* 4. a package with NO signature file at all is today's normal release and must go on */
            run(make({ sig: "none" }), null, function (e4) {
                ok(!e4 || !/signature/i.test(e4.message), "an unsigned release is not refused for being unsigned: " + (e4 && e4.message));

                if (fails) process.exit(1);
                console.log("ok   update-install guards: empty signature refused, no signature accepted, missing app id refused, download ceiling enforced");
            });
        });
    });
});
