/* ============================================================
   tv-check.js (v3.3.3) - one screen: Settings > Performance > TV Check.
   Each line: OK / WARN / FAIL + a short reason. Read only: nothing is changed
   on the screen. Can be saved as a text file on a USB stick.
   Untested on the TV.
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var OK = "\u2714", WARN = "\u26A0", BAD = "\u2716";
    /* v8.7.25: English for the diagnostics lines (exact texts first, then phrases, longest first) */
    var TE_D = {"زمن الإقلاع": "Boot time", "المنطقة الزمنية": "Time zone", "توقيت مصر الصيفي": "Egypt summer time", "فحص يوليو": "July check", "فحص الوقت": "Time check", "قواعد الصيفي": "Summer-time rules", "مش محمّل": "Not loaded", "التخزين": "Storage", "مش متسجل": "Not recorded", "مش معروفة": "Unknown", "USB \u0645\u0634 \u0645\u062A\u0627\u062D": "USB not available", "\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0643\u062A\u0628 \u0639\u0644\u0649 USB": "Could not write to the USB stick", "الإصدار": "Version", "مواقيت الصلاة": "Prayer times", "متحمّلة": "Loaded", "مفيش بيانات": "No data", "خطأ": "Error", "معايرة المواقيت": "Prayer time calibration", "مش محسوبة لسه": "Not calculated yet", "تحديث الويدجت": "Widget refresh", "موجود": "Present", "مش متسجل": "Not registered", "قفل الطفل": "Child lock", "جاهز": "Ready", "مش متحمّل": "Not loaded", "المحراب الحي": "Live mihrab", "المصحف والختمة": "Mushaf and khatma", "مصحف حفص أوفلاين": "Hafs Mushaf offline", "قارئ وفهارس وبحث؛ تجربة الشاشة لسه مطلوبة": "Reader, indexes and search; a test on the screen is still needed", "مصحف حفص": "Hafs Mushaf", "وضع رمضان": "Ramadan mode", "شغّال": "On", "مش في رمضان": "Not in Ramadan", "الراديو": "Radio", "الصوت (AVPlay)": "Audio (AVPlay)", "مش جاهز": "Not ready", "الذاكرة": "Memory", "مش متاحة": "Not available", "سجل الأخطاء": "Error log", "الجسر": "Bridge", "شغال": "Running", "مش بيرد": "Not answering", "حارس التنبيهات": "Alert guard", "مفيش فحص ناجح": "No successful check", "فشل متكرر": "Repeated failure", "ماردّش لسه": "No answer yet", "مفيش رد": "No answer", "مش متاح هنا": "Not available here", "مفيش فلاشة": "No USB stick", "USB مش متاح": "USB not available", "مفيش فلاشة USB": "No USB stick", "مقدرتش أكتب على USB": "Could not write to USB", "اتمسح": "Cleared", "مفيش أخطاء مسجلة": "No errors recorded"};
    var TE_F = {" من بداية الصفحة": " since page start", "الشاشة الرئيسية لسه مجهزتش": "Home Screen is not up yet", " كيلوبايت في ": " KB in ", " كيلوبايت عالي": " KB (high)", " ثانية والحد مرتفع": " s (high)", " ثانية": " s", " مفتاح": " keys", " الجهاز بيقول ": " device says ", " والمفروض ": " expected ", " المدينة ": " city ", " MB عالية": " MB (high)", "المرحلة: ": "Phase: ", "صفحة ": "Page ", "آخر فحص من ": "Last check ", "آخر رد من ": "Last reply ", " · من ": " · ", "من ": "", " د": " min", " يوم": " days", " خطأ": " errors", " مش شغال": " not running", " محتاج انتباه": " needs attention", " كله تمام": " all good", "اتحفظ:\n": "Saved:\n"};
    var TE_K = Object.keys(TE_F).sort(function (a, b) { return b.length - a.length; });
    function TE(s) {
        if (APL.lang === "ar" || typeof s !== "string" || !/[\u0600-\u06FF]/.test(s)) return s;
        if (Object.prototype.hasOwnProperty.call(TE_D, s)) return TX(TE_D[s]);
        var out = s;
        for (var i = 0; i < TE_K.length; i++) if (out.indexOf(TE_K[i]) >= 0) out = out.split(TE_K[i]).join(TX(TE_F[TE_K[i]]));
        return out;
    }
    function line(mark, name, why) { return mark + " " + TE(name) + (why ? " \u2014 " + TE(why) : ""); }

    /* v8.9.108 (review 6/30): three read-only numbers the TV already knew but this screen did not show.
       zoneOffset() reads the offset the device's tzdata gives a zone at a date; egDst() is Egypt's own
       summer rule (last Friday of April 00:00 to last Thursday of October 24:00, since 2023), so an old
       firmware with pre-2023 tzdata shows up as a warning instead of silently moving every summer time. */
    function zoneOffset(zone, d) {
        try {
            var parts = new global.Intl.DateTimeFormat("en-US", { timeZone: zone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d), o = {}, i;
            for (i = 0; i < parts.length; i++) o[parts[i].type] = parts[i].value;
            var asUTC = global.Date.UTC(+o.year, +o.month - 1, +o.day, (+o.hour) % 24, +o.minute, +o.second);
            return Math.round((asUTC - Math.floor(d.getTime() / 1000) * 1000) / 3600000 * 2) / 2;
        } catch (e) { return null; }
    }
    function lastWeekday(y, month, wd) {
        var d = new global.Date(y, month + 1, 0);            /* last day of the month */
        while (d.getDay() !== wd) d = new global.Date(y, month, d.getDate() - 1);
        return d.getDate();
    }
    function egDst(d) {
        var y = d.getFullYear();
        var start = new global.Date(y, 3, lastWeekday(y, 3, 5), 0, 0, 0);      /* last Friday of April, 00:00 */
        var end = new global.Date(y, 9, lastWeekday(y, 9, 4) + 1, 0, 0, 0);    /* last Thursday of October, 24:00 */
        return d >= start && d < end;
    }

    /* The calibration as words: each prayer's average gap in minutes with its sign ("Asr -1 min"), only the ones that are not zero,
       then the number of days it was measured on. The raw object used to be printed as JSON. */
    var CAL_NAMES = [["fajr", "الفجر", "Fajr"], ["sunrise", "الشروق", "Sunrise"], ["dhuhr", "الظهر", "Dhuhr"], ["asr", "العصر", "Asr"], ["maghrib", "المغرب", "Maghrib"], ["isha", "العشاء", "Isha"]];
    function calibText(cb) {
        var ar = APL.lang === "ar", v = (cb && cb.v && typeof cb.v === "object") ? cb.v : {}, parts = [], i, x, m, d = function (n) { return APL.digits ? APL.digits(String(n)) : String(n); };
        for (i = 0; i < CAL_NAMES.length; i++) {
            x = CAL_NAMES[i]; m = Math.round(+v[x[0]]);
            if (isFinite(m) && m !== 0) parts.push((ar ? x[1] : TX(x[2])) + " \u2066" + (m > 0 ? "+" : "\u2212") + d(Math.abs(m)) + "\u2069");
        }
        var days = Math.max(0, Math.round(+(cb && cb.n) || 0)), tail = ar ? " د · من " + d(days) + " يوم" : (" " + TX("min") + " · " + TX("over") + " " + d(days) + " " + TX("days"));
        if (!parts.length) return (ar ? "كل الصلوات بدون فرق" : TX("No gap on any prayer")) + (ar ? " · من " + d(days) + " يوم" : " · " + TX("over") + " " + d(days) + " " + TX("days"));
        return parts.join(ar ? "، " : ", ") + tail;
    }

    function syncChecks() {
        var L = [], v = (global.APL_BUILD && global.APL_BUILD.version) || "?";
        L.push(line(OK, "\u0627\u0644\u0625\u0635\u062F\u0627\u0631", v));
        try {
            var n = APL.prayer && APL.prayer.next ? APL.prayer.next() : null;
            L.push(n ? line(OK, "\u0645\u0648\u0627\u0642\u064A\u062A \u0627\u0644\u0635\u0644\u0627\u0629", "\u0645\u062A\u062D\u0645\u0651\u0644\u0629") : line(BAD, "\u0645\u0648\u0627\u0642\u064A\u062A \u0627\u0644\u0635\u0644\u0627\u0629", "\u0645\u0641\u064A\u0634 \u0628\u064A\u0627\u0646\u0627\u062A"));
        } catch (e) { L.push(line(BAD, "\u0645\u0648\u0627\u0642\u064A\u062A \u0627\u0644\u0635\u0644\u0627\u0629", "\u062E\u0637\u0623")); }
        try {
            var cb = APL.prayer && APL.prayer.calibration ? APL.prayer.calibration() : null;
            if (cb) L.push(line(OK, "\u0645\u0639\u0627\u064A\u0631\u0629 \u0627\u0644\u0645\u0648\u0627\u0642\u064A\u062A", calibText(cb)));
            else L.push(line(WARN, "\u0645\u0639\u0627\u064A\u0631\u0629 \u0627\u0644\u0645\u0648\u0627\u0642\u064A\u062A", "\u0645\u0634 \u0645\u062D\u0633\u0648\u0628\u0629 \u0644\u0633\u0647"));
        } catch (e) {}
        L.push(typeof APL.refreshWidgets === "function" ? line(OK, "\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0648\u064A\u062F\u062C\u062A", "\u0645\u0648\u062C\u0648\u062F") : line(BAD, "\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0648\u064A\u062F\u062C\u062A", "\u0645\u0634 \u0645\u062A\u0633\u062C\u0644"));
        L.push(APL.kidLock ? line(OK, "\u0642\u0641\u0644 \u0627\u0644\u0637\u0641\u0644", "\u062C\u0627\u0647\u0632") : line(WARN, "\u0642\u0641\u0644 \u0627\u0644\u0637\u0641\u0644", "\u0645\u0634 \u0645\u062A\u062D\u0645\u0651\u0644"));
        L.push(APL.ambient ? line(OK, "\u0627\u0644\u0645\u062D\u0631\u0627\u0628 \u0627\u0644\u062D\u064A", "\u0627\u0644\u0645\u0631\u062D\u0644\u0629: " + APL.ambient.phase()) : line(WARN, "\u0627\u0644\u0645\u062D\u0631\u0627\u0628 \u0627\u0644\u062D\u064A", "\u0645\u0634 \u0645\u062A\u062D\u0645\u0651\u0644"));
        L.push(APL.khatma ? line(OK, "\u0627\u0644\u0645\u0635\u062D\u0641 \u0648\u0627\u0644\u062E\u062A\u0645\u0629", "\u0635\u0641\u062D\u0629 " + APL.khatma.state().page) : line(WARN, "\u0627\u0644\u0645\u0635\u062D\u0641 \u0648\u0627\u0644\u062E\u062A\u0645\u0629", "\u0645\u0634 \u0645\u062A\u062D\u0645\u0651\u0644"));
        L.push(APL.quran ? line(OK, "مصحف حفص أوفلاين", "قارئ وفهارس وبحث؛ تجربة الشاشة لسه مطلوبة") : line(WARN, "مصحف حفص", "مش متحمّل"));
        L.push(APL.ramadan ? line(OK, "\u0648\u0636\u0639 \u0631\u0645\u0636\u0627\u0646", APL.ramadan.active() ? "\u0634\u063A\u0651\u0627\u0644" : "\u0645\u0634 \u0641\u064A \u0631\u0645\u0636\u0627\u0646") : line(WARN, "\u0648\u0636\u0639 \u0631\u0645\u0636\u0627\u0646", "\u0645\u0634 \u0645\u062A\u062D\u0645\u0651\u0644"));
        L.push(APL.radio ? line(OK, "\u0627\u0644\u0631\u0627\u062F\u064A\u0648", "\u0645\u0648\u062C\u0648\u062F") : line(BAD, "\u0627\u0644\u0631\u0627\u062F\u064A\u0648", "\u0645\u0634 \u0645\u062A\u062D\u0645\u0651\u0644"));
        try {
            var a = APL.audioPack && APL.audioPack.state ? APL.audioPack.state() : null;
            L.push(a ? line(OK, "\u0627\u0644\u0635\u0648\u062A (AVPlay)", "\u062C\u0627\u0647\u0632") : line(WARN, "\u0627\u0644\u0635\u0648\u062A (AVPlay)", "\u0645\u0634 \u062C\u0627\u0647\u0632"));
        } catch (e) { L.push(line(WARN, "\u0627\u0644\u0635\u0648\u062A (AVPlay)", "\u062E\u0637\u0623")); }
        try {   /* boot: from the bundle starting to the Home Screen being up (both already recorded). Started from the separate files
                   (no bundle), or ready recorded before the bundle's load event, there is no "bundle start": the time from the page start
                   is shown instead, so a normal start never reads as "not recorded". Only a Home Screen that never came up warns. */
            var b0 = global.APL_BOOT_MS || 0, b1 = global.APL_READY_MS || 0, bt = "\u0632\u0645\u0646 \u0627\u0644\u0625\u0642\u0644\u0627\u0639";
            if (b1 > 0) {
                var span = (b0 && b1 >= b0) ? (b1 - b0) : b1, lim = (b0 && b1 >= b0) ? 3000 : 6000, bs = (span / 1000).toFixed(1);
                var how = (b0 && b1 >= b0) ? "" : " \u0645\u0646 \u0628\u062F\u0627\u064A\u0629 \u0627\u0644\u0635\u0641\u062D\u0629";
                L.push(span > lim ? line(WARN, bt, bs + " \u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u062D\u062F \u0645\u0631\u062A\u0641\u0639" + how)
                                  : line(OK, bt, bs + " \u062B\u0627\u0646\u064A\u0629" + how));
            } else L.push(line(WARN, bt, "\u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 \u0644\u0633\u0647 \u0645\u062C\u0647\u0632\u062A\u0634"));
        } catch (e) {}
        try {   /* the city's zone against the device's clock and tzdata */
            var zn = (APL.prayer && APL.prayer.tz) ? String(APL.prayer.tz() || "") : "";
            var nowD = new global.Date(), devOff = -nowD.getTimezoneOffset() / 60, cityOff = zn ? zoneOffset(zn, nowD) : null;
            if (cityOff === null) L.push(line(WARN, "\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0632\u0645\u0646\u064A\u0629", "\u0645\u0634 \u0645\u0639\u0631\u0648\u0641\u0629"));
            else if (cityOff !== devOff) L.push(line(WARN, "\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0632\u0645\u0646\u064A\u0629", zn + ": \u0627\u0644\u0645\u062F\u064A\u0646\u0629 UTC+" + cityOff + " \u0648\u0627\u0644\u062C\u0647\u0627\u0632 UTC+" + devOff));
            else L.push(line(OK, "\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0632\u0645\u0646\u064A\u0629", zn + " UTC+" + cityOff));
            if (zn === "Africa/Cairo") {
                var want = 2 + (egDst(nowD) ? 1 : 0);
                if (cityOff === null) { /* nothing to compare */ }
                else if (cityOff !== want) L.push(line(WARN, "\u062A\u0648\u0642\u064A\u062A \u0645\u0635\u0631 \u0627\u0644\u0635\u064A\u0641\u064A", "\u0627\u0644\u062C\u0647\u0627\u0632 \u0628\u064A\u0642\u0648\u0644 UTC+" + cityOff + " \u0648\u0627\u0644\u0645\u0641\u0631\u0648\u0636 UTC+" + want));
                else L.push(line(OK, "\u062A\u0648\u0642\u064A\u062A \u0645\u0635\u0631 \u0627\u0644\u0635\u064A\u0641\u064A", "UTC+" + want));
                /* it is winter now: the line above cannot show an old tzdata. A July date can, today, whatever the season. */
                var jy = nowD.getFullYear(), jul = zoneOffset(zn, new global.Date(jy, 6, 15, 12, 0, 0)), jan = zoneOffset(zn, new global.Date(jy, 0, 15, 12, 0, 0));
                if (jul !== null && jan !== null) L.push(jul === 3 && jan === 2 ? line(OK, "فحص يوليو", "يوليو UTC+3 ويناير UTC+2") : line(WARN, "فحص يوليو", "الجهاز بيقول يوليو UTC+" + jul + " ويناير UTC+" + jan + " (المتوقع 3 و2): قاعدة المناطق قديمة"));
            }
        } catch (e) {}
        try {   /* v8.9.108 (audit): the launcher's own summer-time rules (dst-rules.js) against this device's database */
            var zr = (APL.prayer && APL.prayer.tz) ? String(APL.prayer.tz() || "") : "", rm = APL.dstRules ? APL.dstRules.offsetMin(zr, new global.Date().getTime()) : null;
            if (rm !== null) {
                var dv = zoneOffset(zr, new global.Date());
                L.push(dv === null || dv * 60 === rm ? line(OK, "قواعد الصيفي", "اللانشر والجهاز متفقين: UTC+" + (rm / 60))
                    : line(WARN, "قواعد الصيفي", "قاعدة المناطق على الجهاز قديمة (UTC+" + dv + ")؛ اللانشر بيستخدم قواعده (UTC+" + (rm / 60) + ") ومواقيت الصلاة مش بتتأثر"));
            }
        } catch (e) {}
        try {   /* v8.9.108 (audit 6): the one time object, shown whole: incoming time, zones, offsets, final UTC, server drift */
            var tw = APL.timeWatch && APL.timeWatch.snapshot ? APL.timeWatch.snapshot() : null;
            if (!tw) L.push(line(WARN, "فحص الوقت", "مش محمّل"));
            else {
                /* His 8.9.297 request: no clock numbers in anything he reads - only a short
                   verdict, and only when something really needs attention. */
                var st = APL.timeWatch.stats(), nz = tw.cityOffsetMin === null || tw.deviceIntlOffsetMin === null;
                var why = nz ? "المنطقة الزمنية مش معروفة على الجهاز" : "مظبوط";
                L.push(line(nz ? WARN : OK, "فحص الوقت", why));
            }
        } catch (e) {}
        try {   /* storage used by the app's own settings and stores */
            var used = 0, keys = 0, sk, sv, si;   /* not v: that holds the version at the top of this function */
            for (si = 0; si < global.localStorage.length; si++) {
                sk = global.localStorage.key(si); sv = global.localStorage.getItem(sk) || "";
                used += (String(sk).length + String(sv).length) * 2; keys++;
            }
            var kb = Math.round(used / 1024);
            L.push(used > 4 * 1048576 ? line(WARN, "\u0627\u0644\u062A\u062E\u0632\u064A\u0646", kb + " \u0643\u064A\u0644\u0648\u0628\u0627\u064A\u062A \u0639\u0627\u0644\u064A")
                                      : line(OK, "\u0627\u0644\u062A\u062E\u0632\u064A\u0646", kb + " \u0643\u064A\u0644\u0648\u0628\u0627\u064A\u062A \u0641\u064A " + keys + " \u0645\u0641\u062A\u0627\u062D"));
        } catch (e) {}
        try {
            var m = global.performance && global.performance.memory;
            if (m && m.usedJSHeapSize) {
                var mb = Math.round(m.usedJSHeapSize / 1048576);
                L.push(mb > 150 ? line(WARN, "\u0627\u0644\u0630\u0627\u0643\u0631\u0629", mb + " MB \u0639\u0627\u0644\u064A\u0629") : line(OK, "\u0627\u0644\u0630\u0627\u0643\u0631\u0629", mb + " MB"));
            } else L.push(line(WARN, "\u0627\u0644\u0630\u0627\u0643\u0631\u0629", "\u0645\u0634 \u0645\u062A\u0627\u062D\u0629"));
        } catch (e) {}
        try {
            var el = global.APL_ERRLOG && global.APL_ERRLOG.list ? global.APL_ERRLOG.list() : null;
            /* notes the launcher writes about normal behaviour (the nightly refresh waiting for the screen to be free) are kept in the
               log but are not errors: they do not count here */
            var errs = el ? el.filter(function (x) { return x && x.k !== "soft-reload"; }) : [];
            if (errs.length) L.push(line(WARN, "\u0633\u062C\u0644 \u0627\u0644\u0623\u062E\u0637\u0627\u0621", errs.length + " \u062E\u0637\u0623"));
        } catch (e) {}
        return L;
    }

    function asyncChecks() {
        var jobs = [];
        if (typeof sys.bridge === "function" && !(sys.noVetro && sys.noVetro())) {
            jobs.push(sys.bridge("GET", "/bridge-info", "", 6000).then(function (r) {
                var i = JSON.parse(r.body), out = [];
                /* v8.9.335: answering is not the same as being up - the line carries the uptime it was
                   measured with, and a bridge that reports none is a warning, not a green tick. */
                out.push(i.uptimeMs > 0 ? line(OK, "\u0627\u0644\u062C\u0633\u0631", (i.bridgeVersion || "?") + " \u00B7 " + Math.round(i.uptimeMs / 60000) + " \u062F")
                                        : line(WARN, "\u0627\u0644\u062C\u0633\u0631", "\u0645\u0641\u064A\u0634 \u0642\u064A\u0627\u0633 \u0644\u0644\u0648\u0642\u062A"));
                out.push(i.vetroUp ? line(OK, "Vetro", "\u0634\u063A\u0627\u0644") : line(BAD, "Vetro", "\u0645\u0634 \u0628\u064A\u0631\u062F"));
                var age = i.lastHeartbeatOkAt ? Math.round((Date.now() - i.lastHeartbeatOkAt) / 60000) : -1;
                /* v8.9.335: a bridge that does not carry the field at all is "not measured", not
                   "no successful check" - the difference between a broken keeper and an older bridge. */
                if (i.lastHeartbeatOkAt === undefined) out.push(line(WARN, "\u062D\u0627\u0631\u0633 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A", "\u0627\u0644\u062C\u0633\u0631 \u0645\u0627\u0628\u064A\u0628\u0639\u062A\u0634 \u0648\u0642\u062A \u0622\u062E\u0631 \u0641\u062D\u0635"));
                else if (age < 0) out.push(line(BAD, "\u062D\u0627\u0631\u0633 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A", "\u0645\u0641\u064A\u0634 \u0641\u062D\u0635 \u0646\u0627\u062C\u062D"));
                else if ((i.heartbeatFailures || 0) >= 3) out.push(line(BAD, "\u062D\u0627\u0631\u0633 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A", "\u0641\u0634\u0644 \u0645\u062A\u0643\u0631\u0631"));
                else if (age > 30) out.push(line(WARN, "\u062D\u0627\u0631\u0633 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A", "\u0622\u062E\u0631 \u0641\u062D\u0635 \u0645\u0646 " + age + " \u062F"));
                else out.push(line(OK, "\u062D\u0627\u0631\u0633 \u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A", "\u0645\u0646 " + age + " \u062F"));
                /* v7.0.7: the daemon's own answer (bridge 7.0.7+): Vetro taking the command does not prove the daemon ran it */
                if (i.lastDaemonOkAt !== undefined) {
                    var dAge = i.lastDaemonOkAt ? Math.round((Date.now() - i.lastDaemonOkAt) / 60000) : -1;
                    out.push(dAge >= 0 && dAge <= 30 ? line(OK, "daemon", (i.daemonState || "") + " \u00B7 \u0645\u0646 " + dAge + " \u062F")
                                                     : line(WARN, "daemon", dAge < 0 ? "\u0645\u0627\u0631\u062F\u0651\u0634 \u0644\u0633\u0647" : "\u0622\u062E\u0631 \u0631\u062F \u0645\u0646 " + dAge + " \u062F"));
                }
                return out;
            }).catch(function () { return [line(BAD, "\u0627\u0644\u062C\u0633\u0631", "\u0645\u0641\u064A\u0634 \u0631\u062F")]; }));
        } else jobs.push(Promise.resolve([line(WARN, "\u0627\u0644\u062C\u0633\u0631", "\u0645\u0634 \u0645\u062A\u0627\u062D \u0647\u0646\u0627")]));
        var el = APL.errorLog;
        if (el && el.usbLabels) {
            jobs.push(el.usbLabels().then(function (r) {
                return [(r && r.usb && r.usb.length) ? line(OK, "USB", r.usb[0]) : line(WARN, "USB", "\u0645\u0641\u064A\u0634 \u0641\u0644\u0627\u0634\u0629")];
            }).catch(function () { return [line(WARN, "USB", "\u062E\u0637\u0623")]; }));
        }
        return Promise.all(jobs).then(function (parts) { return [].concat.apply([], parts); });
    }

    /* v8.9.335: the head line may only say "all good" after something was really measured. The count
       of the async answers is carried out with the list, so an empty run can never read as healthy. */
    function run(then) { asyncChecks().then(function (extra) { then(syncChecks().concat(extra), extra.length); }); }

    function show() {
        run(function (L, measured) {
            var bad = L.filter(function (x) { return x.charAt(0) === BAD; }).length;
            var warn = L.filter(function (x) { return x.charAt(0) === WARN; }).length;
            var head = bad ? BAD + " " + bad + " \u0645\u0634 \u0634\u063A\u0627\u0644"
                           : (warn ? WARN + " " + warn + " \u0645\u062D\u062A\u0627\u062C \u0627\u0646\u062A\u0628\u0627\u0647"
                                   : (measured > 0 ? OK + " \u0643\u0644\u0647 \u062A\u0645\u0627\u0645" : WARN + " \u0645\u0641\u064A\u0634 \u0642\u064A\u0627\u0633"));
            APL.alert({
                title: APL.t("TV Check"),
                message: TE(head) + "\n\n" + L.join("\n"),
                buttons: [
                    { label: "USB", run: function () { exportUsb(L); } },
                    { label: TE("\u0627\u0644\u0623\u062E\u0637\u0627\u0621"), run: showErrors },
                    { label: APL.t("OK") }
                ]
            });
        });
    }

    /* v8.9.108 (review 8/31): errlog.js has kept the last 50 errors since v1.2.92 and its own header points at
       "Settings > Performance > Error Log" - a screen that was never built. TV Check showed only the count.
       This is that screen: the last ten with their time and file, and the whole log to a USB stick. */
    function errorLines(list, max) {
        var p = function (n) { return (n < 10 ? "0" : "") + n; }, out = [], i, x, d, lim = max || 10;
        for (i = list.length - 1; i >= 0 && out.length < lim; i--) {
            x = list[i]; d = new global.Date(x.t);
            out.push((x.k === "soft-reload" ? "\u2139 " : "") + p(d.getMonth() + 1) + "/" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) +
                " · " + String(x.m || "") + (x.w ? " · " + x.w : "") + (x.n > 1 ? " ×" + x.n : ""));
        }
        return out;
    }
    function showErrors(max) {
        var list = [];
        try { list = (global.APL_ERRLOG && global.APL_ERRLOG.list) ? global.APL_ERRLOG.list() : []; } catch (e) { list = []; }
        if (!list.length) {
            APL.alert({ title: APL.t("Error Log"), message: TE("مفيش أخطاء مسجلة"), buttons: [{ label: APL.t("OK") }] });
            return;
        }
        var lines = errorLines(list, typeof max === "number" ? max : 10);
        APL.alert({
            title: APL.t("Error Log") + " · " + list.length,
            message: lines.join("\n"),
            buttons: [
                { label: "USB", run: function () { exportUsb(errorLines(list, 50)); } },
                { label: APL.t("OK") }
            ]
        });
    }

    function exportUsb(L) {
        var el = APL.errorLog, d = new Date();
        function p(n) { return (n < 10 ? "0" : "") + n; }
        function say(m) { APL.alert({ title: APL.t("TV Check"), message: TE(m), buttons: [{ label: APL.t("OK") }] }); }
        if (!el || !el.usbLabels || !el.writeText) { say("USB \u0645\u0634 \u0645\u062A\u0627\u062D"); return; }
        el.usbLabels().then(function (r) {
            if (!r || !r.usb || !r.usb.length) { say("\u0645\u0641\u064A\u0634 \u0641\u0644\u0627\u0634\u0629 USB"); return; }
            var name = "apl-tvcheck-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + ".txt";
            return el.writeText(r.usb[0], name, L.join("\n")).then(function (path) { say("\u0627\u062A\u062D\u0641\u0638:\n" + path); });
        }).catch(function () { say("\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0643\u062A\u0628 \u0639\u0644\u0649 USB"); });
    }

    /* v8.9.108: Settings > Performance > Error Log / Clear Error Log call APL.errorLog.show/clear, which nothing defined, so the rows did
       nothing. show = the last 50 errors with their time (the log is capped at 50); clear empties it. The other methods those rows
       look for (report, exportReport, health, usbLabels, writeText) are still not built and their rows stay guarded no-ops. */
    APL.errorLog = APL.errorLog || {};
    if (!APL.errorLog.show) APL.errorLog.show = function () { showErrors(50); };
    if (!APL.errorLog.clear) APL.errorLog.clear = function () {
        try { if (global.APL_ERRLOG && global.APL_ERRLOG.clear) global.APL_ERRLOG.clear(); } catch (e) {}
        APL.toast && APL.toast(APL.t("Error Log") + ": " + TE("اتمسح"));
    };

    APL.tvCheck = { calibText: calibText, show: show, run: run, syncChecks: syncChecks, egDst: egDst, zoneOffset: zoneOffset, showErrors: showErrors, errorLines: errorLines };
})(window);
