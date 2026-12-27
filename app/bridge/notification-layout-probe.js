"use strict";

/* One received camera picture, three Samsung notification key-1 values, in order.
   This is used only by the separate 8.9.358 layout-probe build. Each next card waits
   for the prior D-Bus result and a quiet interval, so the TV can show the label. */
var LAYOUTS = [0, 1, 2];

function run(opts) {
    opts = opts || {};
    if (typeof opts.send !== "function" || typeof opts.done !== "function") {
        throw new TypeError("layout probe needs send and done callbacks");
    }
    var send = opts.send;
    var wait = typeof opts.wait === "function" ? opts.wait : setTimeout;
    var delay = Math.max(0, parseInt(opts.delayMs, 10) || 12000);
    var index = 0;
    var results = [];

    function next() {
        if (index >= LAYOUTS.length) {
            opts.done(results.slice());
            return;
        }
        var layout = LAYOUTS[index++];
        var card = {
            layout: layout,
            title: String(opts.title || "") + " [K1=" + layout + "]",
            message: String(opts.message || ""),
            iconPath: String(opts.iconPath || ""),
            hide: opts.hide
        };
        var settled = false;
        function finish(ok, id, out) {
            if (settled) return;
            settled = true;
            results.push({ layout: layout, ok: !!ok, id: String(id || ""), out: String(out || "") });
            if (index < LAYOUTS.length) wait(next, delay);
            else opts.done(results.slice());
        }
        try { send(card, finish); }
        catch (e) { finish(false, "", e && e.message ? e.message : e); }
    }

    next();
}

module.exports = { run: run };
