/* v8.9.130: the code that opens the HDMI cover. Three things are checked here, in the order they matter:
   the stored value is not the code, the pad takes digits and cancels on Back, and the cover does not come off
   (nor does the setting change) until the right code is typed - while a screen with no code saved is never
   trapped behind a lock that has no key. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var root = path.join(__dirname, "..", "app", "js");
var LOCK = fs.readFileSync(path.join(root, "cover-lock.js"), "utf8");
var PAD = fs.readFileSync(path.join(root, "pin-pad.js"), "utf8");
var COVER = fs.readFileSync(path.join(root, "hdmi-cover.js"), "utf8");
var TREE = fs.readFileSync(path.join(root, "settings-tree.js"), "utf8");

/* ---------- a DOM small enough to run these three files and nothing more ---------- */
function cl() {
    var s = {};
    return {
        add: function (c) { s[c] = 1; }, remove: function (c) { delete s[c]; },
        contains: function (c) { return !!s[c]; }, toggle: function (c) { s[c] ? delete s[c] : s[c] = 1; }
    };
}
function mkEl(tag) {
    var e = {
        tagName: String(tag).toUpperCase(), children: [], parentNode: null, className: "", id: "",
        textContent: "", style: {}, attrs: {}, _html: ""
    };
    e.classList = cl();
    e.setAttribute = function (k, v) { e.attrs[k] = String(v); };
    e.getAttribute = function (k) { return e.attrs[k] === undefined ? null : e.attrs[k]; };
    e.hasAttribute = function (k) { return e.attrs[k] !== undefined; };
    e.appendChild = function (c) { c.parentNode = e; e.children.push(c); return c; };
    e.removeChild = function (c) { var i = e.children.indexOf(c); if (i >= 0) e.children.splice(i, 1); c.parentNode = null; return c; };
    e.contains = function (c) { return e.children.indexOf(c) >= 0; };
    e.focus = function () {};
    e.addEventListener = function () {};
    Object.defineProperty(e, "innerHTML", { get: function () { return e._html; }, set: function (v) { e._html = v; } });
    return e;
}
function mkDoc() {
    var body = mkEl("body");
    return {
        body: body, documentElement: mkEl("html"), activeElement: null,
        createElement: function (t) { return mkEl(t); },
        getElementById: function (id) {
            var find = function (n) {
                if (n.id === id) return n;
                for (var i = 0; i < n.children.length; i++) { var r = find(n.children[i]); if (r) return r; }
                return null;
            };
            return find(body);
        },
        addEventListener: function () {}
    };
}
function mkStorage() {
    var m = {};
    return {
        getItem: function (k) { return m[k] === undefined ? null : m[k]; },
        setItem: function (k, v) { m[k] = String(v); },
        removeItem: function (k) { delete m[k]; },
        _dump: function () { return JSON.stringify(m); }
    };
}
function flush() {
    return new Promise(function (r) { setImmediate(r); }).then(function () { return new Promise(function (r2) { setImmediate(r2); }); })
        .then(function () { return new Promise(function (r3) { setImmediate(r3); }); });
}

function Nav(o) { this.opts = o || {}; this.tiles = []; this.index = -1; }
Nav.prototype.setTiles = function (t) { this.tiles = t; this.index = 0; };
Nav.prototype.focus = function (i) { this.index = i; };
Nav.prototype.current = function () { return this.tiles[this.index] || null; };

