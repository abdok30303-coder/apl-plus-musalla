/* node tests/folder-delete-confirm.test.js - Delete Folder asks first (same box as Delete App, Cancel default); destroy runs only on Delete. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var L = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
var item = /label: APL\.t\("Delete Folder"\)[^\n]*run: function \(\) \{ confirmDeleteFolder\(app\); \} \}\);/.exec(L);
assert.ok(item, "the menu item opens the confirmation, not destroy");
var m = /    function confirmDeleteFolder\(app\) \{[\s\S]*?\n    \}\n/.exec(L); assert.ok(m, "confirmDeleteFolder found");
var calls = [], alerts = [], toasts = [];
var f = new Function("APL", "toast", m[0] + "return confirmDeleteFolder;")({ t: function (s, v) { return v ? s.replace("{name}", v.name) : s; }, alert: function (o) { alerts.push(o); },
    folders: { destroy: function (id) { calls.push(id); } }, foldersChanged: function () { calls.push("changed"); } }, function (m2) { toasts.push(m2); });
f({ name: "Games", folder: "f1" });
assert.strictEqual(alerts.length, 1); assert.deepStrictEqual(calls, [], "nothing deleted when the box opens");
var a = alerts[0]; assert.strictEqual(a.focus, 1, "Cancel is the default"); assert.ok(/Games/.test(a.title), "names the folder");
assert.ok(/apps go back/.test(a.message) && /name/.test(a.message) && /order/.test(a.message), "says apps return, name and order are lost");
a.buttons[1].run && assert.fail("Cancel does nothing");
assert.deepStrictEqual(calls, [], "Cancel leaves the folder");
a.buttons[0].run(); assert.deepStrictEqual(calls, ["f1", "changed"], "Delete runs destroy then the refresh"); assert.strictEqual(toasts.length, 1);
console.log("ok   Delete Folder asks first; Cancel keeps it; Delete runs destroy as before");
