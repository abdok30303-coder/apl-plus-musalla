/* ============================================================
   pin-pad.js — v8.9.130: a four-digit code screen for the HDMI cover.

   Used in two places: the first time the cover is turned on (set the code, then type it again) and every
   time the cover or its settings are unlocked. The digits are typed on the remote or picked from the
   on-screen pad; Back cancels. The code itself is never shown, only how many digits are in.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL;
    var LEN = 4;
    var root = null, card = null, titleEl = null, subEl = null, dotsEl = null, msgEl = null;
    var nav = null, keys = [], buf = "", answer = null, opts = null, busy = false, session = 0;

    /* dir="auto": the browser reads the first strong character and lays the line out in that direction. */
    function isolate(e) { try { if (e && e.setAttribute) e.setAttribute("dir", "auto"); } catch (eI) {} }

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    function build() {
        root = el("div", "pinpad");
        root.id = "pinPad";
        card = el("div", "pinpad__card");
        titleEl = el("p", "pinpad__title", "");
        subEl = el("p", "pinpad__sub", "");
        dotsEl = el("div", "pinpad__dots");
        msgEl = el("p", "pinpad__msg", "");
        card.appendChild(titleEl);
        card.appendChild(subEl);
        card.appendChild(dotsEl);
        card.appendChild(msgEl);

        var grid = el("div", "pinpad__grid");
        var labels = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"];
        keys = [];
        for (var i = 0; i < labels.length; i++) {
            var k = el("button", "pinpad__key" + (labels[i] === "ok" ? " pinpad__key--ok" : "") + (labels[i] === "del" ? " pinpad__key--del" : ""),
                labels[i] === "del" ? APL.t("Delete") : labels[i] === "ok" ? APL.t("OK") : labels[i]);
            k.setAttribute("data-k", labels[i]);
            keys.push(k);
            grid.appendChild(k);
        }
        card.appendChild(grid);
        var hintEl = el("p", "pinpad__hint", APL.t("Type the digits on the remote, or pick them here. Back: cancel."));
        card.appendChild(hintEl);
        root.appendChild(card);
        /* v8.9.130: every line of text takes its direction from its own first letter. An English line inside the
           Arabic interface used to put its full stop at the wrong end. */
        isolate(titleEl); isolate(subEl); isolate(msgEl); isolate(hintEl);
    }

    function render() {
        var out = "", i;
        for (i = 0; i < LEN; i++) out += '<i class="pinpad__dot' + (i < buf.length ? " is-on" : "") + '"></i>';
        dotsEl.innerHTML = out;
    }

    function say(text) { msgEl.textContent = text || ""; }

    function finish(value) {
        if (!answer) return;
        var r = answer;
        answer = null;
        busy = false;
        try { APL.popNav(nav); } catch (e) {}
        if (root) root.classList.remove("is-open");
        if (root.parentNode) root.parentNode.removeChild(root);
        root = null;
        r(value);
    }

    function submit() {
        if (buf.length < LEN) { say(APL.t("The code is {n} digits.", { n: LEN })); return; }
        var v = buf;
        buf = "";
        render();
        finish(v);
    }

    function type(ch) {
        if (!answer) return;
        if (buf.length >= LEN) return;
        buf += ch;
        say("");
        render();
        if (buf.length === LEN) {
            var mine = session;                            // let the last dot show before the screen closes
            setTimeout(function () { if (mine === session && answer) submit(); }, 140);
        }
    }
    function del() {
        if (!answer) return;
        buf = buf.slice(0, -1);
        say("");
        render();
    }

    function onKey(code) {
        if (code >= 48 && code <= 57) { type(String.fromCharCode(code)); return true; }
        if (code >= 96 && code <= 105) { type(String(code - 96)); return true; }
        if (code === 8) { del(); return true; }        // Backspace in the PC preview
        return false;
    }

    /* ask(opts) → Promise<string|null>. null means cancelled with Back. */
    function ask(o) {
        opts = o || {};
        if (busy) return Promise.resolve(null);
        busy = true;
        buf = "";
        session++;
        if (!root) build();
        /* Over the cover the whole page except #hdmiCover is hidden, so the pad has to live inside it. */
        var host = (document.body.classList.contains("hdmicov-on") && document.getElementById("hdmiCover")) || document.body;
        host.appendChild(root);
        root.classList.add("is-open");
        titleEl.textContent = opts.title || APL.t("Enter the code");
        subEl.textContent = opts.sub || "";
        say(opts.msg || "");
        render();

        if (!nav) {
            nav = new APL.Nav({
                onSelect: function (i) {
                    var k = keys[i] && keys[i].getAttribute("data-k");
                    if (k === "del") del();
                    else if (k === "ok") submit();
                    else if (k) type(k);
                },
                onBack: function () { finish(null); },
                onKey: function (code) { return onKey(code); }
            });
        }
        nav.root = root;
        nav.setTiles(keys);
        APL.pushNav(nav);
        nav.focus(0);
        return new Promise(function (res) { answer = res; });
    }

    /* setup() → Promise<string|null>: set a code, then type it again to be sure. */
    function setup() {
        return ask({ title: APL.t("Set a code for the HDMI cover"), sub: APL.t("Four digits, chosen by you. Nobody here knows it.") })
            .then(function (first) {
                if (first === null) return null;
                return ask({ title: APL.t("Type the same code again"), sub: APL.t("So a mistyped digit does not lock you out.") })
                    .then(function (second) {
                        if (second === null) return null;
                        if (second !== first) {
                            try { APL.toast(APL.t("The two codes did not match. Start again."), true); } catch (e) {}
                            return setup();
                        }
                        return first;
                    });
            });
    }

    /* cancel(): the screen behind is closing under the pad (the cover going away, the page hiding). Answer
       nothing and take the pad off the stack, so no stale screen keeps the remote. */
    function cancel() { if (answer) finish(null); }

    APL.pinPad = { ask: ask, setup: setup, cancel: cancel, isOpen: function () { return !!answer; } };
})(window);
