/* ============================================================
   glass.js — pre-blurred glass for the launcher's chrome.

   The panels used backdrop-filter. On a Tizen set that is the most
   expensive thing on screen: the blur is re-run every time a tile
   scales on focus or a panel slides in. This freezes the backdrop
   once per artwork (a 48x27 copy upscaled to a 480x270 tile, so the
   downscale itself is the blur, enlarged a quarter and a quarter
   brighter), then shows the slice that sits under each surface. Opening a panel, moving focus or changing the
   artwork then only changes background-position: nothing filters,
   and nothing is drawn per frame.

     src()      the frozen backdrop in use ("" when there is none)
     lens(x,y)  the background-position for a stage point
     offset(el) stage rectangle of an element, ignoring transforms
     paint()    re-slice every surface now
     refresh()  re-read the artwork, then paint (debounced)
     setSource(url)  force an artwork (a page that is not the Home
                     Screen, e.g. a fixed backdrop); release() undoes it.
     onChange(fn)    called with the new backdrop ("" when there is
                     none), for a sheet that shows it full-frame.

   Everything is behind body.glass, added here, so the skin can be
   switched off and the old translucent fills come straight back.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL = global.APL || {};

    var BAKE_W = 480, BAKE_H = 270;      /* 1/4 of the stage */
    var TINY_W = 96, TINY_H = 54;        /* v8.9.86: 1/20 - the frost keeps the coarse shapes of the picture behind it, like his reference glass (was 48x27, a smooth smear) */
    var TINY_OW = 48, TINY_OH = 27;      /* v8.9.86: the 8.9.80 frost (1/40, no desaturation) is kept for every surface except the full-screen widget and the listening-page widget */
    var ZOOM = 1.25;                     /* the backdrop is enlarged behind the glass */
    var LIGHT = 1.05;                    /* 5 % brighter: the pane reads as lit, not washed out */

    /* Every surface that should read as a lens. Add a selector here and it
       gets the material, with no other change. The profile row in Control
       Center is deliberately NOT one: a circle that small only shows a
       smear, and it sits next to the avatar that must stay flat. */
    var TARGETS = [
        ".dock",
        ".status",            /* the clock and avatar pill */
        ".scard__art--glass"
        /* v8.9.113: .cc__t left the lens set - the grid scrolls and its slices lagged a frame behind,
           which read as tearing; the tiles are solid now (launcher.css). */
    ];

    /* v8.7.80: with a gradient chosen (body.txt-mauve) the launcher widgets get the same pre-blurred, light and neutral pane (no shade, no backdrop-filter, which the TV ignores) */
    var WIDGETS = [".statusx", ".hekam-widget", ".rw", ".sx-strip", ".sx-panel", ".sx-dome"];   /* v8.9.113: the listening card and the reciter modal left the widget lenses - both move/scroll over live content and the slice lagged a frame; they are solid now (custom.css) */   /* v8.9.85: the unified widget's sections get their own panes - the same frosted mechanism as the old widgets, one slice per section */
    function targets() { return TARGETS.concat(WIDGETS).join(","); }
    function widgetsOn() { return document.body.classList.contains("txt-mauve") || !!document.querySelector(".hekam-widget--grad"); }
    function isWidget(el) { var c = el.classList; return c.contains("statusx") || c.contains("hekam-widget") || c.contains("rw") || c.contains("sx-strip") || c.contains("sx-panel") || c.contains("sx-dome") || (c.contains("status") && body.classList.contains("txt-mauve")); }   /* v8.7.83: the clock pill joins the widgets while a gradient is on */

    var baked = "";          /* data URL of the frozen backdrop */
    var bakedFrom = "";      /* the artwork it was made from */
    var forced = "";         /* setSource() override */
    var timer = 0, empty = 0, tries = 0;
    var settle = 0;          /* second look, once the new backdrop has faded in */
    var body = null;

    function $(id) { return document.getElementById(id); }

    function urlOf(el) {
        if (!el) return "";
        /* The backdrop is an <img> inside the layer (launcher.js showPicture):
           that bitmap is painted whole, where a background filled itself in a
           line at a time as it decoded. */
        /* Not the brand card's logo: that is an <img> too, and slicing it put a
           blurred app icon behind the dock on every channel without artwork. */
        var pic = el.querySelector ? el.querySelector("img:not(.brandcard__icon)") : null;
        if (pic && pic.currentSrc) return pic.currentSrc;
        var bg = global.getComputedStyle(el).backgroundImage || "";
        var m = /url\(["']?([^"')]+)["']?\)/.exec(bg);
        return m ? m[1] : "";
    }

    /* The artwork on screen. A generated brand card has no URL (it is a
       gradient), and those keep the plain translucent fill: an empty
       answer is a valid answer. */
    /* The layer on screen. During a crossfade two layers carry is-active and the
       earlier one can still be the one leaving, so the launcher names the app
       whose backdrop is live and this follows that name. */
    function sceneEl() {
        /* The element that was actually faded in, recorded by launcher.js. A
           dock app has more than one layer carrying its id - its own artwork,
           then a poster for it - and both are inserted immediately before bgA,
           so each new one lands LATER in the document. "The first one with this
           id" was therefore always the oldest: the app's own backdrop stayed
           under the glass while the dynamic picture was on screen, which is the
           blurred app backdrop the dock, the pill and the Control Center kept
           showing. */
        var live = document.body.__bgLive;
        if (live && document.documentElement.contains(live)) return live;
        var id = document.body.getAttribute("data-bg-app"), i, list, hit = null;
        if (id) {
            list = document.querySelectorAll(".bg[data-app]");
            for (i = 0; i < list.length; i++) {
                if (list[i].getAttribute("data-app") === id) hit = list[i];   // the newest
            }
            if (hit) return hit;
        }
        /* The named layer can be gone by now (a layer is removed once it has
           faded): whatever is still on screen is the picture. #bgBlur is not in
           this chain on purpose - it is the blurred copy, so slicing it gives a
           pane of a blur, which is what the Control Center was showing. */
        var act = document.querySelectorAll(".bg.is-active");
        return act.length ? act[act.length - 1] : null;
    }

    function scene() {
        /* The layer on screen decides, including when its answer is "no picture":
           Settings and a channel with no artwork are a gradient. Falling through
           to bgA/bgB here read a layer that is still fading out, so leaving an app
           for Settings kept the app's film under the dock and the pill. */
        var el = sceneEl();
        if (el) return urlOf(el);
        return urlOf($("bgA")) || urlOf($("bgB"));
    }

    /* The pane for each artwork is rendered once and kept, so a picture that
       comes back (the ten-second rotation, a step back along the row) is shown
       on a slice that is already made: nothing is drawn on the frame that
       changes the backdrop. */
    var cache = {}, order = [], CACHE_MAX = 12;
    function remember(src, data) {
        if (!src || !data) return;
        if (cache[src] && cache[src] !== data) unbake(cache[src]);   /* claude-8a M2: a re-render used to orphan the old grid and twin */
        if (!cache[src]) order.push(src);
        cache[src] = data;
        while (order.length > CACHE_MAX) {
            var old = order.shift(), d = cache[old];
            delete cache[old];
            if (d !== baked) unbake(d);      // the pane on screen keeps its measure; unbake() also protects a grid shared with a live entry
        }
    }

    /* How bright the picture is under each surface. The pane is an opaque slice of
       the picture laid over the surface's own tint, so on a white poster the dock
       and the clock pill were white glass with white text on it, and the Control
       Center's labels barely read. The 48x27 sample the pane is made from is kept as
       a grid of luminances (one cell = 40x40 px of the stage), and each pane is then
       darkened - or, in the light theme, veiled - just enough for its own text. */
    var oldOf = {};          /* v8.9.86: data URL of a bake -> its 8.9.80-style twin (48x27 frost, no desaturation) */
    var lums = {};           /* luminance grid of each pane, by its data URL */
    /* v8.8.2: when the picture on screen is swapped, drop its luminance grid too - unless a cached
       pane still uses it. Without this, a grid whose pane was evicted from the cache while on
       screen stayed in lums forever (a slow leak on a launcher that runs for weeks). */
    function unbake(old) {
        if (!old || !lums[old]) return;
        for (var k in cache) if (cache[k] === old) return;
        delete lums[old];
        if (oldOf[old]) { delete lums[oldOf[old]]; delete oldOf[old]; }
    }
    function chan(c) {
        c = Math.min(1, c / 255 * LIGHT);
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    function grid(canvas) {
        try {
            var d = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data, g = [], i;
            for (i = 0; i < d.length; i += 4) g.push(0.2126 * chan(d[i]) + 0.7152 * chan(d[i + 1]) + 0.0722 * chan(d[i + 2]));
            g.w = canvas.width; g.h = canvas.height;
            return g;
        } catch (e) { return null; }
    }

    /* For each kind of surface: the luminance its pane must stay under for white
       text (dark theme), the shade it never goes below, and in the light theme the
       luminance it must stay above for dark text, with its least veil. A pill and a
       tile carry text; the dock carries only icons, so it is only kept from turning
       into a white plate. Sources stays dark in both themes (white text). */
    var TUNE = {
        pill: { y: 0.09, shade: 0.30, ly: 0.55, veil: 0.45 },
        dock: { y: 0.22, shade: 0.10, ly: 0.42, veil: 0.30 },
        tile: { y: 0.07, shade: 0.55, ly: 0.60, veil: 0.55 },
        card: { y: 0.06, shade: 0.70, dark: true },
        widget: { y: 0.42, shade: 0, ly: 0, veil: 0 }      /* every widget pane is evened to the same brightness: a bright sky is toned down a little and a dark mountain lifted a little */
    };
    function kindOf(el) {
        var c = el.classList;
        if (c.contains("cc__t")) return "tile";
        if (c.contains("dock")) return "dock";
        if (c.contains("scard__art--glass")) return "card";
        if (isWidget(el)) return "widget";
        return "pill";
    }
    /* Mean, brightest and darkest cell under a stage rectangle. */
    function under(g, r) {
        var gw = g.w || 48, gh = g.h || 27, cw = 1920 / gw, ch = 1080 / gh;
        var x0 = Math.max(0, Math.floor(r.x / cw)), x1 = Math.min(gw - 1, Math.floor((r.x + r.w - 1) / cw));
        var y0 = Math.max(0, Math.floor(r.y / ch)), y1 = Math.min(gh - 1, Math.floor((r.y + r.h - 1) / ch));
        var sum = 0, n = 0, hi = 0, lo = 1, x, y, v;
        for (y = y0; y <= y1; y++) {
            for (x = x0; x <= x1; x++) {
                v = g[y * gw + x];
                sum += v; n++;
                if (v > hi) hi = v;
                if (v < lo) lo = v;
            }
        }
        return n ? { mean: sum / n, hi: hi, lo: lo } : null;
    }
    function tint(layer, el, r, srcImg, legacy, wideRect) {
        var t = TUNE[kindOf(el)], g = lums[srcImg || baked], s = null;
        /* v8.9.88: the strip, the panels, the dome and the clock card of the full-screen widget share ONE brightness read (the whole widget), so none of them is darker than the others */
        var ur = r;
        try {
            if (wideRect && el.closest && (el.closest(".sx-strip,.sx-panel,.sx-dome") || (el.classList.contains("status") && body.classList.contains("sx-unified")))) ur = wideRect;
        } catch (eU) {}
        s = g ? under(g, ur) : null;
        if (kindOf(el) === "widget") {
            var yw = s ? s.mean : 0.2, ylw = yw, sh = 0, vl = 0;
            if (yw > t.y) sh = 1 - Math.pow(t.y / yw, 1 / 2.2);
            /* v8.7.82: dark pictures stay dark (never lifted): the pane follows the wallpaper; only a very bright patch is toned down a little */
            layer.style.setProperty("--glass-shade", Math.min(0.5, sh).toFixed(3));
            layer.style.setProperty("--glass-veil", Math.min(0.6, vl).toFixed(3));
            /* v8.7.83: a dark pane (dark wallpaper) gets no light halo on its gradient text: CSS reads this class (and body.night) */
            /* v8.7.86 legibility: a mid-tone wallpaper (pane brightness 0.20 to 0.62) used to get a mid-tone pane, where neither the dark nor the light gradient text has contrast. It now goes to the dark smoky pane (about 0.17) with the light text and dark edge; dark and very bright wallpapers behave as before */
            var lw = yw * Math.pow(1 - Math.min(0.5, sh), 2.2);
            /* v8.9.86: a bright wallpaper goes to the same smoky pane too (his reference: a bright canopy under a clearly readable frosted panel); before, a bright picture left a pale pane where the gold and gradient text vanished */
            if (legacy) {
                /* the 8.9.80 rule, untouched, for every widget except the full-screen one and the listening bar */
                if (yw >= 0.20 && yw < 0.62) { sh = 1 - Math.pow(0.17 / yw, 1 / 2.2); layer.style.setProperty("--glass-shade", Math.min(0.5, sh).toFixed(3)); lw = yw * Math.pow(1 - Math.min(0.5, sh), 2.2); }
            } else if (yw >= 0.28) { sh = 1 - Math.pow(0.27 / yw, 1 / 2.2); layer.style.setProperty("--glass-shade", Math.min(0.6, sh).toFixed(3)); lw = yw * Math.pow(1 - Math.min(0.6, sh), 2.2); }
            /* v8.7.87 automatic legibility check: the light gradient text needs a contrast of about 4.5 against the BRIGHTEST spot of the pane, not only its average.
               If a bright patch of the wallpaper sits under the widget and would reach that limit, the pane is deepened just enough (never beyond 0.6) so the text stays readable. */
            if (s && lw < 0.2 && s.hi > yw) {
                var lim = 0.12, hiL = s.hi * Math.pow(1 - Math.min(0.5, sh), 2.2);
                if (hiL > lim) {
                    var sh2 = Math.min(0.6, 1 - Math.pow(lim / s.hi, 1 / 2.2));
                    if (sh2 > sh) { sh = sh2; layer.style.setProperty("--glass-shade", sh.toFixed(3)); }
                }
            }
            /* v8.9.88: a surface whose own patch of wallpaper is darker than the widget as a whole is lifted (a pale veil) to the widget's level, so the strip is never darker than the panels */
            if (ur !== r && g) {
                var sl = under(g, r), lwl = sl ? sl.mean * Math.pow(1 - Math.min(0.6, sh), 2.2) : lw;
                if (lwl < lw) { vl = Math.min(0.5, (lw - lwl) / (1 - lwl)); layer.style.setProperty("--glass-veil", vl.toFixed(3)); }
            }
            try { el.classList.toggle("cg-dark", lw < (legacy ? 0.2 : 0.30)); } catch (eD) {}
            return;
        }
        var light = !t.dark && body.classList.contains("theme-light");
        if (!light) {
            /* Black over the slice: in the screen's sRGB blend the luminance falls as
               (1 - shade) ^ 2.2. Half the mean, half the brightest cell, so a bright
               spot under the label counts. */
            var min = t.shade, y = s ? 0.5 * s.mean + 0.5 * s.hi : 1, a = 0;
            if (t.dark && body.classList.contains("perf")) min = 0.9;
            if (y > t.y) a = 1 - Math.pow(t.y / y, 1 / 2.2);
            layer.style.setProperty("--glass-shade", Math.max(min, Math.min(0.92, a)).toFixed(3));
        } else {
            /* A pale veil: it lifts a dark picture to the luminance dark text needs. */
            var yl = s ? 0.5 * s.mean + 0.5 * s.lo : 0, vt = Math.pow(t.ly, 1 / 2.2), v = Math.pow(yl, 1 / 2.2), w = 0;
            if (v < vt) w = (vt - v) / (1 - v);
            layer.style.setProperty("--glass-veil", Math.max(t.veil, Math.min(0.95, w)).toFixed(3));
        }
    }

    /* Two canvases, both off the animation path. The second is the only
       "blur": drawing 48x27 into 480x270 is a 10x upscale, which the
       compositor smooths for free. */
    function draw(img) {
        /* The glass enlarges what sits behind it by a quarter: sample the
           middle 80% of the artwork, so every slice is a 1.25x crop of the
           backdrop and the edges of the pane never show the pixels the
           surface used to sit on. */
        var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        var sw = iw / ZOOM, sh = ih / ZOOM;

        var tiny = document.createElement("canvas");
        tiny.width = TINY_W;
        tiny.height = TINY_H;
        tiny.getContext("2d").drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, TINY_W, TINY_H);

        var out = document.createElement("canvas");
        out.width = BAKE_W;
        out.height = BAKE_H;
        var c = out.getContext("2d");
        c.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in c) c.imageSmoothingQuality = "high";
        /* Brightness is baked once here: no filter, no redraw, on the TV's
           animation path. */
        if ("filter" in c) c.filter = "brightness(" + LIGHT + ") saturate(0.55)";
        c.drawImage(tiny, 0, 0, BAKE_W, BAKE_H);
        var data = out.toDataURL("image/jpeg", 0.72), g = grid(tiny);
        if (g) lums[data] = g;
        /* v8.9.86: the twin every other surface keeps (exactly the 8.9.80 bake) */
        try {
            var tinyO = document.createElement("canvas");
            tinyO.width = TINY_OW; tinyO.height = TINY_OH;
            tinyO.getContext("2d").drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, TINY_OW, TINY_OH);
            var outO = document.createElement("canvas");
            outO.width = BAKE_W; outO.height = BAKE_H;
            var cO = outO.getContext("2d");
            cO.imageSmoothingEnabled = true;
            if ("imageSmoothingQuality" in cO) cO.imageSmoothingQuality = "high";
            if ("filter" in cO) cO.filter = "brightness(" + LIGHT + ")";
            cO.drawImage(tinyO, 0, 0, BAKE_W, BAKE_H);
            var dataO = outO.toDataURL("image/jpeg", 0.72), gO = grid(tinyO);
            if (gO) lums[dataO] = gO;
            oldOf[data] = dataO;
            var imO = new global.Image(); imO.src = dataO; if (imO.decode) { try { imO.decode().then(function () {}, function () {}); } catch (eO) {} }
        } catch (eT) {}
        return data;
    }

    var rendering = {};
    var failed = {};   /* claude-8a H1: a bake that comes back empty used to be retried on every sync() forever */
    /* One render per artwork, however many ask for it: a bake finishing after
       the focus moved on still answers everybody, and nothing is dropped. */
    function render(src, cb, el) {
        if (cache[src]) { cb(cache[src]); return; }
        if (failed[src]) { if (Date.now() - failed[src] < 30000) { cb(""); return; } delete failed[src]; }   /* 30 s before a retry */
        if (rendering[src]) { rendering[src].push(cb); return; }
        rendering[src] = [cb];
        function finish(data) {
            var list = rendering[src] || [], i;
            delete rendering[src];
            if (data) remember(src, data);
            else { failed[src] = Date.now(); var fk = 0, fs; for (fs in failed) if (++fk > 40) { failed = {}; break; } }   /* keep the map bounded */
            for (i = 0; i < list.length; i++) { try { list[i](data); } catch (e) {} }
        }
        var img = null, started = false, objectUrl = "";
        /* The launcher hands over the <img> it has already decoded and put on
           screen (launcher.js passes it from whenDecoded / showPicture). Drawing
           THAT element is one canvas pass: no second fetch of a 1080p file, no
           second decode. Re-fetching here is why the pane trailed the picture by
           an app, a second at a time on a cold row. */
        /* Only a same-origin bitmap can be read back out of a canvas: an <img>
           straight from image.tmdb.org taints it and toDataURL throws, which left
           every TMDB pane empty. Such a picture keeps the blob fetch below.
           Local packaged files (wallpapers, tiles, file://) are same-origin and
           must never go through CORS fetch (which fails on file://). */
        var isRemote = /^https?:\/\//i.test(src);
        if (el && !isRemote) {
            img = el;
            started = true;
            if (el.decode) el.decode().then(paintSource, paintSource);
            else paintSource();
            global.setTimeout(paintSource, 400);
            return;
        }
        /* onload fires before every row is decoded. Drawing then bakes a
           half-decoded picture into the pane, and the 10x upscale shows it as
           the backdrop filling in line by line - which is what a first visit to
           an app looked like. The whole bitmap is awaited first. */
        var painted = false;
        function paintSource() {
            if (painted) return;
            painted = true;
            var data = "";
            try { data = draw(img); } catch (e) { data = ""; }
            if (objectUrl) { try { global.URL.revokeObjectURL(objectUrl); } catch (e) {} objectUrl = ""; }
            if (!data) { finish(""); return; }
            /* Decode the frozen pane before anyone can show it: a pane whose
               bitmap is not ready paints an empty frame first, which is a
               flicker in exactly the moment the picture changes. */
            var im = new global.Image();
            var settled = false;
            function ok() { if (settled) return; settled = true; finish(data); }
            im.src = data;
            if (im.decode) im.decode().then(ok, ok);
            else { im.onload = ok; im.onerror = ok; }
            global.setTimeout(ok, 250);
        }
        function useImage(url, cors) {
            if (started) return;
            started = true;
            img = new global.Image();
            /* A poster from the catalogue lives on images.justwatch.com: without
               this the canvas is tainted, toDataURL throws, and every lens would
               quietly disappear behind remote artwork. */
            if (cors) img.crossOrigin = "anonymous";
            img.onload = function () {
                if (img.decode) img.decode().then(paintSource, paintSource);
                else paintSource();
                global.setTimeout(paintSource, 400);    // a decode that never settles
            };
            img.onerror = function () {
                if (objectUrl) { try { global.URL.revokeObjectURL(objectUrl); } catch (e) {} objectUrl = ""; }
                finish("");
            };
            img.src = url;
        }

        /* image.tmdb.org serves a CORS fetch of a poster with
           `Access-Control-Allow-Origin: *` but Chromium refuses that same file as
           an <img crossorigin="anonymous">, so every TMDB backdrop lost its lens
           and fell back to a plain fill. The bytes are fetched as a blob instead:
           a blob URL is same-origin, so the canvas is readable as usual. Hosts
           whose fetch is refused still take the plain <img> path. */
        var remote = /^https?:\/\//i.test(src);
        if (remote && global.fetch && global.URL && global.URL.createObjectURL) {
            /* v8.9.97: a fetch that never answers used to leave this artwork pending for good; after 8 s the plain <img> path takes over */
            var settled = false, fbTimer = global.setTimeout(function () { if (settled) return; settled = true; useImage(src, true); }, 8000);
            global.fetch(src, { mode: "cors", credentials: "omit" }).then(function (r) {
                if (!r.ok) throw new Error("http " + r.status);
                return r.blob();
            }).then(function (blob) {
                if ((blob.type || "").indexOf("image/") !== 0) throw new Error("not an image");
                if (settled) return;
                settled = true; global.clearTimeout(fbTimer);
                objectUrl = global.URL.createObjectURL(blob);
                useImage(objectUrl, false);
            }).catch(function () { if (settled) return; settled = true; global.clearTimeout(fbTimer); useImage(src, true); });
        } else {
            useImage(src, remote);
        }
    }

    var wanted = "";         /* the artwork that should be on screen right now */

    function bake(src, done, el) {
        if (!src) { drop(); return; }
        wanted = src;
        if (src.indexOf("grad:") === 0) {
            if (src === bakedFrom && baked) { paint(); if (done) done(); return; }
            unbake(baked);
            baked = gradImage(src.slice(5).split("|"));
            bakedFrom = src;
            forget();
            paint();
            notify();
            if (done) done();
            return;
        }
        if (src === bakedFrom && baked) { paint(); if (done) done(); return; }
        render(src, function (data) {
            /* A render that lands after the focus has moved on is kept for next
               time, not shown. Without this a fast scroll shows panes out of
               order, and each late one is a jump the eye catches at once. */
            if (data && data !== baked && src === wanted) {
                unbake(baked);
                baked = data;
                bakedFrom = src;
                forget();
                paint();
                notify();
            }
            if (done) done();
        }, el);
    }

    /* The pane for a picture that is about to be shown (the next title of the
       app in focus): made now, so the change lands on a ready slice. */
    function prefetch(src) {
        if (src && !cache[src] && src !== bakedFrom) render(src, function () {});
    }

    /* No artwork: hide every lens and leave the CSS fills in charge. */
    function drop() {
        var list = document.querySelectorAll(targets()), i, l;
        unbake(baked);
        baked = "";
        bakedFrom = "";
        wanted = "";
        for (i = 0; i < list.length; i++) {
            l = list[i].__cgLayer;
            if (l) { l.classList.remove("is-on"); try { l.style.backgroundImage = "none"; } catch (eB) {} }   /* claude-8a L8: drop the decoded bitmap too */
            list[i].__cgKey = "";
        }
        notify();
    }

    function notify() {
        if (typeof api.onChange === "function") api.onChange(baked);
    }

    function forget() {
        var list = document.querySelectorAll(targets()), i;
        for (i = 0; i < list.length; i++) list[i].__cgKey = "";
    }

    /* The layer is inserted, never written into the surface's own
       background: the tiles keep their tint, their ::after sheen and the
       white plate on focus, and the text simply sits above it. */
    function layerFor(el) {
        var l = el.__cgLayer;
        if (l && l.parentNode === el) return l;
        l = document.createElement("i");
        l.className = "cg__glass" + (isWidget(el) ? " cg__glass--w" : "");
        l.setAttribute("aria-hidden", "true");
        el.insertBefore(l, el.firstChild);
        el.__cgLayer = l;
        el.__cgKey = "";
        return l;
    }

    /* Stage rectangle from layout offsets. A focused tile is scaled and a
       panel slides in, so a client rect would sample the transformed box
       and leave the slice a few pixels off; offsets ignore all of that. */
    function offset(el) {
        var x = 0, y = 0, n = el;
        while (n && n !== body && n !== document.documentElement) {
            x += n.offsetLeft;
            y += n.offsetTop;
            n = n.offsetParent;
        }
        return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }

    function lens(x, y) { return (-x) + "px " + (-y) + "px"; }

    /* The skin is decided by the preference, never by load order. Nothing added
       the body class when this file ran before the pref store had settled, so
       the Control Center kept its plain fills and the pill's clock sat under its
       own pane, which is a black hole where the time should be. */
    function ensure() {
        if (!body) body = document.body;
        if (!body) return false;
        if (body.classList.contains("glass")) return true;
        if (!skinOn()) return false;
        body.classList.add("glass");
        wire();
        return true;
    }

    /* An app with no artwork is backed by a gradient (Sheets of Light, a brand
       card). There is no URL to slice, so the pane is drawn from the very
       colours behind it: the glass is on every app, and nothing has to be
       dropped while a picture that will never come is waited for. */
    function gradOf(el) {
        if (!el) return "";
        var cs = global.getComputedStyle(el);
        var stops = String(cs.backgroundImage || "").match(/rgba?\([^)]+\)/g) || [];
        if (!stops.length) {
            var c = cs.backgroundColor;
            if (!c || c === "transparent" || /rgba?\(0, 0, 0, 0\)/.test(c)) return "";
            stops = [c];
        }
        return "grad:" + stops.join("|");
    }

    function gradScene() { return gradOf(sceneEl()); }

    function gradImage(stops) {
        var out = document.createElement("canvas");
        out.width = BAKE_W;
        out.height = BAKE_H;
        var c = out.getContext("2d");
        var g = c.createLinearGradient(0, 0, 0, BAKE_H), i;
        for (i = 0; i < stops.length; i++) {
            g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), stops[i].trim());
        }
        c.fillStyle = g;
        c.fillRect(0, 0, BAKE_W, BAKE_H);
        /* The same brightness the baked pictures carry. */
        c.fillStyle = "rgba(255, 255, 255, " + (LIGHT - 1) + ")";
        c.fillRect(0, 0, BAKE_W, BAKE_H);
        var data = out.toDataURL("image/jpeg", 0.72);
        var tiny = document.createElement("canvas");
        tiny.width = TINY_W;
        tiny.height = TINY_H;
        tiny.getContext("2d").drawImage(out, 0, 0, TINY_W, TINY_H);
        var g = grid(tiny);
        if (g) lums[data] = g;
        return data;
    }

    /* v8.9.86: only the full-screen widget's sections and the listening-page widget carry the new frost; every other surface keeps the 8.9.80 one */
    function isNewGlass(el) {
        try {
            /* v8.9.88: every widget takes the glass of the listening-page Quran widget (the 8.9.80 frost) by default;
               v8.9.89: the lighter 8.9.86 pane is the "Light" choice of Widget Glass */
            if (!body.classList.contains("glass-lite")) return false;
            if (el.closest && el.closest(".sx-strip,.sx-panel,.sx-dome,.qa-widget-slot")) return true;
            return el.classList.contains("status") && body.classList.contains("sx-unified");
        } catch (e) { return false; }
    }
    function paint() {
        if (!skinOn()) { drop(); return; }
        if (!ensure()) return;
        if (!baked) return;
        var list = document.querySelectorAll(targets()), i, el, r, key, l;
        var wideRect = null;   /* claude-8a M5: the shared widget read was re-run per surface */
        try { var wb0 = document.querySelector(".statusx--wide:not(.statusx--qa)"); if (wb0 && wb0.offsetWidth) wideRect = offset(wb0); } catch (eW) {}
        var clear = body.classList.contains("glass-clear");
        var theme = body.className.indexOf("theme-light") > -1 ? "l" : "d";
        if (body.classList.contains("perf")) theme += "p";
        for (i = 0; i < list.length; i++) {
            el = list[i];
            if (!el.offsetWidth || el.offsetHeight < 4) continue;
            if (clear && isWidget(el)) continue;   /* v8.7.86: fully transparent widgets build no pane at all */
            r = offset(el);
            /* The artwork is part of the key, so a new picture re-slices even when
               the surface has not moved; the theme too, which decides the tint. */
            var lgc = !isNewGlass(el), useSrc = (lgc && oldOf[baked]) || baked;
            key = r.x + "," + r.y + "," + r.w + "," + r.h + ":" + baked.length + ":" + baked.slice(-24) + ":" + theme + (lgc ? "o" : "n");
            l = el.__cgLayer;
            if (el.__cgKey === key && l && l.parentNode === el && l.classList.contains("is-on")) continue;
            el.__cgKey = key;
            l = layerFor(el);
            l.classList.toggle("cg__glass--w", isWidget(el));
            if (l.__src !== useSrc) {
                /* The pane is already rendered (see the cache above): one style
                   write, laid over the old pane, which leaves on the next frame.
                   Nothing fades over anything and nothing is ever empty, so the
                   dock and the pill cannot shimmer. */
                var n = document.createElement("i");
                n.className = "cg__glass is-on" + (isWidget(el) ? " cg__glass--w" : "");
                n.setAttribute("aria-hidden", "true");
                n.__src = useSrc;
                n.className += lgc ? "" : " cg__glass--new";
                n.style.backgroundImage = 'url("' + useSrc + '")';
                n.style.setProperty("--gx", (-r.x) + "px");
                n.style.setProperty("--gy", (-r.y) + "px");
                tint(n, el, r, useSrc, lgc, wideRect);
                el.insertBefore(n, l.parentNode === el ? l.nextSibling : el.firstChild);
                el.__cgLayer = n;
                (function (old) {
                    global.setTimeout(function () { if (old && old.parentNode) { old.__cgGone = true; old.parentNode.removeChild(old); } }, 32);
                })(l);
                continue;
            }
            l.style.setProperty("--gx", (-r.x) + "px");
            l.style.setProperty("--gy", (-r.y) + "px");
            tint(l, el, r, useSrc, lgc, wideRect);
            l.classList.add("is-on");
        }
    }

    /* Bake the picture now and call back once the pane is ready, so the caller can
       swap the picture and the glass in the same frame (launcher.js setPoster). */
    function prepare(src, done, el) {
        if (!done) { if (src) bake(src, null, el); return; }
        var called = false, tmo = 0;
        function call() { if (called) return; called = true; if (tmo) { global.clearTimeout(tmo); tmo = 0; } done(); }
        if (!src) { call(); return; }
        if (src === bakedFrom && baked) { call(); return; }
        bake(src, call, el);
        /* A bake can fail (artwork without CORS, no canvas, a dead server): the
           picture must still change, so the caller is never left waiting for it,
           and a failure answers at once. A bake that is merely slow is worth
           waiting for: a catalogue picture seen for the first time is a fetch of
           a 1080p file, and cutting it off at 450 ms swapped the picture while
           the dock still sliced the one before it - the pane that caught up a
           second later, on the first pass through the apps only. */
        tmo = global.setTimeout(call, 1200);
    }

    function refresh() {
        if (!skinOn()) { drop(); return; }
        global.clearTimeout(timer);
        timer = global.setTimeout(function () {
            var src = forced || scene() || gradScene();
            /* Nothing behind (a generated brand card, a channel with no poster):
               the pane goes, so the dock and the Control Center never keep the
               last app's backdrop. Not on the spot, though: a poster that lands a
               frame later would blank the dock for a moment. One look after 240 ms
               decides, and a bake starting in between cancels it. */
            global.clearTimeout(empty);
            if (!src) {
                empty = global.setTimeout(function () { if (!scene() && !gradScene()) drop(); }, 240);
                /* Nothing behind yet - the catalogue has not answered or the
                   first layer is still being shown. Look again shortly instead
                   of waiting for a key, which is why the glass used to arrive
                   only after the first press. */
                if (++tries < 12) global.setTimeout(refresh, 200);
                return;
            }
            tries = 0;
            bake(src);
        }, 120);
        /* The backdrop of the app being focused fades in after the key, so the
           first look can still see the app before it: look again once the
           fade is done, or the lens would keep the old artwork. */
        global.clearTimeout(settle);
        settle = global.setTimeout(sync, 520);
    }

    /* Bake again only when the artwork really changed. */
    function sync() {
        var src = forced || scene() || gradScene();
        if (src && src !== bakedFrom) bake(src);
    }

    function setSource(url) { forced = url || ""; refresh(); }

    /* The sheet on a page with no Home Screen behind it: release() really does
       drop the lens, unlike moving focus. */
    function release() {
        forced = "";
        global.clearTimeout(timer);
        timer = global.setTimeout(function () { if (scene()) refresh(); else drop(); }, 120);
    }

    var api = {
        src: function () { return baked; },
        lens: lens,
        offset: offset,
        paint: paint,
        prepare: prepare,
        prefetch: prefetch,
        refresh: refresh,
        setSource: setSource,
        release: release
    };
    APL.glass = api;
    /* Shared frosted-glass window style for modal windows (zakat, inheritance, future prayer tracker, qada/kaffara). Add class "apl-gbox". */
    (function () {
        var st = document.createElement("style"); st.id = "apl-gbox-css";
        st.appendChild(document.createTextNode(
            ".apl-gbox{border:3px solid #ffd36b;border-radius:28px;box-shadow:0 0 0 2000px rgba(0,0,0,.5);background:rgba(16,22,34,.9);-webkit-backdrop-filter:blur(44px) saturate(1.5);backdrop-filter:blur(44px) saturate(1.5);color:#fff;overflow:hidden}" +
            ".apl-gbox .is-focused{transform:none!important;box-shadow:none!important;transition:none!important}" +
            "body.no-wblur .apl-gbox{background:rgba(11,18,28,.97);-webkit-backdrop-filter:none;backdrop-filter:none}" +
            "body.perf .apl-gbox{background:rgba(11,18,28,.97);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 0 0 2000px rgba(0,0,0,.6)}"));
        (document.head || document.documentElement).appendChild(st);
    })();


    /* A page that opens over the Home Screen re-slices after its own layout
       has settled: one call, and its panes carry the material. */
    var afterT = [];
    APL.glassAfter = function (el) {
        if (el && el.classList) el.classList.add("has-glass");
        /* A panel's tiles have no geometry until they have slid in, so one look
           at 0 ms only dresses whichever tile was already laid out. Look again
           as the panel arrives. */
        /* Two later looks as well: a panel opened during a cold scroll can
           arrive before the poster's pane has been baked, and it used to keep
           whatever the dock had until the next key. */
        var iA;
        for (iA = 0; iA < afterT.length; iA++) global.clearTimeout(afterT[iA]);   /* claude-8a M4: panels opened in a row used to multiply the looks */
        afterT = [0, 120, 400, 900, 1600, 2600].map(function (ms) {
            return global.setTimeout(function () { sync(); paint(); }, ms);
        });
    };

    function skinOn() {
        var p = APL.sys && APL.sys.pref;
        if (!p) return false;
        if (p("lightMode") === true) return false;
        if (p("visualEffects") === false) return false;
        return true;
    }

    function apply() {
        body = document.body;
        if (!body) return;
        if (!skinOn()) {
            body.classList.remove("glass");
            drop();
            return;
        }
        body.classList.add("glass");
        refresh();
        wire();
    }

    /* Wired once, and only while the skin is on. */
    var wired = false;
    function wire() {
        if (wired) return;
        wired = true;
        if (APL.timers && APL.timers.every) APL.timers.every("glass-widgets", 2000, function () { if (!document.body.classList.contains("mihrab-active") && widgetsOn() && !document.hidden && !document.documentElement.classList.contains("apl-away")) paint(); });   /* v8.8.2: no 2 s repaint of the Home Screen panes while the Living Mihrab covers it */
        /* v8.7.83: a widget that rebuilds its content (innerHTML) throws its pane away with it, and the new pane only came with the next 2 s look: a frame or more
           of bare, transparent widget. The mutation callback runs before the frame is drawn, so the pane goes back in the same frame (no clearing, no waiting). */
        try {
            if (global.MutationObserver && document.body) {
                new global.MutationObserver(function (recs) {
                    if (document.body.classList.contains("mihrab-active")) return;   /* v8.8.2: nothing glass is visible under the Mihrab */
                    var i, j, nd, hit = false;
                    for (i = 0; i < recs.length && !hit; i++) {
                        for (j = 0; j < recs[i].removedNodes.length; j++) {
                            nd = recs[i].removedNodes[j];
                            if (nd && nd.classList && nd.classList.contains("cg__glass") && !nd.__cgGone) { hit = true; break; }
                        }
                    }
                    if (hit && skinOn()) { try { paint(); } catch (eP) {} }
                }).observe(document.body, { childList: true, subtree: true });
            }
        } catch (eM) {}
        refresh();
        /* The first artwork lands late, and a page that opens over the Home
           Screen asks again once it has: three cheap looks, then silence. */
        /* The artwork lands when the catalogue answers, which is well after
           this runs: look early and often, so the pane is up with the picture
           instead of appearing a second or two later. */
        [0, 250, 600, 1000, 1600, 2400, 3600].forEach(function (ms) {
            global.setTimeout(function () { refresh(); sync(); }, ms);
        });
        /* One look after a key, once its move has started, instead of one on the
           key down, one on the key up and one at the end of every transition
           (the scale, the colour and the background of both tiles, in the
           Control Center and along the dock): each of those read the layout of
           every surface while the focus was still animating, about thirty style
           passes per move, which the TV's slower processor showed as a Control
           Center that did not follow the remote. */
        var later = 0;
        function soon() {
            if (later) return;
            later = global.setTimeout(function () { later = 0; paint(); sync(); }, 90);
        }
        document.addEventListener("keyup", soon, true);
        /* A transition matters only when it can move a surface or change the
           picture: a backdrop that has finished fading, or a panel, the Home
           Screen or a sheet that carries glass. A tile scaling on focus moves
           nothing the panes are cut from (they ignore transforms). */
        document.addEventListener("transitionend", function (e) {
            var t = e.target;
            if (!t || !t.classList) return;
            if (t.classList.contains("bg") || (t.querySelector && t.querySelector(TARGETS.join(",")))) soon();
        }, true);
        /* Surfaces rebuilt while the glass is on (Control Center redraws its
           tiles on every move) get their lens back within a frame: no flash of
           the plain fill, no glass that appears and is gone again. */
        if (global.MutationObserver) {
            var observer = new global.MutationObserver(function (recs) {
                if (document.body.classList.contains("mihrab-active")) return;   /* v8.8.2 */
                /* claude-8a H2: the pane insert/remove of a swap is our own work - without this
                   filter every paint() re-armed the observer while the backdrop was changing */
                var iO, jO, nO, real = false;
                for (iO = 0; iO < recs.length && !real; iO++) {
                    for (jO = 0; jO < recs[iO].addedNodes.length; jO++) { nO = recs[iO].addedNodes[jO]; if (nO && nO.classList && !nO.classList.contains("cg__glass")) { real = true; break; } }
                    for (jO = 0; !real && jO < recs[iO].removedNodes.length; jO++) { nO = recs[iO].removedNodes[jO]; if (nO && nO.classList && !nO.classList.contains("cg__glass")) { real = true; break; } }
                }
                if (!real) return;
                global.clearTimeout(observer._t);
                observer._t = global.setTimeout(paint, 40);
            });
            observer.observe(body, { childList: true, subtree: true });
            /* A backdrop becoming the one on screen is the moment the panes
               should follow it. Watching the stage beats guessing times: on a
               cold start no .bg is active for the first second or two, so every
               timer fired into an empty scene and the glass only appeared after
               the first key press. */
            /* Only a backdrop layer (or the body, which names the live app) is
               a reason to look: every class change in the page used to count,
               so each move of the focus asked for the picture again. */
            var boom = 0;
            var layers = new global.MutationObserver(function (records) {
                if (document.body.classList.contains("mihrab-active")) return;   /* v8.8.2 */
                var i, t, hit = false;
                for (i = 0; i < records.length && !hit; i++) {
                    t = records[i].target;
                    hit = t === body || !!(t.classList && t.classList.contains("bg"));
                }
                if (!hit) return;
                global.clearTimeout(boom);
                boom = global.setTimeout(function () { refresh(); sync(); }, 60);
            });
            layers.observe(body, { attributes: true, attributeFilter: ["class", "style"], subtree: true });
        }
        global.addEventListener("resize", paint);
    }

    function start() {
        apply();
        /* The pref store and the screen settle at their own pace, and this used
           to bail out here for good if the class was not on the body yet: one
           boot-order race and the glass never came on at all, which is what
           "it renders and is stable later" looked like. Look again instead. */
        [120, 900, 1800].forEach(function (ms) { global.setTimeout(apply, ms); });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
})(window);
