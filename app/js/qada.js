/* qada.js - two windows for the Prayer and Quran page (lazy-loaded): "Qada and kaffara" (missed-prayer counter and plan, fasting qada / fidya / kaffara
   calculator, guides, About) and "Prayer tracking" (a 40-day table of the five prayers, with a completion certificate, About).
   Remote only: arrows, OK, Back, digits; ChannelUp/Down (427/428) = Skip on questions, previous/next week in the table.
   Everything is kept on this device only (localStorage). Arabic / English follow APL.lang. Guidance only, not a fatwa; not reviewed by a scholar.
   Both windows use the shared frosted-glass window class apl-gbox. */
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
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }
    function grp(t) { var a = String(t), o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o; }
    function num(x) { return dg(grp(String(Math.round(x)))); }
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { var s = JSON.stringify(v); global.localStorage.setItem(k, s); return global.localStorage.getItem(k) === s; } catch (e) { return false; } }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function ymd(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    /* v8.9.108 (review 1): the tracker writes its days on the city's day (APL.today, js/timers.js) while the
       automatic adding counted with the device's date, so on a TV set to another zone it could add prayers for a
       day that had not ended, or skip one. One day for both. */
    function todayIso() {
        var t = "";
        try { t = (typeof APL !== "undefined" && APL.today) ? String(APL.today() || "") : ""; } catch (e) { t = ""; }
        return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ymd(new Date());
    }
    function parseYmd(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
    function dayDiff(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000); }
    function addDays(d, n) { var r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; }

    var QKEY = "apl.qada.state";
    var PN = [["الفجر", "Fajr"], ["الظهر", "Dhuhr"], ["العصر", "Asr"], ["المغرب", "Maghrib"], ["العشاء", "Isha"]];
    var DAYS = 40, WEEK = 7, TOTAL = DAYS * 5;

    /* ---------- texts: the user's notes would go in these arrays (structure ready, empty for now) ---------- */
    var NOTES_QADA = [], NOTES_TRACK = [];   /* [[ar title, en title, [lines of text]]], shown first on the About page when filled */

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
            "عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً، مع قضاء اليوم. والكفارة عن كل يوم حصل فيه ذلك عند جمهور العلماء.",
            "Free a slave; if he cannot, fast two months in a row; if he cannot, feed sixty poor people; and the day is also made up. Most scholars say it is due for each such day.", false],
        ["الأكل أو الشرب عمداً في رمضان", "Eating or drinking on purpose in Ramadan",
            "اللي أكل أو شرب عمداً في نهار رمضان من غير عذر عليه التوبة وقضاء اليوم عند الشافعية والحنابلة. وعند الحنفية والمالكية عليه كمان الكفارة الكبرى.",
            "Whoever ate or drank on purpose in a day of Ramadan without an excuse owes repentance and making up the day, per Shafi'i and Hanbali. Hanafi and Maliki add the major kaffara.", true],
        ["مقدار الفدية ومن تجب عليه", "The fidya amount, and who owes it",
            "الفدية إطعام مسكين عن كل يوم. قدّرها جمهور العلماء بمُدّ من الطعام (حوالي ٠٫٧٥ كجم)، وقدّرتها اللجنة الدائمة للإفتاء في السعودية بنصف صاع، أي حوالي ١٫٥ كجم من الأرز أو غالب قوت البلد، والحاسبة تستخدم هذا التقدير لأنه الأحوط. ولو حابب تطلعها فلوس اكتب القيمة المعلنة في بلدك.\n\nواللي عليه الفدية هو العاجز عن الصيام عجزاً دائماً، زي كبير السن اللي مايقدرش يصوم والمريض بمرض مزمن لا يُرجى شفاؤه. ده بيطعم عن كل يوم مسكين ومافيش عليه قضاء.",
            "Fidya is feeding one poor person per day. Most scholars measure it as a mudd (about 0.75 kg); the Saudi Permanent Committee measured it as half a sa', about 1.5 kg of rice or the staple food, and the calculator uses this measure as the careful choice.\n\nIt is due on whoever is permanently unable to fast, such as the elderly who cannot fast and the chronically ill with no hoped-for cure: one poor person fed per day, with no make-up.", true],
        ["قضاء الصيام وتأخيره", "Making up fasts, and delaying them",
            "يُستحب قضاء رمضان بدري، ويجوز تأخيره لحد قبل رمضان اللي بعده. لو أخّرته من غير عذر لحد ما دخل رمضان التاني، فعند المالكية والشافعية والحنابلة تقضي وتطعم مسكيناً عن كل يوم، وعند الحنفية القضاء بس. ولو التأخير بعذر زي مرض مستمر، فالقضاء بس.",
            "Making up Ramadan early is recommended, and delaying it until before the following Ramadan is allowed. Delayed without an excuse until another Ramadan came: Maliki, Shafi'i and Hanbali say make up the days and feed a poor person for each; Hanafi says make-up only. If the delay had a continuing excuse such as illness, make-up only.", true],
        ["الحامل والمرضع: قضاء ولا فدية؟", "Pregnancy and nursing: make-up or fidya?",
            "عليها القضاء عند جمهور العلماء. ولو أفطرت خوفاً على الجنين أو الرضيع وحده، فعند الشافعية والحنابلة تقضي وتطعم مسكيناً عن كل يوم، وعند الحنفية تقضي فقط.",
            "She makes up the days, per most scholars. If she broke the fast out of fear for the child alone, Shafi'i and Hanbali say she makes up the days and feeds a poor person for each; Hanafi says make-up only.", true],
        ["هل يجوز صيام القضاء متفرقاً؟", "Can the make-up fasts be split?",
            "نعم، يجوز قضاء رمضان متتابعاً أو متفرقاً، والتتابع أفضل. ويُستحب المبادرة بالقضاء قبل رمضان الجاي. أما صيام الكفارة فلازم يكون شهرين متتابعين.",
            "Yes: Ramadan make-up may be fasted in a row or split up, in a row being better, and starting before the next Ramadan is recommended. Kaffara fasting, though, must be two months in a row.", false],
        ["الفرق بين القضاء والفدية والكفارة", "Qada, fidya and kaffara: the difference",
            "اللي فطر أيام من رمضان عليه واحد من تلات حاجات، وده بيتحدد بسبب الإفطار:\nالقضاء: صيام يوم مكان كل يوم فطرته. ده على اللي فطر بعذر مؤقت زي المرض والسفر والحيض والنفاس، وعلى الحامل والمرضع.\nالفدية: إطعام مسكين عن كل يوم بدل الصيام. ده على العاجز عن الصيام عجزاً دائماً، زي كبير السن والمريض بمرض مزمن.\nالكفارة: عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً. وهي كفارة الجماع في نهار رمضان، مع قضاء اليوم.",
            "Whoever broke days of Ramadan owes one of three things, decided by the reason. Make-up: fasting a day for each day missed, for a temporary excuse (illness, travel, period, postnatal) and for pregnancy and nursing. Fidya: feeding a poor person per day instead of fasting, for the permanently unable such as the elderly and the chronically ill. Kaffara: free a slave, else fast two months in a row, else feed sixty poor people; it is the kaffara of intercourse in a day of Ramadan, with the day made up.", false],
        ["كفارة الظهار والقتل الخطأ", "Zihar and accidental killing",
            "الظهار أن يقول الرجل لزوجته «أنتِ عليَّ كظهر أمي» أو ما يشبهه من تشبيهها بمحرم نسباً، وكان طلاقاً في الجاهلية فحرّمه الإسلام وجعل له كفارة. وهي ذاتها كفارة الإفطار في رمضان على الترتيب: عتق رقبة مؤمنة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً؛ وتجب قبل أن يعود إلى زوجته (يمسّها)، وهذا فارق مهم عن كفارة الإفطار. وأحكام الظهار دقيقة، فللحالات المعقدة استشر عالماً ثقة.\n\nوالقتل الخطأ إزهاق الروح بغير قصد كحادث سيارة، وفيه ثلاثة: الدية تُدفع لأهل القتيل (قدّرها الفقهاء بمئة من الإبل أو ما يعادلها)، والكفارة عتق رقبة مؤمنة فإن لم يجد فصيام شهرين متتابعين ولم يُذكر فيها الإطعام لقطعية النص، والتوبة الصادقة. وهذه حالات خاصة اسأل فيها دار الإفتاء.",
            "Zihar is a man telling his wife \"you are to me like my mother's back\" or likening her to a blood-relative he may not marry; it counted as divorce before Islam, so Islam forbade it and set a kaffara for it. It is the same as the Ramadan kaffara, in order: free a believing slave, else fast two months in a row, else feed sixty poor people; and it is due before he returns to his wife, an important difference from the fasting kaffara. Zihar rulings are delicate, so complex cases need a trusted scholar.\n\nAccidental killing is taking a life without intent, such as a car accident, and three things are due: the blood money paid to the victim's family (the scholars set it at one hundred camels or their equal), the kaffara of freeing a believing slave, else fasting two months in a row, feeding not being an option here since the text is decisive, and sincere repentance. These are special cases: ask Dar al-Ifta.", false]
    ];
    var SRC_Q = ["المصادر: صفحات حاسبة الكفارة وحاسبة قضاء الصيام على أحد المواقع المتخصصة، وعداد قضاء الصلوات على موقع للتقويم الهجري، وصفحة قضاء الصلوات في تطبيق طريقتي، ومقال متتبع القضاء في تطبيق Deeny. أُخذت منها ترتيب الأسئلة وأقوال الجمهور وخلافهم، وكتبنا الشرح بصياغتنا. لم نتحقق منها بأنفسنا من كتب الفقه ولم تُراجع من عالم.",
        "Sources: the kaffara calculator and fasting-qada calculator pages on a specialist website, the prayer qada counter on a Hijri-calendar website, the missed-prayers page of the Tariqati app and the qada-tracker article of the Deeny app. We took from them the order of the questions and the majority view and the disagreements, and wrote the text in our own words. We did not check them ourselves against the fiqh books and no scholar reviewed them."];
    var DISC = ["إرشاد وليس فتوى، ولم يراجعه عالم. لحالتك الخاصة اسأل دار الإفتاء أو عالماً موثوقاً.", "Guidance, not a fatwa, not reviewed by a scholar. For your own case ask Dar al-Ifta or a trusted scholar."];

    /* ---------- CSS ---------- */
    var CSS = ".qd-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".qd-head{padding:28px 56px 8px}.qd-head h1{margin:0;font-size:46px;color:#d9a184}.qd-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".qd-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.qd-body h2{margin:6px 0 10px;font-size:34px}.qd-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".qd-btns{display:flex;margin-top:12px}.qd-btns>*+*{margin-inline-start:28px}.qd-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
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
    /* window header: while the fasting calculator runs it carries the reference site's title and intro verbatim */
    function title() {
        if (mode === "track") return T("متابعة الصلوات", "Prayer tracking");
        if (st && (st.kind === "num" || st.kind === "cho" || st.kind === "result")) {
            if (st.type === "fast") return T("حاسبة قضاء الصيام والفدية والكفارة", "Fasting qada, fidya and kaffara calculator");
            if (st.type === "oath") return T("كفارة اليمين", "Oath kaffara");
        }
        return T("القضاء والكفارة", "Qada and kaffara");
    }
    function sub() {
        if (mode === "track") return T("٤٠ يوماً من يوم بدايتك · صورة وشهادة إتمام · بلا إنترنت", "40 days from your start day · picture and completion certificate · offline");
        if (st && (st.kind === "num" || st.kind === "cho" || st.kind === "result")) {
            if (st.type === "fast") return T("اكتب عدد الأيام اللي فطرتها وسببها، وهتعرف عليك قضاء ولا فدية ولا كفارة، وبكام، وإزاي تقضيهم قبل رمضان الجاي.", "Enter the days you broke the fast and the reason, and you will know whether you owe make-up, fidya or kaffara, the cost, and how to make them up before the next Ramadan.");
            if (st.type === "oath") return T("كم يميناً نقضت وما يلزمك من إطعام أو كسوة أو صيام", "How many oaths you broke and what is due: feeding, clothing or fasting");
        }
        return T("إرشاد · يعمل بلا إنترنت", "Guidance · works offline");
    }
    function foot0(t) { foot.textContent = t; }
    function row(html, attrs) { var r = el("div", "qd-row", html); if (attrs) for (var k in attrs) r.setAttribute(k, attrs[k]); st.items.push(r); return r; }
    function buttons(list, small) { var bar = el("div", "qd-btns"); list.forEach(function (t, i) { var b = el("div", "qd-btn", esc(t)); if (small && i === list.length - 1) b.style.cssText = "flex:0 0 auto;font-size:24px;padding:10px 22px;align-self:center"; st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); fitAboveBar(); }
    /* The scrolling content ends where the button row starts, measured from the row itself: a guessed reserve, or a
       height in per cent, let the last row sit under the buttons on a TV, where the fonts are taller than a desktop's. */
    /* stop the box at the last whole line, never through the middle of one */
    function snapLast(t, h) {
        var ch = t.children; if (!ch || !ch.length) return h;
        var cs = getComputedStyle(t), r = t.getBoundingClientRect();
        var off = r.top + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.paddingTop) || 0) - t.scrollTop;
        var best = 0;
        for (var i = 0; i < ch.length; i++) {
            var c = ch[i]; if (!c.offsetHeight) continue;
            var b = c.getBoundingClientRect().bottom - off;
            if (b <= h + 1) best = b; else break;
        }
        return best > 60 ? Math.floor(best) : h;
    }
    function fitAboveBar(t) {
        t = t || st.txtEl; if (!t) return;
        function fit() {
            var cs = getComputedStyle(t), pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
            var bar = body.querySelector(".qd-btns"), h = body.clientHeight - t.offsetTop - (bar ? bar.offsetHeight + 14 : 100) - pad;
            if (h > 60) { var sh = snapLast(t, h); t.style.height = sh + "px"; t.style.marginBottom = (h - sh) + "px"; }
        }
        fit(); setTimeout(fit, 0);   /* again once the layout has settled: a redraw or a font swap can move the row */
    }
    function ABT() { return mode === "track" ? T("عن المتابعة", "About") : T("عن القضاء", "About"); }

    /* ---------- state ---------- */
    function validQ(q) {
        if (!q || typeof q !== "object" || Array.isArray(q)) return false;
        if (!Array.isArray(q.rem) || q.rem.length !== 5) return false;
        var i; for (i = 0; i < 5; i++) if (typeof q.rem[i] !== "number" || !isFinite(q.rem[i]) || q.rem[i] < 0 || q.rem[i] !== Math.floor(q.rem[i])) return false;
        if (!Array.isArray(q.hist)) return false;
        for (i = 0; i < q.hist.length; i++) { var h = q.hist[i]; if (!(typeof h === "number" && (h === 9 || (h >= 0 && h <= 4 && h === Math.floor(h)))) && !(typeof h === "string" && /^[fm][0-4]+$/.test(h))) return false;   /* v8.9.108 (B60): "m" = a bulk entry of several prayers */ }
        if (typeof q.tot !== "number" || !isFinite(q.tot) || q.tot < 0) return false;
        if (typeof q.per !== "number" || !isFinite(q.per) || q.per < 0) return false;
        return true;
    }
    var BAD_KEEP = 3;
    function pruneBad() {
        var ls = global.localStorage, pre = QKEY + ".bad.", keys = [], i, k;
        try {
            for (i = 0; i < ls.length; i++) { k = ls.key(i); if (k && k.indexOf(pre) === 0) keys.push(k); }
            keys.sort(function (a, b) { return (parseInt(a.slice(pre.length), 10) || 0) - (parseInt(b.slice(pre.length), 10) || 0); });
            while (keys.length > BAD_KEEP) ls.removeItem(keys.shift());
        } catch (e) {}
    }
    function qstate() {
        var raw, q;
        try { raw = global.localStorage.getItem(QKEY); if (raw === null) return null; q = JSON.parse(raw); } catch (e) { q = null; }
        if (!validQ(q)) {
            try {
                if (raw !== undefined && raw !== null) {
                    global.localStorage.setItem(QKEY + ".bad." + Date.now(), raw);
                    pruneBad();   /* v8.9.108 (audit): keep only the newest 3 damaged copies; the one just saved always stays */
                }
            } catch (e2) {}
            return null;   /* leave the original untouched if the copy cannot be kept */
        }
        return q;
    }
    function tstate() { try { return APL.trackStore.view(); } catch (e) { return null; } }
    function tdone(s) { var n = 0, k; for (k in s.done) if (s.done[k]) n++; return n; }


    /* ---------- optional: add missed prayers to the qada counter (off by default, the user turns it on) ---------- */
    var AKEY = "apl.qada.auto";
    function autoGet() { var a = lsGet(AKEY, null); return a && a.on === true && typeof a.upto === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.upto) && ymd(parseYmd(a.upto)) === a.upto ? a : { on: false, upto: "" }; }
    function seenOf(a) { return a && typeof a.seen === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.seen) ? a.seen : ""; }
    function toast(a, e) { if (APL.toast) APL.toast(T(a, e)); }
    function autoToggle() {
        var a = autoGet(), n;
        if (a.on) n = lsSet(AKEY, { on: false, upto: "" }); else n = lsSet(AKEY, { on: true, upto: ymd(addDays(parseYmd(todayIso()), -1)), seen: todayIso() });
        if (!n) { toast("تعذر حفظ الإعداد.", "Could not save the setting."); return; }
        toast(a.on ? "أُوقفت الإضافة التلقائية للصلوات الفائتة." : "فُعّلت الإضافة التلقائية. تُحسب الأيام من الغد، ولا يُضاف شيء من الأيام السابقة.", a.on ? "Automatic adding is off." : "Automatic adding is on. Counting starts tomorrow; nothing from earlier days is added.");
    }
    /* each past day after 'upto' (up to yesterday, at most the last 40): every prayer not ticked adds 1 to that prayer's qada count */
    function autoRun() {
        var a = autoGet(); if (!a.on || !APL.trackStore) return 0;
        var anchor = parseYmd(todayIso()), yest = ymd(addDays(anchor, -1)), tdy = ymd(anchor), seen = seenOf(a);
        /* v8.9.108 (audit): the clock or the date went BACK (today is before the last day this ran, or the mark is ahead of
           yesterday). It used to return 0 for ever and in silence, with the mark ahead of the real date. Now: one line says so,
           and the mark and the last-seen day are set to the real date, so the adding continues from there. */
        if ((seen && tdy < seen) || a.upto > yest) {
            lsSet(AKEY, { on: true, upto: a.upto > yest ? yest : a.upto, seen: tdy });
            toast("تاريخ الجهاز رجع لورا؛ ضُبطت علامة الإضافة التلقائية على اليوم الحقيقي.", "The device date went back; the automatic-add mark was reset to the real date.");
            return 0;
        }
        if (a.upto >= yest) { if (seen !== tdy) lsSet(AKEY, { on: true, upto: a.upto, seen: tdy }); return 0; }
        var days; try { days = APL.trackStore.load().days; } catch (e) { return 0; }
        var raw = null; try { raw = global.localStorage.getItem(QKEY); } catch (e1) { return 0; }
        var q = raw === null ? { rem: [0, 0, 0, 0, 0], tot: 0, per: 5, start: todayIso(), hist: [] } : qstate();
        if (!q) { toast("تعذرت قراءة عدّاد القضاء، لم يُضف شيء ولم يُحذف شيء.", "Could not read the qada counter; nothing was added or deleted."); return 0; }
        var d = parseYmd(a.upto), first = addDays(anchor, -(DAYS - 1)); if (d < first) d = first;
        var added = 0, k, p, r, m = 0;
        for (d = addDays(d, d === first ? 0 : 1); ymd(d) <= yest; d = addDays(d, 1)) {
            r = days[ymd(d)] || {};
            for (p = 0; p < 5; p++) if (!(r[p] && r[p].done)) { q.rem[p]++; added++; }
        }
        for (k = 0; k < 5; k++) if (q.rem[k] > m) m = q.rem[k];
        if (q.tot < m) q.tot = m;
        /* v8.9.108 (audit): the date mark is written BEFORE the counter. The other way round, a counter that saved with a mark
           that did not meant the same days were added again on the next run, on top of what was already there. If the
           counter then fails, the mark is put back so the days are tried again, never counted twice. */
        if (!lsSet(AKEY, { on: true, upto: yest, seen: tdy })) { toast("تعذر حفظ علامة اليوم، لم يُضف شيء.", "Could not save the date mark; nothing was added."); return 0; }
        if (added && !lsSet(QKEY, q)) {
            lsSet(AKEY, a);
            toast("تعذر حفظ العدّاد، لم يُضف شيء.", "Could not save the counter; nothing was added.");
            return 0;
        }
        if (added) toast("أُضيفت " + dg(added) + " صلاة فائتة إلى عدّاد القضاء.", dg(added) + " missed prayers were added to your qada counter.");
        return added;
    }

    /* ---------- menus ---------- */
    var QMENU = [
        ["calc", "حساب الصلوات الفائتة وخطة القضاء", "Count missed prayers and plan the make-up", "سنين وشهور وأيام ← العدد وخطة يومية", "Years, months, days: the total and a daily plan"],
        ["counter", "عدّاد القضاء الخاص بي", "My qada counter", "تابع المتبقي من كل صلاة", "Follow what is left of each prayer"],
        ["fast", "حاسبة قضاء الصيام والفدية والكفارة", "Fasting qada, fidya and kaffara calculator", "قضاء ولا فدية ولا كفارة، وبكام، وإزاي تقضيهم قبل رمضان الجاي", "Make-up, fidya or kaffara, the cost, and how to finish before the next Ramadan"],
        ["oath", "كفارة اليمين", "Oath kaffara", "كم يميناً نقضت وما يلزمك من إطعام أو كسوة أو صيام", "How many oaths you broke and what is due: feeding, clothing or fasting"],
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
            if (t[0] === "auto") { var on = autoGet().on; t = [t[0], "إضافة الصلوات الفائتة تلقائياً إلى القضاء: " + (on ? "مفعّل" : "متوقف"), TX("Add missed prayers to qada automatically: ") + TX(on ? "On" : "Off"), on ? "كل صلاة لم تعلّمها في يوم مضى تُضاف إلى عدّاد القضاء. OK للإيقاف." : "متوقف افتراضياً. عند التفعيل تُضاف الصلوات غير المعلّمة في الأيام التالية فقط، لا الأيام السابقة. OK للتفعيل.", on ? "Each prayer you did not tick on a past day is added to your qada counter. OK to turn off." : "Off by default. When on, prayers left unticked on later days are added, never earlier days. OK to turn on."]; }
            var r = el("div", "qd-row", "<div>" + esc(T(t[1], t[2])) + esc(extra) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r);
        });
        list.style.height = "80%"; list.className += " qd-compact";
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    function remain(q) { var n = 0, i; for (i = 0; i < 5; i++) n += q.rem[i]; return n; }
    /* v8.9.108 (audit B53): an optional daily goal (1-5 make-up prayers) and today's progress.
       The goal is a target only; it never changes the plan rate or any count. */
    function qGoal(q) { return q && q.goal >= 1 && q.goal <= 5 ? q.goal : 0; }
    function qToday(q) {
        if (!q) return 0;
        var t = todayIso();   /* v8.9.108: the city's day, like the prayer times */
        if (!q.today || q.today.d !== t) q.today = { d: t, n: 0 };
        return q.today.n || 0;
    }
    function bumpToday(q, n) { qToday(q); q.today.n = Math.max(0, (q.today.n || 0) + n); }

    /* ---------- number questions and choices ---------- */
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "<"];
    /* the price field also gets a "." key (12.5 a kilo); every other field stays whole numbers */
    function padKeys() { return curId() === "price" ? PAD.concat(["."]) : PAD; }
    var F = {
        y: [["كم سنة فاتتك فيها الصلاة؟", "How many years of prayers did you miss?"], 0, "اختياري (الافتراضي صفر). تُحسب السنة ٣٦٥ يوماً والشهر ٣٠ يوماً تقريباً.", "Optional (default 0). A year counts as 365 days and a month as 30 days, approximately."],
        m: [["وكم شهراً إضافياً؟", "And how many extra months?"], 0, "اختياري، يمكنك التخطي (الافتراضي صفر).", "Optional, you can skip (default 0)."],
        d: [["وكم يوماً إضافياً؟", "And how many extra days?"], 0, "اختياري، يمكنك التخطي (الافتراضي صفر). ابدأ العد من البلوغ أو من توقفك عن الصلاة.", "Optional, you can skip (default 0). Count from puberty or from when you stopped praying."],
        per: [["كم صلاة قضاء تصلي يومياً غير الفرائض؟", "How many make-up prayers a day, besides the obligatory ones?"], 5, "اختياري، يمكنك التخطي (الافتراضي ٥، أي يوم كامل كل يوم). الصفر يُعدّ ٥.", "Optional, you can skip (default 5, one full day each day). Entering 0 counts as 5."],
        n: [["كم عدد الأيام اللي فطرتها؟", "How many days did you break the fast?"], 1, "اختياري، يمكنك التخطي (الافتراضي ١).", "Optional, you can skip (default 1)."],
        oathn: [["كم عدد الأيمان المنقوضة؟", "How many broken oaths?"], 1, "اختياري، يمكنك التخطي (الافتراضي ١).", "Optional, you can skip (default 1)."],
        /* label and hint verbatim from the reference calculator */
        price: [["قيمة إطعام مسكين ليوم واحد (اختياري)", "The cost of feeding one poor person for one day (optional)"], 70, "بعملة بلدك. الافتراضي ٧٠ (تخطي يستخدمه)، غيّره لسعر بلدك، واكتب ٠ لو عايز الكمية بالكيلو بس.", "In your country's currency. The default is 70 (Skip uses it); change it to your local price, or enter 0 for kilos only."]
    };
    /* the five reasons and their order match the reference calculator (ahsebli.com) word for word; oaths left this window and have their own calculator */
    var DEFC = { reason: "temp", late: "no" };
    var CH = {
        reason: [["ما سبب الإفطار؟", "What is the reason?"], [
            ["temp", "عذر مؤقت: مرض أو سفر أو حيض أو نفاس", "A temporary excuse: illness, travel, period, postnatal"],
            ["preg", "حمل أو رضاعة", "Pregnancy or nursing"],
            ["perm", "عجز دائم: كبر سن أو مرض مزمن", "Permanent inability: old age or chronic illness"],
            ["jima", "جماع في نهار رمضان", "Intercourse in a day of Ramadan"],
            ["eat", "أكل أو شرب عمداً بغير عذر", "Ate or drank on purpose, without an excuse"]], "اختر الأقرب لحالتك. الأحكام تختلف بين المذاهب وسنذكر الخلاف. اختياري؛ التخطي يبقي العذر المؤقت الافتراضي.", "Choose the closest to your case. Schools differ and we state where. Optional; Skip keeps the default temporary excuse."],
        late: [["أخّرت القضاء لحد ما دخل رمضان تاني من غير عذر؟", "Did you delay the make-up until another Ramadan came, without an excuse?"], [
            ["no", "لا", "No"],
            ["yes", "نعم، أخّرت بلا عذر", "Yes, I delayed without an excuse"]], "عند المالكية والشافعية والحنابلة يُطعم مسكين عن كل يوم مع القضاء، وعند الحنفية القضاء فقط. اختياري؛ التخطي يبقي «لا».", "Maliki, Shafi'i and Hanbali: a poor person is fed per day besides the make-up; Hanafi: make-up only. Optional; Skip keeps No."]
    };
    var FLOW = { calc: ["y", "m", "d", "per"], fast: ["reason", "n", "late", "price"], oath: ["oathn", "price"] };
    /* the late question does not apply to permanent inability (no make-up to delay), so it drops out of the path */
    function flowIds() { var f = FLOW[st.type]; return (st.type === "fast" && st.v.reason === "perm") ? f.filter(function (x) { return x !== "late"; }) : f; }
    function curId() { return flowIds()[st.qi]; }
    function qtitle(q) { return dg(st.qi + 1) + "/" + dg(flowIds().length) + "  " + T(q[0][0], q[0][1]); }
    function drawNum() {
        var id = curId(), q = F[id];
        body.appendChild(el("h2", "", esc(qtitle(q))));
        st.disp = el("div", "qd-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        padKeys().forEach(function (k) { var b = el("div", "qd-btn", k === "<" ? (APL.lang === "ar" ? "حذف" : (APL.tx ? APL.tx("Delete") : "Delete")) : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "qd-btns"), sk = el("div", "qd-btn", esc(T("تخطي", "Skip"))), nx = el("div", "qd-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        body.appendChild(el("div", "qd-ban", esc(T(q[2], q[3]))));
        st.f0 = 4; refreshNum();
        foot0(T("أرقام الريموت أو الأزرار · ▲▼◀▶ · OK · رجوع · CH: تخطي", "Remote digits or buttons · ▲▼◀▶ · OK · Back · CH: Skip"));
    }
    function refreshNum() { var v = st.v[curId()] || "", i = v.indexOf("."); st.disp.textContent = v ? dg(i < 0 ? grp(v) : grp(v.slice(0, i)) + v.slice(i)) : dg("0"); }
    function press(k) { var id = curId(), v = st.v[id] || ""; if (k === "<") v = v.slice(0, -1); else if (k === ".") { if (id !== "price" || v.indexOf(".") >= 0 || v.length > 6) return; v = (v || "0") + "."; } else if (v.length < 8) v = (v === "0" ? "" : v) + k; st.v[id] = v; refreshNum(); }
    function drawCho() {
        var id = curId(), q = CH[id];
        body.appendChild(el("h2", "", esc(qtitle(q))));
        var list = el("div", "qd-list"); list.style.height = "70%"; body.appendChild(list);
        q[1].forEach(function (o, i) { var r = el("div", "qd-row", "<div>" + esc(T(o[1], o[2])) + (o[0] === (st.v[id] || DEFC[id]) ? " \u2713" : "") + "</div>"); r.setAttribute("data-o", o[0]); r.style.fontSize = "30px"; r.style.padding = "12px 24px"; st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "qd-ban", esc(T(q[2], q[3]))));
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي", "▲▼ move · OK select · Back · CH: Skip"));
    }
    function showQ() { show(CH[curId()] ? "cho" : "num"); }
    function V(id) { var x = parseFloat(st.v[id] || ""); if (!(x >= 0)) x = F[id][1]; return x; }
    function advance(skip) {
        var id = curId();
        if (skip) st.v[id] = CH[id] ? DEFC[id] : "";
        if (st.qi + 1 < flowIds().length) { st.qi++; showQ(); } else show("result");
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
        /* v8.9.108 (review 4/19): the pad takes up to 8 digits, so a slip like 999 in the days box became a
           4,995-prayer plan with nothing on screen saying the number is suspicious. Over forty years it says so. */
        if (days > 14610) h += '<div class="qd-ban qd-warn">' + esc(T("الرقم كبير جدًا (أكثر من ٤٠ سنة). راجع المدة قبل ما تبدأ العدّاد.", "That is a very large period (over 40 years). Check it before starting the counter.")) + "</div>";
        h += '<div class="qd-ban qd-warn">' + esc(T("تقدير. إن شككت فخذ بما يغلب على ظنك. لا تُحسب أيام الحيض والنفاس. " + DISC[0], "An estimate. If unsure, take what you think most likely. Do not count days of period or postnatal bleeding. " + DISC[1])) + "</div>";
        return h;
    }
    /* half a sa' of food per poor person (the Saudi Permanent Committee's measure, the careful choice): about 1.5 kg;
       the majority's mudd is about 0.75 kg. The kilos are always shown, with or without a price, like the reference calculator. */
    var KG_HALF_SAA = 1.5, KG_MUDD = 0.75;
    function num1(x) { return dg(String(Math.round(x * 10) / 10)); }
    function kg(c, perPoor) { return T(" نحو ", " about ") + num1(c * KG_HALF_SAA) + T(" كجم من الأرز أو غالب قوت البلد (نصف صاع " + (perPoor ? "عن كل مسكين" : "عن اليوم") + "، وهو الأحوط؛ وعند الجمهور مُدّ نحو ", " kg of rice or the staple food (half a sa' " + (perPoor ? "per poor person" : "a day") + ", the careful choice; the majority's mudd is about ") + num1(c * KG_MUDD) + T(" كجم)", " kg)"); }
    /* days left until 1 Ramadan on this device's own Hijri calendar (0 when unknown) */
    function daysToRamadan() {
        try {
            if (!APL.islamic || !APL.islamic.toHijri) return 0;
            var t = new Date(), i, h;
            for (i = 0; i < 380; i++) { h = APL.islamic.toHijri(t.getFullYear(), t.getMonth() + 1, t.getDate()); if (h && h.m === 9 && h.d === 1) return i; t.setDate(t.getDate() + 1); }
        } catch (e) {}
        return 0;
    }
    function planLine(h, n) {
        var weeks = Math.ceil(n / 2);
        h += '<div class="qd-abi">' + esc(T("الخطة: لو صمت الاثنين والخميس تنتهي في نحو ", "The plan: fasting Mondays and Thursdays finishes them in about ")) + "<b>" + num(weeks) + "</b>" + esc(T(" أسابيع.", " weeks."));
        var d2r = daysToRamadan();
        if (d2r > 0) h += esc(T(" والمتاح حتى رمضان القادم نحو ", " The time left until the next Ramadan is about ")) + "<b>" + num(d2r) + "</b>" + esc(T(" يوماً.", " days."));
        return h + "</div>";
    }
    function fastResult() {
        var r = st.v.reason || "temp", n = Math.round(V("n")), p = V("price"), late = st.v.late === "yes", h = "";
        if (n < 1) return '<div class="qd-ban qd-warn">' + esc(T("لم تُدخل أي أيام، فلا شيء يُحسب.", "No days were entered, so nothing is calculated.")) + "</div>";
        function cost(c) { return p > 0 ? " (" + num(c * p) + esc(T(" بعملة بلدك", " in your currency")) + ")" : ""; }
        function line(t) { h += '<div class="qd-abi">' + t + "</div>"; }
        var bn = "<b>" + num(n) + "</b>";
        if (r === "perm") {
            line(esc(T("الفدية: إطعام ", "Fidya: feed ")) + bn + esc(T(" مسكيناً (مسكين عن كل يوم)، ولا قضاء عليك.", " poor people (one for each day), and no make-up.")) + cost(n));
            line(esc(T("الكمية بالكيلو:", "The amount in kilos:")) + esc(kg(n)) + esc(T(" وتقدر تطعمهم مرة واحدة أو على أيام.", " You can feed them at once or over days.")));
        } else {
            if (r === "eat") line(esc(T("التوبة وقضاء ", "Repentance and making up ")) + bn + esc(T(" يوماً.", " days.")));
            else line(esc(T("القضاء: صيام ", "Make-up: fast ")) + bn + esc(T(" يوماً قبل رمضان القادم، متتابعاً أو متفرقاً.", " days before the next Ramadan, in a row or spread out.")));
            if (r === "preg") line("* " + esc(T("إن كان الإفطار خوفاً على الجنين أو الرضيع وحده: عند الشافعية والحنابلة مع القضاء إطعام مسكين عن كل يوم (", "If the fast was broken out of fear for the child alone: Shafi'i and Hanbali add feeding a poor person per day (")) + bn + esc(kg(n)) + cost(n) + esc(T(")، وعند الحنفية القضاء فقط.", "); Hanafi: make-up only.")));
            if (r === "eat") line("* " + esc(T("عند الحنفية والمالكية مع القضاء الكفارة الكبرى عن كل يوم (عتق رقبة، فإن لم يجد فصيام شهرين متتابعين، فإن لم يستطع فإطعام ستين مسكيناً)، أي ", "Hanafi and Maliki add the major kaffara for each day (free a slave, else fast two months in a row, else feed sixty poor people), that is ")) + "<b>" + num(n * 60) + "</b>" + esc(T(" مسكيناً", " poor people")) + esc(kg(n * 60, true)) + cost(n * 60) + esc(T(" إن اخترت الإطعام. وعند الشافعية والحنابلة التوبة والقضاء بلا كفارة.", " if you choose feeding. Shafi'i and Hanbali: repentance and make-up only.")));
            if (r === "jima") {
                line(esc(T("الكفارة عن كل يوم على الترتيب: عتق رقبة، فإن لم يجد فصيام شهرين متتابعين (صيام الكفارة ", "Kaffara for each day, in order: free a slave, else fast two months in a row (kaffara fasting: ")) + "<b>" + num(n * 60) + "</b>" + esc(T(" يوماً، كل ٦٠ متتابعة)، فإن لم يستطع فإطعام ستين مسكيناً عن كل يوم، أي ", " days, each sixty in a row), else feed sixty poor people per day, that is ")) + "<b>" + num(n * 60) + "</b>" + esc(T(" مسكيناً", " poor people")) + esc(kg(n * 60, true)) + cost(n * 60) + esc(T(" إن كان الإطعام.", " if it is feeding.")));
                line("* " + esc(T("للحنفية كفارة واحدة إن تكرر الإفطار في رمضان واحد ما لم يُكفِّر بينهما، وعند المالكية الكفارة على التخيير لا الترتيب، فقد يكون العدد أقل. اسأل مختصاً.", "Hanafis count one kaffara if the breaking is repeated in the same Ramadan before expiating, and the Maliki kaffara is a free choice, not an order, so the number may be lower. Ask a specialist.")));
            }
            if (late) line("* " + esc(T("فدية التأخير: مع القضاء إطعام ", "The delay fidya: besides the make-up, feed ")) + bn + esc(T(" مسكيناً (مسكين عن كل يوم)", " poor people (one for each day)")) + esc(kg(n)) + cost(n) + esc(T(" عند المالكية والشافعية والحنابلة، وعند الحنفية القضاء فقط بلا فدية.", " per Maliki, Shafi'i and Hanbali; Hanafi: make-up only, no fidya.")));
            h = planLine(h, n);
        }
        if (r === "eat" || r === "jima") {
            var kf = kafGet(), kfg = kafGap(kf);
            var kline = kf.day ? (esc(T("صيام الكفارة المتتابع: ", "The kaffara fast in a row: ")) + "<b>" + num(kf.day) + "</b>" + esc(T(" من ٦٠ يوماً", " of 60 days")))
                               : esc(T("صيام الكفارة المتتابع: لسه ما بدأتش (٦٠ يوماً)", "The kaffara fast in a row: not started yet (60 days)"));
            if (kafBack(kf)) kline += esc(T(" · ساعة الجهاز أقدم من آخر يوم مسجّل، اضبط التاريخ والوقت.", " · the device clock is earlier than the last recorded day: set the date and time."));
            else if (kfg === 0) kline += esc(T(" · سجّلت النهاردة", " · today is recorded"));
            else if (kfg > 1) kline += esc(T(" · فيه فجوة من آخر يوم مسجّل (" + dg(kf.at) + ")، فالتتابع اتقطع — ابدأ العدّ من جديد.", " · there is a gap since the last recorded day (" + kf.at + "), so the run is broken: restart the count."));
            h += '<div class="qd-abi">' + kline + "</div>";
        }
        h += '<div class="qd-ban qd-warn">' + esc(T("التقدير حسب قول الجمهور وما اشتهر من الخلاف. " + DISC[0], "Based on the majority view and the best-known differences. " + DISC[1])) + "</div>";
        return h;
    }
    /* kaffara for broken oaths: its own path, separate from the fasting window, like the reference site */
    function oathResult() {
        var n = Math.round(V("oathn")), p = V("price"), h = "";
        if (n < 1) return '<div class="qd-ban qd-warn">' + esc(T("لم تُدخل عدد الأيمان، فلا شيء يُحسب.", "No oaths were entered, so nothing is calculated.")) + "</div>";
        function cost(c) { return p > 0 ? " (" + num(c * p) + esc(T(" بعملة بلدك", " in your currency")) + ")" : ""; }
        h += '<div class="qd-abi">' + esc(T("كفارة اليمين لكل يمين: إطعام عشرة مساكين من أوسط ما تطعم أهلك", "For each oath: feed ten poor people from the average of what you feed your family")) + esc(kg(10, true)) + cost(10) + esc(T("، أو كسوتهم، أو عتق رقبة؛ فإن عجزت فصيام ثلاثة أيام.", ", or clothe them, or free a slave; if unable, fast three days.")) + "</div>";
        if (n > 1) h += '<div class="qd-abi">' + esc(T("الإجمالي عن ", "The total for ")) + "<b>" + num(n) + "</b>" + esc(T(" أيمان إن كان إطعاماً: ", " oaths, if feeding: ")) + "<b>" + num(10 * n) + "</b>" + esc(T(" مسكيناً", " poor people")) + esc(kg(10 * n, true)) + cost(10 * n) + ".</div>";
        h += '<div class="qd-ban qd-warn">' + esc(T("لا كفارة في لغو اليمين بلا قصد، والتتابع في الصيام الأحوط. " + DISC[0], "An unintended oath has no kaffara; fasting the days in a row is the careful way. " + DISC[1])) + "</div>";
        return h;
    }
    function drawResult() {
        body.appendChild(el("h2", "", esc(T("النتيجة", "Result"))));
        var d = el("div", "qd-txt", st.type === "calc" ? calcResult() : (st.type === "oath" ? oathResult() : fastResult())); d.style.height = "62%"; body.appendChild(d); st.txtEl = d; moreCue(d);
        if (st.type === "calc") { buttons([T("ابدأ العدّاد بهذه الأرقام", "Start the counter with these"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["start", "menu", "close"]; }
        else if (st.type === "fast" && (st.v.reason === "eat" || st.v.reason === "jima")) { buttons([T("سجّل يوم كفارة", "Record a kaffara day"), T("ابدأ العدّ من جديد", "Restart the count"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["kafday", "kafreset", "menu", "close"]; }
        else { buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"]; }
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function startCounter() {
        var c = st.calc; if (!c || !c.days) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("لا شيء لبدئه: أدخل مدة فائتة أولاً.", "Nothing to start: enter a missed period first.")); return false; }
        var prevC = lsGet(QKEY, null); if (prevC && !lsSet(QKEY + ".prev", prevC) && typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ نسخة من العدّاد السابق.", "Could not keep a copy of the previous counter."));   /* the earlier counter is kept, never silently lost */
        if (!lsSet(QKEY, { rem: [c.days, c.days, c.days, c.days, c.days], tot: c.days, per: c.per || 5, start: ymd(new Date()), hist: [], goal: qGoal(prevC) })) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ العدّاد، قد لا يبقى هذا التغيير.", "Could not save the counter; this change may not be kept.")); return false; }
        return true;
    }

    /* ---------- kaffara fasting in a row (v8.9.108, audit B60) ----------
       The kaffara fast is sixty days in a row, so a plain number of days is not enough: this keeps the day you are on
       and the day you last recorded, refuses to count past sixty, refuses to count the same day twice, and says the
       run is broken when there is a gap. Nothing is ever counted automatically. */
    var KAFKEY = "apl.qada.kaf";
    function kafGet() {
        var k = lsGet(KAFKEY, null);
        if (!k || typeof k !== "object" || Array.isArray(k)) return { day: 0, at: "" };
        var d = Math.round(+k.day); if (!isFinite(d) || d < 0) d = 0; if (d > 60) d = 60;
        var at = (typeof k.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k.at)) ? k.at : "";
        var ts = +k.ts; if (!isFinite(ts) || ts <= 0) ts = 0;
        return { day: d, at: at, ts: ts };
    }
    var SAME_DAY_MS = 20 * 3600000;   /* a record made less than 20 hours after the last one is the same fasting day, even past midnight */
    /* the device date is earlier than the last recorded day: the TV clock went back or was reset */
    function kafBack(k) { if (!k.at) return false; var a = parseYmd(k.at); return !!a && parseYmd(ymd(new Date())) < a; }
    function kafGap(k) {
        if (!k.at) return -1; var a = parseYmd(k.at); if (!a) return -1;
        var g = Math.round((parseYmd(ymd(new Date())) - a) / 86400000), dt = k.ts ? Date.now() - k.ts : -1;
        if (g === 1 && dt >= 0 && dt < SAME_DAY_MS) return 0;
        return g;
    }
    function kafRecord() {
        var k = kafGet(), g = kafGap(k);
        if (k.day >= 60) { toast("خلصت الستين يوماً المتتابعة، تقبل الله. لو بدأت كفارة جديدة اضغط «ابدأ العدّ من جديد».", "You have finished the sixty days in a row, may Allah accept it. If you are starting a new kaffara, press Restart the count."); return false; }
        if (kafBack(k)) { toast("ساعة الجهاز أقدم من آخر يوم مسجّل (" + dg(k.at) + ")، فلم يُسجَّل يوم جديد. اضبط تاريخ ووقت التلفزيون.", "The device clock is earlier than the last recorded day (" + k.at + "), so no new day was recorded. Set the TV date and time."); return false; }
        if (g === 0) { toast("سجّلت النهاردة خلاص.", "Today is already recorded."); return false; }
        if (g > 1) { toast("فيه فجوة من آخر يوم مسجّل (" + dg(k.at) + ")، فالتتابع اتقطع. ابدأ العدّ من جديد.", "There is a gap since the last recorded day (" + k.at + "), so the run is broken. Restart the count."); return false; }
        if (!lsSet(KAFKEY, { day: k.day + 1, at: ymd(new Date()), ts: Date.now() })) { toast("تعذر حفظ عدّاد الكفارة، قد لا يبقى هذا التغيير.", "Could not save the kaffara count; this change may not be kept."); return false; }
        return true;
    }
    function kafReset() {
        if (!lsSet(KAFKEY, { day: 0, at: "" })) { toast("تعذر حفظ عدّاد الكفارة، قد لا يبقى هذا التغيير.", "Could not save the kaffara count; this change may not be kept."); return false; }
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
        var _g = qGoal(q), _t = qToday(q);
        body.appendChild(el("div", "qd-abn", esc(T("النهاردة: ", "Today: ")) + "<b>" + num(_t) + "</b>" + (_g ? esc(T(" من ", " of ")) + "<b>" + num(_g) + "</b>" + (_t >= _g ? esc(T(" · تم هدف اليوم", " · today's goal is met")) : "") : "")));
        var list = el("div", "qd-list qd-compact"); list.style.height = "80%"; body.appendChild(list);
        PN.forEach(function (p, i) { var r = el("div", "qd-row", "<div>" + esc(T(p[0], p[1])) + "</div><div class='qd-v'>" + num(q.rem[i]) + "</div>"); r.setAttribute("data-k", String(i)); st.items.push(r); list.appendChild(r); });
        var _gr = el("div", "qd-row", "<div>" + esc(T("هدف اليوم (صلوات قضاء)", "Today's goal (make-up prayers)")) + "</div><div class='qd-v'>" + (_g ? num(_g) : esc(T("بدون", "Off"))) + "</div>");
        _gr.setAttribute("data-k", "goal"); st.items.push(_gr); list.appendChild(_gr);
        [["b5", T("سجّل ٥ صلوات مرة واحدة", "Record 5 prayers at once")], ["b10", T("سجّل ١٠ صلوات مرة واحدة", "Record 10 prayers at once")], ["full", T("صلّيت يوماً كاملاً (خمس صلوات)", "Prayed a full day (five prayers)")], ["undo", T("تراجع عن آخر تسجيل", "Undo the last tick")], ["back", T("رجوع للقائمة", "Back to the menu")]].forEach(function (b) { var r = el("div", "qd-row", "<div>" + esc(b[1]) + "</div>"); r.setAttribute("data-k", b[0]); st.items.push(r); list.appendChild(r); });
        foot0(T("▲▼ للتنقل · OK = صلّيت واحدة · OK على الهدف لتغييره · رجوع", "▲▼ move · OK = prayed one · OK on the goal to change it · Back"));
    }
    function counterAct(k) {
        var q = qstate(); if (!q) return;
        var i;
        if (k === "back") { show("menu"); return; }
        if (k === "undo") { var last = q.hist.pop(); if (last !== undefined) { if (last === 9) { for (i = 0; i < 5; i++) q.rem[i]++; bumpToday(q, -5); } else if (typeof last === "string") { for (i = 1; i < last.length; i++) q.rem[+last.charAt(i)]++; bumpToday(q, -(last.length - 1)); } else { q.rem[last]++; bumpToday(q, -1); } } }
        else if (k === "goal") { var gg = qGoal(q) + 1; q.goal = gg > 5 ? 0 : gg; if (!lsSet(QKEY, q) && typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ الهدف، قد لا يبقى هذا التغيير.", "Could not save the goal; this change may not be kept.")); show("counter", st.f); return; }
        else if (k === "b5" || k === "b10") {
            /* v8.9.108 (audit B60): record several prayers in one press. It takes one of each prayer in turn (two rounds at most),
               which is how a make-up day is usually prayed, and stops at the number asked for; the marker keeps the exact prayers so Undo puts them back. */
            var want = k === "b10" ? 10 : 5, got = "", gi, round;
            for (round = 0; round < 2 && got.length < want; round++) for (gi = 0; gi < 5 && got.length < want; gi++) if (q.rem[gi] > 0) { q.rem[gi]--; got += gi; }
            if (!got) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("لا توجد صلوات متبقية لتسجيلها.", "No prayers are left to record.")); return; }
            q.hist.push("m" + got); bumpToday(q, got.length);
            if (got.length < want && typeof APL !== "undefined" && APL.toast) APL.toast(T("سُجّل ", "Recorded ") + got.length + T(" فقط: المتبقي أقل من المطلوب.", " only: less is left than you asked for."));
        }
        else if (k === "full") { var fm = ""; for (i = 0; i < 5; i++) if (q.rem[i] > 0) { q.rem[i]--; fm += i; } if (!fm) { if (typeof APL !== "undefined" && APL.toast) APL.toast(T("لا توجد صلاة متبقية لتسجيل يوم كامل.", "No prayers are left to record a full day.")); return; } q.hist.push(fm.length === 5 ? 9 : "f" + fm); bumpToday(q, fm.length); }
        else { i = +k; if (q.rem[i] > 0) { q.rem[i]--; q.hist.push(i); bumpToday(q, 1); } else if (typeof APL !== "undefined" && APL.toast) APL.toast(T("هذه الصلاة انتهت، لم يتبقَّ منها شيء.", "That prayer is already done; nothing is left of it.")); }
        if (q.hist.length > 60) q.hist.shift();
        if (!lsSet(QKEY, q) && typeof APL !== "undefined" && APL.toast) APL.toast(T("تعذر حفظ العدّاد، قد لا يبقى هذا التغيير.", "Could not save the counter; this change may not be kept.")); show("counter", st.f);
    }

    /* ---------- guides and About ---------- */
    function drawList() {
        var arr = st.list === "kaf" ? KAF : RULES;
        body.appendChild(el("h2", "", esc(st.list === "kaf" ? T("دليل الكفارات", "Kaffara guide") : T("دليل قضاء الصلاة", "Prayer qada guide"))));
        var list = el("div", "qd-list"); list.style.height = "66%"; body.appendChild(list);
        arr.forEach(function (g, i) { var r = el("div", "qd-row", "<div>" + esc(T(g[0], g[1])) + (g[4] ? " <span class='qd-abx'>*</span>" : "") + "</div>"); r.setAttribute("data-g", String(i)); st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "qd-ban qd-warn", esc(T(DISC[0], DISC[1]))));
        foot0(T("▲▼ للتنقل · OK للقراءة · رجوع    * = اختلف العلماء", "▲▼ move · OK to read · Back    * = scholars differ"));
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "qd-txt", st.tHtml || esc(st.tBody).replace(/\n/g, "<br>")); d.style.height = st.tHtml ? "80%" : "66%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function aboutHtml() {
        var h = '<div>', notes = mode === "track" ? NOTES_TRACK : NOTES_QADA;
        if(mode==="track") h+='<div class="qd-abi">'+esc(T("حديث الأربعين: رواه الترمذي (٢٤١) عن أنس. حسّنه الألباني بمجموع طرقه في السلسلة الصحيحة (٢٦٥٢)، وضعّفه آخرون. يشترط الجماعة وإدراك التكبيرة الأولى. هذا السجل لا يتحقق منهما، ولا يثبت تحقق الثواب المذكور. المصدر: موقعا حديث متخصصان.", "Forty-day hadith: al-Tirmidhi 241, from Anas. Al-Albani graded it hasan through combined chains (al-Silsilah al-Sahihah 2652); others graded it weak. It concerns congregation and catching the first takbir. This record verifies neither and does not certify the promised reward. Sources: two specialist hadith websites."))+"</div>";
        if (notes.length) {
            h += '<div class="qd-abp">' + esc(T("الجزء الأول: ملاحظاتك", "Part 1: your notes")) + "</div>";
            notes.forEach(function (s) { h += '<div class="qd-abh">' + esc(LT(s, 0, 1)) + "</div>"; s[2].forEach(function (t) { h += '<div class="qd-abi" dir="rtl" lang="ar">' + esc(t) + "</div>"; }); });
            h += '<div class="qd-abp">' + esc(T("الجزء الثاني: معلومات إضافية منّا", "Part 2: more information, added by us")) + "</div>";
        }
        h += '<div class="qd-abn">' + esc(T("هذا الشرح بصياغتنا من المراجع المذكورة في آخر الصفحة، وليس من كلامك. * تعني أن العلماء اختلفوا.", "This text is ours, written from the sources named at the end, not your words. \u2696 means scholars differ.")) + "</div>";
        function sec(t, b, tag, diff) { h += '<div class="qd-abh">' + esc(t) + '<span class="qd-abt">' + esc(T("إضافة منّا", "Added by us")) + "</span>" + (tag ? '<span class="qd-abt">' + esc(tag) + "</span>" : "") + (diff ? '<span class="qd-abx">' + esc(T("* اختلف العلماء", "* Scholars differ")) + "</span>" : "") + '</div><div class="qd-abi">' + esc(b) + "</div>"; }
        if (mode === "track") {
            sec(T("ما هذه النافذة؟", "What is this window?"), T("جدول من ٤٠ يوماً لخمس صلوات في اليوم (٢٠٠ صلاة). تضع علامة على كل صلاة تصلّيها، ويحفظ الجدول على هذا الجهاز فقط. تبدأ الأربعون من أول يوم تسجّل فيه، ولو سبت المتابعة أربعة أيام أو أكتر ورجعت، تبدأ أربعون جديدة من يوم رجوعك. ولو خلصت أيام الأربعين والسجل لسه مش مكتمل وانت لسه بتسجّل، تبدأ أربعون جديدة من يومك الحالي، والصفحة بتفتح دايماً على يومك الحالي في المتابعة. وفي زرار «البدء من جديد» في القائمة لو حبيت تبدأ في أي وقت. الأيام الأقدم محفوظة ولا تُمسح عند بدء أربعين جديدة.", "A table of 40 days with five prayers a day (200 prayers). You tick each prayer you pray; the table is kept on this device only. The forty days start from the first day you record. If you leave the tracking for four days or more and come back, a fresh forty starts from the day you return. If the forty days pass with the record incomplete while you are still recording, a fresh forty starts from your current day; the page always opens on your current day in the tracking, and a Start over button in the menu restarts them any time. Older records remain saved when a new forty begins."), "", false);
            sec(T("الشهادة", "The certificate"), T("إذا علّمت الصلوات الـ٢٠٠ في نافذة الأربعين الحالية تظهر شهادة إتمام بتاريخ أول وآخر يوم فيها. هي شهادة شخصية من تسجيلك أنت، وليست وثيقة رسمية من أي جهة. الصورة متاحة كل يوم، والشهادة تبقى محفوظة بتاريخ الإتمام بعد أن تُنال (تُحفظ آخر ١٠٠ شهادة).", "When all 200 prayers in the current forty-day window are ticked, a completion certificate appears with its first and last dates. It is a personal certificate from your own record, not an official document from any body. The picture is available every day; once earned, the certificate stays, with its completion dates (the last 100 certificates are kept)."), "", false);
            sec(T("زر الخمس اليوم", "The all-five button"), T("زر «سجّل الصلوات الخمس اليوم» (الأصفر) يعلّم الصلوات الخمس كلها لليوم بالطريقة التي تختارها، حتى التي لم يدخل وقتها بعد. استخدمه آخر اليوم، أو علّم الخلايا واحدة واحدة.", "The \"Record all five prayers today\" button (Yellow) ticks all five prayers of today in the mode you pick, including any whose time has not started yet. Use it at the end of the day, or tick cells one by one."), "", false);
            sec(T("إضافة الصلوات الفائتة إلى القضاء (اختيارية)", "Adding missed prayers to qada (optional)"), T("إعداد متوقف افتراضياً تفعّله أنت من قائمة المتابعة أو قائمة القضاء. عند تفعيله تُضاف إلى عدّاد القضاء كل صلاة لم تعلّمها في يوم مضى، ابتداءً من الغد، ولا يُضاف شيء من الأيام السابقة للتفعيل. اليوم الذي لم يُسجَّل فيه شيء تُعدّ صلواته فائتة. تعليم صلاة بعد إضافتها لا يُنقصها من العدّاد، فعدّلها من العدّاد. هذه أداة حساب فقط ولا تغيّر حكماً شرعياً.", "A setting that is off by default and that you turn on yourself, in the tracking or the qada menu. When on, every prayer you did not tick on a past day is added to your qada counter, from tomorrow on; nothing from days before you turned it on is added. A day with nothing recorded counts as missed. Ticking a prayer after it was added does not take it off the counter; adjust it in the counter. This is a counting tool only and changes no ruling."), "", false);
            sec(T("الصلاة هي المسؤولية الأولى", "Prayer comes first"), T("الجدول وسيلة للمواظبة، وهو لا يغني عن أداء الصلاة في وقتها. وإذا كان عليك قضاء صلوات فائتة فاستخدم نافذة «القضاء والكفارة» لحسابه ومتابعته.", "The table is a way to keep going; it does not replace praying on time. If you owe missed prayers, use the \u201cQada and kaffara\u201d window to count and follow them."), "", false);
            sec(T("ما ليس فيها", "What is not included"), T("لا تذكّر بالأذان، ولا تحسب الوقت، ولا ترسل بياناتك إلى أحد، تُنشأ الصورة داخل الجهاز دون رفع، ولا يوجد تنزيل للهاتف أو USB ولا مزامنة بين الأجهزة.", "No adhan reminders, no prayer times, nothing sent to anyone, the picture is generated on-device, with no phone or USB download and no sync between devices."), "", false);
            h += '<div class="qd-abn" style="margin-top:20px">' + esc(T("الفكرة من جدول متابعة مصوّر لأربعين يوماً، والتنفيذ والكلام من عندنا. والمراجع العامة عن تتبع القضاء: تطبيق طريقتي ومقال Deeny. لم تُراجع من عالم.", "The 40-day table idea comes from a tracking chart; the build and the wording are ours. General references on tracking make-up prayers: the Tariqati app page and the Deeny article. Not reviewed by a scholar.")) + "</div>";
        } else {
            sec(T("ما في هذه النافذة؟", "What is in this window?"), T("حساب الصلوات الفائتة وخطة يومية للقضاء، وعدّاد خاص بك يُحفظ على هذا الجهاز، وحاسبة لقضاء الصيام والفدية والكفارة بعدد الأيام مع الكمية بالكيلو وقيمة الإطعام وخطة لإنهائها قبل رمضان، وحاسبة منفصلة لكفارة اليمين، ودليلان لأحكام قضاء الصلاة والكفارات.", "A missed-prayer count and a daily make-up plan, a counter of your own kept on this device, a calculator for fasting make-up, fidya and kaffara with the amount in kilos, the feeding cost and a plan to finish before Ramadan, a separate oath-kaffara calculator, and two guides to the rulings."), "", false);
            RULES.forEach(function (g) { sec(LT(g, 0, 1), LT(g, 2, 3), T("قضاء الصلاة", "Prayer qada"), g[4]); });
            KAF.forEach(function (g) { sec(LT(g, 0, 1), LT(g, 2, 3), T("كفارات", "Kaffara"), g[4]); });
            sec(T("ما ليس فيها", "What is not included"), T("لا تتضمن قيمة الفدية الرسمية (تدخلها أنت من إعلان دار الإفتاء)، ولا أحكام فوائت الصلاة لمن غاب عقله أو أُغمي عليه، ولا الحج والنذر والقتل الخطأ بتفصيل، ولا تحقق من كتب كل مذهب. ولم يراجعها عالم.", "It does not include the official fidya value (you enter it from Dar al-Ifta's announcement), rulings on missed prayers for someone who lost consciousness or reason, details of Hajj, vows and accidental killing, or a check against each school's books. No scholar reviewed it."), "", false);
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
        if (today >= DAYS) _bn += esc(T(" · اكتملت الأربعون، الشهادة في القائمة أو ابدأ من جديد", " · the 40 days are complete; the certificate is in the menu, or start over"));
        body.appendChild(el("div", "qd-abn", _bn));
        /* v8.9.108 (audit B61): a "today" bar that stays pinned at the top of the week. It says which day of the forty
           this is and how many of the five are recorded, and it is still there while you scroll the cells, so you never
           have to remember where today's row was. Clicking it jumps to today's cell (and to its week). */
        var tb = todayBar(s, first, n, today);
        var tbar = el("div", "qd-todaybar");
        tbar.style.cssText = "position:sticky;top:0;z-index:4;display:flex;gap:14px;align-items:center;justify-content:space-between;padding:9px 14px;margin:2px 0 6px;border-radius:12px;border:1px solid rgba(232,182,76,.55);background:rgba(232,182,76,.14);font-size:23px";
        tbar.appendChild(el("span", "", esc(tb.text)));
        if (tb.jump) { tbar.style.cursor = "pointer"; tbar.onclick = function () { var tc = todayCell(tstate()); if (tc) show("week", tc.cell); }; }
        body.appendChild(tbar);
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
    /* what the pinned bar says: the day number, how many of the five are recorded, and whether today is on this week */
    function todayBar(s, first, n, today) {
        if (!s || today < 0) return { text: T("النهاردة: الأربعون لسه ما بدأتش", "Today: the forty days have not started"), jump: false, day: 0, done: 0 };
        var day = Math.min(DAYS, today + 1), done = 0, p;
        for (p = 0; p < 5; p++) if (s.done && s.done[(today) + "-" + p]) done++;
        var inView = today >= first && today < first + n;
        var text = T("النهاردة: يوم " + dg(day) + " من ٤٠", "Today: day " + dg(day) + " of 40") + " · " + T(dg(done) + " من ٥ مسجّلة", dg(done) + " of 5 recorded");
        if (!inView) text += T(" · في أسبوع تاني (اضغط للانتقال)", " · on another week (press to jump)");
        return { text: text, jump: true, day: day, done: done };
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

    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }
    function drawCert() {
        var s = tstate(), done = s ? tdone(s) : 0, earned = null;
        if (s && done >= TOTAL) {
            /* the date on the certificate is the day it was earned (saved by certificate()), not today's date:
               read the saved record for this window back, or the end date changes every time the page opens */
            try {
                APL.trackStore.certificate();
                var saved = APL.trackStore.load().certificates || [];
                for (var ci = saved.length - 1; ci >= 0; ci--) { if (saved[ci].start === s.start) { s.finished = saved[ci].end; break; } }
            } catch (e0) {}
        }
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
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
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
        if (t === "calc" || t === "fast" || t === "oath") { st.type = t; st.qi = 0; st.v = {}; showQ(); return; }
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
    /* track-viewer takes only two states (Arabic or the English branch), so French is sent as "en" on purpose:
   English is the French fallback and it renders correctly. When a French poster exists, pass "fr" and teach track-viewer the third state. */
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
            var PN_ = padKeys().length;
            if (d >= 0) press(String(d));
            else if (c === 190 || c === 110) press(".");
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= PN_; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }   /* v8.8.3: pad LTR, buttons bar RTL */
            else if (c === K.DOWN) setFocus(f < PN_ - 3 ? f + 3 : (f < PN_ ? PN_ : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < PN_ ? f - 3 : 9));
            else if (c === K.ENTER) { if (f < PN_) press(padKeys()[f]); else advance(f === PN_); }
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
                else if (act === "kafday") { if (kafRecord()) show("result"); }
                else if (act === "kafreset") { if (kafReset()) { toast("تم تصفير عدّاد الكفارة.", "The kaffara count is back to zero."); show("result"); } }
                else if(act==="poster")openPoster();
                else if(act==="restartGo"){try{APL.trackStore.restart();var tc3=todayCell(tstate());st.wk=tc3.wk;show("week",tc3.cell);}catch(errR){foot0(T("تعذر الحفظ","Could not save"));}}
                else if(["solo","congregation","mosque"].indexOf(act)>=0){try{APL.trackStore.allToday(act);APL.trackStore.certificate();var tc2=todayCell(tstate());st.wk=tc2.wk;show("week",tc2.cell);}catch(err){foot0(T("تعذر الحفظ","Could not save"));}}
            }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(m, done) {
        if(m==="track"&&!APL.trackStore){APL.lazyLoad("js/track-store.js",function(ok){if(ok)open(m,done);else if(APL.toast)APL.toast(T("تعذّر فتح هذه الصفحة","Couldn't open this page"),true);});return;}
        if(m==="track"){try{APL.trackStore.load();}catch(err){if(APL.toast)APL.toast(T("تعذّر فتح بيانات المتابعة بأمان. لم يُحذف شيء.","Tracking data could not be opened safely. Nothing was deleted."));return;}if(APL.toast&&(APL.trackStore.recovered||APL.trackStore.skipped)){var rc=APL.trackStore.recovered,skc=APL.trackStore.skipped||0,mgd=!!APL.trackStore.migrated,msg=T("تنبيه: ","Notice: ");if(rc)msg+=T("وُجد سجل متابعة تالف","A damaged tracking record was found")+(rc==="unkept"?T(" وتعذّر حفظ نسخة منه (التخزين ممتلئ أو معطّل)"," and a copy of it could not be kept (storage full or blocked)"):T(" وحُفظت نسخة منه"," and a copy of it was kept"));if(rc&&skc)msg+=T("، وتم تخطي ",", and ")+num(skc)+T(" خلية قديمة غير مفهومة"," unreadable old cells were skipped");else if(skc)msg+=T("تم تخطي ","")+num(skc)+T(" خلية قديمة غير مفهومة"," unreadable old cells were skipped");msg+=(rc||skc)?(mgd?T(". نُقل ما يمكن قراءته من السجل القديم، ولم يُحذف شيء من أصوله.",". What could be read was carried over from the old record; its originals were not deleted."):T(". لم يمكن استرجاع شيء، فبدأ السجل فارغاً.",". Nothing could be recovered, so the record started empty.")):"";if(msg)APL.toast(msg);APL.trackStore.recovered=null;APL.trackStore.skipped=0;}}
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
    APL.qada = { open: function (d) { open("qada", d); }, close: close,
        /* for the tests: the automatic adding and the day it counts on */
        _autoRun: autoRun, _autoGet: autoGet, _autoToggle: autoToggle, _todayIso: todayIso,
        /* CH = Skip on questions and previous/next week in the table; the global "CH opens Settings" hotkey yields in those kinds */
        usesChannelKeys: function () { return !!(box && st && (st.kind === "num" || st.kind === "cho" || st.kind === "week")); } };
    APL.tracker = { open: function (d) { open("track", d); }, close: close };
})(window);
