/* v8.9.130: the long explanation a Settings row can carry (the HDMI cover row) has to be readable from the
   sofa and it must not run off the screen. Three things are checked here:
     1. settings.js puts the explanation in the hero and takes the icon out of its way while it is on,
     2. custom.css gives it the reading size the user asked for (28px or more) and a column wide enough to
        hold it without the old 325px squeeze,
     3. tests/settings-cover-shot.html really draws the real screen: the stub is installed before the modules
        that read APL at load time, and the page loads the real css/launcher.css + css/custom.css at 1920x1080.
   v8.9.131 adds the owner's requirement: the description and the explanation screen say how the quality drops
   (drawn in the launcher's window, HDR probably out, scaled to 1920x1080, the remote controls the launcher),
   in Arabic, English and French. */
var assert = require("assert"), fs = require("fs"), path = require("path");
var app = path.join(__dirname, "..", "app");
var SETTINGS = fs.readFileSync(path.join(app, "js", "settings.js"), "utf8");
var CSS = fs.readFileSync(path.join(app, "css", "custom.css"), "utf8");
var SHOT = fs.readFileSync(path.join(__dirname, "settings-cover-shot.html"), "utf8");
var TREE = fs.readFileSync(path.join(app, "js", "settings-tree.js"), "utf8");
var STUB = fs.readFileSync(path.join(__dirname, "settings-cover-stub.js"), "utf8");

/* ---------- 1. the hero makes room for the explanation ---------- */
assert(/var hero = detailEl\.parentNode/.test(SETTINGS), "showDetail looks at the hero it lives in");
assert(/hero\.classList\.add\("is-detail"\)/.test(SETTINGS), "and marks it while a row with an explanation is focused");
assert(/hero\.classList\.remove\("is-detail"\)/.test(SETTINGS), "and unmarks it when the row has none");
assert(/detailEl\.classList\.remove\("is-on"\)/.test(SETTINGS), "the explanation itself still goes away with the row");

/* ---------- 2. the CSS: reading size, and the icon steps aside ---------- */
var hero = /\.settings__hero\.is-detail\s*\{([^}]*)\}/.exec(CSS);
assert(hero, "custom.css has a rule for the hero while the explanation is on");
var width = /width:\s*(\d+)px/.exec(hero[1]);
assert(width && Number(width[1]) >= 700, "the explanation column is at least 700px wide (was 325px), got " + (width && width[1]));
assert(/\.settings__hero\.is-detail\s+\.settings__card[\s\S]{0,120}display:\s*none/.test(CSS), "the big icon steps aside so nothing is pushed under the fold");
/* v8.9.131 (owner): the short description stays on screen while the explanation is up, because it is where
   the quality note lives; it is held to the same reading size as the points. */
var dsc = /\.settings__hero\.is-detail\s+\.settings__desc\s*\{([^}]*)\}/.exec(CSS);
assert(dsc, "the description has its own rule while the explanation is up");
assert(!/display:\s*none/.test(dsc[1]), "the description is not hidden any more");
var dsz = /font-size:\s*(\d+)px/.exec(dsc[1]);
assert(dsz && Number(dsz[1]) >= 28, "the description is at reading size too, got " + (dsz && dsz[1]));
var dline = /\.settings__dline\s*\{([^}]*)\}/.exec(CSS);
assert(dline, "the explanation lines have their own rule");
var size = /font-size:\s*(\d+)px/.exec(dline[1]);
assert(size && Number(size[1]) >= 28, "reading size stays at or above the 28px floor, got " + (size && size[1]));
var maxh = /max-height/.test(dline[1]);
assert(!maxh, "the lines are never clipped by a max-height");

