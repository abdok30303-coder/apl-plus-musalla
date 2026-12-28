/*
 * update-install.js - the launcher updating itself through the TV's own installer.
 *
 * The chain, in order (his decision, 28 Dec): root/Vetro first, then this, then the TV-Store hand-off.
 * This is the second rung: with no root, the launcher downloads the release package itself, checks it
 * against the published .sha256, pushes it to the TV's own sdbd on 127.0.0.1:26101 and asks the TV to
 * install it with vd_appinstall. No computer, no USB drive, no root.
 *
 * WHAT THE SHA-256 IS AND IS NOT (28 Dec 2026, security review). The download skips the TLS check
 * because a TV's certificate store is older than the CAs GitHub uses today, and the .sha256 comes from
 * the same release channel - so an interception could rewrite both. The hash proves the transfer was not
 * corrupted; it does NOT prove the package is ours. The barrier that does is the TV's own certificate
 * check: a Tizen set installs a package only when its signature matches the author certificate the app
 * was installed with, and answers install failed[118,-12] otherwise. A substituted package is refused by
 * the TV, not by us. That is why this file never signs anything and never passes a refusal off as done,
 * and why it re-reads the app's version from the TV after the install: if a set ever stopped enforcing
 * the certificate, the version check after the fact is what notices, instead of a silent success.
 * The gap the certificate does not close is REPLAY - a correctly signed but older package - so the
 * package's own version is read and it must be newer than the installed one and equal to the release
 * it was fetched for.
 *
 * ES5 for the TV's Node 4.4.3. Independent implementation; see sdb-client.js for the protocol note.
 */
"use strict";

var crypto = require("crypto");
var fs = require("fs");
var os = require("os");
var path = require("path");
var http = require("http");
var https = require("https");
var SDB = require("./sdb-client.js");

/* the installer's failure line, as every set since Tizen 4 words it: install failed[<code>], reason: <text> */
var FAILED = /(?:install|download) failed\[([^\]]*)\](?:,\s*reason:\s*([^\n]*))?/i;

function sha256File(file, cb) {
    var h = crypto.createHash("sha256"), s;
    try { s = fs.createReadStream(file); } catch (e) { return cb(e); }
    s.on("data", function (d) { h.update(d); });
    s.on("error", function (e) { cb(e); });
    s.on("end", function () { cb(null, h.digest("hex")); });
}

/* download to a file, cb(err, bytes). TLS is not verified: see the header.
   Redirects are capped and must stay on the hosts the release actually lives on: an open redirect
   loop, or one pointing somewhere else, ends in a sentence instead of a spinning updater. The output
   stream has an error handler, so a full disk is a download failure and not an uncaught exception
   that would take the bridge down. */
var REDIRECT_MAX = 3;
/* a release .wgt is 28-30 MB; this is far above it and still refuses anything runaway */
var MAX_BYTES = 200 * 1024 * 1024;
var HOSTS_OK = { "raw.githubusercontent.com": 1, "github.com": 1, "objects.githubusercontent.com": 1 };

