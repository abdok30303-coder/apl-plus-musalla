/* node tests/picture-copy-read.test.js - v8.9.350: the proof line after a card is posted, branch by branch.
   The line used to claim the viewer had opened the picture, which cannot be known. The decision now lives
   in one function (marked #picture-copy-begin in app/bridge/service.js) and every branch is exercised here:
     inline mode                          -> n/a
     a card with no picture               -> unknown, and no file is touched
     the copy the card named is missing   -> unknown
     the copy was replaced by another card -> unknown
     a copy that is this card's, unread    -> not yet, with both times
     a copy that is this card's and was read -> yes, with both times
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var a = SRC.indexOf("/* #picture-copy-begin */"), b = SRC.indexOf("/* #picture-copy-end */");
assert.ok(a > 0 && b > a, "the block is where the test expects it");
var BLOCK = SRC.slice(a, b);

var ctx = { Math: Math };
vm.runInNewContext(BLOCK + "\n;this.pictureCopyLine = pictureCopyLine;", ctx);
var line = ctx.pictureCopyLine;

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function stat(p) {
    var table = stat.table || {};
    if (!Object.prototype.hasOwnProperty.call(table, p)) throw new Error("ENOENT: " + p);
    return table[p];
}
stat.table = {};

var copy = "/tmp/apl-ez-icon.jpg";
var base = { mtimeMs: 1000, size: 500 };

/* 1. inline: no copy is involved at all */
var l1 = line("inline", copy, base, stat);
check("inline mode says n/a", /^picture copy read: n\/a/.test(l1), l1);

/* 2. a card with no picture: unknown, and the stat function is never called */
var called = 0;
var l2 = line("path", "", null, function () { called++; return { atimeMs: 1, mtimeMs: 1, size: 1, mode: 33188 }; });
check("a card with no picture says unknown", /^picture copy read: unknown \(this card has no picture\)/.test(l2), l2);
check("and no file is looked at", called === 0, called);

/* 2b. the card had a picture and the copy could not be made - a different reason, said differently */
var l2b = line("path", "", null, stat, "/tmp/src/cam.jpg");
check("a copy that could not be made says so, and names the source", /^picture copy read: unknown \(the card's picture was not copied: .*cam\.jpg\)/.test(l2b), l2b);
var l2c = line("path", "", null, stat);
check("no picture at all is its own reason", /^picture copy read: unknown \(this card has no picture\)/.test(l2c), l2c);

/* 2d. inline mode with a copy that failed: the card has no picture, so it is NOT n/a */
var l2d = line("inline", "", null, stat, "/tmp/src/cam.jpg");
check("inline with a lost copy says unknown, not n/a", /^picture copy read: unknown \(the card's picture was not copied/.test(l2d), l2d);
var l2e = line("inline", "/tmp/apl-ez-icon.jpg", base, stat);
check("inline with a copy in hand still says n/a", /^picture copy read: n\/a/.test(l2e), l2e);

/* 3. the copy the card named is not there */
stat.table = {};
var l3 = line("path", copy, base, stat);
check("a missing copy says unknown", /^picture copy read: unknown \(.*is not there\)/.test(l3), l3);

/* 4. the copy was replaced by another card */
stat.table = {};
stat.table[copy] = { atimeMs: 0, mtimeMs: 2000, size: 900, mode: 33188 };
var l4 = line("path", copy, base, stat);
check("a copy changed after this card says unknown", /^picture copy read: unknown \(.*changed after this card\)/.test(l4), l4);

/* 5. this card's copy, nothing has read it yet */
stat.table = {};
stat.table[copy] = { atimeMs: 1000, mtimeMs: 1000, size: 500, mode: 33188 };
var l5 = line("path", copy, base, stat);
check("an unread copy says not yet", /^picture copy read: not yet/.test(l5), l5);
check("and it prints both times and the mode", /atime=1000/.test(l5) && /mtime=1000/.test(l5) && /mode=644/.test(l5), l5);

/* 6. this card's copy, read after it was written */
stat.table = {};
stat.table[copy] = { atimeMs: 5000, mtimeMs: 1000, size: 500, mode: 33188 };
var l6 = line("path", copy, base, stat);
check("a copy read after it was written says yes", /^picture copy read: yes/.test(l6), l6);
check("with both times printed", /atime=5000/.test(l6) && /mtime=1000/.test(l6), l6);

/* 7. times unreadable: still unknown, never a guess */
stat.table = {};
stat.table[copy] = { atimeMs: 0, mtimeMs: 0, size: 500, mode: 33188 };
var l7 = line("path", copy, { mtimeMs: 0, size: 500 }, stat);   /* a filesystem that reports no times */
check("unreadable times say unknown", /^picture copy read: unknown \(times unreadable/.test(l7), l7);

/* 8. the name itself: never a claim about the viewer */
check("the line never says the viewer opened it", SRC.indexOf("opened by the viewer") < 0);

console.log((fail ? "FAIL " : "ok ") + "picture-copy-read: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