/* ---------- the three modules, loaded together ---------- */
function load(o) {
    o = o || {};
    var doc = mkDoc(), store = o.store || mkStorage(), asked = [], toasts = [], prefs = o.prefs || {};
    var ends = 0, begins = 0, steps = [];
    var window = { localStorage: store, document: doc, setTimeout: function (f) { f(); }, Promise: Promise, JSON: JSON, Math: Math,
                   String: String, Number: Number, isFinite: isFinite, Uint8Array: Uint8Array, Date: Date };
    var APL = {
        t: function (t, p) { if (!p) return t; return String(t).replace(/\{(\w+)\}/g, function (m, k) { return p[k] !== undefined ? p[k] : m; }); },
        toast: function (m) { toasts.push(m); },
        Nav: Nav,
        pushNav: function () {}, popNav: function () {},
        settings: { open: function () { steps.push("settings-open"); } },
        sys: {
            pref: function (k) { return prefs[k]; },
            setPref: function (k, v) { prefs[k] = v; },
            noteSourceStep: function (s, i) { steps.push(s); },
            coverBegin: function () { begins++; return o.beginFails ? Promise.reject(new Error("tvwindow refused")) : Promise.resolve({ ok: true }); },
            coverEnd: function () { ends++; return Promise.resolve({ ok: true }); },
            coverColours: { black: "0, 0, 0", navy: "11, 18, 32", gray: "26, 26, 29" }
        }
    };
    window.APL = APL;
    var ctx = vm.createContext(window);
    ctx.window = window;
    ctx.document = doc;
    vm.runInContext(LOCK, ctx);
    vm.runInContext(PAD, ctx);
    if (o.pinAnswers) {
        /* the pad is answered by the test, so the cover's gate can be read on its own */
        var queue = o.pinAnswers.slice();
        var askedCalls = [];
        APL.pinPad = {
            ask: function (a) { askedCalls.push({ kind: "ask", opts: a }); return Promise.resolve(queue.length ? queue.shift() : null); },
            setup: function () { askedCalls.push({ kind: "setup" }); return Promise.resolve(queue.length ? queue.shift() : null); },
            isOpen: function () { return false; }
        };
        ctx.APL.pinPad = APL.pinPad;
        asked = askedCalls;
    }
    vm.runInContext(COVER, ctx);
    return { APL: APL, doc: doc, store: store, prefs: prefs, toasts: toasts, asked: asked, steps: steps,
             ends: function () { return ends; }, begins: function () { return begins; } };
}