function download(url, file, cb, depth, policy) {
    policy = policy || {};
    depth = depth || 0;
    var mod = /^http:\/\//i.test(url) ? http : https, req, out = null, size = 0, done = false;
    var cap = policy.maxBytes || MAX_BYTES;
    function finish(err, bytes) {
        if (done) return;
        done = true;
        if (err) {
            try { if (out) out.destroy(); } catch (e) {}
            try { fs.unlinkSync(file); } catch (e2) {}
        }
        cb(err, bytes);
    }
    var host = "";
    try { host = String(url).replace(/^https?:\/\//i, "").split("/")[0].split(":")[0].toLowerCase(); } catch (eH) {}
    if (!policy.allowHttp && !/^https:\/\//i.test(url)) return cb(new Error("the package address is not https: " + String(url).slice(0, 60)));
    if (!(policy.hosts || policy.hostsOk || HOSTS_OK)[host]) return cb(new Error("the package address is not on a release host: " + host));
    try { out = fs.createWriteStream(file); } catch (e) { return cb(e); }
    out.on("error", function (eW) { finish(new Error("could not write the package on the TV: " + eW.message)); });
    try {
        req = mod.get(url, { rejectUnauthorized: false, headers: { "User-Agent": "SalahLauncher-updater" } }, function (res) {
            if (res.statusCode >= 300 && res.statusCode < 400) {
                res.resume();
                var next = res.headers.location;
                if (!next) return finish(new Error("the download was redirected with no address"));
                if (depth >= REDIRECT_MAX) return finish(new Error("the download was redirected " + (depth + 1) + " times and was stopped"));
                try { out.destroy(); } catch (e3) {}
                try { fs.unlinkSync(file); } catch (e4) {}
                done = true;   /* this attempt is over: the next one reports through the same cb */
                return download(next, file, cb, depth + 1, policy);
            }
            if (res.statusCode !== 200) { res.resume(); return finish(new Error("HTTP " + res.statusCode)); }
            var declared = parseInt(res.headers["content-length"] || "0", 10);
            if (declared > cap) { res.resume(); return finish(new Error("the package is " + declared + " bytes, larger than the " + cap + " byte ceiling, so it was not downloaded")); }
            res.on("data", function (d) {
                size += d.length;
                if (size > cap) {
                    try { req.abort(); } catch (e9) {}
                    finish(new Error("the download passed the " + cap + " byte ceiling and was stopped"));
                }
            });
            res.pipe(out);
            out.on("finish", function () { finish(null, size); });
            res.on("error", function (e) { finish(e); });
        });
        req.on("error", function (e) { finish(e); });
        req.setTimeout(120000, function () { try { req.abort(); } catch (e) {} finish(new Error("the download timed out")); });
    } catch (e) { finish(e); }
}

/* --- reading the package before it is installed: the version it carries, and which app it is ------- */
var zlib = require("zlib");

/* one entry out of a .wgt (a zip): central directory -> local header -> inflate when it is deflated.
   Minimal on purpose: no library on a TV's Node, and we only ever read two small text files. */
function readZipEntry(buf, name, cb) {
    var eocd = -1, i;
    for (i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return cb(new Error("not a zip"));
    var count = buf.readUInt16LE(eocd + 10), p = buf.readUInt32LE(eocd + 16);
    for (var k = 0; k < count; k++) {
        if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return cb(new Error("bad central directory"));
        var method = buf.readUInt16LE(p + 10);
        var csize = buf.readUInt32LE(p + 20);
        var nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
        var lho = buf.readUInt32LE(p + 42);
        var fn = buf.slice(p + 46, p + 46 + nlen).toString("utf8");
        if (fn === name) {
            if (lho + 30 > buf.length || buf.readUInt32LE(lho) !== 0x04034b50) return cb(new Error("bad local header"));
            var start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
            var data = buf.slice(start, start + csize);
            if (method === 0) return cb(null, data);
            if (method !== 8) return cb(new Error("unsupported compression in " + name));
            return zlib.inflateRaw(data, function (e, out) { cb(e, out); });
        }
        p += 46 + nlen + elen + clen;
    }
    return cb(new Error("no " + name + " in the package"));
}

/* the entry names in a .wgt, for the signature check */
function zipNames(buf) {
    var eocd = -1, i;
    for (i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("not a zip");
    var count = buf.readUInt16LE(eocd + 10), p = buf.readUInt32LE(eocd + 16), out = [];
    for (var k = 0; k < count; k++) {
        if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central directory");
        var nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
        out.push(buf.slice(p + 46, p + 46 + nlen).toString("utf8"));
        p += 46 + nlen + elen + clen;
    }
    return out;
}

/* version.json when the package carries one, else the widget manifest's own version; plus the app and
   package ids, so a package for another app can never be installed over this one.

   WHAT "signed" MEANS HERE, and what it does not: a Tizen XML signature is NOT verified in this file.
   Doing that properly means canonicalising the package and checking RSA-SHA256 over its references -
   that is the TV's job at install time, and it is the check that actually refuses a substituted
   package.

   THE STATE OF THE RELEASES, 28 Dec 2026: nothing in the release path signs the .wgt, so a package
   with NO author-signature.xml is today's normal state and must install - it does, with a log line
   saying it went in unsigned so the transition is visible. A file that is PRESENT but a stub (no
   SignatureValue) is refused: that is someone pretending.

   WHEN THE RELEASE PATH STARTS SIGNING (option (a), one project author certificate in CI), TIGHTEN
   THIS: the moment signed releases exist, a package with no signature is not normal any more and
   should be refused here too. The hook is sigState below - change the "absent" branch from accept to
   refuse, and the guard starts doing real work with no other change. */
function readManifest(file, cb) {
    fs.readFile(file, function (e, buf) {
        if (e) return cb(e);
        readZipEntry(buf, "version.json", function (e1, vj) {
            var version = "";
            if (!e1) { try { version = String(JSON.parse(vj.toString("utf8")).version || ""); } catch (e2) {} }
            readZipEntry(buf, "config.xml", function (e3, cfg) {
                if (e3) return cb(e3);
                var t = cfg.toString("utf8");
                var mApp = /<tizen:application[^>]*\bid="([^"]+)"/.exec(t);
                var mPkg = /<tizen:application[^>]*\bpackage="([^"]+)"/.exec(t);
                var mVer = /<widget[^>]*\bversion="([^"]+)"/.exec(t);
                if (!version) version = mVer ? mVer[1] : "";
                if (!/^\d+(\.\d+){1,3}$/.test(version)) return cb(new Error("the package does not say which version it is"));
                var out = { version: version, appId: mApp ? mApp[1] : "", packageId: mPkg ? mPkg[1] : "", signed: false, sigState: "absent" };
                var names = [];
                try { names = zipNames(buf); } catch (eS) { return cb(null, out); }
                if (names.indexOf("author-signature.xml") < 0) return cb(null, out);
                readZipEntry(buf, "author-signature.xml", function (eSig, sig) {
                    var st = eSig ? "" : sig.toString("utf8");
                    out.signed = /<SignatureValue>/.test(st) && st.length > 200;
                    out.sigState = out.signed ? "ok" : "stub";
                    cb(null, out);
                });
            });
        });
    });
}

