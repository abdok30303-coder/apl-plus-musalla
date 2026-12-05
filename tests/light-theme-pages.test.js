/* v8.9.121: Dark is the default look; the Light theme gets its own pane on the glass pages (the dark !important pane used to win over it). */
var assert = require("assert"), fs = require("fs"), path = require("path");
var A = path.join(__dirname, "..", "app");
var sys = fs.readFileSync(path.join(A, "js", "system.js"), "utf8");
assert(/appearance: "dark",/.test(sys), "default appearance is dark");
var css = fs.readFileSync(path.join(A, "css", "custom.css"), "utf8");
var dark = css.indexOf(".aplpage--glass,\n.cc__panel,\n.qa-modal-box {"), light = css.indexOf(".theme-light .aplpage--glass {\n    background: linear-gradient(160deg, #eef0f5");
assert(dark > 0 && light > dark, "the light pane comes after the dark !important pane");
var block = css.slice(light, light + 400);
assert(/background:[^;]*!important/.test(block) && /box-shadow:[^;]*!important/.test(block), "same weight (!important) as the dark pane");
assert(/\.theme-light \.aplpage--glass \.pw-btn,\n\.theme-light \.aplpage--glass \.pw-ic \{ color: #1d1d1f;/.test(css), "chips are dark on light");
assert(/\.theme-light \.aplpage--glass \.aplpage__hint \{ color: #55555b !important/.test(css), "hint readable on light");

/* v8.9.121: the Control Center in Light: the panel follows the theme (it was the dark pane with dark text: 2.48:1 measured) */
var cc = css.indexOf("body.theme-light .cc.is-open .cc__panel");
assert(cc > 0, "the light Control Center panel rule is there");
assert(css.indexOf("body.theme-light .cc__panel") > css.indexOf(".cc__dim"), "and it comes after the dark panel rules");
var ccBlock = css.slice(cc, cc + 420);
assert(/background: linear-gradient[^;]*!important/.test(ccBlock), "the light panel wins with !important");
assert(/body\.theme-light \.cc__t,\nbody\.theme-light\.perf \.cc__t \{ background: rgba\(255, 255, 255, 0\.96\) !important/.test(css), "tiles are white on it");
assert(/body\.theme-light \.cc__sub \{ color: #5f5f66; \}/.test(css), "sub-labels are dark enough on the light tiles");
console.log("ok   Light theme: own pane on glass pages, Dark default");
