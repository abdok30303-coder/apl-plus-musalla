/* v8.9.340 — the receiver only listens when a phone is paired, or while a pairing window is open.
 * His decision: camera notifications are on by default, but a TV nobody paired runs no bridge at all -
 * no listener, no root calls, no timer work. The window is the one exception, because the code a first
 * phone is given is answered on this port; without it no phone could ever pair.
 * This runs the real bridge/service.js EZVIZ block and asks it in each of the four states. */
var fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), http = require("http"), crypto = require("crypto");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var a = SRC.indexOf("/* #root-call-begin"), b = SRC.indexOf("/* #root-call-end */");
var start = SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end = SRC.indexOf("module.exports.onStart = function () {");
if (a < 0 || b < a || start < 0 || end < start) { console.log("FAIL  the blocks are where the test expects them"); process.exit(1); }
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezgate-"));
var block = SRC.slice(a, b) + "\n" + SRC.slice(start, end);
var paths = { EZ_CFG: "cfg.json", EZ_CFG_APP: "app/cfg.json", EZ_TOKENS: "tokens.json", EZ_TOKENS_OLD: "tokens-old.json", EZ_PAIR_REQ: "pair-request", EZ_IMG: "cam.jpg" };
Object.keys(paths).forEach(function (k) {
    block = block.replace(new RegExp('var ' + k + ' = "[^"]+";'), 'var ' + k + ' = "' + dir + '/' + paths[k] + '";');
});
fs.mkdirSync(path.join(dir, "app"), { recursive: true });

var ctx = {
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date, console: console,
    errorLog: [], noteBridgeError: function () {}, packageRoots: function () { return ["/opt/usr/apps/APLMusalla"]; },
    forwardToVetro: function (m, p, bd, t, cb) { if (cb) setTimeout(function () { cb(new Error("timeout"), 0, ""); }, 1); }
};
ctx.global = ctx;
vm.runInNewContext(block + "\n;this.ezTick=ezTick;this.ezStatus=ezStatus;this.ezStop=ezStop;this.ezSetMem=function(c){ezMemCfg=c;};this.ezWriteTokens=ezWriteTokens;this.ezClearTokens=function(){ezMemTokens=[];};", ctx);

var pass = 0, fail = 0;
function check(name, cond, detail) { if (cond) { pass++; console.log("PASS  " + name); } else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); } }
function cfg(o) {
    var t = JSON.stringify(o);
    fs.mkdirSync(path.join(dir, "app"), { recursive: true });
    fs.writeFileSync(path.join(dir, "app", "cfg.json"), t);
    fs.writeFileSync(path.join(dir, "cfg.json"), t);
}
var PORT = 19100 + Math.floor(Math.random() * 300);

(async function () {
    /* 1. on by default, but nobody paired and no window: nothing runs */
    fs.writeFileSync(path.join(dir, "tokens.json"), "[]");
    fs.writeFileSync(path.join(dir, "tokens-old.json"), "[]");
    cfg({ port: PORT, hide: 8, code: "", codeExp: 0 });
    ctx.ezSetMem(null); ctx.ezTick();
    await new Promise(r => setTimeout(r, 250));
    var st = ctx.ezStatus();
    check("no phone paired and no window: the listener is not running", st.running === false, JSON.stringify(st));
    check("and the reason is the pairing, not a broken listener", st.why === "no phone paired", st.why);
    check("the feature still reads as on (the default)", st.enabled === true, String(st.enabled));

    /* 2. a pairing window opens: it listens, because that is how the first phone gets in */
    cfg({ port: PORT, hide: 8, code: "135790", codeExp: Date.now() + 300000 });
    ctx.ezSetMem(null); ctx.ezTick();
    await new Promise(r => setTimeout(r, 400));
    check("a pairing window opens the listener", ctx.ezStatus().running === true, JSON.stringify(ctx.ezStatus()));

    /* 3. the window closes with nobody paired: it stops again */
    cfg({ port: PORT, hide: 8, code: "", codeExp: 0 });
    ctx.ezSetMem(null); ctx.ezTick();
    await new Promise(r => setTimeout(r, 250));
    check("the window closing stops it again", ctx.ezStatus().running === false, JSON.stringify(ctx.ezStatus()));

    /* 4. a paired phone keeps it up */
    fs.writeFileSync(path.join(dir, "tokens.json"), JSON.stringify([{ token: "b".repeat(48), name: "phone", at: Date.now() }]));
    ctx.ezSetMem(null); ctx.ezTick();
    await new Promise(r => setTimeout(r, 400));
    check("a paired phone keeps the listener up", ctx.ezStatus().running === true, JSON.stringify(ctx.ezStatus()));

    /* 5. an explicit off wins over everything */
    cfg({ enabled: false, port: PORT, hide: 8, code: "", codeExp: 0 });
    ctx.ezSetMem(null); ctx.ezTick();
    await new Promise(r => setTimeout(r, 250));
    var st5 = ctx.ezStatus();
    check("an explicit off stops it even when paired", st5.running === false, JSON.stringify(st5));
    check("and the reason says the feature is off", st5.why === "the feature is off", st5.why);

    ctx.ezStop();
    console.log("ez-pair-gate: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
}());
