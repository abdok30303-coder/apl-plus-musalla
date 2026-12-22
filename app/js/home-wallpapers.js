/* ============================================================
   home-wallpapers.js — local home-screen and screen-saver pictures.

   Thirty-three user-supplied wallpapers are packaged in images/wallpapers/.
   They are 1920x1080 WebP files, centre-cropped to 16:9 and compressed
   for sharp full-HD playback on a 55-inch screen. They never download.

   v1.2.108: ONLINE WALLPAPERS, OFF UNLESS YOU TURN THEM ON (Settings ›
   Appearance › Home Wallpapers › Wallpaper Source). Family-friendly by
   construction: the pictures come only from two curated, editor-chosen
   daily collections, never from a free search:
     - Bing "Image of the Day" (8 countries, the last 8 days of each)
     - NASA "Astronomy Picture of the Day" (still pictures only)
   and any title that mentions something that is not for a family screen
   is dropped as well. A picture joins the rotation only after it has
   loaded completely, so with no internet the local wallpapers keep going.
   The list is kept on the screen and renewed once a day.
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var LIST = [
        { file: "images/wallpapers/wp02.webp", ar: "الخلفية 02", en: "Wallpaper 02" },
        { file: "images/wallpapers/wp03.webp", ar: "الخلفية 03", en: "Wallpaper 03" },
        { file: "images/wallpapers/wp04.webp", ar: "الخلفية 04", en: "Wallpaper 04" },
        { file: "images/wallpapers/wp05.webp", ar: "الخلفية 05", en: "Wallpaper 05" },
        { file: "images/wallpapers/wp06.webp", ar: "الخلفية 06", en: "Wallpaper 06" },
        { file: "images/wallpapers/wp07.webp", ar: "الخلفية 07", en: "Wallpaper 07" },
        { file: "images/wallpapers/wp08.webp", ar: "الخلفية 08", en: "Wallpaper 08" },
        { file: "images/wallpapers/wp09.webp", ar: "الخلفية 09", en: "Wallpaper 09" },
        { file: "images/wallpapers/wp14.webp", ar: "الخلفية 14", en: "Wallpaper 14" },
        { file: "images/wallpapers/wp15.webp", ar: "الخلفية 15", en: "Wallpaper 15" },
        { file: "images/wallpapers/wp16.webp", ar: "الخلفية 16", en: "Wallpaper 16" },
        { file: "images/wallpapers/wp17.webp", ar: "الخلفية 17", en: "Wallpaper 17" },
        { file: "images/wallpapers/wp19.webp", ar: "الخلفية 19", en: "Wallpaper 19" },
        { file: "images/wallpapers/wp21-masjid-haram.webp", ar: "المسجد الحرام", en: "Al Masjid Al Haram" },
        { file: "images/wallpapers/wp22-masjid-aqsa.webp", ar: "المسجد الأقصى", en: "Al Masjid Al Aqsa" },
        { file: "images/wallpapers/wp23-masjid-nabawi.webp", ar: "المسجد النبوي", en: "Al Masjid An Nabawi" },
        { file: "images/wallpapers/wp24-madinah-umbrellas.webp", ar: "مظلات المسجد النبوي", en: "Madinah umbrellas" },
        { file: "images/wallpapers/wp25-dome-calligraphy.webp", ar: "قبة وخط عربي", en: "Dome calligraphy" },
        { file: "images/wallpapers/wp27-mosque-hall.webp", ar: "قاعة المسجد", en: "Mosque hall" },
        { file: "images/wallpapers/wp28-makkah-aerial.webp", ar: "مكة من الأعلى", en: "Makkah from above" },
        { file: "images/wallpapers/wp29-madinah-courtyard.webp", ar: "ساحة المسجد النبوي", en: "Madinah courtyard" },
        { file: "images/wallpapers/wp30-dome-of-the-rock.webp", ar: "قبة الصخرة", en: "Dome of the Rock" },
        { file: "images/wallpapers/wp31-kaaba.webp", ar: "الكعبة المشرفة", en: "The Kaaba" },
        { file: "images/wallpapers/wp32-madinah-dusk.webp", ar: "المدينة وقت الغروب", en: "Madinah at dusk" },
        { file: "images/wallpapers/wp33-quran-page.webp", ar: "صفحة من المصحف", en: "Quran page" },
        { file: "images/wallpapers/wp34-tropical-beach.webp", ar: "شاطئ استوائي", en: "Tropical beach" },
        { file: "images/wallpapers/wp35-palm-sunset.webp", ar: "نخلة وقت الغروب", en: "Palm at sunset" },
        { file: "images/wallpapers/wp36-lagoon-cliff.webp", ar: "جبل وبحيرة خضراء", en: "Cliff and lagoon" },
        { file: "images/wallpapers/wp37-clouds.webp", ar: "فوق السحاب", en: "Above the clouds" },
        { file: "images/wallpapers/wp38-waterfall.webp", ar: "شلال", en: "Waterfall" },
        { file: "images/wallpapers/wp39-forest-light.webp", ar: "غابة وضوء", en: "Forest light" },
        { file: "images/wallpapers/wp40-forest-rays.webp", ar: "أشعة بين الأشجار", en: "Forest sunrays" },
        { file: "images/wallpapers/wp41-rocky-shore.webp", ar: "شاطئ صخري", en: "Rocky shore" },
        { file: "images/wallpapers/wp42-lake-tree.webp", ar: "شجرة على البحيرة", en: "Lone tree by the lake" },
        { file: "images/wallpapers/wp43-moon.webp", ar: "القمر", en: "The moon" },
        { file: "images/wallpapers/wp44-autumn-pond.webp", ar: "بركة الخريف", en: "Autumn pond" },
        { file: "images/wallpapers/wp45-blossoms.webp", ar: "أزهار", en: "Blossoms" },
        { file: "images/wallpapers/wp46-poppy-field.webp", ar: "حقل الخشخاش", en: "Poppy field" },
        { file: "images/wallpapers/wp47-misty-mountains.webp", ar: "جبال الضباب", en: "Misty mountains" },
        { file: "images/wallpapers/wp50-dome-old-city.webp", ar: "قبة الصخرة والمدينة القديمة", en: "Dome of the Rock and the old city" },
        { file: "images/wallpapers/wp51-nabawi-wide.webp", ar: "المسجد النبوي من بعيد", en: "Al Masjid An Nabawi, wide view" },
        { file: "images/wallpapers/wp52-dome-tiles.webp", ar: "زخارف القبة", en: "Dome tilework" },
        { file: "images/wallpapers/wp53-mosque-rose.webp", ar: "مسجد ووردة", en: "Mosque and a rose" }
    ];

    var KEY = "apl.wallpaper", ONLINE_KEY = "apl.onlineWallpapers";
    var state = null;

    /* ---------- online pictures (opt-in) ---------- */
    var BLOCK = /\bnude|\bnudity|desnud|naked|nsfw|erotic|sexual|\bsex\b|porn|lingerie|bikini|topless|explicit|gore|corpse|war dead|massacre|عار|اباح|إباح/i;   /* claude-9a M9: "Sussex"/"Essex" matched sex\\b, and bare nud matched innocent words */
    var online = { at: 0, list: [] }, ready = {}, fetching = false, preloading = false;
    function srcMode() { var m = sys.pref("wallpaperSource"); return (m === "mixed" || m === "online") ? m : "local"; }
    function srcKind() { var k = sys.pref("onlineWallpaperSource"); return (k === "bing" || k === "nasa") ? k : "both"; }
    function loadOnline() {
        try {
            var o = JSON.parse(global.localStorage.getItem(ONLINE_KEY) || "null");
            if (o && o.list) {
                o.list = o.list.filter(function (x) { return !x.bad; });              /* claude-9a M8: dead URLs used to be retried after every restart */
                o.list.forEach(function (x) { if (x.ok) ready[x.url] = true; });
                online = o;
            }
        } catch (e) {}
    }
    function saveOnline() { try { global.localStorage.setItem(ONLINE_KEY, JSON.stringify(online)); } catch (e) {} }
    function get(url) {
        return new Promise(function (resolve, reject) {
            var x = new global.XMLHttpRequest();
            x.open("GET", url, true); x.timeout = 20000;
            if (APL.netBusy) APL.netBusy(true, APL.lang !== "ar" ? "wallpapers" : "الخلفيات");   /* v8.9.108 (audit B42) */
            var off = function () { if (APL.netBusy) APL.netBusy(false); };
            x.onload = function () { off(); if (x.status >= 200 && x.status < 300) resolve(x.responseText); else reject(new Error("HTTP " + x.status)); };
            x.onerror = x.ontimeout = function () { off(); reject(new Error("network")); };
            x.send();
        });
    }
    function clean(t) { return !BLOCK.test(String(t || "")); }
    function fetchBing() {
        var mk = ["en-US", "en-GB", "en-IN", "de-DE", "fr-FR", "ja-JP", "pt-BR", "es-ES"], out = [];
        return mk.reduce(function (p, m) {
            return p.then(function () {
                return get("https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=" + m).then(function (t) {
                    var j = {}; try { j = JSON.parse(t); } catch (e) {}
                    (j.images || []).forEach(function (im) {
                        var title = String(im.title || "").replace(/\s*\(©.*$/, "") || String(im.copyright || "").replace(/\s*\(©.*$/, "");
                        if (im.urlbase && clean(title + " " + im.copyright)) out.push({ url: "https://www.bing.com" + im.urlbase + "_1920x1080.jpg", t: title, k: "bing" });
                    });
                }, function () {});
            });
        }, Promise.resolve()).then(function () { return out; });
    }
    function fetchNasa() {
        return get("https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY&count=16").then(function (t) {
            var a = []; try { a = JSON.parse(t); } catch (e) {}
            return (Array.isArray(a) ? a : []).filter(function (x) { return x && x.media_type === "image" && x.url && !/['"\s()]/.test(x.url) && clean(x.title + " " + x.explanation); })
                .map(function (x) { return { url: String(x.url), t: String(x.title || "NASA"), k: "nasa" }; });
        }, function () { return []; });
    }
    function refreshOnline(force) {
        if (fetching || srcMode() === "local") return;
        loadOnline();
        var stale = !online.at || Date.now() - online.at > 86400000 || online.kind !== srcKind();
        if (!stale && !force) { preload(); return; }
        if (global.navigator && global.navigator.onLine === false) { preload(); return; }
        fetching = true;
        var kind = srcKind();
        Promise.all([kind !== "nasa" ? fetchBing() : [], kind !== "bing" ? fetchNasa() : []]).then(function (r) {
            var seen = {}, list = [];
            r[0].concat(r[1]).forEach(function (x) { if (!seen[x.url]) { seen[x.url] = 1; list.push(x); } });
            fetching = false;
            if (list.length) { online = { at: Date.now(), kind: kind, list: list.slice(0, 80) }; saveOnline(); }
            preload();
        }, function () { fetching = false; preload(); });
    }
    /* One picture at a time: a picture counts only after it has loaded whole */
    function preload() {
        if (preloading) return;
        var todo = online.list.filter(function (x) { return !ready[x.url] && !x.bad; }).slice(0, 12), i = 0;
        if (!todo.length) return;
        preloading = true;
        (function step() {
            if (i >= todo.length || srcMode() === "local") { preloading = false; return; }
            var x = todo[i++], im = new global.Image(), settled = false;
            function end(ok) {
                if (settled) return; settled = true; clearTimeout(tm);
                if (ok) { ready[x.url] = true; x.ok = 1; } else x.bad = 1;
                saveOnline();   /* claude-9a M8: keep the outcome across restarts */
                setTimeout(step, 600);
            }
            var tm = setTimeout(function () { end(false); }, 30000);
            im.onload = function () { end(true); };
            im.onerror = function () { end(false); };
            im.src = x.url;
        })();
    }
    function onlineReadyCount() { return online.list.filter(function (x) { return ready[x.url]; }).length; }

    /* The pictures in rotation: the local ones, the online ones that loaded, or both alternating */
    function items() {
        var mode = srcMode();
        if (mode === "local") return LIST;
        var onl = online.list.filter(function (x) { return ready[x.url]; }).map(function (x) { return { file: x.url, ar: x.t, en: x.t, online: true }; });
        if (!onl.length) return LIST;
        if (mode === "online") return onl;
        var out = [], a = 0, b = 0;
        while (a < LIST.length || b < onl.length) {
            if (a < LIST.length) out.push(LIST[a++]);
            if (b < onl.length) out.push(onl[b++]);
        }
        return out;
    }

    function asset(p) { return p && global.APL_ASSET ? global.APL_ASSET(p) : p; }
    function every() {
        var m = parseInt(sys.pref("wallpaperEvery"), 10);
        return (m >= 1 && m <= 120) ? m : 5;
    }
    function on() { return sys.pref("wallpapers") !== false; }

    /* claude-9a H3: the state remembers WHICH picture (its file), not its position — items() grows and
       reorders while online pictures finish loading, so a stored index silently pointed at another picture. */
    function idxOf(f) {
        var L = items();
        for (var i = 0; i < L.length; i++) if (L[i].file === f) return i;
        return -1;
    }
    function read() {
        if (state) return state;
        var saved = null;
        try { saved = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) {}
        var L = items(), i = 0;
        if (saved && typeof saved.f === "string") { var j = idxOf(saved.f); i = j >= 0 ? j : 0; }   /* a pruned picture: start over, stable */
        else { i = saved && typeof saved.i === "number" ? saved.i % L.length : 0; if (i < 0) i = 0; }   /* old index-only saves convert once */
        state = { f: L.length ? L[i].file : "", at: (saved && saved.at) || Date.now() };
        return state;
    }
    function curIdx() { var i = idxOf(read().f); return i >= 0 ? i : 0; }
    function write() {
        try { global.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    }

    function at(i) { var L = items(); return L[((i % L.length) + L.length) % L.length]; }
    function file(i) { return at(i).file; }
    function name(i) {
        var w = at(i);
        return APL.lang === "ar" ? w.ar : w.en;
    }
    function pic(i) { var w = at(i); return w.online ? w.file : asset(w.file); }

    /* v8.7.92: the user may pin one picture: a packaged one (pref wallpaperPick = its file) or a link of his own
       (pref wallpaperPick = "custom", link in wallpaperUrl). It counts only after it has loaded; until then the rotation shows. */
    var customOk = null, customUrl = "";
    function pick() { var k = sys.pref("wallpaperPick"); return (typeof k === "string" && k) ? k : ""; }
    function pinned() {
        var k = pick();
        if (!k) return null;
        if (k.indexOf("usb:") === 0) return usbUrlFor(k.slice(4));   /* v8.9.189: a picture added from a USB stick */
        if (k === "custom") {
            var u = String(sys.pref("wallpaperUrl") || "");
            if (!/^https?:\/\/[^\s"'()]+$/i.test(u)) return null;
            if (u !== customUrl) {
                customUrl = u; customOk = false;
                var im = new global.Image();
                im.onload = function () { if (customUrl === u) { customOk = true; notify(); } };
                im.onerror = function () { if (customUrl === u) { customOk = false; try { APL.toast(APL.lang === "ar" ? "الصورة مفتحتش من اللينك" : TX("That picture would not load"), true); } catch (e) {} } };
                im.src = u;
            }
            return customOk ? u : null;
        }
        for (var j = 0; j < LIST.length; j++) if (LIST[j].file === k) return asset(k);
        return null;
    }
    /* ---------- v8.9.189: pictures from a USB stick ----------
       The stick is read with tizen.filesystem (filesystem.read is in config.xml); a chosen picture is COPIED into the
       app's own private storage, so it keeps working after the stick is taken out, and the last twelve are kept. The
       launcher never touches the APL-Audio folder. Nothing here throws: a screen without tizen.filesystem says so.
       Untested on the TV. */
    var USB_KEY = "apl.usbWallpapers";
    function usbList() {
        try { var a = JSON.parse(global.localStorage.getItem(USB_KEY) || "[]"); return Array.isArray(a) ? a : []; }
        catch (e) { return []; }
    }
    function usbSave(a) { try { global.localStorage.setItem(USB_KEY, JSON.stringify((a || []).slice(0, 12))); } catch (e) {} }
    /* v8.9.190: every picture ever copied, by its path on the stick, so a second press never copies one twice - even
       after its copy fell out of the twelve and was deleted. */
    var SEEN_KEY = "apl.usbWallpapersSeen";
    function usbSeen() {
        try { var a = JSON.parse(global.localStorage.getItem(SEEN_KEY) || "[]"); return Array.isArray(a) ? a : []; }
        catch (e) { return []; }
    }
    function usbSeenAdd(p) {
        try {
            var a = usbSeen();
            if (a.indexOf(p) >= 0) return;
            a.push(p);
            global.localStorage.setItem(SEEN_KEY, JSON.stringify(a.slice(-300)));
        } catch (e) {}
    }
    function usbUrlFor(name) {
        var a = usbList();
        for (var i = 0; i < a.length; i++) if (a[i] && a[i].n === name) return a[i].u || "";
        return "";
    }
    function usbChoices() {
        return usbList().map(function (x) { return ["usb:" + x.n, TX("USB stick") + " \u00b7 " + String(x.n).replace(/^usb-[a-z0-9]+-/, "")]; });
    }
    function fsApi() { return global.tizen && global.tizen.filesystem; }
    /* Every picture on every mounted stick, three folders deep at most, JPEG / PNG / WebP, up to 8 MB each. */
    function usbScan(cb) {
        var fs = fsApi(), out = [], done = false;
        function fin(err) { if (done) return; done = true; try { cb(out, err || ""); } catch (e) {} }
        if (!fs) { fin("no filesystem"); return; }
        var guard = setTimeout(function () { fin("timeout"); }, 8000);
        function walk(path, depth) {
            return new Promise(function (res) {
                if (depth > 3 || out.length > 200) { res(); return; }
                var settled = false;
                function end() { if (!settled) { settled = true; res(); } }
                try {
                    fs.resolve(path, function (dir) {
                        try {
                            dir.listFiles(function (files) {
                                var chain = Promise.resolve();
                                (files || []).forEach(function (f) {
                                    if (f.isDirectory) { chain = chain.then(function () { return walk(f.fullPath, depth + 1); }); return; }
                                    if (!/\.(jpe?g|png|webp)$/i.test(String(f.name || ""))) return;
                                    if (f.fileSize && f.fileSize > 8000000) return;
                                    out.push(f.fullPath);
                                });
                                chain.then(end, end);
                            }, end);
                        } catch (e) { end(); }
                    }, end, "r");
                } catch (e) { end(); }
            });
        }
        try {
            fs.listStorages(function (list) {
                var ext = (list || []).filter(function (st) {
                    return String(st.type).toUpperCase() === "EXTERNAL" && String(st.state).toUpperCase() === "MOUNTED";
                });
                if (!ext.length) { clearTimeout(guard); fin("no stick"); return; }
                var chain = Promise.resolve();
                ext.forEach(function (st) { chain = chain.then(function () { return walk(st.label, 0); }); });
                chain.then(function () { clearTimeout(guard); fin(""); }, function (e) { clearTimeout(guard); fin(String((e && e.message) || e)); });
            }, function (e) { clearTimeout(guard); fin(String((e && e.message) || e)); });
        } catch (e) { clearTimeout(guard); fin(String((e && e.message) || e)); }
    }
    /* v8.9.190: Tizen has published File.copyTo with more than one argument order, so each is tried in turn and the
       copy is then CONFIRMED by resolving the destination file - the only proof that matters. A signature that throws
       or answers nothing must not be read as "copied". */
    function copyOne(fs, src, target, done) {
        var settled = false, guard = 0, later = 0, confirmed = false;
        function fin(v) {
            if (settled) return;
            settled = true;
            clearTimeout(guard); clearTimeout(later);
            done(v || null);
        }
        guard = setTimeout(function () { fin(null); }, 15000);
        function confirm() {
            if (confirmed || settled) return;
            confirmed = true;
            try {
                fs.resolve(target, function (f) { fin({ uri: f.toURI(), path: f.fullPath }); },
                                    function () { fin(null); }, "r");
            } catch (e) { fin(null); }
        }
        function attempt(f) {
            var shapes = [
                function () { f.copyTo(target, true, confirm, function () {}); },        /* (dest, overwrite, ok, fail) */
                function () { f.copyTo(target, confirm, function () {}, true); },        /* (dest, ok, fail, overwrite) */
                function () { f.copyTo(f.fullPath, target, true, confirm, function () {}); }   /* (origin, dest, overwrite, ok, fail) */
            ];
            var i = 0;
            function next() {
                if (i >= shapes.length) { confirm(); return; }
                try { shapes[i++](); } catch (e) { next(); }
            }
            next();
            later = setTimeout(confirm, 3000);   /* whichever shape did not answer on its own is settled here */
        }
        try { fs.resolve(src, function (f) { attempt(f); }, function () { fin(null); }, "r"); }
        catch (e) { fin(null); }
    }
    /* v8.9.190: beyond the twelve kept in the list, the copied file goes. Without this every picture ever added stayed
       in wgt-private for good. */
    function pruneUsb(fs, dropped) {
        (dropped || []).forEach(function (x) {
            try {
                if (!x || !x.p) return;
                fs.resolve(x.p, function (f) { try { f.deleteFile(function () {}, function () {}); } catch (e) {} }, function () {}, "rw");
            } catch (e) {}
        });
    }
    var usbBusy = false;
    /* Copy every picture found on the stick (up to 60), skipping one that was already copied, keeping the newest twelve
       in the list. One run at a time; the whole run is bounded, and each copy is bounded on its own. */
    function usbAdd(paths, cb) {
        var fs = fsApi(), added = [];
        function fin(err) { if (finished) return; finished = true; usbBusy = false; clearTimeout(guard); try { cb(added, err || ""); } catch (e) {} }
        var finished = false;
        if (!fs) { cb(added, "no filesystem"); return; }
        if (usbBusy) { cb(added, "busy"); return; }
        usbBusy = true;
        var guard = setTimeout(function () { fin("timeout"); }, 90000);
        try {
            fs.resolve("wgt-private", function (dir) {
                var base = String(dir.fullPath || "").replace(/\/+$/, ""), i = 0;
                var have = {}, dropped = [];
                usbList().forEach(function (x) { if (x && x.s) have[x.s] = 1; });
                usbSeen().forEach(function (p) { if (p) have[p] = 1; });
                var todo = [];
                (paths || []).slice(0, 60).forEach(function (p) {
                    if (!p || have[p]) return;
                    have[p] = 1;
                    todo.push(p);
                });
                var chain = Promise.resolve();
                todo.forEach(function (p) {
                    chain = chain.then(function () {
                        return new Promise(function (ok) {
                            var ext = (String(p).split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
                            var name = "usb-" + Date.now().toString(36) + "-" + (i++) + "." + ext;
                            copyOne(fs, p, base + "/" + name, function (file) {
                                if (file) {
                                    var a = usbList();
                                    a.unshift({ n: name, u: file.uri, p: file.path, s: p, at: Date.now() });
                                    dropped = dropped.concat(a.slice(12));   /* the ones the twelve push out */
                                    usbSave(a);
                                    usbSeenAdd(p);
                                    added.push(name);
                                }
                                ok();
                            });
                        });
                    });
                });
                chain.then(function () { try { pruneUsb(fs, dropped); } catch (e) {} fin(""); },
                           function (e) { fin(String((e && e.message) || e)); });
            }, function (e) { fin(String((e && e.message) || e)); }, "rw");
        } catch (e) { fin(String((e && e.message) || e)); }
    }
    var previewFile = null;     /* v8.7.92: a picture shown while the user looks through the list (not saved) */
    function current() {
        if (!on()) return null;
        if (previewFile) return previewFile.indexOf("usb:") === 0 ? usbUrlFor(previewFile.slice(4)) : asset(previewFile);
        return pinned() || pic(curIdx());
    }

    // Pre-decode only the next compact wallpaper for a smooth changeover.
    var warmImg = null;
    function warm() {
        if (previewFile || (pick() && pinned())) return;   /* claude-9a M10: the rotation never advances while pinned, so that decode is waste */
        try {
            warmImg = new Image();
            warmImg.src = pic(curIdx() + 1);
            if (warmImg.decode) warmImg.decode().then(function () {}, function () {});
        } catch (e) {}
    }

    var listeners = [];
    var warmT = 0;
    function notify() {
        var pic = current();
        listeners.forEach(function (fn) { try { fn(pic); } catch (e) {} });
        global.clearTimeout(warmT); warmT = setTimeout(warm, 800);   /* claude-9a M10: rapid pref changes used to queue several 1080p decodes */
    }

    function next() {
        if (pick() && pinned()) return current();
        var L = items();
        if (!L.length) return current();
        var i = (curIdx() + 1) % L.length;
        state = { f: L[i].file, at: Date.now() };
        write();
        notify();
        preload();
        return current();
    }

    function restart() {
        APL.timers.cancel("wallpaper");
        if (!on()) return;
        var ms = every() * 60000;
        if (Date.now() - read().at >= ms) next();
        APL.timers.every("wallpaper", ms, function () {      // v1.2.100: shared timer; skipped while hidden
            if (!on()) return;
            next();
        });
    }

    APL.wallpapers = {
        list: function () {
            var out = items().map(function (w, i) { return { index: i, file: w.online ? w.file : asset(w.file), ar: w.ar, en: w.en, online: !!w.online }; });
            usbList().forEach(function (x, i) { out.push({ index: -1 - i, file: "usb:" + x.n, ar: TX("USB stick") + " \u00b7 " + x.n, en: TX("USB stick") + " \u00b7 " + x.n, usb: true }); });
            return out;
        },
        current: current,
        currentName: function () { return name(curIdx()); },
        index: function () { return curIdx(); },
        next: next,
        show: function (i) {
            var L = items();
            if (!L.length) return current();
            i = ((parseInt(i, 10) || 0) % L.length + L.length) % L.length;
            state = { f: L[i].file, at: Date.now() };
            write();
            notify();
            return current();
        },
        on: on,
        pinned: function () { return pick(); },
        preview: function (f) { previewFile = f || null; notify(); },
        choices: function () { return LIST.map(function (w) { return [w.file, APL.lang === "ar" ? w.ar : w.en]; }); },
        usbChoices: usbChoices, usbScan: usbScan, usbAdd: usbAdd, usbUrl: usbUrlFor, usbBusy: function () { return usbBusy; },
        every: every,
        restart: restart,
        refreshOnline: function () { refreshOnline(true); },
        onlineCount: onlineReadyCount,
        onChange: function (fn) { listeners.push(fn); return fn; }
    };

    sys.onPref("wallpapers", function () { restart(); notify(); });
    sys.onPref("wallpaperPick", function () { customUrl = ""; notify(); });
    sys.onPref("wallpaperUrl", function () { customUrl = ""; notify(); });
    sys.onPref("wallpaperEvery", function () { restart(); });
    sys.onPref("wallpaperSource", function () { state = null; refreshOnline(true); restart(); notify(); });
    sys.onPref("onlineWallpaperSource", function () { refreshOnline(true); });
    loadOnline();
    setTimeout(refreshOnline, 6000);
    setTimeout(restart, 1500);
    setTimeout(warm, 4000);
})(window);
