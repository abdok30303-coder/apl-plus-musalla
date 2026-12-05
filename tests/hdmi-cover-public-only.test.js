/* v8.9.130 acceptance: the cover works on a TV with no root. Everything it touches is a public web API:
   tizen.tvwindow (window, source, show/hide, getSource, getVideoResolution) and tizen.systeminfo. Nothing in
   the cover's own path asks Vetro's root bridge, the APLSourceHandoff helper or a shell command - the old input
   routes may, but those only run when the cover is off or when it could not be shown, and they have their own
   public routes (app-control and the window API). */
var assert = require("assert"), fs = require("fs"), path = require("path");
var js = path.join(__dirname, "..", "app", "js");
function read(f) { return fs.readFileSync(path.join(js, f), "utf8"); }

var system = read("system.js");
var i = system.indexOf("    var COVER_COLOURS"), j = system.indexOf("    function switchSource(target) {");
assert(i > 0 && j > i, "the cover block is found");
var coverBlock = system.slice(i, j);

var ROOT = /tvExec|APLSourceHandoff|dotnet|vetroPost|rootDown|app_launcher|\/usr\/bin\/|bridge\/service|su -c|superuser/i;

function noRoot(name, src) {
    var m = ROOT.exec(src);
    assert.strictEqual(m, null, name + " must not reach for root, found: " + (m && m[0]));
}

noRoot("system.js cover block", coverBlock);
noRoot("hdmi-cover.js", read("hdmi-cover.js"));
noRoot("pin-pad.js", read("pin-pad.js"));
noRoot("cover-lock.js", read("cover-lock.js"));

/* and what it does use is the public window API */
assert(/tz\.tvwindow\.setSource/.test(coverBlock), "the source is set through the public window API");
assert(/tz\.tvwindow\.show/.test(coverBlock), "the window is shown through the public window API");
assert(/tz\.tvwindow\.hide/.test(coverBlock), "and hidden the same way");
assert(/tz\.tvwindow\.getSource/.test(coverBlock), "the signal is read through the public window API");
assert(/tz\.tvwindow\.getVideoResolution/.test(coverBlock), "and the resolution too");
assert(/resolveVideoSource\(/.test(coverBlock), "the source object comes from the public systeminfo lookup");
var m = system.indexOf("function resolveVideoSource(wanted)"), n = system.indexOf("function setMainSource(");
assert(m > 0 && n > m, "resolveVideoSource is found");
noRoot("resolveVideoSource", system.slice(m, n));
assert(/tz\.systeminfo\.getPropertyValue/.test(system.slice(m, n)), "and it is the public systeminfo property");

/* the media pause before the switch is the page's own audio and the radio, not a root command */
var k = system.indexOf("function releaseMediaForSource()"), l = system.indexOf("function sourceTarget(target)");
assert(k > 0 && l > k, "releaseMediaForSource is found");
noRoot("releaseMediaForSource", system.slice(k, l));

/* the lock keeps its secret on the screen: no network call anywhere in it */
["cover-lock.js", "pin-pad.js", "hdmi-cover.js"].forEach(function (f) {
    var src = read(f);
    assert(!/fetch\(|XMLHttpRequest|navigator\.sendBeacon|\.ajax\(/.test(src), f + " must not send anything anywhere");
});

console.log("hdmi-cover-public-only: no root, no helper, no shell - the public window API only");
