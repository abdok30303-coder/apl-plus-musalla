/* retire.js - the retirement calculator window (lazy-loaded, opened from the "أخرى" menu).
   A full port of the Financial Mentor "Ultimate Retirement Calculator" (his request, Telegram 43689464,
   confirmed 43690667 "بشكل متقن", bilingual 43691380): core plan questions one per screen, repeatable
   advanced add-screens (lump sums, post-retirement income streams, spending step-down), then the four
   outputs (projected savings, needed savings, surplus/shortfall, extra monthly saving) plus the score
   bar (Nice Start / Getting Warm / Really Close / On Track). Math lives in retire-engine.js.
   Same brown TV style, remote only, nothing leaves the device. Guidance, not financial advice. */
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
    function money(x) { return num(x) + T(" بعملتك", ""); }

    /* ---------- the core questions, one per screen (optional; Skip counts zero) ---------- */
    var F = [
        ["age", "عمرك الحالي", "Your current age", "سنك بنهاية السنة الحالية", "Your age at the end of this year", 0],
        ["retireAge", "سن التقاعد الذي تخطط له", "The age you plan to retire at", "متى تريد أن تتوقف عن العمل", "When you want to stop working", 0],
        ["expectancy", "العمر المتوقع", "Life expectancy", "حتى أي عمر تريد أن تكفي مدخراتك", "The age your savings should last to", 0],
        ["savings", "مدخراتك الحالية (بعملتك)", "Your current total savings (your currency)", "كل ما ادخرته حتى الآن للتقاعد", "Everything saved for retirement so far", 0],
        ["annualIncome", "الدخل السنوي الذي تريده بعد التقاعد (بعملتك)", "The yearly income you want in retirement (your currency)", "بقيمة اليوم؛ الحاسبة ترفعه مع التضخم", "In today's value; the calculator inflates it", 0],
        ["monthly", "ما تدخره شهرياً الآن (بعملتك)", "What you save each month now (your currency)", "مساهمتك الشهرية الثابتة", "Your fixed monthly contribution", 0],
        ["raisePct", "الزيادة السنوية في ادخارك (%)", "Yearly increase of your saving (%)", "مثلاً مع زيادة الراتب كل سنة؛ 0 بلا زيادة", "For example with a yearly raise; 0 means none", 1],
        ["roiPre", "العائد الاستثماري السنوي قبل التقاعد (%)", "Yearly investment return before retirement (%)", "متوسط متوقع؛ مثلاً 7", "Expected average; for example 7", 1],
        ["roiPost", "العائد الاستثماري السنوي بعد التقاعد (%)", "Yearly investment return after retirement (%)", "عادة أقل تحفظاً بعد التقاعد", "Usually more conservative after retirement", 1],
        ["inflPct", "معدل التضخم السنوي (%)", "Yearly inflation rate (%)", "متوسط التضخم المتوقع؛ مثلاً 3", "Expected average inflation; for example 3", 1],
        ["taxPct", "الضريبة على السحب بعد التقاعد (%)", "Tax on withdrawals in retirement (%)", "0 إن لم تكن هناك ضريبة", "0 if there is no tax", 1],
        ["estate", "ما تريد تركه عند الوفاة (بعملتك)", "What you want to leave behind (your currency)", "ميراث أو وقف؛ 0 يعني إنفاق كل شيء", "An inheritance or endowment; 0 spends everything", 0]
    ];
    var SCORES = [["بداية طيبة", "Nice Start", "#f59e0b"], ["تقترب", "Getting Warm", "#60a5fa"], ["قريب جداً", "Really Close", "#3b82f6"], ["على المسار الصحيح", "On Track", "#22c55e"]];
    var GUIDE = [
        ["ماذا تحسب هذه الحاسبة؟", "What does this calculator compute?",
            "أربعة أرقام:\n١. المدخرات المتوقعة عند التقاعد: مدخراتك الحالية تنمو بالعائد الاستثماري، ويُضاف إليها ادخارك الشهري (مع زيادته السنوية) حتى سن التقاعد، وأي دفعات لمرة واحدة.\n٢. المدخرات المطلوبة عند التقاعد: المبلغ الذي يكفي لسحب دخلك السنوي (مرفوعاً بالتضخم، وبعد خصم أي دخل آخر بعد التقاعد، ومضروباً في عكس الضريبة) حتى العمر المتوقع، مع ترك المبلغ الذي تريده.\n٣. الفائض أو العجز: الفرق بينهما.\n٤. الادخار الشهري الإضافي اللازم لتغطية العجز كاملاً.",
            "Four numbers: 1) Projected savings at retirement: your current savings growing at the investment return, plus your monthly saving (with its yearly raise) until retirement, plus any lump sums. 2) Savings needed at retirement: the amount that funds your yearly income (inflated, net of post-retirement income, grossed up for tax) until life expectancy, while leaving your desired estate. 3) The surplus or shortfall between them. 4) The extra monthly saving that would fully close the gap."],
        ["كيف تجري الحسابات؟", "How the math works",
            "قبل التقاعد: كل سنة يُضرب الرصيد في (١ + العائد) ويُضاف ادخار السنة، ثم يزيد الادخار بنسبة الزيادة السنوية.\nبعد التقاعد: كل سنة يُحسب الاحتياج = الدخل المطلوب × (١ + التضخم)^عدد السنوات، يُخصم منه أي دخل بعد التقاعد، ويُقسم الباقي على (١ - الضريبة)، ثم يُطرح من الرصيد بعد نموه بالعائد.\n«المطلوب» يوجَد بالبحث الثنائي عن الرصيد الذي ينهي عند المبلغ المطلوب تركه بالضبط.\nتقليل الاحتياج: إن فعّلته، ينخفض الدخل المطلوب بالنسبة المحددة كل عدد السنوات الذي اخترته.\nالحساب سنوي والادخار يُضاف آخر كل سنة.",
            "Before retirement: each year the balance grows by (1 + return) and the year's saving is added, then the saving grows by its yearly raise. After retirement: each year the need = wanted income x (1 + inflation)^years, minus post-retirement income, divided by (1 - tax), then taken from the balance after growth. 'Needed' is found by bisecting for the balance that ends exactly at the desired estate. Step-down: if set, the wanted income drops by the chosen percent every chosen number of years. Compounding is annual; saving is added at year end."],
        ["ما حدود هذه الحاسبة؟", "What are its limits?",
            "العائد والتضخم ثابتان في كل سنة، والواقع يتقلب. لا تراعي تسلسل العوائد (سنوات خسارة مبكرة أخطر من متأخرة). الضريبة نسبة واحدة على السحب. النتيجة تقدير تعليمي يعتمد كلياً على مدخلاتك، وليست خطة مالية ملزمة.",
            "Return and inflation are fixed every year; reality fluctuates. Sequence-of-returns risk (early losses hurt more) is not modeled. Tax is a single rate on withdrawals. The result is an educational estimate driven entirely by your inputs, not a binding financial plan."],
        ["كيف تستخدم النتيجة؟", "How to use the result",
            "إن كان «الفائض» موجباً فأنت على المسار. إن كان سالباً فلديك ثلاثة طرق: زيادة الادخار الشهري (الحاسبة تعطيك الرقم)، أو تقليل الدخل المطلوب، أو تأخير سن التقاعد. جرّب كل فكرة وشاهد أثرها فوراً بإعادة الحساب. ابدأ مبكراً؛ الفائدة المركبة تحتاج زمناً أكثر من أي شيء آخر.",
            "If the surplus is positive you are on track. If negative you have three levers: raise the monthly saving (the calculator gives the number), lower the wanted income, or retire later. Try each idea and recalculate to see its effect at once. Start early; compounding needs time more than anything."]
    ];
    var DISC = ["إخلاء مسؤولية: هذه الحاسبة أداة تعليمية للتخطيط العام، ولا تُعتبر استشارة مالية أو استثمارية متخصصة. الأرقام تقديرات تعتمد على مدخلاتك وافتراضات ثابتة. استشر مختصاً مالياً معتمداً قبل قرارات كبيرة.",
        "Disclaimer: this calculator is an educational planning tool, not professional financial or investment advice. Figures are estimates driven by your inputs and fixed assumptions. Consult a licensed adviser before major decisions."];
    var SRC = ["المصدر: حاسبة «Ultimate Retirement Calculator» على موقع financialmentor.com. نُقلت المدخلات والمخرجات والفكرة كما هي، والمعادلات موثقة في الدليل؛ العملة «بعملتك» بدل الدولار.",
        "Source: the Ultimate Retirement Calculator at financialmentor.com. Inputs, outputs and the concept carried over as they are, with the formulas documented in the guide; the currency is 'your currency' instead of dollars."];

    /* ---------- window chrome ---------- */
    var CSS = ".rt-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".rt-head{padding:28px 56px 8px}.rt-head h1{margin:0;font-size:46px;color:#d9a184}.rt-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".rt-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.rt-body h2{margin:6px 0 10px;font-size:34px}.rt-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".rt-btns{display:flex;margin-top:8px}.rt-btns>*+*{margin-inline-start:28px}.rt-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".rt-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".rt-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".rt-row small{display:block;font-size:22px;opacity:.7}.rt-ban{margin:6px 0;padding:10px 20px;font-size:24px}.rt-warn{color:#ffd9a8}.rt-list{height:100%;overflow:hidden}.rt-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".rt-out{display:flex;align-items:center;justify-content:space-between;padding:10px 22px;margin:6px 0;border-radius:14px;background:rgba(255,255,255,.06);font-size:30px}.rt-out b{color:#d9a184;direction:ltr;unicode-bidi:isolate}" +
        ".rt-segs{display:flex;gap:6px;margin:10px 0}.rt-segs i{flex:1;height:16px;border-radius:8px;background:rgba(255,255,255,.12)}.rt-segs i.on{background:#22c55e}" +
        ".rt-sclbl{display:flex;justify-content:space-between;font-size:20px;opacity:.8}" +
        ".rt-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .rt-box{background:#241818}";
    var box, headT, headS, body, foot, handler, st;
    function ensureCss() { if (document.getElementById("rt-css")) return; var s = el("style"); s.id = "rt-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("rt-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function foot0(t) { foot.textContent = t; }
    function buttons(list) { var bar = el("div", "rt-btns"); list.forEach(function (t) { var b = el("div", "rt-btn", esc(t)); st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop + host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }

    /* ---------- screens ---------- */
    var MENU = [
        ["start", "ابدأ الحساب", "Start the calculation", "١٢ سؤالاً: الأعمار والمدخرات والعائد والتضخم", "12 questions: ages, savings, return and inflation"],
        ["guide", "الدليل والأسئلة الشائعة", "Guide and FAQ", "ماذا تحسب، كيف تجري الحسابات، حدودها، وكيف تستخدم النتيجة", "What it computes, the math, its limits, and using the result"],
        ["about", "عن الحاسبة", "About the calculator", "المصدر وما ليس فيه", "The source and what it is not"]
    ];
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "rt-list"); list.style.height = "80%"; body.appendChild(list);
        MENU.forEach(function (t) { var r = el("div", "rt-row", "<div>" + esc(T(t[1], t[2])) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r); });
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<"];
    function drawNum() {
        var q = curQ(), tot = st.adv ? st.adv.length : F.length;
        body.appendChild(el("h2", "", esc(dg(st.qi + 1) + "/" + dg(tot) + "  " + T(q[1], q[2]))));
        st.disp = el("div", "rt-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "rt-btn", k === "<" ? "&#9003;" : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "rt-btns"), sk = el("div", "rt-btn", esc(T("تخطي", "Skip"))), nx = el("div", "rt-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        body.appendChild(el("div", "rt-ban", esc(T(q[3], q[4]) + T(" اختياري؛ التخطي يحسبها صفراً.", " Optional; Skip counts it as zero."))));
        st.f0 = 4; refreshNum();
        foot0(T("أرقام الريموت أو الأزرار · ▲▼◀▶ · OK · رجوع · CH: تخطي", "Remote digits or buttons · ▲▼◀▶ · OK · Back · CH: Skip"));
    }
    function curQ() { return st.adv ? st.adv[st.qi] : F[st.qi]; }
    function refreshNum() { var q = curQ(), v = st.v[q[0]] || ""; st.disp.textContent = v ? dg(grp(v)) : dg("0"); }
    function press(k) {
        var q = curQ(), v = st.v[q[0]] || "";
        if (k === "<") v = v.slice(0, -1);
        else if (k === ".") { if (q[5] && v.indexOf(".") < 0) v = (v || "0") + "."; }
        else if (v.replace(".", "").length < 9) v = (v === "0" ? "" : v) + k;
        st.v[q[0]] = v; refreshNum();
    }
    /* Advanced flows: lump (type, amount, age) and stream (annual, raise, from, to) and stepdown (every, pct) */
    var LUMP = [
        ["amount", "مبلغ الدفعة (بعملتك)", "The lump-sum amount (your currency)", "بيع عقار، ميراث، شراء سيارة كبيرة…", "A property sale, inheritance, a large purchase…", 0],
        ["age", "في أي عمر تحدث؟", "At what age does it happen?", "السنة التي تدخل أو تخرج فيها", "The year it comes in or goes out", 0]
    ];
    var STREAM = [
        ["annual", "الدخل السنوي (بعملتك)", "The yearly income (your currency)", "معاش، إيجار عقار، دخل مشروع…", "A pension, rent, business income…", 0],
        ["raisePct", "الزيادة السنوية (%)", "Yearly increase (%)", "0 تعني ثابتاً", "0 means fixed", 1],
        ["fromAge", "من عمر", "From age", "عادة سن التقاعد", "Usually the retirement age", 0],
        ["toAge", "إلى عمر (0 = حتى نهاية العمر)", "To age (0 = for life)", "آخر سنة يتوقف عندها", "The last year it stops at", 0]
    ];
    var STEP = [
        ["stepEvery", "كل كم سنة من التقاعد يقل الاحتياج؟", "Every how many retirement years does the need drop?", "مثلاً كل 5 سنوات", "For example every 5 years", 0],
        ["stepPct", "نسبة التقليل (%)", "The reduction (%)", "مثلاً 10", "For example 10", 1]
    ];
    function drawAdv() {
        body.appendChild(el("h2", "", esc(T("إضافات متقدمة (اختيارية)", "Advanced additions (optional)"))));
        var list = el("div", "rt-list"); list.style.height = "58%"; body.appendChild(list);
        [["lump", "إضافة دفعة لمرة واحدة", "Add a one-time lump sum"], ["stream", "إضافة دخل بعد التقاعد", "Add post-retirement income"], ["step", "تقليل الاحتياج مع الوقت", "Reduce the need over time"]].forEach(function (t) {
            var r = el("div", "rt-row", "<div>" + esc(T(t[1], t[2])) + "</div>"); r.setAttribute("data-a", t[0]); st.items.push(r); list.appendChild(r);
        });
        var i;
        for (i = 0; i < st.lumps.length; i++) { var L = st.lumps[i], r2 = el("div", "rt-row", "<div>" + esc((L.amount >= 0 ? T("دفعة داخلة: ", "Lump in: ") : T("دفعة خارجة: ", "Lump out: ")) + money(Math.abs(L.amount)) + T(" في عمر ", " at age ") + dg(L.age)) + "<small>" + esc(T("OK يحذفها", "OK deletes it")) + "</small></div>"); r2.setAttribute("data-d", "l" + i); st.items.push(r2); list.appendChild(r2); }
        for (i = 0; i < st.streams.length; i++) { var S = st.streams[i], r3 = el("div", "rt-row", "<div>" + esc(T("دخل: ", "Income: ") + money(S.annual) + T(" من عمر ", " from age ") + dg(S.fromAge) + (S.toAge > 0 ? T(" إلى ", " to ") + dg(S.toAge) : T(" مدى الحياة", " for life"))) + "<small>" + esc(T("OK يحذفه", "OK deletes it")) + "</small></div>"); r3.setAttribute("data-d", "s" + i); st.items.push(r3); list.appendChild(r3); }
        if (st.v.stepEvery) { var r4 = el("div", "rt-row", "<div>" + esc(T("تقليل ", "Drop ") + dg(st.v.stepPct || "0") + T("% كل ", "% every ") + dg(st.v.stepEvery) + T(" سنوات", " years")) + "<small>" + esc(T("OK يحذفه", "OK deletes it")) + "</small></div>"); r4.setAttribute("data-d", "step"); st.items.push(r4); list.appendChild(r4); }
        buttons([T("احسب النتيجة", "Compute the result")]); st.resBtn = ["result"];
        foot0(T("▲▼ للتنقل · OK للاختيار أو الحذف · رجوع", "▲▼ move · OK select or delete · Back"));
    }
    function drawType() {
        body.appendChild(el("h2", "", esc(T("نوع الدفعة", "The kind of lump sum"))));
        var list = el("div", "rt-list"); list.style.height = "60%"; body.appendChild(list);
        [["in", "دفعة داخلة (تضاف لمدخراتك)", "Money in (added to savings)"], ["out", "دفعة خارجة (تُسحب من مدخراتك)", "Money out (taken from savings)"]].forEach(function (o) {
            var r = el("div", "rt-row", "<div>" + esc(T(o[1], o[2])) + "</div>"); r.setAttribute("data-o", o[0]); st.items.push(r); list.appendChild(r);
        });
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع", "▲▼ move · OK select · Back"));
    }
    function advance(skip) {
        var q = curQ(); if (skip) st.v[q[0]] = "";
        st.qi++;
        if (st.adv) {
            if (st.qi < st.adv.length) show("num");
            else finishAdv();
        } else if (st.qi < F.length) show("num");
        else show("adv");
    }
    function finishAdv() {
        var v = st.v, kind = st.advKind;
        if (kind === "lump") { var a = parseFloat(v.amount || "") || 0, g = Math.round(parseFloat(v.age || "")) || 0; if (a > 0 && g > 0) st.lumps.push({ amount: v._sign * a, age: g }); }
        else if (kind === "stream") { var an = parseFloat(v.annual || "") || 0; if (an > 0) st.streams.push({ annual: an, raisePct: parseFloat(v.raisePct || "") || 0, fromAge: Math.round(parseFloat(v.fromAge || "")) || Math.round(parseFloat(st.v.retireAge || "")) || 0, toAge: Math.round(parseFloat(v.toAge || "")) || 0 }); }
        st.adv = null; show("adv");
    }
    function val(id) { var x = parseFloat(st.v[id] || ""); return isFinite(x) ? x : 0; }
    function drawResult() {
        var d = { age: Math.round(val("age")), retireAge: Math.round(val("retireAge")), expectancy: Math.round(val("expectancy")), savings: val("savings"), annualIncome: val("annualIncome"), monthly: val("monthly"), raisePct: val("raisePct"), roiPre: val("roiPre"), roiPost: val("roiPost"), inflPct: val("inflPct"), taxPct: val("taxPct"), estate: val("estate"), lumps: st.lumps, streams: st.streams, stepEvery: Math.round(val("stepEvery")), stepPct: val("stepPct") };
        var r = APL.retireEngine.compute(d);
        body.appendChild(el("h2", "", esc(T("نتيجة خطة التقاعد", "Your retirement plan result"))));
        var wrap = el("div", "rt-txt"); wrap.style.height = "64%";
        var h = "";
        if (!r.ok) {
            h += '<div class="rt-ban rt-warn">' + esc(T("راجع الأعمار: يجب أن يكون سن التقاعد أكبر من عمرك الحالي، والعمر المتوقع أكبر من سن التقاعد.", "Check the ages: retirement age must be above your current age, and life expectancy above the retirement age.")) + "</div>";
        } else {
            var sc = SCORES[r.score];
            h += '<div class="rt-out"><span>' + esc(T("المدخرات المتوقعة عند التقاعد", "Projected savings at retirement")) + "</span><b>" + money(r.projected) + "</b></div>";
            h += '<div class="rt-out"><span>' + esc(T("المدخرات المطلوبة عند التقاعد", "Savings needed at retirement")) + "</span><b>" + money(r.needed) + "</b></div>";
            h += '<div class="rt-out"><span>' + esc(r.surplus >= 0 ? T("الفائض", "Surplus") : T("العجز", "Shortfall")) + "</span><b style=\"color:" + (r.surplus >= 0 ? "#22c55e" : "#ef4444") + '">' + money(Math.abs(r.surplus)) + "</b></div>";
            if (r.extra > 0) h += '<div class="rt-out"><span>' + esc(T("ادخر إضافياً كل شهر لتغطية العجز", "Extra monthly saving to close the gap")) + "</span><b>" + money(r.extra) + "</b></div>";
            h += '<div class="rt-ban" style="text-align:center;font-weight:700;color:' + sc[2] + '">' + esc(T(sc[0], sc[1])) + "</div>";
            h += '<div class="rt-segs">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i <= r.score ? "on" : "") + '"></i>'; }).join("") + "</div>";
            h += '<div class="rt-sclbl"><span>' + esc(T("بداية طيبة", "Nice Start")) + "</span><span>" + esc(T("على المسار", "On Track")) + "</span></div>";
        }
        h += '<div class="rt-ban rt-warn">' + esc(T(DISC[0], DISC[1])) + "</div>";
        wrap.innerHTML = h; body.appendChild(wrap); st.txtEl = wrap; moreCue(wrap);
        buttons([T("الدليل", "Guide"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["guide", "menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function drawGuide() {
        body.appendChild(el("h2", "", esc(T("الدليل والأسئلة الشائعة", "Guide and FAQ"))));
        var list = el("div", "rt-list"); list.style.height = "66%"; body.appendChild(list);
        GUIDE.forEach(function (g, i) { var r = el("div", "rt-row", "<div>" + esc(T(g[0], g[1])) + "</div>"); r.setAttribute("data-g", String(i)); st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "rt-ban rt-warn", esc(T(DISC[0], DISC[1]))));
        foot0(T("▲▼ للتنقل · OK للقراءة · رجوع", "▲▼ move · OK to read · Back"));
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "rt-txt", esc(st.tBody).replace(/\n/g, "<br>")); d.style.height = "66%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function drawAbout() {
        var h = '<div class="rt-ban">' + esc(T("حاسبة تقاعد كاملة: خطة أساسية (الأعمار، المدخرات، الدخل المطلوب، الادخار الشهري وزيادته، العائد قبل وبعد التقاعد، التضخم، الضريبة، المبلغ المُراد تركه) وإضافات متقدمة (دفعات لمرة واحدة، دخل بعد التقاعد، تقليل الاحتياج مع الوقت)، وتُخرج المدخرات المتوقعة والمطلوبة والفائض أو العجز والادخار الشهري الإضافي مع مؤشر المسار. الأسئلة على شاشتك سؤالاً سؤالاً وكلها اختيارية، ولا يُحفظ ولا يُرسل أي رقم.", "A full retirement calculator: a core plan (ages, savings, wanted income, monthly saving and its raise, return before and after retirement, inflation, tax, the desired estate) plus advanced additions (one-time lump sums, post-retirement income, spending step-down), outputting projected and needed savings, surplus or shortfall, the extra monthly saving, and a track indicator. Questions come one per screen, all optional; no number is saved or sent.")) + "</div>";
        h += '<div class="rt-ban">' + esc(T("ما ليس فيه: لا يمثل تقلب السوق سنة بسنة ولا تفاصيل الضرائب المحلية، والنتيجة تقدير إرشادي لا خطة ملزمة.", "What it is not: no year-by-year market volatility and no local tax details; the result is a guidance estimate, not a binding plan.")) + "</div>";
        h += '<div class="rt-ban rt-warn">' + esc(T(DISC[0], DISC[1])) + "</div>";
        h += '<div class="rt-ban" style="font-size:22px;opacity:.75">' + esc(T(SRC[0], SRC[1])) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن الحاسبة", "About the calculator"))));
        var d = el("div", "rt-txt", h); d.style.height = "70%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : "en");
        st.kind = kind; st.items = []; st.txtEl = null; body.innerHTML = "";
        headT.textContent = T("حاسبة التقاعد", "Retirement Calculator");
        headS.textContent = T("خطط مدخرات تقاعدك · دفعات ومصادر دخل متقدمة · بلا إنترنت ولا يُحفظ شيء", "Plan your retirement savings · advanced lump sums and income · offline, nothing saved");
        if (kind === "menu") drawMenu(); else if (kind === "num") drawNum(); else if (kind === "adv") drawAdv();
        else if (kind === "type") drawType(); else if (kind === "result") drawResult();
        else if (kind === "guide") drawGuide(); else if (kind === "text") drawText(); else if (kind === "about") drawAbout();
        setFocus(f0 !== undefined ? f0 : (st.f0 || 0));
    }
    function startFlow(t) {
        if (t === "start") { st.v = {}; st.lumps = []; st.streams = []; st.adv = null; st.qi = 0; show("num"); return; }
        if (t === "guide") { show("guide"); return; }
        if (t === "about") { show("about"); return; }
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var _now = Date.now();
        if (e.repeat && !(c >= 48 && c <= 57) && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) { if (kind === "num") advance(true); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close();
            else if (kind === "num") { if (st.qi > 0) { st.qi--; show("num"); } else if (st.adv) { st.adv = null; show("adv"); } else show("menu"); }
            else if (kind === "type") show("adv");
            else if (kind === "text") show("guide");
            else if (kind === "result") show("adv");
            else show("menu");
            return;
        }
        if (kind === "menu" || kind === "guide" || kind === "type") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r = it[f];
                if (kind === "menu") startFlow(r.getAttribute("data-t"));
                else if (kind === "type") { st.v._sign = r.getAttribute("data-o") === "in" ? 1 : -1; st.adv = LUMP; st.advKind = "lump"; st.qi = 0; st.v.amount = ""; st.v.age = ""; show("num"); }
                else { var g = GUIDE[+r.getAttribute("data-g")]; st.tTitle = T(g[0], g[1]); st.tBody = T(g[2], g[3]); show("text"); }
            }
        } else if (kind === "adv") {
            var nb = it.length - 1;
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r2 = it[f];
                if (f >= nb) { show("result"); return; }
                var da = r2.getAttribute("data-d");
                if (da) {
                    if (da === "step") { st.v.stepEvery = ""; st.v.stepPct = ""; }
                    else if (da.charAt(0) === "l") st.lumps.splice(+da.slice(1), 1);
                    else st.streams.splice(+da.slice(1), 1);
                    show("adv"); return;
                }
                var a = r2.getAttribute("data-a");
                if (a === "step") { st.adv = STEP; st.advKind = "step"; st.qi = 0; st.v.stepEvery = ""; st.v.stepPct = ""; show("num"); }
                else if (a === "stream") { st.adv = STREAM; st.advKind = "stream"; st.qi = 0; st.v.annual = ""; st.v.raisePct = ""; st.v.fromAge = ""; st.v.toAge = ""; show("num"); }
                else show("type");
            }
        } else if (kind === "num") {
            var d = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (d >= 0) press(String(d));
            else if (c === 190 || c === 110 || c === 46) press(".");
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 12; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }
            else if (c === K.DOWN) setFocus(f < 9 ? f + 3 : (f < 12 ? 12 : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < 12 ? f - 3 : 9));
            else if (c === K.ENTER) { if (f < 12) press(PAD[f]); else advance(f === 12); }
        } else if (kind === "text" || kind === "result" || kind === "about") {
            if (kind !== "text" && st.resBtn) {
                if (c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
                if (c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
                if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1);
                else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
                else if (c === K.ENTER) { var act = st.resBtn[f]; if (act === "menu") show("menu"); else if (act === "close") close(); else if (act === "guide") show("guide"); else if (act === "result") show("result"); }
                return;
            }
            if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140;
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(done) {
        ensureCss(); if (box) close();
        st = { kind: "menu", items: [], f: 0, v: {}, lumps: [], streams: [], adv: null, done: done };
        box = el("div", "rt-box apl-gbox"); var head = el("div", "rt-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "rt-body"); foot = el("div", "rt-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".rt-row") || t.closest(".rt-btn")) : t, i = st.items.indexOf(host); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show("menu");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.retire = { open: open, close: close };
})(window);
