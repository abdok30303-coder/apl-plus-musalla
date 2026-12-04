/* node tests/safe-store-errlog.test.js - (1) a full disk while writing apl.errlog frees apl.weather.last and retries, with no note() loop;
   (2) isQuota trusts e.name / e.code only, never the message text. */
var fs = require("fs"), src = fs.readFileSync(__dirname + "/../app/js/safe-store.js", "utf8");
function ok(c, m) { if (!c) throw Error(m); }
function boot(o) {
    var data = o.data || {}, fail = o.fail, notes = 0, proto = {};
    proto.setItem = function (k, v) { if (fail(k, data)) { var e = Error(o.msg || "x"); e.name = o.name || "QuotaExceededError"; if (o.code) e.code = o.code; throw e; } data[k] = String(v); };
    proto.getItem = function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; };
    proto.removeItem = function (k) { delete data[k]; };
    var g = { Storage: { prototype: proto }, localStorage: Object.create(proto), APL: { lang: "en", toast: function () {} }, APL_ERRLOG: { push: function () { notes++; } } };
    new Function("window", src)(g);
    return { data: data, ls: g.localStorage, notes: function () { return notes; } };
}
/* 1. errlog write fails until the weather snapshot is gone */
var a = boot({ data: { "apl.weather.last": "w" }, fail: function (k, d) { return k === "apl.errlog" && d["apl.weather.last"] !== undefined; } });
a.ls.setItem("apl.errlog", "[1]");
ok(a.data["apl.errlog"] === "[1]" && a.data["apl.weather.last"] === undefined, "the log lands after the weather snapshot is freed");
ok(a.notes() === 0, "no note() on that path (it would write the log again)");
/* nothing to free: throws as before, still no note() */
var b = boot({ fail: function (k) { return k === "apl.errlog"; } }), th = null;
try { b.ls.setItem("apl.errlog", "x"); } catch (e) { th = e; }
ok(th && th.name === "QuotaExceededError" && b.notes() === 0, "nothing to free: same error, no loop");
/* 2. a message that says quota is not a full disk */
var c = boot({ data: { "apl.weather.last": "w" }, name: "TypeError", msg: "quota of the plan exceeded", fail: function (k) { return k === "apl.tasks"; } }), t2 = null;
try { c.ls.setItem("apl.tasks", "y"); } catch (e) { t2 = e; }
ok(t2 && t2.name === "TypeError", "the unrelated error reaches the caller");
ok(c.data["apl.weather.last"] === "w", "and apl.weather.last was not wiped");
/* a real code 22 still counts */
var d = boot({ data: { "apl.weather.last": "w" }, name: "Error", code: 22, fail: function (k, dd) { return k === "apl.tasks" && dd["apl.weather.last"] !== undefined; } });
d.ls.setItem("apl.tasks", "z"); ok(d.data["apl.tasks"] === "z", "code 22 still frees and saves");
console.log("ok   safe-store: errlog write frees weather and retries; isQuota ignores the message text");
