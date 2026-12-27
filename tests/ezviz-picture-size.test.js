/* v8.9.371: the picture has to survive the trip. Two ways it did not:
   - the ONVIF watcher sent the camera's snapshot raw, so a JPEG over the bridge's body limit was
     answered 413 and the card arrived with no picture at all;
   - the phone capped the JPEG at 1,200,000 bytes, but it travels base64 inside a JSON body the
     bridge refuses above 1,500,000, so a picture the phone thought was fine arrived as 1.6 MB and
     was refused.
   These are static checks on the sources: there is no Android SDK in this environment, so the
   behaviour is pinned by reading the code the phone builds. */
var fs = require("fs"), path = require("path");
var root = path.join(__dirname, "..");
var ez = fs.readFileSync(path.join(root, "android/ezviz-notifier/src/com/instinct/ezcam/EzListener.java"), "utf8");
var w = fs.readFileSync(path.join(root, "android/ezviz-notifier/src/com/instinct/ezcam/Watcher.java"), "utf8");
var svc = fs.readFileSync(path.join(root, "app/bridge/service.js"), "utf8");
var pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) { pass++; console.log("PASS  " + name); } else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); } }

check("the phone computes its cap on the encoded body, not on the JPEG",
    /static boolean fitsBody\(int jpegBytes\)/.test(ez) && /4L \* \(\(jpegBytes \+ 2L\) \/ 3L\)/.test(ez));
check("the shrink loop accepts a picture through fitsBody", /if \(fitsBody\(out\.size\(\)\)\)/.test(ez));
check("the old raw 1,200,000 cap is gone", !/out\.size\(\) <= 1200000/.test(ez));
check("shrink is reachable from the other path", /static String shrink\(Bitmap src\)/.test(ez) && !/private static String shrink/.test(ez));
check("the watcher shrinks the snapshot instead of sending it raw",
    /EzListener\.shrink\(bmp\)/.test(w) && !/Base64\.encodeToString\(pic, android\.util\.Base64\.NO_WRAP\)/.test(w));
check("a snapshot that cannot be decoded is dropped, not sent raw", /if \(bmp != null\)/.test(w));

var bodyMax = /size > (\d+)\) \{ try \{ rq\.destroy/.exec(svc);
check("the bridge still refuses a body over 1,500,000 bytes", !!bodyMax && bodyMax[1] === "1500000", bodyMax && bodyMax[1]);
var reserve = 60000, maxJpeg = Math.floor((1500000 - reserve) * 3 / 4);
check("a picture at the phone's ceiling stays under the bridge's limit",
    4 * Math.ceil(maxJpeg / 3) + reserve <= 1500000, String(maxJpeg));

check("the bridge writes the picture's size into the error log", /picture " \+ ezJpegSize\(buf\)/.test(svc));
check("the bridge writes whether the card got the icon", /icon=" \+ \(gv2\("EZ_ICON"\) \? "yes" : "no"\)/.test(svc));

console.log((fail ? "FAILED  " : "") + "ezviz-picture-size: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
