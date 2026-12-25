/* An app installed from a computer or a community catalogue must appear in the launcher's list.
   The rule that decides "a real app" used to demand a ten-character first part, which is the
   shape of a store id only: co.tbrkr.herald.tv and M7ClockOv1.clock were filed as system
   components and never shown (his 25 Dec report). This loads the real js/apps.js and checks the
   rule through the list it produces. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}

function load(list) {
    var window = {
        APL_BUILD: { version: "test" },
        APL_ERRLOG: [],
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        setTimeout: function (fn) { return 1; },
        setInterval: function () { return 1; },
        clearTimeout: function () {}, clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            toast: function () {},
            sys: { pref: function () { return null; }, setPref: function () {}, exec: function () { return Promise.resolve({ output: "" }); } }
        },
        tizen: {
            application: {
                getAppsInfo: function (ok) { ok(list); },
                getAppInfo: function (id, ok) { ok(list[0]); }
            }
        }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return window.APL;
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }

(async function () {
    var apps = load([
        { id: "co.tbrkr.herald.tv", name: "Herald", show: true },
        { id: "M7ClockOv1.clock", name: "Overlay Clock", show: true },
        { id: "111299001912", name: "YouTube", show: true },
        { id: "com.samsung.tv.store", name: "Apps", show: true },
        { id: "com.samsung.dtv.some.service", name: "Internal Service", show: true },
        { id: "org.tizen.something.plugin", name: "A Plugin", show: true },
        { id: "com.example.hidden", name: "Hidden", show: false }
    ]);
    var out = await apps.appsInfo();
    var names = (apps.fromList ? apps.fromList(out) : []).map(function (a) { return a.name; });
    check("a catalogue app with a short first part appears", names.indexOf("Herald") !== -1, names.join(","));
    check("an overlay app with a mixed id appears", names.indexOf("Overlay Clock") !== -1, names.join(","));
    check("a store app still appears", names.indexOf("YouTube") !== -1, names.join(","));
    check("a Samsung internal service still does not", names.indexOf("Internal Service") === -1, names.join(","));
    check("a Tizen plugin still does not", names.indexOf("A Plugin") === -1, names.join(","));
    check("an app the screen says is not shown stays out", names.indexOf("Hidden") === -1, names.join(","));

    /* The wider rule must not become a door for anything: no dot at all, a bare word, or an id
       that is only a number too short to be a Samsung app still has to be refused. */
    var oddApps = load([
        { id: "PlainWord", name: "Plain", show: true },
        { id: "com.example", name: "Two parts", show: true },
        { id: "12345", name: "Short number", show: true },
        { id: "a1.b2", name: "Short but valid", show: true }
    ]);
    var oddOut = await oddApps.appsInfo();
    var odd = (oddApps.fromList ? oddApps.fromList(oddOut) : []).map(function (a) { return a.name; });
    check("an id with no dot is still refused", odd.indexOf("Plain") === -1, odd.join(","));
    check("a two-part id with a valid shape is a real app", odd.indexOf("Two parts") !== -1, odd.join(","));
    check("a short number is not a Samsung app", odd.indexOf("Short number") === -1, odd.join(","));
    check("a short but valid id is a real app", odd.indexOf("Short but valid") !== -1, odd.join(","));
    console.log((fail > 0 ? "FAIL " : "") + "apps-installed-ids: " + pass + " passed, " + fail + " failed");
    process.exit(fail > 0 ? 1 : 0);
})();
