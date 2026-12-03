/* Runs the real js/radio.js in a stubbed window: the control centre's "Playing / Stopped" reading
   (isPlaying) and the first OK (toggle) must follow what the radio is really doing, not the saved
   "wanted" flag; and the stall message must name the limit that actually fires.
   node tests/radio-toggle-test.js [app/js/radio.js] */
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "app", "js", "radio.js");
const src = fs.readFileSync(file, "utf8");

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + "  ->  " + detail); }
}

function boot(opts) {
  opts = opts || {};
  const timers = [];
  let tid = 1;
  function add(kind, fn, delay) { const t = { id: tid++, kind, fn, delay: delay || 0 }; timers.push(t); return t.id; }
  function drop(id) { for (let i = 0; i < timers.length; i++) if (timers[i].id === id) { timers.splice(i, 1); return; } }

  const av = {
    opened: null, state: "IDLE", listeners: null, pos: 0,
    open(u) { this.opened = u; this.state = "IDLE"; },
    setListener(l) { this.listeners = l; },
    prepareAsync(ok) { add("t", () => { this.state = "READY"; ok(); }, 0); },
    play() { this.state = "PLAYING"; },
    getState() { return this.state; },
    getCurrentTime() { return this.pos; },
    seekTo(p) { this.seeked = p; },
    stop() { this.state = "IDLE"; },
    close() { this.state = "IDLE"; }
  };
  const store = Object.assign({}, opts.store || {});
  const prefs = Object.assign({ radioStation: "cairo", radioDuringAlert: true }, opts.prefs || {});
  const handlers = {};
  const doc = { hidden: false, addEventListener: (n, fn) => { handlers["doc:" + n] = fn; } };
  const ctx = {};
  ctx.window = ctx;
  ctx.console = console;
  ctx.Promise = Promise;
  ctx.Date = Date;
  ctx.Math = Math;
  ctx.String = String;
  ctx.Number = Number;
  ctx.Object = Object;
  ctx.JSON = JSON;
  ctx.Array = Array;
  ctx.setTimeout = (fn, d) => add("t", fn, d);
  ctx.setInterval = (fn, d) => add("i", fn, d);
  ctx.clearTimeout = drop;
  ctx.clearInterval = drop;
  ctx.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  ctx.document = doc;
  ctx.addEventListener = (n, fn) => { handlers["win:" + n] = fn; };
  ctx.webapis = { avplay: av };
  ctx.APL_SITE = { radio: { urls: ["https://example.test/a.mp3", "https://example.test/b.mp3"] } };
  ctx.APL = {
    sys: { PREVIEW: true, exec: null, pref: k => (k in prefs ? prefs[k] : undefined) },
    toast: () => {},
    radioStations: {
      get: id => (id === (opts.station || "cairo") ? { id: id, name: id } : null),
      urls: () => opts.stationUrls || ["https://example.test/a.mp3"],
      episodic: id => !!opts.episodic && id === opts.station
    },
    t: x => x,
    bgAudio: opts.bgAudio || null,
    quranAudio: null
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: file });

  return {
    radio: ctx.APL.radio, av, store, handlers, doc, timers, prefs,
    fire(delay) {
      const t = timers.find(x => x.delay === delay);
      if (!t) return false;
      /* intervals stay queued like a real setInterval; timeouts are one-shot */
      if (t.kind !== "i") drop(t.id);
      t.fn();
      return true;
    },
    flush: () => new Promise(r => setImmediate(r)),
    delays: () => timers.map(t => t.delay)
  };
}

/* the stub's timers are ours, so a promise chain that waits on one needs the timer fired by hand */
async function settle(b) {
  for (let i = 0; i < 12; i++) {
    await b.flush();
    if (!b.fire(0)) break;
  }
  await b.flush();
  return b;
}
async function started(opts) {
  const b = boot(opts);
  b.radio.play().catch(function () {});
  await settle(b);
  return b;
}

