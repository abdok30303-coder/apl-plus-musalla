/* ============================================================
   settings.js — the Settings app, Apple TV–style split view:
   large icon on the left (+ description of the selected row),
   list on the right, selected row in white, values on the right.
   OK enters a submenu / changes a value; Back goes up a level.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;
    var root, titleEl, cardEl, descEl, fullEl, pathEl, detailEl, listEl, wrapEl, nav;
    var levels = [];
    var listY = 0;
    var isOpen = false;

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html !== undefined) e.innerHTML = html;
        return e;
    }

    function buildDom() {
        root = el("section", "settings");
        root.appendChild(el("div", "settings__bg"));
        titleEl = el("h1", "settings__title");
        var hero = el("div", "settings__hero");
        cardEl = el("div", "settings__card");
        descEl = el("p", "settings__desc");
        fullEl = el("p", "settings__full");            /* v8.9.121: the whole value of a row that does not fit */
        detailEl = el("div", "settings__detail");      /* v8.9.130: a long explanation, shown while the row is focused */
        pathEl = el("p", "settings__path");
        hero.appendChild(cardEl); hero.appendChild(descEl); hero.appendChild(fullEl); hero.appendChild(detailEl); hero.appendChild(pathEl);
        var wrap = wrapEl = el("div", "settings__listwrap");
        listEl = el("div", "settings__list");
        wrap.appendChild(listEl);
        root.appendChild(titleEl); root.appendChild(hero); root.appendChild(wrap);
        document.body.appendChild(root);

        nav = new APL.Nav({
            onFocus: onFocus,
            onSelect: onSelect,
            onBack: back,
            onKey: onKey,
            onEdge: onEdge,
            /* Radio and every other Settings sub-list must receive each
               physical UP/DOWN event from the Tizen 6.5 remote. */
            rawArrowKeys: true
        });
    }

    function cur() { return levels[levels.length - 1]; }

    /* ---------- values shown on the right ---------- */
    function onOff(v) { return v ? APL.t("On") : APL.t("Off"); }

    /* Without Vetro on the screen (sys.noVetro), the screen's own settings and what closes apps can't work:
       their rows say so instead of "Unavailable" a minute later, or a switch that does nothing. */
    var VETRO_TYPES = { tv: true, tvmode: true, game: true, native: true, service: true };
    /* v8.9.209 (LG): on an LG screen the answer is not "Vetro is missing" - webOS has no root at all, so the row says
       what the platform is. Samsung keeps its own wording. */
    function vetroMissingText() { return global.IS_WEBOS ? APL.t("Not on this screen (LG): it needs root, and webOS gives an app no root.") : APL.t("Needs Vetro"); }
    function needsVetro(item) {
        /* v8.9.121: Vetro there but its root not connected is the same answer for the viewer: this row cannot work now.
           Saying so at once beats a row that waits 25 s and then says Unavailable. */
        var noRoot = !!sys.noVetro() || (sys.rootDown && sys.rootDown());
        return !!item && noRoot && (VETRO_TYPES[item.type] || item.vetro === true);
    }

    function valueHtml(item) {
        switch (item.type) {
            case "info": return item.get();
            case "action": return (typeof item.get === "function") ? item.get() : "";
            case "toggle": return onOff(item.get ? item.get() : sys.pref(item.key));   /* v8.9.342: a switch whose default is on */
            case "choice":
                var v = item.get ? item.get() : sys.pref(item.key);   /* v8.9.120: get/set lets a choice edit a value that is not one plain pref (the iqama minutes) */
                for (var i = 0; i < item.options.length; i++) if (item.options[i][0] === v) return item.options[i][1];
                for (var i2 = 0; i2 < item.options.length; i2++) if (v !== undefined && v !== null && String(item.options[i2][0]) === String(v)) return item.options[i2][1];
                return (v === undefined || v === null) ? String(item.options[0][1]) : String(v);
            case "volume":
                var vol = sys.audio.getVolume();
                return '<span class="srow__bar"><i style="width:' + vol + '%"></i></span>' + vol;
            case "mute": return onOff(sys.audio.isMute());
            case "hide": return (sys.pref("hiddenApps").indexOf(item.id) === -1) ? APL.t("Visible") : APL.t("Hidden");
            case "tvmode":
                return sys.tvItem("pictureMode").then(function (it) { return it ? sys.pictureModeName(it.value) : APL.t("Unavailable"); },
                                                      function () { return APL.t("Unavailable"); });
            case "game":
                return sys.game.get().then(function (g) { return onOff(g.on); }, function () { return APL.t("Unavailable"); });
            case "flag": return sys.pref("aerialHidden").indexOf(item.token) === -1 ? APL.t("Show") : APL.t("Hide");
            case "service": return APL.services.isCut(item.group) ? APL.t("Blocked") : APL.t("Active");
            case "native":
                return sys.native.get(item.id).then(function (n) { return nativeText(item, n); }, function () { return APL.t("Unavailable"); });
            default: return "";
        }
    }

    /* Screen setting: a slider, or the list of its values. */
    function nativeText(item, n) {
        if (item.options) {
            for (var i = 0; i < item.options.length; i++) if (item.options[i][0] === n) return item.options[i][1];
            return String(n);
        }
        var d = sys.native.info(item.id);
        var pct = Math.round(100 * (n - d.min) / Math.max(1, d.max - d.min));
        return '<span class="srow__bar"><i style="width:' + pct + '%"></i></span>' + (item.format ? item.format(n) : n);
    }
    function nativeChoice(item, row) {
        var L = cur();
        sys.native.get(item.id).then(function (n) {
            // Two values: OK switches straight from one to the other
            if (item.options.length === 2) {
                var next = item.options[0][0] === n ? item.options[1] : item.options[0];
                // The other screen settings of the menu too: one switch can change another (Start on Salah Launcher, Autorun)
                var slot = row.querySelector(".srow__value");
                if (slot) slot.textContent = "…";                         // the screen is being asked: shown at once
                // Any failure says so, even one thrown before the write starts: "…" must never stay on its own
                Promise.resolve().then(function () { return sys.native.set(item.id, next[0]); })
                    .then(function () { refreshNativeRows(row); },
                          function (e) { APL.toast((e && e.message) || APL.t("The screen refused this setting for now")); refreshNativeRows(row); });
                return;
            }
            var at = 0;
            var opts = item.options.map(function (o, k) {
                if (o[0] === n) at = k;
                return { type: "nativeoption", id: item.id, label: o[1], v: o[0], selected: o[0] === n, desc: item.desc };
            });
            levels.push({ node: { label: item.label, icon: L.node.icon, children: opts }, index: at });
            render("fwd");
        }, function (e) { APL.toast(e.message); });
    }
    /* Slider: the value shown changes right away, the write goes out after the last key press. */
    var nativeTimer = null;
    function nativeSlide(item, row, direction) {
        var d = sys.native.info(item.id), slot = row.querySelector(".srow__value");
        function step(steps) {
            item._value = Math.max(d.min, Math.min(d.max, item._value + steps * (d.step || 1)));
            slot.innerHTML = nativeText(item, item._value);
            clearTimeout(nativeTimer);
            nativeTimer = setTimeout(function () {
                sys.native.set(item.id, item._value).catch(function (e) {
                    APL.toast(e.message);
                    item._value = undefined;
                    fillValue(row);
                });
            }, 350);
        }
        if (item._value !== undefined) { step(direction); return; }
        // Value not read yet: key presses add up while waiting for the screen's answer
        item._steps = (item._steps || 0) + direction;
        if (item._reading) return;
        item._reading = true;
        sys.native.get(item.id).then(function (v) {
            var steps = item._steps;
            item._reading = false;
            item._steps = 0;
            item._value = v;
            step(steps);
        }, function (e) { item._reading = false; item._steps = 0; APL.toast(e.message); });
    }

    function accessory(item) {
        if (needsVetro(item)) return "";
        if (item.type === "menu" || item.type === "choice" || item.type === "tvmode" || (item.type === "native" && item.options && item.options.length > 2)) return APL.icon("chevron", 26, 2.4);
        if (item.type === "nativeoption" && item.selected) return APL.icon("check", 28, 2.6);
        if (item.type === "samsung") return APL.icon("external", 24, 2);
        if ((item.type === "option" || item.type === "tvoption") && item.selected) return APL.icon("check", 28, 2.6);
        return "";
    }

    function tvHtml(item, v) {
        if (v === null || v === undefined) return APL.t("Unavailable");
        var it = item._meta || { min: 0, max: 50 };
        var pct = Math.round(100 * (v - it.min) / Math.max(1, it.max - it.min));
        return '<span class="srow__bar"><i style="width:' + pct + '%"></i></span>' + v;
    }

    /* v8.9.121: a row whose value does not fit (max-width 380px, ellipsis) shows the whole value under the description on the
       left, where there is room to wrap it. The row itself never changes shape, so the list never jumps, and it follows the
       row it was opened for even when the value arrives late. */
    var fullRow = null;
    function showFull() {
        if (!fullEl) return;
        var v = fullRow ? fullRow.querySelector(".srow__value") : null;
        var txt = v ? (v.textContent || "").trim() : "";
        if (txt && v.scrollWidth > v.clientWidth + 1) {
            if (fullEl.textContent !== txt) fullEl.textContent = txt;
            fullEl.classList.add("is-on");
        } else {
            fullEl.classList.remove("is-on");
            fullEl.textContent = "";
        }
    }
    function afterValue(row) { if (row === fullRow) showFull(); }

    function fillValue(row) {
        var item = row._item;
        if (needsVetro(item)) { row.querySelector(".srow__value").textContent = vetroMissingText(); afterValue(row); return; }
        if (item.type === "tv") {
            var slot0 = row.querySelector(".srow__value");
            slot0.textContent = "…";
            sys.tvItem(item.id).then(function (it) {
                item._meta = it;
                slot0.innerHTML = tvHtml(item, it ? (it.target !== undefined ? it.target : it.value) : null);
                afterValue(row);
            }, function () { slot0.textContent = APL.t("Unavailable"); afterValue(row); });
            return;
        }
        var v = valueHtml(item);
        var slot = row.querySelector(".srow__value");
        if (v && typeof v.then === "function") {
            slot.textContent = "…";
            v.then(function (txt) { slot.innerHTML = txt; afterValue(row); });
        } else {
            slot.innerHTML = v === undefined || v === null ? "" : v;
        }
        afterValue(row);
    }

    function makeRow(item) {
        var row = el("div", "srow" + (item.type === "info" ? " srow--info" : ""));
        row._item = item;
        row.appendChild(el("span", "srow__label", ""));
        row.firstChild.textContent = item.label;
        row.appendChild(el("span", "srow__value"));
        row.appendChild(el("span", "srow__acc", accessory(item)));
        fillValue(row);
        return row;
    }

    /* v8.7.94: the picture shown across the whole Settings backdrop while looking through the Choose a Background list ("" = the normal backdrop) */
    function setBackdrop(f) {
        if (!root || !root.firstChild) return;
        var bgEl = root.firstChild, bl = document.getElementById("bgBlur");
        if (f) bgEl.style.background = "linear-gradient(rgba(0,0,0,0.22), rgba(0,0,0,0.40)), url('" + f + "') center / cover no-repeat";
        else bgEl.style.background = (document.body.classList.contains("perf") && bl && bl.style.background)
            ? "linear-gradient(160deg, rgba(36,84,168,0.62), rgba(10,26,66,0.86)), " + bl.style.background
            : "";
    }
    function render(enterDir) {
        var L = cur(), node = L.node;
        setBackdrop("");
        try { if (APL.wallpapers && APL.wallpapers.preview) APL.wallpapers.preview(null); } catch (eP) {}   /* a picture only looked at in the list is never kept */
        titleEl.textContent = node.label;
        // Top level of Settings: Apple's large Settings icon, as on tvOS.
        if (levels.length === 1) {
            // Apple's real Settings icon (fallback: the drawn version)
            var src = global.APL_ASSET ? global.APL_ASSET("images/settings-icon.png") : "images/settings-icon.png";
            cardEl.innerHTML = '<img class="settings__appicon" alt="" src="' + src + '">';
            cardEl.firstChild.onerror = function () { cardEl.innerHTML = APL.settingsArt(430); };
        } else {
            cardEl.innerHTML = APL.icon(node.icon || "gear", 250, 1.3);
        }
        cardEl.classList.toggle("is-app", levels.length === 1);
        listEl.innerHTML = "";
        if (wrapEl) wrapEl.scrollTop = 0;
        listY = 0;
        listEl.style.transform = "translateY(0)";
        // Section titles ("VIDEO", "AUDIO"…): shown, never selectable
        var rows = [];
        node.children.forEach(function (item) {
            if (item.type === "section") {
                var h = el("div", "srow__section");
                h.textContent = item.label;
                listEl.appendChild(h);
                return;
            }
            var r = makeRow(item);
            listEl.appendChild(r);
            rows.push(r);
        });
        // Entry animation on the container: the list keeps its own
        // transform for scrolling (otherwise the animation blocks it).
        if (enterDir) {
            wrapEl.classList.remove("is-enter-fwd", "is-enter-back");
            void wrapEl.offsetWidth;
            wrapEl.classList.add(enterDir === "back" ? "is-enter-back" : "is-enter-fwd");
        }
        var want = L.index || 0;        // setTiles refocuses the 1st row: keep the position we want
        nav.setTiles(rows);
        nav.focus(Math.min(want, rows.length - 1));
    }

    /* ---------- focus ---------- */
    function ensureVisible(row) {
        if (!row) return;
        if (wrapEl) wrapEl.scrollTop = 0;
        // Margins to stay out of the list's top / bottom fade zones.
        var view = 880, top = row.offsetTop, h = row.offsetHeight;
        if (top + listY < 30) listY = -top + 30;
        else if (top + h + listY > view - 80) listY = view - 80 - top - h;
        listEl.style.transform = "translateY(" + listY + "px)";
    }

    /* v8.9.130: a row can carry a long explanation instead of one line. It shows in the hero area while that row
       is focused, one short line per point, at reading size, and goes away with the row. */
    function detailText(t) {
        return String(t === undefined || t === null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function showDetail(item) {
        if (!detailEl) return;
        var lines = item && item.detail;
        var hero = detailEl.parentNode;
        if (!lines || !lines.length) {
            detailEl.classList.remove("is-on");
            detailEl.innerHTML = "";
            if (hero) hero.classList.remove("is-detail");
            return;
        }
        var html = "", i;
        for (i = 0; i < lines.length; i++) html += '<p class="settings__dline">' + detailText(APL.t(lines[i])) + "</p>";
        detailEl.innerHTML = html;
        detailEl.classList.add("is-on");
        if (hero) hero.classList.add("is-detail");   /* v8.9.130: the icon steps aside so the explanation has the room */
    }

    function onFocus(i, row) {
        cur().index = i;
        ensureVisible(row);
        var item = row._item;
        descEl.textContent = item.desc || (item.type === "menu" ? "" : "");
        showDetail(item);
        fullRow = row;
        showFull();
        /* v8.7.94: looking through the Choose a Background list shows the picture and its name at once, with no OK needed */
        if (item.type === "option" && item.key === "wallpaperPick" && APL.wallpapers) {
            var W = APL.wallpapers, f = "", l = W.list ? W.list() : [], k;
            if (item.v && item.v !== "custom") for (k = 0; k < l.length; k++) if (l[k].file.slice(-item.v.length) === item.v) { f = l[k].file; break; }
            if (f) {
                cardEl.innerHTML = '<div class="settings__wpbox"><div class="settings__wpprev" style="background-image:url(\'' + f + '\')"></div><div class="settings__wpname"></div></div>';
                cardEl.querySelector(".settings__wpname").textContent = item.label;
            } else cardEl.innerHTML = APL.icon("photo", 250, 1.3);
            setBackdrop(f);
            try { if (W.preview && sys.pref("wallpapers") !== false) W.preview(item.v && item.v !== "custom" ? item.v : null); } catch (eW) {}
        }
        pathEl.style.display = "none";
    }

    function refreshRow(row) { fillValue(row); row.querySelector(".srow__acc").innerHTML = accessory(row._item); }
    function refreshNativeRows(row) {
        var rows = row.parentNode ? row.parentNode.children : [row];
        for (var i = 0; i < rows.length; i++) if (rows[i]._item && rows[i]._item.type === "native") refreshRow(rows[i]);
    }

    function onSelect(i, row) {
        var item = row._item, L = cur();
        if (needsVetro(item)) { APL.toast(global.IS_WEBOS ? vetroMissingText() : APL.t("This needs Vetro, which isn't on this screen.")); return; }
        switch (item.type) {
            case "menu":
                L.index = i;
                levels.push({ node: item, index: 0 });
                render("fwd");
                break;
            case "choice":
                L.index = i;
                var sel = item.get ? item.get() : sys.pref(item.key), selIndex = 0;
                var opts = item.options.map(function (o, k) {
                    if (o[0] === sel) selIndex = k;
                    return { type: "option", label: o[1], v: o[0], key: item.key, set: item.set, apply: item.apply, selected: o[0] === sel, desc: item.desc };
                });
                levels.push({ node: { label: item.label, icon: L.node.icon, children: opts }, index: selIndex });
                render("fwd");
                break;
            case "option":
                if (item.set) item.set(item.v); else sys.setPref(item.key, item.v);
                if (item.apply) item.apply(item.v);
                back();
                break;
            case "toggle":
                /* v8.9.342: flip what the row shows, not the raw pref - with a default-on switch the
                   two disagree and the first press would turn it on again. */
                if (item.set) item.set(!(item.get ? item.get() : sys.pref(item.key)));
                else sys.setPref(item.key, !sys.pref(item.key));
                refreshRow(row);
                break;
            case "flag":
                var off = sys.pref("aerialHidden").slice(), at = off.indexOf(item.token);
                if (at === -1) off.push(item.token); else off.splice(at, 1);
                sys.setPref("aerialHidden", off);
                refreshRow(row);
                break;
            case "mute":
                sys.audio.setMute(!sys.audio.isMute());
                refreshRow(row);
                break;
            case "hide":
                var hidden = sys.pref("hiddenApps").slice();
                var k = hidden.indexOf(item.id);
                if (k === -1) hidden.push(item.id); else hidden.splice(k, 1);
                sys.setPref("hiddenApps", hidden);
                refreshRow(row);
                if (APL.reloadApps) APL.reloadApps();
                break;
            case "samsung":
                sys.openSamsungSettings().catch(function (e) { APL.toast(e.message); });
                break;
            case "tvmode":
                L.index = i;
                sys.tvItem("pictureMode").then(function (it) {
                    var curMode = it ? it.value : null, at = 0;
                    var modes = sys.PICTURE_MODES.map(function (m, n) {
                        if (m[0] === curMode) at = n;
                        return { type: "tvoption", label: m[1], v: m[0], selected: m[0] === curMode, desc: item.desc };
                    });
                    levels.push({ node: { label: item.label, icon: L.node.icon, children: modes }, index: at });
                    render("fwd");
                }, function (e) { APL.toast(e.message); });
                break;
            case "tvoption":
                sys.setPictureMode(item.v).then(function () {
                    APL.toast(APL.t("Picture Mode: {mode}", { mode: item.label }), true);
                    back();
                }, function (e) { APL.toast(e.message); });
                break;
            case "game": {
                /* v8.9.190: the input is read BEFORE the command goes out - the AVOC round trip can take a second and the
                   screen's answer must not decide which input the choice belongs to. No input, no record: the row says so
                   instead of dropping the choice silently. */
                var gKeyP = null;
                try { gKeyP = sys.game.inputKey ? sys.game.inputKey() : null; } catch (e) {}
                sys.game.get().then(function (g) {
                    return sys.game.set(!g.on);
                }).then(function (g) {
                    APL.toast(g.pending ? APL.t("Game Mode requested: it will turn on as soon as you switch to HDMI or USB-C")
                                        : (g.on ? APL.t("Game Mode on") : APL.t("Game Mode off")), true);
                    /* v8.9.191: the save WAITS for the input read. The read starts before the command, but the command can
                       answer first (a 200 ms AVOC round trip against a 1.5 s VIDEOSOURCE read), and reading a captured
                       variable at this point is what told the owner "not on an input" while he was on one. */
                    try {
                        var save = function (k) {
                            try {
                                if (k && sys.game.rememberKey) sys.game.rememberKey(k, g.on);
                                else if (!k && sys.game.inputKey) APL.toast(APL.t("Not on an input: this choice is not kept for one"), true);
                            } catch (e) {}
                        };
                        if (gKeyP && gKeyP.then) gKeyP.then(save, function () { save(null); });
                        else save(null);
                    } catch (e) {}
                    refreshRow(row);
                }, function (e) { APL.toast(e.message); });
                break;
            }
            case "native":
                L.index = i;
                if (item.options) nativeChoice(item, row);
                break;
            case "nativeoption":
                sys.native.set(item.id, item.v).then(function () { back(); }, function (e) { APL.toast(e.message); });
                break;
            case "service":
                APL.services.toggle(item.group).then(function () { refreshRow(row); });
                break;
            case "action":
                item.run();
                break;
            default: break;
        }
    }

    function onKey(code) {
        /* Settings is an ordered vertical list. Do not hand UP/DOWN to the
           generic nearest-rectangle algorithm: while a long list is translated
           during scrolling, stale geometry can make it find no neighbour. An
           explicit list step is deterministic and leaves LEFT, RIGHT, OK and
           Back to their existing handlers. */
        if ((code === APL.KEY.UP || code === APL.KEY.DOWN) && nav && nav.tiles && nav.tiles.length > 1) {
            var direction = code === APL.KEY.UP ? -1 : 1;
            var next = (nav.index + direction + nav.tiles.length) % nav.tiles.length;
            nav.focus(next);
            if (APL.sound) APL.sound.tick();
            return true;
        }

        var row = nav.current();
        // A slider of the screen's settings without Vetro: ◀ ▶ do nothing (no request that can't be answered)
        if (row && (row._item.type === "native" || row._item.type === "tv") && needsVetro(row._item) &&
            (code === APL.KEY.LEFT || code === APL.KEY.RIGHT)) return true;
        if (row && row._item.type === "native" && !row._item.options && (code === APL.KEY.LEFT || code === APL.KEY.RIGHT)) {
            nativeSlide(row._item, row, code === APL.KEY.RIGHT ? 1 : -1);
            return true;
        }
        if (row && row._item.type === "tv" && (code === APL.KEY.LEFT || code === APL.KEY.RIGHT)) {
            var item = row._item;
            sys.tvAdjust(item.id, code === APL.KEY.RIGHT ? 1 : -1, function (nv) {
                row.querySelector(".srow__value").innerHTML = tvHtml(item, nv);
            }).catch(function (e) { APL.toast(e.message); });
            return true;
        }
        if (!row || row._item.type !== "volume") return false;
        if (code === APL.KEY.LEFT || code === APL.KEY.RIGHT) {
            sys.audio.setVolume(sys.audio.getVolume() + (code === APL.KEY.RIGHT ? 1 : -1));
            fillValue(row);
            return true;
        }
        return false;
    }

    function onEdge(dir) {
        if (!nav || !nav.tiles || nav.tiles.length <= 1) return;
        if (dir === "up" && nav.index === 0) {
            nav.focus(nav.tiles.length - 1);
            if (APL.sound) APL.sound.tick();
        } else if (dir === "down" && nav.index === nav.tiles.length - 1) {
            nav.focus(0);
            if (APL.sound) APL.sound.tick();
        }
    }

    function back() {
        if (levels.length > 1) { levels.pop(); render("back"); }
        else close();
    }

    /* ---------- open / close ---------- */
    /* sectionLabel: the English name of a top-level menu ("Connection"), translated or not. */
    var treeLoading = false;
    function open(sectionLabel) {
        if (!APL.settingsTree) {
            /* v8.7.98: settings-tree.js is no longer in the eager bundle: load it on first open, then open. */
            if (treeLoading || !APL.lazyLoad) return;
            treeLoading = true;
            APL.lazyLoad("js/settings-tree.js", function (ok) {
                treeLoading = false;
                if (ok && APL.settingsTree) open(sectionLabel);
                else if (APL.toast) { try { APL.toast(APL.t("Could not load settings, try again"), true); } catch (eT) {} }
            });
            return;
        }
        if (!root) buildDom();
        levels = [{ node: APL.settingsTree(), index: 0 }];
        if (sectionLabel) {
            var kids = levels[0].node.children;
            for (var i = 0; i < kids.length; i++) {
                if ((kids[i].label === sectionLabel || kids[i].label === APL.t(sectionLabel)) && kids[i].type === "menu") {
                    levels[0].index = i;
                    levels.push({ node: kids[i], index: 0 });
                    break;
                }
            }
        }
        render();
        // Performance mode: background = pre-blurred artwork of the selected app (no live blur).
        var bl = document.getElementById("bgBlur"), bgEl = root.firstChild;
        bgEl.style.background = (document.body.classList.contains("perf") && bl && bl.style.background)
            ? "linear-gradient(160deg, rgba(36,84,168,0.62), rgba(10,26,66,0.86)), " + bl.style.background
            : "";
        root.classList.add("is-open");
        document.body.classList.add("has-settings");
        APL.pushNav(nav);
        isOpen = true;
    }

    function close() {
        if (!root) return;
        setBackdrop("");
        try { if (APL.wallpapers && APL.wallpapers.preview) APL.wallpapers.preview(null); } catch (eP) {}
        root.classList.remove("is-open");
        document.body.classList.remove("has-settings");
        APL.popNav(nav);
        isOpen = false;
    }

    APL.settings = { open: open, close: close, isOpen: function () { return isOpen; } };
})(window);
