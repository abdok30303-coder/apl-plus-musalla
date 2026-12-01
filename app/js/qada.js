/* qada.js - two windows for the Prayer and Quran page (lazy-loaded): "Qada and kaffara" (missed-prayer counter and plan, fasting qada / fidya / kaffara
   calculator, guides, About) and "Prayer tracking" (a 40-day table of the five prayers, with a completion certificate, About).
   Remote only: arrows, OK, Back, digits; ChannelUp/Down (427/428) = Skip on questions, previous/next week in the table.
   Everything is kept on this device only (localStorage). Arabic / English follow APL.lang. Guidance only, not a fatwa; not reviewed by a scholar.
   Both windows use the shared frosted-glass window class apl-gbox. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var ar = function () { return APL.lang !== "en"; };
    function T(a, e) { return ar() ? a : e; }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }
    function grp(t) { var a = String(t), o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o; }
    function num(x) { return dg(grp(String(Math.round(x)))); }
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { var s = JSON.stringify(v); global.localStorage.setItem(k, s); return global.localStorage.getItem(k) === s; } catch (e) { return false; } }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function ymd(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function parseYmd(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
    function dayDiff(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000); }
    function addDays(d, n) { var r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; }

    var QKEY = "apl.qada.state";
    var PN = [["الفجر", "Fajr"], ["الظهر", "Dhuhr"], ["العصر", "Asr"], ["المغرب", "Maghrib"], ["العشاء", "Isha"]];
    var DAYS = 40, WEEK = 7, TOTAL = DAYS * 5;

    /* ---------- texts: the user's notes would go in these arrays (structure ready, empty for now) ---------- */
    var NOTES_QADA = [], NOTES_TRACK = [];   /* [[ar title, en title, [lines in his words]]], shown first on the About page when filled */

    /* [ar title, en title, ar body, en body, scholars differ?] */
    var RULES = [
        ["وجوب قضاء الصلاة الفائتة", "Making up a missed prayer",
            "الصلاة الفائتة دين يُقضى، وتُصلّى متى تذكّرها المسلم أو قدر عليها، ولا يُؤخَّر القضاء بلا سبب. وما فات بعذر كالنوم أو النسيان يُقضى عند التذكر ولا إثم فيه. وما تُرك عمداً فعلى صاحبه التوبة الصادقة مع القضاء عند جمهور العلماء.",
            "A missed prayer is a debt to be made up, prayed as soon as you remember or are able to, and not delayed without a reason. One missed through sleep or forgetting is prayed when remembered, without sin. One left on purpose needs sincere repentance as well as making it up, according to most scholars.", false],
        ["من ترك الصلاة عمداً", "Leaving prayers on purpose",
            "الجمهور على أن من ترك صلوات عمداً يتوب ويقضيها. وذهب بعض العلماء إلى أن المتعمد لا يقضي لأن القضاء لا يصح بلا عذر، ويكثر من النوافل والاستغفار. والأخذ بقول الجمهور أحوط ومعه الراحة والاطمئنان.",
            "Most scholars say whoever left prayers on purpose repents and makes them up. A minority say a deliberate omission cannot be made up and one should repent and pray many voluntary prayers instead. Following the majority is the safer course.", true],
        ["كيف أقدّر عددها؟", "Estimating the number",
            "ابدأ العدّ من البلوغ أو من تاريخ التوقف عن الصلاة. فإن شككت في عدد الأيام فخذ بما يغلب على ظنك، والأحوط الزيادة قليلاً حتى تطمئن. ولا يلزم تحديد يوم كل صلاة بعينه، بل تنوي أول صلاة فاتتك أو ما عليك من الظهر أو العصر مثلاً.",
            "Start counting from puberty, or from the date you stopped praying. If you are unsure of the number of days, take what you think most likely; adding a little extra is the safer way to be at ease. You do not need to remember the exact day of each prayer: just intend the Dhuhr (or Asr, and so on) you owe.", true],
        ["الترتيب بين الصلوات", "Order between prayers",
            "إذا كثرت الفوائت فلا يشترط الترتيب بينها عند كثير من العلماء، ويُصلّي الإنسان ما يقدر عليه. وللحنفية والحنابلة والمالكية تفصيل في ترتيب الفوائت القليلة، فارجع لعالم موثوق في حالتك.",
            "When there are many missed prayers, most scholars do not require a strict order between them, and you pray what you can. The Hanafi, Hanbali and Maliki schools have details about the order of a few missed prayers; ask a trusted scholar for your case.", true],
        ["خطة عملية", "A practical plan",
            "اجعل مع كل صلاة مفروضة صلاة قضاء أو أكثر بحسب قدرتك، واختر عدداً يومياً تقدر على الاستمرار عليه، فالقليل الدائم خير من كثير ينقطع. وسجّل تقدمك يومياً. ولا تترك السنن الراتبة ولا تيأس من رحمة الله.",
            "Pray one or more make-up prayers with each obligatory prayer, a daily number you can keep up: a little that lasts is better than a lot that stops. Record your progress daily. Do not give up the regular sunnah prayers and do not despair of Allah's mercy.", false],
        ["المرأة والحيض والنفاس", "Women: period and postnatal bleeding",
            "الصلاة التي مرّت أثناء الحيض والنفاس لا تُقضى باتفاق العلماء، بخلاف الصيام فيُقضى. فلا تُحسب أيام الحيض والنفاس من الصلوات الفائتة.",
            "Prayers that fell during a period or postnatal bleeding are not made up, by the agreement of the scholars (fasting days are made up). So do not count those days in the missed prayers.", false]
    ];
    var KAF = [
        ["كفارة اليمين", "Kaffara for a broken oath",
            "من حلف بالله ثم حنث: يُطعم عشرة مساكين من أوسط ما يطعم أهله، أو يكسوهم، أو يعتق رقبة. فإن عجز عن الثلاثة صام ثلاثة أيام. ولا كفارة في لغو اليمين بلا قصد. والتتابع في الصيام الأحوط وبعضهم لا يشترطه.",
            "Whoever swears by Allah and then breaks the oath feeds ten poor people from the average of what he feeds his family, or clothes them, or frees a slave. If he cannot do any of these he fasts three days. There is no kaffara for an unintended oath. Fasting the three days in a row is the safer way; some scholars do not require it.", true],
        ["كفارة الجماع في نهار رمضان", "Kaffara for intercourse in a day of Ramadan",
            "على الترتيب: عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً، مع قضاء اليوم. والكفارة عن كل يوم عند الجمهور.",
            "In this order: free a slave; if he cannot, fast two months in a row; if he cannot, feed sixty poor people; and the day is also made up. Most scholars say it is due for each such day.", false],
        ["الأكل أو الشرب عمداً في رمضان", "Eating or drinking on purpose in Ramadan",
            "عند الشافعية والحنابلة: التوبة وقضاء اليوم بلا كفارة. وعند الحنفية والمالكية: عليه كذلك الكفارة الكبرى. فهذا موضع خلاف بين العلماء.",
            "Shafi'i and Hanbali: repentance and making up the day, without the major kaffara. Hanafi and Maliki: the major kaffara as well. Scholars differ here.", true],
        ["الفدية", "Fidya (feeding instead of fasting)",
            "الفدية إطعام مسكين عن كل يوم لمن عجز عن الصيام عجزاً دائماً كالكبير والمريض مرضاً مزمناً، ولا قضاء عليه. وتُقدَّر بمُدّ من الطعام عند الجمهور أو نصف صاع عند بعضهم، ومصدر القيمة بالجنيه دار الإفتاء المصرية كل عام، فأدخل أنت القيمة المعلنة.",
            "Fidya is feeding one poor person for each day, for someone permanently unable to fast, such as the elderly or the chronically ill, with no make-up. Most scholars measure it as one mudd of food, some as half a sa'. Egypt's Dar al-Ifta announces a value in Egyptian pounds each year: enter the announced value yourself.", true],
        ["قضاء الصيام وتأخيره", "Making up fasts, and delaying them",
            "من أفطر بعذر مؤقت (مرض أو سفر أو حيض أو نفاس) يقضي عدد الأيام قبل رمضان القادم. فمن أخّر بلا عذر حتى دخل رمضان آخر: عند المالكية والشافعية والحنابلة يقضي ويُطعم مسكيناً عن كل يوم، وعند الحنفية يقضي فقط. والحامل والمرضع تقضيان، وفي الفدية معهما خلاف إن كان الخوف على الولد وحده.",
            "Whoever broke the fast with a temporary excuse (illness, travel, period, postnatal bleeding) makes up the days before the next Ramadan. If he delayed without an excuse until another Ramadan came: Maliki, Shafi'i and Hanbali say he makes up the days and feeds a poor person for each; Hanafi says make-up only. A pregnant or nursing woman makes up the days; whether feeding is due as well when she feared only for the child is disputed.", true],
        ["كفارة الظهار والقتل الخطأ", "Zihar and accidental killing",
            "كفارة الظهار: عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً قبل المساس. وكفارة القتل الخطأ: عتق رقبة مؤمنة، فإن لم يجد فصيام شهرين متتابعين، مع الدية. وهذه حالات خاصة اسأل فيها دار الإفتاء.",
            "Zihar: free a slave; if he cannot, fast two months in a row; if he cannot, feed sixty poor people, before any intimacy. Accidental killing: free a believing slave, else fast two months in a row, besides the blood money. These are special cases: ask Dar al-Ifta.", false]
    ];
    var SRC_Q = ["المصادر: صفحات حاسبة الكفارة وحاسبة قضاء الصيام على موقع احسبلي، وعداد قضاء الصلوات على hijri-calendars.com، وصفحة قضاء الصلوات في تطبيق طريقتي، ومقال متتبع القضاء في Deeny. أُخذت منها ترتيب الأسئلة وأقوال الجمهور وخلافهم، وكتبنا الشرح بصياغتنا. لم نتحقق منها بأنفسنا من كتب الفقه ولم تُراجع من عالم.",
        "Sources: the kaffara calculator and fasting-qada calculator pages at ahsebli.com, the prayer qada counter at hijri-calendars.com, the missed-prayers page of the Tariqati app and the qada-tracker article of Deeny. We took from them the order of the questions and the majority view and the disagreements, and wrote the text in our own words. We did not check them ourselves against the fiqh books and no scholar reviewed them."];
    var DISC = ["إرشاد وليس فتوى، ولم يراجعه عالم. لحالتك الخاصة اسأل دار الإفتاء أو عالماً موثوقاً.", "Guidance, not a fatwa, not reviewed by a scholar. For your own case ask Dar al-Ifta or a trusted scholar."];

    /* ---------- CSS ---------- */
    var CSS = ".qd-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".qd-head{padding:28px 56px 8px}.qd-head h1{margin:0;font-size:46px;color:#d9a184}.qd-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".qd-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.qd-body h2{margin:6px 0 10px;font-size:34px}.qd-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".qd-btns{display:flex;margin-top:8px}.qd-btns>*+*{margin-inline-start:28px}.qd-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".qd-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".qd-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".qd-row small{display:block;font-size:22px;opacity:.7}.qd-v{font-size:36px;color:#d9a184;direction:ltr;unicode-bidi:isolate;font-weight:700}" +
        ".qd-compact .qd-row{padding:7px 24px;margin:5px 0}.qd-compact .qd-row small{font-size:20px}.qd-ban{margin:6px 0;padding:10px 20px;font-size:24px}.qd-warn{color:#ffd9a8}.qd-list{height:100%;overflow:hidden}.qd-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".qd-abn{font-size:22px;opacity:.75;margin:4px 0 10px}.qd-abh{font-size:34px;font-weight:700;color:#d9a184;margin:18px 0 8px;padding-bottom:6px;border-bottom:2px solid rgba(177,124,106,.35)}.qd-abi{margin:8px 0;padding:12px 18px;border-radius:14px;background:rgba(255,255,255,.07);font-size:30px;line-height:1.7}" +
        ".qd-abp{font-size:38px;font-weight:700;margin:22px 0 8px;padding:10px 20px;border-radius:16px;background:rgba(177,124,106,.16);color:#d9a184}.qd-abt,.qd-abx{display:inline-block;margin:0 12px;padding:2px 14px;border-radius:14px;font-size:20px;font-weight:600;vertical-align:middle;background:rgba(80,160,255,.22);color:#cfe3ff}.qd-abx{background:rgba(255,160,60,.22);color:#ffd9a8}" +
        ".qd-wk{display:flex;margin-top:8px}.qd-wk>*+*{margin-inline-start:10px}.qd-day{flex:1;border-radius:16px;background:rgba(255,255,255,.07);padding:6px 6px 8px;border:3px solid transparent;box-sizing:border-box;min-width:0}.qd-day.today{border-color:rgba(177,124,106,.6)}.qd-dh{text-align:center;font-size:24px;font-weight:700;color:#d9a184;padding:2px 0 4px}.qd-dh small{display:block;font-size:17px;opacity:.7;font-weight:400}" +
        ".qd-c{display:flex;align-items:center;justify-content:space-between;margin:3px 0;padding:6px 10px;border-radius:10px;font-size:23px;background:rgba(255,255,255,.05);border:3px solid transparent}.qd-c i{display:inline-block;width:26px;height:26px;border-radius:7px;border:3px solid rgba(255,255,255,.5);box-sizing:border-box;text-align:center;line-height:20px;font-style:normal;font-size:20px}.qd-c.on{background:rgba(120,200,120,.2)}.qd-c.on i{background:#7bd88f;border-color:#7bd88f;color:#06210f}" +
        ".qd-bar{height:14px;border-radius:7px;background:rgba(255,255,255,.12);overflow:hidden;margin:8px 0}.qd-bar b{display:block;height:100%;background:#d9a184}" +
        ".qd-cert{margin:6px auto 0;max-width:1200px;height:78%;box-sizing:border-box;overflow:auto;padding:26px 40px;border:5px double #d9a184;border-radius:24px;text-align:center;background:rgba(177,124,106,.07)}.qd-cert-check{width:66px;height:66px;line-height:62px;margin:0 auto 8px;border:3px solid #7bd88f;border-radius:50%;background:rgba(123,216,143,.12);color:#7bd88f;font-size:52px;font-weight:700;box-sizing:border-box}.qd-cert h3{margin:0 0 8px;font-size:44px;color:#d9a184}.qd-cert p{margin:6px 0;font-size:28px;line-height:1.5}.qd-cert .q{font-size:26px;opacity:.9}.qd-cert .big{font-size:40px;font-weight:700;color:#fff}" +
        ".qd-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .qd-box{background:#241818}";
    var box, headT, headS, body, foot, handler, st, mode, dayTimer;
    function ensureCss() { if (document.getElementById("qd-css")) return; var s = el("style"); s.id = "qd-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("qd-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function title() { return mode === "track" ? T("متابعة الصلوات", "Prayer tracking") : T("القضاء والكفارة", "Qada and kaffara"); }
    function sub() { return mode === "track" ? T("٤٠ يوماً من يوم بدايتك · صورة وشهادة إتمام · بلا إنترنت", "40 days from your start day · picture and completion certificate · offline") : T("إرشاد · يعمل بلا إنترنت", "Guidance · works offline"); }
    function foot0(t) { foot.textContent = t; }
    function row(html, attrs) { var r = el("div", "qd-row", html); if (attrs) for (var k in attrs) r.setAttribute(k, attrs[k]); st.items.push(r); return r; }
    function buttons(list, small) { var bar = el("div", "qd-btns"); list.forEach(function (t, i) { var b = el("div", "qd-btn", esc(t)); if (small && i === list.length - 1) b.style.cssText = "flex:0 0 auto;font-size:24px;padding:10px 22px;align-self:center"; st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); }
    function ABT() { return mode === "track" ? T("عن المتابعة", "About") : T("عن القضاء", "About"); }

    /* ---------- state ---------- */
    function validQ(q) {
        if (!q || typeof q !== "object" || Array.isArray(q)) return false;
        if (!Array.isArray(q.rem) || q.rem.length !== 5) return false;
        var i; for (i = 0; i < 5; i++) if (typeof q.rem[i] !== "number" || !isFinite(q.rem[i]) || q.rem[i] < 0 || q.rem[i] !== Math.floor(q.rem[i])) return false;
        if (!Array.isArray(q.hist)) return false;
        for (i = 0; i < q.hist.length; i++) { var h = q.hist[i]; if (!(typeof h === "number" && (h === 9 || (h >= 0 && h <= 4 && h === Math.floor(h)))) && !(typeof h === "string" && /^f[0-4]+$/.test(h))) return false; }
        if (typeof q.tot !== "number" || !isFinite(q.tot) || q.tot < 0) return false;
        if (typeof q.per !== "number" || !isFinite(q.per) || q.per < 0) return false;
        return true;
    }
    function qstate() {
        var raw, q;
        try { raw = global.localStorage.getItem(QKEY); if (raw === null) return null; q = JSON.parse(raw); } catch (e) { q = null; }
        if (!validQ(q)) {
            try { if (raw !== undefined && raw !== null) global.localStorage.setItem(QKEY + ".bad." + Date.now(), raw); } catch (e2) {}
            return null;   /* leave the original untouched if the copy cannot be kept */
        }
        return q;
    }
    function tstate() { try { return APL.trackStore.view(); } catch (e) { return null; } }
    function tdone(s) { var n = 0, k; for (k in s.done) if (s.done[k]) n++; return n; }


    /* ---------- optional: add missed prayers to the qada counter (off by default, the user turns it on) ---------- */
    var AKEY = "apl.qada.auto";
    function autoGet() { var a = lsGet(AKEY, null); return a && a.on === true && typeof a.upto === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.upto) ? a : { on: false, upto: "" }; }
    function toast(a, e) { if (APL.toast) APL.toast(T(a, e)); }
    function autoToggle() {
        var a = autoGet(), n;
        if (a.on) n = lsSet(AKEY, { on: false, upto: "" }); else n = lsSet(AKEY, { on: true, upto: ymd(addDays(new Date(), -1)) });
        if (!n) { toast("تعذر حفظ الإعداد.", "Could not save the setting."); return; }
        toast(a.on ? "أُوقفت الإضافة التلقائية للصلوات الفائتة." : "فُعّلت الإضافة التلقائية. تُحسب الأيام من الغد، ولا يُضاف شيء من الأيام السابقة.", a.on ? "Automatic adding is off." : "Automatic adding is on. Counting starts tomorrow; nothing from earlier days is added.");
    }
    /* each past day after 'upto' (up to yesterday, at most the last 40): every prayer not ticked adds 1 to that prayer's qada count */
    function autoRun() {
        var a = autoGet(); if (!a.on || !APL.trackStore) return 0;
        var yest = ymd(addDays(new Date(), -1)); if (a.upto >= yest) return 0;
        var days; try { days = APL.trackStore.load().days; } catch (e) { return 0; }
        var raw = null; try { raw = global.localStorage.getItem(QKEY); } catch (e1) { return 0; }
        var q = raw === null ? { rem: [0, 0, 0, 0, 0], tot: 0, per: 5, start: ymd(new Date()), hist: [] } : qstate();
        if (!q) { toast("تعذرت قراءة عدّاد القضاء، لم يُضف شيء ولم يُحذف شيء.", "Could not read the qada counter; nothing was added or deleted."); return 0; }
        var d = parseYmd(a.upto), first = addDays(new Date(), -(DAYS - 1)); if (d < first) d = first;
        var added = 0, k, p, r, m = 0;
        for (d = addDays(d, d === first ? 0 : 1); ymd(d) <= yest; d = addDays(d, 1)) {
            r = days[ymd(d)] || {};
            for (p = 0; p < 5; p++) if (!(r[p] && r[p].done)) { q.rem[p]++; added++; }
        }
        for (k = 0; k < 5; k++) if (q.rem[k] > m) m = q.rem[k];
        if (q.tot < m) q.tot = m;
        if (added && !lsSet(QKEY, q)) { toast("تعذر حفظ العدّاد، لم يُضف شيء.", "Could not save the counter; nothing was added."); return 0; }
        if (!lsSet(AKEY, { on: true, upto: yest })) return added;
        if (added) toast("أُضيفت " + dg(added) + " صلاة فائتة إلى عدّاد القضاء.", dg(added) + " missed prayers were added to your qada counter.");
        return added;
    }

    /* ---------- menus ---------- */
    var QMENU = [
        ["calc", "حساب الصلوات الفائتة وخطة القضاء", "Count missed prayers and plan the make-up", "سنين وشهور وأيام ← العدد وخطة يومية", "Years, months, days: the total and a daily plan"],
        ["counter", "عدّاد القضاء الخاص بي", "My qada counter", "تابع المتبقي من كل صلاة", "Follow what is left of each prayer"],
        ["fast", "قضاء الصيام والفدية والكفارة", "Fasting make-up, fidya and kaffara", "كم يوماً وكم مسكيناً وكم تكلفة", "How many days, how many poor people, the cost"],
        ["rules", "دليل قضاء الصلاة", "Prayer qada guide", "أحكام وخلاف العلماء وخطة عملية", "Rulings, where scholars differ, a practical plan"],
        ["kaf", "دليل الكفارات", "Kaffara guide", "يمين وإفطار ورمضان وفدية وظهار", "Oath, Ramadan, fidya, zihar"],
        ["auto", "", "", "", ""],
        ["about", "عن القضاء والكفارة", "About qada and kaffara", "ما في هذه النافذة وما ليس فيها والمصادر", "What this window has, what it lacks, the sources"]
    ];
    var TMENU = [
        ["table", "جدول الـ٤٠ يوماً", "The 40-day table", "سجّل صلواتك صلاة صلاة", "Tick your prayers one by one"],
        ["cert", "الشهادة", "The certificate", "الإتمام والصورة متاحة كل يوم", "Progress and picture available any day"],
        ["poster", "صورة المتابعة", "Tracking picture", "الأربعون يوماً الحالية، متاحة في أي يوم", "The current 40 days, available any day"],
        ["restart", "البدء من جديد", "Start over", "أربعون يوماً جداد يبدأون من النهارده · سجلاتك القديمة محفوظة", "A new 40 days starting today · your old records stay saved"],
        ["auto", "", "", "", ""]
    ];
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "qd-list"); body.appendChild(list);
        (mode === "track" ? TMENU : QMENU).forEach(function (t) {
            var extra = "";
            if (t[0] === "counter") { var q = qstate(); extra = q ? " · " + T("متبقٍ", "left") + " " + num(remain(q)) : ""; }
            if (t[0] === "table") { var s = tstate(); extra = s ? " · " + num(tdone(s)) + "/" + num(TOTAL) : ""; }
            if (t[0] === "auto") { var on = autoGet().on; t = [t[0], "إضافة الصلوات الفائتة تلقائياً إلى القضاء: " + (on ? "مفعّل" : "متوقف"), "Add missed prayers to qada automatically: " + (on ? "On" : "Off"), on ? "كل صلاة لم تعلّمها في يوم مضى تُضاف إلى عدّاد القضاء. OK للإيقاف." : "متوقف افتراضياً. عند التفعيل تُضاف الصلوات غير المعلّمة في الأيام التالية فقط، لا الأيام السابقة. OK للتفعيل.", on ? "Each prayer you did not tick on a past day is added to your qada counter. OK to turn off." : "Off by default. When on, prayers left unticked on later days are added, never earlier days. OK to turn on."]; }
            var r = el("div", "qd-row", "<div>" + esc(T(t[1], t[2])) + esc(extra) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r);
        });
        list.style.height = "80%"; list.className += " qd-compact";
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    function remain(q) { var n = 0, i; for (i = 0; i < 5; i++) n += q.rem[i]; return n; }

    /* ---------- number questions and choices ---------- */
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "<"];
    var F = {
        y: [["كم سنة فاتتك فيها الصلاة؟", "How many years of prayers did you miss?"], 0, "اختياري (الافتراضي صفر). تُحسب السنة ٣٦٥ يوماً والشهر ٣٠ يوماً تقريباً.", "Optional (default 0). A year counts as 365 days and a month as 30 days, approximately."],
        m: [["وكم شهراً إضافياً؟", "And how many extra months?"], 0, "اختياري، يمكنك التخطي (الافتراضي صفر).", "Optional, you can skip (default 0)."],
        d: [["وكم يوماً إضافياً؟", "And how many extra days?"], 0, "اختياري، يمكنك التخطي (الافتراضي صفر). ابدأ العد من البلوغ أو من توقفك عن الصلاة.", "Optional, you can skip (default 0). Count from puberty or from when you stopped praying."],
        per: [["كم صلاة قضاء تصلي يومياً غير الفرائض؟", "How many make-up prayers a day, besides the obligatory ones?"], 5, "اختياري، يمكنك التخطي (الافتراضي ٥، أي يوم كامل كل يوم). الصفر يُعدّ ٥.", "Optional, you can skip (default 5, one full day each day). Entering 0 counts as 5."],
        n: [["كم عدد الأيام (أو الأيمان المنقوضة)؟", "How many days (or broken oaths)?"], 1, "اختياري، يمكنك التخطي (الافتراضي ١).", "Optional, you can skip (default 1)."],
        price: [["كم قيمة إطعام مسكين واحد بالجنيه المصري؟", "What is the cost of feeding one poor person in EGP?"], 0, "اختياري، يمكنك التخطي. اكتب القيمة المعلنة (مثلاً من دار الإفتاء) لتظهر التكلفة.", "Optional, you can skip. Enter the announced value (for example Dar al-Ifta's) to see the cost."]
    };
    var CH = {
        reason: [["ما سبب الإفطار أو الكفارة؟", "What is the reason?"], [
            ["temp", "عذر مؤقت (مرض أو سفر أو حيض أو نفاس)", "A temporary excuse (illness, travel, period, postnatal)"],
            ["perm", "عجز دائم عن الصيام (كِبَر أو مرض مزمن)", "Permanently unable to fast (age, chronic illness)"],
            ["preg", "حمل أو إرضاع", "Pregnancy or nursing"],
            ["late", "أخّرت القضاء حتى دخل رمضان آخر بلا عذر", "Delayed the make-up past the next Ramadan, no excuse"],
            ["eat", "أكل أو شرب عمداً في رمضان", "Ate or drank on purpose in Ramadan"],
            ["jima", "جماع في نهار رمضان", "Intercourse in a day of Ramadan"],
            ["oath", "نقض يمين (كفارة اليمين)", "A broken oath (kaffara)"]], "اختر الأقرب لحالتك. الأحكام تختلف بين المذاهب وسنذكر الخلاف.", "Choose the closest to your case. Schools differ and we state where."]
    };
    var FLOW = { calc: ["y", "m", "d", "per"], fast: ["reason", "n", "price"] };
    function curId() { return FLOW[st.type][st.qi]; }
    function qtitle(q) { return dg(st.qi + 1) + "/" + dg(FLOW[st.type].length) + "  " + T(q[0][0], q[0][1]); }
    function drawNum() {
        var id = curId(), q = F[id];
        body.appendChild(el("h2", "", esc(qtitle(q))));
        st.disp = el("div", "qd-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "qd-btn", k === "<" ? "&#9003;" : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "qd-btns"), sk = el("div", "qd-btn", esc(T("تخطي", "Skip"))), nx = el("div", "qd-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        body.appendChild(el("div", "qd-ban", esc(T(q[2], q[3]))));
        st.f0 = 4; refreshNum();
        foot0(T("أرقام الريموت أو الأزرار · ▲▼◀▶ · OK · رجوع · CH: تخطي", "Remote digits or buttons · ▲▼◀▶ · OK · Back · CH: Skip"));
    }
    function refreshNum() { var v = st.v[curId()] || ""; st.disp.textContent = v ? dg(grp(v)) : dg("0"); }
    function press(k) { var id = curId(), v = st.v[id] || ""; if (k === "<") v = v.slice(0, -1); else if (v.length < 8) v = (v === "0" ? "" : v) + k; st.v[id] = v; refreshNum(); }
    function drawCho() {
        var id = curId(), q = CH[id];
        body.appendChild(el("h2", "", esc(qtitle(q))));
        var list = el("div", "qd-list"); list.style.height = "70%"; body.appendChild(list);
        q[1].forEach(function (o, i) { var r = el("div", "qd-row", "<div>" + esc(T(o[1], o[2])) + (o[0] === (st.v[id] || "temp") ? " \u2713" : "") + "</div>"); r.setAttribute("data-o", o[0]); r.style.fontSize = "30px"; r.style.padding = "12px 24px"; st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "qd-ban", esc(T(q[2], q[3]) + T(" اختياري؛ التخطي يبقي العذر المؤقت الافتراضي.", " Optional; Skip keeps the default temporary excuse."))));
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي", "▲▼ move · OK select · Back · CH: Skip"));
    }
    function showQ() { show(CH[curId()] ? "cho" : "num"); }
    function V(id) { var x = parseFloat(st.v[id] || ""); if (!(x >= 0)) x = F[id][1]; return x; }
    function advance(skip) {
        var id = curId();
        if (skip) st.v[id] = CH[id] ? "temp" : "";
        if (st.qi + 1 < FLOW[st.type].length) { st.qi++; showQ(); } else show("result");
    }

    /* ---------- results ---------- */
    function calcResult() {
        var y = V("y"), m = V("m"), d = V("d"), per = V("per") || 5, days = Math.round(y * 365 + m * 30 + d), total = days * 5;
        st.calc = { days: days, total: total, per: per };
        var run = per > 0 && total > 0 ? Math.ceil(total / per) : 0, fin = run && run < 9e7 ? ymd(addDays(new Date(), run)) : "";
        var h = '<div class="qd-ban">' + esc(T("المدة الفائتة", "Missed time")) + ": <b>" + num(days) + "</b> " + esc(T("يوماً", "days")) + "</div>";
        h += '<div class="qd-ban">' + esc(T("إجمالي الصلوات الفائتة", "Total missed prayers")) + ": <b>" + num(total) + "</b> (" + esc(T("من كل صلاة ", "of each prayer: ")) + num(days) + ")</div>";
        PN.forEach(function (p, i) { h += '<span class="qd-abt" style="margin:4px 6px;font-size:24px">' + esc(T(p[0], p[1])) + " " + num(days) + "</span>"; });
        if (run) { var mths = Math.round(run / 30.4); h += '<div class="qd-ban" style="margin-top:12px">' + esc(T("بمعدل ", "At ")) + num(per) + esc(T(" صلاة قضاء يومياً تنتهي بعد ", " make-up prayers a day you finish in ")) + "<b>" + num(run) + "</b>" + esc(T(" يوماً (نحو ", " days (about ")) + "<b>" + (mths ? num(mths) + esc(T(" شهراً", " months")) : esc(T("أقل من شهر", "less than a month"))) + "</b>)" + (fin ? esc(T(" تقريباً في ", ", around ")) + dg(fin) : "") + ".</div>"; }
        else h += '<div class="qd-ban">' + esc(T("لم تُدخل مدة. ارجع وأدخل سنين أو شهوراً أو أياماً.", "No period entered. Go back and enter years, months or days.")) + "</div>";
        h += '<div class="qd-ban qd-warn">' + esc(T("تقدير. إن شككت فخذ بما يغلب على ظنك. لا تُحسب أيام الحيض والنفاس. " + DISC[0], "An estimate. If unsure, take what you think most likely. Do not count days of period or postnatal bleeding. " + DISC[1])) + "</div>";
        return h;
    }
    function fastResult() {
        var r = st.v.reason || "temp", n = Math.round(V("n")), p = V("price"), h = "";
        if (n < 1) return '<div class="qd-ban qd-warn">' + esc(T("لم تُدخل أي أيام أو أيمان، فلا شيء يُحسب.", "No days or oaths were entered, so nothing is calculated.")) + "</div>";
        function cost(c) { return p > 0 ? " (" + num(c * p) + T(" جنيه مصري", " EGP") + ")" : ""; }
        function line(t) { h += '<div class="qd-abi">' + t + "</div>"; }
        var bn = "<b>" + num(n) + "</b>";
        if (r === "temp") line(esc(T("القضاء: صيام ", "Make-up: fast ")) + bn + esc(T(" يوماً قبل رمضان القادم، متتابعاً أو متفرقاً.", " days before the next Ramadan, in a row or spread out.")));
        else if (r === "perm") line(esc(T("الفدية: إطعام ", "Fidya: feed ")) + "<b>" + num(n) + "</b>" + esc(T(" مسكيناً (مسكين عن كل يوم)", " poor people (one for each day)")) + cost(n) + esc(T("، ولا قضاء.", ", and no make-up.")));
        else if (r === "preg") { line(esc(T("القضاء: صيام ", "Make-up: fast ")) + bn + esc(T(" يوماً.", " days."))); line("⚖ " + esc(T("إن كان خوفك على الولد وحده: عند الشافعية والحنابلة مع القضاء إطعام مسكين عن كل يوم (", "If you feared only for the child: Shafi'i and Hanbali add feeding a poor person per day (")) + "<b>" + num(n) + "</b>" + cost(n) + esc(T(")، وعند الحنفية القضاء فقط.", "); Hanafi: make-up only."))); }
        else if (r === "late") { line(esc(T("القضاء: صيام ", "Make-up: fast ")) + bn + esc(T(" يوماً.", " days."))); line("⚖ " + esc(T("مالكي وشافعي وحنبلي: مع القضاء إطعام ", "Maliki, Shafi'i, Hanbali: also feed ")) + "<b>" + num(n) + "</b>" + esc(T(" مسكيناً", " poor people")) + cost(n) + esc(T("؛ حنفي: القضاء فقط.", "; Hanafi: make-up only."))); }
        else if (r === "eat") { line(esc(T("التوبة وقضاء ", "Repentance and make-up of ")) + bn + esc(T(" يوماً.", " days."))); line("⚖ " + esc(T("حنفي ومالكي: مع القضاء الكفارة الكبرى (عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً) عن كل يوم، أي ", "Hanafi and Maliki: also the major kaffara (free a slave, else fast two months in a row, else feed sixty poor people) for each day, that is ")) + "<b>" + num(n * 60) + "</b>" + esc(T(" مسكيناً", " poor people")) + cost(n * 60) + esc(T(" إن اخترت الإطعام.", " if you choose feeding."))); }
        else if (r === "jima") { line(esc(T("القضاء: صيام ", "Make-up: fast ")) + bn + esc(T(" يوماً.", " days."))); line(esc(T("الكفارة عن كل يوم على الترتيب: عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً، أي ", "Kaffara for each day, in order: free a slave, else fast two months in a row, else feed sixty poor people, that is ")) + "<b>" + num(n * 60) + "</b>" + esc(T(" مسكيناً", " poor people")) + cost(n * 60) + esc(T(" إن كان الإطعام.", " if it is feeding."))); line("⚖ " + esc(T("للحنفية كفارة واحدة إن تكرر الإفطار في رمضان واحد ما لم يُكفِّر بينهما، وعند المالكية الكفارة على التخيير لا الترتيب، فقد يكون العدد أقل. اسأل مختصاً.", "Hanafis count one kaffara if the breaking is repeated in the same Ramadan before expiating, and the Maliki kaffara is a free choice, not an order, so the number may be lower. Ask a specialist."))); }
        else { line(esc(T("كفارة اليمين (لكل يمين): إطعام عشرة مساكين", "Kaffara for an oath (each oath): feed ten poor people")) + cost(10 * n) + esc(T("، أو كسوتهم، أو عتق رقبة، فإن عجز فصيام ثلاثة أيام.", ", or clothe them, or free a slave; if unable, fast three days.")) + (n > 1 ? " (" + esc(T("عدد الأيمان ", "number of oaths ")) + num(n) + ")" : "")); line(esc(T("الإجمالي إن كان إطعاماً: ", "Total if feeding: ")) + "<b>" + num(10 * n) + "</b>" + esc(T(" مسكيناً", " poor people"))); }
        h += '<div class="qd-ban qd-warn">' + esc(T("التقدير حسب قول الجمهور وما اشتهر من الخلاف. " + DISC[0], "Based on the majority view and the best-known differences. " + DISC[1])) + "</div>";
        return h;
    }
    function drawResult() {
        body.appendChild(el("h2", "", esc(T("النتيجة", "Result"))));
        var d = el("div", "qd-txt", st.type === "calc" ? calcResult() : fastResult()); d.style.height = "62%"; body.appendChild(d); st.txtEl = d; moreCue(d);
        if (st.type === "calc") { buttons([T("ابدأ العدّاد بهذه الأرقام", "Start the counter with these"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["start", "menu", "close"]; }
        else { buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"]; }
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function startCounter() {
        var c = st.calc; if (!c || !c.days) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("لا شيء لبدئه: أدخل مدة فائتة أولاً.", "Nothing to start: enter a missed period first.")); return false; }
        var prevC = lsGet(QKEY, null); if (prevC && !lsSet(QKEY + ".prev", prevC) && typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ نسخة من العدّاد السابق.", "Could not keep a copy of the previous counter."));   /* the earlier counter is kept, never silently lost */
        if (!lsSet(QKEY, { rem: [c.days, c.days, c.days, c.days, c.days], tot: c.days, per: c.per || 5, start: ymd(new Date()), hist: [] })) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ العدّاد، قد لا يبقى هذا التغيير.", "Could not save the counter; this change may not be kept.")); return false; }
        return true;
    }

    /* ---------- counter ---------- */
    function drawCounter() {
        var q = qstate();
        body.appendChild(el("h2", "", esc(T("عدّاد القضاء الخاص بي", "My qada counter"))));
        if (!q) { body.appendChild(el("div", "qd-ban", esc(T("لا يوجد عدّاد بعد. اختر «حساب الصلوات الفائتة» ثم «ابدأ العدّاد».", "No counter yet. Choose \u201cCount missed prayers\u201d then \u201cStart the counter\u201d.")))); buttons([T("رجوع", "Back")]); st.cback = true; foot0(T("OK أو رجوع", "OK or Back")); return; }
        var left = remain(q), tot = q.tot * 5, pct = tot ? Math.round((tot - left) * 100 / tot) : 100, run = q.per > 0 ? Math.ceil(left / q.per) : 0, finD = run && run < 9e7 ? dg(ymd(addDays(new Date(), run))) : "—";
        var sum = el("div", "qd-ban", esc(T("المتبقي ", "Left ")) + "<b>" + num(left) + "</b> / " + num(tot) + " · " + dg(pct) + "%" + (left ? " · " + esc(T("ينتهي نحو ", "done around ")) + finD + " (" + esc(T("بمعدل ", "at ")) + num(q.per) + esc(T(" يومياً", " a day")) + ")" : " · " + esc(T("ما شاء الله، انتهى القضاء!", "Mashallah, all made up!"))));
        body.appendChild(sum);
        var bar = el("div", "qd-bar", "<b style='width:" + pct + "%'></b>"); body.appendChild(bar);
        var list = el("div", "qd-list qd-compact"); list.style.height = "80%"; body.appendChild(list);
        PN.forEach(function (p, i) { var r = el("div", "qd-row", "<div>" + esc(T(p[0], p[1])) + "</div><div class='qd-v'>" + num(q.rem[i]) + "</div>"); r.setAttribute("data-k", String(i)); st.items.push(r); list.appendChild(r); });
        [["full", T("صلّيت يوماً كاملاً (خمس صلوات)", "Prayed a full day (five prayers)")], ["undo", T("تراجع عن آخر تسجيل", "Undo the last tick")], ["back", T("رجوع للقائمة", "Back to the menu")]].forEach(function (b) { var r = el("div", "qd-row", "<div>" + esc(b[1]) + "</div>"); r.setAttribute("data-k", b[0]); st.items.push(r); list.appendChild(r); });
        foot0(T("▲▼ للتنقل · OK = صلّيت واحدة · رجوع", "▲▼ move · OK = prayed one · Back"));
    }
    function counterAct(k) {
        var q = qstate(); if (!q) return;
        var i;
        if (k === "back") { show("menu"); return; }
        if (k === "undo") { var last = q.hist.pop(); if (last !== undefined) { if (last === 9) { for (i = 0; i < 5; i++) q.rem[i]++; } else if (typeof last === "string") { for (i = 1; i < last.length; i++) q.rem[+last.charAt(i)]++; } else q.rem[last]++; } }
        else if (k === "full") { var fm = ""; for (i = 0; i < 5; i++) if (q.rem[i] > 0) { q.rem[i]--; fm += i; } if (!fm) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("لا توجد صلاة متبقية لتسجيل يوم كامل.", "No prayers are left to record a full day.")); return; } q.hist.push(fm.length === 5 ? 9 : "f" + fm); }
        else { i = +k; if (q.rem[i] > 0) { q.rem[i]--; q.hist.push(i); } else if (typeof APL !== "undefined" && APL.toast) APL.toast(T("هذه الصلاة انتهت، لم يتبقَّ منها شيء.", "That prayer is already done; nothing is left of it.")); }
        if (q.hist.length > 60) q.hist.shift();
        if (!lsSet(QKEY, q) && typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ العدّاد، قد لا يبقى هذا التغيير.", "Could not save the counter; this change may not be kept.")); show("counter", st.f);
    }

    /* ---------- guides and About ---------- */
    function drawList() {
        var arr = st.list === "kaf" ? KAF : RULES;
        body.appendChild(el("h2", "", esc(st.list === "kaf" ? T("دليل الكفارات", "Kaffara guide") : T("دليل قضاء الصلاة", "Prayer qada guide"))));
        var list = el("div", "qd-list"); list.style.height = "66%"; body.appendChild(list);
        arr.forEach(function (g, i) { var r = el("div", "qd-row", "<div>" + esc(T(g[0], g[1])) + (g[4] ? " <span class='qd-abx'>⚖</span>" : "") + "</div>"); r.setAttribute("data-g", String(i)); st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "qd-ban qd-warn", esc(T(DISC[0], DISC[1]))));
        foot0(T("▲▼ للتنقل · OK للقراءة · رجوع    ⚖ = اختلف العلماء", "▲▼ move · OK to read · Back    ⚖ = scholars differ"));
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "qd-txt", st.tHtml || esc(st.tBody).replace(/\n/g, "<br>")); d.style.height = st.tHtml ? "80%" : "66%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function aboutHtml() {
        var h = '<div>', L = ar() ? 0 : 1, notes = mode === "track" ? NOTES_TRACK : NOTES_QADA;
        if(mode==="track") h+='<div class="qd-abi">'+esc(T("حديث الأربعين: رواه الترمذي (٢٤١) عن أنس. حسّنه الألباني بمجموع طرقه في السلسلة الصحيحة (٢٦٥٢)، وضعّفه آخرون. يشترط الجماعة وإدراك التكبيرة الأولى. هذا السجل لا يتحقق منهما، ولا يثبت تحقق الثواب المذكور. المصدر: dorar.net/hadith/sharh/149887 و sunnah.com/tirmidhi:241", "Forty-day hadith: al-Tirmidhi 241, from Anas. Al-Albani graded it hasan through combined chains (al-Silsilah al-Sahihah 2652); others graded it weak. It concerns congregation and catching the first takbir. This record verifies neither and does not certify the promised reward. Sources: dorar.net/hadith/sharh/149887 and sunnah.com/tirmidhi:241"))+"</div>";
        if (notes.length) {
            h += '<div class="qd-abp">' + esc(T("الجزء الأول: ملاحظاتك", "Part 1: your notes")) + "</div>";
            notes.forEach(function (s) { h += '<div class="qd-abh">' + esc(s[L]) + "</div>"; s[2].forEach(function (t) { h += '<div class="qd-abi" dir="rtl" lang="ar">' + esc(t) + "</div>"; }); });
            h += '<div class="qd-abp">' + esc(T("الجزء الثاني: معلومات إضافية منّا", "Part 2: more information, added by us")) + "</div>";
        }
        h += '<div class="qd-abn">' + esc(T("هذا الشرح بصياغتنا من المراجع المذكورة في آخر الصفحة، وليس من كلامك. ⚖ تعني أن العلماء اختلفوا.", "This text is ours, written from the sources named at the end, not your words. \u2696 means scholars differ.")) + "</div>";
        function sec(t, b, tag, diff) { h += '<div class="qd-abh">' + esc(t) + '<span class="qd-abt">' + esc(T("إضافة منّا", "Added by us")) + "</span>" + (tag ? '<span class="qd-abt">' + esc(tag) + "</span>" : "") + (diff ? '<span class="qd-abx">' + esc(T("⚖ اختلف العلماء", "⚖ Scholars differ")) + "</span>" : "") + '</div><div class="qd-abi">' + esc(b) + "</div>"; }
        if (mode === "track") {
            sec(T("ما هذه النافذة؟", "What is this window?"), T("جدول من ٤٠ يوماً لخمس صلوات في اليوم (٢٠٠ صلاة). تضع علامة على كل صلاة تصلّيها، ويحفظ الجدول على هذا الجهاز فقط. تبدأ الأربعون من أول يوم تسجّل فيه، ولو سبت المتابعة أربعة أيام أو أكتر ورجعت، تبدأ أربعون جديدة من يوم رجوعك. وفي زرار «البدء من جديد» في القائمة لو حبيت تبدأ في أي وقت. الأيام الأقدم محفوظة ولا تُمسح عند بدء أربعين جديدة.", "A table of 40 days with five prayers a day (200 prayers). You tick each prayer you pray; the table is kept on this device only. The forty days start from the first day you record. If you leave the tracking for four days or more and come back, a fresh forty starts from the day you return, and a Start over button in the menu restarts them any time. Older records remain saved when a new forty begins."), "", false);
            sec(T("الشهادة", "The certificate"), T("إذا علّمت الصلوات الـ٢٠٠ في نافذة الأربعين الحالية تظهر شهادة إتمام بتاريخ أول وآخر يوم فيها. هي شهادة شخصية من تسجيلك أنت، وليست وثيقة رسمية من أي جهة. الصورة متاحة كل يوم، والشهادة تبقى محفوظة بتاريخ الإتمام بعد أن تُنال (تُحفظ آخر ١٠٠ شهادة).", "When all 200 prayers in the current forty-day window are ticked, a completion certificate appears with its first and last dates. It is a personal certificate from your own record, not an official document from any body. The picture is available every day; once earned, the certificate stays, with its completion dates (the last 100 certificates are kept)."), "", false);
            sec(T("زر الخمس اليوم", "The all-five button"), T("زر «سجّل الصلوات الخمس اليوم» (الأصفر) يعلّم الصلوات الخمس كلها لليوم بالطريقة التي تختارها، حتى التي لم يدخل وقتها بعد. استخدمه آخر اليوم، أو علّم الخلايا واحدة واحدة.", "The \"Record all five prayers today\" button (Yellow) ticks all five prayers of today in the mode you pick, including any whose time has not started yet. Use it at the end of the day, or tick cells one by one."), "", false);
            sec(T("إضافة الصلوات الفائتة إلى القضاء (اختيارية)", "Adding missed prayers to qada (optional)"), T("إعداد متوقف افتراضياً تفعّله أنت من قائمة المتابعة أو قائمة القضاء. عند تفعيله تُضاف إلى عدّاد القضاء كل صلاة لم تعلّمها في يوم مضى، ابتداءً من الغد، ولا يُضاف شيء من الأيام السابقة للتفعيل. اليوم الذي لم يُسجَّل فيه شيء تُعدّ صلواته فائتة. تعليم صلاة بعد إضافتها لا يُنقصها من العدّاد، فعدّلها من العدّاد. هذه أداة حساب فقط ولا تغيّر حكماً شرعياً.", "A setting that is off by default and that you turn on yourself, in the tracking or the qada menu. When on, every prayer you did not tick on a past day is added to your qada counter, from tomorrow on; nothing from days before you turned it on is added. A day with nothing recorded counts as missed. Ticking a prayer after it was added does not take it off the counter; adjust it in the counter. This is a counting tool only and changes no ruling."), "", false);
            sec(T("الصلاة هي المسؤولية الأولى", "Prayer comes first"), T("الجدول وسيلة للمواظبة، وهو لا يغني عن أداء الصلاة في وقتها. وإذا كان عليك قضاء صلوات فائتة فاستخدم نافذة «القضاء والكفارة» لحسابه ومتابعته.", "The table is a way to keep going; it does not replace praying on time. If you owe missed prayers, use the \u201cQada and kaffara\u201d window to count and follow them."), "", false);
            sec(T("ما ليس فيها", "What is not included"), T("لا تذكّر بالأذان، ولا تحسب الوقت، ولا ترسل بياناتك إلى أحد، تُنشأ الصورة داخل الجهاز دون رفع، ولا يوجد تنزيل للهاتف أو USB ولا مزامنة بين الأجهزة.", "No adhan reminders, no prayer times, nothing sent to anyone, the picture is generated on-device, with no phone or USB download and no sync between devices."), "", false);
            h += '<div class="qd-abn" style="margin-top:20px">' + esc(T("الفكرة من جدول متابعة مصوّر لأربعين يوماً، والتنفيذ والكلام من عندنا. والمراجع العامة عن تتبع القضاء: تطبيق طريقتي ومقال Deeny. لم تُراجع من عالم.", "The 40-day table idea comes from a tracking chart; the build and the wording are ours. General references on tracking make-up prayers: the Tariqati app page and the Deeny article. Not reviewed by a scholar.")) + "</div>";
        } else {
            sec(T("ما في هذه النافذة؟", "What is in this window?"), T("حساب الصلوات الفائتة وخطة يومية للقضاء، وعدّاد خاص بك يُحفظ على هذا الجهاز، وحاسبة لقضاء الصيام والفدية والكفارة بعدد الأيام وقيمة إطعام المسكين التي تدخلها، ودليلان لأحكام قضاء الصلاة والكفارات.", "A missed-prayer count and a daily make-up plan, a counter of your own kept on this device, a calculator for fasting make-up, fidya and kaffara using the days and the cost per poor person you enter, and two guides to the rulings."), "", false);
            RULES.forEach(function (g) { sec(g[L], g[2 + L], T("قضاء الصلاة", "Prayer qada"), g[4]); });
            KAF.forEach(function (g) { sec(g[L], g[2 + L], T("كفارات", "Kaffara"), g[4]); });
            sec(T("ما ليس فيها", "What is not included"), T("لا تتضمن قيمة الفدية الرسمية بالجنيه (تدخلها أنت من إعلان دار الإفتاء)، ولا أحكام فوائت الصلاة لمن غاب عقله أو أُغمي عليه، ولا الحج والنذر والقتل الخطأ بتفصيل، ولا تحقق من كتب كل مذهب. ولم يراجعها عالم.", "It does not include the official fidya value in Egyptian pounds (you enter it from Dar al-Ifta's announcement), rulings on missed prayers for someone who lost consciousness or reason, details of Hajj, vows and accidental killing, or a check against each school's books. No scholar reviewed it."), "", false);
        }
        h += '<div class="qd-abn" style="margin-top:20px">' + esc(mode === "track" ? "" : T(SRC_Q[0], SRC_Q[1])) + "</div>";
        return h + "</div>";
    }

    /* ---------- the 40-day table ---------- */
    var MOTTO = [["البداية الجميلة: ابدأ بخطوة واحدة اليوم", "A good beginning: start with one step today"], ["الاستمرار: ولو فاتك يوم فاستأنف", "Keep going: if you miss a day, simply resume"], ["لا تتعجل: ابدأ من حيث أنت", "No rush: start from where you are"], ["العادة تتكوّن: اجعلها جزءًا من يومك", "A habit forms: make it part of your day"], ["الختام: بداية حياة جديدة مع المحافظة", "The finish: a new beginning with steady prayer"]];
    function drawWeek() {
        st.viewDay=ymd(new Date());
        var s = tstate(); if (!s) { body.appendChild(el("div", "qd-ban qd-warn", esc(T("تعذر قراءة سجل المتابعة. لم يُحذف شيء.", "Could not read the tracking record. Nothing was deleted.")))); st.cells = []; st.f = 0; foot0(T("رجوع", "Back")); return; } var wk = st.wk, first = wk * WEEK, n = Math.min(WEEK, DAYS - first), start = parseYmd(s.start), today = dayDiff(start, new Date());
        var dn = tdone(s), pct = Math.round(dn * 100 / TOTAL);
        body.appendChild(el("h2", "", esc(T("الأسبوع ", "Week ")) + dg(wk + 1) + " / " + dg(6) + " · " + esc(T("تم ", "done ")) + dg(dn) + "/" + dg(TOTAL) + " · " + dg(pct) + "%"));
        body.appendChild(el("div", "qd-bar", "<b style='width:" + pct + "%'></b>"));
        var _bn = esc(T("٤٠ يوماً من ", "40 days from ")) + esc(dg(s.start)) + esc(T(" إلى ", " to ")) + esc(dg(s.end)) + esc(T("، والخانات غير المسجلة فارغة", "; unrecorded prayers stay empty"));
        if (today >= 0 && today < DAYS) _bn += esc(T(" · اليوم الحالي ", " · Today is day ")) + esc(dg(today + 1));
        if (today >= DAYS) _bn += esc(T(" · انتهت الأربعون، يمكنك استدراك الباقي أو البدء من جديد", " · the 40 days are over; you can catch up or start over"));
        body.appendChild(el("div", "qd-abn", _bn));
        var quick = el("div", "qd-btn", esc(T("سجّل الصلوات الخمس اليوم", "Record all five prayers today"))); quick.style.cssText="font-size:25px;padding:7px;margin:6px 0"; st.quick=quick;st.quickFocus=false;quick.onclick=function(){show("dailyMode");}; body.appendChild(quick);
        var wkEl = el("div", "qd-wk"); if (ar()) wkEl.style.direction = "rtl"; body.appendChild(wkEl);
        st.cells = []; st.nd = n;
        for (var d = 0; d < n; d++) {
            var gd = first + d, card = el("div", "qd-day" + (gd === today ? " today" : "")), dt = addDays(start, gd);
            card.appendChild(el("div", "qd-dh", esc(T("اليوم ", "Day ")) + dg(gd + 1) + "<small>" + dg(p2(dt.getDate()) + "/" + p2(dt.getMonth() + 1)) + "</small>"));
            for (var p = 0; p < 5; p++) {
                var on = !!s.done[gd + "-" + p], c = el("div", "qd-c" + (on ? " on" : ""), "<span>" + esc(T(PN[p][0], PN[p][1])) + "</span><i>" + (on ? "\u2713" : "") + "</i>");
                var md=s.modes[gd+"-"+p];if(on&&(md==="solo"||md==="mosque"||md==="congregation")){var tag=el("small","",md==="solo"?T("فردي","Alone"):md==="mosque"?T("مسجد","Mosque"):T("جماعة","Group"));tag.style.cssText="font-size:17px;opacity:.9";c.insertBefore(tag,c.lastChild);}
                c.setAttribute("data-c", gd + "-" + p); c.setAttribute("data-date", ymd(dt)); card.appendChild(c); st.cells.push(c);
            }
            wkEl.appendChild(card);
        }
        st.items = st.cells;
        foot0(T("▲▼◀▶ للتنقل · OK للتعليم · CH: السابق/التالي · الأصفر: تسجيل الخمس · رجوع", "▲▼◀▶ move · OK tick · CH: previous/next · Yellow: all five · Back"));
    }
    function cellFocus(c) {
        var cells = st.cells, j; st.f = Math.max(0, Math.min(cells.length - 1, c));
        for (j = 0; j < cells.length; j++) cells[j].classList.toggle("is-focused", j === st.f);
    }
    function weekMove(dd, dp) {
        var d = Math.floor(st.f / 5), p = st.f % 5, nd = d + dd, np = p + dp;
        if (np < 0 || np > 4) return;
        if (nd < 0) { if (st.wk > 0) { st.wk--; show("week", (Math.min(WEEK, DAYS - st.wk * WEEK) - 1) * 5 + p); } return; }
        if (nd >= st.nd) { if (st.wk < 5) { st.wk++; show("week", p); } return; }
        cellFocus(nd * 5 + np);
    }
    function tickCell() {
        var c = st.cells[st.f]; if (!c) return;
        var key=c.getAttribute("data-c"), date=c.getAttribute("data-date"), p=+key.split("-")[1];
        try { var existing=APL.trackStore.load().days[date]||{};APL.trackStore.record(date,p,!(existing[p]&&existing[p].done)); var complete=APL.trackStore.certificate(); show(complete?"cert":"week",st.f); }
        catch(e){foot0(T("تعذر حفظ التغيير. لم يتم تأكيده.","Could not save. Change not confirmed."));}
    }

    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop + host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }
    function drawCert() {
        var s = tstate(), done = s ? tdone(s) : 0, earned = null;
        if (s && done >= TOTAL) { try { APL.trackStore.certificate(); } catch (e0) {} }
        else { try { earned = APL.trackStore.latestCertificate(); } catch (e1) { earned = null; } }
        if (earned) { s = { start: earned.start }; done = TOTAL; }
        if (!s || done < TOTAL) {
            body.appendChild(el("h2", "", esc(T("الشهادة", "The certificate"))));
            body.appendChild(el("div", "qd-ban", esc(T("لم تكتمل الأربعون يوماً بعد. تم ", "The 40 days are not complete yet. Done ")) + num(done) + " / " + num(TOTAL) + esc(T(" صلاة. أكمل جدولك لتظهر الشهادة.", " prayers. Finish your table and the certificate appears."))));
            buttons([T("رجوع", "Back"), T("صورة المتابعة", "Tracking picture"), ABT()], 1); st.resBtn = ["menu", "poster", "about"]; foot0(T("◀▶ للتنقل · OK · رجوع", "◀▶ move · OK · Back")); return;
        }
        var fin = earned ? earned.end : (s.finished || ymd(new Date()));
        var c = el("div", "qd-cert",
            "<div class='qd-cert-check' aria-hidden='true'>&#10003;</div><h3>" + esc(T("شهادة إتمام ٤٠ يوماً من المحافظة على الصلاة", "Certificate: 40 days of steady prayer")) + "</h3>" +
            "<p class='q'>" + esc(T("بتسجيلٍ شخصي، أتمّ صاحب هذه الشهادة", "From a personal record, the holder of this certificate completed")) + "</p>" +
            "<p class='big'>" + esc(T("٢٠٠ صلاة في ٤٠ يوماً", "200 prayers in 40 days")) + "</p>" +
            "<p>" + esc(T("من ", "from ")) + dg(s.start) + esc(T(" إلى ", " to ")) + dg(fin) + "</p>" + (earned ? "<p style='font-size:22px;opacity:.8'>" + esc(T("محفوظة من تاريخ الإتمام، وتبقى ظاهرة ولو تحرّكت النافذة.", "Saved from the day you completed it; it stays even after the 40-day window moves on.")) + "</p>" : "") +
            "<p class='q' dir='rtl' lang='ar'>﴿ وَأَقِمِ الصَّلَاةَ إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ ﴾ [العنكبوت: ٤٥]</p>" +
            "<p class='q'>" + esc(T("اللهم اجعلنا من المحافظين على الصلاة في أوقاتها، وثبّتنا على ذلك مدى الحياة.", "O Allah, make us among those who keep the prayer on time, and keep us firm on it for life.")) + "</p>" +
            "<p style='font-size:20px;opacity:.65'>" + esc(T("شهادة شخصية من تسجيل صاحبها، وليست وثيقة رسمية.", "A personal certificate from the holder's own record, not an official document.")) + "</p>");
        body.appendChild(c); st.txtEl = c; moreCue(c);
        buttons([T("رجوع", "Back"), T("صورة المتابعة", "Tracking picture"), ABT()], 1); st.resBtn = ["menu", "poster", "about"]; foot0(T("◀▶ للتنقل · OK · رجوع", "◀▶ move · OK · Back"));
    }
    function dailyMode() {
        st.dailyCell = st.f;
        body.appendChild(el("h2","",esc(T("تسجيل الصلوات الخمس اليوم", "Record all five prayers today"))));
        body.appendChild(el("div","qd-ban",esc(T("اختر طريقة أداء الصلوات التي تسجلها الآن. لن نغيّر وصف الصلوات المسجلة سابقاً.","Choose how you prayed the prayers being added now. Existing prayer details will not change."))));
        buttons([T("منفرداً","Alone"),T("في جماعة","In congregation"),T("في المسجد","At the mosque"),T("رجوع","Back")]);st.resBtn=["solo","congregation","mosque","week"];
        foot0(T("◀▶ اختر · OK لتسجيل الخمس · رجوع للإلغاء", "◀▶ choose · OK records all five · Back cancels"));
    }
    function fitLists() {
        var ls = body.querySelectorAll(".qd-list"), i, j;
        for (i = 0; i < ls.length; i++) {
            var l = ls[i], rest = 0, n = l.nextElementSibling, ch = l.children, rows = ch.length > 1;
            while (n) { rest += n.offsetHeight + 14; n = n.nextElementSibling; }
            var avail = body.clientHeight - 24 - l.offsetTop - rest;
            if (avail < 120) continue;
            for (j = 0; j < ch.length; j++) if (ch[j].className.indexOf("qd-row") < 0) rows = false;
            if (rows) { var h = 0, top = ch[0].offsetTop; for (j = 0; j < ch.length; j++) { var b = ch[j].offsetTop + ch[j].offsetHeight - top; if (b <= avail) h = b; else break; } if (h > 0 && j < ch.length) avail = h + 4; }
            l.style.height = avail + "px";
        }
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : "en");
        st.kind = kind; st.cback = false; st.items = []; st.txtEl = null; body.innerHTML = ""; headT.textContent = title(); headS.textContent = sub(); st.f0 = 0;
        if (kind === "menu") drawMenu(); else if (kind === "num") drawNum(); else if (kind === "cho") drawCho(); else if (kind === "result") drawResult();
        else if (kind === "counter") drawCounter(); else if (kind === "list") drawList(); else if (kind === "text") drawText();
        else if (kind === "week") drawWeek(); else if (kind === "cert") drawCert(); else if (kind === "dailyMode") dailyMode(); else if (kind === "restart") drawRestart();
        fitLists();
        if (kind === "week") cellFocus(f0 !== undefined ? f0 : (st.f0 || 0)); else setFocus(f0 !== undefined ? f0 : st.f0);
    }
    function drawRestart() {
        body.appendChild(el("h2", "", esc(T("البدء من جديد", "Start over"))));
        body.appendChild(el("div", "qd-ban", esc(T("هيبدأ عدّاد الأربعين يوماً من النهارده، والجدول هيفضى للأيام الجديدة. اللي سجلته قبل كده مش بيتمسح: الأيام القديمة بتفضل محفوظة على الجهاز، والشهادات المكتسبة بتفضل ظاهرة.", "The 40-day count starts from today and the table clears for the new days. What you recorded before is not deleted: the old days stay saved on this device, and earned certificates stay visible."))));
        buttons([T("ابدأ من جديد", "Start over"), T("رجوع", "Back")], 1);
        st.resBtn = ["restartGo", "menu"];
        foot0(T("◀▶ للتنقل · OK · رجوع", "◀▶ move · OK · Back"));
    }
    /* today's week and first cell in the table */
    function todayCell(s) { var td = dayDiff(parseYmd(s.start), new Date()), wk = Math.max(0, Math.min(5, Math.floor(td / WEEK))); return { wk: wk, cell: Math.max(0, Math.min(td - wk * WEEK, Math.min(WEEK, DAYS - wk * WEEK) - 1)) * 5 }; }
    function startFlow(t) {
        if (t === "auto") { var ix = st.f; autoToggle(); autoRun(); show("menu", ix); return; }
        if (t === "calc" || t === "fast") { st.type = t; st.qi = 0; st.v = {}; showQ(); return; }
        if (t === "counter") { show("counter"); return; }
        if (t === "rules" || t === "kaf") { st.list = t; show("list"); return; }
        if (t === "about") { st.tTitle = mode === "track" ? T("عن متابعة الصلوات", "About prayer tracking") : T("عن القضاء والكفارة", "About qada and kaffara"); st.tHtml = aboutHtml(); st.tBack = "menu"; show("text"); return; }
        if (t === "restart") { show("restart"); return; }
        if (t === "table") {
            var s = tstate(); if (!s) { foot0(T("تعذر قراءة سجل المتابعة. لم يُحذف شيء.", "Could not read the tracking record. Nothing was deleted.")); return; }
            var tc = todayCell(s); st.wk = tc.wk; show("week", tc.cell); return;
        }
        if (t === "cert") { show("cert"); return; }
        if (t === "poster") openPoster();
    }
    function openPoster(){ APL.lazyLoad("js/track-viewer.js",function(ok){if(ok&&APL.trackViewer)APL.trackViewer.open(tstate(),ar()?"ar":"en");else foot0(T("تعذر فتح الصورة","Could not open picture"));}); }
    function onKey(e) {
        if(APL.trackViewer&&APL.trackViewer.active)return;
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        /* key-repeat gate: held keys land one step per 170 ms; deliberate presses and digits are not dropped */
        var _now = Date.now();
        if (e.repeat && !(c >= 48 && c <= 57) && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) {
            if (kind === "num" || kind === "cho") advance(true);
            else if (kind === "week") { var nw = st.wk + (c === 428 ? 1 : -1); if (nw >= 0 && nw <= 5) { st.wk = nw; show("week", 0); } }
            return;
        }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close();
            else if(kind==="dailyMode")show("week",st.dailyCell || 0);
            else if (kind === "num" || kind === "cho") { if (st.qi > 0) { st.qi--; showQ(); } else show("menu"); }
            else if (kind === "text") show(st.tBack || "menu");
            else show("menu");
            return;
        }
        if (kind === "menu" || kind === "list" || kind === "cho" || kind === "counter") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r = it[f];
                if (kind === "menu") startFlow(r.getAttribute("data-t"));
                else if (kind === "cho") { st.v[curId()] = r.getAttribute("data-o"); advance(false); }
                else if (kind === "counter") { if (st.cback) show("menu"); else counterAct(r.getAttribute("data-k")); }
                else { var g = (st.list === "kaf" ? KAF : RULES)[+r.getAttribute("data-g")]; st.tTitle = T(g[0], g[1]); st.tBody = T(g[2], g[3]) + "\n\n" + T(DISC[0], DISC[1]); st.tHtml = null; st.tBack = "list"; show("text"); }
            }
        } else if (kind === "num") {
            var d = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (d >= 0) press(String(d));
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 11; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }   /* v8.8.3: pad LTR, buttons bar RTL */
            else if (c === K.DOWN) setFocus(f < 8 ? f + 3 : (f < 11 ? 11 : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < 11 ? f - 3 : 9));
            else if (c === K.ENTER) { if (f < 11) press(PAD[f]); else advance(f === 11); }
        } else if (kind === "text") {
            if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140;
        } else if (kind === "week") {
            var rtl = ar();
            if (c === 405) { show("dailyMode"); return; }
            if (st.quickFocus) { if(c===K.ENTER){show("dailyMode");return;} if(c===K.DOWN){st.quickFocus=false;st.quick.classList.remove("is-focused");cellFocus(st.f);} return; }
            if (c === K.UP && st.f % 5 === 0 && st.cells.length) { st.quickFocus=true;st.quick.classList.add("is-focused");for(var qi=0;qi<st.cells.length;qi++)st.cells[qi].classList.remove("is-focused");return; }
            if (c === K.DOWN) weekMove(0, 1); else if (c === K.UP) weekMove(0, -1);
            else if (c === K.RIGHT) weekMove(rtl ? -1 : 1, 0); else if (c === K.LEFT) weekMove(rtl ? 1 : -1, 0);
            else if (c === K.ENTER) tickCell();
        } else {
            if ((kind === "result" || kind === "cert") && c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
            if ((kind === "result" || kind === "cert") && c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
            /* v8.8.3: the buttons row is RTL, so LEFT/RIGHT follow the screen, not the index */
            if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1); else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
            else if (c === K.ENTER) {
                if (st.cback) { show("menu"); return; }
                var act = st.resBtn && st.resBtn[f];
                if (act === "menu") show("menu"); else if (act === "close") close();
                else if (act === "about") { st.tTitle = mode === "track" ? T("عن متابعة الصلوات", "About prayer tracking") : T("عن القضاء والكفارة", "About qada and kaffara"); st.tHtml = aboutHtml(); st.tBack = st.kind; show("text"); }
                else if (act === "week") show("week",st.dailyCell || 0);
                else if (act === "start") { if (startCounter()) show("counter"); }
                else if(act==="poster")openPoster();
                else if(act==="week")show("week");
                else if(act==="restartGo"){try{APL.trackStore.restart();var tc3=todayCell(tstate());st.wk=tc3.wk;show("week",tc3.cell);}catch(errR){foot0(T("تعذر الحفظ","Could not save"));}}
                else if(["solo","congregation","mosque"].indexOf(act)>=0){try{APL.trackStore.allToday(act);APL.trackStore.certificate();var tc2=todayCell(tstate());st.wk=tc2.wk;show("week",tc2.cell);}catch(err){foot0(T("تعذر الحفظ","Could not save"));}}
            }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(m, done) {
        if(m==="track"&&!APL.trackStore){APL.lazyLoad("js/track-store.js",function(ok){if(ok)open(m,done);});return;}
        if(m==="track"){try{APL.trackStore.load();}catch(err){if(APL.toast)APL.toast(T("تعذّر فتح بيانات المتابعة بأمان. لم يُحذف شيء.","Tracking data could not be opened safely. Nothing was deleted."));return;}if(APL.toast&&(APL.trackStore.recovered||APL.trackStore.skipped)){var rc=APL.trackStore.recovered,skc=APL.trackStore.skipped||0,mgd=!!APL.trackStore.migrated,msg=T("تنبيه: ","Notice: ");if(rc)msg+=T("وُجد سجل متابعة تالف","A damaged tracking record was found")+(rc==="unkept"?T(" وتعذّر حفظ نسخة منه (التخزين ممتلئ أو معطّل)"," and a copy of it could not be kept (storage full or blocked)"):T(" وحُفظت نسخة منه"," and a copy of it was kept"));if(rc&&skc)msg+=T("، وتم تخطي ",", and ")+num(skc)+T(" خلية قديمة غير مفهومة"," unreadable old cells were skipped");else if(skc)msg+=T("تم تخطي ","")+num(skc)+T(" خلية قديمة غير مفهومة","Unreadable old cells were skipped");msg+=(rc||skc)?(mgd?T(". نُقل ما يمكن قراءته من السجل القديم، ولم يُحذف شيء من أصوله.",". What could be read was carried over from the old record; its originals were not deleted."):T(". لم يمكن استرجاع شيء، فبدأ السجل فارغاً.",". Nothing could be recovered, so the record started empty.")):"";if(msg)APL.toast(msg);APL.trackStore.recovered=null;APL.trackStore.skipped=0;}}
        ensureCss(); if (box) close();
        mode = m; st = { kind: "menu", items: [], f: 0, v: {}, done: done };
        box = el("div", "qd-box apl-gbox"); var head = el("div", "qd-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "qd-body"); foot = el("div", "qd-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".qd-row") || t.closest(".qd-btn") || t.closest(".qd-c")) : t, i = st.items.indexOf(host); if (i >= 0) { if (st.kind === "week") cellFocus(i); else setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        if (mode === "track") autoRun(); else if (autoGet().on) { if (APL.trackStore) autoRun(); else APL.lazyLoad("js/track-store.js", function (ok) { if (ok && box && st && st.kind === "menu") { autoRun(); show("menu", st.f); } }); }
        show("menu");
        if(mode==="track")dayTimer=global.setInterval(function(){if(st&&st.kind==="week"&&st.viewDay!==ymd(new Date())&&!(APL.trackViewer&&APL.trackViewer.active))startFlow("table");},30000);
    }
    function close() {
        if (!box) return;
        if(dayTimer){global.clearInterval(dayTimer);dayTimer=null;}
        if(APL.trackViewer&&APL.trackViewer.active)APL.trackViewer.close();
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.qada = { open: function (d) { open("qada", d); }, close: close };
    APL.tracker = { open: function (d) { open("track", d); }, close: close };
})(window);
