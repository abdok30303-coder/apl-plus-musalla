/* ============================================================
   inflate.js — raw DEFLATE (RFC 1951) decompression, no dependency.

   data/riyad/riyad.json ships as one base64 deflate stream: 1.0 MB instead of 3.7 MB of plain JSON. This is the
   decompressor for it. It is a plain decoder: stored, fixed-Huffman and dynamic-Huffman blocks, one 10-bit fast
   table per Huffman tree with a bit-at-a-time fallback for the rare long codes.

     APL.inflate.raw(bytes)   Uint8Array of a raw deflate stream -> the bytes it holds
     APL.inflate.text(bytes)  the same, decoded as UTF-8 (falls back to a manual decoder where TextDecoder is absent)
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};

    var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    var LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    var DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    var DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    var CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    var FAST = 10, FASTSZ = 1 << FAST, FASTMASK = FASTSZ - 1;

    function Tree() {
        this.count = new Int32Array(16);
        this.symbol = new Int32Array(288);
        this.fast = new Int32Array(FASTSZ);      /* (len << 16) | symbol, or -1 for a code longer than FAST bits */
    }
    function revbits(code, len) { var r = 0; for (var i = 0; i < len; i++) { r = (r << 1) | (code & 1); code >>>= 1; } return r; }

    /* canonical Huffman from code lengths; returns 0 when complete, a negative count when over-subscribed */
    function build(t, lengths, off, n) {
        var i, len, left, offs = new Int32Array(16), pos, first = 0;
        for (i = 0; i < 16; i++) t.count[i] = 0;
        for (i = 0; i < n; i++) t.count[lengths[off + i]]++;
        for (i = 0; i < FASTSZ; i++) t.fast[i] = -1;
        if (t.count[0] === n) return 0;                       /* no codes at all */
        left = 1;
        for (i = 1; i < 16; i++) { left <<= 1; left -= t.count[i]; if (left < 0) return left; }
        offs[1] = 0;
        for (i = 1; i < 15; i++) offs[i + 1] = offs[i] + t.count[i];
        pos = new Int32Array(offs);
        for (i = 0; i < n; i++) if (lengths[off + i]) t.symbol[pos[lengths[off + i]]++] = i;
        /* one fast table entry per code of up to FAST bits, so the common case is a single lookup */
        for (len = 1; len < 16; len++) {
            if (len > 1) first = (first + t.count[len - 1]) << 1;
            if (len > FAST) break;
            for (i = 0; i < t.count[len]; i++) {
                var sym = t.symbol[offs[len] + i], rev = revbits(first + i, len), step = 1 << len;
                for (var j = rev; j < FASTSZ; j += step) t.fast[j] = (len << 16) | sym;
            }
        }
        return left;
    }

    function Reader(b) { this.b = b; this.pos = 0; this.len = b.length; this.buf = 0; this.cnt = 0; }
    Reader.prototype.need = function (n) {
        while (this.cnt < n) {
            /* a cut-off stream must stop here, not be read as an endless run of zero bits */
            if (this.pos > this.len + 8) throw new Error("inflate: unexpected end of stream");
            var v = this.pos < this.len ? this.b[this.pos] : 0;
            this.pos++;
            this.buf |= v << this.cnt;
            this.cnt += 8;
        }
    };
    Reader.prototype.bits = function (n) {
        if (n === 0) return 0;
        this.need(n);
        var v = this.buf & ((1 << n) - 1);
        this.buf >>>= n; this.cnt -= n;
        return v;
    };
    Reader.prototype.sym = function (t) {
        this.need(FAST);
        var e = t.fast[this.buf & FASTMASK];
        if (e >= 0) { var l = e >>> 16; this.buf >>>= l; this.cnt -= l; return e & 0xffff; }
        var code = 0, first = 0, index = 0, len, count;
        for (len = 1; len < 16; len++) {
            code |= this.bits(1);
            count = t.count[len];
            if (code - first < count) return t.symbol[index + (code - first)];
            index += count; first += count; first <<= 1; code <<= 1;
        }
        throw new Error("inflate: bad code");
    };

    var fixedL = null, fixedD = null;
    function fixedTrees() {
        if (fixedL) return;
        var i, l = new Uint8Array(288);
        for (i = 0; i < 144; i++) l[i] = 8;
        for (; i < 256; i++) l[i] = 9;
        for (; i < 280; i++) l[i] = 7;
        for (; i < 288; i++) l[i] = 8;
        fixedL = new Tree(); build(fixedL, l, 0, 288);
        var d = new Uint8Array(30);
        for (i = 0; i < 30; i++) d[i] = 5;
        fixedD = new Tree(); build(fixedD, d, 0, 30);
    }

    var MAXOUT = 64 * 1024 * 1024;              /* a guard, not a limit the book comes near: 4 MB of JSON */

    function raw(src) {
        var out = new Uint8Array(Math.max(1024, src.length * 6)), op = 0, r = new Reader(src), last, type, i;
        function grow(need) {
            if (op + need > MAXOUT) throw new Error("inflate: output too large");
            if (op + need <= out.length) return;
            var n = out.length * 2;
            while (n < op + need) n *= 2;
            var b = new Uint8Array(n); b.set(out.subarray(0, op)); out = b;
        }
        for (;;) {
            last = r.bits(1); type = r.bits(2);
            if (type === 0) {                       /* stored: pad to the byte boundary, then a raw copy */
                var pad = r.cnt % 8;                          /* skip the rest of the current byte */
                if (pad) r.bits(pad);
                var len = r.bits(16), nlen = r.bits(16);
                if (((len ^ 0xFFFF) & 0xFFFF) !== nlen) throw new Error("inflate: stored length mismatch");
                grow(len);
                if (r.cnt) { for (i = 0; i < len; i++) out[op++] = r.bits(8); }
                else { out.set(r.b.subarray(r.pos, r.pos + len), op); op += len; r.pos += len; }
                if (last) break;
                continue;
            }
            if (type === 3) throw new Error("inflate: bad block type");
            var lt, dt;
            if (type === 1) { fixedTrees(); lt = fixedL; dt = fixedD; }
            else {
                var nlen = r.bits(5) + 257, ndist = r.bits(5) + 1, ncode = r.bits(4) + 4;
                var cl = new Uint8Array(19);
                for (i = 0; i < ncode; i++) cl[CLORDER[i]] = r.bits(3);
                var ct = new Tree();
                if (build(ct, cl, 0, 19) < 0) throw new Error("inflate: bad code lengths");
                var lengths = new Uint8Array(nlen + ndist), k = 0;
                while (k < nlen + ndist) {
                    var s = r.sym(ct);
                    if (s < 16) lengths[k++] = s;
                    else if (s === 16) {
                        if (!k) throw new Error("inflate: repeat with no previous");
                        var prev = lengths[k - 1], rep = 3 + r.bits(2);
                        while (rep-- && k < nlen + ndist) lengths[k++] = prev;
                    } else if (s === 17) {
                        var r2 = 3 + r.bits(3);
                        while (r2-- && k < nlen + ndist) lengths[k++] = 0;
                    } else {
                        var r3 = 11 + r.bits(7);
                        while (r3-- && k < nlen + ndist) lengths[k++] = 0;
                    }
                }
                lt = new Tree(); dt = new Tree();
                if (build(lt, lengths, 0, nlen) < 0) throw new Error("inflate: bad literal tree");
                if (build(dt, lengths, nlen, ndist) < 0) throw new Error("inflate: bad distance tree");
            }
            for (;;) {
                var sym = r.sym(lt);
                if (sym < 256) { grow(1); out[op++] = sym; }
                else if (sym === 256) break;
                else {
                    sym -= 257;
                    if (sym >= 29) throw new Error("inflate: bad length");
                    var len = LBASE[sym] + r.bits(LEXT[sym]);
                    var ds = r.sym(dt);
                    if (ds >= 30) throw new Error("inflate: bad distance");
                    var dist = DBASE[ds] + r.bits(DEXT[ds]);
                    if (dist > op) throw new Error("inflate: distance too far back");
                    grow(len);
                    for (i = 0; i < len; i++) { out[op] = out[op - dist]; op++; }
                }
            }
            if (last) break;
        }
        return out.subarray(0, op);
    }

    function text(bytes) {
        if (global.TextDecoder) return new TextDecoder("utf-8").decode(bytes);
        var s = "", i = 0, c, n = bytes.length;
        while (i < n) {
            c = bytes[i++];
            if (c < 128) s += String.fromCharCode(c);
            else if (c < 224) s += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
            else if (c < 240) s += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
            else {
                var cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
                cp -= 0x10000;
                s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023));
            }
        }
        return s;
    }

    APL.inflate = { raw: raw, text: text };
})(typeof window !== "undefined" ? window : globalThis);
