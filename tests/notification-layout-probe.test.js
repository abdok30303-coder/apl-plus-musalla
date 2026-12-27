"use strict";

/* The isolated notification-layout experiment reuses one real photo across K1=0/1/2.
   Cards must be ordered, tagged and sent serially, with no second photo copy. */
var probe = require("../app/bridge/notification-layout-probe");
var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? " -> " + detail : "")); }
}

var sends = [], callbacks = [], waits = [], final = null;
probe.run({
    title: "Door",
    message: "Motion",
    iconPath: "/tmp/one-camera-photo.jpg",
    hide: 10,
    delayMs: 12000,
    send: function (card, done) { sends.push(card); callbacks.push(done); },
    wait: function (fn, ms) { waits.push({ fn: fn, ms: ms }); },
    done: function (results) { final = results; }
});

check("starts with one card only", sends.length === 1, String(sends.length));
check("first card is tagged K1=0 and keeps the same photo",
    sends[0].layout === 0 && sends[0].title === "Door [K1=0]" && sends[0].iconPath === "/tmp/one-camera-photo.jpg",
    JSON.stringify(sends[0]));
callbacks[0](true, "10", "ok");
callbacks[0](false, "duplicate", "ignored");
check("next card waits 12 seconds for the first result", sends.length === 1 && waits.length === 1 && waits[0].ms === 12000,
    "sends=" + sends.length + " waits=" + waits.length);
waits.shift().fn();
check("second card is K1=1 and reuses identical photo and text",
    sends.length === 2 && sends[1].layout === 1 && sends[1].title === "Door [K1=1]" &&
    sends[1].message === "Motion" && sends[1].iconPath === "/tmp/one-camera-photo.jpg",
    JSON.stringify(sends[1]));
callbacks[1](true, "11", "ok");
check("third card does not overlap the second", sends.length === 2 && waits.length === 1,
    "sends=" + sends.length + " waits=" + waits.length);
waits.shift().fn();
check("third card is K1=2 and reuses the same photo", sends.length === 3 && sends[2].layout === 2 &&
    sends[2].title === "Door [K1=2]" && sends[2].iconPath === "/tmp/one-camera-photo.jpg",
    JSON.stringify(sends[2]));
callbacks[2](true, "12", "ok");
check("final result records exactly one outcome for each layout",
    final && final.length === 3 && final.map(function (r) { return r.layout; }).join(",") === "0,1,2" &&
    final.every(function (r) { return r.ok; }), JSON.stringify(final));

console.log("notification-layout-probe: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
