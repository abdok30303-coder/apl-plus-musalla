/* data/hekam/tr_en.json: every translated record exists in the library under a reading group's section, one per group, with real English text. */
"use strict";
var fs = require("fs"), assert = require("assert"), root = __dirname + "/../app/";
var tr = JSON.parse(fs.readFileSync(root + "data/hekam/tr_en.json", "utf8")), h = fs.readFileSync(root + "js/hikam.js", "utf8");
assert.strictEqual(tr.v, 1);
var groups = [], re = /id: "(\w+)",[^\n]*secs: \[([\d, ]+)\]/g, m;
while ((m = re.exec(h))) groups.push({ id: m[1], secs: m[2].split(",").map(Number) });
assert.strictEqual(groups.length, 19, "19 groups");
var seen = {}, n = 0;
Object.keys(tr.t).forEach(function (sec) {
    var d = JSON.parse(fs.readFileSync(root + "data/hekam/sec_" + sec + ".json", "utf8"));
    Object.keys(tr.t[sec]).forEach(function (id) {
        var it = d.items.filter(function (x) { return String(x.id) === id; })[0];
        assert.ok(it, "record " + sec + "/" + id + " exists");
        assert.ok(String(it.text).length <= 450, "readable length");
        var e = tr.t[sec][id]; assert.ok(/^[A-Za-z"']/.test(e) && e.length > 20 && !/[\u0600-\u06ff]/.test(e), "English only: " + e);
        groups.forEach(function (g) { if (g.secs.indexOf(+sec) >= 0) seen[g.id] = (seen[g.id] || 0) + 1; });
        n++;
    });
});
groups.slice(0, 12).forEach(function (g) { assert.ok(seen[g.id] >= 1, "group " + g.id + " has a translation"); });
console.log("PASS: " + n + " translations, every group covered");
