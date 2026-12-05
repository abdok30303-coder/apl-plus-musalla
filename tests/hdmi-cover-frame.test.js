/* v8.9.132 (owner's TV, 8.9.131: "a black screen and nothing else", and "a message with OK to close the cover,
   and it never goes away"): the cover screen is a window, not the whole screen.
   - the pane lives inside one window, and the window is smaller than the screen, so nothing can black it out
   - the rest of the screen is the launcher's frame: the clock, the input's name, and the card with the way out
   - a message fired while the cover is up is not hidden with everything else (it used to be, so a wrong code or
     a refused action said nothing at all)
   - the hint says what actually gets you out: the code */
var assert = require("assert"), fs = require("fs"), path = require("path");
var js = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hdmi-cover.js"), "utf8");
var css = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");

/* ---------- 1. the window, and the pane inside it ---------- */
var iWin = js.indexOf('win = el("div", "hdmicov__win")');
var iPane = js.indexOf('pane = el("div", "hdmicov__pane")');
var iAppend = js.indexOf("win.appendChild(pane)");
var iRoot = js.indexOf("root.appendChild(win)");
assert(iWin > 0 && iPane > iWin, "the pane is built after the window");
assert(iAppend > iPane && iRoot > iAppend, "and it is put inside the window, which is put on the page");

/* ---------- 2. the frame that stays ---------- */
["hdmicov__chrome--top", "hdmicov__chrome--left", "hdmicov__chrome--right", "hdmicov__chrome--bottom"].forEach(function (cls) {
    assert(js.indexOf(cls) > 0, "the frame piece is missing: " + cls);
    assert(css.indexOf("." + cls) > 0, "the frame piece has no style: " + cls);
});
assert(/clockEl = el\("p", "hdmicov__clock"/.test(js), "the clock is on the frame");
assert(/clockEl\.textContent = clockText\(\)/.test(js), "and it is filled with the time");
assert(/startClock\(\);\n        note\("overlay-pane"/.test(js), "the clock starts with the cover");
assert(/stopClock\(\);/.test(js), "and stops when the cover goes");
assert(/titleEl\.textContent = c\.name/.test(js), "the input's name is on the frame");

/* ---------- 3. the window is not the whole screen ---------- */
var winBlock = /\.hdmicov__win \{([\s\S]*?)\}/.exec(css);
assert(winBlock, ".hdmicov__win is styled");
var w = /width:\s*([\d.]+)vw/.exec(winBlock[1]), h = /height:\s*([\d.]+)vh/.exec(winBlock[1]);
assert(w && h, "the window is sized in screen-relative units");
assert(Number(w[1]) < 100 && Number(h[1]) < 100, "the window is smaller than the screen: " + w[1] + "vw x " + h[1] + "vh");
var paneBlock = /\.hdmicov__pane \{([\s\S]*?)\}/.exec(css);
assert(paneBlock && /width:\s*100%/.test(paneBlock[1]) && /height:\s*100%/.test(paneBlock[1]),
    "the pane fills the window, not the screen");
assert(!/\.hdmicov__pane \{[^}]*vw/.test(css), "the pane is never sized against the screen itself");

/* ---------- 4. a message is seen while the cover is up ---------- */
assert(/body\.hdmicov-on > \*:not\(#hdmiCover\):not\(#toast\) \{ visibility: hidden !important; \}/.test(css),
    "everything steps out of the way except the cover and the message line");
assert(/body\.hdmicov-on #toast \{ visibility: visible !important; z-index: 100\d\d; \}/.test(css),
    "and the message line stays visible above the cover");

/* ---------- 5. the hint says what gets you out ---------- */
assert(js.indexOf('"To close it: press OK, then type your code."') > 0, "the hint names the code");
assert(!/hdmicov__hint", APL\.t\("Back: close the cover/.test(js), "the old hint, which named a key press and not the code, is no longer the line on the screen");

console.log("hdmi-cover-frame: ok");
