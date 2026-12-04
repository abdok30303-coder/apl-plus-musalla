/* v8.9.x (audit B26): a stream that cannot play must say so on the prayer page, in Arabic.
   radio.js keeps retrying with back-off and only writes English diagnostics into state().why;
   the page used to drop them, so a dead station looked exactly like a stopped one.
   The two real functions are lifted from app/js/prayer-page.js and run against stub states. */
var fs = require("fs"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-page.js"), "utf8");
function grab(name) {
    var i = src.indexOf("function " + name + "(");
    if (i < 0) throw new Error("not found: " + name);
    var depth = 0, j = src.indexOf("{", i);
    for (var k = j; k < src.length; k++) {
        if (src[k] === "{") depth++;
        else if (src[k] === "}") { depth--; if (!depth) return src.slice(i, k + 1); }
    }
    throw new Error("unbalanced: " + name);
}
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

function boot(state, lang) {
    var APL = {
        lang: lang || "ar",
        t: function (x) { return x; },
        digits: function (x) { return String(x); },
        radio: { state: function () { return state; } }
    };
    var body = grab("radioWhyAr") + "\n" + grab("radioState") + "\nreturn { radioState: radioState, radioWhyAr: radioWhyAr };";
    var f = new Function("APL", body);
    return f(APL);
}

/* 1. a retrying stream: Arabic, with the wait from the English diagnostic */
var m1 = boot({ playing: false, starting: false, why: "Reconnecting in 8s\u2026 (AVPlay PLAYER_ERROR: -5)" });
var r1 = m1.radioState();
ok(r1.failed === true, "a stream that is down and not starting counts as failed");
ok(r1.note.indexOf("\u062a\u0639\u0630\u0651\u0631 \u0627\u0644\u062a\u0634\u063a\u064a\u0644") === 0, "the note opens with the Arabic failure line (got: " + r1.note + ")");
ok(r1.note.indexOf("8 \u062b\u0648\u0627\u0646\u064a") > 0, "the retry wait is carried into the Arabic line (got: " + r1.note + ")");
ok(r1.note.indexOf("AVPlay") < 0 && r1.note.indexOf("Reconnecting") < 0, "no raw English diagnostic is shown to the reader");

/* 2. a failure with no retry countdown: still an Arabic line, no English leak */
var r2 = boot({ playing: false, starting: false, why: "AVPlay PLAYER_ERROR: -5" }).radioState();
ok(r2.failed === true && r2.note.indexOf("AVPlay") < 0, "a failure without a countdown shows the Arabic line only (got: " + r2.note + ")");

/* 3. playing with a stale why: never reported as failed */
var r3 = boot({ playing: true, starting: false, mode: "launcher", why: "old error" }).radioState();
ok(r3.failed === false, "a playing stream is not reported as failed even with an old why");
ok(r3.note.indexOf("\u062a\u0639\u0630\u0651\u0631") < 0, "and its note is the normal playing line (got: " + r3.note + ")");

/* 4. starting is not a failure either */
var r4 = boot({ playing: false, starting: true, why: "AVPlay preparing\u2026 (1/3)" }).radioState();
ok(r4.failed === false, "a stream that is still preparing is not reported as failed");

/* 5. English UI keeps the original diagnostic */
var r5 = boot({ playing: false, starting: false, why: "Reconnecting in 8s\u2026 (AVPlay PLAYER_ERROR: -5)" }, "en").radioState();
ok(r5.failed === true && r5.note === "Reconnecting in 8s\u2026 (AVPlay PLAYER_ERROR: -5)", "the English UI still shows the original text (got: " + r5.note + ")");

/* 6. stopped with no reason: the ordinary idle note, no failure */
var r6 = boot({ playing: false, starting: false, why: "" }).radioState();
ok(r6.failed === false && r6.note.indexOf("\u062a\u0639\u0630\u0651\u0631") < 0, "a plain stop is not a failure (got: " + r6.note + ")");

console.log(fails ? ("FAILED " + fails) : "PASS: radio failure line");
process.exit(fails ? 1 : 0);
