/* ============================================================
   tasks.js — Scheduled Tasks & Next-Task Countdown Engine.

   - Lets the user add, edit, complete, snooze, and delete tasks
     directly inside Salah Launcher.
   - Displays a live countdown showing the exact remaining time
     until the next upcoming task on the Home Screen status card
     (controlled by the "Show Next Task Countdown" option).
   - Syncs upcoming task timestamps to Vetro's persistent root
     daemon so task alerts fire even when another app is open.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var STORAGE_KEY = "apl.tasks.list";
    var LAST_FIRED_KEY = "apl.tasks.lastFired";

    var tasks = [];
    var waiters = [];
    var lastFired = "";
    var syncedSig = "";
    var syncingVetro = false;

    function pad(n) { return (n < 10 ? "0" : "") + n; }

    /* v8.9.284 (tasks review): one canonical time and one canonical date for every stored task. A task written by
       an older build, or restored from a backup, can carry "9:00" (which reads as nine in the MORNING), "9:00 م",
       "9:00 PM" or Arabic-Indic digits, and a date with a single-digit month. Normalised once, on load, so every
       reader below (the list, the Home card, the alert, the daemon sync) works from the same "HH:MM" and day. */
    var AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
    function normDigits(str) {
        var out = "", i, c, k;
        str = String(str == null ? "" : str);
        for (i = 0; i < str.length; i++) {
            c = str.charAt(i);
            k = AR_DIGITS.indexOf(c);
            out += (k >= 0 ? String(k) : c);
        }
        return out;
    }
    function normHHMM(v) {
        var m, h, mi, mark, pm;
        var str = normDigits(v).replace(/\s+/g, " ").trim();
        m = /^(\d{1,2})[:.](\d{1,2}) ?(am|pm|a|p|ص|م)?\.?$/i.exec(str);
        if (!m) return null;
        h = parseInt(m[1], 10);
        mi = parseInt(m[2], 10);
        if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return null;
        mark = String(m[3] || "").toLowerCase();
        if (mark) {
            if (h < 1 || h > 12) return null;
            pm = (mark === "pm" || mark === "p" || mark === "م");
            h = (h % 12) + (pm ? 12 : 0);
        }
        return pad(h) + ":" + pad(mi);
    }
    function normDate(v) {
        var str = normDigits(v).trim();
        var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
        if (!m) return null;
        var y = +m[1], mo = +m[2], d = +m[3];
        var chk = new Date(y, mo - 1, d, 12, 0, 0);
        if (chk.getFullYear() !== y || chk.getMonth() !== mo - 1 || chk.getDate() !== d) return null;
        return y + "-" + pad(mo) + "-" + pad(d);
    }
    function hhmmOf(d) {
        return (d && !isNaN(d.getTime())) ? pad(d.getHours()) + ":" + pad(d.getMinutes()) : "";
    }

    function dateToIso(d) {
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }

    /* v8.9.108 (audit): the app's one "today" (APL.today, js/timers.js: the chosen city's day). Task times are built
       in the city's zone (at() below), so the day they are matched against has to be the city's day too; the device's
       own date only answers when there are no prayer times yet. */
    function todayKey() {
        try {
            var k = APL.today ? String(APL.today() || "") : "";
            if (/^\d{4}-\d{2}-\d{2}$/.test(k)) return k;
        } catch (e) {}
        return dateToIso(new Date());
    }

    /* v8.9.108 (audit): the city's day of an instant (a snooze time). dateToIso(date) gave the DEVICE's day of it, which
       differs from the city's day on a TV set to another zone. Only used for what is shown and matched against the
       city's today; the snooze alert's own id string (below) is left exactly as it was, it is the daemon's dedupe key. */
    function cityDayOf(date) {
        var tk = todayKey(), ms = date.getTime(), n;
        try {
            for (n = -2; n <= 2; n++) {
                /* the city's midnight, not the device's: this is the day boundary a snooze time is matched against, and
                   with the third argument left empty at() now builds it on the device clock (v8.9.284 review) */
                var a = at(dayPlus(n, tk), "00:00", true), b = at(dayPlus(n + 1, tk), "00:00", true);
                if (a && b && ms >= a.getTime() && ms < b.getTime()) return dayPlus(n, tk);
            }
        } catch (e) {}
        return dateToIso(date);
    }

    function dayPlus(offsetDays, baseIso) {
        var d;
        if (baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso)) {
            var p = baseIso.split("-");
            d = new Date(+p[0], +p[1] - 1, +p[2] + (offsetDays || 0), 12, 0, 0);
        } else {
            var now = new Date();
            d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (offsetDays || 0), 12, 0, 0);
        }
        return dateToIso(d);
    }

    function at(dayIso, hhmm, city) {
        var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
        var dp = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayIso || "").trim());
        if (!m || !dp) return null;
        /* v8.9.108 (review 2): a task timed from Dhuhr takes the CITY's dhuhr, so its instant has to be built in the
           city's zone too; building it with the device clock fired the reminder at the wrong minute on a TV whose
           time zone is not the chosen city's.
           v8.9.284: and the other way round for a time the owner typed: that is the clock the Home screen shows him,
           so it is built on the device's own clock. The flag now asks for the city, and only a Dhuhr task passes it. */
        try {
            if (city && APL.prayer && APL.prayer.atTime) {
                var w = APL.prayer.atTime(dayIso, m[1] + ":" + m[2]);
                if (w && !isNaN(w.getTime())) return w;
            }
        } catch (e) {}
        return new Date(+dp[1], +dp[2] - 1, +dp[3], +m[1], +m[2], 0, 0);
    }

    /* v1.2.117: weekly tasks (repeat "weekly", wd = 0 Sunday .. 6 Saturday) and tasks timed from the Dhuhr
       prayer (rel "dhuhr", relMin minutes before it; used by the Friday reminders). A recurring task is a
       daily or a weekly one; occursOn() says if it falls on a day. Nothing here changes what the daemon gets:
       the same { epoch, id } entries, only on the days that match. */
    function recurs(t) { return t.repeat === "daily" || t.repeat === "weekly"; }
    function weekdayOf(dayIso) {
        var dp = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayIso || ""));
        return dp ? new Date(+dp[1], +dp[2] - 1, +dp[3], 12, 0, 0).getDay() : -1;
    }
    function occursOn(t, dayIso) {
        if (t.repeat === "daily") return true;
        if (t.repeat === "weekly") return weekdayOf(dayIso) === t.wd;
        return true;
    }
    function taskTime(t, dayIso) {
        if (t.rel === "dhuhr" && APL.prayer && APL.prayer.list) {
            try {
                var l = APL.prayer.list(dayIso), i, m;
                for (i = 0; i < l.length; i++) {
                    if (l[i].key !== "dhuhr") continue;
                    m = /^(\d{1,2}):(\d{2})/.exec(String(l[i].time || ""));
                    if (!m) break;
                    var mins = Math.max(0, +m[1] * 60 + +m[2] - (t.relMin || 30));
                    return pad(Math.floor(mins / 60)) + ":" + pad(mins % 60);
                }
            } catch (e) {}
        }
        return t.time;                      // no saved prayer times for that day: the time stored with the task
    }

    /* v8.9.284: the one instant a task is due on a day, built in the zone that governs it - the city's for a
       prayer-linked task (its time came from the city's Dhuhr), the device's own clock for a time the owner typed
       or snoozed. The list, the alert and the daemon all go through here, so they can never disagree. */
    function taskAt(t, dayIso) {
        return at(dayIso, taskTime(t, dayIso), t.rel === "dhuhr");
    }

    function loadTasks() {
        try {
            var raw = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || "[]");
            tasks = Array.isArray(raw) ? raw.filter(function (t) { return t && t.id && t.title && t.time; }) : [];
        } catch (e) {
            tasks = [];
        }
        /* v8.9.284: a stored time that is not "HH:MM" 24-hour is turned into one here, so it can never read as the
           wrong half of the day, and the day a task falls on is always "YYYY-MM-DD". */
        tasks.forEach(function (t) {
            var hh = normHHMM(t.time), dd = normDate(t.date);
            if (hh) t.time = hh;
            if (dd) t.date = dd;
        });
        try { lastFired = global.localStorage.getItem(LAST_FIRED_KEY) || ""; } catch (e2) {}
    }

    function saveTasks() {
        try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch (e) {}
        syncedSig = "";
        render();
        syncToVetro(true);
        notify();
    }

    function notify() {
        waiters.forEach(function (fn) { try { fn(); } catch (e) {} });
    }

    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
        });
    }

    /* v8.9.108 (audit B63): every number shown here goes through APL.digits, so the Digits setting covers tasks too. */
    function D(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function hhmmText(hhmm) {
        var m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
        if (!m) return "—";
        var h = +m[1], mm = m[2];
        if (sys.pref("clockFormat") === "24") return D(pad(h) + ":" + mm);
        var ampm = h < 12 ? (APL.lang === "ar" ? "ص" : "AM") : (APL.lang === "ar" ? "م" : "PM");
        return D(((h % 12) || 12) + ":" + mm + " " + ampm);
    }

    function leftText(ms) {
        if (!(ms > 0)) return APL.t("now");
        var mins = Math.max(0, Math.ceil(ms / 60000));
        if (mins <= 1) return APL.t("1 min left");
        if (mins < 60) return APL.t("{n} min left", { n: D(mins) });
        if (mins < 1440) {
            var h = Math.floor(mins / 60), m = mins % 60;
            if (m === 0) return APL.t("{n} h left", { n: D(h) });
            return APL.t("{h} h {m} min left", { h: D(h), m: D(m) });
        }
        var d = Math.floor(mins / 1440), remH = Math.floor((mins % 1440) / 60);
        if (remH === 0) return APL.t("{d} d left", { d: D(d) });
        return APL.t("{d} d {h} h left", { d: D(d), h: D(remH) });
    }

    function dayLabel(dayIso, repeat) {
        if (repeat === "daily") return APL.t("Every day");
        if (repeat === "weekly") {
            var wdn = weekdayOf(dayIso), names = APL.lang === "ar"
                ? ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
                : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            return APL.t("Every {day}", { day: names[wdn] || "" });
        }
        var tk = todayKey();
        if (dayIso === tk) return APL.t("Today");
        if (dayIso === dayPlus(1, tk)) return APL.t("Tomorrow");
        var dp = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayIso || ""));
        if (!dp) return dayIso || "";
        var dt = new Date(+dp[1], +dp[2] - 1, +dp[3], 12, 0, 0);
        try {
            return dt.toLocaleDateString(APL.locale || (APL.lang === "ar" ? "ar-EG" : "en-US"), {
                weekday: "short", month: "numeric", day: "numeric"
            });
        } catch (e) {
            return D(dp[3] + "/" + dp[2]);
        }
    }

    /* Compute next scheduled Date for a task relative to `now` */
    function nextOccurrence(t, refDate, futureOnly) {
        var now = refDate || new Date();
        var tk = refDate ? dateToIso(now) : todayKey();   /* a caller that passes its own clock keeps that clock's day */
        if (recurs(t)) {
            var snz = null, regular = null;
            if (t.snoozeUntil > now.getTime()) { var sd = new Date(t.snoozeUntil); snz = { at: sd, dayIso: cityDayOf(sd) }; }
            for (var off = 0; off < 9; off++) {
                var di = dayPlus(off, tk);
                if (!occursOn(t, di)) continue;
                if (t.doneDate === di) continue;
                var w = taskAt(t, di);
                if (w && w.getTime() > now.getTime()) { regular = { at: w, dayIso: di }; break; }
            }
            if (snz && (!regular || snz.at.getTime() < regular.at.getTime())) return snz;
            /* v8.9.108 (review 5/25): today's occurrence that has already passed and was not ticked is a
               missed one. Without this the task jumped straight to tomorrow and today's miss was invisible. */
            if (!futureOnly && occursOn(t, tk) && t.doneDate !== tk) {
                var pw = taskAt(t, tk);
                if (pw && pw.getTime() <= now.getTime()) return { at: pw, dayIso: tk };
            }
            return regular;
        }
        if (t.done) return null;
        var onceAt = taskAt(t, t.date || tk);
        if (!onceAt) return null;
        if (onceAt.getTime() > now.getTime()) return { at: onceAt, dayIso: t.date || tk };
        return null;
    }

    function decorateTask(t) {
        var now = new Date();
        var tk = todayKey();
        var occ = nextOccurrence(t);
        var isDone = recurs(t) ? (t.doneDate === tk) : !!t.done;
        var status = "upcoming";
        var ms = 0;
        var targetAt = null;
        var targetDay = t.date || tk;

        if (isDone) {
            /* v8.9.266: a finished task never wears "فات". A one-off that was ticked is done; a daily or weekly
               one moves on to its next occurrence, which is what the row then counts down to. */
            if (recurs(t) && occ && occ.at.getTime() > now.getTime()) {
                status = "upcoming";
                targetAt = occ.at;
                targetDay = occ.dayIso;
            } else {
                status = "done";
                targetAt = taskAt(t, t.date || tk);
            }
        } else {
            if (occ) {
                targetAt = occ.at;
                targetDay = occ.dayIso;
            } else {
                targetAt = taskAt(t, t.date || tk);       /* a one-off whose day has gone by */
            }
            /* v8.9.284 (tasks review): the badge follows the instant itself, not the branch that found it. "فات"
               only ever sits on a row whose time really went by, and a row still ahead is never "فات". A row whose
               instant cannot be built at all is not "فات" either - nobody knows that it passed - so it joins the
               upcoming group, where the sort below puts it last. */
            status = (targetAt && targetAt.getTime() <= now.getTime()) ? "overdue" : "upcoming";
        }
        ms = targetAt ? targetAt.getTime() - now.getTime() : 0;

        /* v8.9.140: the row may be the occurrence that already went by (a miss), while the Home card has to answer
           "what comes next" - so the next future occurrence is kept next to it, whatever the row says. */
        var futureOcc = nextOccurrence(t, null, true);
        var nextAt = futureOcc ? futureOcc.at : null;
        /* v8.9.284 (tasks review): the time a row shows is the time of the row's OWN instant, on the clock that
           governs it - the city's for a prayer-linked task, the device's for a time the owner typed or snoozed. A
           snoozed task used to keep showing 9:00 while its badge counted down to 9:15, and the same for any row
           whose instant was not the stored time. nextTime does the same for the occurrence the Home card names. */
        var shownTime = (t.rel === "dhuhr") ? taskTime(t, targetDay) : (targetAt ? hhmmOf(targetAt) : t.time);
        var nextTime = futureOcc ? ((t.rel === "dhuhr") ? taskTime(t, futureOcc.dayIso) : hhmmOf(futureOcc.at)) : null;
        return {
            id: t.id,
            nextAt: nextAt,
            nextDay: futureOcc ? futureOcc.dayIso : null,
            title: t.title,
            date: t.date || tk,
            targetDay: targetDay,
            time: shownTime,
            nextTime: nextTime,
            repeat: t.repeat || "once",
            done: isDone,
            status: status,
            at: targetAt,
            ms: ms,
            today: targetDay === tk,
            tomorrow: targetDay === dayPlus(1, tk),
            raw: t
        };
    }

    function list() {
        var decorated = tasks.map(decorateTask);
        /* v8.9.266: the owner's order - what was missed first (it needs a decision), then the nearest ahead,
           then what is finished. Times are compared as instants, never as text. */
        var rank = { overdue: 0, upcoming: 1, done: 2 };
        /* v8.9.284 (tasks review): a row with no instant used to sort as 0, i.e. above every real row; it now goes
           last inside its group. And two rows at the same minute keep the order they were saved in - the old sort
           compared 0 with 0 and left the rest to the engine, whose sort is not stable on the TV's older engine. */
        decorated.forEach(function (x, i) { x.order = i; });
        decorated.sort(function (a, b) {
            if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
            var ta = a.at ? a.at.getTime() : null;
            var tb = b.at ? b.at.getTime() : null;
            if (ta === null && tb === null) return a.order - b.order;
            if (ta === null) return 1;
            if (tb === null) return -1;
            if (ta !== tb) return ta - tb;        /* earliest first inside each group */
            return a.order - b.order;
        });
        return decorated;
    }

    /* v8.9.140: "the next task" is the nearest appointment ahead, whoever it belongs to. The row list can put a
       daily task that was missed today at the bottom while its next occurrence is only two hours away, and the old
       first-upcoming-row answer then named a weekly task ten hours out (manager's Home card, 10 Dec 2026 11:40 PM:
       9:00 with 10 h 21 min left while a 00:50 task was two hours away). */
    function next() {
        var now = Date.now(), best = null;
        list().forEach(function (x) {
            if (!x.nextAt) return;
            var ms = x.nextAt.getTime() - now;
            if (!(ms > 0)) return;
            if (best && ms >= best.ms) return;
            var d = x.nextAt;
            best = {
                id: x.id,
                title: x.title,
                repeat: x.repeat,
                targetDay: x.nextDay,
                time: x.nextTime || hhmmOf(d),
                at: d,
                ms: ms,
                today: x.nextDay === todayKey(),
                status: "upcoming"
            };
        });
        return best;
    }
    /* v8.9.108 (review 5/25 follow-up): a task whose time passed today is overdue, so next() no longer returns
       it. Without this the Home card fell back to "No upcoming tasks" while a task was sitting missed. */
    function missed() {
        var all = list(), i;
        for (i = 0; i < all.length; i++) if (all[i].status === "overdue") return all[i];
        return null;
    }

    function add(data) {
        if (!data || !String(data.title || "").trim()) return null;
        var tk = todayKey();
        var day = normDate(data.date) || tk;
        var item = {
            id: "t_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
            title: String(data.title).trim().slice(0, 80),
            date: (data.repeat === "daily" || data.repeat === "weekly") ? tk : day,
            time: cleanHHMM(data.time || "18:00"),
            repeat: data.repeat === "daily" ? "daily" : data.repeat === "weekly" ? "weekly" : "once",
            done: false,
            doneDate: "",
            createdAt: Date.now()
        };
        if (item.repeat === "weekly") {
            var wdv = parseInt(data.wd, 10);
            item.wd = (wdv >= 0 && wdv <= 6) ? wdv : weekdayOf(data.date || tk);
        }
        if (data.rel === "dhuhr") { item.rel = "dhuhr"; item.relMin = Math.max(0, Math.min(180, parseInt(data.relMin, 10) || 30)); }
        if (data.tag) item.tag = String(data.tag).slice(0, 20);
        tasks.push(item);
        saveTasks();
        return item;
    }

    function cleanHHMM(s) {
        /* v8.9.284: "9:00 م" or "9:00 PM" is 21:00, and a single-digit hour is padded; anything unreadable keeps
           the old 18:00 fallback rather than saving a time that would fire at the wrong half of the day. */
        return normHHMM(s) || "18:00";
    }

    function update(id, patch) {
        for (var i = 0; i < tasks.length; i++) {
            if (tasks[i].id === id) {
                if (patch.title !== undefined && String(patch.title).trim()) {
                    tasks[i].title = String(patch.title).trim().slice(0, 80);
                }
                if (patch.date !== undefined) tasks[i].date = patch.date;
                if (patch.time !== undefined) tasks[i].time = cleanHHMM(patch.time);
                if (patch.repeat !== undefined) tasks[i].repeat = patch.repeat === "daily" ? "daily" : patch.repeat === "weekly" ? "weekly" : "once";
                if (patch.wd !== undefined) { var wdp = parseInt(patch.wd, 10); if (wdp >= 0 && wdp <= 6) tasks[i].wd = wdp; }
                if (tasks[i].repeat === "weekly" && !(tasks[i].wd >= 0 && tasks[i].wd <= 6)) tasks[i].wd = weekdayOf(tasks[i].date || todayKey());
                if (patch.time !== undefined) { delete tasks[i].rel; delete tasks[i].relMin; delete tasks[i].snoozeUntil; }     // a time typed by hand replaces "before Dhuhr"
                if (patch.done !== undefined) tasks[i].done = !!patch.done;
                if (patch.doneDate !== undefined) tasks[i].doneDate = patch.doneDate;
                saveTasks();
                return tasks[i];
            }
        }
        return null;
    }

    function remove(id) {
        var before = tasks.length;
        tasks = tasks.filter(function (t) { return t.id !== id; });
        if (tasks.length !== before) saveTasks();
    }

    function toggleDone(id) {
        var tk = todayKey();
        for (var i = 0; i < tasks.length; i++) {
            var t = tasks[i];
            if (t.id !== id) continue;
            if (recurs(t)) {
                t.doneDate = (t.doneDate === tk) ? "" : tk;
                if (t.doneDate) delete t.snoozeUntil;
            } else {
                t.done = !t.done;
            }
            saveTasks();
            return t;
        }
        return null;
    }

    function snooze(id, minutes) {
        var mins = parseInt(minutes, 10) || 15;
        for (var i = 0; i < tasks.length; i++) {
            var t = tasks[i];
            if (t.id !== id) continue;
            if (recurs(t)) {
                /* v8.9.101: snoozing a repeating task is a one-off extra alert. It must not rewrite the task's own
                   time (that moved every future repeat) nor drop its "before Dhuhr" rule (rel / relMin). */
                t.snoozeUntil = Date.now() + mins * 60000;
                t.doneDate = "";
                saveTasks();
                return t;
            }
            var base = new Date(Date.now() + mins * 60000);
            t.date = dateToIso(base);
            t.time = pad(base.getHours()) + ":" + pad(base.getMinutes());
            if (recurs(t)) t.doneDate = "";
            else t.done = false;
            delete t.rel; delete t.relMin;               // the snoozed time is a fixed time
            saveTasks();
            return t;
        }
        return null;
    }

    function finishedCount() { var n = 0; tasks.forEach(function (t) { if (!recurs(t) && t.done) n++; }); return n; }
    function clearFinished() {
        var before = tasks.length;
        tasks = tasks.filter(function (t) {
            if (recurs(t)) return true;
            /* v8.9.108 (audit): only a task marked done goes. A one-time task whose time has passed and was not done is a
               MISSED task: it stays (the Home "missed its time" card and the list's overdue state depend on it). */
            return !t.done;
        });
        var removed = before - tasks.length;
        if (removed > 0) saveTasks();
        return removed;
    }

    /* Render Home Screen status row showing remaining time until next task */
    function clockParts(hhmm) {
        var m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
        if (!m) return { t: "—", s: "" };
        var h = +m[1], mm = m[2];
        if (sys.pref("clockFormat") === "24") return { t: (h < 10 ? "0" : "") + h + ":" + mm, s: "" };
        var ar = APL.lang === "ar";
        return { t: ((h % 12) || 12) + ":" + mm, s: h < 12 ? (ar ? "ص" : "AM") : (ar ? "م" : "PM") };
    }

    function render() {
        if (!APL.homeStatus) return;
        if (sys.pref("showNextTask") === false) {
            APL.homeStatus.clear("tasks");
            return;
        }
        var nx = next();
        if (!nx) {
            var msd = missed();
            if (msd) {
                var mc = clockParts(msd.time);
                if (sys.pref("prayerWidgetFull") === true) {
                    APL.homeStatus.set("tasks",
                        '<div class="statusx__card tk4"><div class="tk4__head">' + APL.t("Tasks") + '</div>' +
                        '<div class="tk4__row is-next"><span class="tk4__time">' + mc.t + (mc.s ? '<small>' + mc.s + '</small>' : "") + '</span>' +
                        '<span class="tk4__title">' + esc(msd.title) + '</span><span class="tk4__left">' + esc(APL.t("missed its time")) + '</span></div></div>', 30);
                } else {
                    APL.homeStatus.set("tasks",
                        '<div class="statusx__card hc__row hc__row--task"><div class="hc__cell"><span class="status__clock hc__time"><span class="hc__t">' + mc.t + '</span><span class="hc__s">' + mc.s + '</span></span>' +
                        '<span class="hc__label hc__label--task">' + APL.t("Next Task") + '</span></div>' +
                        '<div class="hc__date"><span class="hc__dow">' + esc(msd.title) + '</span><span class="hc__greg">' + esc(APL.t("missed its time")) + '</span></div></div>', 30);
                }
                return;
            }
            if (sys.pref("showEmptyTaskHint") !== false) {
                /* v8.9.9 audit: inside the unified panel the empty state wears the same tk4 card as the list
                   (the clock-row card repeated the title and showed a dead —:— in the cell) */
                if (sys.pref("prayerWidgetFull") === true) {
                    APL.homeStatus.set("tasks",
                        '<div class="statusx__card tk4"><div class="tk4__head">' + APL.t("Tasks") + '</div>' +
                        '<div class="tk4__row tk4__row--empty"><span class="tk4__title">' + esc(APL.t("No upcoming tasks")) + '</span></div></div>', 30);
                } else {
                    APL.homeStatus.set("tasks",
                        '<div class="statusx__card hc__row hc__row--task"><div class="hc__cell"><span class="hc__time"><span class="hc__t">—:—</span></span><span class="hc__label hc__label--task">' + APL.t("Tasks") + '</span></div><div class="hc__date"><span class="hc__dow">' + APL.t("Tasks") + '</span><span class="hc__greg">' + esc(APL.t("No upcoming tasks")) + '</span></div></div>', 30);
                }
            } else {
                APL.homeStatus.clear("tasks");
            }
            return;
        }
        var tp = clockParts(nx.time);
        var whenPrefix = nx.today ? "" : (dayLabel(nx.targetDay, "once") + " · ");
        /* v7.2.0: full-width Home widget: the tasks window lists the next TWO tasks, tidy rows (time, title, time left) */
        if (sys.pref("prayerWidgetFull") === true) {
            var four = list().filter(function (x) { return x.status === "upcoming" && x.ms > 0; }).slice(0, 2);
            var h4 = '<div class="statusx__card tk4"><div class="tk4__head">' + APL.t("Tasks")   /* v8.9.9 audit: the clipboard emoji is a tofu box on the TV; the checkbox icon comes from css */ + '</div>';
            four.forEach(function (x, i) {
                var c = clockParts(x.time), pre = x.today ? "" : (dayLabel(x.targetDay, "once") + " \u00B7 ");
                h4 += '<div class="tk4__row' + (i === 0 ? " is-next" : "") + '"><span class="tk4__time">' + c.t + (c.s ? '<small>' + c.s + '</small>' : "") + '</span>' +
                    '<span class="tk4__title">' + esc(x.title) + '</span><span class="tk4__left">' + esc(pre + leftText(x.ms)) + '</span></div>';
            });
            APL.homeStatus.set("tasks", h4 + '</div>', 30);
            return;
        }
        var html = '<div class="statusx__card hc__row hc__row--task">' +
            '<div class="hc__cell">' +
                '<span class="status__clock hc__time"><span class="hc__t">' + tp.t + '</span><span class="hc__s">' + tp.s + '</span></span>' +
                '<span class="hc__label hc__label--task">' + APL.t("Next Task") + '</span>' +
            '</div>' +
            '<div class="hc__date">' +
                '<span class="hc__dow">' + esc(nx.title) + '</span>' +
                '<span class="hc__greg">' + esc(whenPrefix + leftText(nx.ms)) + '</span>' +
            '</div>' +
        '</div>';
        APL.homeStatus.set("tasks", html, 30);
    }

    /* Push upcoming 14-day task schedule to Vetro background supervisor */
    var retryAt = 0, retryStep = 0;
    function backOff() { retryStep = Math.min(retryStep + 1, 5); retryAt = Date.now() + Math.min(15000 * Math.pow(2, retryStep - 1), 300000); }
    /* v8.9.108 (audit 12b): a sync that failed while the screen was hidden was never tried again until a task was edited (the
       tick only syncs when nothing was ever synced). syncFailed remembers the last attempt failed; coming back from hidden
       tries once more, and the alerts that slipped past their window while hidden are looked at too. */
    var syncFailed = false;
    function onShown() {
        retryAt = 0;
        if (syncFailed) syncToVetro(true);
        global.setTimeout(function () { try { checkDueTasks(); } catch (e) {} }, 800);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) onShown(); });
    function syncToVetro(force) {
        if (!APL.bgAudio || !APL.bgAudio.syncTaskSchedule || syncingVetro) return;
        var alertsOn = sys.pref("taskAlerts") !== false;
        var nowSec = Math.floor(Date.now() / 1000) - 180;
        var tk = todayKey();
        var entries = [];

        tasks.forEach(function (t) {
            if (recurs(t)) {
                for (var d = 0; d < 14; d++) {
                    var di = dayPlus(d, tk);
                    if (!occursOn(t, di)) continue;
                    if (t.doneDate === di) continue;
                    var tt = taskTime(t, di), w = taskAt(t, di);
                    if (!w) continue;
                    var sec = Math.floor(w.getTime() / 1000);
                    if (sec >= nowSec) {
                        entries.push({ epoch: sec, id: t.id + "@" + di + "_" + tt });
                    }
                }
                if (t.snoozeUntil > 0) {      /* the one-off snoozed alert of a repeating task */
                    var sz = new Date(t.snoozeUntil), szSec = Math.floor(t.snoozeUntil / 1000);
                    if (szSec >= nowSec) entries.push({ epoch: szSec, id: t.id + "@" + dateToIso(sz) + "_" + pad(sz.getHours()) + ":" + pad(sz.getMinutes()) });
                }
            } else if (!t.done) {
                var wOnce = taskAt(t, t.date || tk);
                if (wOnce) {
                    var secOnce = Math.floor(wOnce.getTime() / 1000);
                    if (secOnce >= nowSec) {
                        entries.push({ epoch: secOnce, id: t.id + "@" + (t.date || tk) + "_" + t.time });
                    }
                }
            }
        });

        entries.sort(function (a, b) { return a.epoch - b.epoch; });
        var sig = [alertsOn ? 1 : 0, entries.length, entries[0] ? entries[0].id + ":" + entries[0].epoch : ""].join("|");
        if (!force && sig === syncedSig) return;

        if (!force && Date.now() < retryAt) return;          // Vetro was not ready: wait before asking again
        syncingVetro = true;
        APL.bgAudio.available().then(function (ok) {
            if (!ok) { syncingVetro = false; syncFailed = true; backOff(); return; }
            return APL.bgAudio.syncTaskSchedule(entries, alertsOn).then(function () {
                syncedSig = sig;
                syncFailed = false;
                syncingVetro = false;
                retryStep = 0; retryAt = 0;
            });
        }).catch(function () {
            syncingVetro = false;
            syncFailed = true;
            backOff();
        });
    }

    /* v8.9.108 (audit 12): the alert window is 120 s. A task whose time passed while the screen was off, the app was hidden
       (the tick pauses then) or the clock jumped used to be dropped for good. Now an alert that missed the window is shown late,
       once, as "Missed: <title>", for up to LATE_MS after its time. Every stamp that fired (on time, late, or by the background
       service) is remembered, so nothing is shown twice. */
    var GRACE_MS = 120000, LATE_MS = 3600000, FIRED_SET_KEY = "apl.tasks.firedSet";
    function firedSet() { try { var a = JSON.parse(global.localStorage.getItem(FIRED_SET_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function firedHas(stamp) { return lastFired === stamp || firedSet().indexOf(stamp) >= 0; }
    function markFired(stamp) {
        lastFired = stamp;
        try { global.localStorage.setItem(LAST_FIRED_KEY, stamp); } catch (e) {}
        try { var a = firedSet(); if (a.indexOf(stamp) < 0) a.push(stamp); global.localStorage.setItem(FIRED_SET_KEY, JSON.stringify(a.slice(-80))); } catch (e2) {}
    }
    function fireLate(taskObj, stamp, hhmm) {
        if (firedHas(stamp)) return;
        function show() {
            if (firedHas(stamp)) return;
            markFired(stamp);
            if (APL.toast) APL.toast(APL.t("Missed: {title}", { title: taskObj.title }) + " \u2014 " + hhmmText(hhmm));
            notify();
        }
        /* the background service may have rung it already while the screen was off: then it is only remembered, never shown again */
        if (APL.bgAudio && APL.bgAudio.lastFired) {
            APL.bgAudio.lastFired().then(function (lf) { if (lf && lf.task === stamp) markFired(stamp); else show(); }, show);
        } else show();
    }

    function checkDueTasks() {
        var now = Date.now();
        var tk = todayKey(), late = null;
        for (var i = 0; i < tasks.length; i++) {
            var t = tasks[i];
            var isDaily = recurs(t);
            if (isDaily && t.snoozeUntil > 0) {
                var sw = new Date(t.snoozeUntil), sDelta = now - t.snoozeUntil;
                var sStamp = t.id + "@" + dateToIso(sw) + "_" + pad(sw.getHours()) + ":" + pad(sw.getMinutes());
                if (sDelta >= 0 && sDelta < GRACE_MS && lastFired !== sStamp) {
                    (function (taskObj, dueStamp, hhmmSnz) {
                        markFired(dueStamp);
                        if (APL.toast) APL.toast(APL.t("Task time: {title}", { title: taskObj.title }) + " — " + hhmmText(hhmmSnz));
                        if (sys.pref("taskAlerts") !== false && APL.prayerAlert) APL.prayerAlert.play("task");
                        notify();
                    })(t, sStamp, pad(sw.getHours()) + ":" + pad(sw.getMinutes()));
                    return;
                }
                if (!late && sDelta >= GRACE_MS && sDelta < LATE_MS && !firedHas(sStamp)) late = { t: t, stamp: sStamp, hhmm: pad(sw.getHours()) + ":" + pad(sw.getMinutes()) };
            }
            var dayIso = isDaily ? tk : (t.date || tk);
            if (isDaily && !occursOn(t, tk)) continue;
            if (isDaily && t.doneDate === tk) continue;
            if (!isDaily && t.done) continue;
            var tm = isDaily ? taskTime(t, dayIso) : t.time;
            var w = taskAt(t, dayIso);
            if (!w) continue;
            var delta = now - w.getTime();
            var stamp = t.id + "@" + dayIso + "_" + tm;
            if (!late && delta >= GRACE_MS && delta < LATE_MS && !firedHas(stamp)) late = { t: t, stamp: stamp, hhmm: tm };
            if (delta >= 0 && delta < GRACE_MS && lastFired !== stamp) {
                (function (taskObj, dueStamp) {
                    var triggerLocal = function (skipSound) {
                        if (lastFired === dueStamp) return;
                        markFired(dueStamp);
                        if (APL.toast) APL.toast(APL.t("Task time: {title}", { title: taskObj.title }) + " — " + hhmmText(taskObj.rel ? taskTime(taskObj, todayKey()) : taskObj.time));
                        if (!skipSound && sys.pref("taskAlerts") !== false && APL.prayerAlert) {
                            APL.prayerAlert.play("task");
                        }
                        notify();
                    };
                    if (APL.bgAudio && APL.bgAudio.lastFired) {
                        APL.bgAudio.lastFired().then(function (lf) {
                            if (lf && lf.task === dueStamp) triggerLocal(true);
                            else triggerLocal(false);
                        }, function () { triggerLocal(false); });
                    } else {
                        triggerLocal(false);
                    }
                })(t, stamp);
                return;
            }
        }
        if (late) fireLate(late.t, late.stamp, late.hhmm);   /* nothing was due on time: show the one that slipped past its window */
    }

    function tick() {
        render();
        checkDueTasks();
        if (!syncedSig) syncToVetro(false);
    }

    loadTasks();
    setTimeout(function () {
        render();
        syncToVetro(false);
    }, 1900);
    APL.timers.every("tasks-tick", 15000, tick);   // v1.2.100: shared timer; skipped while hidden, as before

    sys.onPref("prayerWidgetFull", render);
    sys.onPref("showNextTask", render);
    sys.onPref("showEmptyTaskHint", render);
    sys.onPref("clockFormat", render);
    /* v1.2.117: the Friday reminders = three weekly tasks marked tag "friday": Al-Kahf at 09:00, salawat at 10:00,
       and 30 minutes before Dhuhr. Edit or delete them in Tasks like any other task. */
    function fridayList() { return tasks.filter(function (t) { return t.tag === "friday"; }); }
    function setFriday(on) {
        var have = fridayList();
        if (!on) {
            if (have.length) { tasks = tasks.filter(function (t) { return t.tag !== "friday"; }); saveTasks(); }
            return false;
        }
        if (have.length) return true;
        add({ title: APL.t("Friday: read Surat Al-Kahf"), repeat: "weekly", wd: 5, time: "09:00", tag: "friday" });
        add({ title: APL.t("Friday: send blessings on the Prophet ﷺ"), repeat: "weekly", wd: 5, time: "10:00", tag: "friday" });
        add({ title: APL.t("Friday: Dhuhr is near, get ready for the prayer"), repeat: "weekly", wd: 5, time: "11:15", rel: "dhuhr", relMin: 30, tag: "friday" });
        return true;
    }

    sys.onPref("taskAlerts", function () { syncToVetro(true); });

    APL.tasks = {
        list: list,
        next: next,
        missed: missed,
        add: add,
        update: update,
        remove: remove,
        toggleDone: toggleDone,
        snooze: snooze,
        clearFinished: clearFinished,
        finishedCount: finishedCount,
        hhmm: hhmmText,
        render: render,
        clockParts: clockParts,
        left: leftText,
        dayLabel: dayLabel,
        weekdayOf: weekdayOf,
        fridayOn: function () { return fridayList().length > 0; },
        setFriday: setFriday,
        todayKey: todayKey,
        dayPlus: dayPlus,
        onChange: function (fn) { if (typeof fn === "function") waiters.push(fn); }
    };
})(window);
