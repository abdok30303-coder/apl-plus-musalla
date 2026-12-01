/* session-resume.test.js — runs the real module against stub window/localStorage. */
var fs = require('fs');
function fresh() {
    var mem = {}, timers = [];
    var win = {
        APL: {},
        localStorage: {
            getItem: function (k) { return k in mem ? mem[k] : null; },
            setItem: function (k, v) { mem[k] = String(v); },
            removeItem: function (k) { delete mem[k]; }
        },
        setTimeout: function (fn, ms) { timers.push(fn); return timers.length; },
        __mem: mem, __timers: timers
    };
    var document = { readyState: 'complete', addEventListener: function () {} };
    var src = fs.readFileSync(__dirname + '/../app/js/session-resume.js', 'utf8');
    new Function('window', 'document', 'var global=window;' + src)(win, document);
    return win;
}
function page(win, name) {
    var openFlag = false, opened = 0;
    win.APL[name] = {
        open: function () { openFlag = true; opened++; },
        close: function () { openFlag = false; },
        toggle: function () { openFlag = !openFlag; },
        isOpen: function () { return openFlag; },
        __opened: function () { return opened; }
    };
    return win.APL[name];
}

/* hooking happens at load, so pages must exist first: build, then re-eval order matters.
   The real bundle loads the pages before session-resume.js; emulate that. */
function world() {
    var mem = {}, timers = [];
    var win = {
        APL: {},
        localStorage: {
            getItem: function (k) { return k in mem ? mem[k] : null; },
            setItem: function (k, v) { mem[k] = String(v); },
            removeItem: function (k) { delete mem[k]; }
        },
        setTimeout: function (fn, ms) { timers.push(fn); return timers.length; },
        __mem: mem, __timers: timers
    };
    var p = page(win, 'prayerPage'); page(win, 'settings');
    var document = { readyState: 'complete', addEventListener: function () {} };
    var src = fs.readFileSync(__dirname + '/../app/js/session-resume.js', 'utf8');
    new Function('window', 'document', 'var global=window;' + src)(win, document);
    return { win: win, prayer: p };
}

var w = world(), APL = w.win.APL, KEY = 'apl.session.resume';

// 1. open marks, close clears
w.prayer.open();
var o = JSON.parse(w.win.__mem[KEY]);
if (o.id !== 'prayer') throw Error('open did not mark prayer: ' + w.win.__mem[KEY]);
w.prayer.close();
if (w.win.__mem[KEY]) throw Error('close did not clear the mark');

// 2. toggle syncs through isOpen
w.prayer.toggle();
if (!w.win.__mem[KEY]) throw Error('toggle open did not mark');
w.prayer.toggle();
if (w.win.__mem[KEY]) throw Error('toggle close did not clear');

// 3. switching pages moves the mark
w.prayer.open(); APL.settings.open();
o = JSON.parse(w.win.__mem[KEY]);
if (o.id !== 'settings') throw Error('latest page did not win the mark: ' + o.id);
// 3b. closing the OLD page (out of order) must not clear the new page's mark
w.prayer.close();
o = JSON.parse(w.win.__mem[KEY]);
if (!o || o.id !== 'settings') throw Error('stale close cleared the new mark');

// 4. boot reopens the marked page and clears BEFORE opening (no boot loop)
var base = w.win.__timers.length; // the module schedules its own boot at load
APL.sessionResume.boot();
if (w.win.__mem[KEY]) throw Error('boot did not clear the mark before opening');
if (w.win.__timers.length !== base + 1) throw Error('boot did not schedule the reopen');
w.win.__timers[base]();
if (!APL.settings.isOpen()) throw Error('boot did not reopen settings');

// 5. boot with nothing stored is a no-op
w.prayer.close(); APL.settings.close();
APL.sessionResume.boot();
if (w.win.__timers.length !== base + 1) throw Error('empty boot scheduled work');

// 6. unknown page id in storage is dropped silently
w.win.__mem[KEY] = JSON.stringify({ id: 'mars', t: 1 });
APL.sessionResume.boot();
if (w.win.__mem[KEY]) throw Error('unknown id not cleared');
if (w.win.__timers.length !== base + 1) throw Error('unknown id scheduled work');

console.log('PASS: session-resume mark/clear/toggle/handover/boot/no-op/unknown');
