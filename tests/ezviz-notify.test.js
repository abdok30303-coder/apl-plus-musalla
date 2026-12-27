/* The camera card is posted by background/ez-notify.awk through the TV's own notification
   service. This test runs that real script against a stub gdbus and a stub launch_app and
   checks the facts that decide whether a card appears, and whether a failure is reported
   as a failure:
     1. the a{iv} dictionary carries the right fields and the bundles are Tizen bundle_encode
        (base64(md5hex(raw) + raw)) with the exact u32 layout,
     2. the viewer is opened with the id the service answered,
     3. the service's exit code and its own text are printed (EZ_DBUS_RC / EZ_DBUS_OUT),
     4. a refusal is reported with its real text and no viewer launch,
     5. values arrive base64-encoded, so Arabic, quotes and a newline go through untouched. */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const AWK = path.join(__dirname, "..", "app", "background", "ez-notify.awk");
let pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}
const enc = s => Buffer.from(String(s), "utf8").toString("base64");

function sandbox(answer, rc) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezviz-"));
    const bin = path.join(dir, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "gdbus"),
        "#!/bin/sh\nfor a in \"$@\"; do last=\"$a\"; done\nprintf '%s' \"$last\" > " + path.join(dir, "gv.txt") + "\n" +
        "printf '%s\\n' '" + answer + "'\nexit " + (rc || 0) + "\n", { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "launch_app"),
        "#!/bin/sh\nprintf '%s\\n' \"$*\" >> " + path.join(dir, "launch.txt") + "\n", { mode: 0o755 });
    return dir;
}

/* A gdbus stub that answers differently on each call, so the label chain can be followed:
   steps = [{answer, rc}, ...]; calls past the end reuse the last step. */
function sandboxSeq(steps) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezviz-seq-"));
    const bin = path.join(dir, "bin");
    fs.mkdirSync(bin);
    const cases = steps.map((st, i) =>
        "  " + (i + 1) + ") printf '%s\\n' '" + st.answer + "'; exit " + (st.rc || 0) + " ;;").join("\n");
    fs.writeFileSync(path.join(bin, "gdbus"),
        "#!/bin/sh\nn=$(cat " + path.join(dir, "count") + " 2>/dev/null || echo 0)\nn=$((n+1))\n" +
        "echo $n > " + path.join(dir, "count") + "\ncase $n in\n" + cases +
        "\n  *) printf '%s\\n' '" + steps[steps.length - 1].answer + "'; exit " + (steps[steps.length - 1].rc || 0) + " ;;\nesac\n",
        { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "launch_app"),
        "#!/bin/sh\nprintf '%s\\n' \"$*\" >> " + path.join(dir, "launch.txt") + "\n", { mode: 0o755 });
    return dir;
}

function run(dir, env) {
    return execFileSync("awk", ["-f", AWK], {
        env: Object.assign({}, process.env, { LC_ALL: "C", PATH: path.join(dir, "bin") + ":" + process.env.PATH }, env),
        encoding: "utf8"
    });
}

function field(out, name) {
    const m = new RegExp("(?:^|\\n)" + name + "=([^\\n]*)").exec(out);
    return m ? m[1] : null;
}

function decodeBundle(b64) {
    const all = Buffer.from(b64, "base64");
    const md5hex = all.slice(0, 32).toString();
    const raw = all.slice(32);
    const ok = crypto.createHash("md5").update(raw).digest("hex") === md5hex;
    const pairs = [];
    let off = 0;
    while (off < raw.length) {
        const size = raw.readUInt32LE(off); off += 4;
        const type = raw.readUInt32LE(off); off += 4;
        const klen = raw.readUInt32LE(off); off += 4;
        const key = raw.slice(off, off + klen - 1).toString("utf8"); off += klen;
        const vlen = raw.readUInt32LE(off); off += 4;
        const val = raw.slice(off, off + vlen - 1).toString("utf8"); off += vlen;
        pairs.push({ size, type, key, val });
    }
    return { md5ok: ok, pairs, consumed: off === raw.length };
}

const TITLE = "تنبيه كاميرا";
const MSG = "الباب الأمامي · 11:38 (it's \"fine\")\nسطر تاني";

// 1. a card the service accepts
const d1 = sandbox("(4242,)");
const out1 = run(d1, { EZ_T: enc(TITLE), EZ_M: enc(MSG), EZ_H: "10", EZ_SMACK: "User::Home" });
check("the service's exit code is reported", field(out1, "EZ_DBUS_RC") === "0", field(out1, "EZ_DBUS_RC"));
check("the service's own text is reported", field(out1, "EZ_DBUS_OUT") === "(4242,)", field(out1, "EZ_DBUS_OUT"));
check("the id is reported", field(out1, "EZ_ID") === "4242", field(out1, "EZ_ID"));
check("the viewer's exit code is reported", field(out1, "EZ_VIEWER_RC") === "0", field(out1, "EZ_VIEWER_RC"));
check("the label used is printed", field(out1, "EZ_SMACK") === "User::Home", field(out1, "EZ_SMACK"));

