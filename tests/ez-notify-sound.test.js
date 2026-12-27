/* v8.9.338 — the camera card's sound, three ways, each testable on its own.
 * The ring he hears is Samsung's notification service playing its own tone: the reference method
 * (docs/05-notifications.md) documents keys 1,2,6,7,30,34,46,47,49,53,63,64,67,71 and has no sound key.
 * So the payload is built three ways and the settings choose which one goes out:
 *   wav   - key 57 carries the path of a WAV with no samples
 *   none  - keys 57 and 58 are left out of the payload entirely
 *   flag0 - the old key 57 = 0
 * This test runs the real script against a stub gdbus and reads the dictionary it would send. */
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const AWK = path.join(__dirname, "..", "app", "background", "ez-notify.awk");
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log("PASS  " + n); } else { fail++; console.log("FAIL  " + n + (d ? "  ->  " + d : "")); } };
const enc = s => Buffer.from(String(s), "utf8").toString("base64");

function run(extra) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezsnd-"));
    const bin = path.join(dir, "bin"); fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "gdbus"),
        "#!/bin/sh\nfor a in \"$@\"; do last=\"$a\"; done\nprintf '%s' \"$last\" > " + path.join(dir, "gv.txt") + "\nprintf '(77,)\\n'\nexit 0\n", { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "launch_app"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const out = execFileSync("awk", ["-f", AWK], {
        env: Object.assign({}, process.env, {
            PATH: path.join(bin) + ":" + process.env.PATH,
            EZ_T: enc("title"), EZ_M: enc("message"), EZ_H: "8", EZ_DBUS: "org.tizen.data_provider_service"
        }, extra, { LC_ALL: "C", LANG: "C" }),
        encoding: "utf8"
    });
    return { out, gv: fs.readFileSync(path.join(dir, "gv.txt"), "utf8") };
}

/* 1. wav: key 57 is the silent file's path, and nothing says "0" */
const w = run({ EZ_SNDMODE: "wav", EZ_S: "/tmp/apl-ez-silent.wav" });
check("wav: key 57 carries the silent file's path", /57: <'\/tmp\/apl-ez-silent\.wav'>/.test(w.gv), w.gv.slice(0, 200));
check("wav: key 57 is not zero", !/57: <0>/.test(w.gv));
check("wav: the log names the way that was used", /EZ_SNDMODE=wav/.test(w.out), w.out.split("\n").filter(l => /SNDMODE/.test(l)).join(" | "));

/* 2. none: keys 57 and 58 are gone from the payload */
const n = run({ EZ_SNDMODE: "none" });
check("none: key 57 is left out", !/57: </.test(n.gv), n.gv.slice(0, 200));
check("none: key 58 is left out", !/58: </.test(n.gv));
check("none: the rest of the card is still there", /30: <'/.test(n.gv) && /63: </.test(n.gv));

/* 3. flag0: the old payload, key 57 = 0 */
const f = run({ EZ_SNDMODE: "flag0" });
check("flag0: key 57 is zero", /57: <0>/.test(f.gv), f.gv.slice(0, 200));

/* 4. every way says the card is silent, so the log always carries the fact */
check("the card is reported silent in every way", /EZ_SOUND_FORCED=silent/.test(w.out) && /EZ_SOUND_FORCED=silent/.test(n.out) && /EZ_SOUND_FORCED=silent/.test(f.out));

console.log("ez-notify-sound: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
