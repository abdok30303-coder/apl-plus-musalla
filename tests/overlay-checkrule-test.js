/* Runs the real checkHomeRule() text lifted out of js/overlay.js against stubbed Vetro rules.
   node tests/overlay-checkrule-test.js [app/js/overlay.js] */
const fs = require("fs");
const file = process.argv[2] || __dirname + "/../app/js/overlay.js";
const src = fs.readFileSync(file, "utf8");
function extract(header) {
  const i = src.indexOf(header);
  if (i < 0) throw new Error("not found: " + header);
  let depth = 0, k = src.indexOf("{", i);
  for (; k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}") { depth--; if (!depth) break; }
  }
  return src.slice(i, k + 1);
}
const TGT = "APLMusalla.Overlay";
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}
const L = id => ({ type: "launch", appId: id });
function checkRule(rules0) {
  const rules = JSON.parse(JSON.stringify(rules0));
  let posted = null, told = null;
  const sys = {
    vetroGet: () => Promise.resolve({ rules }),
    vetroPost: (u, body) => { posted = body.rules; return Promise.resolve({ ok: true }); }
  };
  const APL = { t: (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)), alert: () => {} };
  const names = src.match(/var KEY_NAMES = \{[^}]*\};/)[0] + "\n" + extract("function keyName(rule)");
  const fn = new Function("APL", "sys", "OVERLAY_IDS", "HOME_RULE", "LAUNCHER", "tellRepaired",
    names + "\n" + extract("function checkHomeRule()") + "\nreturn checkHomeRule;")
    (APL, sys, [TGT], "physical_63", "APLMusalla.Launcher", (home, freed) => { told = { home, freed }; });
  fn();
  return new Promise(res => setTimeout(() => res({ posted, told }), 0));
}
(async () => {
  let r = await checkRule([{ id: "r9", enabled: true, trigger: { type: "physical", value: "560" }, actions: [L(TGT), L("Other.App")] }]);
  check("a rule with other actions keeps them, only our launch goes",
    r.posted.length === 1 && r.posted[0].actions.length === 1 && r.posted[0].actions[0].appId === "Other.App",
    JSON.stringify(r.posted));

  r = await checkRule([{ id: "r9", enabled: true, trigger: { type: "physical", value: "560" }, actions: [L(TGT)] }]);
  check("a rule that existed only for the overlay is dropped and reported",
    r.posted.length === 0 && r.told && r.told.freed.length === 1 && r.told.home === false, JSON.stringify(r));

  r = await checkRule([{ id: "physical_63", enabled: true, trigger: { type: "physical", value: "63" }, actions: [L(TGT), L("Other.App")] }]);
  check("Home goes back to the launcher and its other actions stay",
    r.posted.length === 1 && r.posted[0].actions[0].appId === "APLMusalla.Launcher" &&
    r.posted[0].actions[1].appId === "Other.App" && r.told.home === true, JSON.stringify(r));

  r = await checkRule([{ id: "r7", enabled: true, trigger: { type: "physical", value: "244" }, actions: [L("Other.App")] }]);
  check("a rule with no overlay launch is untouched and nothing is posted", r.posted === null, JSON.stringify(r));

  console.log("\n" + pass + " passed, " + fail + " failed  (" + file + ")");
  process.exit(fail ? 1 : 0);
})();
