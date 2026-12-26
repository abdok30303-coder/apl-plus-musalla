/* An app installed from a computer or a community catalogue must appear in the launcher's list,
   and Samsung's own services must not. This loads the real js/apps.js and checks the rule by ID:
   a name alone is not proof, because decorate() renames whatever it takes for the store, so a
   name-based check let the 8.9.310 fault through (his 25 Dec report). */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");
/* The catalogue carries the named Samsung apps (TV Plus among them), and the rule consults it
   before SYSTEM_ID. Without it, a test would call TV Plus a service. */
var CATALOG = fs.readFileSync(path.join(__dirname, "..", "app", "js", "catalog.js"), "utf8");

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
        APL_KEYS: { FAVORITES: [] }, APL_CATALOG: [], APL_ASSET: function (p) { return p; },
        i18n: { t: function (s) { return s; } },
        document: { createElement: function () { return { style: {}, classList: { add: function () {}, remove: function () {} }, appendChild: function () {}, setAttribute: function () {}, addEventListener: function () {} }; }, head: { appendChild: function () {} }, body: { appendChild: function () {} }, getElementById: function () { return null; }, addEventListener: function () {} },
        btoa: function (x) { return Buffer.from(x, "binary").toString("base64"); },
        Intl: Intl,
        Audio: function () { return { play: function () {}, pause: function () {} }; },
        addEventListener: function () {}, removeEventListener: function () {},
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
    vm.runInNewContext(CATALOG, window);
    vm.runInNewContext(SRC, window);
    return window.APL;
}

function ids(api, list) {
    var out = api.fromList(list);
    return { shown: out.map(function (a) { return a.id; }), systems: (api.systemApps() || []).map(function (a) { return a.id; }) };
}
function item(id, name, show) { return { id: id, name: name || ("App " + id), iconPath: null, show: show === undefined ? true : show }; }

