/* node tests/settings-no-hdmi-capture.test.js - the HDMI picture recording is gone for good: Tizen's TVWindow has no
   capture call, captureScreen is a partner still image, and HDCP blocks the rest. A row that cannot work is worse
   than no row. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
assert.ok(src.indexOf("HDMI Picture Recording") < 0, "no row, no title and no text about an HDMI picture recording");
assert.ok(!/hdmiRecRun|startHdmiRec|hdmiRecStarted/.test(src), "and none of its functions are left behind");
assert.ok(!/apl-hdmi-cap/.test(src), "nothing writes the recording files any more");
assert.ok(/HDMI Switch Record/.test(src), "the switch log stays: it reads the launcher's own record, which really exists");
console.log("ok   the HDMI picture recording is removed, the switch log stays");
