/* node tests/hdmi-game-ui.test.js - v8.9.342: the four review findings on 8.9.341, pinned where they
   live in the code:
     1. the tint class goes ON when an input opens (it hides .sky/.bgblur) and comes off only when the
        launcher is in front again - the previous call had it the other way round;
     2. every Game Mode failure reaches the recorder: a refusal thrown inside the success path, a
        transport failure, and game.get() itself;
     3. the camera switch shows the value it really has (on when the pref is absent), so the first
        press turns it off;
     4. the failure record names the input it was for and survives a reload. */
"use strict";
var fs = require("fs"), path = require("path");
var A = path.join(__dirname, "..", "app", "js");
var sys = fs.readFileSync(path.join(A, "system.js"), "utf8");
var st = fs.readFileSync(path.join(A, "settings-tree.js"), "utf8");
var se = fs.readFileSync(path.join(A, "settings.js"), "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}

/* 1. the tint */
var sw = sys.slice(sys.indexOf("function switchSource"), sys.indexOf("/* Apps running right now"));
check("the tint class is added after a successful switch, never removed there",
    /* v8.9.343: added on success every time - the "input is not in front" check used to block it
       at the exact moment of success; the 3 s recheck is what takes it off. */
    /overInputClass\(true\);\s*\n\s*setTimeout\(overInputRecheck, 3000\);/.test(sw) &&
    sw.indexOf("inFrontNow") < 0 &&
    sw.indexOf("overInputClass(false)") < 0,
    (sw.match(/overInputClass\((true|false)\)/g) || []).join(","));
check("and it is still the visibility handler that removes it when the launcher is back",
    /if \(got && !inFrontNow\(\)\) \{ overInputClass\(true\);/.test(sys) &&
    /function overInputRecheck\(\) \{ if \(inFrontNow\(\)\) overInputClass\(false\); \}/.test(sys));

/* 2. every Game Mode failure is recorded */
/* v8.9.349: "the page went away" is not "this input opened" - it must not paint the tint or write Game Mode */
check("a page that merely went away is assumed, not confirmed",
    /return "assumed";/.test(sys) && /return true; \}/.test(sys));
check("only a confirmed open sets the tint and Game Mode",
    /if \(used && used\.confirmed === true\) \{[\s\S]{0,900}overInputClass\(true\);[\s\S]{0,900}game\.set\(gWant\)/.test(sys));
check("and an assumed open is written down as assumed, not as opened",
    /var stage = !used \? "failed" : \(used\.confirmed === true \? "opened" : "assumed-open"\);/.test(sys) &&
    /note\(stage, \{ input: n, route: \(used && used\.route\) \|\| used \|\| null \}\)/.test(sys));
check("a refusal inside the success path is recorded before it is thrown",
    /if \(now !== !!on\) \{ recordGameError\(/.test(sys));
check("a transport failure is recorded", /recordGameError\(errSet\);/.test(sys));
check("and a failing game.get() is recorded too", /game\.get\(\)\.then\(null, function \(errG\) \{ recordGameError\(errG\); throw errG; \}\)/.test(sys));
check("the record is written where it survives a reload", /localStorage\.setItem\(GAME_ERR_KEY/.test(sys) &&
    /function storedGameError\(\)/.test(sys));
check("and a success clears it", /clearStoredGameError\(\)/.test(sys));

/* 3. the camera switch shows what it really is */
check("the switch is built with a getter and a setter", /toggleFn\(APL\.lang === "ar" \? "إشعارات الكاميرا"/.test(st));
check("its getter treats an absent pref as on",
    /var v = sys\.pref\("ezvizOn"\);\s*\n\s*return \(v === undefined \|\| v === null \|\| v === ""\) \? true : !!v;/.test(st));
check("the row shows the getter's answer", /case "toggle": return onOff\(item\.get \? item\.get\(\) : sys\.pref\(item\.key\)\)/.test(se));
check("and a press flips that answer, not the raw pref",
    /if \(item\.set\) item\.set\(!\(item\.get \? item\.get\(\) : sys\.pref\(item\.key\)\)\);/.test(se));

/* 4. the input and the reload */
check("the input is written before the Game Mode call", /gameLastInput = n;/.test(sw) &&
    sw.indexOf("gameLastInput = n;") < sw.indexOf("game.set(gWant)"));
check("the record carries that input, not a zero", /input: gameLastInput \|\| 0/.test(sys));
check("the Settings row reads the stored copy first",
    /JSON\.parse\(global\.localStorage\.getItem\("apl\.gameErr"\) \|\| "null"\)/.test(st));

console.log((fail ? "FAIL " : "ok ") + "hdmi-game-ui: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
