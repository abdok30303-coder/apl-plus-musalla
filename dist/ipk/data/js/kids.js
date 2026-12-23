/* kids.js - the "أخرى" (Other) window (lazy-loaded): today it holds the child's home-activities tracker.
   So: a TODAY screen where the activities are picture cards in a grid - OK gives or takes the day's star -
   a WEEK screen with the pin's own table (tasks down, Saturday to Friday across), a LESSONS screen that shows the
   school-timetable picture itself, with the subject of each cell recorded on it and an editable grade
   title, and a POSTER screen with the full tasks pin picture. Same brown TV style,
   remote only. The pin's clip-art cannot ship in the app (and the TV font has no emoji), so the 13
   activities get matching stroke icons drawn in the app's gold style. On-device only (localStorage);
   a new week (Saturday) starts a fresh chart and the earned stars roll into the all-time total. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var ar = function () { return APL.lang === "ar"; };
        function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : (c === ">" ? "&gt;" : (c === '"' ? "&quot;" : "&#39;"))); }); }   /* quotes too, so a value can never leave an attribute */
    function icon(inner) { return '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">' + inner + "</g></svg>"; }

    /* The pin's 13 tasks, in its order, each with a matching icon */
    var TASKS = [
        ["t1", "ترتيب السرير", "Making the bed", icon('<path d="M8 44V22"/><path d="M8 36h48v8"/><path d="M8 50h48"/><path d="M56 44V30a6 6 0 0 0-6-6H30v12"/><path d="M14 30h12v6H14z"/>')],
        ["t2", "تنظيف الأسنان", "Brushing teeth", icon('<path d="M22 12c-6 0-9 5-8 11 1 8 4 18 6 25 1 4 6 4 7 0l3-12 3 12c1 4 6 4 7 0 2-7 5-17 6-25 1-6-2-11-8-11-4 0-6 2-8 2s-4-2-8-2z"/><path d="M44 6l14 8"/><path d="M52 4l4 2"/>')],
        ["t3", "الاستحمام", "Showering", icon('<path d="M20 26V14a10 10 0 0 1 20 0"/><path d="M12 30h28"/><path d="M14 30c0-6 5-8 14-8s14 2 14 8"/><path d="M20 36v6M28 36v8M36 36v6M44 36v8M24 48v4M40 48v4"/>')],
        ["t4", "ارتداء الملابس", "Getting dressed", icon('<path d="M24 8l-14 8 6 8 6-4v34h20V20l6 4 6-8-14-8a8 8 0 0 1-16 0z"/>')],
        ["t5", "مشط الشعر", "Combing hair", icon('<path d="M14 8h36v10H14z"/><path d="M18 18v10M24 18v14M30 18v10M36 18v14M42 18v10M48 18v14"/><path d="M50 20l6 26a4 4 0 0 1-8 2l-6-24"/>')],
        ["t6", "تناول الإفطار", "Eating breakfast", icon('<path d="M10 30h36a18 14 0 0 1-36 0z"/><path d="M46 32h6a6 6 0 0 1 0 12h-8"/><path d="M20 22c0-4 4-4 4-8M30 22c0-4 4-4 4-8"/>')],
        ["t7", "الذهاب إلى المدرسة", "Going to school", icon('<path d="M8 18h40a4 4 0 0 1 4 4v22H8z"/><path d="M8 44h44"/><path d="M14 26h8v10h-8zM28 26h8v10h-8zM42 26h6v10h-6z"/><circle cx="18" cy="48" r="4"/><circle cx="42" cy="48" r="4"/>')],
        ["t8", "أداء الواجبات", "Doing homework", icon('<path d="M8 16c8-4 16-4 24 0 8-4 16-4 24 0v32c-8-4-16-4-24 0-8-4-16-4-24 0z"/><path d="M32 16v32"/><path d="M44 10l10-4 4 6-10 4z"/>')],
        ["t9", "مذاكرة الدروس", "Studying lessons", icon('<path d="M12 46V14a4 4 0 0 1 4-4h34v32H16a4 4 0 0 0-4 4z"/><path d="M12 46a4 4 0 0 0 4 4h34"/><path d="M20 20h22M20 28h22"/>')],
        ["t10", "مساعدة في المنزل", "Helping at home", icon('<path d="M18 22h28l-4 34H22z"/><path d="M16 22c8-3 24-3 32 0"/><path d="M26 12c0-4 12-4 12 0v6H26z"/><path d="M30 32l8 8M38 32l-8 8"/>')],
        ["t11", "تنظيم الألعاب", "Tidying toys", icon('<path d="M10 34h16v16H10z"/><path d="M30 38h16v16H30z"/><path d="M20 16h16v16H20z"/><circle cx="18" cy="28" r="2"/><circle cx="28" cy="10" r="2"/>')],
        ["t12", "قراءة كتاب", "Reading a book", icon('<path d="M8 14c8-4 16-4 24 0 8-4 16-4 24 0v34c-8-4-16-4-24 0-8-4-16-4-24 0z"/><path d="M32 14v34"/><path d="M14 24c5-1.5 9-1.5 13 0M14 32c5-1.5 9-1.5 13 0M37 24c5-1.5 9-1.5 13 0M37 32c5-1.5 9-1.5 13 0"/>')],
        ["t13", "النوم المبكر", "Sleeping early", icon('<path d="M40 10a18 18 0 1 0 12 30A15 15 0 0 1 40 10z"/><path d="M14 18l4-4M18 22l6-6M10 26h8"/>')]
    ];
    var DAYS = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
    var DAYS_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
    var KEY = "apl.kids.chart";
    function saturday(d) { d = d ? new Date(d) : new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return d; }
    function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
    function todayCol() { return (new Date().getDay() + 1) % 7; }
    function load() {
        var s = null;
        try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
        if (!s || typeof s !== "object") s = { week: "", marks: {}, on: TASKS.map(function (t) { return t[0]; }), stars: 0 };
        if (!Array.isArray(s.on) || !s.on.length) s.on = TASKS.map(function (t) { return t[0]; });
        if (!s.marks || typeof s.marks !== "object") s.marks = {};
        if (!s.less || typeof s.less !== "object") s.less = {};
        if (!isFinite(+s.gradeIx)) s.gradeIx = 5;
        if (!isFinite(+s.stars)) s.stars = 0;
        var wk = iso(saturday());
        if (s.week !== wk) {
            var bank = 0, id;
            for (id in s.marks) { var row = s.marks[id]; if (Array.isArray(row)) row.forEach(function (v) { if (v) bank++; }); }   /* cgn-404: a saved row that is not an array must not throw */
            s.stars += bank; s.marks = {}; s.week = wk;
        }
        return s;
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
    function marks(id) { var m = S.marks[id]; if (!Array.isArray(m)) { m = [0, 0, 0, 0, 0, 0, 0]; S.marks[id] = m; } return m; }
    function dayCount(c) { var n = 0; S.on.forEach(function (id) { if (marks(id)[c]) n++; }); return n; }
    function weekCount() { var n = 0; S.on.forEach(function (id) { marks(id).forEach(function (v) { if (v) n++; }); }); return n; }
    function taskById(id) { for (var i = 0; i < TASKS.length; i++) if (TASKS[i][0] === id) return TASKS[i]; return null; }

    var CSS = ".kd-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".kd-head{padding:28px 56px 8px}.kd-head h1{margin:0;font-size:46px;color:#d9a184}.kd-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".kd-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.kd-body h2{margin:6px 0 10px;font-size:34px}.kd-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".kd-btns{display:flex;margin-top:8px}.kd-btns>*+*{margin-inline-start:28px}.kd-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".kd-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".kd-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".kd-row small{display:block;font-size:22px;opacity:.7}.kd-list{height:100%;overflow:hidden}.kd-ban{margin:6px 0;padding:10px 20px;font-size:24px}.kd-warn{color:#ffd9a8}" +
        ".kd-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".kd-cards{display:flex;flex-wrap:wrap;margin:-7px;align-content:flex-start}" +
        ".kd-card{margin:7px;width:270px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;padding:14px 8px 10px;border-radius:20px;background:rgba(255,255,255,.06);border:4px solid transparent;position:relative}" +
        ".kd-card>*+*{margin-top:4px}" +
        ".kd-card svg{width:64px;height:64px}" +
        ".kd-card .kd-cn{font-size:24px;font-weight:700;text-align:center}" +
        ".kd-card .kd-cs{position:absolute;top:8px;right:10px;inset-inline-end:10px;width:34px;height:34px}" +
        "[dir=\"rtl\"] .kd-card .kd-cs{left:10px;right:auto}" +   /* cgn-324: Chromium 76 has no inset-inline-* */
        ".kd-grid{width:100%;border-collapse:separate;border-spacing:6px}" +
        ".kd-grid th{font-size:22px;color:#d9a184;font-weight:700;padding:2px}" +
        ".kd-grid th.kd-today{color:#fff;background:rgba(177,124,106,.35);border-radius:10px}" +
        ".kd-name{text-align:start;font-size:24px;padding:4px 10px;border-radius:12px;white-space:nowrap;overflow:hidden;max-width:0}" +
        ".kd-name svg{width:30px;height:30px;vertical-align:middle;margin-inline-end:8px}" +
        ".kd-cell{width:104px;height:50px;text-align:center;border-radius:12px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".kd-cell svg{width:32px;height:32px;vertical-align:middle}" +
        ".kd-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .kd-box{background:#241818}" +
        ".kd-grade{display:inline-flex;align-items:center;justify-content:center;margin:0 auto 10px;padding:8px 30px;border-radius:18px;border:4px solid transparent;background:rgba(255,255,255,.08);font-size:32px;font-weight:700;box-sizing:border-box}" +
        ".kd-grade svg{width:26px;height:26px;margin:0 6px}" +
        ".kd-lessc{text-align:center}" +
        ".kd-lesswrap{display:inline-block;position:relative;line-height:0}" +
        ".kd-lesswrap img{display:block;height:590px}" +
        ".kd-lcell{position:absolute;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border:4px solid transparent;border-radius:8px;line-height:1.2}" +
        ".kd-lcell span{font-size:19px;font-weight:700;color:#14586e;max-width:100%;overflow:hidden;line-height:1.15;text-align:center;padding:0 2px}" +
        ".kd-poster{overflow-y:auto;border-radius:12px;line-height:0}.kd-poster img{display:block;width:100%}" +
        /* v8.9.133: the kids section - every site is a frosted gold tile, one tile per site */
        ".kd-box.kd-box--sites{background:linear-gradient(165deg,rgba(66,52,34,.76),rgba(22,17,12,.9));border-color:#e8b64c;-webkit-backdrop-filter:blur(40px) saturate(1.45);backdrop-filter:blur(40px) saturate(1.45)}" +
        ".kd-box--sites .kd-head h1{color:#ffd36b}.kd-box--sites .kd-head p{opacity:.9}" +
        "body.perf .kd-box.kd-box--sites,body.no-wblur .kd-box.kd-box--sites{background:#1b140e}" +
        ".kd-sites{display:flex;flex-wrap:wrap;height:100%;align-content:flex-start;margin:-9px}" +
        ".kd-site{width:calc(33.333% - 18px);height:calc(33.333% - 18px);margin:9px;box-sizing:border-box;display:flex;align-items:center;padding:8px 18px;border-radius:22px;background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.05));border:3px solid rgba(232,182,76,.4);overflow:hidden}" +
        ".kd-site .kd-med{flex:0 0 auto;width:84px;height:84px;margin-inline-end:16px;position:relative;display:flex;align-items:center;justify-content:center}" +
        ".kd-site .kd-med>svg{position:absolute;left:0;top:0;width:84px;height:84px}" +
        ".kd-site .kd-med .kd-gl{position:static;width:44px;height:44px}" +
        ".kd-site .kd-stx{min-width:0;display:block}" +
        ".kd-site .kd-stx b{display:block;font-size:31px;line-height:1.22;color:#ffe3a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".kd-site .kd-stx i{display:block;font-style:normal;font-size:28px;line-height:1.22;opacity:.82;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".kd-box .kd-site.is-focused{background:linear-gradient(160deg,rgba(232,182,76,.32),rgba(232,182,76,.13))!important;border-color:#ffd36b!important;box-shadow:0 0 0 3px rgba(255,211,107,.45),0 14px 34px rgba(0,0,0,.5)}" +
        ".kd-sites .kd-site.is-focused .kd-stx b{color:#fff}" +
        "@media (max-width:1500px){.kd-site{padding:4px 14px}.kd-site .kd-med{display:none}.kd-site .kd-stx b{font-size:29px}.kd-site .kd-stx i{font-size:26px}}";
    var STAR_OFF = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l4.6 9.8 10.4 1.2-7.7 7.2 2 10.4L20 27.5l-9.3 5.1 2-10.4-7.7-7.2 10.4-1.2z" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    var STAR_ON = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l4.6 9.8 10.4 1.2-7.7 7.2 2 10.4L20 27.5l-9.3 5.1 2-10.4-7.7-7.2 10.4-1.2z" fill="#ffd36b" stroke="#ffd36b" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    var box, headT, headS, body, foot, handler, st, S;

    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f]; if (e && e.scrollIntoView) e.scrollIntoView({ block: "nearest" });
    }
    function foot0(t) { foot.textContent = t; }
    function buttons(list) { var bar = el("div", "kd-btns"); list.forEach(function (t) { var b = el("div", "kd-btn", esc(t)); st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }
    function statsLine() { var tc = todayCol(); return T("نجوم اليوم: ", "Today's stars: ") + dg(dayCount(tc)) + " / " + dg(S.on.length) + T(" · هذا الأسبوع: ", " · This week: ") + dg(weekCount()) + T(" · المجموع الكلي: ", " · All time: ") + dg(S.stars + weekCount()); }

    /* ---------- screens ---------- */
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "kd-list"); list.style.height = "80%"; body.appendChild(list);
        [["kids", "مهام الطفل اليومية", "The child's daily tasks", "صور المهام في جدول، ونجمة عن كل مهمة تتم اليوم", "Activity pictures in a grid, a star for each one done today"],
         ["week", "جدول الأسبوع", "The week's chart", "المهام وأيام الأسبوع من السبت إلى الجمعة بالنجوم", "Tasks and the week Saturday to Friday, with stars"],
         ["lessons", "جدول الحصص", "The lessons timetable", "صورة جدول الحصص وعليها تسجيل مادة كل حصة واسم الصف", "The timetable picture with each lesson and the grade recorded on it"],
         ["poster", "صورة جدول المهام", "The tasks chart picture", "الصورة الأصلية كاملة لجدول المهام اليومية", "The full original daily-tasks chart picture"],
         ["sites", "قسم أطفال: مواقع تفتح في متصفح التلفزيون", "Kids section: websites that open in the TV browser", "تسع بلاطات لمواقع عربية للأطفال: قرآن وقصص وألعاب وتعلّم. كل بلاطة تفتح موقعها في متصفح التلفزيون ويتحكم فيه الريموت", "Nine tiles for Arabic kids websites: Quran, stories, games and learning. Each tile opens its site in the TV browser, where the remote drives it"],
         ["retire", "حاسبة التقاعد", "Retirement calculator", "خطط مدخرات تقاعدك: المتوقع والمطلوب والفائض والادخار الشهري الإضافي", "Plan retirement savings: projected, needed, surplus and the extra monthly saving"],
         ["drip", "حاسبة إعادة استثمار الأرباح", "DRIP returns calculator", "نمو استثمار في سهم مع أو بدون إعادة استثمار التوزيعات، ومقارنة بالسوق", "A stock investment's growth with or without reinvested dividends, and a market comparison"],
         ["hijri", "التقويم الهجري", "Hijri calendar", "شهر هجري كامل بالمناسبات والأيام البيض وما يقابله بالميلادي", "A full Hijri month with the occasions, the White Days and the Gregorian dates"],
         ["about", "عن أخرى", "About Other", "ما في هذه النافذة ومصدر الفكرة", "What this window holds and where the idea came from"]].forEach(function (t) {
            var r = el("div", "kd-row", "<div>" + esc(T(t[1], t[2])) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r);
        });
        moreCue(list);
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    /* ---------- v8.9.133: the kids section - the sites as tiles ---------- */
    /* Eight-pointed star: the section's gold mark (no cross, no four-point diamond anywhere) */
    var STAR8 = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 L36.4 21.4 L51.1 12.9 L42.6 27.6 L59 32 L42.6 36.4 L51.1 51.1 L36.4 42.6 L32 59 L27.6 42.6 L12.9 51.1 L21.4 36.4 L5 32 L21.4 27.6 L12.9 12.9 L27.6 21.4 Z" fill="none" stroke="rgba(232,182,76,.72)" stroke-width="2.2" stroke-linejoin="round"/><circle cx="32" cy="32" r="3.2" fill="rgba(255,211,107,.85)"/></svg>';
    function gl(inner) { return '<svg class="kd-gl" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffe3a6" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + inner + "</g></svg>"; }
    var SITE_GLYPH = {
        site_q:  gl('<path d="M8 14c8-4 16-4 24 0 8-4 16-4 24 0v34c-8-4-16-4-24 0-8-4-16-4-24 0z"/><path d="M32 14v34"/>'),
        site_g:  gl('<path d="M10 13h44v27H27L13 52V40h-3z"/><circle cx="22" cy="27" r="2.6" fill="#ffe3a6"/><circle cx="32" cy="27" r="2.6" fill="#ffe3a6"/><circle cx="42" cy="27" r="2.6" fill="#ffe3a6"/>'),
        site_d:  gl('<circle cx="32" cy="32" r="22"/><path d="M26 21l17 11-17 11z"/>'),
        site_dp: gl('<path d="M14 50l4-14 24-24 10 10-24 24z"/><path d="M38 16l10 10"/><path d="M18 36l10 10"/>'),
        site_a:  gl('<circle cx="22" cy="22" r="4"/><circle cx="42" cy="22" r="4"/><circle cx="22" cy="42" r="4"/><circle cx="42" cy="42" r="4"/>'),
        site_k:  gl('<path d="M32 7c9 8 13 19 13 30l-13 9-13-9c0-11 4-22 13-30z"/><circle cx="32" cy="26" r="5"/><path d="M20 39l-7 9 10-3M44 39l7 9-10-3"/>'),
        site_af: gl('<path d="M32 11c12 0 21 8 21 18 0 7-6 9-11 9h-5c-4 0-6 3-5 7 1 5-2 9-7 9-9 0-14-9-14-20S20 11 32 11z"/><circle cx="24" cy="26" r="2.6" fill="#ffe3a6"/><circle cx="36" cy="22" r="2.6" fill="#ffe3a6"/><circle cx="41" cy="33" r="2.6" fill="#ffe3a6"/>'),
        site_am: gl('<path d="M13 18h9v30h-9zM26 18h9v30h-9zM39 18h10v30H39z"/><path d="M9 50h46"/>'),
        site_bk: gl('<rect x="12" y="12" width="40" height="40" rx="11"/><path d="M32 21l3.6 7.6 8.4 1-6.2 5.8 1.6 8.4L32 39.8l-7.4 4 1.6-8.4L20 29.6l8.4-1z"/>')
    };
    function drawSites() {
        var wrap = el("div", "kd-sites"); body.appendChild(wrap);
        Object.keys(SITES).forEach(function (k) {
            var s = SITES[k];
            var t = el("div", "kd-site", '<span class="kd-med">' + STAR8 + (SITE_GLYPH[k] || "") + '</span><span class="kd-stx"><b>' + esc(T(s.ar, s.en)) + '</b><i>' + esc(T(s.d0, s.d1)) + '</i></span>');
            t.setAttribute("data-s", k); st.items.push(t); wrap.appendChild(t);
        });
        foot0(T("▲▼◀▶ للتنقل · OK يفتح الموقع في متصفح التلفزيون · رجوع", "▲▼◀▶ move · OK opens the site in the TV browser · Back"));
    }

    /* Today: the activities as picture cards in a grid */
    var COLS = 4;
    function drawToday() {
        var tc = todayCol();
        body.appendChild(el("h2", "", esc(T("مهام اليوم - ", "Today's tasks - ") + T(DAYS[tc], DAYS_EN[tc]))));
        var cards = el("div", "kd-cards"); body.appendChild(cards);
        S.on.forEach(function (id) {
            var t = taskById(id); if (!t) return;
            var cd = el("div", "kd-card", '<span class="kd-cs">' + (marks(id)[tc] ? STAR_ON : STAR_OFF) + "</span>" + t[3] + '<span class="kd-cn">' + esc(T(t[1], t[2])) + "</span>");
            cd.setAttribute("data-k", id); st.items.push(cd); cards.appendChild(cd);
        });
        var wrap = el("div", "kd-ban"); wrap.textContent = statsLine(); body.appendChild(wrap);
        buttons([T("جدول الأسبوع", "Week chart"), T("القائمة", "Menu")]);
        st.resBtn = ["week", "menu"]; st.nCards = S.on.length;
        foot0(T("▲▼◀▶ للتنقل · OK نجمة أو شطبها · رجوع", "▲▼◀▶ move · OK star or unstar · Back"));
    }
    function toggleToday() {
        if (st.f >= st.nCards) return;
        var id = S.on[st.f], m = marks(id), tc = todayCol();
        m[tc] = m[tc] ? 0 : 1; save();
        var cd = st.items[st.f]; if (cd) { var s = cd.querySelector(".kd-cs"); if (s) s.innerHTML = m[tc] ? STAR_ON : STAR_OFF; }
        var ban = body.querySelector(".kd-ban"); if (ban) ban.textContent = statsLine();
    }
    /* Lessons: the school-timetable pin itself, with each lesson recorded on its cell
       and an editable grade title. Grid lines measured on the 1200x675 image. */
    var SUBJECTS = [["مسح","Clear"],["قرآن","Quran"],["لغة عربية","Arabic"],["لغة إنجليزية","English"],["رياضيات","Math"],["علوم","Science"],["دراسات","Social studies"],["تربية دينية","Religion"],["حاسب","Computing"],["تربية رياضية","PE"],["تربية فنية","Art"],["مهارات","Skills"],["نشاط","Activity"],["مراجعة","Revision"],["فسحة","Break"]];
    var GRADES = [["رياض أطفال","Kindergarten"],["الصف الأول الابتدائي","1st primary"],["الصف الثاني الابتدائي","2nd primary"],["الصف الثالث الابتدائي","3rd primary"],["الصف الرابع الابتدائي","4th primary"],["الصف الخامس الابتدائي","5th primary"],["الصف السادس الابتدائي","6th primary"],["الصف الأول الإعدادي","1st prep"],["الصف الثاني الإعدادي","2nd prep"],["الصف الثالث الإعدادي","3rd prep"]];
    var COLX = [160.8, 283.5, 403.5, 520, 637.5, 754.5, 868.5, 992.5];
    var ROWY = [287, 350.5, 413, 476, 537.5, 605];
    function assetsBase() { return global.APL_ASSETS || "assets/"; }
    function drawLessons() {
        var g = GRADES[S.gradeIx] || GRADES[5];
        st.gradeEl = el("div", "kd-grade", "<span>" + esc(T(g[0], g[1])) + "</span>" + icon('<path d="M14 44l4-12L44 6a5.7 5.7 0 0 1 8 8L26 40z"/><path d="M40 10l8 8"/>'));
        var center = el("div", "kd-lessc"); body.appendChild(center);
        center.appendChild(st.gradeEl); var br = el("div"); center.appendChild(br);
        var wrap = el("div", "kd-lesswrap");
        var img = el("img"); img.src = assetsBase() + "kids-lessons.jpg"; img.alt = ""; wrap.appendChild(img);
        st.cells = [];
        for (var d = 0; d < 5; d++) for (var p = 0; p < 7; p++) {
            var cd = el("div", "kd-lcell");
            cd.style.left = (COLX[6 - p] / 12) + "%"; cd.style.width = ((COLX[7 - p] - COLX[6 - p]) / 12) + "%";
            cd.style.top = (ROWY[d] / 6.75) + "%"; cd.style.height = ((ROWY[d + 1] - ROWY[d]) / 6.75) + "%";
            var lb = S.less[d + "-" + p]; if (lb) cd.appendChild(el("span", "", esc(lb)));
            wrap.appendChild(cd); st.cells.push(cd);
        }
        center.appendChild(wrap);
        buttons([T("القائمة", "Menu")]); st.resBtn = ["menu"];
        foot0(T("▲▼◀▶ للتنقل · OK تسجيل الحصة أو تعديل الصف · رجوع", "▲▼◀▶ move · OK record the lesson or edit the grade · Back"));
        lessFocus();
    }
    function lessFocus() {
        if (st.gradeEl) st.gradeEl.classList.toggle("is-focused", st.ld === -1 && !st.onBtns);
        st.cells.forEach(function (c) { c.classList.remove("is-focused"); });
        if (st.ld >= 0 && !st.onBtns) { var cd = st.cells[st.ld * 7 + st.lp]; if (cd) cd.classList.add("is-focused"); }
    }
    /* Subject / grade picker: a list, OK records it on the cell (or the title) */
    function drawPick() {
        var gm = st.pick === "grade";
        var opts = gm ? GRADES : SUBJECTS;
        body.appendChild(el("h2", "", esc(gm ? T("اختيار الصف", "Choose the grade") : T("تسجيل الحصة", "Record the lesson"))));
        var list = el("div", "kd-list"); list.style.height = "72%"; body.appendChild(list);
        opts.forEach(function (o, i) {
            var r = el("div", "kd-row", "<div>" + esc(T(o[0], o[1])) + "</div>");
            r.setAttribute("data-i", String(i)); st.items.push(r); list.appendChild(r);
        });
        foot0(T("▲▼ للتنقل · OK اختيار · رجوع إلغاء", "▲▼ move · OK choose · Back cancel"));
    }
    function pickChoose() {
        var i = st.f;
        if (st.pick === "grade") S.gradeIx = i;
        else if (i === 0) delete S.less[st.ld + "-" + st.lp];
        else S.less[st.ld + "-" + st.lp] = SUBJECTS[i][0];
        save();
        st.f0 = 0; show("lessons");
    }
    /* Poster: the full tasks pin picture, scrollable */
    function drawPoster() {
        var d = el("div", "kd-poster"); d.style.height = "82%";
        var img = el("img"); img.src = assetsBase() + "kids-tasks.jpg"; img.alt = "";
        d.appendChild(img); body.appendChild(d); st.txtEl = d; moreCue(d);
        buttons([T("القائمة", "Menu")]); st.resBtn = ["menu"];
        foot0(T("▲▼ لتمرير الصورة · رجوع", "▲▼ scroll the picture · Back"));
    }
    /* Week: the pin's table - tasks down, Saturday to Friday across, stars in the cells */
    function drawWeek() {
        var tc = todayCol(), tbl = el("table", "kd-grid"), hr = el("tr");
        hr.appendChild(el("th", "", esc(T("المهمة", "Task"))));
        for (var c = 0; c < 7; c++) hr.appendChild(el("th", c === tc ? "kd-today" : "", esc(T(DAYS[c], DAYS_EN[c]))));
        tbl.appendChild(hr);
        st.cells = [];
        S.on.forEach(function (id) {
            var t = taskById(id); if (!t) return;
            var tr = el("tr"), nm = el("td", "kd-name", t[3] + esc(T(t[1], t[2]))); tr.appendChild(nm);
            for (var c2 = 0; c2 < 7; c2++) {
                var td = el("td", "kd-cell", marks(id)[c2] ? STAR_ON : STAR_OFF);
                td.setAttribute("data-t", id); td.setAttribute("data-c", String(c2));
                tr.appendChild(td); st.cells.push(td);
            }
            tbl.appendChild(tr);
        });
        body.appendChild(tbl);
        var wrap = el("div", "kd-ban"); wrap.textContent = statsLine(); body.appendChild(wrap);
        buttons([T("تفعيل المهام وإيقافها", "Enable or disable tasks"), T("مسح الأسبوع", "Clear the week"), T("القائمة", "Menu")]);
        st.resBtn = ["tasks", "clear", "menu"];
        foot0(T("▲▼◀▶ للتنقل · OK نجمة أو شطبها · رجوع", "▲▼◀▶ move · OK star or unstar · Back"));
        gridFocus(Math.min(st.gr || 0, S.on.length - 1), tc);
    }
    function gridFocus(r, c) {
        var rows = S.on.length; if (!rows) return;
        r = Math.max(0, Math.min(rows - 1, r)); c = Math.max(0, Math.min(6, c));
        st.gr = r; st.gc = c;
        st.cells.forEach(function (td) { td.classList.remove("is-focused"); });
        var td = st.cells[r * 7 + c]; if (td) { td.classList.add("is-focused"); td.scrollIntoView && td.scrollIntoView({ block: "nearest" }); }
    }
    function toggleCell() {
        var id = S.on[st.gr], m = marks(id), c = st.gc;
        m[c] = m[c] ? 0 : 1; save();
        var td = st.cells[st.gr * 7 + c]; if (td) td.innerHTML = m[c] ? STAR_ON : STAR_OFF;
        var ban = body.querySelector(".kd-ban"); if (ban) ban.textContent = statsLine();
    }
    function drawTasks() {
        body.appendChild(el("h2", "", esc(T("المهام المعروضة", "The tasks shown"))));
        var list = el("div", "kd-list"); list.style.height = "62%"; body.appendChild(list);
        TASKS.forEach(function (t) {
            var on = S.on.indexOf(t[0]) >= 0;
            var r = el("div", "kd-row", "<div>" + esc(T(t[1], t[2])) + "</div><div>" + (on ? "✓" : "—") + "</div>");
            r.setAttribute("data-k", t[0]); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "kd-ban", esc(T("OK يفعّل المهمة أو يخفيها. النجوم المحفوظة لا تُحذف.", "OK enables a task or hides it. Saved stars are not deleted."))));
        buttons([T("مهام اليوم", "Today's tasks"), T("القائمة", "Menu")]); st.resBtn = ["grid", "menu"];
        foot0(T("▲▼ للتنقل · OK تفعيل أو إيقاف · رجوع", "▲▼ move · OK enable or disable · Back"));
    }
    function drawAbout() {
        var h = '<div class="kd-ban">' + esc(T("«أخرى» نافذة تجمع أدوات صغيرة إضافية. أولها متابعة أنشطة الطفل المنزلية: شاشة اليوم تعرض المهام صوراً في جدول وتُعطى نجمة عن كل مهمة تتم، وشاشة الأسبوع تعرض الجدول من السبت إلى الجمعة، ومع بداية أسبوع جديد (السبت) يبدأ الجدول من جديد وتُحفظ النجوم السابقة في المجموع الكلي. كل شيء يُحفظ على هذا الجهاز فقط.", "Other collects small extra tools. First is the child's home-activities tracker: the Today screen shows the tasks as pictures in a grid with a star for each one done, the Week screen shows the chart Saturday to Friday, and when a new week starts (Saturday) the chart starts fresh and the earned stars roll into the all-time total. Everything is kept on this device only.")) + "</div>";
        h += '<div class="kd-ban">' + esc(T("مصدر الفكرة: صورة «جدول المهام اليومية» التي أرسلها المستخدم من أحد مواقع مشاركة الصور. أخذنا بنيتها ومهامها الثلاثة عشر نفسها، ورسمنا أيقونات مشابهة بأسلوب التطبيق لأن صورها الأصلية لا تصلح للتضمين وخط التلفزيون بلا إيموجي.", "Idea source: the Daily Tasks Chart image the user sent from a picture-sharing site. We took its structure and its same thirteen tasks, and drew matching icons in the app's style, since its original clip-art cannot be embedded and the TV font has no emoji.")) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن أخرى", "About Other"))));
        var d = el("div", "kd-txt", h); d.style.height = "66%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        st.kind = kind; st.items = []; st.txtEl = null; st.resBtn = null; st.cells = null; st.onBtns = false; body.innerHTML = "";
        /* v8.9.133: the kids section wears the gold frosted glass; the tracker screens keep their brown panel */
        if (box) box.classList.toggle("kd-box--sites", kind === "sites");
        headT.textContent = kind === "sites" ? T("قسم أطفال", "Kids section") : T("أخرى", "Other");
        headS.textContent = kind === "sites"
            ? T("مواقع عربية للأطفال تفتح في متصفح التلفزيون · الريموت يتحرك فيها كمؤشر، وزر Home يرجعك إلى المشغّل", "Arabic kids websites that open in the TV browser · the remote moves a pointer there, and Home brings you back to the launcher")
            : T("متابعة أنشطة الطفل بالنجوم وجدول الحصص بالصور · يُحفظ على الجهاز", "The child's star chart and the lessons timetable on the pin pictures · kept on the device");
        if (kind === "sites") drawSites(); else if (kind === "menu") drawMenu(); else if (kind === "grid") drawToday(); else if (kind === "week") drawWeek(); else if (kind === "tasks") drawTasks(); else if (kind === "lessons") drawLessons(); else if (kind === "subject") drawPick(); else if (kind === "poster") drawPoster(); else if (kind === "about") drawAbout();
        setFocus(f0 !== undefined ? f0 : (st.f0 || 0));
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var _now = Date.now();
        if (e.repeat && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close(); else if (kind === "subject") show("lessons"); else show("menu");
            return;
        }
        if (kind === "menu") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { var t = it[f].getAttribute("data-t"); if (SITES[t]) openKidsSite(t); else if (t === "retire") openRetire(); else if (t === "drip") openDrip(); else if (t === "hijri") openHijri(); else show(t === "kids" ? "grid" : t); }
        } else if (kind === "sites") {
            /* the tiles sit three across; the remote walks them like the Home Screen grid */
            var ns = it.length, SCOL = 3;
            if (c === K.DOWN) setFocus(f + SCOL < ns ? f + SCOL : f);
            else if (c === K.UP) setFocus(f - SCOL >= 0 ? f - SCOL : f);
            else if (c === K.LEFT || c === K.RIGHT) setFocus(f + ((c === K.RIGHT) !== ar() ? 1 : -1));
            else if (c === K.ENTER) { var sk = it[f] && it[f].getAttribute("data-s"); if (sk && SITES[sk]) openKidsSite(sk); }
        } else if (kind === "grid") {
            var nc = st.nCards, nb = it.length - nc;
            if (c === K.DOWN) setFocus(f + COLS > nc - 1 ? Math.min(f + COLS, it.length - 1) : f + COLS);
            else if (c === K.UP) setFocus(f - COLS >= 0 ? f - COLS : f);
            else if (c === K.LEFT || c === K.RIGHT) setFocus(f + ((c === K.RIGHT) !== ar() ? 1 : -1));
            else if (c === K.ENTER) {
                if (f < nc) toggleToday();
                else { var a = st.resBtn[f - nc]; show(a === "week" ? "week" : "menu"); }
            }
        } else if (kind === "week") {
            if (c === K.DOWN) { if (st.onBtns) setFocus(f + 1); else if (st.gr < S.on.length - 1) gridFocus(st.gr + 1, st.gc); else { st.onBtns = true; st.cells.forEach(function (x) { x.classList.remove("is-focused"); }); setFocus(0); } }
            else if (c === K.UP) { if (st.onBtns) { if (f > 0) setFocus(f - 1); else { st.onBtns = false; gridFocus(S.on.length - 1, st.gc); } } else gridFocus(st.gr - 1, st.gc); }
            else if (c === K.LEFT || c === K.RIGHT) {
                if (st.onBtns) setFocus(f + ((c === K.RIGHT) !== ar() ? 1 : -1));
                else gridFocus(st.gr, st.gc + ((c === K.RIGHT) !== ar() ? 1 : -1));
            }
            else if (c === K.ENTER) {
                if (st.onBtns) { var a2 = st.resBtn[f]; if (a2 === "menu") show("menu"); else if (a2 === "tasks") show("tasks"); else if (a2 === "clear") { S.marks = {}; save(); show("week"); } }
                else toggleCell();
            }
        } else if (kind === "tasks") {
            var nb2 = it.length - 2;
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                if (f < nb2) {
                    var id = it[f].getAttribute("data-k"), ix = S.on.indexOf(id);
                    if (ix >= 0) { if (S.on.length > 1) S.on.splice(ix, 1); } else S.on.push(id);
                    S.on.sort(function (x, y) { var ix2 = 0, iy = 0; TASKS.forEach(function (t2, i2) { if (t2[0] === x) ix2 = i2; if (t2[0] === y) iy = i2; }); return ix2 - iy; });
                    save(); var keep = f; show("tasks"); setFocus(keep);
                } else { var a3 = st.resBtn[f - nb2]; show(a3 === "grid" ? "grid" : "menu"); }
            }
        } else if (kind === "lessons") {
            if (c === K.DOWN) { if (st.onBtns) setFocus(f + 1); else if (st.ld < 4) { st.ld++; lessFocus(); } else { st.onBtns = true; lessFocus(); setFocus(0); } }
            else if (c === K.UP) { if (st.onBtns) { if (f > 0) setFocus(f - 1); else { st.onBtns = false; lessFocus(); } } else { st.ld = Math.max(-1, st.ld - 1); lessFocus(); } }
            else if (c === K.LEFT || c === K.RIGHT) {
                var dl = (c === K.RIGHT) !== ar() ? 1 : -1;
                if (st.onBtns) setFocus(f + dl); else if (st.ld >= 0) { st.lp = Math.max(0, Math.min(6, st.lp + dl)); lessFocus(); }
            }
            else if (c === K.ENTER) {
                if (st.onBtns) show("menu");
                else { st.pick = st.ld === -1 ? "grade" : "subj"; show("subject"); }
            }
        } else if (kind === "subject") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) pickChoose();
        } else if (kind === "poster") {
            if (c === K.DOWN && f === 0 && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 180; return; }
            if (c === K.UP && f === 0 && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 180; return; }
            if (c === K.ENTER) show("menu");
        } else if (kind === "about") {
            if (c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
            if (c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
            if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1);
            else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
            else if (c === K.ENTER) { var act = st.resBtn[f]; if (act === "menu") show("menu"); else close(); }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    /* Retirement calculator,
       lazy-loaded engine then window like the mawareeth window. */
    var lazyFail = function () { if (APL.toast) APL.toast(APL.lang === "ar" ? "\u062A\u0639\u0630\u0651\u0631 \u0641\u062A\u062D \u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062D\u0629" : "Couldn't open this page", true); };   /* v8.9.97: a failed lazy load used to be a dead tap */
    /* v8.9.110: two free kids websites open in the TV's own browser (APL.openUrl: org.tizen.browser, then the system's choice). They are not bundled and the launcher is left,
       because both sites answer Tab only and a cross-origin frame hides the remote's keys from us. No internet or no browser: a clear message, never a blank screen. */
    var SITES = {
        /* v8.9.133: the three sites the user asked for come first in the section (checked in a browser at 1920x1080: they load, RTL Arabic, no ads, Tab and Enter work) */
        site_af: { u: "https://atfal.net/", ar: "أطفال٠نت", en: "Atfal.net", d0: "تعلّم والعب ولوّن", d1: "Learn, play and colour" },
        site_am: { u: "https://library.almsid.com/", ar: "مكتبة المسيد", en: "Almasid Library", d0: "دروس وألعاب تعليمية", d1: "Lessons and learning games" },
        site_bk: { u: "https://bakiifmedia.com/ar/kids", ar: "بقيق كيدز", en: "Bakiif Kids", d0: "ألعاب إسلامية بلا إعلانات", d1: "Islamic games, no ads" },
        site_q:  { u: "https://www.qurrah.me/", ar: "قُرّة", en: "Qurrah", d0: "حفظ القرآن للأطفال", d1: "Quran memorization for kids" },
        site_g:  { u: "https://salehgnutux.github.io/GT-SARARIM/web/", ar: "GT-SARARIM", en: "GT-SARARIM", d0: "قصص واختبارات للأطفال", d1: "Stories and quizzes for kids" },
        /* v1.0: Dani Kids and Abkoor send no framing headers; Arab Fingers sends X-Frame-Options: DENY and CSP frame-ancestors none. */
        site_d:  { u: "https://kidsdani.com/play/?lang=ar", ar: "داني كيدز", en: "Dani Kids", d0: "ألعاب وأنشطة", d1: "Games and activities" },
        site_dp: { u: "https://kidsdani.com/ar/practice/", ar: "داني كيدز: تدريب", en: "Dani Kids: practice", d0: "تمارين وحلول", d1: "Practice exercises" },
        site_a:  { u: "https://www.arabfingers.site/ar/games", ar: "أصابع عربية", en: "Arab Fingers", d0: "ألعاب عربية", d1: "Arabic games" },
        site_k:  { u: "https://abkoor.com/mini-games", ar: "أبكور", en: "Abkoor", d0: "ألعاب صغيرة", d1: "Mini games" }
    };
    function openKidsSite(k) {
        function say(m) { try { if (APL.toast) APL.toast(m); } catch (e) {} }
        var s = SITES[k]; if (!s) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) { say(T("لا يوجد اتصال بالإنترنت. تأكد من الشبكة ثم حاول مرة أخرى.", "No internet connection. Check the network and try again.")); return; }
        if (!APL.openUrl) { say(T("تعذّر فتح متصفح التلفزيون.", "The TV browser could not be opened.")); return; }
        say(T("جارٍ فتح متصفح التلفزيون… للعودة اضغط زر الرئيسية ثم اختر المشغّل.", "Opening the TV browser… to come back, press Home and choose the launcher."));
        APL.openUrl(s.u).catch(function () { say(T("تعذّر فتح متصفح التلفزيون على هذا الجهاز.", "The TV browser could not be opened on this TV.")); });
    }
    function openRetire() {
        /* the retirement window opens on top; suspend this window's keys until it closes */
        function go() {
            var back = function () { if (box) document.addEventListener("keydown", handler, true); };
            if (box) document.removeEventListener("keydown", handler, true);
            try { APL.retire.open(back); } catch (eR) { back(); }
        }
        if (APL.retire) { go(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/retire-engine.js", function (ok) {
            if (!ok) { lazyFail(); return; }
            APL.lazyLoad("js/retire.js", function (ok2) { if (ok2 && APL.retire) go(); else lazyFail(); });
        });
    }
    /* DRIP returns calculator,
       lazy-loaded engine then window, keys suspended while it is open - same pattern as the retirement one. */
    function openDrip() {
        function go() {
            var back = function () { if (box) document.addEventListener("keydown", handler, true); };
            if (box) document.removeEventListener("keydown", handler, true);
            try { APL.drip.open(back); } catch (eD) { back(); }
        }
        if (APL.drip) { go(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/drip-engine.js", function (ok) {
            if (!ok) { lazyFail(); return; }
            APL.lazyLoad("js/drip.js", function (ok2) { if (ok2 && APL.drip) go(); else lazyFail(); });
        });
    }
    /* v8.9.97: the monthly Hijri calendar, lazy-loaded; keys suspended while it is open, same pattern as the DRIP window */
    function openHijri() {
        function go() {
            var back = function () { if (box) document.addEventListener("keydown", handler, true); };
            if (box) document.removeEventListener("keydown", handler, true);
            try { APL.hijrical.open(back); } catch (eH) { back(); }
        }
        if (APL.hijrical) { go(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/hijrical.js", function (ok) { if (ok && APL.hijrical) go(); else lazyFail(); });
    }
    function open(done) {
        ensureCss(); if (box) close();
        S = load(); save();
        st = { kind: "menu", items: [], f: 0, gr: 0, gc: todayCol(), onBtns: false, ld: 0, lp: 0, pick: "subj", done: done };
        box = el("div", "kd-box apl-gbox"); var head = el("div", "kd-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "kd-body"); foot = el("div", "kd-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) {
            var t = ev.target, host = t.closest ? (t.closest(".kd-row") || t.closest(".kd-btn") || t.closest(".kd-card")) : t, i = st.items.indexOf(host);
            if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); }
            else if (st.kind === "week") {
                var cell = t.closest ? t.closest(".kd-cell") : null, ix = cell ? st.cells.indexOf(cell) : -1;
                if (ix >= 0) { st.onBtns = false; gridFocus(Math.floor(ix / 7), ix % 7); toggleCell(); }
            }
        });
        show("menu");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    function ensureCss() { if (document.getElementById("kd-css")) return; var s = el("style"); s.id = "kd-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    /* v8.9.133: the Home Screen tile "أطفال" lands straight on the sites screen */
    APL.kids = { open: open, close: close, site: openKidsSite, openSites: function () { open(); show("sites"); } };
})(window);
