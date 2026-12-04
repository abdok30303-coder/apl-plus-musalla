/* v8.9.108: the zakat hawl date is 354 CALENDAR days, not 354*24h of milliseconds.
   Adding fixed hours crosses a daylight-saving change and lands an hour off, which shows
   (and reminds) a day early: in Cairo, 1 May 2026 00:00 + 354*86400000 ms = 19 Apr 2027 23:00,
   while the hawl's 354th day is 20 Apr 2027. */
process.env.TZ = "Africa/Cairo";
var fs = require("fs"), path = require("path"), assert = require("assert");

var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "zakat.js"), "utf8");
var m = /function hawlPlus\(base, days\) \{[^\n]*\}/.exec(src);
assert.ok(m, "hawlPlus not found in app/js/zakat.js");
var hawlPlus = new Function("return " + m[0])();

/* 1. the millisecond form really is a day early in Cairo (this is the bug being fixed) */
var base = new Date(2026, 4, 1);
var byMs = new Date(base.getTime() + 354 * 86400000);
assert.strictEqual(byMs.getDate(), 19, "expected the ms form to land on 19 Apr in Cairo");

/* 2. the calendar form lands on the 354th day */
var fixed = hawlPlus(base);
assert.strictEqual(fixed.getFullYear(), 2027);
assert.strictEqual(fixed.getMonth(), 3, "April");
assert.strictEqual(fixed.getDate(), 20, "354 calendar days after 1 May 2026 is 20 Apr 2027");
assert.strictEqual(fixed.getHours(), 0, "midnight stays midnight");

/* 3. the date handed to the Tasks reminder is that same day */
var iso = fixed.getFullYear() + "-" + (fixed.getMonth() < 9 ? "0" : "") + (fixed.getMonth() + 1) + "-" + (fixed.getDate() < 10 ? "0" : "") + fixed.getDate();
assert.strictEqual(iso, "2027-04-20", "reminder day");

/* 4. a base near the spring change does not slip backwards either */
var may = hawlPlus(new Date(2026, 4, 5));
assert.strictEqual(may.getDate(), 24, "5 May 2026 + 354 = 24 Apr 2027");
assert.strictEqual(may.getMonth(), 3);

/* 5. month-end bases behave like a calendar (31 Jan 2026 + 354 = 20 Jan 2027) */
var jan = hawlPlus(new Date(2026, 0, 31));
assert.strictEqual(jan.getFullYear(), 2027);
assert.strictEqual(jan.getMonth(), 0);
assert.strictEqual(jan.getDate(), 20);

/* 6. the millisecond form is gone from the code (comments may still explain it) */
var code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
assert.ok(!/354\s*\*\s*86400000/.test(code), "zakat.js still adds 354*86400000 ms somewhere");

console.log("zakat-hawl-dst: ok");
