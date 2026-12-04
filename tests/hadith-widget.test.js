/* v8.9.118: the hadith widget - the wisdom widget's twin (same card, same size/place/colour, same 5-minute rotation),
   with hekamWidgetMode picking the content: hk = wisdom, hd = hadith only, both = the hadith under the wisdom. */
var fs = require('fs');
function ok(c, m) { if (!c) throw Error(m); }
var SRC = fs.readFileSync(__dirname + '/../app/js/home-status.js', 'utf8');
var DATA = require('./lib-riyad.js').riyad;
var WIDGET = require('./lib-riyad.js').widget;
var CARD = WIDGET.w.map(function (r) { return { id: r[0], text: r[1] }; });
var SETTINGS = fs.readFileSync(__dirname + '/../app/js/settings-tree.js', 'utf8');

/* 1) the mode: only hd/both switch anything, anything else (and no pref at all) is the wisdom as before */
var fnMode = SRC.match(/function widgetMode\(\) \{[^\n]*\n/)[0];
function mode(pref) {
    return new Function('APL', fnMode + '; return widgetMode();')({ sys: { pref: function () { return pref; } } });
}
ok(mode(undefined) === 'hk', 'no pref = wisdom only');
ok(mode(null) === 'hk', 'null = wisdom only');
ok(mode('hk') === 'hk', 'hk = wisdom only');
ok(mode('hd') === 'hd', 'hd = hadith only');
ok(mode('both') === 'both', 'both = the two cards');
ok(mode('junk') === 'hk', 'an unknown value falls back to the wisdom, never to an empty screen: ' + mode('junk'));
ok(mode(1) === 'hk', 'a non-string value falls back too');

/* 2) the pick: a real hadith from the book, never the one already on screen, and only card-sized texts */
var fnPick = SRC.match(/function hadithPick\(\) \{[\s\S]*?\n    \}/)[0];
function pick(cache, cur, rnd) {
    var code = 'var hadithCache=' + JSON.stringify(cache) + ', hadithCur=' + JSON.stringify(cur) + ', hadithLoading=false, loadCalls=0;'
        + 'var HADITH_MAXLEN=220;'
        + 'function loadHadith(){ loadCalls++; }'
        + fnPick
        + '; var out=hadithPick(); return {out:out, loadCalls:loadCalls};';
    return new Function('Math', code)({ floor: Math.floor, random: function () { return rnd; } });
}
var got = pick(CARD, null, 0);
ok(got.out && got.out.text, 'a hadith comes back with text');
ok(DATA.hadiths.some(function (h) { return h.id === got.out.id && h.text === got.out.text; }), 'the pick is a real hadith of the book, id ' + got.out.id);
ok(got.out.text.length <= 220 && got.out.text.length > 20, 'card-sized text: ' + got.out.text.length);
ok(got.loadCalls === 0, 'a loaded book is not fetched again');
var empty = pick(null, null, 0);
ok(empty.out === null && empty.loadCalls === 1, 'an empty cache asks for the data once instead of drawing nothing');

/* the same hadith is never shown twice in a row */
var pool = CARD.filter(function (h) { return h.text && h.text.length > 20 && h.text.length <= 220; });
var first = pool[0];
ok(pick(CARD, first, 0).out.id !== first.id, 'the hadith on screen is not picked again');

/* 3) the wiring: the mode pref arms both cards, the settings row exists on both screens, the book is shipped */
ok(/APL\.sys\.onPref\("hekamWidgetMode"/.test(SRC), 'the mode pref is watched');
var uhw = SRC.slice(SRC.indexOf('function updateHekamWidget()'), SRC.indexOf('function paintHekamWidget()'));
ok(/paintHekamWidget\(\)/.test(uhw) && /updateHadithWidget\(\)/.test(uhw), 'one entry point drives both cards');
ok((SETTINGS.match(/"hekamWidgetMode"/g) || []).length >= 2, 'the settings choice sits on both hekam screens');
ok(/"hk"/.test(SETTINGS) && /"hd"/.test(SETTINGS) && /"both"/.test(SETTINGS), 'the three choices exist');
ok(DATA.hadiths.length >= 300, 'the book is shipped: ' + DATA.hadiths.length + ' hadiths');
ok(CARD.length >= 300 && CARD.length < DATA.hadiths.length, 'the card pool is the book\'s short hadiths: ' + CARD.length);
ok(/data\/riyad\/widget\.json/.test(SRC), 'the card reads its own short-hadith file, so Home never inflates the whole book');
ok(/data\/riyad\/widget\.json/.test(SRC) && !/riyad\.json/.test(SRC.slice(SRC.indexOf('function loadHadith'), SRC.indexOf('function hadithPick'))), 'loadHadith reads widget.json, not the big file');
ok(/hadith-standalone-widget/.test(SRC), 'the hadith card has its own box id');

/* 4) the look: the same card classes as the wisdom, and none of the forbidden shapes in the widget's own markup */
ok(/hb\.className = "hekam-widget"/.test(SRC), 'the hadith card wears the wisdom card class');
var markupSlice = SRC.slice(SRC.indexOf('function buildHadithBox'), SRC.indexOf('function paintHekamWidget'));
var literals = markupSlice.match(/'[^'\n]*'/g) || [];
ok(literals.length > 0, 'the card markup is built from string literals');
['+', '\u2726', '\u2727', '\u2756', '\u2666', '\u2728', '\u271a', '\u271d'].forEach(function (ch) {
    ok(literals.every(function (lit) { return lit.indexOf(ch) < 0; }), 'no forbidden ornament ' + JSON.stringify(ch) + ' in the hadith card markup');
});
ok(markupSlice.indexOf('<svg') < 0, 'the card is text only: no drawn shape in it');
console.log('hadith-widget: ok');