/* a is newer than b, component by component */
function newer(a, b) {
    var x = String(a).split("."), y = String(b).split("."), i, d;
    for (i = 0; i < 4; i++) { d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d > 0; }
    return false;
}

/* one update at a time, and the flag is released on every way out - including a synchronous throw
   before any callback. Without this a single throw left the "running" flag up for the life of the
   service, and every later update was refused with 409 and no way to see why. */
function runOnce(state, fn, cb) {
    if (state.running) return cb(new Error("an update is already running"));
    state.running = true;
    state.step = "plan";
    state.ok = null;
    state.error = "";
    state.at = Date.now();
    var done = false;
    function finish(err, r) {
        if (done) return;
        done = true;
        state.running = false;
        state.step = err ? "failed" : "done";
        state.ok = !err;
        state.error = err ? String(err.message || err) : "";
        state.at = Date.now();
        cb(err, r);
    }
    try { fn(finish); } catch (e) { finish(e); }
}

/* --- what to install, decided HERE and never by the caller ---------------------------------------
   A request that can name its own URL and hash is a request that can point the installer anywhere, so
   the bridge reads the release itself: the newest version from the repository's version.json, the
   package and its .sha256 from the same release, and the version already installed from the app folder
   on this TV. The caller only says "now". */
var REPO_RAW = "https://raw.githubusercontent.com/abdok30303-coder/apl-plus-musalla/main/";
var INSTALLED_HINTS = ["/opt/usr/apps/APLMusalla/res/wgt/version.json", "/opt/usr/apps/APLMusalla/res/wgt/js/build.js"];
var APP_ID = "APLMusalla.Home";

function fetchText(url, cb) {
    var mod = /^http:\/\//i.test(url) ? http : https;
    try {
        var req = mod.get(url, { rejectUnauthorized: false, headers: { "User-Agent": "SalahLauncher-updater" } }, function (res) {
            if (res.statusCode !== 200) { res.resume(); return cb(new Error("HTTP " + res.statusCode)); }
            var out = [];
            res.on("data", function (d) { out.push(d); });
            res.on("end", function () { cb(null, Buffer.concat(out).toString("utf8")); });
            res.on("error", cb);
        });
        req.on("error", cb);
        req.setTimeout(20000, function () { try { req.abort(); } catch (e) {} cb(new Error("timed out")); });
    } catch (e) { cb(e); }
}