/* ---------- 3. the screenshot comes from the real screen ---------- */
assert(/css\/launcher\.css/.test(SHOT) && /css\/custom\.css/.test(SHOT), "the shot page loads the launcher's own stylesheets");
assert(/width:1920px;height:1080px/.test(SHOT), "and is pinned to 1920x1080");
assert(/dir="rtl"/.test(SHOT), "Arabic, as on the owner's screen");
var iStub = SHOT.indexOf("settings-cover-stub.js"), iTree = SHOT.indexOf("js/settings-tree.js"), iI18n = SHOT.indexOf("js/i18n.js"), iSet = SHOT.indexOf("js/settings.js");
assert(iStub > 0 && iTree > iStub, "the stub is installed before settings-tree.js (which reads APL.sys as it loads)");
assert(iI18n > 0, "i18n.js is loaded for the Arabic table");
assert(/for \(var k0 in window\.APL\)/.test(STUB), "the stub keeps what i18n.js put on APL (APL.t above all) instead of replacing it");
assert(iSet > iTree, "settings.js runs last, after the tree it opens");
assert(/APL\.settings\.open\(APL\.t\("HDMI Cover"\)\)/.test(SHOT), "the shot opens the real Settings screen on the cover menu");
assert(/mouseenter|showInfo/.test(SHOT), "and stands on the cover row / opens the explanation screen");
assert(/noVetro|get: function \(t2, k2\)/.test(STUB), "the stub answers for system calls it does not model, so the screen cannot crash on one");


/* ---------- 4. v8.9.131: the quality note says HOW, not only that it does ---------- */
var COVER = fs.readFileSync(path.join(app, "js", "hdmi-cover.js"), "utf8");
var AR_SRC = fs.readFileSync(path.join(app, "js", "lang-ar.js"), "utf8");
var FR_SRC = fs.readFileSync(path.join(app, "js", "lang-fr.js"), "utf8");

var desc = /APL\.t\("(When it is on, the HDMI picture[^"]*)"\)/.exec(TREE);
assert(desc, "the cover row still has its description");
var D = desc[1].replace(/\\u00d7/g, "\u00d7");   /* the source holds the escape, the tables hold the sign */
["quality", "sharpness", "HDR", "1920", "remote controls the launcher"].forEach(function (w) {
    assert(D.indexOf(w) >= 0, "the description says '" + w + "'");
});
assert(/may lose/.test(D), "what is not certain is written as may, not as a fact");
assert(/probably does not work/.test(D), "and HDR is written as probably");

var first = /"(Why the picture[^"]*)"/.exec(COVER);
assert(first, "the explanation screen leads with why the picture changes");
var F = first[1].replace(/\\u00d7/g, "\u00d7");
["quality", "sharpness", "HDR"].forEach(function (w) {
    assert(F.indexOf(w) >= 0, "the first line says '" + w + "'");
});
assert(/The picture is scaled to the app window \(1920[^"]*inside the app/.test(COVER), "the next line says it is scaled to 1920x1080 inside the app");
assert(/The remote controls the launcher, not the device on the input/.test(COVER), "and the one after says the remote controls the launcher");
assert(/trying it on your own TV is what settles/.test(COVER), "and that the owner's own TV is the test");

/* every line and the description are translated into both other languages, and the translation is not the English */
function table(src, name) {
    var win = {};
    var vm = require("vm");
    vm.runInNewContext(src, { window: win, global: win, document: undefined });
    /* Arabic arrives in two tables: the interface and the Settings tree (i18n.js merges both) */
    var out = {}, extra = win[name + "_EXTRA"] || {}, base = win[name] || {}, k;
    for (k in extra) out[k] = extra[k];
    for (k in base) if (!(k in out)) out[k] = base[k];
    return out;
}
var ar = table(AR_SRC, "APL_LANG_AR"), fr = table(FR_SRC, "APL_LANG_FR");
[["Arabic", ar], ["French", fr]].forEach(function (pair) {
    var label = pair[0], t = pair[1];
    assert(t[D], label + " has the description");
    assert(t[D] !== D, label + " description is a translation, not the English");
    assert(t[F], label + " has the first explanation line");
    assert(t[F] !== F, label + " first line is a translation, not the English");
    assert(/HDR/.test(t[F]), label + " keeps HDR as HDR");
});

/* the explanation screen must hold every line on one screen: no scroll a remote cannot do */
assert(/\.covinfo__body\s*\{\s*overflow:\s*visible/.test(CSS), "the explanation body is not a scroll box");
assert(/width:\s*78vw/.test(CSS), "the card is wide enough for the lines to fit");

console.log("settings-detail-layout: all checks passed");