/* ================= A. the stored value is not the code ================= */
(async function () {
    var a = load({});
    var lock = a.APL.coverLock;
    assert.strictEqual(lock.isSet(), false, "nothing is set on a fresh screen");
    assert.strictEqual(lock.unlocked(), true, "no code saved: the cover is not held behind a lock with no key");
    assert.strictEqual(await lock.set("1234"), true, "the code is saved");
    assert.strictEqual(lock.isSet(), true, "a code is there now");
    var raw = a.store.getItem("apl.coverPin");
    assert(raw && raw.indexOf("1234") === -1, "the code itself is nowhere in storage: " + raw);
    var o = JSON.parse(raw);
    assert.strictEqual(o.v, 2, "the record is versioned");
    assert.strictEqual(o.h.length, 64, "a sha-256 digest is what is kept");
    assert(o.s && o.s.length === 32, "a random salt per screen is kept beside it");
    assert(o.i >= 500, "the rounds are recorded, so a later build can still verify");
    assert(o.alg === "sha256" || o.alg === "pbkdf2", "the algorithm is recorded: " + o.alg);
    assert.strictEqual(await lock.verify("1235"), false, "a wrong code is refused");
    assert.strictEqual(await lock.verify("1234"), true, "the right code is accepted");
    assert.strictEqual(lock.unlocked(), true, "and the session is open after it");
    lock.lock();
    assert.strictEqual(lock.unlocked(), false, "closing the session takes it back");
    /* two screens with the same code do not store the same value */
    var b = load({});
    await b.APL.coverLock.set("1234");
    assert.notStrictEqual(JSON.parse(b.store.getItem("apl.coverPin")).h, o.h, "the same code on another screen hashes differently (salt)");
    lock.clear();
    assert.strictEqual(lock.isSet(), false, "clearing the code leaves nothing behind");
    assert.strictEqual(lock.unlocked(), true, "and with no code the cover opens again");

    /* the digest itself, against the published vector */
    assert.strictEqual(lock._sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha-256 of 'abc'");
    assert.strictEqual(lock._sha256(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "sha-256 of the empty string");
})();

/* ================= B. the pad: digits, auto-submit, Delete, Back ================= */
(async function () {
    var a = load({});
    var pushed = null;
    a.APL.pushNav = function (n) { pushed = n; };

    var p = a.APL.pinPad.ask({ title: "Enter the code" });
    assert(pushed, "the pad takes the keys while it is open");
    var padRoot = a.doc.getElementById("pinPad");
    assert(padRoot, "the pad is on the page");
    var all = [];
    (function walk(n) { all.push(n); (n.children || []).forEach(walk); })(padRoot);
    var labels = all.map(function (n) { return n.attrs && n.attrs["data-k"]; }).filter(Boolean);
    assert.deepStrictEqual(labels, ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"], "the twelve keys are there, in reading order");

    /* every line of text takes its own direction, so an English line in the Arabic interface keeps its full stop */
    var isolated = all.filter(function (n) { return n.attrs && n.attrs.dir === "auto"; });
    assert(isolated.length >= 4, "title, subtitle, message and hint each carry dir=auto (got " + isolated.length + ")");

    assert.strictEqual(pushed.opts.onKey(49), true, "a digit from the remote is taken by the pad, not by the screen behind it");
    assert.strictEqual(pushed.opts.onKey(32), false, "other keys still reach the screen behind");
    pushed.opts.onKey(50); pushed.opts.onKey(51); pushed.opts.onKey(52);
    assert.strictEqual(await p, "1234", "four digits answer the pad on the last one");
    assert.strictEqual(a.APL.pinPad.isOpen(), false, "and the pad closes itself");
    assert.strictEqual(a.doc.getElementById("pinPad"), null, "and leaves nothing on the page");

    /* Back cancels and answers nothing */
    var p2 = a.APL.pinPad.ask({ title: "Enter the code" });
    pushed.opts.onBack();
    assert.strictEqual(await p2, null, "Back gives null, not a wrong code");
    assert.strictEqual(a.APL.pinPad.isOpen(), false, "the pad is gone after Back");

    /* Delete takes a digit back */
    var p3 = a.APL.pinPad.ask({ title: "Enter the code" });
    pushed.opts.onKey(49); pushed.opts.onKey(50); pushed.opts.onKey(8);
    pushed.opts.onKey(57); pushed.opts.onKey(56); pushed.opts.onKey(55);
    assert.strictEqual(await p3, "1987", "Delete removed the 2");

    /* setup asks twice, and a mismatch starts over instead of saving a code nobody knows */
    var s1 = a.APL.pinPad.setup();
    pushed.opts.onKey(49); pushed.opts.onKey(49); pushed.opts.onKey(49); pushed.opts.onKey(49);
    await flush();
    pushed.opts.onKey(50); pushed.opts.onKey(50); pushed.opts.onKey(50); pushed.opts.onKey(50);
    await flush();
    assert.strictEqual(a.APL.pinPad.isOpen(), true, "a mismatch asks again rather than saving");
    pushed.opts.onKey(51); pushed.opts.onKey(51); pushed.opts.onKey(51); pushed.opts.onKey(51);
    await flush();
    pushed.opts.onKey(51); pushed.opts.onKey(51); pushed.opts.onKey(51); pushed.opts.onKey(51);
    assert.strictEqual(await s1, "3333", "the third pair matches and is the code");
    assert(a.toasts.length >= 1, "the mismatch was said out loud");
})();

/* ================= C. the cover does not come off without the code ================= */
(async function () {
    function openCover(a) {
        var nav = null;
        a.APL.pushNav = function (n) { nav = n; };
        a.APL.hdmiCover.open({ type: "HDMI", number: 1, sourceType: 13, name: "PC" }, function () { a.steps.push("fallback"); });
        return flush().then(function () {
            assert.strictEqual(a.APL.hdmiCover.isActive(), true, "the cover is up");
            assert(nav, "the cover took the keys");
            return nav;
        });
    }
    async function withCode(o) {
        var a = load(o);
        await a.APL.coverLock.set("1234");
        a.APL.coverLock.lock();
        return a;
    }

    /* the right code closes it, and the window goes with it */
    var c1 = await withCode({ pinAnswers: ["1234"] });
    var n1 = await openCover(c1);
    n1.opts.onBack();
    await flush();
    assert.strictEqual(c1.asked.length, 1, "Back asked for the code");
    assert.strictEqual(c1.asked[0].kind, "ask", "it asked for the existing code, it did not set a new one");
    assert.strictEqual(c1.APL.hdmiCover.isActive(), false, "the right code closed it");
    assert(c1.ends() >= 1, "and the window was taken down");
    assert(c1.steps.indexOf("overlay-unlock") >= 0, "the attempt is in the hand-off log");

    /* a wrong code keeps it up, says so, and asks again; cancelling leaves it up */
    var c2 = await withCode({ pinAnswers: ["0000", null] });
    var n2 = await openCover(c2);
    n2.opts.onBack();
    await flush();
    assert.strictEqual(c2.asked.length, 2, "a wrong code asks again instead of giving up");
    assert(c2.toasts.indexOf("Wrong code.") >= 0, "the wrong code was said out loud");
    assert.strictEqual(c2.APL.hdmiCover.isActive(), true, "and the cover is still up after Back on the second try");

    /* one button only, and it does the same as Back: there is no way off this screen without the code */
    var c3 = await withCode({ pinAnswers: [null] });
    var n3 = await openCover(c3);
    assert.strictEqual(n3.tiles.length, 1, "the cover screen has one button, the code-gated Close");
    var coverRoot = c3.doc.getElementById("hdmiCover");
    var texts = [];
    (function walk(n) { texts.push(String(n.textContent || "")); (n.children || []).forEach(walk); })(coverRoot);
    assert.strictEqual(texts.indexOf("Open the input without the cover"), -1, "the button that opened the input without the code is gone");
    assert(texts.indexOf("Close the cover") >= 0, "and the Close button is there");
    n3.opts.onSelect(0);
    await flush();
    assert.strictEqual(c3.asked.length, 1, "the Close button asked for the code too");
    assert.strictEqual(c3.APL.hdmiCover.isActive(), true, "and cancelling kept the cover");

    /* a screen with no code saved is never trapped */
    var c4 = load({});
    var n4 = await openCover(c4);
    n4.opts.onBack();
    await flush();
    assert.strictEqual(c4.APL.hdmiCover.isActive(), false, "with no code saved the cover closes straight away");
    assert.strictEqual(c4.asked.length, 0, "and nothing is asked");

    /* the page going to the background while the code screen is open: the pad goes with the cover, so nothing
       is left holding the remote on a page nobody can see */
    var c6 = await withCode({});
    var n6 = await openCover(c6);
    n6.opts.onBack();
    await flush();
    assert.strictEqual(c6.APL.pinPad.isOpen(), true, "the pad is open over the cover");
    c6.APL.hdmiCover.close("hidden");
    await flush();
    assert.strictEqual(c6.APL.pinPad.isOpen(), false, "closing the cover takes the pad with it");
    assert.strictEqual(c6.doc.getElementById("pinPad"), null, "and leaves nothing on the page");
    assert.strictEqual(c6.APL.hdmiCover.isActive(), false, "the cover is closed");

    /* the paths that are not the viewer's own - a failed window, the page going to the background - close it directly */
    var c5 = await withCode({});
    await openCover(c5);
    c5.APL.hdmiCover.close("hidden");
    await flush();
    assert.strictEqual(c5.APL.hdmiCover.isActive(), false, "an internal close is not held by the code");
    assert.strictEqual(c5.asked.length, 0, "and it does not open the pad over a page that is going away");
})();

/* ================= D. the setting: one option, code-gated both ways ================= */
(async function () {
    /* no code yet: setting one is what happens, and there is no fixed code in the app */
    var a = load({ pinAnswers: ["1234"] });
    a.APL.hdmiCover.toggleSetting();
    await flush();
    assert.strictEqual(a.asked[0].kind, "setup", "the first time the cover is turned on, the owner sets the code");
    assert.strictEqual(a.prefs.hdmiCover, true, "the cover is on");
    assert.strictEqual(a.APL.coverLock.isSet(), true, "and the code was saved");
    assert.strictEqual(a.steps.indexOf("settings-open") >= 0, true, "the menu is rebuilt so strength and colour appear");

    /* turning it off needs the same code; a wrong one, or Back, leaves the setting where it was */
    var b = load({ pinAnswers: ["9999", null] });
    await b.APL.coverLock.set("1234");
    b.APL.coverLock.lock();
    b.prefs.hdmiCover = true;
    b.APL.hdmiCover.toggleSetting();
    await flush();
    assert.strictEqual(b.asked[0].kind, "ask", "an existing code is asked for, not replaced");
    assert.strictEqual(b.prefs.hdmiCover, true, "a wrong code leaves the setting alone");
    assert.strictEqual(b.APL.coverLock.isSet(), true, "and the saved code is untouched");

    /* the right code turns it off */
    var c = load({ pinAnswers: ["1234"] });
    await c.APL.coverLock.set("1234");
    c.APL.coverLock.lock();
    c.prefs.hdmiCover = true;
    c.APL.hdmiCover.toggleSetting();
    await flush();
    assert.strictEqual(c.prefs.hdmiCover, false, "the right code turns it off");
    assert.strictEqual(c.steps.indexOf("settings-open") >= 0, true, "and the menu is rebuilt without the strength and colour rows");

    /* the cover is on and the session is locked: the menu's one row opens the session and leaves the cover on */
    var e = load({ pinAnswers: ["1234"] });
    await e.APL.coverLock.set("1234");
    e.APL.coverLock.lock();
    e.prefs.hdmiCover = true;
    e.APL.hdmiCover.unlockSettings();
    await flush();
    assert.strictEqual(e.asked.length, 1, "the code was asked for once");
    assert.strictEqual(e.prefs.hdmiCover, true, "and the cover stayed on");
    assert.strictEqual(e.APL.coverLock.unlocked(), true, "the session is open");
    assert.strictEqual(e.steps.indexOf("settings-open") >= 0, true, "the menu is rebuilt with the strength and colour rows");
    /* once the session is open, turning it off does not ask again */
    e.APL.hdmiCover.toggleSetting();
    await flush();
    assert.strictEqual(e.asked.length, 1, "no second prompt inside an open session");
    assert.strictEqual(e.prefs.hdmiCover, false, "the cover is off");

    /* Back at the set-up step leaves no code and no setting */
    var d = load({ pinAnswers: [null] });
    d.APL.hdmiCover.toggleSetting();
    await flush();
    assert.strictEqual(d.APL.coverLock.isSet(), false, "Back before a code is set saves nothing");
    assert.strictEqual(d.prefs.hdmiCover, undefined, "and the cover stays off");
})();

/* ================= E. when the TV refuses the window, the launcher stays (v8.9.132) ================= */
(async function () {
    /* 8.9.131 fell back to the usual route here, and on a screen with nothing coming in that put the TV on
       Samsung's "no signal" with the launcher gone. The cover path never switches the screen now. */
    var a = load({ beginFails: true });
    await a.APL.coverLock.set("1234");
    a.APL.coverLock.lock();
    a.APL.hdmiCover.open({ type: "HDMI", number: 1, sourceType: 13, name: "PC" }, function () { a.steps.push("fallback"); });
    await flush();
    assert.strictEqual(a.APL.hdmiCover.isActive(), false, "a refused window leaves no cover on screen");
    assert(a.steps.indexOf("overlay-kept-launcher") >= 0, "the reason is written into the hand-off log");
    assert.strictEqual(a.steps.indexOf("fallback"), -1, "the usual route never runs: the screen is not handed to the input");
    assert(a.steps.indexOf("overlay-fallback") === -1, "and the old fallback step is gone from the log");
    assert(a.toasts.indexOf("The cover could not be shown, so the launcher stays on screen.") >= 0, "and the viewer is told why the launcher is still there");
    assert(a.ends() >= 1, "the window is taken down");

    /* the pane is up before the picture arrives, and it is taken down again when nothing comes */
    assert.strictEqual(a.doc.body.classList.contains("hdmicov-on"), false, "the page is the launcher again");

    /* a good open closes its window exactly once, even if the code screen was used in between */
    var b = load({ pinAnswers: ["1234"] });
    await b.APL.coverLock.set("1234");
    b.APL.coverLock.lock();
    var nav = null;
    b.APL.pushNav = function (n) { nav = n; };
    b.APL.hdmiCover.open({ type: "HDMI", number: 1, sourceType: 13, name: "PC" }, function () {});
    await flush();
    var before = b.ends();
    nav.opts.onSelect(0);
    await flush();
    assert.strictEqual(b.ends() - before, 1, "one window taken down, not two");
    assert.strictEqual(b.APL.hdmiCover.isActive(), false, "and the cover is closed");

    /* the strength is read back inside 0-90 whatever is stored, because it is painted into a colour */
    var c = load({ prefs: { hdmiCoverDim: 500, hdmiCoverColor: "nope" } });
    var cn = null;
    c.APL.pushNav = function (n) { cn = n; };
    c.APL.hdmiCover.open({ type: "HDMI", number: 1, sourceType: 13, name: "PC" }, function () {});
    await flush();
    var paneEl = null;
    (function walk(n) { if (n.className === "hdmicov__pane") paneEl = n; (n.children || []).forEach(walk); })(c.doc.body);
    assert(paneEl, "the pane is on the page");
    assert(/rgba\(0, 0, 0, 0\.9\)/.test(paneEl.style.background), "a stored 500 is clamped to 90%, and an unknown colour falls back to black: " + paneEl.style.background);
})();

/* ================= F. the menu row the owner sees, in each of the three states ================= */
(function () {
    var i = TREE.indexOf("    var COVER_DETAIL = ["), j = TREE.indexOf("    function action(label, run, desc, icon) {");
    assert(i > 0 && j > i, "coverRows is found in settings-tree.js");
    function rows(prefOn, unlocked) {
        var out = { sys: { pref: function () { return prefOn; } },
                    APL: { t: function (x) { return x; }, coverLock: { unlocked: function () { return unlocked; } },
                           hdmiCover: { toggleSetting: function () {}, unlockSettings: function () {} } },
                    action: function (label, run, desc) { return { type: "action", label: label, run: run, desc: desc }; },
                    choice: function (label, key) { return { type: "choice", label: label, key: key }; } };
        vm.runInNewContext(TREE.slice(i, j) + "; this.coverRows = coverRows;", out);
        return out.coverRows();
    }
    var off = rows(false, true);
    assert.strictEqual(off.length, 2, "with the cover off: the switch-on row and the explanation row");
    assert.strictEqual(off[0].label, "Cover the HDMI Picture", "and it is the switch-on row");
    assert.strictEqual(typeof off[0].run, "function", "it is an action, not a plain switch that changes the setting on its own");
    assert(off[0].detail && off[0].detail.length === 5, "the row carries five short points, not the whole essay");
    assert(off[0].detail.some(function (x) { return /Source and Home keys/.test(x); }), "and it says the remote can still reach Samsung");
    assert.strictEqual(off[1].label, "How the cover behaves", "the second row opens the whole explanation");

    var locked = rows(true, false);
    assert.strictEqual(locked.length, 2, "while locked: the code row and the explanation, no strength or colour");
    assert.strictEqual(locked[0].label, "Open the cover settings", "and it is the row that asks for the code");
    assert.strictEqual(locked[0].label === "Turn the cover off", false, "it is not the switch-off row, so a press cannot turn the cover off by accident");

    var open = rows(true, true);
    assert.strictEqual(open.length, 4, "unlocked shows the explanation, the switch-off row, strength and colour");
    assert.strictEqual(open[1].label, "Turn the cover off", "the switch-off row");
    assert.strictEqual(open[2].key, "hdmiCoverDim", "strength");
    assert.strictEqual(open[3].key, "hdmiCoverColor", "colour");
})();

/* ================= G. guessing is slowed down, and a wiped hash is not an open cover ================= */
(async function () {
    var a = load({});
    var lock = a.APL.coverLock;
    await lock.set("1234");
    lock.lock();
    for (var k = 0; k < 5; k++) assert.strictEqual(await lock.verify("0000"), false, "wrong try " + (k + 1) + " is refused");
    assert(lock.waitMs() > 0, "after five wrong tries the screen waits before the next one");
    lock.lock();
    assert.strictEqual(await lock.verify("1234"), false, "the right code is refused while the wait runs");
    assert.strictEqual(lock.unlocked(), false, "and the session stays shut");
    /* as time passing would: clear the wait, then the right code works and the counter is back to zero */
    var raw = JSON.parse(a.store.getItem("apl.coverPin"));
    raw.until = 0;
    a.store.setItem("apl.coverPin", JSON.stringify(raw));
    assert.strictEqual(await lock.verify("1234"), true, "after the wait the right code opens it");
    assert.strictEqual(JSON.parse(a.store.getItem("apl.coverPin")).fail, 0, "and the wrong-try count is reset");
    assert.strictEqual(lock._roundsPbkdf2, 20000, "PBKDF2 runs 20000 rounds when the webview has Web Crypto");

    /* the hash wiped on its own: a code existed here, so the cover stays shut instead of opening for anyone */
    a.store.removeItem("apl.coverPin");
    lock.lock();
    assert.strictEqual(lock.isSet(), false, "there is no hash any more");
    assert.strictEqual(lock.wasSet(), true, "but this screen had a code");
    assert.strictEqual(lock.unlocked(), false, "so the cover does not fall open: fail safe");

    /* and the cover says why, instead of opening a pad that can never be right */
    var b = load({});
    await b.APL.coverLock.set("1234");
    b.APL.coverLock.lock();
    b.store.removeItem("apl.coverPin");
    var nav = null;
    b.APL.pushNav = function (n) { nav = n; };
    b.APL.hdmiCover.open({ type: "HDMI", number: 1, sourceType: 13, name: "PC" }, function () {});
    await flush();
    nav.opts.onBack();
    await flush();
    assert.strictEqual(b.APL.hdmiCover.isActive(), true, "the cover stays up");
    assert(b.toasts.indexOf("The saved code is missing. Reinstall the app to reset the cover.") >= 0, "and says the code is gone");
    assert.strictEqual(b.doc.getElementById("pinPad"), null, "no pad that could never be right");
    assert(b.steps.indexOf("overlay-code-missing") >= 0, "and it is in the hand-off log");
})();

console.log("hdmi-cover-lock: all checks passed");