const gv = fs.readFileSync(path.join(d1, "gv.txt"), "utf8");
check("the default notification layout key 1 stays 0", /\{1: <0>, 2: <1>/.test(gv), gv.slice(0, 80));
[0, 1, 2].forEach(function (layout) {
    const dx = sandbox("(" + (5000 + layout) + ",)");
    const ox = run(dx, { EZ_T: enc(TITLE), EZ_M: enc(MSG), EZ_H: "10", EZ_K1: String(layout) });
    const gx = fs.readFileSync(path.join(dx, "gv.txt"), "utf8");
    check("the probe sends notification layout key 1=" + layout,
        new RegExp("\\{1: <" + layout + ">, 2: <1>").test(gx) && field(ox, "EZ_K1") === String(layout),
        gx.slice(0, 80) + " / " + field(ox, "EZ_K1"));
});
const invalidK1 = sandbox("(5999,)");
const outInvalidK1 = run(invalidK1, { EZ_T: enc(TITLE), EZ_M: enc(MSG), EZ_K1: "9" });
check("an unsupported layout key 1 falls back to the normal value 0",
    /\{1: <0>, 2: <1>/.test(fs.readFileSync(path.join(invalidK1, "gv.txt"), "utf8")) && field(outInvalidK1, "EZ_K1") === "0");
check("package and app id are ours", /6: <'APLMusalla'>/.test(gv) && /7: <'APLMusalla\.Home'>/.test(gv), gv.slice(0, 120));
check("hide timeout follows the setting", /63: <10>/.test(gv), gv);
const textB64 = /30: <'([^']*)'>/.exec(gv)[1];
const tb = decodeBundle(textB64);
check("text bundle md5 header matches the payload", tb.md5ok);
check("text bundle is read to its last byte", tb.consumed);
check("title and message are intact (Arabic, quotes, newline)", tb.pairs.length === 2 && tb.pairs[0].key === "0" &&
    tb.pairs[0].val === TITLE && tb.pairs[1].key === "1" && tb.pairs[1].val === MSG, JSON.stringify(tb.pairs));
check("each pair is one string field with the right size",
    tb.pairs.every(p => p.type === 0x0401 && p.size === 16 + (Buffer.byteLength(p.key) + 1) + (Buffer.byteLength(p.val) + 1)),
    JSON.stringify(tb.pairs.map(p => p.size)));
const launch = fs.readFileSync(path.join(d1, "launch.txt"), "utf8").trim();
check("Samsung's viewer is opened with that id", launch === "com.samsung.tv.notification-app NOTIFICATION_PRIVATE_ID 4242", launch);

// 2. a refusal: real text, no viewer
const d2 = sandbox("Error: GDBus.Error:org.freedesktop.DBus.Error.AccessDenied: denied by policy", 1);
const out2 = run(d2, { EZ_T: enc(TITLE), EZ_M: enc(MSG) });
check("a refusal keeps its exit code", field(out2, "EZ_DBUS_RC") === "1", field(out2, "EZ_DBUS_RC"));
check("a refusal keeps the service's text", /AccessDenied/.test(field(out2, "EZ_DBUS_OUT") || ""), field(out2, "EZ_DBUS_OUT"));
check("a refusal has no id", field(out2, "EZ_ID") === "", field(out2, "EZ_ID"));
check("no viewer is opened after a refusal", !fs.existsSync(path.join(d2, "launch.txt")));

// 3. an icon: copied where the viewer can read it, and named in the card
const icon = path.join(os.tmpdir(), "ez-icon-src.png");
fs.writeFileSync(icon, Buffer.from("89504e470d0a1a0a", "hex"));
const d4 = sandbox("(11,)");
const out4 = run(d4, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(icon) });
const gv4 = fs.readFileSync(path.join(d4, "gv.txt"), "utf8");
const ib = decodeBundle(/34: <'([^']*)'>/.exec(gv4)[1]);
check("the icon is copied where the viewer can read it", ib.md5ok && ib.pairs.length === 1 && ib.pairs[0].val === "/tmp/apl-ez-icon.png", JSON.stringify(ib.pairs));
check("the copy is reported", field(out4, "EZ_ICON") === "/tmp/apl-ez-icon.png", field(out4, "EZ_ICON"));

/* His 8.9.302 report: the card shows the name and the time only, no picture. One build carries
   three ways to send it, chosen from the settings, so this screen answers which one it reads. */
