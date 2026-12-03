/* Runs the real radioShouldKeepRunning() and sanitizeAudioState() lifted out of js/system.js against stubs,
   and checks that the start-up clean-up leaves a wanted background radio alone and still cleans a dead one.
   node tests/sanitize-audio-test.js [app/js/system.js] */
const fs = require("fs");
const path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "app", "js", "system.js");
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

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}

const body = extract("function radioShouldKeepRunning()") + "\n" + extract("function sanitizeAudioState()");

function run(env) {
  const calls = [];
  const sandbox = {
    PREVIEW: !!env.preview,
    APL: env.APL || {},
    tvExec: function (cmd) { calls.push(cmd); return { catch: function () {} }; },
    setTimeout: function (fn) { fn(); return 1; }
  };
  const fn = new Function("PREVIEW", "APL", "tvExec", "setTimeout", body + "\nreturn { sanitizeAudioState: sanitizeAudioState, radioShouldKeepRunning: radioShouldKeepRunning };");
  const api = fn(sandbox.PREVIEW, sandbox.APL, sandbox.tvExec, sandbox.setTimeout);
  api.sanitizeAudioState();
  return { calls, api };
}

const PKILL_RADIO = /pkill -9 -f 'gst-launch\.\*\(radio\|quran\|station\)'/;

// 1. preview: nothing is executed at all
{
  const r = run({ preview: true });
  check("preview: no command runs", r.calls.length === 0, JSON.stringify(r.calls));
}

// 2. nothing wanted, nothing playing: the clean-up runs exactly as before
{
  const r = run({ APL: { radio: { wanted: function () { return false; } } } });
  check("dead player: one command runs", r.calls.length === 1, JSON.stringify(r.calls));
  check("dead player: the radio pkill is still there", PKILL_RADIO.test(r.calls[0] || ""), r.calls[0] || "");
  check("dead player: pacat is still killed", /pkill -9 -f 'pacat\.\*APL'/.test(r.calls[0] || ""), r.calls[0] || "");
  check("dead player: the state files are still removed", /rm -f \/run\/apl-bg\/radio\.\*/.test(r.calls[0] || ""), r.calls[0] || "");
}

// 3. the radio is wanted (the app's own intent): nothing is killed, the files stay
{
  const r = run({ APL: { radio: { wanted: function () { return true; } } } });
  check("radio wanted: no command runs", r.calls.length === 0, JSON.stringify(r.calls));
}

// 4. the daemon says it is playing: nothing is killed
{
  const r = run({ APL: { radio: { wanted: function () { return false; } }, bgAudio: { state: function () { return { playing: true, starting: false, paused: false }; } } } });
  check("daemon playing: no command runs", r.calls.length === 0, JSON.stringify(r.calls));
}

// 5. the daemon is still connecting: leave it alone too
{
  const r = run({ APL: { radio: { wanted: function () { return false; } }, bgAudio: { state: function () { return { playing: false, starting: true, paused: false }; } } } });
  check("daemon connecting: no command runs", r.calls.length === 0, JSON.stringify(r.calls));
}

// 6. paused for a prayer alert: the daemon resumes it afterwards, so leave it alone
{
  const r = run({ APL: { radio: { wanted: function () { return false; } }, bgAudio: { state: function () { return { playing: false, starting: false, paused: true }; } } } });
  check("daemon paused for an alert: no command runs", r.calls.length === 0, JSON.stringify(r.calls));
}

// 7. a broken radio module must not stop the clean-up
{
  const r = run({ APL: { radio: { wanted: function () { throw new Error("boom"); } }, bgAudio: { state: function () { throw new Error("boom"); } } } });
  check("throwing stubs: the clean-up still runs", r.calls.length === 1 && PKILL_RADIO.test(r.calls[0] || ""), JSON.stringify(r.calls));
}

// 8. no radio module at all (early boot): the clean-up still runs
{
  const r = run({ APL: {} });
  check("no radio module: the clean-up still runs", r.calls.length === 1 && PKILL_RADIO.test(r.calls[0] || ""), JSON.stringify(r.calls));
}

console.log((fail ? "FAILED" : "OK") + "  " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
