/* node tests/alarm-remove-untrusted.test.js - v8.9.374
   The alarm record, and the question it was never allowed to answer alone.
   What this test holds:
     1. "Is this alarm already there?" is answered by the screen's own list (getAll), not by the record: a phantom id in
        the record does not skip an add, and an alarm the screen holds is not added a second time.
     2. An alarm on the screen that the plan does not keep is deleted, and the delete is confirmed.
     3. A delete that throws, or that leaves the alarm listed, keeps the id in the record marked failed and counts it.
     4. The record is written after each successful add, and a setItem that throws is retried and reported as failed,
        never as synced.
   Everything is read back from storage, not from the in-memory list.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert.ok(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmState = alarmState; this.clearAlarms = clearAlarms;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }
var NOW = Date.now();

/* world(): a TV whose alarm store is a list of objects. `listed` are alarms that exist on the screen; they stay until
   a removal really takes them off. */
function world(opts) {
    opts = opts || {};
    var added = [], removed = [], listed = opts.listed || [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {},
        APL: { prayer: { list: function () { return opts.plan || []; } }, bgAudio: { available: function () { return Promise.resolve(false); }, availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } } },
        sys: { pref: function () { return undefined; } }
    };
    ctx.global = ctx;
    ctx.localStorage = store();
    ctx.tizen = {
        application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
        alarm: {
            add: function (alarm, id, ac) {
                if (opts.addThrows) throw new Error("add refused");
                var nid = "new-" + (added.length + 1);
                added.push({ alarm: alarm, ac: ac, id: nid });
                listed.push({ id: nid, date: alarm.date, getAppControl: function () { return ac; } });
                return nid;
            },
            remove: function (id) {
                if (opts.removeMode === "throw") throw new Error("Operation not permitted");
                if (opts.removeMode === "silent") return;
                removed.push(id);
                listed = listed.filter(function (al) { return String(al.id) !== String(id); });
            },
            getAll: function () {
                if (opts.noList) throw new Error("no list");
                return listed.slice();
            }
        }
    };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, listed: function () { return listed; } };
}
function seed(w, list) { w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify(list)); }
function record(w) {
    var raw = w.ctx.localStorage.getItem("apl.alarmIds");
    return raw ? JSON.parse(raw) : [];
}
function diag(w) {
    var raw = w.ctx.localStorage.getItem("apl.alarmDiag");
    return raw ? JSON.parse(raw) : {};
}
function ids(list) { return list.map(function (e) { return e.id; }); }
function alarm(id, key, when) {
    return { id: id, date: new Date(when), getAppControl: function () { return { data: [{ key: "apl_alert", value: [key] }] }; } };
}

var PLAN = [{ key: "dhuhr", at: at(60) }];

