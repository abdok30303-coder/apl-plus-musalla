/* v8.9.121: a Settings row whose value does not fit shows the whole value under the description (never inside the row). */
var assert = require("assert"), fs = require("fs"), path = require("path");
var A = path.join(__dirname, "..", "app");
var s = fs.readFileSync(path.join(A, "js", "settings.js"), "utf8");
var css = fs.readFileSync(path.join(A, "css", "launcher.css"), "utf8");

assert(/fullEl = el\("p", "settings__full"\)/.test(s), "the element is made");
assert(/hero\.appendChild\(descEl\); hero\.appendChild\(fullEl\);/.test(s), "and sits under the description, not inside a row");
assert(/function showFull\(\)/.test(s), "showFull exists");
assert(/v\.scrollWidth > v\.clientWidth \+ 1/.test(s), "it only appears when the value is really clipped");
assert(/fullEl\.classList\.remove\("is-on"\);\s*\n\s*fullEl\.textContent = "";/.test(s), "and is cleared when it is not");
assert(/fullRow = row;\s*\n\s*showFull\(\);/.test(s), "focusing a row re-checks it");
assert((s.match(/afterValue\(row\)/g) || []).length >= 4, "every place a value is written re-checks it (sync, async, tv, needs-Vetro)");
assert(/function afterValue\(row\) \{ if \(row === fullRow\) showFull\(\); \}/.test(s), "and only for the row that is still focused");
assert(/\.srow__value \{[\s\S]{0,200}max-width: 380px/.test(css), "the row value is still clipped to 380px");

var block = css.slice(css.indexOf(".settings__full {"), css.indexOf(".settings__full {") + 700);
assert(/width: 560px/.test(block), "the full value gets the whole left column");
assert(/unicode-bidi: plaintext/.test(block), "a Latin name inside an Arabic screen keeps its own direction");
assert(/overflow-wrap: anywhere/.test(block), "a name with no spaces wraps instead of running off");
assert(/opacity: 0/.test(block) && /\.settings__full\.is-on \{ opacity: 1; \}/.test(css), "hidden until a value is clipped");
assert(/\.theme-light \.settings__full \{ background: rgba\(0, 0, 0, 0\.07\); color: #1d1d1f;/.test(css), "readable in the Light theme too");
console.log("ok   Settings row value: the whole value under the description, only when it is clipped");
