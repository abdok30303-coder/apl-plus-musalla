/* node tests/ezviz-gap-ui.test.js - v8.9.336: the gap and the merge window can never both apply
   (the smallest gap is 5 minutes, the longest merge window is 2), so the Settings screen must never
   show them as two independent rows. This checks the rule where it lives: the merge row is only
   built when the gap is "no gap", and when a gap is set the screen shows one line saying merging
   does not apply. It also pins the numbers the two sides agree on: 0..1800 s in the receiver, and
   the largest option on screen (30 minutes) being exactly that clamp. */
"use strict";
var fs = require("fs"), path = require("path");
var A = path.join(__dirname, "..", "app");
var st = fs.readFileSync(path.join(A, "js", "settings-tree.js"), "utf8");
var ez = fs.readFileSync(path.join(A, "js", "ezviz.js"), "utf8");
var svc = fs.readFileSync(path.join(A, "bridge", "service.js"), "utf8");
var ar = fs.readFileSync(path.join(A, "js", "lang-ar.js"), "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}

/* the merge row is inside the else branch of the gap test */
var gapTest = /\(parseInt\(sys\.pref\("ezvizGap"\), 10\) \|\| 0\) > 0/.exec(st);
check("the merge row is decided by the gap pref, not shown always", !!gapTest, gapTest ? "" : "no gap test around the merge row");
var at = st.indexOf('"ezvizCool"');
var before = st.slice(Math.max(0, at - 1200), at);
check("and the merge row sits in the branch where the gap is off", /\)\s*:\s*choice\(/.test(before), before.slice(-160));
check("with a gap on, one line says merging does not apply",
    st.indexOf("Gap is on - notification merging does not apply") > 0 && st.indexOf("الفاصل شغال — دمج الإشعارات مش بيتطبق") > 0);
check("and that line explains how to bring merging back", /No gap/.test(st) && /بدون فاصل/.test(st));

/* the numbers on both sides agree */
check("the gap row still offers 'no gap'", /\[0, APL\.lang === "ar" \? "بدون فاصل"/.test(st));
check("and its largest choice is 30 minutes", /\[30, APL\.lang === "ar" \? "٣٠ دقيقة"/.test(st));
check("the screen hands the receiver seconds, 30 minutes at most", /Math\.min\(30, m\) \* 60/.test(ez));
check("the receiver clamps the gap to 0..1800", /gap: Math\.min\(1800, Math\.max\(0, parseInt\(want\.gap, 10\) \|\| 0\)\)/.test(svc));
check("0 is a real answer, not an unset one, in the launcher", /isFinite\(v\) && v >= 0 \? v : d/.test(ez));
check("the Arabic line for the note exists", /Gap is on - notification merging does not apply/.test(ar));

console.log((fail ? "FAIL " : "ok ") + "ezviz-gap-ui: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