/* the version this TV runs, read off the installed package */
function installedVersion() {
    var i;
    for (i = 0; i < INSTALLED_HINTS.length; i++) {
        try {
            var t = fs.readFileSync(INSTALLED_HINTS[i], "utf8");
            var m = /"version"\s*:\s*"([0-9.]+)"/.exec(t) || /version\s*[:=]\s*"([0-9.]+)"/.exec(t);
            if (m && /^\d+(\.\d+){1,3}$/.test(m[1])) return m[1];
        } catch (e) {}
    }
    return "";
}

/* the whole decision: newest release, its hash, and this TV's installed version. Nothing from a caller. */
function plan(cb) {
    fetchText(REPO_RAW + "app/version.json", function (e1, vj) {
        if (e1) return cb(new Error("could not read the newest version: " + e1.message));
        var v = "";
        try { v = String(JSON.parse(vj).version || ""); } catch (e2) {}
        if (!/^\d+(\.\d+){1,3}$/.test(v)) return cb(new Error("the newest version is unreadable"));
        var url = REPO_RAW + "releases/salah-launcher-v" + v + ".wgt";
        fetchText(url + ".sha256", function (e3, hx) {
            if (e3) return cb(new Error("could not read the package hash: " + e3.message));
            var m = /\b([0-9a-fA-F]{64})\b/.exec(String(hx || ""));
            if (!m) return cb(new Error("the published hash is unreadable"));
            var have = installedVersion();
            if (!have) return cb(new Error('could not read the version installed on this TV, so the update was not started'));
            cb(null, { version: v, url: url, sha256: m[1].toLowerCase(), appId: APP_ID, installed: have });
        });
    });
}

