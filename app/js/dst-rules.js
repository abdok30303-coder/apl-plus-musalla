/* dst-rules.js (v8.9.108) - the summer-time rules of the zones this launcher's cities use where governments changed them recently,
   kept IN THE LAUNCHER so that a TV with an old time-zone database (tzdata) cannot move the prayer times by an hour.

   Why: prayer.js turns "16:55 in the city" into an instant with the offset the device's Intl gives for the zone. Egypt brought
   summer time back in 2023 (last Friday of April to the last Thursday of October); a TV whose tzdata predates that says +2 all
   summer and every prayer time is an hour early. Jordan and Syria moved to a permanent +3 in October 2022 and Lebanon's dates
   have changed several times: the same risk.

   offsetMin(zone, utcMs) -> minutes east of UTC, or null when this file has no rule for the zone / year (the device decides).
   Only years from 2023 are answered; all four zones agree with current tzdata for those years (tests/dst-rules.test.js
   compares them with the engine's own database at every half hour of 2024-2030).
     Africa/Cairo   +2, summer +3 from the last Friday of April 00:00 to the last Thursday of October 24:00 (local)
     Asia/Beirut    +2, summer +3 from the last Sunday of March 00:00 to the last Sunday of October 00:00 (local)
     Asia/Amman     +3 all year       Asia/Damascus  +3 all year
   To change a rule when a government does: edit this one file. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};
    var MIN = 60000, H = 3600000;

    /* the day-of-month of the last <weekday> (0 = Sunday) of a month (m: 0-11), as a UTC midnight */
    function lastDow(y, m, dow) {
        var last = new Date(Date.UTC(y, m + 1, 0)), back = (last.getUTCDay() - dow + 7) % 7;
        return Date.UTC(y, m, last.getUTCDate() - back);
    }
    function year(ms) { return new Date(ms).getUTCFullYear(); }

    var RULES = {
        "Africa/Cairo": function (ms) {
            var y = year(ms + 3 * H);
            /* starts at 00:00 local (+2) = 22:00 UTC the day before; ends 24:00 local Thursday (+3) = 21:00 UTC Thursday */
            var start = lastDow(y, 3, 5) - 2 * H, end = lastDow(y, 9, 4) + 24 * H - 3 * H;
            return ms >= start && ms < end ? 180 : 120;
        },
        "Asia/Beirut": function (ms) {
            var y = year(ms + 3 * H);
            var start = lastDow(y, 2, 0) - 2 * H, end = lastDow(y, 9, 0) - 3 * H;   /* 00:00 local +2 / 00:00 local +3 */
            return ms >= start && ms < end ? 180 : 120;
        },
        "Asia/Amman": function () { return 180; },
        "Asia/Damascus": function () { return 180; }
    };
    var FROM = Date.UTC(2023, 0, 1);

    APL.dstRules = {
        offsetMin: function (zone, ms) {
            var f = Object.prototype.hasOwnProperty.call(RULES, zone) ? RULES[zone] : null;
            if (!f || typeof ms !== "number" || !(ms >= FROM) || ms > Date.UTC(2100, 0, 1)) return null;
            return f(ms);
        },
        zones: function () { return Object.keys(RULES); }
    };
})(window);
