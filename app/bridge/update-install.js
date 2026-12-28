/*
 * update-install.js - the launcher updating itself through the TV's own installer.
 *
 * The chain, in order (his decision, 28 Dec): root/Vetro first, then this, then the TV-Store hand-off.
 * This is the second rung: with no root, the launcher downloads the release package itself, checks it
 * against the published .sha256, pushes it to the TV's own sdbd on 127.0.0.1:26101 and asks the TV to
 * install it with vd_appinstall. No computer, no USB drive, no root.
 *
 * Two things it does NOT do, on purpose:
 *   - it never signs anything: the package must already carry the author certificate this launcher was
 *     installed with, or the TV answers install failed[118,-12] and nothing is replaced;
 *   - it never installs a file it could not hash to the published value, and the download is allowed to
 *     skip the TLS check because a TV's certificate store is older than the CAs GitHub uses today
 *     (TV-Store says the same). The SHA-256 is the check that matters here, and it is mandatory.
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

/* download to a file, cb(err, bytes). TLS is not verified: see the header. */
function download(url, file, cb) {
    var mod = /^http:\/\//i.test(url) ? http : https, req, out, size = 0, done = false;
    function finish(err, bytes) { if (done) return; done = true; if (err) { try { out && out.destroy(); } catch (e) {} } cb(err, bytes); }
    try { out = fs.createWriteStream(file); } catch (e) { return cb(e); }
    try {
        req = mod.get(url, { rejectUnauthorized: false, headers: { "User-Agent": "SalahLauncher-updater" } }, function (res) {
            if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 307 || res.statusCode === 308) {
                res.resume();
                var next = res.headers.location;
                try { out.destroy(); } catch (e) {}
                try { fs.unlinkSync(file); } catch (e2) {}
                if (!next) return finish(new Error("the download was redirected with no address"));
                return download(next, file, cb);
            }
            if (res.statusCode !== 200) { res.resume(); return finish(new Error("HTTP " + res.statusCode)); }
            res.on("data", function (d) { size += d.length; });
            res.pipe(out);
            out.on("finish", function () { finish(null, size); });
            res.on("error", function (e) { finish(e); });
        });
        req.on("error", function (e) { finish(e); });
        req.setTimeout(120000, function () { try { req.abort(); } catch (e) {} finish(new Error("the download timed out")); });
    } catch (e) { finish(e); }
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

    if (!/^[0-9a-f]{64}$/.test(want)) return cb(new Error("no SHA-256 for the package, so nothing was installed"));
    if (!opts.appId) return cb(new Error("no application id to install"));

    try { fs.mkdirSync(dir); } catch (e) {}
    status("download");
    download(opts.url, file, function (err, bytes) {
        if (err) return cb(new Error("download: " + err.message));
        log("downloaded " + bytes + " bytes to " + file);
        status("check");
        sha256File(file, function (e2, got) {
            if (e2) return cb(new Error("check: " + e2.message));
            if (got !== want) return cb(new Error("check: the file does not match its SHA-256 (" + got.slice(0, 12) + "…)"));
            status("push");
            var client = new SDB.Client(opts.sdbHost || "127.0.0.1", opts.sdbPort || 26101);
            if (opts.trace) client.trace = opts.trace;
            client.connect(function (e3) {
                if (e3) return cb(new Error("sdb: " + e3.message));
                client.push(file, remote, function (e4) {
                    if (e4) { client.close(); return cb(new Error("push: " + e4.message)); }
                    status("install");
                    client.exec("0 vd_appinstall " + opts.appId + " " + remote, function (e5, out) {
                        client.close();
                        try { fs.unlinkSync(file); } catch (e6) {}
                        var text = String(out || "");
                        log("vd_appinstall reply: " + text.replace(/\s+/g, " ").slice(0, 200));
                        if (e5) return cb(new Error("install: " + e5.message));
                        var m = FAILED.exec(text);
                        if (m) {
                            var code = String(m[1] || "").replace(/\s+/g, "");
                            var why = m[2] ? String(m[2]).replace(/\s+/g, " ").trim() : "";
                            if (/118,\s*-12|118012|-11|118011/.test(code + (m[2] || ""))) {
                                return cb(new Error("install: the TV refused the certificate (" + code + ")" + (why ? ": " + why : "") +
                                    ". The package must be signed with the certificate this launcher was installed with."));
                            }
                            return cb(new Error("install: the TV refused it (" + code + ")" + (why ? ": " + why : "")));
                        }
                        cb(null, { version: opts.version || "", remote: remote, reply: text });
                    });
                });
            });
        });
    });
}

module.exports = { install: install, FAILED: FAILED, sha256File: sha256File };
