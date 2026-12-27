/* v8.9.355 — "Vetro answered" is not "Vetro works".
 * His 8.9.354 screenshot: Vetro 0.7.9.45 answering with agent.connected=false, failure=agent-disconnected,
 * and nothing ever restarting it - because the bridge counted every answered request as healthy, so the
 * failure streak stayed at zero and tryRecoverVetro never ran.
 * This runs the real classifier from bridge/service.js and checks both directions. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var a = SRC.indexOf("/* #vetro-health-begin"), b = SRC.indexOf("/* #vetro-health-end */");
if (a < 0 || b < a) { console.log("FAIL  the vetro-health block is where the test expects it"); process.exit(1); }
var ctx = {};
vm.runInNewContext(SRC.slice(a, b) + "\n;this.vetroAnswerFailed = vetroAnswerFailed;", ctx);
var f = ctx.vetroAnswerFailed;

var pass = 0, fail = 0;
function check(name, cond, detail) { if (cond) { pass++; console.log("PASS  " + name); } else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); } }

/* 1. the exact answer from his screen counts as a failure, with its own code */
var his = JSON.stringify({ app: { version: "0.7.9.45" }, mode: "r•integration", agent: { connected: false, uid: null }, rooting: { phase: "connected", failure: { code: "agent-disconnected" } }, self: { uid: 5001 }, unsupported: false });
check("the agent being disconnected is a failure", f(200, his) === "agent-disconnected", f(200, his));

/* 2. a 5xx is a failure even with no readable body */
check("a 500 is a failure", f(500, "") === "status 500", f(500, ""));

/* 3. a healthy answer is not */
var good = JSON.stringify({ app: { version: "0.7.9.45" }, mode: "tv-integration", agent: { connected: true, uid: 0 }, rooting: { phase: "connected" }, self: { uid: 5001 } });
check("a connected agent is not a failure", f(200, good) === "", f(200, good));

/* 4. a rooting failure code counts even when the flag says connected */
var failed = JSON.stringify({ app: { version: "x" }, agent: { connected: true }, rooting: { failure: { code: "vddebugTaskRefused" } } });
check("a reported rooting failure counts", f(200, failed) === "vddebugTaskRefused", f(200, failed));

/* 5. an unreadable body on a 200 is not called a failure (nothing is claimed that is not there) */
check("an unreadable body alone is not a failure", f(200, "not json") === "", f(200, "not json"));

/* 6. the cap that stops a restart loop is still in the recovery code */
check("the recovery cap is still there (8 per 30 minutes)", /windowCount >= 8/.test(SRC) && /recovery\.lastAt < 90000/.test(SRC), "cap");
check("and every attempt is written to the log", /recovery: restarting/.test(SRC), "log line");

console.log("vetro-refusal: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
