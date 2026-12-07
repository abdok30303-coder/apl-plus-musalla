/* v8.9.118: the hadith widget - the wisdom widget's twin (same card, same size/place/colour, same 5-minute rotation),
   with hekamWidgetMode picking the content: hk = wisdom, hd = hadith only, both = the hadith under the wisdom. */
var fs = require('fs');
function ok(c, m) { if (!c) throw Error(m); }
var SRC = fs.readFileSync(__dirname + '/../app/js/home-status.js', 'utf8');
var DATA = require('./lib-riyad.js').riyad;
var WIDGET = require('./lib-riyad.js').widget;
var CARD = WIDGET.w.map(function (r) { return { id: r[0], text: r[1], en: r[2] || '' }; });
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
var fnPick = SRC.match(/function hadithPickAny\(\) \{[\s\S]*?\n    \}/)[0];
function pick(cache, cur, rnd) {
    var code = 'var hadithCache=' + JSON.stringify(cache) + ', hadithCur=' + JSON.stringify(cur) + ', hadithLoading=false, loadCalls=0;'
        + 'var HADITH_MAXLEN=220;'
        + 'function loadHadith(){ loadCalls++; }'
        + fnPick
        + '; var out=hadithPickAny(); return {out:out, loadCalls:loadCalls};';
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
/* 5) v8.9.134: the source line under the card - the book and the hadith's own number in it */
var fnRef = SRC.match(/function hadithRef\(it\) \{[\s\S]*?\n    \}/)[0];
function ref(it, lang, digits) {
    var APL = { lang: lang, digits: digits || function (v) { return String(v); }, tx: function (v) { return v; } };
    return new Function('APL', 'tx', fnRef + '; return hadithRef(' + JSON.stringify(it) + ');')(APL, function (v) { return v; });
}
ok(ref({ id: 3 }, 'ar') === '\u0631\u064a\u0627\u0636 \u0627\u0644\u0635\u0627\u0644\u062d\u064a\u0646 \u00b7 \u062d\u062f\u064a\u062b 3', 'Arabic line: ' + ref({ id: 3 }, 'ar'));
ok(/Riyad as-Salihin . Hadith 3/.test(ref({ id: 3 }, 'en')), 'English line: ' + ref({ id: 3 }, 'en'));
var AR = { '1': '\u0661', '2': '\u0662', '3': '\u0663', '4': '\u0664' };
ok(ref({ id: 1234 }, 'ar', function (v) { return String(v).replace(/[1-4]/g, function (d) { return AR[d]; }); }).indexOf('\u0661\u0662\u0663\u0664') > 0, 'the number is written in the screen\'s own digits');
ok(ref({}, 'ar') === '', 'no number, no line (never a made-up reference)');
/* every card hadith's number is a real hadith of the book: the line can always be checked */
ok(CARD.every(function (c) { return DATA.hadiths.some(function (h) { return h.id === c.id; }); }), 'every card number is a hadith of the book');

/* 6) v8.9.134: the card in the screen's language, and never an invented English */
var fnText = SRC.match(/function hadithText\(it\) \{[^\n]*\n/)[0];
function txt(it, lang) {
    return new Function('APL', fnText + '; return hadithText(' + JSON.stringify(it) + ');')({ lang: lang });
}
ok(txt({ text: '\u0646\u0635', en: 'Nass' }, 'ar') === '\u0646\u0635', 'Arabic screen: the book\'s Arabic');
ok(txt({ text: '\u0646\u0635', en: 'Nass' }, 'en') === 'Nass', 'English screen: the published translation');
ok(txt({ text: '\u0646\u0635', en: '' }, 'en') === '\u0646\u0635', 'no verified English: the Arabic stays rather than an invented translation');
ok(txt(null, 'en') === '', 'nothing to show, nothing drawn');

/* 7) v8.9.134: the rhythm - five (default), day, open */
var fnRot = SRC.match(/function rotateMode\(\) \{[^\n]*\n/)[0];
function rot(v) { return new Function('APL', fnRot + '; return rotateMode();')({ sys: { pref: function () { return v; } } }); }
ok(rot(undefined) === 'five' && rot('junk') === 'five', 'no pref / unknown = the old five-minute rhythm');
ok(rot('day') === 'day' && rot('open') === 'open', 'day and open are honoured');
ok(/hekamRotate/.test(SETTINGS) && /"day"/.test(SETTINGS) && /"open"/.test(SETTINGS), 'the rhythm choice is in Settings');

/* 8) v8.9.134: a day's pick survives a restart and is the same all day */
var fnDay = SRC.match(/function dayRead\(\) \{[^\n]*\n/)[0];
function dayRead(store, today) {
    var g = { localStorage: { getItem: function () { return store; } } };
    return new Function('global', 'dayKey', 'DAYKEY', fnDay + '; return dayRead();')(g, function () { return today; }, 'apl.hk.day.v1');
}
ok(dayRead(JSON.stringify({ day: '2026-12-07', hd: { id: 3, text: 'x' } }), '2026-12-07').hd.id === 3, 'today\'s stored pair comes back');
ok(dayRead(JSON.stringify({ day: '2026-12-06', hd: { id: 3, text: 'x' } }), '2026-12-07') === null, 'yesterday\'s pair does not: a new day picks again');
ok(dayRead('not json', '2026-12-07') === null, 'a broken store falls back to a normal pick');
ok(/hekam-w__src/.test(SRC) && /hadithRef\(it\)/.test(SRC), 'the card and the inline row both draw the source line');

console.log('hadith-widget: ok');
