/* Runs the real point() and setUpButtonsNow() text lifted out of js/overlay.js against
   stubbed Vetro rules.  node tests/overlay-point-test.js [app/js/overlay.js] */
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
const pointSrc = extract("function ruleFor(code)") + "\n" + extract("function point(code, always)");
const TGT = "APLMusalla.Overlay";
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}
function run(rules0, code, always) {
  const rules = JSON.parse(JSON.stringify(rules0));
  const ids = {}; rules.forEach(r => ids[r.id] = true);
  const changed = [], paused = [];
  new Function("rules", "ids", "target", "changed", "paused", pointSrc + "\nreturn point;")
    (rules, ids, TGT, changed, paused).call(null, code, always);
  return { rules, changed, paused };
}
const L = id => ({ type: "launch", appId: id });
const R = (id, enabled, actions, code) => ({ id, enabled, trigger: { type: "physical", value: code || "63" }, actions });

/* ---- point(): the user's rule keeps its actions and its switch ---- */
let r = run([R("r1", true, [L("Vetro.Overlay"), L("Other.App")])], "63", true);
check("keeps the rule's other actions", r.rules[0].actions.length === 3 &&
  r.rules[0].actions[0].appId === "Vetro.Overlay" && r.rules[0].actions[1].appId === "Other.App" &&
  r.rules[0].actions[2].appId === TGT, JSON.stringify(r.rules[0].actions));

r = run([R("r1", false, [L("Other.App")])], "63", true);
check("does not re-enable a disabled rule", r.rules[0].enabled === false, "enabled=" + r.rules[0].enabled);
check("appends the launch to a disabled rule", r.rules[0].actions.length === 2 && r.rules[0].actions[1].appId === TGT,
  JSON.stringify(r.rules[0].actions));
check("reports the disabled rule as paused", r.paused.length === 1 && r.paused[0] === "63" && r.changed[0] === "63",
  JSON.stringify(r));

r = run([R("r1", true, [L("Other.App")])], "63", true);
check("an enabled rule is not reported as paused", r.paused.length === 0 && r.changed.length === 1, JSON.stringify(r));

r = run([R("r1", false, [])], "63", true);
check("empty disabled rule: enabled untouched, launch appended", r.rules[0].enabled === false && r.rules[0].actions.length === 1,
  JSON.stringify(r.rules[0]));

r = run([R("r1", true, [L(TGT)])], "63", true);
check("already set: untouched, nothing reported", r.changed.length === 0 && r.rules[0].actions.length === 1,
  JSON.stringify(r));

r = run([R("r1", false, [L(TGT)])], "63", true);
check("our launch present on a disabled rule: no duplicate", r.rules[0].actions.length === 1 && r.rules[0].enabled === false,
  JSON.stringify(r.rules[0]));

r = run([], "63", true);
check("no rule: creates one", r.rules.length === 1 && r.rules[0].enabled === true &&
  r.rules[0].trigger.value === "63" && r.rules[0].actions[0].appId === TGT && r.changed[0] === "63" && r.paused.length === 0,
  JSON.stringify(r));

r = run([{ id: "physical_63", enabled: true, trigger: { type: "physical", value: "999" }, actions: [] }], "63", true);
check("id collision gets the _apl suffix", r.rules[1].id === "physical_63_apl", r.rules.map(x => x.id).join(","));

r = run([R("r1", true, [L("Other.App")], "560")], "560", false);
check("always=false leaves an existing rule alone", r.rules[0].actions.length === 1 && r.changed.length === 0,
  JSON.stringify(r.rules[0]));

r = run([], "560", false);
check("always=false with no rule: creates one", r.rules.length === 1 && r.rules[0].actions[0].appId === TGT, JSON.stringify(r));

r = run([R("r2", true, [L("Other.App")], "999"), R("r1", true, [L("Other.App")], "63")], "63", true);
check("edits only the rule on that button", r.rules[0].actions.length === 1 && r.rules[1].actions.length === 2,
  JSON.stringify(r.rules));

/* ---- setUpButtonsNow(): what the person is told ---- */
const nowSrc = extract("function setUpButtonsNow()");
function message(result) {
  let shown = null;
  const APL = {
    t: (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)),
    toast: () => {},
    alert: o => { shown = o.message; }
  };
  const sys = { network: () => ({ ip: "1.2.3.4" }), vetroPort: () => 8099 };
  const names = src.match(/var KEY_NAMES = \{[^}]*\};/)[0] + "\n" + extract("function keyName(rule)");
  const fn = new Function("APL", "sys", "setUpButtons", "LAUNCHER", names + "\n" + nowSrc + "\nreturn setUpButtonsNow;")
    (APL, sys, () => Promise.resolve(result), "APLMusalla.Launcher");
  fn();
  return new Promise(res => setTimeout(() => res(shown), 0));
}
(async () => {
  let m = await message({ changed: ["63", "244"], paused: [], target: TGT, intercepting: true });
  check("live keys: says they are set up", /open APL Overlay/.test(m) && !/switched off/.test(m), JSON.stringify(m));

  m = await message({ changed: [], paused: [], target: TGT, intercepting: true });
  check("nothing to do: says already set up", /already set up/.test(m) && !/switched off/.test(m), JSON.stringify(m));

  m = await message({ changed: ["63"], paused: ["63"], target: TGT, intercepting: true });
  check("paused only: no claim that the key works", !/open APL Overlay/.test(m) && /Home: the key is set up in Vetro, but its rule is switched off/.test(m), JSON.stringify(m));

  m = await message({ changed: ["63", "244"], paused: ["244"], target: TGT, intercepting: true });
  check("mixed: working keys plus the paused one named", /open APL Overlay/.test(m) && /⏯: the key is set up in Vetro, but its rule is switched off/.test(m) && !/Home: the key/.test(m), JSON.stringify(m));

  console.log("\n" + pass + " passed, " + fail + " failed  (" + file + ")");
  process.exit(fail ? 1 : 0);
})();
