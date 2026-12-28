/* v8.9.373: nothing that signs may have a default. build.sh used to fall back to a hard-coded
   password and a default keystore path, so a missing variable either failed late - after the whole
   build - or signed with a key nobody expected. A signature cannot be undone once the APK is out,
   so the build has to refuse before it starts. These checks run the real script with a fake SDK
   path: every refusal happens before aapt2 is ever reached. */
var fs = require("fs"), path = require("path"), cp = require("child_process");
var root = path.join(__dirname, "..");
var build = path.join(root, "android/ezviz-notifier/build.sh");
var wf = fs.readFileSync(path.join(root, ".github/workflows/apk.yml"), "utf8");
var src = fs.readFileSync(build, "utf8");
var pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) { pass++; console.log("PASS  " + name); } else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); } }

function run(env) {
    try {
        var r = cp.spawnSync("sh", [build], {
            cwd: path.dirname(build),
            env: Object.assign({ PATH: process.env.PATH, ANDROID_HOME: "/nonexistent-sdk" }, env),
            encoding: "utf8", timeout: 20000
        });
        return { code: r.status, err: String(r.stderr || "") + String(r.stdout || "") };
    } catch (e) { return { code: -1, err: String(e.message) }; }
}

var noPass = run({ KS: "/tmp/none.jks", KSALIAS: "ezcam" });
check("no KSPASS: the build refuses before it starts", noPass.code !== 0 && /KSPASS/.test(noPass.err), JSON.stringify(noPass));

var noKs = run({ KSPASS: "x", KSALIAS: "ezcam" });
check("no KS: the build refuses", noKs.code !== 0 && /KS/.test(noKs.err), JSON.stringify(noKs));

var noAlias = run({ KSPASS: "x", KS: "/tmp/none.jks" });
check("no KSALIAS: the build refuses", noAlias.code !== 0 && /KSALIAS/.test(noAlias.err), JSON.stringify(noAlias));

var missingFile = run({ KSPASS: "x", KS: "/tmp/definitely-not-here.jks", KSALIAS: "ezcam" });
check("a keystore path that is not there is refused by name", missingFile.code !== 0 && /no keystore at/.test(missingFile.err), JSON.stringify(missingFile));

check("no hard-coded password is left in build.sh", !/ezcam123/.test(src));
check("no hard-coded password is left in the workflow", !/ezcam123/.test(wf));
check("the workflow refuses a missing password secret", /APK_KEYSTORE_PASS is missing/.test(wf));
check("apksigner is given the alias explicitly", /--ks-key-alias "\$KSALIAS"/.test(src));

console.log((fail ? "FAILED  " : "") + "apk-signing: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
