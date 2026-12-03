const fs = require("fs");
const file = process.argv[2] || "/home/sandbox/repo/app/js/overlay.js";
const src = fs.readFileSync(file, "utf8");
function extract(header) {
  const i = src.indexOf(header);
  if (i < 0) throw new Error("not found: " + header);
  let j = src.indexOf("{", i), depth = 0, k = j;
  for (; k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}") { depth--; if (!depth) break; }
  }
  return src.slice(i, k + 1);
}
const body = extract("function ruleFor(code)") + "\n" + extract("function point(code, always)");
const TGT = "APLMusalla.Overlay";
function run(rules0, code, always) {
  const rules = JSON.parse(JSON.stringify(rules0));
  const ids = {}; rules.forEach(r => ids[r.id] = true);
  const changed = [];
  const f = new Function("rules", "ids", "target", "changed", body + "\nreturn {point:point};");
  f(rules, ids, TGT, changed).point(code, always);
  return { rules, changed };
}
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}
const L = id => ({ type: "launch", appId: id });
const R = (id, enabled, actions, code) => ({ id, enabled, trigger: { type: "physical", value: code || "63" }, actions });

// 1. user rule with another action alongside: the other action must survive
let r = run([R("r1", true, [L("Vetro.Overlay"), L("Other.App")])], "63", true);
check("keeps the rule's other actions", r.rules[0].actions.length === 3 &&
  r.rules[0].actions[0].appId === "Vetro.Overlay" && r.rules[0].actions[1].appId === "Other.App" &&
  r.rules[0].actions[2].appId === TGT, JSON.stringify(r.rules[0].actions));

// 2. a rule the user disabled stays disabled, launch appended
r = run([R("r1", false, [L("Other.App")])], "63", true);
check("does not re-enable a disabled rule", r.rules[0].enabled === false, "enabled=" + r.rules[0].enabled);
check("appends the launch to a disabled rule", r.rules[0].actions.length === 2 && r.rules[0].actions[1].appId === TGT,
  JSON.stringify(r.rules[0].actions));

// 3. disabled rule with no actions at all
r = run([R("r1", false, [])], "63", true);
check("empty disabled rule: enabled untouched, launch appended", r.rules[0].enabled === false && r.rules[0].actions.length === 1,
  JSON.stringify(r.rules[0]));

// 4. already exactly our launch, enabled: no change at all
r = run([R("r1", true, [L(TGT)])], "63", true);
check("already set: untouched, nothing reported", r.changed.length === 0 && r.rules[0].actions.length === 1,
  JSON.stringify(r));

// 5. already our launch but disabled: still untouched (user's choice), no duplicate
r = run([R("r1", false, [L(TGT)])], "63", true);
check("our launch present on a disabled rule: no duplicate", r.rules[0].actions.length === 1 && r.rules[0].enabled === false,
  JSON.stringify(r.rules[0]));

// 6. no rule: a new one is made, enabled, on that button
r = run([], "63", true);
check("no rule: creates one", r.rules.length === 1 && r.rules[0].enabled === true &&
  r.rules[0].trigger.value === "63" && r.rules[0].actions[0].appId === TGT && r.changed[0] === "63", JSON.stringify(r));

// 7. id collision
r = run([{ id: "physical_63", enabled: true, trigger: { type: "physical", value: "999" }, actions: [] }], "63", true);
check("id collision gets the _apl suffix", r.rules[1].id === "physical_63_apl", r.rules.map(x => x.id).join(","));

// 8. always=false on an existing rule: never touched (AquaPlay / TizenBrew keys)
r = run([R("r1", true, [L("Other.App")], "560")], "560", false);
check("always=false leaves an existing rule alone", r.rules[0].actions.length === 1 && r.changed.length === 0,
  JSON.stringify(r.rules[0]));

// 9. always=false with no rule: still created
r = run([], "560", false);
check("always=false with no rule: creates one", r.rules.length === 1 && r.rules[0].actions[0].appId === TGT, JSON.stringify(r));

// 10. the rule found is the one on that button, not another button's
r = run([R("r2", true, [L("Other.App")], "999"), R("r1", true, [L("Other.App")], "63")], "63", true);
check("edits only the rule on that button", r.rules[0].actions.length === 1 && r.rules[1].actions.length === 2,
  JSON.stringify(r.rules));

console.log("\n" + pass + " passed, " + fail + " failed  (" + file + ")");
process.exit(fail ? 1 : 0);
