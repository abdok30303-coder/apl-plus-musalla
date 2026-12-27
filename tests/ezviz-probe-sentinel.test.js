/* v8.9.358a: the layout probe is opt-in. Before this it ran for any card that carried a picture, so the
   owner's first real camera notification after a restart was replaced by three test cards with [K1=n]
   on the title. This test proves a real card is never a probe, and that the probe still runs when the
   request asks for it by name.
*/
"use strict";
var fs = require("fs"), path = require("path"), cp = require("child_process");
var ROOT = path.join(__dirname, "..");
var RECV = path.join(ROOT, "app", "background", "ez-page-receiver.py");
var BRIDGE = path.join(ROOT, "app", "bridge", "service.js");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

/* the receiver's own decision, called directly */
var probe = [
    "import importlib.util, json, sys",
    "spec = importlib.util.spec_from_file_location('ezrecv', " + JSON.stringify(RECV) + ")",
    "m = importlib.util.module_from_spec(spec)",
    "spec.loader.exec_module(m)",
    "cases = [",
    "  {'camera': 'door', 'text': 'motion', 'image': 'AAAA'},",      /* a real camera card */
    "  {'camera': 'door', 'text': 'motion'},",                       /* a card with no picture */
    "  {'layoutProbe': True, 'camera': 'door', 'text': 'motion', 'image': 'AAAA'},",
    "  {'layoutProbe': 'true'},",
    "  {'layoutProbe': 1},",
    "]",
    "print(json.dumps([m.wants_layout_probe(c) for c in cases]))"
].join("\n");
var out = cp.execFileSync("python3", ["-c", probe], { encoding: "utf8" });
var got = JSON.parse(out.trim());
check("a real camera card is not a probe", got[0] === false, JSON.stringify(got));
check("a card with no picture is not a probe", got[1] === false, JSON.stringify(got));
check("the request that asks for the probe by name gets it", got[2] === true, JSON.stringify(got));
check("the sentinel has to be the boolean true, not a string", got[3] === false, JSON.stringify(got));
check("and not a number", got[4] === false, JSON.stringify(got));

/* the receiver's card path must consult that decision, not the presence of a picture */
var recvSrc = fs.readFileSync(RECV, "utf8");
check("the card path asks wants_layout_probe", /want_probe = wants_layout_probe\(data\)/.test(recvSrc), "the gate no longer uses the helper");
check("and the probe is gated on it", /if icon and want_probe:/.test(recvSrc), "the probe still runs on any picture");

/* the bridge is the other half: same rule, one place */
var bridgeSrc = fs.readFileSync(BRIDGE, "utf8");
check("the bridge runs the probe only when the request says layoutProbe: true",
    /if \(iconPath && !ezLayoutProbeDone && msg && msg\.layoutProbe === true\)/.test(bridgeSrc),
    "the bridge still starts the probe for any picture");

console.log((fail ? "FAILED  " : "") + "ezviz-probe-sentinel: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