const dIn = sandbox("(11,)");
const outIn = run(dIn, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(icon), EZ_IMGMODE: "inline" });
const gvIn = fs.readFileSync(path.join(dIn, "gv.txt"), "utf8");
const ibIn = decodeBundle(/34: <'([^']*)'>/.exec(gvIn)[1]);
check("inline sends the picture itself as a data URI",
    ibIn.md5ok && ibIn.pairs.length === 1 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(ibIn.pairs[0].val),
    JSON.stringify(ibIn.pairs).slice(0, 120));
check("and it says which mode went out", field(outIn, "EZ_IMG_MODE") === "inline", field(outIn, "EZ_IMG_MODE"));

const dNat = sandbox("(11,)");
const outNat = run(dNat, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(icon), EZ_IMGMODE: "native" });
const gvNat = fs.readFileSync(path.join(dNat, "gv.txt"), "utf8");
check("native sends the path as a plain string", /34: <'\/tmp\/apl-ez-icon\.png'>/.test(gvNat), (/34: <'[^']*'>/.exec(gvNat) || [""])[0]);
check("and it says which mode went out there too", field(outNat, "EZ_IMG_MODE") === "native", field(outNat, "EZ_IMG_MODE"));

const dPath = sandbox("(11,)");
const outPath = run(dPath, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(icon) });
check("path stays the default when nothing says otherwise", field(outPath, "EZ_IMG_MODE") === "path", field(outPath, "EZ_IMG_MODE"));

// 3b. v8.9.333: the icon path is only handed to the card when the copy really exists
const iconSrc = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ezicon-")), "cam.jpg");
fs.writeFileSync(iconSrc, Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 3)]));
const d8 = sandbox("(31,)");
const out8 = run(d8, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(iconSrc), EZ_IMGMODE: "path" });
const gv8 = fs.readFileSync(path.join(d8, "gv.txt"), "utf8");
check("an existing picture is copied and its path is what the card carries", /34: <'[^']{20,}'>/.test(gv8) && field(out8, "EZ_ICON") === "/tmp/apl-ez-icon.jpg", field(out8, "EZ_ICON"));
check("and the copy's own label is reported", /EZ_ICON_SMACK=/.test(out8), field(out8, "EZ_ICON_SMACK"));
check("the card script leaves no bundle or output file behind", !fs.existsSync("/tmp/apl-ez-noti.raw") && !fs.existsSync("/tmp/apl-ez-noti.gv"), "leftover");
check("and it makes them private before it uses them", /chmod 600 " raw/.test(fs.readFileSync(AWK, "utf8")) && /chmod 600 " gv/.test(fs.readFileSync(AWK, "utf8")), "no chmod 600");
/* v8.9.334: the icon copy stays 0644 on purpose - the viewer is a separate process and reads it
   from /tmp; at 0600 it cannot open it and the card loses its picture. The camera picture and the
   raw card files are private instead. */
check("the icon copy stays readable by the viewer (0644)", /chmod 644 " tmp/.test(fs.readFileSync(AWK, "utf8")), "icon mode");
const d9 = sandbox("(32,)");
const out9 = run(d9, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc("/tmp/apl-ez-missing-" + Date.now() + ".jpg"), EZ_IMGMODE: "path" });
const gv9 = fs.readFileSync(path.join(d9, "gv.txt"), "utf8");
check("a picture path that leads nowhere leaves key 34 out", /34: <''>/.test(gv9), gv9.slice(-280));
check("and it is written down as missing", /EZ_ICON_MISSING=/.test(out9), "no EZ_ICON_MISSING");

// 4. defaults
const d3 = sandbox("(9,)");
const out3 = run(d3, { EZ_T: enc("x"), EZ_M: enc("y") });
check("no setting means 10 s on screen", /63: <10>/.test(fs.readFileSync(path.join(d3, "gv.txt"), "utf8")));
const gv3 = fs.readFileSync(path.join(d3, "gv.txt"), "utf8");
check("the card is silent and still by default", /57: <0>, 58: <0>/.test(gv3), gv3.slice(0, 300));
check("the default is reported as off", field(out3, "EZ_SOUND") === "off" && field(out3, "EZ_VIB") === "off", field(out3, "EZ_SOUND") + "/" + field(out3, "EZ_VIB"));

