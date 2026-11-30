/* mawareeth.js - inheritance calculator screens (v1), lazy-loaded from the Prayer and Quran page.
   Needs js/mawareeth-engine.js (APL.mawEngine). Remote only: arrows, OK, Back. Arabic / English follow APL.lang.
   A simple wizard: 1) the deceased, 2) the heirs with counters, 3) review, 4) result with the reason for each share.
   Egyptian Law 77/1943. Guidance only, not a fatwa. Rules marked "almwareeth" are not independently verified. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.mawEngine) return;
    var E = APL.mawEngine;

    var NAMES = {
        husband: ["الزوج", "Husband", "زوج المتوفاة", "The deceased's husband"],
        wife: ["الزوجة", "Wife / wives", "زوجة المتوفى (حتى ٤)", "The deceased's wife (up to 4)"],
        father: ["الأب", "Father", "", ""],
        mother: ["الأم", "Mother", "", ""],
        grandfather: ["الجد", "Grandfather", "أبو الأب فقط", "Father's father only"],
        gmother_m: ["جدة (أم الأم)", "Grandmother (mother's mother)", "", ""],
        gmother_p: ["جدة (أم الأب)", "Grandmother (father's mother)", "", ""],
        son: ["الابن", "Son", "ابن المتوفى مباشرة", "The deceased's own son"],
        daughter: ["البنت", "Daughter", "بنت المتوفى مباشرة", "The deceased's own daughter"],
        sonson: ["ابن الابن", "Son's son", "حفيد من الابن", "Grandson through a son"],
        sondau: ["بنت الابن", "Son's daughter", "حفيدة من الابن", "Granddaughter through a son"],
        bro_f: ["أخ شقيق", "Full brother", "من الأب والأم", "Same father and mother"],
        sis_f: ["أخت شقيقة", "Full sister", "من الأب والأم", "Same father and mother"],
        bro_p: ["أخ لأب", "Paternal brother", "من الأب فقط", "Same father only"],
        sis_p: ["أخت لأب", "Paternal sister", "من الأب فقط", "Same father only"],
        bro_m: ["أخ لأم", "Maternal brother", "من الأم فقط", "Same mother only"],
        sis_m: ["أخت لأم", "Maternal sister", "من الأم فقط", "Same mother only"],
        nephew_f: ["ابن الأخ الشقيق", "Full brother's son", "", ""],
        nephew_p: ["ابن الأخ لأب", "Paternal brother's son", "", ""],
        uncle_f: ["عم شقيق", "Full paternal uncle", "أخو الأب الشقيق", "Father's full brother"],
        uncle_p: ["عم لأب", "Paternal uncle (half)", "أخو الأب لأبيه", "Father's half-brother"]
    };
    var GROUPS = [
        ["الزوجية", "Spouse", ["husband", "wife"]],
        ["الأصول", "Parents and grandparents", ["father", "mother", "grandfather", "gmother_m", "gmother_p"]],
        ["الأبناء", "Children", ["son", "daughter", "sonson", "sondau"]],
        ["الإخوة والأخوات", "Brothers and sisters", ["bro_f", "sis_f", "bro_p", "sis_p", "bro_m", "sis_m"]],
        ["أقارب آخرون", "Other relatives", ["nephew_f", "nephew_p", "uncle_f", "uncle_p"]]
    ];
    var MAXC = { husband: 1, wife: 4, father: 1, mother: 1, grandfather: 1, gmother_m: 1, gmother_p: 1 };
    var BLOCK = {
        son: ["الابن", "the son"], male_descendant: ["الابن أو ابن الابن", "a son or son's son"], two_daughters: ["البنتين", "two daughters"],
        father: ["الأب", "the father"], mother: ["الأم", "the mother"], grandfather: ["الجد", "the grandfather"], descendant: ["الأولاد", "the children"],
        full_brother: ["الأخ الشقيق", "the full brother"], full_sister: ["الأخت الشقيقة", "the full sister"], two_full_sisters: ["الأختين الشقيقتين", "two full sisters"],
        brother: ["الإخوة", "the brothers"], full_nephew: ["ابن الأخ الشقيق", "the full brother's son"], nephew: ["أبناء الإخوة", "the nephews"], full_uncle: ["العم الشقيق", "the full uncle"]
    };
    var CASE_TXT = {
        awl: ["عول: الفروض زادت عن التركة فقلّت الأنصبة بنسبة واحدة. هذا حكم صحيح وليس خصماً من أحد.", "Awl: the fixed shares added up to more than the estate, so every share is reduced in the same proportion. It is correct, not a deduction from one person."],
        radd: ["رد: الباقي رُدّ على أصحاب الفروض بنسبة فروضهم، ولا يرد على الزوج أو الزوجة (مادة ٣٠).", "Radd: the rest went back to the fixed-share heirs in proportion to their shares, not to the spouse (art. 30)."],
        radd_spouse: ["لا يوجد غير الزوج أو الزوجة، فيأخذ الباقي (مادة ٣٠). قد يوجد ذوو أرحام لم تُدخلهم.", "Only the spouse is left, so the spouse takes the rest (art. 30). Distant relatives you did not enter could change this."],
        umariyya: ["العمرية: للأم ثلث الباقي بعد نصيب الزوج أو الزوجة (مادة ١٤).", "Umariyya: the mother takes one third of what remains after the spouse (art. 14)."],
        mushtaraka: ["المشتركة: الإخوة الأشقاء يشاركون الإخوة لأم في الثلث بالتساوي (مادة ١٠).", "Mushtaraka: full siblings share the third equally with the maternal siblings (art. 10)."],
        minbariyya: ["المنبرية: زوجة وبنتان وأبوان، وأصلها يعول إلى ٢٧.", "Minbariyya: a wife, two daughters and both parents; the base rises to 27."],
        akdariyya: ["الأكدرية: حسب موقع المواريث وغير متحقق منه.", "Akdariyya: follows almwareeth.com, not independently verified."],
        mudadda: ["الجد مع أخت شقيقة وأخ لأب (المعادّة): حسب موقع المواريث وغير متحقق منه. هذه الحالة بالذات فقط مدعومة.", "Grandfather with a full sister and a paternal brother (mu'adda): follows almwareeth.com, not independently verified. Only this exact case is supported."],
        grandfather_sisters: ["الجد مع الأخوات: حسب موقع المواريث وغير متحقق منه.", "Grandfather with sisters: follows almwareeth.com, not independently verified."],
        grandfather_female_descendant: ["الجد مع الأخوات والبنات: حسب موقع المواريث وغير متحقق منه.", "Grandfather with sisters and daughters: follows almwareeth.com, not independently verified."]
    };
    var TXT = {
        title: ["حاسبة المواريث", "Inheritance Calculator"],
        sub: ["القانون المصري ٧٧ لسنة ١٩٤٣", "Egyptian Law 77 of 1943"],
        who: ["من المتوفى؟", "Who passed away?"], man: ["رجل", "A man"], woman: ["امرأة", "A woman"],
        whoHint: ["أدخل أقارب المتوفى، لا أقاربك أنت.", "Enter the relatives of the deceased, not your own."],
        heirs: ["من الورثة الأحياء؟", "Which heirs are alive?"],
        keys: ["▲▼ للتنقل · ◀▶ للعدد · OK للاختيار · رجوع", "▲▼ move · ◀▶ count · OK select · Back"],
        next: ["التالي", "Next"], calc: ["احسب", "Calculate"], edit: ["تعديل الورثة", "Edit heirs"], again: ["حساب جديد", "New calculation"],
        review: ["مراجعة", "Review"], none: ["اختر وارثاً واحداً على الأقل", "Pick at least one heir"],
        notCovered: ["غير مشمول: الحمل، المفقود، المناسخات، الوصية الواجبة، ذوو الأرحام. إن وُجد أحدها اسأل مختصاً.", "Not covered: pregnancy, a missing person, successive deaths, obligatory bequest, distant relatives. If one applies, ask a specialist."],
        netEstate: ["الأنصبة تُقسم على ما بقي بعد التجهيز والديون والوصية.", "Shares apply to what remains after funeral costs, debts and the will."],
        disclaimer: ["حاسبة استرشادية وفق القانون المصري، وليست فتوى ولا إعلام وراثة.", "Guidance only under Egyptian law. Not a fatwa and not a court inheritance certificate."],
        amountQ: ["مبلغ التركة (اختياري)", "Estate amount (optional)"],
        amountHint: ["اكتب صافي التركة بعد التجهيز والديون والوصية. يمكنك التخطي لعرض الكسور فقط.", "Enter the net estate after funeral costs, debts and the will. You can skip to see fractions only."],
        fld_amount: ["مبلغ التركة (اختياري)", "Estate amount (optional)"], fld_funeral: ["مصاريف التجهيز والدفن", "Funeral and burial costs"], fld_debts: ["الديون", "Debts"], fld_will: ["الوصية (مبلغ)", "Will (amount)"],
        approve: ["إجازة الورثة لما فوق الثلث", "Heirs approve above one third"], yes: ["نعم", "Yes"], no: ["لا", "No"],
        sFun: ["التجهيز", "Funeral"], sDebt: ["الديون", "Debts"], sWill: ["الوصية", "Will"], sNet: ["الصافي للورثة", "Net for the heirs"],
        capped: ["الوصية أكثر من ثلث الباقي وغير مجازة، فتُخفَّض إلى الثلث.", "The will is above one third and not approved, so it is cut to one third."],
        exceeded: ["الديون أو التجهيز أكبر من التركة، فلا شيء للورثة.", "Debts or funeral costs are above the estate, so nothing is left for the heirs."],
        skip: ["تخطي", "Skip"], cont: ["متابعة", "Continue"], amt: ["المبلغ", "Amount"], amtKeys: ["أرقام الريموت أو الأزرار · ◀▶▲▼ · OK · رجوع", "Remote digits or buttons · ◀▶▲▼ · OK · Back"],
        amtRound: ["المبالغ مقرّبة لأقرب ٠٫٠١.", "Amounts are rounded to the nearest 0.01."],
        result: ["النتيجة", "Result"], base: ["أصل المسألة", "Base number"], blocked: ["محجوب", "Excluded"], each: ["لكل واحد", "each"],
        e_male_husband: ["الزوج لا يكون مع متوفى رجل", "A male deceased cannot have a husband"], e_female_wife: ["الزوجة لا تكون مع متوفاة امرأة", "A female deceased cannot have a wife"],
        unsupported: ["هذه الحالة (الجد مع إخوة أشقاء وإخوة لأب، غير أخت شقيقة وأخ لأب فقط) خارج هذه النسخة. اسأل مختصاً.", "This case (grandfather with full and paternal siblings, other than 1 full sister + 1 paternal brother) is outside this version. Ask a specialist."],
        error: ["تعذر الحساب. راجع الورثة.", "Could not calculate. Check the heirs."]
    };

    var ar = function () { return APL.lang !== "en"; };
    function T(k) { var v = TXT[k]; return v ? v[ar() ? 0 : 1] : k; }
    function dg(x) { return APL.digits ? APL.digits(x) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }

    var CSS = ".mw-box{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9000;background:rgba(7,13,22,.97);color:#fff;display:flex;flex-direction:column;font-size:30px;line-height:1.35}" +
        ".mw-head{padding:28px 56px 8px}.mw-head h1{margin:0;font-size:46px;color:#ffd36b}.mw-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".mw-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.mw-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".mw-btns{display:flex;gap:28px;margin-top:40px}.mw-btn{flex:1;text-align:center;padding:36px 20px;border-radius:22px;background:rgba(255,255,255,.1);font-size:42px;border:4px solid transparent}" +
        ".mw-row,.mw-btn{box-sizing:border-box}.is-focused{background:rgba(255,211,107,.22)!important;border-color:#ffd36b!important}" +
        ".mw-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent}" +
        ".mw-row small{display:block;font-size:22px;opacity:.7}.mw-cnt{font-size:38px;min-width:150px;text-align:center;direction:ltr;color:#ffd36b}" +
        ".mw-grp{font-size:24px;color:#8fd0ff;margin:14px 8px 2px}.mw-fr{direction:ltr;unicode-bidi:isolate;display:inline-block;font-weight:700;font-size:36px}" +
        ".mw-res{display:flex;align-items:center;justify-content:space-between;gap:20px}.mw-res .mw-pc{opacity:.8;direction:ltr;unicode-bidi:isolate}" +
        ".mw-ban{margin:6px 0;padding:10px 20px;border-radius:14px;background:rgba(80,160,255,.16);font-size:24px}.mw-warn{background:rgba(255,160,60,.18)}" +
        ".mw-ex{opacity:.55}.mw-list{height:100%;overflow:hidden}";
    function ensureCss() { if (document.getElementById("mw-css")) return; var s = el("style"); s.id = "mw-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }

    var box, headT, headS, body, foot, handler, st;

    function fracHtml(f) { return '<span class="mw-fr">' + dg(f.n) + (f.d === 1 ? "" : "/" + dg(f.d)) + "</span>"; }
    function pct(f) { return dg((f.n * 100 / f.d).toFixed(2).replace(/\.?0+$/, "")) + "%"; }
    function nm(k) { return NAMES[k][ar() ? 0 : 1]; }
    function sub(k) { return NAMES[k][ar() ? 2 : 3]; }

    function setFocus(list, i) {
        if (!list.length) return;
        st.f = Math.max(0, Math.min(list.length - 1, i));
        for (var j = 0; j < list.length; j++) list[j].classList.toggle("is-focused", j === st.f);
        var e = list[st.f], top = e.offsetTop, h = e.offsetHeight, host = e.parentNode;
        if (host && host.classList.contains("mw-list")) {
            var inner = host.firstChild;
            if (inner && inner !== e) { /* scroll the list container */ }
            if (top < host.scrollTop) host.scrollTop = top - 10; else if (top + h > host.scrollTop + host.clientHeight) host.scrollTop = top + h - host.clientHeight + 10;
        }
    }
    function heirKeys() {
        var out = [];
        GROUPS.forEach(function (g) { g[2].forEach(function (k) { if (k === "husband" && st.male) return; if (k === "wife" && !st.male) return; out.push(k); }); });
        return out;
    }

    function show(step) {
        st.step = step; st.f = 0; st.items = []; body.innerHTML = ""; headT.textContent = T("title"); headS.textContent = T("sub");
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : "en");
        if (step === 0) drawWho(); else if (step === 1) drawHeirs(); else if (step === 2) drawReview(); else if (step === 3) drawAmount(); else drawResult();
        setFocus(st.items, st.f0 || 0); st.f0 = 0;
    }
    function drawWho() {
        body.appendChild(el("div", "", "<h2>" + esc(T("who")) + "</h2>"));
        var row = el("div", "mw-btns"), a = el("div", "mw-btn", esc(T("man"))), b = el("div", "mw-btn", esc(T("woman")));
        a.onclick = function () { st.male = true; show(1); }; b.onclick = function () { st.male = false; show(1); };
        row.appendChild(a); row.appendChild(b); body.appendChild(row); st.items = [a, b]; st.kind = "who";
        body.appendChild(el("div", "mw-ban", esc(T("whoHint"))));
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع للخروج" : "◀▶ choose · OK · Back to leave";
        if (st.male === false) st.f0 = 1;
    }
    function drawHeirs() {
        st.kind = "heirs";
        var list = el("div", "mw-list"); body.appendChild(list);
        GROUPS.forEach(function (g) {
            var ks = g[2].filter(function (k) { return !(k === "husband" && st.male) && !(k === "wife" && !st.male); });
            if (!ks.length) return;
            list.appendChild(el("div", "mw-grp", esc(g[ar() ? 0 : 1])));
            ks.forEach(function (k) {
                var r = el("div", "mw-row"); r.setAttribute("data-k", k);
                r.innerHTML = "<div>" + esc(nm(k)) + (sub(k) ? "<small>" + esc(sub(k)) + "</small>" : "") + '</div><div class="mw-cnt">- ' + dg(st.c[k] || 0) + " +</div>";
                st.items.push(r); list.appendChild(r);
            });
        });
        var nx = el("div", "mw-btn", esc(T("next"))); nx.style.marginTop = "14px"; nx.style.padding = "16px"; nx.style.fontSize = "34px"; st.items.push(nx); list.appendChild(nx);
        foot.textContent = T("keys");
    }
    function refreshCount(r) { var k = r.getAttribute("data-k"); r.querySelector(".mw-cnt").textContent = "- " + dg(st.c[k] || 0) + " +"; }
    function selected() { return heirKeys().filter(function (k) { return st.c[k] > 0; }); }
    function drawReview() {
        st.kind = "review";
        var sel = selected(), list = el("div", "mw-list"); body.appendChild(list);
        list.appendChild(el("div", "mw-grp", esc(T("review") + " - " + (st.male ? T("man") : T("woman")))));
        if (!sel.length) list.appendChild(el("div", "mw-ban mw-warn", esc(T("none"))));
        sel.forEach(function (k) { list.appendChild(el("div", "mw-row", "<div>" + esc(nm(k)) + '</div><div class="mw-cnt">' + dg(st.c[k]) + "</div>")); });
        list.appendChild(el("div", "mw-ban", esc(T("notCovered"))));
        var ed = el("div", "mw-btn", esc(T("edit"))), go = el("div", "mw-btn", esc(T("calc")));
        var bar = el("div", "mw-btns"); bar.style.marginTop = "14px"; ed.style.fontSize = go.style.fontSize = "34px"; ed.style.padding = go.style.padding = "16px";
        bar.appendChild(ed); bar.appendChild(go); list.appendChild(bar);
        st.items = [ed, go]; st.f0 = sel.length ? 1 : 0; st.revEls = [ed, go];
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع" : "◀▶ choose · OK · Back";
    }
    function reason(r) {
        if (r.blocked) { var b = BLOCK[r.by]; return T("blocked") + (b ? " - " + b[ar() ? 0 : 1] : ""); }
        return r.kind === "awl" ? (ar() ? "عول" : "Awl") : (r.kind === "radd" ? (ar() ? "رد" : "Radd") : "");
    }
    /* exact integer money: amount in whole units (max 10 digits); share n/d -> nearest 0.01 using integers only */
    function moneyC(c) {
        if (c === null) return "-";
        var w = Math.floor(c / 100), r = c % 100, t = String(w), o = "", i;
        for (i = 0; i < t.length; i++) { if (i && (t.length - i) % 3 === 0) o += ","; o += t.charAt(i); }
        return dg(o + (r ? "." + (r < 10 ? "0" : "") + r : ""));
    }
    function grp(t) { var o = "", i; for (i = 0; i < t.length; i++) { if (i && (t.length - i) % 3 === 0) o += ","; o += t.charAt(i); } return o; }
    function amtText() { var t = st.vals[st.fld] || "", o = "", i; if (!t) return dg(0); for (i = 0; i < t.length; i++) { if (i && (t.length - i) % 3 === 0) o += ","; o += t.charAt(i); } return dg(o); }
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "<", "0", "C"];
    function drawAmount() {
        st.kind = "amount";
        if (!st.vals) st.vals = { amount: "", funeral: "", debts: "", will: "" };
        st.fld = ["amount", "funeral", "debts", "will"][st.fi || 0];
        body.appendChild(el("div", "", "<h2>" + esc(T("fld_" + st.fld)) + "</h2>"));
        st.disp = el("div", "mw-ban", ""); st.disp.style.fontSize = "56px"; st.disp.style.direction = "ltr"; st.disp.style.textAlign = "center"; body.appendChild(st.disp);
        var pad = el("div", "mw-pad"); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "mw-btn", k === "<" ? "&#9003;" : (k === "C" ? "C" : k)); b.style.cssText = "flex:0 0 220px;margin:6px;padding:10px;font-size:38px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "mw-btns"); bar.style.marginTop = "10px";
        var sk = el("div", "mw-btn", esc(T("skip"))), ct = el("div", "mw-btn", esc(T("cont")));
        sk.style.cssText = ct.style.cssText = "padding:12px;font-size:34px"; bar.appendChild(sk); bar.appendChild(ct); body.appendChild(bar);
        st.items.push(sk); st.items.push(ct); st.skipB = sk; st.contB = ct;
        if (st.fld === "will") { var ap = el("div", "mw-btn", ""); ap.style.cssText = "margin-top:8px;padding:10px;font-size:30px"; ap.setAttribute("data-ap", "1"); st.apB = ap; st.items.push(ap); body.appendChild(ap); apRefresh(); }
        body.appendChild(el("div", "mw-ban", esc(T("amountHint"))));
        st.f0 = 4; amtRefresh(); foot.textContent = T("amtKeys");
    }
    function amtRefresh() { st.disp.textContent = amtText(); }
    function apRefresh() { if (st.apB) st.apB.textContent = T("approve") + ": " + (st.approved ? T("yes") : T("no")); }
    function nextField(skipAll) {
        if (skipAll) { st.vals = { amount: "", funeral: "", debts: "", will: "" }; show(4); return; }
        if ((st.fi || 0) < 3) { st.fi = (st.fi || 0) + 1; show(3); } else show(4);
    }
    function amtPress(k) {
        var v = st.vals[st.fld] || "";
        if (k === "<") v = v.slice(0, -1); else if (k === "C") v = "";
        else if (v.length < 10) v = (v + k).replace(/^0+/, "");
        st.vals[st.fld] = v;
        amtRefresh();
    }
    function drawResult() {
        st.kind = "result";
        var res = E.calc(st.c, st.male), v = st.vals || {}, net = v.amount ? E.netEstate(+v.amount, +v.funeral || 0, +v.debts || 0, +v.will || 0, !!st.approved) : null, list = el("div", "mw-list"); body.appendChild(list);
        var again = el("div", "mw-btn", esc(T("again"))), ed = el("div", "mw-btn", esc(T("edit")));
        if (!res.ok) {
            var msg = res.unsupported ? T("unsupported") : (res.error === "male_with_husband" ? T("e_male_husband") : (res.error === "female_with_wife" ? T("e_female_wife") : (res.error === "no_heirs" ? T("none") : T("error"))));
            list.appendChild(el("div", "mw-ban mw-warn", esc(msg)));
        } else {
            list.appendChild(el("div", "mw-grp", esc(T("result") + " - " + T("base") + " " + dg(res.base))));
            res.rows.forEach(function (r) {
                var d = el("div", "mw-row" + (r.blocked ? " mw-ex" : "")), why = reason(r);
                var name = esc(nm(r.key)) + (r.count > 1 ? " (" + dg(r.count) + ")" : "") + (why ? "<small>" + esc(why) + "</small>" : "");
                var val = r.blocked ? "" : '<div class="mw-res">' + (net ? '<span class="mw-fr">' + moneyC(E.centsOf(net.net, r.each)) + "</span>" : "") + fracHtml(r.each) + ' <span class="mw-pc">' + pct(r.each) + "</span></div>";
                d.innerHTML = "<div>" + name + "</div>" + val; st.items.push(d); list.appendChild(d);
            });
            res.cases.forEach(function (cs) { if (CASE_TXT[cs]) list.appendChild(el("div", "mw-ban" + (res.unverified.indexOf(cs) >= 0 || cs.indexOf("grandfather") === 0 ? " mw-warn" : ""), esc(CASE_TXT[cs][ar() ? 0 : 1]))); });
            res.unverified.forEach(function (cs) { if (res.cases.indexOf(cs) < 0 && CASE_TXT[cs]) list.appendChild(el("div", "mw-ban mw-warn", esc(CASE_TXT[cs][ar() ? 0 : 1]))); });
            if (res.rows.some(function (r) { return !r.blocked && r.count > 1; })) list.appendChild(el("div", "mw-ban", esc(ar() ? "الرقم المعروض هو نصيب كل فرد." : "Each figure is the share of one person.")));
        }
        if (res.ok && net) {
            var sm = T("amt") + ": " + dg(grp(v.amount)) + (net.funeral ? " | " + T("sFun") + ": " + moneyC(net.funeral) : "") + (net.debts ? " | " + T("sDebt") + ": " + moneyC(net.debts) : "") + (net.will ? " | " + T("sWill") + ": " + moneyC(net.will) : "") + " | " + T("sNet") + ": " + moneyC(net.net);
            list.appendChild(el("div", "mw-ban", esc(sm)));
            if (net.willCapped) list.appendChild(el("div", "mw-ban mw-warn", esc(T("capped"))));
            if (net.debtsExceeded) list.appendChild(el("div", "mw-ban mw-warn", esc(T("exceeded"))));
            list.appendChild(el("div", "mw-ban", esc(T("amtRound"))));
        }
        list.appendChild(el("div", "mw-ban", esc(T("netEstate"))));
        list.appendChild(el("div", "mw-ban", esc(T("disclaimer"))));
        var bar = el("div", "mw-btns"); bar.style.marginTop = "14px"; ed.style.fontSize = again.style.fontSize = "34px"; ed.style.padding = again.style.padding = "16px";
        bar.appendChild(ed); bar.appendChild(again); list.appendChild(bar);
        st.items.push(ed); st.items.push(again); st.resBtn = [ed, again]; st.f0 = 0;
        foot.textContent = ar() ? "▲▼ للتمرير · OK · رجوع" : "▲▼ scroll · OK · Back";
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;           /* volume keys go to the system */
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var it = st.items, f = st.f, kind = st.kind;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { if (st.step === 0) close(); else if (st.step === 3 && st.fi > 0) { st.fi--; show(3); } else show(st.step - 1); return; }
        if (kind === "who") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { st.male = (f === 0); show(1); }
        } else if (kind === "heirs") {
            var r = it[f], k = r && r.getAttribute && r.getAttribute("data-k");
            if (c === K.DOWN) setFocus(it, f + 1); else if (c === K.UP) setFocus(it, f - 1);
            else if (k && (c === K.RIGHT || c === K.LEFT)) {
                var m = MAXC[k] !== undefined ? MAXC[k] : 99, v = (st.c[k] || 0) + (c === K.RIGHT ? 1 : -1);
                st.c[k] = Math.max(0, Math.min(m, v)); refreshCount(r);
            } else if (c === K.ENTER) {
                if (k) { var m2 = MAXC[k] !== undefined ? MAXC[k] : 99; st.c[k] = (st.c[k] || 0) >= m2 ? 0 : (st.c[k] || 0) + 1; if (m2 === 1) st.c[k] = st.c[k] ? 1 : 0; refreshCount(r); }
                else show(2);
            }
        } else if (kind === "review") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { if (f === 0) show(1); else if (selected().length) { st.fi = 0; show(3); } }
        } else if (kind === "amount") {
            var dgt = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (dgt >= 0) amtPress(String(dgt));
            else if (c === K.LEFT) setFocus(it, f - 1); else if (c === K.RIGHT) setFocus(it, f + 1);
            else if (c === K.DOWN) setFocus(it, f < 9 ? f + 3 : (f < 12 ? (f === 11 ? 13 : 12) : (f < 14 ? 14 : f))); else if (c === K.UP) setFocus(it, f < 3 ? f : (f < 12 ? f - 3 : (f === 12 ? 9 : (f === 13 ? 10 : 12))));
            else if (c === K.ENTER) {
                if (f < 12) amtPress(PAD[f]);
                else if (it[f] === st.apB) { st.approved = !st.approved; apRefresh(); }
                else if (f === 12) { if (st.fld === "amount") nextField(true); else { st.vals[st.fld] = ""; nextField(); } }
                else nextField();
            }
        } else if (kind === "result") {
            if (c === K.DOWN || c === K.RIGHT) setFocus(it, f + 1); else if (c === K.UP || c === K.LEFT) setFocus(it, f - 1);
            else if (c === K.ENTER) {
                if (it[f] === st.resBtn[0]) show(1); else if (it[f] === st.resBtn[1]) { st.c = {}; st.vals = null; st.fi = 0; st.approved = false; show(0); }
            }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    /* heirs list: scrolling follows focus, also for the non-row items */
    function open(done) {
        ensureCss();
        if (box) close();
        st = { step: 0, male: true, c: {}, f: 0, items: [], kind: "who", done: done };
        box = el("div", "mw-box");
        var head = el("div", "mw-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "mw-body"); foot = el("div", "mw-foot");
        box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
        /* mouse / touch support for the preview */
        box.addEventListener("click", function (ev) { var t = ev.target, i = st.items.indexOf(t.closest ? (t.closest(".mw-row") || t.closest(".mw-btn")) : t); if (i >= 0) { setFocus(st.items, i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show(0);
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.mawareeth = { open: open, close: close };
})(window);
