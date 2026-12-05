/* ============================================================
   cover-lock.js — v8.9.130: the PIN of the HDMI cover layer.

   The owner sets the PIN the first time the cover is turned on. It is never stored as typed: the
   entry is salted with a random value made on this screen and hashed, and only that is kept, in
   this app's own localStorage. Nothing goes to a server and nothing leaves the screen.

   What this is: a lock that stops someone picking up the remote and uncovering the input. What it
   is not: a security boundary. The PIN is 4 digits, so it is meant to be slow to guess by hand,
   not impossible to break, and anyone with root on the screen can read or replace this storage.
   Forgetting it is recovered by uninstalling the app: an uninstall clears this app's storage (an
   in-place update keeps it), and the launcher comes back with the cover off.
   ============================================================ */
(function (global) {
    "use strict";

    var KEY = "apl.coverPin";
    var ROUNDS = 600;                 // a 4-digit PIN is small; the rounds make guessing by hand slow
    var unlocked = false;             // this session only

    /* --- SHA-256 (small, self-contained: crypto.subtle is not there on every build of this webview) --- */
    var K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    function ror(x, n) { return (x >>> n) | (x << (32 - n)); }
    function sha256(str) {
        var bytes = [], i, j;
        for (i = 0; i < str.length; i++) {
            var c = str.charCodeAt(i);
            if (c < 0x80) bytes.push(c);
            else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
            else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        }
        var bitLen = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        bytes.push(0, 0, 0, 0, (bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255);

        var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        var w = new Array(64);
        for (var off = 0; off < bytes.length; off += 64) {
            for (i = 0; i < 16; i++) {
                j = off + i * 4;
                w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
            }
            for (i = 16; i < 64; i++) {
                var s0 = (ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
                var s1 = (ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }
            var a = H[0], b = H[1], c2 = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
            for (i = 0; i < 64; i++) {
                var S1 = (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) >>> 0;
                var ch = ((e & f) ^ (~e & g)) >>> 0;
                var t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
                var S0 = (ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) >>> 0;
                var maj = ((a & b) ^ (a & c2) ^ (b & c2)) >>> 0;
                var t2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + t1) >>> 0;
                d = c2; c2 = b; b = a; a = (t1 + t2) >>> 0;
            }
            H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c2) >>> 0; H[3] = (H[3] + d) >>> 0;
            H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
        }
        var out = "";
        for (i = 0; i < 8; i++) out += ("0000000" + H[i].toString(16)).slice(-8);
        return out;
    }

    function salt() {
        var s = "", i, r;
        try {
            var buf = new Uint8Array(16);
            global.crypto.getRandomValues(buf);
            for (i = 0; i < buf.length; i++) s += ("0" + buf[i].toString(16)).slice(-2);
            return s;
        } catch (e) {}
        for (i = 0; i < 32; i++) { r = Math.floor(Math.random() * 16); s += r.toString(16); }
        return s;
    }
    /* The stored value never contains the PIN. Each round folds the previous digest in, so guessing is a
       deliberate, slow, one-at-a-time job rather than a table lookup. */
    function digest(pin, s, rounds) {
        var h = sha256(s + ":" + pin);
        for (var i = 0; i < rounds; i++) h = sha256(h + ":" + s);
        return h;
    }

    function read() {
        try {
            var raw = global.localStorage.getItem(KEY);
            if (!raw) return null;
            var o = JSON.parse(raw);
            if (!o || !o.s || !o.h) return null;
            return o;
        } catch (e) { return null; }
    }
    function isSet() { return !!read(); }
    function set(pin) {
        var s = salt(), o = { v: 1, s: s, h: digest(String(pin), s, ROUNDS), i: ROUNDS };
        try { global.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { return false; }
        unlocked = true;
        return true;
    }
    function verify(pin) {
        var o = read();
        if (!o) return false;
        var ok = digest(String(pin), o.s, o.i || ROUNDS) === o.h;
        if (ok) unlocked = true;
        return ok;
    }
    /* Forgetting the PIN: uninstall the app. This is here for the owner's own reset, not for a UI button. */
    function clear() {
        try { global.localStorage.removeItem(KEY); } catch (e) {}
        unlocked = false;
    }

    global.APL = global.APL || {};
    global.APL.coverLock = {
        isSet: isSet, set: set, verify: verify, clear: clear,
        unlocked: function () { return unlocked || !isSet(); },
        unlock: function () { unlocked = true; },
        lock: function () { unlocked = false; },
        _sha256: sha256, _digest: digest, _rounds: ROUNDS
    };
})(window);
