/* v8.9.121: Dark is the default look. A saved "auto" becomes "dark" once (the white screen at sunrise), and a viewer
   who picks Automatic himself after that keeps it. Light and Automatic stay in the list. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var i = s.indexOf('/* v8.9.121: Dark is the default look.'), j = s.indexOf("    function currentProfile() {");
assert(i > 0 && j > i, "the migration block sits before currentProfile()");
var code = s.slice(i, j);

function run(saved) {
    var store = JSON.parse(JSON.stringify(saved || {}));
    var household = { current: "p1", list: [{ id: "p1" }, { id: "p2" }] };
    var pprefs = store["apl.prefs.p1"] || {};
    var ctx = {
        household: household,
        pprefs: pprefs,
        load: function (k, f) { return store[k] === undefined ? f : JSON.parse(JSON.stringify(store[k])); },
        save: function (k, v) { store[k] = JSON.parse(JSON.stringify(v)); }
    };
    vm.runInNewContext(code, ctx);
    return store;
}
function app(store, id) { return (store["apl.prefs." + (id || "p1")] || {}).appearance; }
function flag(store, id) { return (store["apl.prefs." + (id || "p1")] || {}).migDarkDefault; }

/* a screen that was left on Automatic: dark, once, and it is written */
var a = run({ "apl.prefs.p1": { appearance: "auto" } });
assert.strictEqual(app(a), "dark", "saved auto becomes dark");
assert.strictEqual(flag(a), 1, "marked done in the profile's own prefs");

/* after that, the viewer picking Automatic himself keeps it */
var b = run({ "apl.prefs.p1": { appearance: "auto", migDarkDefault: 1 } });
assert.strictEqual(app(b), "auto", "a chosen Automatic is not taken away again");

/* Light is untouched, and a screen on dark stays on dark */
assert.strictEqual(app(run({ "apl.prefs.p1": { appearance: "light" } })), "light", "light stays light");
assert.strictEqual(app(run({ "apl.prefs.p1": { appearance: "dark" } })), "dark", "dark stays dark");

/* nothing saved: no key is written, so the default (dark) applies and nothing is pinned */
var c = run({ "apl.prefs.p1": {} });
assert.strictEqual(app(c), undefined, "no appearance key forced on a screen that never chose one");
assert.strictEqual(flag(c), 1, "still marked done");

/* every profile in the household, not only the current one */
var d = run({ "apl.prefs.p1": { appearance: "light" }, "apl.prefs.p2": { appearance: "auto" } });
assert.strictEqual(app(d, "p1"), "light", "current profile left alone");
assert.strictEqual(app(d, "p2"), "dark", "the second profile's auto becomes dark too");
assert.strictEqual(flag(d, "p2"), 1, "and it is marked");

/* no household at all (a very old screen): no crash */
var e = run({ "apl.prefs.p1": {} });
assert(e["apl.prefs.p1"], "prefs still there");

console.log("ok   Dark is the default: saved auto -> dark once, a chosen Automatic kept");
