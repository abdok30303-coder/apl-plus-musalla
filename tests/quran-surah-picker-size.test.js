/* v8.9.142: the surah picker is the reciter picker's size, and one arrow step is one grid row.
   Owner, 14 Dec 2026: "اختيار السور بيعرض صفحة صغيرة ... عاوزها زي صفحة اختيار القاري".
   Two things are checked here:
     1. the surah window carries the reciter window's own numbers (pane, header, banner, row, fonts),
     2. handleModalNavigation steps by the column count the grid actually has (3 surahs, 2 reciters),
        instead of the hardcoded 4 that stopped matching once the surah list changed shape. */
"use strict";
var fs = require("fs"), assert = require("assert");
var css = fs.readFileSync(__dirname + "/../app/css/custom.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
var src = fs.readFileSync(__dirname + "/../app/js/quran-audio.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

/* --- 1. the two windows are the same size --- */
function block(sel) {
    /* the LAST rule that carries this selector (alone or in a selector list): the newest pass wins in this file */
    var re = /([^{}]+)\{([^}]*)\}/g, m, last = null;
    while ((m = re.exec(css))) {
        var sels = m[1].split(",");
        for (var i = 0; i < sels.length; i++) if (sels[i].trim() === sel) { last = m[2]; break; }
    }
    return last;
}
function prop(b, name) {
    if (!b) return null;
    var m = new RegExp("(?:^|;|\\s)" + name + "\\s*:\\s*([^;]+)").exec(b);
    return m ? m[1].trim() : null;
}
var surahPane = block(".qa-modal-inner--surah");
var recPane = block(".qa-modal-inner--reciter");
assert.ok(surahPane, ".qa-modal-inner--surah block found");
assert.ok(recPane, ".qa-modal-inner--reciter block found");
["width", "max-width", "max-height", "padding"].forEach(function (p) {
    ok(prop(surahPane, p) === prop(recPane, p), "pane " + p + " matches the reciter picker (" + prop(recPane, p) + ")");
});
[["h3", ".qa-modal-inner--surah .qa-modal-header h3", ".qa-modal-inner--reciter .qa-modal-header h3"],
 ["banner name", ".qa-modal-inner--surah .qa-ab-name", ".qa-modal-inner--reciter .qa-ab-name"],
 ["row name", ".qa-modal-inner--surah .qa-item-name", ".qa-modal-inner--reciter .qa-rec-name"],
 ["row number", ".qa-modal-inner--surah .qa-item-num", ".qa-modal-inner--reciter .qa-item-num"]
].forEach(function (p) {
    ok(prop(block(p[1]), "font-size") === prop(block(p[2]), "font-size"),
        p[0] + " font-size = " + p[2] + " (" + prop(block(p[2]), "font-size") + ")");
});
ok(prop(block(".qa-modal-inner--surah .qa-surah-item"), "padding") === prop(block(".qa-modal-inner--reciter .qa-reciter-item"), "padding"),
    "row padding matches the reciter row");
var surahGrid = block(".qa-modal-inner--surah .qa-surah-grid");
ok(prop(surahGrid, "max-height") === prop(block(".qa-modal-inner--reciter .qa-reciter-grid"), "max-height"),
    "list max-height matches the reciter list");
ok(/repeat\(3,\s*1fr\)/.test(prop(surahGrid, "grid-template-columns") || ""), "the surah list is three columns");
ok(/font-size:\s*26px !important/.test(block(".qa-modal-inner--surah .qa-surah-item.is-focused .qa-item-name") || ""),
    "the focused surah name keeps the list's 26px");

/* --- 2. one arrow step = one row, read from the grid --- */
var body = /\n    function handleModalNavigation\(code, e\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(body, "handleModalNavigation found in quran-audio.js");
var ev = { preventDefault: function () {}, stopPropagation: function () {} };
function stepFor(cols) {
    var scope = new Function("getComputedStyle", "isRtlBar", "K", "modalContent", "scrollModalItemIntoView",
        "var activeModal = 'surah', modalFocusIdx = 0;\n" +
        body[0].replace("function handleModalNavigation", "var handleModalNavigation = function") +
        "\nreturn { go: handleModalNavigation, idx: function () { return modalFocusIdx; } };");
    var items = [];
    for (var i = 0; i < 114; i++) items.push({});
    var api = scope(function () { return { gridTemplateColumns: cols }; }, function () { return true; },
        { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13 },
        { querySelectorAll: function () { return items; }, querySelector: function () { return {}; } },
        function () {});
    api.go(40, ev);
    return api.idx();
}
ok(stepFor("386px 386px 386px") === 3, "down moves one row of three surahs");
ok(stepFor("582.5px 582.5px") === 2, "down moves one row of two reciters");
ok(stepFor("none") === 4, "a grid that reports no columns keeps the old surah step");

if (fails) { console.log("\n" + fails + " FAILED"); process.exit(1); }
console.log("\nok   the surah picker is the reciter picker's size, and arrows move one row");
