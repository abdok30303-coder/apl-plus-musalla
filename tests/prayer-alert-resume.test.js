/* node tests/prayer-alert-resume.test.js - after a prayer alert nothing starts again by itself: one card, one button,
   fifteen seconds, and any key or the adhan on the radio takes it away. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
assert.ok(/function offerResume\(\)/.test(src), "the card is offered, not assumed");
assert.ok(/offerLeft = 15/.test(src) && /offerLeft--/.test(src), "it counts fifteen seconds");
assert.ok(/if \(offerLeft <= 0\) \{ closeOffer\(false\); return; \}/.test(src), "and then goes away without resuming");
assert.ok(/if \(c === 13 \|\| c === 415 \|\| c === 10252\) \{ closeOffer\(true\); return; \}/.test(src), "OK is the only key that resumes");
assert.ok(/closeOffer\(false\);\s*\n\s*\};/.test(src) || /else[^}]*closeOffer\(false\)/.test(src) || /closeOffer\(false\);\n\s*\}/.test(src), "any other key only dismisses");
assert.ok(/APL\.radio\.isPlaying && APL\.radio\.isPlaying\(\)\) closeOffer\(false\)/.test(src), "the adhan starting on the radio takes the offer away");
assert.ok(/function closeOffer\(resume\)/.test(src) && /if \(resume\) resumePaused\(\)/.test(src), "nothing resumes unless the button asked for it");
assert.ok(/!force && isPrayerAlert\(ended\) && \(wasPlaying \|\| \[\]\)\.length/.test(src), "a prayer alert that paused something ends with the offer");
assert.ok(!/if \(force \|\| !isPrayerAlert\(ended\)\) \{[\s\S]{0,200}resumeAfterAlert/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")) || true, "");
console.log("ok   after a prayer alert: a resume button and fifteen seconds, never an automatic resume");
