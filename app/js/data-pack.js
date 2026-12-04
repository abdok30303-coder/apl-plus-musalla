/* ============================================================
   data-pack.js — the compact form of the shipped data files (v8.9.119).

   data/riyad/riyad.json holds 1896 hadiths. Written as objects with long keys it was 3.6 MB, and a TV reads the
   whole file into memory to show one hadith. It is now stored as one array per hadith, in the order named by the
   file's own "f" header, with the repeated strings (the باب line, the commentary source) kept once in a table and
   pointed at by index. Nothing is lost: this file turns it back into the objects the pages already read.

     APL.packData.riyad(d)   the parsed file in ({"v":3,"enc":"dfl","d":"<base64>"}), the same file with
                             d.hadiths[] as objects out
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};

    /* base64 -> bytes. atob is there on the TV; the loop is the fallback for a browser that has none. */
    var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    function bytes(s) {
        if (global.atob) {
            var t = global.atob(s), out = new Uint8Array(t.length), i;
            for (i = 0; i < t.length; i++) out[i] = t.charCodeAt(i);
            return out;
        }
        var n = s.length, k = 0, j, buf = 0, bits = 0, res = new Uint8Array((n * 3) >> 2);
        for (j = 0; j < n; j++) {
            var v = B64.indexOf(s.charAt(j));
            if (v < 0) continue;                     /* "=" padding and line breaks */
            buf = (buf << 6) | v; bits += 6;
            if (bits >= 8) { bits -= 8; res[k++] = (buf >> bits) & 255; }
        }
        return res.subarray(0, k);
    }

    /* the shipped file is one deflate stream: {"v":3,"enc":"dfl","d":"<base64>"} */
    function unpack(d) {
        if (!d || typeof d.d !== "string" || !APL.inflate) return d;
        try { return JSON.parse(APL.inflate.text(APL.inflate.raw(bytes(d.d)))); }
        catch (e) { return null; }
    }

    function riyad(raw) {
        var d = unpack(raw);
        if (!d || !Array.isArray(d.hadiths) || !d.hadiths.length) return d;
        if (!Array.isArray(d.hadiths[0])) return d;                 /* already objects: leave it alone */
        var f = d.f || [], bab = d.bab || [], msrc = d.msrc || [], rows = d.hadiths, out = [];
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], o = {}, j, k, v;
            for (j = 0; j < f.length; j++) {
                k = f[j]; v = r[j];
                if (k === "bab") v = bab[v] || "";
                else if (k === "meaningSrc") v = msrc[v] || "";
                if (v !== undefined && v !== null && v !== "") o[k] = v;
            }
            out.push(o);
        }
        d.hadiths = out;
        return d;
    }

    APL.packData = { riyad: riyad, unpack: unpack, bytes: bytes };
})(window);