/* install one package: opts = { url, sha256, appId, version, dir, sdbHost, sdbPort, onStatus, log } */
function install(opts, cb) {
    opts = opts || {};
    var status = opts.onStatus || function () {};
    var log = opts.log || function () {};
    var dir = opts.dir || path.join(os.tmpdir ? os.tmpdir() : "/tmp", "apl-self-update");
    var file = path.join(dir, "salah-launcher-" + (opts.version || "new") + ".wgt");
    var remote = "/tmp/apl-self-" + (opts.version || "new") + ".wgt";
    var want = String(opts.sha256 || "").toLowerCase();
    var client = null, finished = false;

    /* ONE exit for every reason this can end: the socket is closed and the downloaded file is removed,
       whether it ended in an install, a refusal, a short push, or a throw. Two early returns used to
       leave the sdb socket open and the file on disk, which piles up on a TV over months. */
    function end(err, result) {
        if (finished) return;
        finished = true;
        if (client) { try { client.close(); } catch (eC) {} }
        try { fs.unlinkSync(file); } catch (eU) {}
        try { fs.unlinkSync(file + ".part"); } catch (eU2) {}
        cb(err || null, result);
    }

    /* The connection dropped while the TV was installing: the TV may well have finished. Ask it what it
       has now and report that, rather than telling him "failed" while a new version is running. */
    function reconcile(man, text, cause) {
        status("reconcile");
        var c2 = new SDB.Client(opts.sdbHost || "127.0.0.1", opts.sdbPort || 26101);
        if (opts.trace) c2.trace = opts.trace;
        c2.connect(function (eR) {
            if (eR) {
                try { c2.close(); } catch (e) {}
                /* say what we know, not what we guess: he reads this on a TV from across the room, and
                   "failed" about an install that may have landed sends him to reinstall something that is
                   already there */
                return end(new Error("the connection dropped and the TV could not be asked, so it is unknown whether it installed: check the version on the TV before trying again (" + eR.message + ")"));
            }
            c2.exec("0 vd_applist", function (eL, list) {
                try { c2.close(); } catch (e) {}
                var L = String(list || ""), lines = L.split(/\r?\n/), line = "", i;
                for (i = 0; i < lines.length; i++) {
                    if (lines[i].indexOf(opts.appId) >= 0 || (man.packageId && lines[i].indexOf(man.packageId) >= 0)) { line = lines[i]; break; }
                }
                var vm = line ? /(\d+\.\d+\.\d+(?:\.\d+)?)/.exec(line) : null;
                if (vm && vm[1] === (opts.version || man.version)) {
                    log("the connection dropped during the install, but the TV lists " + vm[1] + ": it did install");
                    return end(null, { version: vm[1], remote: remote, reply: text, confirmed: vm[1], reconciled: true });
                }
                if (vm) return end(new Error("the connection dropped during the install and the TV lists " + vm[1] + ", not " + (opts.version || man.version) + ": the update did not land"));
                end(new Error("the connection dropped and the TV could not be read, so it is unknown whether it installed: check the version on the TV before trying again"));
            }, 30000);
        });
    }

    if (!/^[0-9a-f]{64}$/.test(want)) return end(new Error("no SHA-256 for the package, so nothing was installed"));
    if (!opts.appId) return end(new Error("no application id to install"));

    try { fs.mkdirSync(dir); } catch (e) {}
    /* the bytes land in a .part file and only become the package once the SHA-256 matches: a half-written
       or wrong download never sits at the path anything else might pick up */
    var part = file + ".part";
    status("download");
    download(opts.url, part, function (err, bytes) {
        if (err) return end(new Error("download: " + err.message));
        log("downloaded " + bytes + " bytes to " + part);
        status("check");
        sha256File(part, function (e2, got) {
            if (e2) return end(new Error("check: " + e2.message));
            if (got !== want) return end(new Error("check: the file does not match its SHA-256 (" + got.slice(0, 12) + "\u2026)"));
            try { fs.renameSync(part, file); } catch (eR) { return end(new Error("check: could not put the checked package in place: " + eR.message)); }
            /* before anything reaches the TV: which app and which version the package actually carries */
            status("manifest");
            readManifest(file, function (eM, man) {
                if (eM) return end(new Error("the package cannot be read: " + eM.message));
                if (!man.appId) return end(new Error("the package does not name its application id, so nothing was installed"));
                if (opts.appId && man.appId !== opts.appId) return end(new Error("the package is " + man.appId + ", not " + opts.appId + ", so nothing was installed"));
                if (opts.version && man.version !== opts.version) return end(new Error("the package says version " + man.version + " but the release is " + opts.version + ", so nothing was installed"));
                if (opts.installed && !newer(man.version, opts.installed)) return end(new Error("the package is version " + man.version + " and the installed one is " + opts.installed + ": not newer, so nothing was installed (a correctly signed older package is what a downgrade looks like)"));
                /* a present-but-empty signature file is someone pretending; a package with no signature
                   at all is what the release path still produces today, so it installs and says so */
                if (man.sigState === "stub") return end(new Error("the package carries an empty author-signature.xml, which is not a signature; nothing was installed"));
                if (man.sigState === "absent") log("this release is unsigned: installing it as published (the TV's certificate check still applies)");
                status("space");
                /* the package plus a 5 MB margin, measured from the file that is actually on disk - the
                   manifest carries no size, and a requirement of "margin only" would pass a full TV */
                var pkgKb = 0;
                try { pkgKb = Math.ceil(fs.statSync(file).size / 1024); } catch (ePS) {}
                var needKb = pkgKb + 5120;
                client = new SDB.Client(opts.sdbHost || "127.0.0.1", opts.sdbPort || 26101);
                if (opts.trace) client.trace = opts.trace;
                client.connect(function (e3) {
                    if (e3) {
                        /* the two ways this fails on a TV are both a setting, so say which and what to change */
                        if (e3.code === "ECONNREFUSED" || /ECONNREFUSED/.test(String(e3.message))) {
                            return end(new Error("the TV's developer port (26101) refused the connection: Developer Mode is off, or Developer Mode's Host PC IP is not this TV's own address. " + e3.message));
                        }
                        if (e3.code === "TIMEOUT") return end(new Error("the TV's developer port did not answer: check Developer Mode and its Host PC IP. " + e3.message));
                        return end(new Error("sdb: " + e3.message));
                    }
                    client.exec("df -k /tmp 2>/dev/null || df -k / 2>/dev/null", function (eF, dfOut) {
                        /* the last row of df, column 4 is Available in KB */
                        var rows = String(dfOut || "").replace(/\s+$/, "").split("\n");
                        var cols = rows.length ? rows[rows.length - 1].trim().split(/\s+/) : [];
                        var freeKb = parseInt(cols[3], 10);
                        /* fail closed: a guard that passes because it could not read the TV is not a guard */
                        if (!(freeKb > 0)) return end(new Error("could not read the free space on the TV (df said: " + (String(dfOut || "").replace(/\s+/g, " ").slice(0, 80) || "nothing") + "), so nothing was pushed"));
                        {
                            if (freeKb < needKb) {
                                return end(new Error("the TV has " + freeKb + " KB free where the package goes and the update needs " + needKb + " KB, so nothing was pushed"));
                            }
                        }
                    client.push(file, remote, function (e4) {
                        if (e4) return end(new Error("push: " + e4.message));
                        status("size");
                        var local = 0;
                        try { local = fs.statSync(file).size; } catch (eSZ) {}
                        client.exec("wc -c < " + remote + " 2>/dev/null || ls -l " + remote, function (eS, sizeOut) {
                            var mSZ = /(\d+)/.exec(String(sizeOut || ""));
                            if (eS || !mSZ) return end(new Error("could not read the package size on the TV (" + (eS ? eS.message : String(sizeOut || "").slice(0, 60)) + "), so the install was not started"));
                            if (local && parseInt(mSZ[1], 10) !== local) return end(new Error("the TV holds " + mSZ[1] + " bytes of the package, not " + local + ": the push was short, so the install was not started"));
                            status("install");
                            client.exec("0 vd_appinstall " + opts.appId + " " + remote, function (e5, out) {
                                var text = String(out || "");
                                log("vd_appinstall reply: " + text.replace(/\s+/g, " ").slice(0, 200));
                                /* the installer's channel died: it may have finished anyway, so ask the TV */
                                if (e5) return reconcile(man, text, e5);
                                var m = FAILED.exec(text);
                                if (m) {
                                    var code = String(m[1] || "").replace(/\s+/g, "");
                                    var why = m[2] ? String(m[2]).replace(/\s+/g, " ").trim() : "";
                                    if (/118,\s*-12|118012|-11|118011/.test(code + (m[2] || ""))) {
                                        return end(new Error("install: the TV refused the certificate (" + code + ")" + (why ? ": " + why : "") +
                                            ". A Tizen TV installs a package only when it is signed with the certificate this launcher was installed with; that is the check a substituted package fails, not the SHA-256."));
                                    }
                                    return end(new Error("install: the TV refused it (" + code + ")" + (why ? ": " + why : "")));
                                }
                                status("verify");
                                client.exec("0 vd_applist", function (e7, list) {
                                    var L = String(list || ""), lines = L.split(/\r?\n/), line = "", i;
                                    for (i = 0; i < lines.length; i++) {
                                        if (lines[i].indexOf(opts.appId) >= 0 || (man.packageId && lines[i].indexOf(man.packageId) >= 0)) { line = lines[i]; break; }
                                    }
                                    var vm = line ? /(\d+\.\d+\.\d+(?:\.\d+)?)/.exec(line) : null;
                                    if (!vm) {
                                        /* fail closed: a check that answers "fine" when it cannot read the TV is
                                           worse than no check, because this is what would catch a set that stopped
                                           enforcing the certificate */
                                        return end(new Error("the TV could not be read after the install, so it is unknown whether it installed: check the version on the TV before trying again (" + (L ? String(L).replace(/\s+/g, " ").slice(0, 80) : "no answer") + ")"));
                                    }
                                    if (vm[1] !== (opts.version || man.version)) {
                                        return end(new Error("the TV lists " + vm[1] + " after the install, not " + (opts.version || man.version) + ": treat this as not installed"));
                                    }
                                    /* the copy on the TV goes too: 28 MB per attempt left behind is the
                                       next failure, on a set that is short of space */
                                    client.exec("rm -f " + remote, function () {
                                        end(null, { version: opts.version || man.version, remote: remote, reply: text, confirmed: vm[1] });
                                    }, 30000);
                                });
                            }, 600000);   /* an install is allowed ten minutes of silence */
                        });
                    });
                });
            });
        });
        });
    }, 0, opts);
}

module.exports = { runOnce: runOnce, plan: plan, installedVersion: installedVersion, install: install, FAILED: FAILED, sha256File: sha256File, readManifest: readManifest, newer: newer };
