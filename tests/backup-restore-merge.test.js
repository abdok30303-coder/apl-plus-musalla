/* v8.9.108 (review 2): a restore must never delete data the backup never knew about.
   The old apply() wrote the backup's keys and then removed every apl.* key the backup did not have, so a
   backup taken before tasks / occasions / adhkar / qada existed wiped them. This boots the real backup.js
   against a fake localStorage and checks the merge, the preview counts, and a failing write. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/backup.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

function boot(initial, quotaAt) {
    var store = {}, written = 0;
    Object.keys(initial || {}).forEach(function (k) { store[k] = initial[k]; });
    var APL = {
        lang: "ar", t: function (x) { return x; }, digits: function (x) { return String(x); },
        toast: function () {}, alert: function () {},
        sys: { version: "8.9.108", pref: function () { return null; }, onPref: function () {}, setPref: function () {},
            profiles: { list: function () { return []; } }, product: function () { return { model: "TV" }; } }
    };
    var ls = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
        setItem: function (k, v) { written++; if (quotaAt && written >= quotaAt) throw new Error("QuotaExceededError"); store[k] = String(v); },
        removeItem: function (k) { delete store[k]; },
        key: function (i) { return Object.keys(store)[i] || null; },
        get length() { return Object.keys(store).length; }
    };
    var g = { APL: APL, localStorage: ls, setTimeout: function () {}, location: { reload: function () {} }, btoa: function (s) { return s; }, unescape: function (s) { return s; }, encodeURIComponent: encodeURIComponent };
    g.window = g;
    vm.runInNewContext(src, { window: g, localStorage: ls, setTimeout: function () {}, JSON: JSON, Object: Object, Array: Array,
        String: String, Number: Number, Date: Date, Math: Math, RegExp: RegExp, Error: Error, console: console,
        encodeURIComponent: encodeURIComponent, unescape: function (s) { return s; }, btoa: function (s) { return s; } });
    return { B: APL.backup, store: store };
}

/* the screen today has tasks and qada that the old backup never saw */
var today = { "apl.prefs": '{"a":1}', "apl.tasks.list": '[{"t":"old"}]', "apl.qada.state": '{"n":5}', "apl.tasbih.v1": '{"d":"x"}' };
var pack = { format: "apl-backup/1", launcher: "8.8.2", data: { "apl.prefs": '{"a":2}', "apl.wallpaper": '"w1"' } };

var t1 = boot(today);
var p = t1.B._plan(pack);
ok(p.ok === true, "a valid pack plans");
ok(p.write.length === 2, "two keys will be written (got " + p.write.length + ")");
ok(p.keep.length === 3, "three keys the backup never knew are kept (got " + p.keep.join(",") + ")");
ok(p.keep.indexOf("apl.qada.state") >= 0 && p.keep.indexOf("apl.tasks.list") >= 0, "the qada log and the tasks are among the kept keys");
ok(p.version === "8.8.2", "the backup's version is reported (got " + p.version + ")");

var r = t1.B._apply(pack);
ok(r.ok === true, "the apply reports success");
ok(t1.store["apl.prefs"] === '{"a":2}', "the backup's value won");
ok(t1.store["apl.wallpaper"] === '"w1"', "a key only in the backup was added");
ok(t1.store["apl.qada.state"] === '{"n":5}' && t1.store["apl.tasks.list"] === '[{"t":"old"}]', "data the backup never knew is still there (the old bug deleted it)");
ok(t1.store["apl.tasbih.v1"] === '{"d":"x"}', "the adhkar store is still there");

/* a pack with nothing usable is refused and changes nothing */
var t2 = boot(today);
ok(t2.B._plan({ data: {} }).ok === false, "an empty pack is refused");
ok(t2.B._plan({ data: { "other.key": "x" } }).ok === false, "a pack with no apl.* key is refused");
ok(t2.B._plan(null).ok === false, "a null pack is refused");
var r2 = t2.B._apply({ data: {} });
ok(r2.ok === false && r2.reason === "invalid", "applying an invalid pack reports invalid");
ok(t2.store["apl.qada.state"] === '{"n":5}', "and nothing was removed");

/* the same value on both sides is not rewritten */
var t3 = boot({ "apl.prefs": '{"a":1}' });
var p3 = t3.B._plan({ data: { "apl.prefs": '{"a":1}' } });
ok(p3.write.length === 0 && p3.same === 1, "an unchanged key is counted as same, not written");

/* storage full halfway: the caller is told, and it is not reported as success */
var t4 = boot({ "apl.prefs": '{"a":1}' }, 3);
var r4 = t4.B._apply({ data: { "apl.k1": "1", "apl.k2": "2", "apl.k3": "3" } });
ok(r4.ok === false && r4.reason === "storage" && r4.failed > 0, "a quota failure is reported, not swallowed (got " + JSON.stringify(r4) + ")");
console.log(fails ? ("FAILED " + fails) : "PASS: restore merges and never deletes unknown data");
process.exit(fails ? 1 : 0);
