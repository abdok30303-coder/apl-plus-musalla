/* v8.9.152 (review): every min()/max()/clamp() in shipped CSS has a plain value before it.

   The Legacy build runs on Tizen 5.5 (Chromium 69), which does not know min()/max()/clamp() in a declaration value:
   the whole declaration is dropped, not just the function - so a frame sized with `width: min(1720px,92vw)` and
   nothing before it would have no width at all on those TVs. This test reads every stylesheet the app ships (the css
   files and the CSS strings inside hikam.js) and fails on a declaration that uses one of those functions without a
   plain fallback of the same property earlier in the same rule. minmax() (grid) and Math.min/Math.max in JS are not
   CSS values and are ignored.
*/
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var ROOT = path.join(__dirname, "..");

function cssTexts() {
    var out = [], dir = path.join(ROOT, "app", "css");
    fs.readdirSync(dir).forEach(function (f) {
        if (/\.css$/.test(f)) out.push({ file: "app/css/" + f, text: fs.readFileSync(path.join(dir, f), "utf8") });
    });
    /* the reader draws its own stylesheet from strings inside the module */
    var js = fs.readFileSync(path.join(ROOT, "app", "js", "hikam.js"), "utf8");
    var re = /"((?:[^"\\\n]|\\.)*\{[^"]*)"/g, m, buf = "";
    while ((m = re.exec(js))) buf += m[1].replace(/\\"/g, '"') + "\n";
    out.push({ file: "app/js/hikam.js", text: buf });
    return out;
}

/* a CSS function call that Chromium 69 does not understand (minmax( is a different, older thing) */
function modern(decl) { return /(^|[^\w-])(min|max|clamp)\(/.test(decl.replace(/minmax\(/g, "")); }

var problems = [];
cssTexts().forEach(function (sheet) {
    var rules = sheet.text.split("}");
    rules.forEach(function (rule) {
        var open = rule.lastIndexOf("{");
        if (open < 0) return;
        var selector = rule.slice(0, open).split("\n").pop().trim().slice(0, 40);
        var decls = rule.slice(open + 1).split(";");
        var plain = {};
        decls.forEach(function (d) {
            var i = d.indexOf(":");
            if (i < 0) return;
            var prop = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim();
            if (!prop || !val) return;
            if (modern(val)) {
                if (!plain[prop]) problems.push(sheet.file + " · " + selector + " · " + prop + ": " + val.slice(0, 60));
            } else plain[prop] = 1;
        });
    });
});
assert.deepStrictEqual(problems, [], "a modern CSS function without a plain fallback:\n  " + problems.slice(0, 8).join("\n  "));

/* and the two the review named are really guarded */
var hk = fs.readFileSync(path.join(ROOT, "app", "js", "hikam.js"), "utf8");
assert.ok(/\.hk-niche\{[^}]*width:1720px;width:min\(1720px,92vw\)/.test(hk), "the reader frame has no plain width before min()");
assert.ok(/\.hk-col\{[^}]*width:1640px;width:min\(1640px,86vw\)/.test(hk), "the reader column has no plain width before min()");
console.log("ok   every min()/max()/clamp() in shipped CSS has a plain fallback (Legacy: Chromium 69)");