/* 1a. a phantom id in the record must not skip the add */
var wGhost = world({ plan: PLAN, listed: [] });
seed(wGhost, [{ id: "ghost-1", at: at(60).getTime(), key: "dhuhr" }]);
wGhost.ctx.alarmSync().then(function () {
    assert.strictEqual(wGhost.added.length, 1, "an id the TV does not have must not skip the add: " + wGhost.added.length);
    assert.strictEqual(ids(record(wGhost)).indexOf("ghost-1"), -1, "the phantom id leaves the record: " + JSON.stringify(record(wGhost)));
    assert.ok(diag(wGhost).dropped >= 1, "and is counted as dropped");

    /* 1b. an alarm the screen already holds is not added again */
    var wDup = world({ plan: PLAN, listed: [alarm("sys-1", "dhuhr", at(60))] });
    seed(wDup, []);
    return wDup.ctx.alarmSync().then(function () {
        assert.strictEqual(wDup.added.length, 0, "an alarm the screen already holds is not added again: " + wDup.added.length);
        assert.ok(ids(record(wDup)).indexOf("sys-1") !== -1, "and the record learns the id it did not know: " + JSON.stringify(record(wDup)));
        assert.strictEqual(wDup.removed.indexOf("sys-1"), -1, "it is kept, not deleted");

        /* 2. an alarm for a prayer the plan does not keep is deleted, and the delete confirmed */
        var wOrphan = world({ plan: PLAN, listed: [alarm("stray-1", "fajr", NOW - 7200000)] });
        seed(wOrphan, []);
        return wOrphan.ctx.alarmSync().then(function () {
            assert.ok(wOrphan.removed.indexOf("stray-1") !== -1, "an alarm that does not match the plan is deleted");
            assert.strictEqual(diag(wOrphan).removedStale, 1, "and counted as removed");
            assert.strictEqual(wOrphan.listed().length, 1, "only the plan's own alarm is left on the screen");
        });
    });
}).then(function () {
    /* 3a. a delete that throws keeps the id in the record, marked failed and counted */
    var wThrow = world({ plan: PLAN, listed: [alarm("stray-2", "fajr", NOW - 7200000)], removeMode: "throw" });
    seed(wThrow, []);
    return wThrow.ctx.alarmSync().then(function () {
        var rec = record(wThrow);
        var kept = rec.filter(function (e) { return e.id === "stray-2"; })[0];
        assert.ok(kept, "an alarm the TV refused to remove stays in the record: " + JSON.stringify(rec));
        assert.strictEqual(kept.failed, true, "marked as a failed removal, so the next pass knows");
        assert.strictEqual(diag(wThrow).removeFailed, 1, "and counted: " + JSON.stringify(diag(wThrow)));

        /* 3b. a silent refusal: remove() returns and the alarm is still listed */
        var wSilent = world({ plan: PLAN, listed: [alarm("stray-3", "fajr", NOW - 7200000)], removeMode: "silent" });
        seed(wSilent, []);
        return wSilent.ctx.alarmSync().then(function () {
            var rec2 = record(wSilent);
            assert.ok(ids(rec2).indexOf("stray-3") !== -1, "an alarm still listed after remove() is kept too: " + JSON.stringify(rec2));
            assert.strictEqual(diag(wSilent).removeFailed, 1, "and counted");
        });
    });
}).then(function () {
    /* 4a. the record is written after each add: an add that is then followed by a write failure still leaves the id */
    var wWrite = world({ plan: PLAN, listed: [] });
    seed(wWrite, []);
    var realSet = wWrite.ctx.localStorage.setItem;
    var throwOnRecord = true;
    wWrite.ctx.localStorage.setItem = function (k, v) {
        if (throwOnRecord && k === "apl.alarmIds") throw new Error("QuotaExceededError");
        return realSet.call(wWrite.ctx.localStorage, k, v);
    };
    return wWrite.ctx.alarmSync().then(function () {
        assert.strictEqual(diag(wWrite).recordWriteOk, false, "a record that could not be written is not reported as synced: " + JSON.stringify(diag(wWrite)));
        assert.ok(diag(wWrite).writeFails >= 2, "and the write was retried: " + diag(wWrite).writeFails);
        assert.strictEqual(wWrite.added.length, 1, "the alarm itself was still added: a record bug must not cost a prayer its alert");
        /* 4b. the next tick: storage works again, and the record is written from what the screen holds */
        throwOnRecord = false;
        return wWrite.ctx.alarmSync().then(function () {
            assert.ok(record(wWrite).length, "the next sync writes the record: " + JSON.stringify(record(wWrite)));
            assert.strictEqual(diag(wWrite).recordWriteOk, true, "and reports it stored");
            assert.strictEqual(wWrite.added.length, 1, "and does not add a second alarm for the same prayer");
        });
    });
}).then(function () {
    /* 3c. a failed confirmation read is not proof of a removal */
    var wUnv = world({ plan: PLAN, listed: [alarm("stray-4", "fajr", NOW - 7200000)] });
    seed(wUnv, []);
    var realRemove = wUnv.ctx.tizen.alarm.remove;
    wUnv.ctx.tizen.alarm.remove = function (id) { realRemove(id); };
    var reads = 0;
    wUnv.ctx.tizen.alarm.getAll = function () {
        reads++;
        if (reads > 1) throw new Error("the alarm list could not be read");
        return [{ id: "stray-4", date: new Date(NOW - 7200000), getAppControl: function () { return { data: [{ key: "apl_alert", value: ["fajr"] }] }; } }];
    };
    return wUnv.ctx.alarmSync().then(function () {
        var rec = record(wUnv);
        var kept = rec.filter(function (e) { return e.id === "stray-4"; })[0];
        assert.ok(kept, "a failed read back keeps the id in the record: " + JSON.stringify(rec));
        assert.strictEqual(kept.unverified, true, "marked unverified, so the next pass retries");
        assert.strictEqual(diag(wUnv).unverified, 1, "and counted as unverified: " + JSON.stringify(diag(wUnv)));
    });
}).then(function () {
    /* the source keeps the empty catch out of this path */
    assert.ok(!/if \(!used\[e\.id\]\) \{ try \{ A\.remove\(e\.id\); \} catch \(e3\) \{\} \}/.test(src),
        "the empty catch that lost the id is gone");
    assert.ok(/next\.push\(\{ id: d\.id, at: d\.at \|\| 0, key: d\.key \|\| "", failed: true, unverified: unverified \}\)/.test(src),
        "a refused removal puts the id back in the record");
    assert.ok(!/catch \(e4\) \{ gone = true; \}/.test(src), "a failed read back is never counted as a removal");
    assert.ok(/function systemList\(\)/.test(src) && /var listed = systemList\(\);/.test(src),
        "the system's own list is read");
    console.log("alarm-remove-untrusted: ok");
}).catch(function (e) {
    console.error(e && e.stack || e);
    process.exit(1);
});
