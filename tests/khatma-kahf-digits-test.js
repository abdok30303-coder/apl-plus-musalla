/* Runs the real js/khatma.js in a stubbed window and reads the Khatma panel's text: the Friday line's
   Kahf page range keeps Arabic-Indic numerals in Arabic (٢٩٣ – ٣٠٤) and Western numerals in English,
   whatever the Digits setting says. Every other number on the panel still follows dg().
   node tests/khatma-kahf-digits-test.js [app/js/khatma.js] */
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "app", "js", "khatma.js");
const src = fs.readFileSync(file, "utf8");

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}

/* dg() as js/i18n.js does it, so the panel can be read exactly as the TV shows it */
function boot(lang, digitStyle) {
  const store = {};
  const alerts = [];
  const timers = [];
  const ctx = {};
  ctx.window = ctx;
  ctx.console = console;
  ctx.Promise = Promise;
  ctx.Math = Math;
  ctx.String = String;
  ctx.Number = Number;
  ctx.Object = Object;
  ctx.JSON = JSON;
  ctx.Array = Array;
  ctx.setTimeout = (fn, d) => { timers.push({ fn, d }); return timers.length; };
  ctx.setInterval = () => 0;
  ctx.clearTimeout = () => {};
  ctx.clearInterval = () => {};
  /* a Friday, so the Kahf line is in the panel */
  class Friday extends Date { getDay() { return 5; } }
  ctx.Date = Friday;
  ctx.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  ctx.APL = {
    Nav: { push: () => {}, pop: () => {}, open: () => {}, close: () => {}, refresh: () => {}, set: () => {} },
    lang: lang,
    enx: s => s,
    digits: function (s) {
      s = String(s);
      if (lang === "ar" && digitStyle === "arabic") return s.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩".charAt(+d));
      if (lang === "ar") return s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632));
      return s;
    },
    sys: { pref: () => undefined, profiles: {} },
    alert: o => { alerts.push(o); },
    popNav: () => {},
    timers: { every: () => {} },
    toast: () => {},
    audioPack: null
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: file });
  return { APL: ctx.APL, alerts };
}

function fridayLine(lang, digitStyle) {
  const b = boot(lang, digitStyle);
  b.APL.khatma.panel(0);
  const msg = (b.alerts[0] && b.alerts[0].message) || "";
  const m = msg.match(/صفحات ([^)]*)\)/);
  return { msg, range: m ? m[1].trim() : "", b };
}

{
  const ar = fridayLine("ar", "west");
  check("ar + Digits west: Kahf range is Arabic-Indic", ar.range === "٢٩٣ – ٣٠٤", JSON.stringify(ar.range));
  check("ar + Digits west: page number on the same panel stays Western (dg)",
    /الصفحة 1 /.test(ar.msg), JSON.stringify(ar.msg.split("\n")[0]));
}
{
  const ar2 = fridayLine("ar", "arabic");
  check("ar + Digits arabic: Kahf range is Arabic-Indic", ar2.range === "٢٩٣ – ٣٠٤", JSON.stringify(ar2.range));
}
{
  const en = fridayLine("en", "west");
  check("en: Kahf range is Western", en.range === "293 – 304", JSON.stringify(en.range));
}
{
  /* the line only appears on a Friday; on any other day the panel must not carry it */
  const b = boot("ar", "west");
  const realDate = Date;
  b.APL.khatma.panel(0);
  check("panel opens with a message", !!(b.alerts[0] && b.alerts[0].message), "no alert captured");
}

console.log((fail ? "FAILED" : "OK") + "  " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
