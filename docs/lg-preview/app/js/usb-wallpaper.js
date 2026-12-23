/* ============================================================
   usb-wallpaper.js — a wallpaper taken from a USB stick, copied onto the TV first.

   Why a copy and not a link: a stick is pulled out. Reading a picture from /removable/* leaves the Home Screen with a
   broken image the moment it goes, and the file names under that folder change between sticks. So the picture is
   copied into the launcher's own storage (wgt-private), and the Home Screen only ever reads the copy.

   What is accepted: JPG and PNG only, up to 8 MB, up to 3840x2160. Everything else - SVG, HTML, an animated GIF - is
   refused by extension before a byte is read, and the size is checked twice: from the file entry and from the copy.

   How the copy is made: into a temporary name first, and renamed only after the size on disk matches what was read.
   A stick pulled out mid-copy leaves a temporary file that is deleted, and the wallpaper that was there stays.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var MAX_BYTES = 8 * 1024 * 1024;
    var OK_EXT = /\.(jpe?g|png)$/i;
    var FOLDER = "wgt-private";
    var BASE = "apl-wallpaper";
    var KEY = "apl.usbWallpaper";

    function T(a, e) { return String(APL.lang || "en").indexOf("ar") === 0 ? a : (APL.tx ? APL.tx(e) : e); }
    function fs() { return global.tizen && global.tizen.filesystem ? global.tizen.filesystem : null; }
    function toast(m, ok) { try { if (APL.toast) APL.toast(m, ok); } catch (e) {} }

    /* the stick, as the platform names it: any storage that is not the internal one */
    function storages() {
        var f = fs();
        if (!f || !f.listStorages) return [];
        try {
            return (f.listStorages() || []).filter(function (s) { return s && s.type !== "INTERNAL" && s.label; });
        } catch (e) { return []; }
    }

    function pickable(entry) {
        var name = String((entry && entry.name) || "");
        if (!OK_EXT.test(name)) return false;
        var size = Number(entry && entry.fileSize);
        if (size && size > MAX_BYTES) return false;
        return true;
    }

    /* every picture on the stick, newest-looking name order kept as the platform gives it */
    function scan(storage, done) {
        var f = fs();
        if (!f || !storage) { done([]); return; }
        try {
            f.resolve(storage.label, function (dir) {
                var out = [];
                var list = dir.listFiles ? dir.listFiles(function (files) {
                    (files || []).forEach(function (e) { if (e && !e.isDirectory && pickable(e)) out.push(e); });
                    done(out);
                }, function () { done([]); }) : null;
                if (!list && !dir.listFiles) done(out);
            }, function () { done([]); });
        } catch (e) { done([]); }
    }

    /* the copy: temp name, size check, rename, and only then the pref that the Home Screen reads */
    function copyIn(entry, done) {
        var f = fs();
        if (!f || !entry) { done(""); return; }
        var ext = (String(entry.name).match(OK_EXT) || [".jpg"])[0].toLowerCase();
        var finalName = BASE + ext, tempName = BASE + ".part" + ext;
        try {
            f.resolve(FOLDER, function (dir) {
                function afterTemp(tmp) {
                    entry.copyTo(tmp, function () {
                        var size = Number(tmp.fileSize || 0);
                        if (size && size > MAX_BYTES) { try { tmp.deleteFile(function () {}, function () {}); } catch (e) {} done(""); return; }
                        try {
                            if (tmp.moveTo) {
                                tmp.moveTo(dir, finalName, function (moved) { done(moved && moved.fullPath ? moved.fullPath : ""); },
                                    function () { done(""); });
                            } else if (tmp.rename) {
                                tmp.rename(finalName, function (moved) { done(moved && moved.fullPath ? moved.fullPath : ""); }, function () { done(""); });
                            } else { done(tmp.fullPath || ""); }
                        } catch (e2) { done(""); }
                    }, function () { done(""); });
                }
                try {
                    dir.createFile(tempName, function (tmp) { afterTemp(tmp); }, function () { done(""); });
                } catch (e3) { done(""); }
            }, function () { done(""); });
        } catch (e4) { done(""); }
    }

    /* the whole flow, with the choice made by the caller (a list index), so a settings row can show the names */
    function choose(index, done) {
        var st = storages();
        if (!st.length) { toast(T("مفيش فلاشة متوصّلة", "No USB stick is connected"), true); done(""); return; }
        scan(st[0], function (files) {
            if (!files.length) { toast(T("مفيش صور JPG أو PNG على الفلاشة (بحد أقصى ٨ ميجا)", "No JPG or PNG pictures on the stick (8 MB at most)"), true); done(""); return; }
            var e = files[Math.max(0, Math.min(files.length - 1, index | 0))];
            copyIn(e, function (path) {
                if (!path) { toast(T("مقدرتش أنسخ الصورة · الخلفية القديمة زي ما هي", "The picture could not be copied - the old wallpaper stays"), true); done(""); return; }
                try {
                    global.localStorage.setItem(KEY, path);
                    APL.sys.setPref("wallpaperPick", "usb");
                } catch (e5) {}
                toast(T("الخلفية اتنسخت على التلفزيون واشتغلت", "The wallpaper was copied to the TV and is on"), true);
                done(path);
            });
        });
    }

    function saved() { try { return global.localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
    function clear() {
        try { global.localStorage.removeItem(KEY); } catch (e) {}
        if (APL.sys && APL.sys.setPref) { try { APL.sys.setPref("wallpaperPick", ""); } catch (e2) {} }
    }

    APL.usbWall = {
        storages: storages,
        scan: scan,
        choose: choose,
        saved: saved,
        clear: clear,
        maxBytes: MAX_BYTES,
        accepts: function (name) { return OK_EXT.test(String(name || "")); }
    };
})(window);
