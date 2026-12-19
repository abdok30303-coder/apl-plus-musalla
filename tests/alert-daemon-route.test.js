/* v8.9.150: with root, the adhan plays in the background and the launcher does not open on screen.

   Owner 19 Dec 2026: «صلاة لانشر وابرار مفروض ميفتحوش علي الشاشة نفسها وقت عمل صوت التنبيه لما يكون فيه روت»,
   then «بس مع وجود الروت الصوت هيشتغل من غير ميفتحوا» - «صلح دا».

   Two routes exist: the daemon (root, plays the adhan itself, no window) and the system alarm (AlarmAbsolute, which
   launches the app - that is what opened the screen). alarmSync() picks the daemon when it is available. The probe
   goes through Vetro, and one refused or slow answer used to read as "no root", and the route also needed a fresh
   schedule stamp - so a single bad answer put the TV back on the alarm route. Now the question is asked twice, the
   stamp no longer decides the route, and stale times are written again.
*/
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");

/* 1. the daemon route is chosen on availability alone, asked twice */
assert.ok(/return ask\(\)\.then\(function \(ok\) \{\s*if \(ok\) return true;\s*return new Promise\(function \(go\) \{ setTimeout\(go, 1500\); \}\)\.then\(ask\);/.test(src),
    "the daemon probe is not asked a second time before giving up");
/* v8.9.154: no answer is not "no root" */
assert.ok(/var PROBE_GAPS = \[0, 5000, 20000, 45000, 90000, 120000\]/.test(src), "there is no retry ladder");
assert.ok(/if \(down\) \{ setStoredRoot\(false\);/.test(src), "a state is written without Vetro's own verdict");
assert.ok(!/root: !!ok && daemonScheduleFresh\(\)/.test(src), "a stale schedule stamp still sends the alert to the system alarm route");
assert.ok(/routeCache = \{ at: Date\.now\(\), root: true \};\s*setStoredRoot\(true\);/.test(src), "the route is not decided by availability");
assert.ok(/if \(!daemonScheduleFresh\(\)\) \{\s*try \{ if \(APL\.bgAudio\.syncPrayerSchedule\) APL\.bgAudio\.syncPrayerSchedule\(\); \}/.test(src),
    "a daemon that answers with stale times is not asked to write them again");

/* 2. with the daemon, no system alarm is left registered - the system alarm is what opens the launcher */
assert.ok(/if \(rooted && daemonScheduleFresh\(\)\) \{/.test(src), "alarmSync() does not branch on the daemon route");
assert.ok(/return alarmSyncSystem\(1\);/.test(src), "a daemon whose times are not in place leaves no backup alarm, so a prayer can be lost");
assert.ok(/var cleared = clearAlarms\(\);/.test(src) && /return 0;/.test(src), "the alarms are not cleared when the daemon holds the times");
assert.ok(/return alarmSyncSystem\(\);/.test(src), "there is no alarm fallback for a TV without root");

/* 3. and the alarm path is untouched for a TV without root */
assert.ok(/function alarmSyncSystem\(limit\)/.test(src) && /new global\.tizen\.AlarmAbsolute/.test(src), "the no-root alarm route is gone");

/* 4. the probe itself no longer fails on one refused command (tvExec asks again and always tries) */
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
assert.ok(/return rootProbe\.then\(run, run\);/.test(sys), "tvExec still refuses a command on one stale answer");
assert.ok(/if \(!rootProbe\) \{/.test(sys), "a burst of commands still asks /status once per command");
assert.ok(/if \(!rootDown\(\)\) return run\(\);/.test(sys), "tvExec no longer tries the command when the gate is open");

console.log("ok   alert route: with root the daemon plays and no alarm is registered, so the launcher stays off screen");