// 7. v8.9.329: a camera card is silent always - EZ_S=1 changes nothing, 57 stays 0
const d7 = sandbox("(21,)");
const out7 = run(d7, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_S: "1", EZ_VIB: "1" });
const gv7 = fs.readFileSync(path.join(d7, "gv.txt"), "utf8");
check("a request for sound is ignored: the card's sound field stays 0", /57: <0>/.test(gv7), gv7.slice(0, 300));
check("vibration on sets the card's vibration field", /58: <1>/.test(gv7), gv7.slice(0, 300));
check("the card is reported silent whatever was asked", field(out7, "EZ_SOUND") === "off" && field(out7, "EZ_VIB") === "on", field(out7, "EZ_SOUND") + "/" + field(out7, "EZ_VIB"));
var dt7 = /63: <(\d+)>, 64: <(\d+)>/.exec(gv7) || [];
check("the delete timeout equals the display time", dt7[1] && dt7[1] === dt7[2], String(dt7[1]) + "/" + String(dt7[2]));
check("the card still carries its text with sound on", /30: <'[^']{40,}'>/.test(gv7), gv7.slice(0, 200));
check("a missing label falls back to the label 8.9.282 posted from",
    field(out3, "EZ_SMACK") === "User::Pkg::APLMusalla" && field(out3, "EZ_ID") === "9", field(out3, "EZ_SMACK"));
check("the first label tried is the app's own, not the directory's ::RO label",
    /^EZ_TRY=User::Pkg::APLMusalla rc=0 proc=\S* id=9$/m.test(out3), field(out3, "EZ_TRY"));

// 5. the chain: the first label is refused, the next one is accepted
const d5 = sandboxSeq([
    { answer: "Error: GDBus.Error:org.freedesktop.DBus.Error.AccessDenied: denied by policy", rc: 1 },
    { answer: "(77,)", rc: 0 }
]);
const out5 = run(d5, { EZ_T: enc("x"), EZ_M: enc("y") });
const tries5 = (out5.match(/^EZ_TRY=.*$/gm) || []);
check("a refused label is followed by the next candidate", tries5.length === 2, tries5.join(" | "));
check("the label that was accepted is the one reported", field(out5, "EZ_SMACK") === "_" && field(out5, "EZ_ID") === "77", field(out5, "EZ_SMACK"));
check("the refused attempt keeps its own exit code in the chain", /^EZ_TRY=User::Pkg::APLMusalla rc=1 /m.test(out5), tries5[0]);

// 6. every label refused: the last refusal is what the screen shows, no viewer
const d6 = sandbox("Error: GDBus.Error:org.freedesktop.DBus.Error.AccessDenied: denied by policy", 1);
const out6 = run(d6, { EZ_T: enc("x"), EZ_M: enc("y") });
check("all labels refused means no id", field(out6, "EZ_ID") === "", field(out6, "EZ_ID"));
check("all labels refused keeps the real refusal text", /AccessDenied/.test(field(out6, "EZ_DBUS_OUT") || ""), field(out6, "EZ_DBUS_OUT"));
check("all labels refused opens no viewer", !fs.existsSync(path.join(d6, "launch.txt")));
check("the script route is tried and reported when the labels fail", /^EZ_SCRIPT=rc=/m.test(out6), field(out6, "EZ_SCRIPT"));

/* v8.9.350 (a reviewer's own sequence): PNG, then JPG, then PNG, then a card with no picture.
   After each picture card exactly one extension is on disk and it is the right one; after the card with
   no picture there is no file at all. Before this, a JPG after a PNG left both, and a card with no
   picture left the previous copy - and the bridge measured the stale one. */
function wipe() { try { fs.unlinkSync("/tmp/apl-ez-icon.jpg"); } catch (e) {} try { fs.unlinkSync("/tmp/apl-ez-icon.png"); } catch (e) {} }
var png = path.join(os.tmpdir(), "ez-seq.png"), jpg = path.join(os.tmpdir(), "ez-seq.jpg");
fs.writeFileSync(png, Buffer.from("89504e470d0a1a0a", "hex"));
fs.writeFileSync(jpg, Buffer.from("ffd8ffe000104a464946", "hex"));
var dSeq = sandbox("(11,)");
wipe();
run(dSeq, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(png) });
check("after a PNG card only the PNG copy is there", fs.existsSync("/tmp/apl-ez-icon.png") && !fs.existsSync("/tmp/apl-ez-icon.jpg"));
run(dSeq, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(jpg) });
check("after a JPG card only the JPG copy is there", fs.existsSync("/tmp/apl-ez-icon.jpg") && !fs.existsSync("/tmp/apl-ez-icon.png"));
run(dSeq, { EZ_T: enc("x"), EZ_M: enc("y"), EZ_I: enc(png) });
check("PNG again: only the PNG copy is there", fs.existsSync("/tmp/apl-ez-icon.png") && !fs.existsSync("/tmp/apl-ez-icon.jpg"));
run(dSeq, { EZ_T: enc("x"), EZ_M: enc("y") });
check("a card with no picture leaves no copy at all", !fs.existsSync("/tmp/apl-ez-icon.png") && !fs.existsSync("/tmp/apl-ez-icon.jpg"));
wipe();
console.log((fail ? "FAIL " : "") + "ezviz-notify: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