(async function () {
  // 1. nothing wanted, nothing playing
  {
    const b = boot();
    check("fresh: isPlaying() is false", b.radio.isPlaying() === false, String(b.radio.isPlaying()));
    check("fresh: state() says not playing, not wanted",
      b.radio.state().playing === false && b.radio.state().wanted === false, JSON.stringify(b.radio.state()));
  }

  // 2. playing, then the launcher goes to the background: wanted stays, the sound does not
  {
    const b = await started();
    check("after play(): playing and wanted",
      b.radio.state().playing === true && b.radio.state().wanted === true, JSON.stringify(b.radio.state()));
    b.doc.hidden = true;
    b.handlers["doc:visibilitychange"]();
    check("left the launcher: wanted stays, playing stops",
      b.radio.wanted() === true && b.radio.state().playing === false,
      "wanted=" + b.radio.wanted() + " playing=" + b.radio.state().playing);
    check("wanted but silent: isPlaying() is false (was true before the fix)",
      b.radio.isPlaying() === false, "isPlaying=" + b.radio.isPlaying());
  }

  // 3. the first OK over a wanted-but-silent radio starts it; it does not "stop" nothing
  {
    const b = await started();
    b.doc.hidden = true;
    b.handlers["doc:visibilitychange"]();
    b.doc.hidden = false;
    const before = b.av.opened;
    const p = b.radio.toggle();
    check("toggle() over a wanted-but-silent radio returns play()'s promise", p && typeof p.then === "function", String(p));
    if (p && p.catch) p.catch(function () {});
    await settle(b);
    check("toggle() started the radio", b.radio.state().playing === true, JSON.stringify(b.radio.state()));
    check("toggle() did not clear the intent", b.radio.wanted() === true, "wanted=" + b.radio.wanted());
    check("toggle() opened a stream", !!b.av.opened, String(before) + " -> " + String(b.av.opened));
  }

  // 4. while it is really playing, OK still stops it and clears the intent
  {
    const b = await started();
    const p = b.radio.toggle();
    if (p && p.catch) p.catch(function () {});
    await settle(b);
    check("toggle() while playing stops and clears the intent",
      b.radio.state().playing === false && b.radio.wanted() === false && b.radio.isPlaying() === false,
      JSON.stringify(b.radio.state()));
  }

  // 5. R4: a picked station gives up after 10 s, and the message must say 10
  {
    const b = await started();
    b.av.listeners.onbufferingstart();
    check("station stall timer is 10 s", b.delays().indexOf(10000) >= 0, JSON.stringify(b.delays()));
    check("station stall timer is not 20 s", b.delays().indexOf(20000) < 0, JSON.stringify(b.delays()));
    b.fire(10000);
    const why = b.radio.state().why;
    check("station stall message says 10 seconds", /over 10 seconds/.test(why), why);
    check("station stall message does not say 20 seconds", !/over 20 seconds/.test(why), why);
  }

  // 6. no station picked: the 20 s limit stands, and the message says 20
  {
    const b = await started({ prefs: { radioStation: "", radioDuringAlert: true } });
    b.av.listeners.onbufferingstart();
    check("no station: stall timer is 20 s", b.delays().indexOf(20000) >= 0, JSON.stringify(b.delays()));
    b.fire(20000);
    const why = b.radio.state().why;
    check("no station: message says 20 seconds", /over 20 seconds/.test(why), why);
  }

  // 8. episodic kids station: resumes the stored episode + position, advances on episode end
  {
    const eps = ["https://x.test/ep1.mp3", "https://x.test/ep2.mp3", "https://x.test/ep3.mp3"];
    const bg = { available: () => Promise.resolve(true), start: () => Promise.resolve(), status: () => Promise.resolve({ playing: true }), stop: () => Promise.resolve(), state: () => ({}) };
    const b = boot({ prefs: { radioStation: "kids_x", radioDuringAlert: true }, station: "kids_x", stationUrls: eps, episodic: true, bgAudio: bg, store: { radio_ep_kids_x: "1", radio_eppos_kids_x: "120" } });
    b.radio.play().catch(function () {});
    await settle(b);
    check("episodic: resumes at the stored episode", b.av.opened === eps[1], String(b.av.opened));
    check("episodic: in-page engine even with a daemon (seek needs it)", b.radio.state().mode !== "daemon", b.radio.state().mode);
    check("episodic: seeks to the stored position", b.av.seeked === 120000, String(b.av.seeked));
    b.av.listeners.onstreamcompleted();
    await settle(b);
    check("episode end advances to the next episode", b.av.opened === eps[2], String(b.av.opened));
    check("episode end stores the new index", b.store.radio_ep_kids_x === "2", String(b.store.radio_ep_kids_x));
    const info = b.radio.episodeInfo("kids_x");
    check("episodeInfo reports progress", !!info && info.i === 2 && info.n === 3, JSON.stringify(info));
    b.radio.epReset("kids_x");
    check("epReset clears progress", b.radio.episodeInfo("kids_x") === null, "not null");
  }

  // 7. daemon mode with APL.t present (real app): play() must reach bgAudio (T() once recursed forever)
  {
    let started1 = 0, stopped1 = 0, st = { playing: true };
    const bg = { available: () => Promise.resolve(true), start: () => { started1++; return Promise.resolve(); },
                 status: () => Promise.resolve(st), stop: () => { stopped1++; return Promise.resolve(); }, state: () => ({}) };
    const b = boot({ bgAudio: bg });
    let err = null;
    try { await b.radio.play(); } catch (e) { err = e; }
    await b.flush();
    check("daemon mode: play() reaches bgAudio.start, no throw", started1 === 1 && !err, "starts=" + started1 + " err=" + (err && err.message));
    check("daemon mode: state is daemon", b.radio.state().mode === "daemon", JSON.stringify(b.radio.state()));
    // YIELDED: the page must not restart the daemon (that would put radio back over the media app)
    st = { yielded: true, phase: "YIELDED" };
    for (let i = 0; i < 5; i++) { b.fire(8000); await b.flush(); }
    check("yielded: page never calls bgAudio.start again", started1 === 1, "starts=" + started1);
    // stop() in daemon mode must stop the daemon too (was: mode cleared before wasDaemon was read)
    b.radio.stop();
    check("daemon mode: stop() reaches bgAudio.stop", stopped1 === 1, "stops=" + stopped1);
    check("daemon mode: stop() clears wanted", b.radio.wanted() === false, "wanted=" + b.radio.wanted());
  }

  // 9. the daemon answers YIELDED: stay in daemon mode, no in-page fallback (no double audio)
  {
    const bg = { available: () => Promise.resolve(true), start: () => Promise.resolve("yielded"),
                 status: () => Promise.resolve({ yielded: true, phase: "YIELDED" }), stop: () => Promise.resolve(), state: () => ({}) };
    const b = boot({ bgAudio: bg });
    b.radio.play().catch(function () {});
    await settle(b);
    check("yielded start: daemon mode kept", b.radio.state().mode === "daemon", b.radio.state().mode);
    check("yielded start: no in-page fallback", b.av.opened === null, String(b.av.opened));
    check("yielded start: not playing, with a reason", b.radio.state().playing === false && /media app/.test(b.radio.state().why), JSON.stringify(b.radio.state()));
  }

  // 10. daemon mode: proven playback stores the good address even when onDaemonUp already
  // flipped playing (the poll gate used to skip it), and a live fallback address is announced
  {
    let st = { playing: false, starting: true, phase: "STARTING" };
    const bg = { available: () => Promise.resolve(true), start: () => Promise.resolve("started"),
                 status: () => Promise.resolve(st), stop: () => Promise.resolve(), state: () => ({}) };
    const b = boot({ bgAudio: bg });
    b.radio.play().catch(function () {});
    await settle(b);
    st = { playing: true, phase: "PLAYING", url: "https://example.test/a.mp3" };
    for (let i = 0; i < 3; i++) { b.fire(8000); await b.flush(); }
    check("daemon: proven playback stores the good address", b.store["apl.radio.good"] === "https://example.test/a.mp3", String(b.store["apl.radio.good"]));
    check("daemon: the station's own address shows no backup note", !/backup/.test(b.radio.state().why || ""), b.radio.state().why);
    b.store["apl.radio.good"] = "https://sentinel.test/old.mp3";   /* prove a mirror does not overwrite it */
    st = { playing: true, phase: "PLAYING", url: "https://mirror.test/fallback.mp3" };
    b.fire(8000); await b.flush();
    check("daemon: a live fallback address says backup source", /backup source/.test(b.radio.state().why || ""), b.radio.state().why);
    check("daemon: a fallback mirror never earns the good-address mark", b.store["apl.radio.good"] === "https://sentinel.test/old.mp3", String(b.store["apl.radio.good"]));
    st = { playing: true, phase: "PLAYING", url: "https://example.test/a.mp3" };
    b.fire(8000); await b.flush();
    check("daemon: the note clears back on the chosen address", !b.radio.state().why, String(b.radio.state().why));
    check("daemon: the chosen address earns the mark back", b.store["apl.radio.good"] === "https://example.test/a.mp3", String(b.store["apl.radio.good"]));
  }

  console.log((fail ? "FAILED" : "OK") + "  " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.log("ERROR  " + (e && e.stack || e));
  process.exit(2);
});