(async function () {
    /* 1. the whole list at once: what appears, what is filed away, what is dropped outright */
    var main = load([
        item("co.tbrkr.herald.tv", "Herald"),
        item("M7ClockOv1.clock", "Overlay Clock"),
        item("111299001912", "YouTube"),
        item("com.samsung.tv.store", "Apps"),
        item("com.example.store", "Example Store"),
        item("com.sec.tvplus", "TV Plus"),
        item("com.samsungapps.something", "Samsung Apps Service"),
        item("com.sec.spp.push", "Samsung Push Service"),
        item("com.sec.android.app.sbrowser", "Internet"),
        item("com.samsung.dtv.x.service", "A Service"),
        item("org.tizen.x.plugin", "A Plugin"),
        item("PlainWord", "Plain"),
        item("com.example.hidden", "Hidden", false)
    ]);
    var m = ids(main, [
        item("co.tbrkr.herald.tv", "Herald"), item("M7ClockOv1.clock", "Overlay Clock"),
        item("111299001912", "YouTube"), item("com.samsung.tv.store", "Apps"),
        item("com.example.store", "Example Store"), item("com.sec.tvplus", "TV Plus"),
        item("com.samsungapps.something", "Samsung Apps Service"), item("com.sec.spp.push", "Samsung Push Service"),
        item("com.sec.android.app.sbrowser", "Internet"), item("com.samsung.dtv.x.service", "A Service"),
        item("org.tizen.x.plugin", "A Plugin"), item("PlainWord", "Plain"), item("com.example.hidden", "Hidden", false)
    ]);
    function has(arr, id) { return arr.indexOf(id) !== -1; }
    check("1 herald (3-part id) shows", has(m.shown, "co.tbrkr.herald.tv"), m.shown.join(","));
    check("2 M7ClockOv1.clock shows", has(m.shown, "M7ClockOv1.clock"), m.shown.join(","));
    check("3 a numeric store id shows", has(m.shown, "111299001912"), m.shown.join(","));
    check("4 com.samsung.tv.store shows", has(m.shown, "com.samsung.tv.store"), m.shown.join(","));
    check("5 com.example.store shows", has(m.shown, "com.example.store"), m.shown.join(","));
    check("6 com.sec.tvplus named TV Plus shows", has(m.shown, "com.sec.tvplus"), m.shown.join(","));
    check("7 a com.samsungapps service is hidden", !has(m.shown, "com.samsungapps.something"), m.shown.join(","));
    check("8 and it is kept under System Components", has(m.systems, "com.samsungapps.something"), m.systems.join(","));
    check("9 com.sec.spp.push is hidden", !has(m.shown, "com.sec.spp.push"), m.shown.join(","));
    check("10 and kept under System Components", has(m.systems, "com.sec.spp.push"), m.systems.join(","));
    check("11 the preinstalled browser is hidden", !has(m.shown, "com.sec.android.app.sbrowser"), m.shown.join(","));
    check("12 a dtv service is hidden", !has(m.shown, "com.samsung.dtv.x.service"), m.shown.join(","));
    check("13 a Tizen plugin is hidden", !has(m.shown, "org.tizen.x.plugin"), m.shown.join(","));
    check("14 an id with no dot is hidden", !has(m.shown, "PlainWord"), m.shown.join(","));
    check("15 show:false is hidden", !has(m.shown, "com.example.hidden"), m.shown.join(","));

    /* 2. a store id on its own still takes the store tile */
    var soloStore = load([item("com.samsungapps.tvstore", "TV Store")]);
    var s1 = ids(soloStore, [item("com.samsungapps.tvstore", "TV Store")]);
    check("16 com.samsungapps.tvstore alone is the store tile", has(s1.shown, "com.samsungapps.tvstore"), s1.shown.join(","));
    var soloA = load([item("com.samsungapps.a.store", "Apps Store")]);
    var s2 = ids(soloA, [item("com.samsungapps.a.store", "Apps Store")]);
    check("17 com.samsungapps.a.store alone is the store tile", has(s2.shown, "com.samsungapps.a.store"), s2.shown.join(","));

    /* 3. two store entries: one tile, the Samsung store wins */
    var two = load([item("com.samsung.tv.store", "Apps"), item("com.samsungapps.a.store", "Apps Store")]);
    var s3 = ids(two, [item("com.samsung.tv.store", "Apps"), item("com.samsungapps.a.store", "Apps Store")]);
    check("18 two store ids give one tile, com.samsung.tv.store", has(s3.shown, "com.samsung.tv.store") && !has(s3.shown, "com.samsungapps.a.store"), s3.shown.join(","));

    /* 4. the store-word family: only a name that really ends in store is a store */
    var family = ["com.samsungapps.store", "com.samsungapps.appstore", "com.samsungapps.storemanager",
                  "com.samsungapps.storeinstall", "com.samsungapps.storeService", "com.samsungapps.restore",
                  "com.samsungapps.datastore"];
    family.forEach(function (id, i) {
        var api = load([item(id, "x")]);
        var r = ids(api, [item(id, "x")]);
        var isStore = /(^|\.)(?:tv|app|a)?store$/.test(id);
        if (isStore) check("19." + i + " " + id + " is a store", has(r.shown, id), r.shown.join(","));
        else check("19." + i + " " + id + " is not a store", !has(r.shown, id), r.shown.join(","));
    });

    /* 4b. the org.volt alternative must be closed at the end: org.volt.apps is the store,
       org.volt.appsync and org.volt.appstore are not (found on review, 25 Dec). */
    var volt = ["org.volt.apps", "org.volt.appsync", "org.volt.appstore", "org.volt.apps.extra"];
    volt.forEach(function (id, i) {
        var api = load([item(id, "x")]);
        var r = ids(api, [item(id, "x")]);
        var isStore = id === "org.volt.apps";
        if (isStore) check("4b." + i + " " + id + " is the store", has(r.shown, id), r.shown.join(","));
        else check("4b." + i + " " + id + " is not the store", !has(r.shown, id), r.shown.join(","));
    });

    /* 5. the wider rule is not a door */
    var odd = load([item("12345", "Short number"), item("com.example", "Two parts"), item("a1.b2", "Short but valid")]);
    var o = ids(odd, [item("12345", "Short number"), item("com.example", "Two parts"), item("a1.b2", "Short but valid")]);
    check("20 a short number is not a Samsung app", !has(o.shown, "12345"), o.shown.join(","));
    check("21 a two-part valid id is a real app", has(o.shown, "com.example"), o.shown.join(","));
    check("22 a short but valid id is a real app", has(o.shown, "a1.b2"), o.shown.join(","));

    console.log((fail > 0 ? "FAIL " : "") + "apps-installed-ids: " + pass + " passed, " + fail + " failed");
    process.exit(fail > 0 ? 1 : 0);
})();
