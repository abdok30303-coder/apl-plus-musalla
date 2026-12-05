/* ============================================================
   cover-lock.js — v8.9.130: the PIN of the HDMI cover layer.

   The owner sets the PIN the first time the cover is turned on. It is never stored as typed: the entry is
   salted with a random value made on this screen and run through PBKDF2-HMAC-SHA256 (Web Crypto) when the
   webview has it, or through the built-in SHA-256 chain when it does not. Only the result is kept, in this
   app's own localStorage. Nothing goes to a server and nothing leaves the screen.

   Guessing is made slow and then stopped: five wrong tries start a wait (30 s, doubling, at most 15 min), and
   the wait is stored with the hash so closing the app does not clear it.

   A wiped hash is not an open cover. `apl.coverPin.set` is written the first time a code exists and is only
   removed by clear(); if the hash is gone and that mark is still there, the cover stays shut (fail safe) and
   the screen says the code is missing, because the honest answer is "reinstall", not "open".

   What this is: a lock that stops someone picking up the remote and uncovering the input. What it is not: a
   security boundary. A four-digit code is small, and anyone with root on the screen can read or replace this
   storage. Forgetting it is recovered by uninstalling the app: an uninstall clears this app's storage (an
   in-place update keeps it), and the launcher comes back with the cover off.
   ============================================================ */
(function (global) {
    "use strict";

    var KEY = "apl.coverPin";
    var MARK = "apl.coverPin.set";
    var ROUNDS_PBKDF2 = 20000;        // native PBKDF2: cheap once, expensive to guess
    var ROUNDS_JS = 600;              // the fallback chain, for a webview with no crypto.subtle
    var FREE_TRIES = 5;               // wrong tries before the first wait
    var WAIT_MS = 30000;              // first wait, doubling per wrong try after that
    var WAIT_MAX_MS = 15 * 60 * 1000;
    var unlocked = false;             // this session only

    /* --- SHA-256, for a webview without crypto.subtle --- */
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

    function hexToBytes(hex) {
        var out = new Uint8Array(hex.length / 2), i;
        for (i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
        return out;
    }
    function bytesToHex(buf) {
        var out = "", i;
        for (i = 0; i < buf.length; i++) out += ("0" + buf[i].toString(16)).slice(-2);
        return out;
    }
    function subtle() {
        try {
            if (global.crypto && global.crypto.subtle && global.crypto.subtle.importKey && global.TextEncoder) return global.crypto.subtle;
        } catch (e) {}
        return null;
    }

    /* The fallback: the same idea, in the page's own arithmetic. Slower per round, so fewer rounds. */
    function chain(pin, s, rounds) {
        var h = sha256(s + ":" + pin);
        for (var i = 0; i < rounds; i++) h = sha256(h + ":" + s);
        return h;
    }

    /* derive(pin, record) → Promise<hex>. Which one ran is recorded in the record, so a later build can still
       check an old code. */
    function derive(pin, rec) {
        var s = subtle();
        if (rec.alg === "pbkdf2" && s) {
            return s.importKey("raw", new global.TextEncoder().encode(String(pin)), { name: "PBKDF2" }, false, ["deriveBits"])
                .then(function (key) {
                    return s.deriveBits({ name: "PBKDF2", salt: hexToBytes(rec.s), iterations: rec.i || ROUNDS_PBKDF2, hash: "SHA-256" }, key, 256);
                })
                .then(function (bits) { return bytesToHex(new Uint8Array(bits)); })
                .catch(function () { return chain(pin, rec.s, ROUNDS_JS); });
        }
        return Promise.resolve(chain(pin, rec.s, rec.i || ROUNDS_JS));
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
    function write(o) {
        try { global.localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; }
    }
    function marked() {
        try { return global.localStorage.getItem(MARK) === "1"; } catch (e) { return false; }
    }

    function isSet() { return !!read(); }
    /* A code was set on this screen at some point, even if the hash is gone now. */
    function wasSet() { return marked(); }

    /* How long the screen is still refusing tries, in ms. */
    function waitMs() {
        var o = read();
        if (!o || !o.until) return 0;
        return Math.max(0, o.until - Date.now());
    }

    function set(pin) {
        var s = salt(), rec = { v: 2, alg: subtle() ? "pbkdf2" : "sha256", s: s, i: subtle() ? ROUNDS_PBKDF2 : ROUNDS_JS, fail: 0, until: 0 };
        return derive(pin, rec).then(function (h) {
            rec.h = h;
            if (!write(rec)) return false;
            try { global.localStorage.setItem(MARK, "1"); } catch (e) {}
            unlocked = true;
            return true;
        });
    }

    function verify(pin) {
        var o = read();
        if (!o) return Promise.resolve(false);
        if (o.until && Date.now() < o.until) return Promise.resolve(false);   // still waiting out wrong tries
        return derive(pin, o).then(function (h) {
            var ok = h === o.h;
            if (ok) {
                o.fail = 0; o.until = 0;
                write(o);
                unlocked = true;
                return true;
            }
            o.fail = (o.fail || 0) + 1;
            if (o.fail >= FREE_TRIES) {
                var over = o.fail - FREE_TRIES;                       // 0, 1, 2 … past the free tries
                o.until = Date.now() + Math.min(WAIT_MAX_MS, WAIT_MS * Math.pow(2, over));
            }
            write(o);
            return false;
        });
    }

    /* Forgetting the PIN: uninstall the app. This is here for the owner's own reset, not for a UI button. */
    function clear() {
        try { global.localStorage.removeItem(KEY); } catch (e) {}
        try { global.localStorage.removeItem(MARK); } catch (e2) {}
        unlocked = false;
    }

    global.APL = global.APL || {};
    global.APL.coverLock = {
        isSet: isSet, wasSet: wasSet, set: set, verify: verify, clear: clear,
        waitMs: waitMs,
        /* The lock is open for this session only when it was opened on purpose. A screen where a code was once
           set but the hash has gone is NOT open: fail safe, the cover stays shut. */
        unlocked: function () { return unlocked || (!isSet() && !wasSet()); },
        unlock: function () { unlocked = true; },
        lock: function () { unlocked = false; },
        _sha256: sha256, _chain: chain, _rounds: ROUNDS_JS, _roundsPbkdf2: ROUNDS_PBKDF2, _freeTries: FREE_TRIES
    };
})(window);
