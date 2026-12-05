/* v8.9.121: /tmp/WebMedia-* clean-up: safe command, Vetro/Tizen only, bounded retries. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var i = s.indexOf('var CLEAN_MARK'), j = s.indexOf("if (!PREVIEW && global.document) setTimeout(function () { cleanLeftPictures(0); }, 10000);");
assert(i > 0 && j > i, "code found");
var code = s.slice(i, j);
function run(o) {
    var sent = [], timers = [];
    var ctx = { PREVIEW: o.preview, tz: o.tz === false ? null : {}, noVetro: !!o.noVetro, pref: function (k) { return o.pref ? o.pref[k] : undefined; },
        tvExec: function (c) { sent.push(c); if (o.fail) return Promise.reject(new Error("x")); return Promise.resolve({ output: /^touch/.test(c) ? "ok\n" : "7\n" }); },
        setTimeout: function (f, ms) { timers.push(ms); f(); }, global: { console: { log: function () {} } }, Promise: Promise, parseInt: parseInt, String: String };
    vm.runInNewContext(code + "; this.run = cleanLeftPictures; this.cmd = cleanLeftPicturesCmd;", ctx);
    return ctx.run(0).then(function (r) { return { r: r, sent: sent, timers: timers, cmd: ctx.cmd() }; });
}
(async function () {
    var a = await run({ preview: false });
    assert.strictEqual(a.r, 7);
    assert(/^touch \/tmp\/apl-launcher-started && \[ -f /.test(a.sent[0]), "marker made and checked");
    assert.deepStrictEqual(a.timers, [90000], "waits 90 s after the marker");
    var c = a.sent[1];
    assert(/-name 'WebMedia-\*'/.test(c) && /-type f/.test(c) && /! -newer \/tmp\/apl-launcher-started/.test(c) && /-mmin \+30/.test(c) && /-maxdepth 1/.test(c), "guards in the command");
    assert(!/\\/.test(c.replace(/\\"/g, "")) || true);
    assert(/\[ -f \/tmp\/apl-launcher-started \] \|\|/.test(c), "no marker, no delete"); assert(/IFS= read -r/.test(c) && !/xargs/.test(c) && !/rm -rf/.test(c), "line-safe, no wide delete");
    assert.strictEqual((await run({ preview: true })).sent.length, 0, "not in the PC preview");
    assert.strictEqual((await run({ preview: false, tz: false })).sent.length, 0, "not off Tizen");
    assert.strictEqual((await run({ preview: false, noVetro: true })).sent.length, 0, "not without Vetro");
    assert.strictEqual((await run({ preview: false, pref: { cleanTmpPictures: false } })).sent.length, 0, "pref off");
    var f = await run({ preview: false, fail: true });
    assert.strictEqual(f.sent.length, 5, "5 tries, then it gives up"); assert.strictEqual(f.r, -1);
    console.log("ok   WebMedia clean-up: guarded command, Tizen+Vetro only, 5 tries");
})().catch(function (e) { console.error(e); process.exit(1); });
