/* v8.9.121: idb-mirror fill-missing: a power cut that rolls localStorage back to an older copy is repaired
   from the IndexedDB copy, but a key that is already there is NEVER replaced, and it cannot loop. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "idb-mirror.js"), "utf8");

function makeLS(init, failKeys) {
    var d = {}, order = [];
    Object.keys(init || {}).forEach(function (k) { d[k] = String(init[k]); order.push(k); });
    return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
        setItem: function (k, v) {
            if (failKeys && failKeys.indexOf(k) >= 0) throw new Error("QuotaExceededError");
            if (!Object.prototype.hasOwnProperty.call(d, k)) order.push(k);
            d[k] = String(v);
        },
        removeItem: function (k) { delete d[k]; var i = order.indexOf(k); if (i >= 0) order.splice(i, 1); },
        key: function (i) { return i >= 0 && i < order.length ? order[i] : null; },
        get length() { return order.length; }
    };
}
function makeIDB(store) {
    function db() {
        return {
            close: function () {},
            transaction: function () {
                var tx = {};
                tx.objectStore = function () {
                    return {
                        get: function (k) {
                            var rq = {};
                            process.nextTick(function () { rq.result = store[k]; if (rq.onsuccess) rq.onsuccess(); });
                            return rq;
                        },
                        put: function (v, k) {
                            store[k] = v;
                            process.nextTick(function () { if (tx.oncomplete) tx.oncomplete(); });
                        }
                    };
                };
                return tx;
            }
        };
    }
    return {
        open: function () {
            var rq = {};
            process.nextTick(function () {
                rq.result = db();
                if (rq.onupgradeneeded) rq.onupgradeneeded();
                if (rq.onsuccess) rq.onsuccess();
            });
            return rq;
        }
    };
}

var NOW = 1700000000000;
function load(o) {
    o = o || {};
    var store = {}, reloads = 0, ss = {}, pagehide = null, vis = null, clock = { t: o.now || NOW };
    if (o.snap) store.snap = o.snap;
    var ls = makeLS(o.ls, o.failKeys);
    var sstore = makeLS(o.ss, null);
    var w = {
        indexedDB: makeIDB(store), localStorage: ls, sessionStorage: sstore, name: o.name || "",
        location: { reload: function () { reloads++; } },
        addEventListener: function (t, f) { if (t === "pagehide") pagehide = f; },
        document: { addEventListener: function (t, f) { if (t === "visibilitychange") vis = f; } }
    };
    var ctx = {
        window: w,
        setTimeout: function () {}, setInterval: function () {},
        Date: { now: function () { return clock.t; } }
    };
    vm.runInNewContext(src, ctx);
    return new Promise(function (res) {
        setImmediate(function () {
            res({
                w: w, ls: ls, ss: sstore, store: store, clock: clock,
                reloads: function () { return reloads; },
                fill: function (snap) { return w.__aplMirror.fillMissing(snap); },
                pagehide: function () { return pagehide; }
            });
        });
    });
}

var PREF = JSON.stringify({ appearance: "dark" });
var PROF = JSON.stringify({ current: "p1", list: ["p1"] });
var PREF1 = JSON.stringify({ widgetGlass: "soft" });

(async function () {
    /* 1. the old behaviour still holds: nothing at all in localStorage -> the whole copy comes back, one reload */
    var a = await load({ ls: {}, snap: { at: NOW, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF } } });
    assert.strictEqual(a.reloads(), 1, "empty screen: one reload");
    assert.strictEqual(a.ls.getItem("apl.prefs"), PREF, "prefs restored");

    /* 2. some settings but no profiles -> the missing one is filled, the existing one is left alone */
    var b = await load({ ls: { "apl.prefs": PREF } });
    var snapB = { at: NOW - 3600000, v: 1, data: { "apl.prefs": '{"appearance":"light"}', "apl.profiles": PROF, "apl.prefs.p1": PREF1 } };
    assert(b.fill(snapB) > 0, "missing profiles filled");
    assert.strictEqual(b.ls.getItem("apl.profiles"), PROF, "profiles written");
    assert.strictEqual(b.ls.getItem("apl.prefs.p1"), PREF1, "current profile prefs written");
    assert.strictEqual(b.ls.getItem("apl.prefs"), PREF, "the key that was there is NOT replaced");

    /* 3. everything there, copy not newer -> nothing at all, no reload */
    var c = await load({ ls: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1, "apl.mirrorStamp": String(NOW - 5000) } });
    assert.strictEqual(c.fill({ at: NOW - 10000, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1, "apl.x": "y" } }), 0, "nothing missing, nothing newer");
    assert.strictEqual(c.ls.getItem("apl.x"), null, "no key added");

    /* 4. a rolled-back screen: the copy is more than a minute newer than our stamp -> fill only what is missing */
    var d = await load({ ls: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1, "apl.mirrorStamp": String(NOW - 90000) } });
    var n4 = d.fill({ at: NOW, v: 1, data: { "apl.prefs": '{"appearance":"light"}', "apl.profiles": '{"current":"p2"}', "apl.prefs.p1": PREF1, "apl.homeOrder": "[1,2]" } });
    assert.strictEqual(n4, 1, "one missing key filled");
    assert.strictEqual(d.ls.getItem("apl.homeOrder"), "[1,2]", "the missing key is back");
    assert.strictEqual(d.ls.getItem("apl.prefs"), PREF, "prefs kept as they are");
    assert.strictEqual(d.ls.getItem("apl.profiles"), PROF, "profiles kept as they are");

    /* 5. only 30 s newer -> not a rollback, nothing happens */
    var e = await load({ ls: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1, "apl.mirrorStamp": String(NOW - 30000) } });
    assert.strictEqual(e.fill({ at: NOW, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1, "apl.homeOrder": "[1,2]" } }), 0, "less than a minute: no restore");

    /* 6. the write does not stick -> no reload (so it can never loop) */
    var f = await load({ ls: { "apl.prefs": PREF }, failKeys: ["apl.profiles", "apl.prefs.p1"] });
    assert.strictEqual(f.fill({ at: NOW - 3600000, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1 } }), 0, "write refused: nothing counted");
    assert.strictEqual(f.reloads(), 0, "no reload when the write did not stick");

    /* 7. the 30 s guard: a restore just happened, so this start does nothing */
    var g = await load({ ls: { "apl.prefs": PREF, "apl.mirrorStamp": String(NOW) }, ss: { "apl.mirrorFillAt": String(NOW - 5000) } });
    assert.strictEqual(g.fill({ at: NOW - 3600000, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF } }), 0, "guard: nothing twice within 30 s");
    assert.strictEqual(g.ls.getItem("apl.profiles"), null, "guard: nothing written");

    /* 8. the guard marks itself after a real fill, so the reload cannot repeat it */
    var h = await load({ ls: { "apl.prefs": PREF } });
    assert(h.fill({ at: NOW - 3600000, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF } }) > 0, "first fill works");
    assert(parseInt(h.ss.getItem("apl.mirrorFillAt"), 10) === NOW, "guard stamped");
    assert(h.ls.getItem("apl.mirrorRestored") === String(NOW), "restore marked for the launcher");
    assert.strictEqual(h.fill({ at: NOW - 3600000, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.prefs.p1": PREF1 } }), 0, "second fill in the same session is refused");

    /* 9. the mirror's own bookkeeping is never copied back or mirrored */
    var i = await load({ ls: { "apl.prefs": PREF, "apl.mirrorStamp": String(NOW - 90000) } });
    var n9 = i.fill({ at: NOW, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF, "apl.mirrorStamp": "1", "apl.mirrorRestored": "2", "apl.backups": "[]", "apl.errlog": "x", "apl.remoteToken": "t" } });
    assert.strictEqual(n9, 1, "only apl.profiles");
    assert.strictEqual(i.ls.getItem("apl.mirrorStamp"), String(NOW - 90000), "mirrorStamp not overwritten");
    assert.strictEqual(i.ls.getItem("apl.mirrorRestored"), String(NOW), "restore stamp is ours, not the copy's");
    assert.strictEqual(i.ls.getItem("apl.backups"), null, "backups not restored");
    assert.strictEqual(i.ls.getItem("apl.errlog"), null, "error log not restored");
    assert.strictEqual(i.ls.getItem("apl.remoteToken"), null, "remote token not restored");

    /* 10. no copy yet, or a copy without the preferences -> nothing */
    var j = await load({ ls: { "apl.prefs": PREF } });
    assert.strictEqual(j.fill(null), 0, "no copy: nothing");
    assert.strictEqual(j.fill({ at: NOW, v: 1, data: { "apl.profiles": PROF } }), 0, "copy without prefs: nothing");
    assert.strictEqual(j.fill({ at: NOW, v: 1, data: { "apl.prefs": PREF, "apl.profiles": PROF } }), 1, "profiles missing: filled, prefs kept");
    assert.strictEqual(j.ls.getItem("apl.prefs"), PREF, "and the prefs that were there stay");

    /* 11. pagehide saves the copy too (the last settings survive a power cut) */
    var k = await load({ ls: { "apl.prefs": PREF } });
    assert.strictEqual(typeof k.pagehide(), "function", "pagehide listener is there");

    console.log("ok   idb-mirror fill-missing: fills what is missing, never replaces, guarded, cannot loop");
})().catch(function (e) { console.error(e); process.exit(1); });
