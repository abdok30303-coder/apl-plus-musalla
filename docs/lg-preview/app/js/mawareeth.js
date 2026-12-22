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
        bq_sb: ["أبناء الابن المتوفى (أولاد ذكور)", "Deceased son's sons", "", ""], bq_sg: ["بنات الابن المتوفى", "Deceased son's daughters", "", ""],
        bq_db: ["أبناء البنت المتوفاة (أولاد ذكور)", "Deceased daughter's sons", "", ""], bq_dg: ["بنات البنت المتوفاة", "Deceased daughter's daughters", "", ""],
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
        bayt_almal: ["لا يوجد غير الزوج أو الزوجة، ولا يُرد عليه في هذا المذهب، فالباقي لبيت المال (حسب موقع المواريث، لم يُراجع بشكل مستقل).", "Only a spouse is left and no radd to the spouse in this school, so the rest goes to bayt al-mal (follows a specialist inheritance site, not independently verified)."],
        radd_spouse: ["لا يوجد غير الزوج أو الزوجة، فيأخذ الباقي (مادة ٣٠). قد يوجد ذوو أرحام لم تُدخلهم.", "Only the spouse is left, so the spouse takes the rest (art. 30). Distant relatives you did not enter could change this."],
        umariyya: ["العمرية: للأم ثلث الباقي بعد نصيب الزوج أو الزوجة (مادة ١٤).", "Umariyya: the mother takes one third of what remains after the spouse (art. 14)."],
        mushtaraka: ["المشتركة: الإخوة الأشقاء يشاركون الإخوة لأم في الثلث بالتساوي (مادة ١٠).", "Mushtaraka: full siblings share the third equally with the maternal siblings (art. 10)."],
        minbariyya: ["المنبرية: زوجة وبنتان وأبوان، وأصلها يعول إلى ٢٧.", "Minbariyya: a wife, two daughters and both parents; the base rises to 27."],
        akdariyya: ["الأكدرية: زوج وأم وجد وأخت شقيقة، على قول زيد بن ثابت: أصلها ٦ تعول إلى ٩ ثم تصح من ٢٧، للزوج ٩ وللأم ٦ وللجد ٨ وللأخت ٤. المصدر: فتوى إسلام ويب ٢٠٤٧٦٠.", "Akdariyya: husband, mother, grandfather and one full sister, the answer of Zaid ibn Thabit: the base 6 awls to 9 and the case is corrected from 27, husband 9, mother 6, grandfather 8, sister 4. Source: IslamWeb fatwa 204760."],
        mudadda: ["الجد مع أخت شقيقة وأخ لأب (المعادّة): حسب موقع المواريث وغير متحقق منه. هذه الحالة بالذات فقط مدعومة.", "Grandfather with a full sister and a paternal brother (Mu'adda): follows a specialist inheritance site, not independently verified. Only this exact case is supported."],
        grandfather_sisters: ["الجد مع الأخوات: حسب موقع المواريث وغير متحقق منه.", "Grandfather with sisters: follows a specialist inheritance site, not independently verified."],
        grandfather_female_descendant: ["الجد مع الأخوات والبنات: حسب موقع المواريث وغير متحقق منه.", "Grandfather with sisters and daughters: follows a specialist inheritance site, not independently verified."]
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
        notCovered: ["غير مشمول: الخنثى، المناسخات، ذوو الأرحام، تعدد الوصايا (وصية واحدة فقط)، تعدد الأجنة، والغرقى والهدمى (موت جماعي في حادث واحد)، وموانع الإرث (كالقتل واختلاف الدين) والمطلقة في العدة. الحساب يفترض عدم وجود مانع. إن وُجد أحدها اسأل مختصاً.", "Not covered: khuntha, successive deaths, distant relatives, several separate wills (only one will amount is supported), more than one unborn child, the drowned and the crushed (several deaths in one event), and bars to inheritance (such as killing the deceased or a difference of religion) or a divorced wife in her waiting period. The result assumes no bar applies. If one applies, ask a specialist."],
        bigNote: ["المبلغ كبير جداً لحسابه بدقة، فبعض الأنصبة ظاهرة كنسبة فقط.", "The amount is too large to split exactly, so some shares show as fractions only."],
        netEstate: ["الأنصبة تُقسم على ما بقي بعد التجهيز والديون والوصية.", "Shares apply to what remains after funeral costs, debts and the will."],
        disclaimer: ["حاسبة استرشادية وفق القانون المصري، وليست فتوى ولا إعلام وراثة. النتائج لغير القانون المصري تقريبية وتختلف بين الدول والمحاكم، فراجع المحكمة المحلية.", "Guidance only under Egyptian law. Not a fatwa and not a court inheritance certificate. Results for other laws or schools are approximate and differ between countries and courts; check with your local court."],
        amountQ: ["مبلغ التركة (اختياري)", "Estate amount (optional)"],
        schoolQ: ["القانون أو المذهب (اختياري)", "Law or school (optional)"],
        schoolHint: ["اختياري - يمكنك التخطي، والافتراضي القانون المصري. الفروق تتبع موقع المواريث ولم تُراجع بشكل مستقل.", "Optional - you can skip; the default is Egyptian law. Differences follow a specialist inheritance site, not independently verified."],
        skipB: ["تخطي", "Skip"], bayt: ["بيت المال", "Bayt al-mal (public treasury)"], lawLbl: ["القانون/المذهب", "Law/school"],
        optHint: ["اختياري - يمكنك التخطي، والافتراضي صفر.", "Optional - you can skip; the default is 0."],
        pregQ: ["هل توجد زوجة حامل أو حمل؟ (اختياري)", "Is there a pregnancy? (optional)"],
        pregHint: ["اختياري - يمكنك التخطي، والافتراضي: لا يوجد حمل. يتبع موقع المواريث ولم يُراجع بشكل مستقل.", "Optional - you can skip; the default is no pregnancy. Follows a specialist inheritance site, not independently verified."],
        fetusQ: ["ما قرابة الجنين للمتوفى؟ (اختياري)", "How is the unborn child related to the deceased? (optional)"],
        fetusHint: ["اختياري - يمكنك التخطي، والافتراضي: ابن أو بنت. قرابات أبعد غير مشمولة.", "Optional - you can skip; the default is a son or daughter. More distant relations are not covered."],
        heldLbl: ["الحمل (موقوف)", "Unborn child (held back)"], paidLbl: ["يُصرف الآن", "Paid now"], extraLbl: ["الباقي موقوف", "Still held"],
        pregUnsupported: ["حالة الحمل هذه خارج هذه النسخة. اسأل مختصاً.", "This pregnancy case is outside this version. Ask a specialist."],
        missQ: ["هل أحد الورثة مفقود؟ (اختياري)", "Is one of the heirs missing? (optional)"],
        missHint: ["اختياري - يمكنك التخطي، والافتراضي: لا يوجد مفقود. يتبع موقع المواريث ولم يُراجع بشكل مستقل.", "Optional - you can skip; the default is nobody missing. Follows a specialist inheritance site, not independently verified."],
        missWho: ["من هو المفقود؟ (اختياري)", "Who is missing? (optional)"],
        missWhoHint: ["اختياري - يمكنك التخطي، والافتراضي: أول وارث في القائمة.", "Optional - you can skip; the default is the first heir in the list."],
        heldMiss: ["المفقود (موقوف)", "Missing heir (held back)"],
        missNote: ["المفقود: يُصرف الأقل ويُوقف الباقي حتى يتبين حاله. يتبع موقع المواريث ولم يُراجع بشكل مستقل.", "Missing heir: the smallest share is paid now and the rest is held until the person's status is known. Follows a specialist inheritance site, not independently verified."],
        bqQ: ["هل توفي ابن أو بنت قبل المورّث وترك أولاداً؟ (الوصية الواجبة، اختياري)", "Did a son or daughter die before the deceased, leaving children? (obligatory bequest, optional)"],
        bqHint: ["اختياري - يمكنك التخطي، والافتراضي: لا. القانون المصري (٧١ لسنة ١٩٤٦) يتبع موقع المواريث ولم يُراجع بشكل مستقل.", "Optional - you can skip; the default is no. Egyptian law (71 of 1946), follows a specialist inheritance site, not independently verified."],
        bqSon: ["أولاد ابن توفي قبل المورّث (اختياري)", "Children of a son who died first (optional)"], bqDau: ["أولاد بنت توفيت قبل المورّث (اختياري)", "Children of a daughter who died first (optional)"],
        bqCountHint: ["اختياري - يمكنك التخطي، والافتراضي: صفر.", "Optional - you can skip; the default is 0."],
        bqLbl: ["وصية واجبة", "Obligatory bequest"], bqSonLbl: ["أولاد الابن المتوفى", "Deceased son's children"], bqDauLbl: ["أولاد البنت المتوفاة", "Deceased daughter's children"],
        clampNote: ["تنبيه: بعض الأعداد أكبر من الحد المسموح فحُسبت على الحد (٩٩ للأولاد وغيرهم، ٤ للزوجات، ١ للباقي).", "Note: some counts were above the limit and were calculated at the limit (99 for most heirs, 4 wives, 1 for a single heir)."],
        badNote: ["تنبيه: قيمة غير رقمية حُسبت صفراً.", "Note: a value that is not a number was counted as 0."],
        bqNote: ["الوصية الواجبة تُخرج أولاً بحد أقصى الثلث، ثم يقسم الباقي على الورثة. تتبع موقع المواريث ولم تُراجع بشكل مستقل.", "The obligatory bequest comes out first, at most one third; the heirs share the rest. Follows a specialist inheritance site, not independently verified."],
        bqWithHeld: ["تنبيه: الوصية الواجبة مع الحمل أو المفقود لا تُحسب معاً هنا، فالأرقام جزئية ولا تعتمد عليها. اسأل مختصاً.", "Warning: the obligatory bequest together with a pregnancy or a missing heir is not calculated jointly here, so the figures are partial. Do not rely on them; ask a specialist."],
        pgMiss: ["تنبيه: الجمع بين الحمل والمفقود معاً غير محسوب هنا، فالأرقام جزئية ولا تعتمد عليها. اسأل مختصاً.", "Warning: pregnancy together with a missing heir is not calculated jointly here, so the figures are partial. Do not rely on them; ask a specialist."],
        badSchool: ["قانون أو مذهب غير معروف لهذه النسخة. اختر القانون أو المذهب من القائمة.", "A law or school this version does not know. Pick the law or school from the list."],
        bqUnsupported: ["حالة الوصية الواجبة هذه خارج هذه النسخة (مثلاً تكملة لمن يرث أقل من وصيته). اسأل مختصاً.", "This obligatory bequest case is outside this version (for example topping up grandchildren who inherit less than the bequest). Ask a specialist."],
        amountHint: ["اختياري - يمكنك التخطي. اكتب صافي التركة لعرض مبلغ كل وارث.", "Optional - you can skip. Enter the estate to see each heir's amount."],
        fld_amount: ["مبلغ التركة (اختياري)", "Estate amount (optional)"], fld_funeral: ["مصاريف التجهيز والدفن", "Funeral and burial costs"], fld_debts: ["الديون", "Debts"], fld_will: ["الوصية (مبلغ)", "Will (amount)"],
        approve: ["إجازة الورثة لما فوق الثلث", "Heirs approve above one third"], yes: ["نعم", "Yes"], no: ["لا", "No"],
        sFun: ["التجهيز", "Funeral"], sDebt: ["الديون", "Debts"], sWill: ["الوصية", "Will"], sNet: ["الصافي للورثة", "Net for the heirs"],
        capped: ["الوصية أكثر من ثلث الباقي وغير مجازة، فتُخفَّض إلى الثلث.", "The will is above one third and not approved, so it is cut to one third."],
        exceeded: ["الديون أو التجهيز أكبر من التركة، فلا شيء للورثة.", "Debts or funeral costs are above the estate, so nothing is left for the heirs."],
        q_wives: ["كم عدد الزوجات؟", "How many wives?"], q_husband: ["هل الزوج حي؟", "Is the husband alive?"],
        q_children: ["الأبناء المباشرون", "Direct children"], q_grand: ["أبناء الابن (الأحفاد)", "Son's children"],
        q_father: ["هل الأب حي؟", "Is the father alive?"], q_mother: ["هل الأم حية؟", "Is the mother alive?"],
        q_gf: ["هل الجد (أبو الأب) حي؟", "Is the grandfather (father's father) alive?"], q_gmm: ["هل جدة الأم (أم الأم) حية؟", "Is the maternal grandmother (mother's mother) alive?"],
        q_gmp: ["هل جدة الأب (أم الأب) حية؟", "Is the paternal grandmother (father's mother) alive?"],
        q_full: ["الإخوة الأشقاء", "Full brothers and sisters"], q_pat: ["الإخوة لأب", "Paternal brothers and sisters"], q_mat: ["الإخوة لأم", "Maternal brothers and sisters"],
        q_nephew: ["أبناء الإخوة", "Brothers' sons"], q_uncle: ["الأعمام", "Paternal uncles"],
        alive: ["حي", "Alive"], dead: ["ميت", "Dead"], nextB: ["التالي", "Next"],
        skip: ["تخطي", "Skip"], cont: ["متابعة", "Continue"], amt: ["المبلغ", "Amount"], amtKeys: ["أرقام الريموت أو الأزرار · ◀▶▲▼ · OK · رجوع", "Remote digits or buttons · ◀▶▲▼ · OK · Back"],
        amtRound: ["المبالغ مقرّبة لأقرب ٠٫٠١.", "Amounts are rounded to the nearest 0.01."],
        result: ["النتيجة", "Result"], base: ["أصل المسألة", "Base number"], blocked: ["محجوب", "Excluded"], each: ["لكل واحد", "each"],
        e_male_husband: ["الزوج لا يكون مع متوفى رجل", "A male deceased cannot have a husband"], e_female_wife: ["الزوجة لا تكون مع متوفاة امرأة", "A female deceased cannot have a wife"],
        unsupported: ["هذه الحالة (الجد مع إخوة أشقاء وإخوة لأب، غير أخت شقيقة وأخ لأب فقط) خارج هذه النسخة. اسأل مختصاً.", "This case (grandfather with full and paternal siblings, other than 1 full sister + 1 paternal brother) is outside this version. Ask a specialist."],
        error: ["تعذر الحساب. راجع الورثة.", "Could not calculate. Check the heirs."]
    };

 var SCHOOLS = [["eg", "القانون المصري", "Egyptian law"], ["gm", "الجمهور", "Majority (jumhur)"], ["nf", "الحنفي", "Hanafi"], ["mk", "المالكي", "Maliki"], ["sh", "الشافعي", "Shafi'i"], ["bl", "الحنبلي", "Hanbali"], ["sa", "السعودية", "Saudi Arabia"], ["dz", "الجزائر", "Algeria"], ["ma", "المغرب", "Morocco"], ["jo", "الأردن", "Jordan"], ["ae", "الإمارات", "UAE"], ["om", "عُمان", "Oman"], ["kw", "الكويت", "Kuwait"], ["tn", "تونس", "Tunisia"]];
    var FET = [["ibn", "ابن أو بنت", "Son or daughter"], ["ibnibn", "ابن ابن أو بنت ابن", "Son's son or daughter"], ["akhab", "أخ لأب أو أخت لأب", "Paternal brother or sister"], ["akhshaq", "أخ شقيق أو أخت شقيقة", "Full brother or sister"], ["akhum", "أخ لأم أو أخت لأم", "Maternal brother or sister"], ["ibnakhshaq", "ابن أخ شقيق", "Full brother's son"], ["ibnakhab", "ابن أخ لأب", "Paternal brother's son"], ["amshaq", "عم شقيق", "Full paternal uncle"], ["amab", "عم لأب", "Paternal uncle (half)"]];
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }
    function isZ(f) { return f.n === 0; }
    function schoolName(c) { var i; for (i = 0; i < SCHOOLS.length; i++) if (SCHOOLS[i][0] === c) return LT(SCHOOLS[i], 1, 2); return c; }
    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function T(k) { var v = TXT[k]; return v ? LT(v, 0, 1) : k; }
    function dg(x) { return APL.digits ? APL.digits(x) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }

    var CSS = ".mw-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".mw-head{padding:28px 56px 8px}.mw-head h1{margin:0;font-size:46px;color:#d9a184}.mw-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".mw-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.mw-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".mw-btns{display:flex;margin-top:40px}.mw-btns>*+*{margin-inline-start:28px}.mw-btn{flex:1;text-align:center;padding:36px 20px;border-radius:22px;background:rgba(255,255,255,.1);font-size:42px;border:4px solid transparent}" +
        ".mw-row,.mw-btn{box-sizing:border-box}.mw-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".mw-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent}" +
        ".mw-row small{display:block;font-size:22px;opacity:.7}.mw-cnt{font-size:38px;min-width:150px;text-align:center;direction:ltr;color:#d9a184}" +
        ".mw-grp{font-size:24px;color:#8fd0ff;margin:14px 8px 2px}.mw-fr{direction:ltr;unicode-bidi:isolate;display:inline-block;font-weight:700;font-size:36px}" +
        ".mw-res{display:flex;align-items:center;justify-content:space-between}.mw-res>*+*{margin-inline-start:20px}.mw-res .mw-pc{opacity:.8;direction:ltr;unicode-bidi:isolate}" +
        ".mw-ban{margin:6px 0;padding:10px 20px;font-size:24px}.mw-warn{color:#ffd9a8}" +
        ".mw-ex{opacity:.55}.mw-list{height:100%;overflow:hidden}" +
        ".mw-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .mw-box{background:#241818}";
    function ensureCss() { if (document.getElementById("mw-css")) return; var s = el("style"); s.id = "mw-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }

    var box, headT, headS, body, foot, handler, st;

    /* v8.8.5: the amount/share/percent cluster is ONE text run ("3,198,000 · 2/5 · 40%"). The v8.8.3
       approach (dir=ltr spans with spaces) still glued on the TV ("1/8125"): the spans are flex items, the
       whitespace between flex items is never rendered, and the old engine does not apply the
       margin-inline-start that separated them - so the boxes touched. A single run of digits and neutral
       separators has no strong-direction characters, so no bidi engine can reorder or merge it. */
    function resCluster(amountTxt, f) {
        var parts = [];
        if (amountTxt) parts.push(amountTxt);
        parts.push(dg(f.n) + (f.d === 1 ? "" : "/" + dg(f.d)));
        parts.push(pct(f));
        return '<div class="mw-res"><span class="mw-fr" dir="ltr">' + parts.join(" \u00B7 ") + "</span></div>";
    }
    /* v8.9.97: group rows (count > 1) in the bequest and pregnancy/missing results showed only the per-person
       figure. Same rule as the normal result: the big figure is the GROUP, and the per-person share is written under the name. */
    function gcdN(a, b) { while (b) { var t = a % b; a = b; b = t; } return a || 1; }
    function timesK(f, k) { var n = f.n * k, g = gcdN(n, f.d); return { n: n / g, d: f.d / g }; }
    function perHtml(each, net) {
        var pp = [];
        if (net) pp.push(moneyC(E.centsOf(net.net, each)));
        pp.push(dg(each.n) + (each.d === 1 ? "" : "/" + dg(each.d)));
        pp.push(pct(each));
        return "<small>" + esc(ar() ? "نصيب الفرد الواحد: " : TX("Per person: ")) + '<span dir="ltr">' + pp.join(" \u00B7 ") + "</span></small>";
    }
    function pct(f) { return dg((f.n * 100 / f.d).toFixed(2).replace(/\.?0+$/, "")) + "%"; }
    function nm(k) { return LT(NAMES[k], 0, 1); }
    function sub(k) { return LT(NAMES[k], 2, 3); }

    function setFocus(list, i) {
        if (!list.length) return;
        st.f = Math.max(0, Math.min(list.length - 1, i));
        for (var j = 0; j < list.length; j++) list[j].classList.toggle("is-focused", j === st.f);
        var e = list[st.f], host = e.parentNode;
        while (host && host !== body && !host.classList.contains("mw-list")) host = host.parentNode;
        if (host && host.classList.contains("mw-list")) {
            var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect();
            if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6;
            else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6;
        }
    }
    function heirKeys() {
        var out = [];
        GROUPS.forEach(function (g) { g[2].forEach(function (k) { if (k === "husband" && st.male) return; if (k === "wife" && !st.male) return; out.push(k); }); });
        return out;
    }

    function show(step) {
        st.step = step; st.f = 0; st.items = []; body.innerHTML = ""; headT.textContent = T("title"); headS.textContent = (st.school && st.school !== "eg") ? schoolName(st.school) : T("sub");
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        if (step === 0) drawWho(); else if (step === 20) drawAbout(); else if (step === 21) drawStart(); else if (step === 1) drawQuestion(); else if (step === 2) drawReview(); else if (step === 3) drawAmount(); else if (step === 5) drawSchool(); else if (step === 6) drawPreg(); else if (step === 7) drawFetus(); else if (step === 8) drawMiss(); else if (step === 9) drawMissWho(); else if (step === 10) drawBq(); else if (step === 11) drawBqPair(1); else if (step === 12) drawBqPair(2); else drawResult();
        setFocus(st.items, st.f0 || 0); st.f0 = 0;
        if (st.kind === "review" || st.kind === "result") { st.readList = body.querySelector(".mw-list"); if (st.readList) { st.readList.scrollTop = 0; moreCue(st.readList); } }
    }

    /* About inheritance: app rules, sources and optional personal notes. */
    var NOTES_MAW = [];   /* [[ar title, en title, [lines of text]]] shown first when filled */
    var ABOUT_MAW = [
        ["ما هذه الحاسبة؟", "What is this calculator?", "تحسب أنصبة الورثة بالكسور والنسب، ومع قيمة التركة تحسب مبلغ كل وارث. تسأل سؤالاً في كل شاشة: الورثة الأحياء، ثم الحمل والمفقود والوصية الواجبة والقانون أو المذهب، وكلها اختيارية ويكفي تخطيها.", "It works out each heir's share as fractions and percentages, and with the estate value the amount for each heir. It asks one question per screen: the living heirs, then pregnancy, a missing heir, the obligatory bequest and the law or school, all optional and skippable.", false],
        ["القانون الافتراضي", "The default law", "الافتراضي هو القانون المصري للمواريث رقم ٧٧ لسنة ١٩٤٣ مع الوصية الواجبة. وتستطيع اختيار الجمهور أو أحد المذاهب الأربعة أو قوانين السعودية والجزائر والمغرب والأردن والإمارات وعُمان والكويت وتونس.", "The default is Egyptian inheritance law no. 77 of 1943, with the obligatory bequest. You can choose the majority view, one of the four schools, or the laws of Saudi Arabia, Algeria, Morocco, Jordan, the UAE, Oman, Kuwait and Tunisia.", false],
        ["ترتيب الحساب", "How it is calculated", "١. تُخصم من التركة مصاريف التجهيز ثم الديون ثم الوصية (حتى الثلث ما لم يوافق الورثة). ٢. يُحجب من لا يرث بوجود غيره. ٣. تُعطى الفروض لأصحابها. ٤. يأخذ العصبة الباقي. ٥. إن زادت الفروض فعول، وإن بقي شيء ولا عصبة فرد (لا يُرد على الزوج أو الزوجة إلا إذا انفردا في القانون المصري). ٦. ثم تُحسب المبالغ بالحساب الصحيح دون كسور عشرية خاطئة.", "1. Funeral costs, then debts, then the will (up to a third unless the heirs approve) come off the estate. 2. Heirs blocked by others are removed. 3. Fixed shares go to their holders. 4. The residuary heirs take the rest. 5. If the shares add up to more than the whole they are scaled down (awl); if something is left and there is no residuary heir it is returned (radd; in Egyptian law not to a spouse unless the spouse is alone). 6. The amounts are then computed with exact integer arithmetic.", false],
        ["مسائل خاصة", "Special cases", "الجد مع الإخوة، والعمرية، والمشتركة، والأكدرية، والمعادّة، والحمل، والمفقود، والوصية الواجبة لأولاد الابن المتوفى. الخلاف بين المذاهب في الجد والإخوة هو أهم ما يغيّر الأنصبة بين الاختيارات.", "The grandfather with siblings, the Umariyya, the Mushtaraka, the Akdariyya, the Mu'adda, pregnancy, a missing heir, and the obligatory bequest for the children of a son who died earlier. The schools' disagreement over the grandfather with siblings is what changes the shares most between choices.", true],
        ["ما ليس فيها", "What is not included", "لا تشمل ذوي الأرحام ولا الخنثى ولا حالات التناسخ (موت وارث قبل القسمة) ولا ميراث غير المسلمين ولا الأوقاف ولا أكثر من وصية واحدة ولا ما يُبنى على عرف خاص. وبعض المسائل النادرة (مثل المعادّة بغير حالتها المعروفة) لم يُتحقق منها. ولم تُراجع من عالم أو قاضٍ.", "It does not cover dhawu al-arham (distant relatives), khuntha, successive deaths before the division, inheritance between people of different faiths, endowments, more than one will, or special local customs. Some rare cases (such as the Mu'adda beyond its known form) have not been verified. No scholar or judge reviewed it.", true],
        ["المصادر والتحقق", "Sources and checking", "اتبعنا في الحالات المختلف فيها نتائج موقع المواريث المتخصص ووسمناها «تتبع موقع المواريث ولم تُراجع بشكل مستقل»، والنص الأساسي للقانون المصري ٧٧ لسنة ١٩٤٣. كتبنا البرنامج والنص بأنفسنا ولم ننقل كوداً أو نصاً من أي موقع. إرشاد وليس فتوى.", "Where cases are disputed we followed the results of a specialist inheritance site and tagged them \u201cfollows a specialist inheritance site, not independently verified\u201d, plus the basic text of Egyptian law 77 of 1943. We wrote the program and the text ourselves and copied no code or text from any site. Guidance, not a fatwa.", false]
    ];
    function drawStart() {
        st.kind = "start";
        body.appendChild(el("div", "", "<h2>" + esc(ar() ? "ماذا تريد؟" : TX("What would you like to do?")) + "</h2>"));
        [[ar() ? "ابدأ الحساب" : TX("Start the calculation"), ar() ? "سؤال واحد في كل شاشة، وكلها اختيارية" : TX("One question per screen, all optional")], [ar() ? "عن المواريث" : TX("About inheritance"), ar() ? "ما تحسبه الحاسبة وما لا تشمله والمصادر" : TX("What it calculates, what it lacks, the sources")]].forEach(function (o) {
            var r = el("div", "mw-row", "<div>" + esc(o[0]) + '<small style="display:block;font-size:22px;opacity:.7">' + esc(o[1]) + "</small></div>"); st.items.push(r); body.appendChild(r);
        });
        body.appendChild(el("div", "mw-ban", esc(T("disclaimer"))));
        foot.textContent = ar() ? "▲▼ للتنقل · OK للاختيار · رجوع للخروج" : TX("\u25B2\u25BC move \u00B7 OK select \u00B7 Back to close");
    }
    function drawAbout() {
        st.kind = "about"; var h = "";
        body.appendChild(el("div", "", "<h2>" + esc(ar() ? "عن المواريث" : TX("About inheritance")) + "</h2>"));
        if (NOTES_MAW.length) {
            h += '<div style="font-size:36px;font-weight:700;color:#d9a184;margin:10px 0">' + esc(ar() ? "الجزء الأول: ملاحظاتك" : TX("Part 1: your notes")) + "</div>";
            NOTES_MAW.forEach(function (n) { h += '<div style="font-size:32px;font-weight:700;color:#d9a184;margin:14px 0 6px">' + esc(LT(n, 0, 1)) + "</div>"; n[2].forEach(function (t) { h += '<div dir="rtl" lang="ar" style="margin:6px 0;padding:12px 18px;border-radius:14px;background:rgba(255,255,255,.07);line-height:1.7">' + esc(t) + "</div>"; }); });
            h += '<div style="font-size:36px;font-weight:700;color:#d9a184;margin:18px 0 10px">' + esc(ar() ? "الجزء الثاني: معلومات إضافية منّا" : TX("Part 2: more information, added by us")) + "</div>";
        }
        h += '<div style="font-size:22px;opacity:.75;margin:4px 0 10px">' + esc(ar() ? "هذا الشرح بصياغتنا من القواعد الموجودة في الحاسبة ومن المصادر المذكورة، وليس من كلامك. * تعني أن العلماء اختلفوا." : TX("This text is ours, from the rules already in the calculator and the sources named, not your words. \u2696 means scholars differ.")) + "</div>";
        ABOUT_MAW.forEach(function (a) {
            h += '<div style="font-size:34px;font-weight:700;color:#d9a184;margin:16px 0 8px;padding-bottom:6px;border-bottom:2px solid rgba(177,124,106,.35)">' + esc(LT(a, 0, 1)) + '<span style="display:inline-block;margin:0 12px;padding:2px 14px;border-radius:14px;font-size:20px;vertical-align:middle;background:rgba(80,160,255,.22);color:#cfe3ff">' + esc(ar() ? "إضافة منّا" : TX("Added by us")) + "</span>" + (a[4] ? '<span style="display:inline-block;padding:2px 14px;border-radius:14px;font-size:20px;vertical-align:middle;background:rgba(255,160,60,.22);color:#ffd9a8">' + esc(ar() ? "* اختلف العلماء" : TX("\u2696 Scholars differ")) + "</span>" : "") + "</div>";
            h += '<div style="margin:6px 0;padding:12px 18px;border-radius:14px;background:rgba(255,255,255,.07);font-size:30px;line-height:1.7' + (ar() ? "" : ";direction:ltr;text-align:left") + '">' + esc(LT(a, 2, 3)) + "</div>";
        });
        var d = el("div", "", h); d.style.cssText = "overflow:hidden;height:78%;font-size:30px"; body.appendChild(d); st.txtEl = d; st.items = []; moreCue(d);
        foot.textContent = ar() ? "▲▼ للتمرير · رجوع" : TX("\u25B2\u25BC scroll \u00B7 Back");
    }
    function drawWho() {
        body.appendChild(el("div", "", "<h2>" + esc(T("who")) + "</h2>"));
        var row = el("div", "mw-btns"), a = el("div", "mw-btn", esc(T("man"))), b = el("div", "mw-btn", esc(T("woman")));
        a.onclick = function () { st.male = true; st.qi = undefined; show(1); }; b.onclick = function () { st.male = false; st.qi = undefined; show(1); };
        row.appendChild(a); row.appendChild(b); body.appendChild(row); st.items = [a, b]; st.kind = "who";
        body.appendChild(el("div", "mw-ban", esc(T("whoHint"))));
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع للخروج" : TX("◀▶ choose · OK · Back to leave");
        if (st.male === false) st.f0 = 1;
    }
    /* one question per screen (the modal flow). Each question: id, kind, keys, ask(c) -> false to skip */
    var QS = [
        { id: "wives", kind: "circ", key: "wife", max: 4, ask: function () { return st.male; } },
        { id: "husband", kind: "yn", key: "husband", ask: function () { return !st.male; } },
        { id: "children", kind: "pair", keys: ["son", "daughter"], t: "q_children", ask: function () { return true; } },
        { id: "grand", kind: "pair", keys: ["sonson", "sondau"], t: "q_grand", ask: function () { return !st.c.son; } },
        { id: "father", kind: "yn", key: "father", ask: function () { return true; } },
        { id: "mother", kind: "yn", key: "mother", ask: function () { return true; } },
        { id: "gf", kind: "yn", key: "grandfather", ask: function () { return !st.c.father; } },
        { id: "gmm", kind: "yn", key: "gmother_m", ask: function () { return !st.c.mother; } },
        { id: "gmp", kind: "yn", key: "gmother_p", ask: function () { return !st.c.father && !st.c.mother; } },
        { id: "full", kind: "pair", keys: ["bro_f", "sis_f"], t: "q_full", ask: function () { return !st.c.father && !st.c.son; } },
        { id: "pat", kind: "pair", keys: ["bro_p", "sis_p"], t: "q_pat", ask: function () { return !st.c.father && !st.c.son; } },
        { id: "mat", kind: "pair", keys: ["bro_m", "sis_m"], t: "q_mat", ask: function () { return !st.c.father && !st.c.son; } },
        { id: "nephew", kind: "pair", keys: ["nephew_f", "nephew_p"], t: "q_nephew", ask: function () { return !st.c.father && !st.c.son && !st.c.bro_f && !st.c.bro_p; } },
        { id: "uncle", kind: "pair", keys: ["uncle_f", "uncle_p"], t: "q_uncle", ask: function () { return !st.c.father && !st.c.son && !st.c.bro_f && !st.c.bro_p && !st.c.nephew_f && !st.c.nephew_p; } }
    ];
    var ICON_ALIVE = '<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="68" fill="none" stroke="#d9a184" stroke-width="4"/><polyline points="20,80 52,80 64,40 82,112 94,80 130,80" fill="none" stroke="#d9a184" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    var ICON_DEAD = '<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="68" fill="none" stroke="#9aa6b2" stroke-width="4"/><line x1="25" y1="80" x2="125" y2="80" stroke="#9aa6b2" stroke-width="7" stroke-linecap="round"/></svg>';
    function qNext(i) { var j = i; while (++j < QS.length) if (QS[j].ask()) return j; return -1; }
    function qPrev(i) { var j = i; while (--j >= 0) if (QS[j].ask()) return j; return -1; }
    function qTitle(q) {
        if (q.t) return T(q.t);
        return T("q_" + (q.id === "wives" ? "wives" : q.id === "husband" ? "husband" : q.id));
    }
    function drawQuestion() {
        if (st.qi === undefined || st.qi < 0 || !QS[st.qi] || !QS[st.qi].ask()) st.qi = qNext(-1);
        var q = QS[st.qi]; st.kind = q.kind; st.q = q;
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:60px">' + esc(qTitle(q)) + "</h2>"));
        var row = el("div", "mw-btns"); row.style.justifyContent = "center"; row.style.alignItems = "center"; row.style.direction = (ar() && q.kind !== "pair") ? "rtl" : "ltr";
        if (q.kind === "yn") {
            [["alive", ICON_ALIVE, 1], ["dead", ICON_DEAD, 0]].forEach(function (o) {
                var b = el("div", "mw-btn", o[1] + '<div style="font-size:36px">' + esc(T(o[0])) + "</div>"); b.style.cssText = "flex:0 0 280px;margin:0 40px;border-radius:40px"; b.setAttribute("data-v", o[2]); st.items.push(b); row.appendChild(b);
            });
            st.f0 = st.c[q.key] ? 0 : 1;
        } else if (q.kind === "circ") {
            for (var n = 0; n <= q.max; n++) { var cb = el("div", "mw-btn", dg(n)); cb.style.cssText = "flex:0 0 130px;height:130px;margin:0 14px;border-radius:65px;padding:0;line-height:130px;font-size:48px"; cb.setAttribute("data-v", n); st.items.push(cb); row.appendChild(cb); }
            st.f0 = st.c[q.key] || 0;
        } else {
            row.style.display = "block"; row.style.direction = ar() ? "rtl" : "ltr";
            q.keys.forEach(function (k) {
                var r = el("div", "mw-row"); r.setAttribute("data-k", k);
                r.innerHTML = "<div>" + esc(nm(k)) + '</div><div class="mw-cnt">- ' + dg(st.c[k] || 0) + " +</div>"; st.items.push(r); row.appendChild(r);
            });
            var nx = el("div", "mw-btn", esc(T("nextB"))); nx.style.cssText = "margin-top:20px;padding:16px;font-size:34px"; st.items.push(nx); row.appendChild(nx); st.f0 = 0;
        }
        body.appendChild(row); foot.textContent = ar() ? "◀▶▲▼ للتنقل · OK للاختيار · رجوع" : TX("Arrows move · OK select · Back");
    }
    function drawSchool() {
        st.kind = "school";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:20px">' + esc(T("schoolQ")) + "</h2>"));
        var g = el("div", "mw-btns"); g.style.flexWrap = "wrap"; g.style.marginTop = "10px"; g.style.direction = ar() ? "rtl" : "ltr";
        SCHOOLS.forEach(function (o) { var b = el("div", "mw-btn", esc(LT(o, 1, 2)) + (o[0] === (st.school || "eg") ? " \u2713" : "")); b.style.cssText = "flex:0 0 22%;padding:14px 6px;font-size:30px;margin-bottom:10px"; b.setAttribute("data-s", o[0]); st.items.push(b); g.appendChild(b); });
        var sk = el("div", "mw-btn", esc(T("skipB"))); sk.style.cssText = "flex:0 0 100%;padding:12px;font-size:30px;margin-bottom:10px"; st.items.push(sk); g.appendChild(sk);
        body.appendChild(g); body.appendChild(el("div", "mw-ban", esc(T("schoolHint"))));
        st.f0 = Math.max(0, SCHOOLS.map(function (o) { return o[0]; }).indexOf(st.school || "eg"));
        foot.textContent = ar() ? "◀▶▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي" : TX("Arrows move · OK select · Back · CH: Skip");
    }
    function drawPreg() {
        st.kind = "preg";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:60px">' + esc(T("pregQ")) + "</h2>"));
        var row = el("div", "mw-btns"); row.style.justifyContent = "center";
        [["no", 0], ["yes", 1]].forEach(function (o) { var b = el("div", "mw-btn", esc(T(o[0]))); b.style.cssText = "flex:0 0 280px;margin:0 30px;padding:28px"; b.setAttribute("data-v", o[1]); st.items.push(b); row.appendChild(b); });
        body.appendChild(row); body.appendChild(el("div", "mw-ban", esc(T("pregHint")))); st.f0 = st.preg ? 1 : 0;
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع · CH: تخطي" : TX("◀▶ choose · OK · Back · CH: Skip");
    }
    function drawMiss() {
        st.kind = "miss";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:60px">' + esc(T("missQ")) + "</h2>"));
        var row = el("div", "mw-btns"); row.style.justifyContent = "center";
        [["no", 0], ["yes", 1]].forEach(function (o) { var b = el("div", "mw-btn", esc(T(o[0]))); b.style.cssText = "flex:0 0 280px;margin:0 30px;padding:28px"; b.setAttribute("data-v", o[1]); st.items.push(b); row.appendChild(b); });
        body.appendChild(row); body.appendChild(el("div", "mw-ban", esc(T("missHint")))); st.f0 = st.missing ? 1 : 0;
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع · CH: تخطي" : TX("◀▶ choose · OK · Back · CH: Skip");
    }
    function drawMissWho() {
        st.kind = "misswho";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:10px">' + esc(T("missWho")) + "</h2>"));
        var g = el("div", "mw-list"); g.style.height = "330px"; g.style.overflow = "hidden"; g.style.position = "relative";
        var ks = selected(); if (!st.missKey || ks.indexOf(st.missKey) < 0) st.missKey = ks[0];
        ks.forEach(function (k) { var r = el("div", "mw-row", "<div>" + esc(nm(k)) + (k === st.missKey ? " \u2713" : "") + "</div>"); r.setAttribute("data-s", k); st.items.push(r); g.appendChild(r); });
        body.appendChild(g); body.appendChild(el("div", "mw-ban", esc(T("missWhoHint")))); st.f0 = Math.max(0, ks.indexOf(st.missKey));
        foot.textContent = ar() ? "▲▼ للتنقل · OK · رجوع · CH: تخطي" : TX("▲▼ move · OK · Back · CH: Skip");
    }
    function drawBq() {
        st.kind = "bq";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:40px;font-size:34px">' + esc(T("bqQ")) + "</h2>"));
        var row = el("div", "mw-btns"); row.style.justifyContent = "center";
        [["no", 0], ["yes", 1]].forEach(function (o) { var b = el("div", "mw-btn", esc(T(o[0]))); b.style.cssText = "flex:0 0 280px;margin:0 30px;padding:28px"; b.setAttribute("data-v", o[1]); st.items.push(b); row.appendChild(b); });
        body.appendChild(row); body.appendChild(el("div", "mw-ban", esc(T("bqHint")))); st.f0 = st.bqOn ? 1 : 0;
        foot.textContent = ar() ? "◀▶ للاختيار · OK · رجوع · CH: تخطي" : TX("◀▶ choose · OK · Back · CH: Skip");
    }
    function drawBqPair(which) {
        st.kind = "pair"; st.bqStep = which;
        var keys = which === 1 ? ["bq_sb", "bq_sg"] : ["bq_db", "bq_dg"];
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:30px;font-size:34px">' + esc(T(which === 1 ? "bqSon" : "bqDau")) + "</h2>"));
        var row = el("div", "mw-btns"); row.style.display = "block"; row.style.marginTop = "20px";
        keys.forEach(function (k) { var r = el("div", "mw-row"); r.setAttribute("data-k", k); r.innerHTML = "<div>" + esc(nm(k)) + '</div><div class="mw-cnt">- ' + dg(st.c[k] || 0) + " +</div>"; st.items.push(r); row.appendChild(r); });
        var nx = el("div", "mw-btn", esc(T("nextB"))); nx.style.cssText = "margin-top:20px;padding:16px;font-size:34px"; st.items.push(nx); row.appendChild(nx);
        body.appendChild(row); body.appendChild(el("div", "mw-ban", esc(T("bqCountHint")))); st.f0 = 0;
        foot.textContent = ar() ? "▲▼ للتنقل · ◀▶ للعدد · OK · رجوع · CH: تخطي" : TX("▲▼ move · ◀▶ count · OK · Back · CH: Skip");
    }
    function drawFetus() {
        st.kind = "fetus";
        body.appendChild(el("div", "", '<h2 style="text-align:center;margin-top:10px">' + esc(T("fetusQ")) + "</h2>"));
        var g = el("div", "mw-list"); g.style.height = "330px"; g.style.overflow = "hidden"; g.style.position = "relative";
        FET.forEach(function (o) { var r = el("div", "mw-row", "<div>" + esc(LT(o, 1, 2)) + (o[0] === (st.fetus || "ibn") ? " \u2713" : "") + "</div>"); r.setAttribute("data-s", o[0]); st.items.push(r); g.appendChild(r); });
        body.appendChild(g); body.appendChild(el("div", "mw-ban", esc(T("fetusHint"))));
        st.f0 = Math.max(0, FET.map(function (o) { return o[0]; }).indexOf(st.fetus || "ibn"));
        foot.textContent = ar() ? "▲▼ للتنقل · OK · رجوع · CH: تخطي" : TX("▲▼ move · OK · Back · CH: Skip");
    }
    function qAdvance() { var j = qNext(st.qi); if (j < 0) show(5); else { st.qi = j; show(1); } }
    function drawHeirs() {
        st.kind = "heirs";
        var list = el("div", "mw-list"); body.appendChild(list);
        GROUPS.forEach(function (g) {
            var ks = g[2].filter(function (k) { return !(k === "husband" && st.male) && !(k === "wife" && !st.male); });
            if (!ks.length) return;
            list.appendChild(el("div", "mw-grp", esc(LT(g, 0, 1))));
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
        list.appendChild(el("div", "mw-ban", esc(T("lawLbl") + ": " + schoolName(st.school || "eg"))));
        if (st.bqOn && ((st.c.bq_sb || 0) + (st.c.bq_sg || 0) + (st.c.bq_db || 0) + (st.c.bq_dg || 0)) > 0) {   /* v8.9.97: the obligatory-bequest input is shown before calculating */
            list.appendChild(el("div", "mw-ban", esc((ar() ? "الوصية الواجبة: أبناء ابن: " : TX("Obligatory bequest: son's sons ")) + dg(st.c.bq_sb || 0) + (ar() ? "، بنات ابن: " : TX(", son's daughters ")) + dg(st.c.bq_sg || 0) + (ar() ? "، أبناء بنت: " : TX(", daughter's sons ")) + dg(st.c.bq_db || 0) + (ar() ? "، بنات بنت: " : TX(", daughter's daughters ")) + dg(st.c.bq_dg || 0))));
        }
        if (st.missing && st.missKey) list.appendChild(el("div", "mw-ban", esc(T("missWho").replace(/ \(.*\)$/, "") + " " + nm(st.missKey))));
        if (st.preg) list.appendChild(el("div", "mw-ban", esc(T("pregQ").replace(/ \(.*\)$/, "") + " " + LT(FET.filter(function (o) { return o[0] === (st.fetus || "ibn"); })[0], 1, 2))));
        list.appendChild(el("div", "mw-ban", esc(T("notCovered"))));
        var ed = el("div", "mw-btn", esc(T("edit"))), go = el("div", "mw-btn", esc(T("calc")));
        var bar = el("div", "mw-btns"); bar.style.marginTop = "14px"; ed.style.fontSize = go.style.fontSize = "34px"; ed.style.padding = go.style.padding = "16px";
        bar.appendChild(ed); bar.appendChild(go); list.appendChild(bar);
        st.items = [ed, go]; st.f0 = sel.length ? 1 : 0;
        foot.textContent = ar() ? "▲▼ للتمرير · ◀▶ للاختيار · OK · رجوع" : TX("▲▼ scroll · ◀▶ choose · OK · Back");
    }
    function reason(r) {
        if (r.blocked) { var b = BLOCK[r.by]; return T("blocked") + (b ? " - " + LT(b, 0, 1) : ""); }
        return r.kind === "awl" ? (ar() ? "عول" : TX("Awl")) : (r.kind === "radd" ? (ar() ? "رد" : TX("Radd")) : "");
    }
    /* exact integer money: amount in whole units (max 10 digits); share n/d -> nearest 0.01 using integers only */
    var overflowSeen = false;   /* a share too large for exact cents shows "-" and a note, never NaN */
    function moneyC(c) {
        if (c === null) { overflowSeen = true; return "-"; }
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
        st.disp = el("div", "mw-ban", ""); st.disp.style.fontSize = "44px"; st.disp.style.direction = "ltr"; st.disp.style.textAlign = "center"; body.appendChild(st.disp);
        var pad = el("div", "mw-pad"); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "mw-btn", k === "<" ? (APL.lang === "ar" ? "حذف" : (APL.tx ? APL.tx("Delete") : "Delete")) : (k === "C" ? "C" : k)); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "mw-btns"); bar.style.marginTop = "4px";
        var sk = el("div", "mw-btn", esc(T("skip"))), ct = el("div", "mw-btn", esc(T("cont")));
        sk.style.cssText = ct.style.cssText = "padding:8px;font-size:30px"; bar.appendChild(sk); bar.appendChild(ct); body.appendChild(bar);
        st.items.push(sk); st.items.push(ct);
        if (st.fld === "will") { var ap = el("div", "mw-btn", ""); ap.style.cssText = "margin-top:8px;padding:10px;font-size:30px"; ap.setAttribute("data-ap", "1"); st.apB = ap; st.items.push(ap); body.appendChild(ap); apRefresh(); }
        body.appendChild(el("div", "mw-ban", esc(T(st.fld === "amount" ? "amountHint" : "optHint"))));
        st.f0 = 4; amtRefresh(); foot.textContent = T("amtKeys") + (ar() ? " · CH: تخطي" : TX(" · CH: Skip"));
    }
    function amtRefresh() { st.disp.textContent = amtText(); }
    function apRefresh() { if (st.apB) st.apB.textContent = T("approve") + ": " + (st.approved ? T("yes") : T("no")); }
    function nextField(skipAll) {
        if (!st.amountDone) { st.amountDone = true; if (skipAll) st.vals.amount = ""; st.fi = 1; st.qi = undefined; show(0); return; }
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
        overflowSeen = false; var res = E.calc(st.c, st.male, st.school || "eg"), v = st.vals || {}, net = v.amount ? E.netEstate(+v.amount, +v.funeral || 0, +v.debts || 0, +v.will || 0, !!st.approved) : null, list = el("div", "mw-list"); body.appendChild(list);
        var again = el("div", "mw-btn", esc(T("again"))), ed = el("div", "mw-btn", esc(T("edit")));
        var bqLines = st.bqOn ? [{ kind: "son", boys: st.c.bq_sb || 0, girls: st.c.bq_sg || 0 }, { kind: "daughter", boys: st.c.bq_db || 0, girls: st.c.bq_dg || 0 }] : [];
        var pg = (st.preg && res.ok) ? E.calcPregnancy(st.c, st.male, st.school || "eg", st.fetus || "ibn") : ((st.missing && res.ok) ? E.calcMissing(st.c, st.male, st.school || "eg", st.missKey) : null);
        var bqr = (st.bqOn && res.ok && bqLines.some(function (l) { return l.boys + l.girls > 0; })) ? E.calcBequest(st.c, st.male, st.school || "eg", bqLines) : null;
        if (res.clamped && res.clamped.length) list.appendChild(el("div", "mw-ban mw-warn", esc(T("clampNote"))));   /* v8.9.108: a cut count is never silent */
        if (res.invalid && res.invalid.length) list.appendChild(el("div", "mw-ban mw-warn", esc(T("badNote"))));
        if (bqr && pg) list.appendChild(el("div", "mw-ban mw-warn", esc(T("bqWithHeld"))));
        if (st.preg && st.missing && res.ok) list.appendChild(el("div", "mw-ban mw-warn", esc(T("pgMiss"))));
        if (bqr && !bqr.ok) {
            list.appendChild(el("div", "mw-ban mw-warn", esc(T("bqUnsupported"))));
        } else if (bqr) {
            list.appendChild(el("div", "mw-grp", esc(T("result"))));
            function bqRow(name, f, each, cnt) { var g = cnt > 1 ? f : (each || f); var d = el("div", "mw-row", "<div>" + name + (cnt > 1 && each ? perHtml(each, net) : "") + '</div>' + resCluster(net ? moneyC(E.centsOf(net.net, g)) : "", g)); st.items.push(d); list.appendChild(d); }
            bqr.bequests.forEach(function (b) {
                var tl = esc(T("bqLbl") + " - " + T(b.kind === "son" ? "bqSonLbl" : "bqDauLbl"));
                if (b.eachBoy) bqRow(tl + (b.boys > 1 ? " (" + dg(b.boys) + ")" : "") + "<small>" + esc(ar() ? "ولد" : TX("boy")) + "</small>", timesK(b.eachBoy, b.boys), b.eachBoy, b.boys);
                if (b.eachGirl) bqRow(tl + (b.girls > 1 ? " (" + dg(b.girls) + ")" : "") + "<small>" + esc(ar() ? "بنت" : TX("girl")) + "</small>", timesK(b.eachGirl, b.girls), b.eachGirl, b.girls);
            });
            bqr.rows.forEach(function (r) {
                if (r.blocked) { var xb = el("div", "mw-row mw-ex", "<div>" + esc(nm(r.key)) + (r.count > 1 ? " (" + dg(r.count) + ")" : "") + "<small>" + esc(reason(r)) + "</small></div>"); st.items.push(xb); list.appendChild(xb); return; }
                bqRow(esc(nm(r.key)) + (r.count > 1 ? " (" + dg(r.count) + ")" : ""), r.share, r.each, r.count);
            });
            list.appendChild(el("div", "mw-ban mw-warn", esc(T("bqNote"))));
        }
        else if (pg && !pg.ok) {
            list.appendChild(el("div", "mw-ban mw-warn", esc(T("pregUnsupported"))));
        } else if (pg && res.ok) {
            list.appendChild(el("div", "mw-grp", esc(T("result") + " - " + T("paidLbl"))));
            pg.rows.forEach(function (r) {
                var d = el("div", "mw-row" + (r.blocked ? " mw-ex" : "")), ex = isZ(r.extra) ? "" : "<small>" + esc(T("extraLbl") + ": " + (r.extra.n + "/" + r.extra.d).replace(/\d+/g, dg)) + "</small>";
                var why2 = reason(r);
                d.innerHTML = "<div>" + esc(nm(r.key)) + (r.count > 1 ? " (" + dg(r.count) + ")" : "") + ex + (why2 ? "<small>" + esc(why2) + "</small>" : "") + (!r.blocked && r.count > 1 ? perHtml(r.each, net) : "") + '</div>' + (r.blocked ? "" : resCluster(net ? moneyC(E.centsOf(net.net, r.count > 1 ? r.paid : r.each)) : "", r.count > 1 ? r.paid : r.each));
                st.items.push(d); list.appendChild(d);
            });
            var hd = el("div", "mw-row", "<div>" + esc(T(st.preg ? "heldLbl" : "heldMiss")) + '</div>' + resCluster(net ? moneyC(E.centsOf(net.net, pg.held)) : "", pg.held));
            st.items.push(hd); list.appendChild(hd);
            list.appendChild(el("div", "mw-ban mw-warn", esc(!st.preg ? T("missNote") : (ar() ? "الحمل: يُصرف الأقل ويُوقف الباقي حتى الولادة. يتبع موقع المواريث ولم يُراجع بشكل مستقل." : TX("Pregnancy: the smallest share is paid now and the rest is held until birth. Follows a specialist inheritance site, not independently verified.")))));
        } else if (!res.ok) {
            var msg = res.unsupported === "school" ? T("badSchool") : (res.unsupported ? T("unsupported") : (res.error === "male_with_husband" ? T("e_male_husband") : (res.error === "female_with_wife" ? T("e_female_wife") : (res.error === "no_heirs" ? T("none") : T("error")))));
            list.appendChild(el("div", "mw-ban mw-warn", esc(msg)));
        } else {
            list.appendChild(el("div", "mw-grp", esc(T("result") + " - " + T("base") + " " + dg(res.base))));
            res.rows.forEach(function (r) {
                var d = el("div", "mw-row" + (r.blocked ? " mw-ex" : "")), why = reason(r);
                /* multi-person rows: the cluster shows the GROUP total; the per-person share is written out so nobody wonders whose number it is */
                var per = "";
                if (!r.blocked && r.count > 1) {
                    var pparts = [];
                    if (net) pparts.push(moneyC(E.centsOf(net.net, r.each)));
                    pparts.push(dg(r.each.n) + (r.each.d === 1 ? "" : "/" + dg(r.each.d)));
                    pparts.push(pct(r.each));
                    per = "<small>" + esc(ar() ? "نصيب الفرد الواحد: " : TX("Per person: ")) + '<span dir="ltr">' + pparts.join(" \u00B7 ") + "</span></small>";
                }
                var name = esc(nm(r.key)) + (r.count > 1 ? " (" + dg(r.count) + ")" : "") + (why ? "<small>" + esc(why) + "</small>" : "") + per;
                var grp = r.count > 1 ? r.share : r.each;
                var val = r.blocked ? "" : resCluster(net ? moneyC(E.centsOf(net.net, grp)) : "", grp);
                d.innerHTML = "<div>" + name + "</div>" + val; st.items.push(d); list.appendChild(d);
            });
            if (res.bayt) { var bd = el("div", "mw-row", "<div>" + esc(T("bayt")) + '</div>' + resCluster(net ? moneyC(E.centsOf(net.net, res.bayt)) : "", res.bayt)); st.items.push(bd); list.appendChild(bd); }
            res.cases.forEach(function (cs) { if (CASE_TXT[cs]) list.appendChild(el("div", "mw-ban" + (res.unverified.indexOf(cs) >= 0 || cs.indexOf("grandfather") === 0 ? " mw-warn" : ""), esc(LT(CASE_TXT[cs], 0, 1)))); });
            res.unverified.forEach(function (cs) { if (res.cases.indexOf(cs) < 0 && CASE_TXT[cs]) list.appendChild(el("div", "mw-ban mw-warn", esc(LT(CASE_TXT[cs], 0, 1)))); });
            if (res.rows.some(function (r) { return !r.blocked && r.count > 1; })) list.appendChild(el("div", "mw-ban", esc(ar() ? "الرقم الكبير نصيب المجموعة كلها، والمكتوب تحت الاسم نصيب الفرد الواحد." : TX("The large figure is the whole group's share; the line under the name is each one person's share."))));
        }
        if (res.ok && net) {
            var sm = esc(T("amt")) + ': <span dir="ltr">' + dg(grp(v.amount)) + "</span>" + (net.funeral ? " | " + esc(T("sFun")) + ': <span dir="ltr">' + moneyC(net.funeral) + "</span>" : "") + (net.debts ? " | " + esc(T("sDebt")) + ': <span dir="ltr">' + moneyC(net.debts) + "</span>" : "") + (net.will ? " | " + esc(T("sWill")) + ': <span dir="ltr">' + moneyC(net.will) + "</span>" : "") + " | " + esc(T("sNet")) + ': <span dir="ltr">' + moneyC(net.net) + "</span>";
            list.appendChild(el("div", "mw-ban", sm));
            if (net.willCapped) list.appendChild(el("div", "mw-ban mw-warn", esc(T("capped"))));
            if (net.debtsExceeded) list.appendChild(el("div", "mw-ban mw-warn", esc(T("exceeded"))));
            list.appendChild(el("div", "mw-ban", esc(T("amtRound"))));
        }
        if (overflowSeen) list.appendChild(el("div", "mw-ban mw-warn", esc(T("bigNote"))));
        list.appendChild(el("div", "mw-ban", esc(T("netEstate"))));
        list.appendChild(el("div", "mw-ban", esc(T("disclaimer"))));
        var bar = el("div", "mw-btns"); bar.style.marginTop = "14px"; ed.style.fontSize = again.style.fontSize = "34px"; ed.style.padding = again.style.padding = "16px";
        var ab = el("div", "mw-btn", esc(ar() ? "عن المواريث" : TX("About"))); ab.style.cssText = "flex:0 0 auto;font-size:26px;padding:12px 22px;align-self:center"; bar.appendChild(ed); bar.appendChild(again); bar.appendChild(ab); list.appendChild(bar);
        st.items.push(ed); st.items.push(again); st.items.push(ab); st.resBtn = [ed, again, ab]; st.f0 = 0;
        foot.textContent = ar() ? "▲▼ للتمرير · OK · رجوع للخروج" : TX("▲▼ scroll · OK · Back to close");
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;           /* volume keys go to the system */
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        /* key-repeat gate: held keys land one step per 170 ms; deliberate presses and digits are not dropped */
        var _now = Date.now();
        if (e.repeat && !(c >= 48 && c <= 57) && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) {   /* Tizen ChannelUp / ChannelDown = Skip on every optional question; Back and other keys are unchanged */
            if (kind === "amount") { if (!st.amountDone) nextField(true); else { st.vals[st.fld] = ""; nextField(); } }
            else if (kind === "school") show(6);
            else if (kind === "preg") { st.preg = false; show(8); }
            else if (kind === "miss") { st.missing = false; show(10); }
            else if (kind === "misswho") { if (!st.missKey) st.missKey = selected()[0]; show(10); }
            else if (kind === "fetus") { if (!st.fetus) st.fetus = "ibn"; show(10); }
            else if (kind === "bq") { st.bqOn = false; show(2); }
            else if (kind === "pair" && st.bqStep) { if (st.bqStep === 1) show(12); else show(2); }
            return;
        }
        if (kind === "start") {
            if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) close();
            else if (c === K.DOWN) setFocus(it, f + 1); else if (c === K.UP) setFocus(it, f - 1);
            else if (c === K.ENTER) { if (f === 0) { st.fi = 0; st.amountDone = false; show(3); } else { st.aboutBack = 21; show(20); } }
            return;
        }
        if (kind === "about") { if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) show(st.aboutBack || 4); else if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140; return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { if (st.step === 0) { st.amountDone = false; st.fi = 0; show(3); } else if (st.step === 1 && qPrev(st.qi) >= 0) { st.qi = qPrev(st.qi); show(1); } else if (st.step === 3) { if (!st.amountDone) show(21); else if (st.fi > 1) { st.fi--; show(3); } else show(2); } else if (st.step === 4) close();   /* v8.8.5: his call - Back on the result screen leaves the calculator for the Prayer page, not one step into the math */ else if (st.step === 5) { st.qi = qPrev(QS.length); if (st.qi < 0) show(0); else show(1); } else if (st.step === 2) show(st.bqOn ? 12 : 10); else if (st.step === 10) show(st.preg ? 7 : (st.missing ? 9 : 8)); else if (st.step === 11) show(10); else if (st.step === 12) show(11); else if (st.step === 8) show(6); else if (st.step === 9) show(8); else if (st.step === 6) show(5); else if (st.step === 7) show(6); else show(st.step - 1); return; }
        if ((kind === "review" || kind === "result") && st.readList) {
            if (c === K.DOWN && st.readList.scrollTop + st.readList.clientHeight < st.readList.scrollHeight - 1) { st.readList.scrollTop += 140; return; }
            if (c === K.UP && st.readList.scrollTop > 0) { st.readList.scrollTop -= 140; return; }
        }
        if (kind === "who") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { st.male = (f === 0); st.qi = undefined; st.c = {}; show(1); }
        } else if (kind === "yn" || kind === "circ") {
            if (ar() ? (c === K.RIGHT || c === K.UP) : (c === K.LEFT || c === K.UP)) setFocus(it, f - 1); else if (ar() ? (c === K.LEFT || c === K.DOWN) : (c === K.RIGHT || c === K.DOWN)) setFocus(it, f + 1);
            else if (c === K.ENTER) { st.c[st.q.key] = +it[f].getAttribute("data-v"); qAdvance(); }
        } else if (kind === "pair") {
            var pr = it[f], pk = pr && pr.getAttribute && pr.getAttribute("data-k");
            if (c === K.DOWN) setFocus(it, f + 1); else if (c === K.UP) setFocus(it, f - 1);
            else if (pk && (c === K.RIGHT || c === K.LEFT)) { st.c[pk] = Math.max(0, Math.min(99, (st.c[pk] || 0) + (c === K.RIGHT ? 1 : -1))); refreshCount(pr); }
            else if (c === K.ENTER && !pk) { if (st.bqStep) { if (st.bqStep === 1) show(12); else show(2); } else qAdvance(); }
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
        } else if (kind === "school") {
            var rt = ar() ? -1 : 1, n5 = it.length - 1;
            if (c === K.LEFT) setFocus(it, f === n5 ? f : Math.max(0, Math.min(n5 - 1, f - rt))); else if (c === K.RIGHT) setFocus(it, f === n5 ? f : Math.max(0, Math.min(n5 - 1, f + rt)));
            else if (c === K.DOWN) setFocus(it, f >= n5 - 4 ? n5 : f + 4); else if (c === K.UP) setFocus(it, f === n5 ? n5 - 1 : Math.max(0, f - 4));
            else if (c === K.ENTER) { var sv = it[f].getAttribute("data-s"); if (sv) st.school = sv; show(6); }
        } else if (kind === "preg") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { st.preg = f === 1; if (st.preg) { st.missing = false; show(7); } else show(8); }
        } else if (kind === "miss") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { st.missing = f === 1 && selected().length > 0; if (st.missing) show(9); else show(10); }
        } else if (kind === "bq") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { st.bqOn = f === 1; if (st.bqOn) show(11); else show(2); }
        } else if (kind === "misswho") {
            if (c === K.DOWN) setFocus(it, Math.min(it.length - 1, f + 1)); else if (c === K.UP) setFocus(it, Math.max(0, f - 1));
            else if (c === K.ENTER) { st.missKey = it[f].getAttribute("data-s"); show(10); }
        } else if (kind === "fetus") {
            if (c === K.DOWN) setFocus(it, Math.min(it.length - 1, f + 1)); else if (c === K.UP) setFocus(it, Math.max(0, f - 1));
            else if (c === K.ENTER) { st.fetus = it[f].getAttribute("data-s"); show(10); }
        } else if (kind === "review") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) setFocus(it, f ? 0 : 1);
            else if (c === K.ENTER) { if (f === 0) { st.qi = undefined; show(1); } else if (selected().length) { if (st.vals && st.vals.amount) { st.fi = 1; show(3); } else show(4); } }
        } else if (kind === "amount") {
            var dgt = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (dgt >= 0) amtPress(String(dgt));
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 12; setFocus(it, f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }   /* v8.8.3: the pad is LTR, the buttons bar under it is RTL */
            else if (c === K.DOWN) setFocus(it, f < 9 ? f + 3 : (f < 12 ? (f === 11 ? 13 : 12) : (f < 14 ? 14 : f))); else if (c === K.UP) setFocus(it, f < 3 ? f : (f < 12 ? f - 3 : (f === 12 ? 9 : (f === 13 ? 10 : 12))));
            else if (c === K.ENTER) {
                if (f < 12) amtPress(PAD[f]);
                else if (it[f] === st.apB) { st.approved = !st.approved; apRefresh(); }
                else if (f === 12) { if (!st.amountDone) nextField(true); else { st.vals[st.fld] = ""; nextField(); } }
                else nextField();
            }
        } else if (kind === "result") {
            /* v8.8.3: the buttons row is RTL, so LEFT/RIGHT follow the screen, not the index */
            if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(it, f + 1); else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(it, f - 1);
            else if (c === K.ENTER) {
                if (it[f] === st.resBtn[0]) { st.qi = undefined; show(1); } else if (it[f] === st.resBtn[2]) { st.aboutBack = 4; show(20); } else if (it[f] === st.resBtn[1]) { st.c = {}; st.vals = null; st.fi = 0; st.approved = false; st.amountDone = false; st.preg = false; st.missing = false; st.missKey = undefined; st.fetus = undefined; st.bqOn = false; st.school = undefined; show(3); }
            }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    /* heirs list: scrolling follows focus, also for the non-row items */
    function open(done) {
        ensureCss();
        if (box) close();
        st = { step: 0, male: true, c: {}, f: 0, items: [], kind: "who", done: done };
        box = el("div", "mw-box apl-gbox");
        var head = el("div", "mw-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "mw-body"); foot = el("div", "mw-foot");
        box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
        /* mouse / touch support for the preview */
        box.addEventListener("click", function (ev) { var t = ev.target, i = st.items.indexOf(t.closest ? (t.closest(".mw-row") || t.closest(".mw-btn")) : t); if (i >= 0) { setFocus(st.items, i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        st.fi = 0; st.amountDone = false; show(21);
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.mawareeth = { open: open, close: close,
        /* CH = Skip on the optional questions; the global "CH opens Settings" hotkey yields in exactly those steps */
        usesChannelKeys: function () { if (!box || !st) return false; var k = st.kind; return k === "amount" || k === "school" || k === "preg" || k === "miss" || k === "misswho" || k === "fetus" || k === "bq" || (k === "pair" && !!st.bqStep); } };
})(window);
