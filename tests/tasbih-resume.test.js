/* node tests/tasbih-resume.test.js - open() must not resume a FINISHED adhkar item on its
   round-done screen while other adhkar of the time are still unfinished. The selection block is
   cut out of the real app/js/tasbih.js and run against a stub engine; the bug is proven on the
   pre-fix source from git (HEAD). */
"use strict";
var fs = require("fs"), assert = require("assert"), cp = require("child_process");
var newSrc = fs.readFileSync(__dirname + "/../app/js/tasbih.js", "utf8");
/* pinned pre-fix source: HEAD moves past the fix commit, so HEAD: would silently compare the
   new code against itself. f5d96db (release v8.9.103) is the last commit with the old check. */
var oldSrc = cp.execSync("git show f5d96db:app/js/tasbih.js", { cwd: __dirname + "/..", encoding: "utf8" });

function picker(src) {
  var m = /var ix = -1[\s\S]*?else if \(ix < 0\) ix = nx >= 0 \? nx : bl\.adhkarN;/.exec(src);
  assert(m, "selection block found in tasbih.js");
  return new Function("bl", "E", "st", m[0] + "\nreturn ix;");
}
/* adhkar: a (finished) and b (unfinished), then two short dhikrs */
var bl = { tab: "morning", adhkarN: 2, items: [{ id: "a", target: 1 }, { id: "b", target: 1 }, { id: "c", target: 33 }, { id: "d", target: 33 }] };
var doneSet = { a: true, b: false, c: false, d: false };
function E() { return { todayOf: function (data, id) { return 0; },
  displayCount: function (t, target) { return t; },
  complete: function (n, target) { return !!doneSet[this._id]; } }; }
/* the E() chain needs the item id: wire it through todayOf. One SHARED instance,
   because the real engine is a singleton (E().complete(E().displayCount(...)) calls E() twice). */
var shared = { id: null,
  todayOf: function (data, i) { shared.id = i; return 0; },
  displayCount: function (t, target) { return t; },
  complete: function () { return !!doneSet[shared.id]; } };
function Estub() { return shared; }

var st = { data: { dhikr: "a" } };

/* old code: the stored FINISHED adhkar item "a" wins over the unfinished "b" (the bug) */
assert.equal(picker(oldSrc)(bl, Estub, st), 0, "old code resumes the finished item (bug proven)");
console.log("ok   old code reopens a finished adhkar item (bug proven)");
/* new code: "b", the first unfinished adhkar, wins */
assert.equal(picker(newSrc)(bl, Estub, st), 1, "new code lands on the first unfinished adhkar");
console.log("ok   a finished stored adhkar no longer wins over an unfinished one");
/* new code: a stored UNFINISHED adhkar still resumes the reading flow */
doneSet.a = false; doneSet.b = true;
assert.equal(picker(newSrc)(bl, Estub, st), 0, "an unfinished stored adhkar still resumes");
console.log("ok   an unfinished stored adhkar still resumes the reading flow");
/* new code: all adhkar done -> the stored one is where it lands */
doneSet.a = true; doneSet.b = true;
assert.equal(picker(newSrc)(bl, Estub, st), 0, "all adhkar done: stored dhikr kept");
console.log("ok   once the adhkar are all done the stored dhikr is kept");
console.log("4 checks, 0 fail");
