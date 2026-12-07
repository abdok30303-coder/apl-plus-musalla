/* finhealth.js - the financial health score window (lazy-loaded): 7 criteria, a score out of 100, per-criterion
   breakdown, tips, guide and FAQ. A faithful port of the ahsebli.com "مقياس الصحة المالية" tool, in the same TV style as the qada/zakat windows: one question per screen,
   remote only (arrows, OK, Back, digits; ChannelUp/Down = Skip). Nothing leaves the device.
   The scoring thresholds and the Arabic wording match the reference page; "ريال" in labels became "بعملتك"
   (the user's own currency) - the computed numbers are currency-neutral. Educational content is the site's own words.
   Not financial advice; a guidance tool only. */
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

    /* ---------- the 7 criteria, thresholds exactly as the reference page ---------- */
    /* each: [key, ar name, en name, max] */
    var CATS = [
        ["incomeVsExpenses", "الدخل مقابل المصاريف", "Income vs expenses", 20],
        ["emergencyFund", "صندوق الطوارئ", "Emergency fund", 15],
        ["debtRatio", "نسبة الديون", "Debt ratio", 15],
        ["savingsRate", "معدل الادخار", "Savings rate", 15],
        ["investments", "الاستثمارات", "Investments", 10],
        ["retirement", "التقاعد", "Retirement", 15],
        ["insurance", "التأمين", "Insurance", 10]
    ];
    function scIncome(d) {
        if (!(d.income > 0)) return { score: 0, tips: [], na: true };   /* v8.9.97: 0/0 used to give the full 200 */
        if (d.expGiven === false) return { score: 0, tips: [T("أدخل مصاريفك الشهرية عشان نحسب هذا البند", "Enter your monthly expenses so this item can be scored")], na: true };   /* v8.9.97: a skipped expenses question is not zero expenses (it gave 200/200) */
        if (d.expenses > d.income) return { score: 0, tips: [T("مصاريفك أكبر من دخلك! هذا خطر مالي كبير — ابدأ بتقليل المصاريف الآن", "Your expenses exceed your income! That is a serious risk - start cutting expenses now")] };
        var ratio = d.expenses / d.income, score;
        if (ratio > 0.9) score = 4; else if (ratio > 0.8) score = 8; else if (ratio > 0.7) score = 14; else if (ratio > 0.5) score = 18; else score = 20;
        var tips = [];
        if (ratio > 0.7) tips.push(T("مصاريفك ", "Your expenses are ") + dg(Math.round(ratio * 100)) + T("% من دخلك — حاول تخفيضها إلى 70% أو أقل", "% of your income - try to bring them to 70% or less"));
        return { score: score, tips: tips };
    }
    function scEmergency(d) {
        if (d.expenses <= 0) return { score: 0, tips: [], na: true };
        var months = d.emergency / d.expenses, score;
        if (months < 0.5) score = 0; else if (months < 1) score = 3; else if (months < 3) score = 7; else if (months < 6) score = 12; else score = 15;
        var tips = [];
        if (months < 3) tips.push(T("صندوق طوارئك يغطي ", "Your emergency fund covers ") + dg(months.toFixed(1)) + T(" شهر فقط — اهدف لـ 3 أشهر (", " months only - aim for 3 months (") + num(3 * d.expenses - d.emergency) + T(" إضافي بعملتك)", " more in your currency)"));
        else if (months < 6) tips.push(T("جيد! زد صندوق طوارئك إلى 6 أشهر للحصول على الدرجة الكاملة", "Good! Grow your emergency fund to 6 months for the full score"));
        return { score: score, tips: tips };
    }
    function scDebt(d) {
        if (d.income <= 0) return { score: 0, tips: [], na: true };
        var ratio = d.debtPayment / d.income, score;
        if (ratio > 0.5) score = 0; else if (ratio > 0.33) score = 4; else if (ratio > 0.2) score = 8; else if (ratio > 0.1) score = 12; else score = 15;
        var tips = [];
        if (ratio > 0.33) tips.push(T("نسبة ديونك ", "Your debt ratio is ") + dg(Math.round(ratio * 100)) + T("% من دخلك — يُنصح عموماً بألا تتجاوز 33%", "% of your income - it is generally advised to stay under 33%"));
        else if (ratio > 0.2) tips.push(T("نسبة ديونك معقولة لكن حاول خفضها تحت 20% لمرونة أكبر", "Your debt ratio is reasonable, but try under 20% for more flexibility"));
        return { score: score, tips: tips };
    }
    function scSavings(d) {
        if (d.income <= 0) return { score: 0, tips: [], na: true };
        var rate = d.savings / d.income, score;
        if (rate <= 0) score = 0; else if (rate < 0.05) score = 4; else if (rate < 0.10) score = 8; else if (rate < 0.15) score = 11; else if (rate < 0.20) score = 14; else score = 15;
        var tips = [];
        if (rate < 0.10) tips.push(T("معدل ادخارك ", "Your savings rate is only ") + dg(Math.round(rate * 100)) + T("% فقط — اهدف لـ 20% (قاعدة 50/30/20)", "% - aim for 20% (the 50/30/20 rule)"));
        else if (rate < 0.20) tips.push(T("جيد! ارفع معدل ادخارك إلى 20% لتحقيق أهدافك أسرع", "Good! Raise your savings rate to 20% to reach your goals sooner"));
        return { score: score, tips: tips };
    }
    function scInvest(d) {
        if (d.income <= 0) return { score: 0, tips: [], na: true };
        var ratio = d.investments / (d.income * 12), score;
        if (ratio <= 0) score = 0; else if (ratio < 0.25) score = 3; else if (ratio < 0.5) score = 6; else if (ratio < 1) score = 8; else score = 10;
        var tips = [];
        if (ratio < 0.5) tips.push(T("استثماراتك أقل من نصف راتبك السنوي — ابدأ بالاستثمار في صناديق متنوعة", "Your investments are under half your yearly income - start with diversified funds"));
        return { score: score, tips: tips };
    }
    function scRetire(d) {
        if (d.income <= 0 || d.age <= 0) return { score: 0, tips: [], na: true };
        var targetMult;
        if (d.age < 30) targetMult = 0.5; else if (d.age < 35) targetMult = 1; else if (d.age < 40) targetMult = 2; else if (d.age < 45) targetMult = 3;
        else if (d.age < 50) targetMult = 4; else if (d.age < 55) targetMult = 6; else if (d.age < 60) targetMult = 7; else if (d.age < 65) targetMult = 8; else targetMult = 10;
        var target = d.income * 12 * targetMult, progress = target > 0 ? d.retirement / target : 0, score;
        if (progress >= 1) score = 15; else if (progress >= 0.75) score = 13; else if (progress >= 0.5) score = 10; else if (progress >= 0.25) score = 7; else if (progress > 0) score = 3; else score = 0;
        var tips = [];
        if (progress < 0.5) tips.push(T("ادخار تقاعدك ", "Your retirement saving is ") + dg(Math.round(progress * 100)) + T("% من الهدف لعمرك — اهدف لـ ", "% of the target for your age - aim for ") + num(target) + T(" بعملتك بنهاية الـ ", " in your currency by the end of age ") + dg(d.age));
        return { score: score, tips: tips };
    }
    function scInsurance(d) {
        var map = { none: 0, health: 5, "health-life": 8, comprehensive: 10 };
        var score = map[d.insurance] != null ? map[d.insurance] : 0, tips = [];
        if (d.insurance === "none") tips.push(T("ليس لديك أي تأمين — احصل على تأمين طبي كحد أدنى فوراً", "You have no insurance - get medical cover at least, right away"));
        else if (d.insurance === "health") tips.push(T("أضف تأمين حياة إذا كان لديك معالون للحصول على نقاط أكثر", "Add life insurance if you have dependants for more points"));
        return { score: score, tips: tips };
    }
    var SCORERS = { incomeVsExpenses: scIncome, emergencyFund: scEmergency, debtRatio: scDebt, savingsRate: scSavings, investments: scInvest, retirement: scRetire, insurance: scInsurance };
    function gradeOf(total) {
        if (total >= 90) return [T("A+ ممتاز", "A+ excellent"), T("أنت في القمة المالية، استمر", "you are at the financial top, keep going"), "#22c55e"];
        if (total >= 80) return [T("A جيد جداً", "A very good"), T("وضعك قوي مع مجال بسيط للتحسين", "a strong position with a little room to improve"), "#4ade80"];   /* the A band sits in the green family under A+, so the ramp runs green, green, blue, amber, orange, red */
        if (total >= 70) return [T("B جيد", "B good"), T("أساس متين لكن تحتاج لتحسينات واضحة", "a solid base, but clear improvements are needed"), "#60a5fa"];
        if (total >= 60) return [T("C مقبول", "C acceptable"), T("تحتاج لخطة تحسين فورية", "you need an improvement plan now"), "#f59e0b"];
        if (total >= 50) return [T("D يحتاج تحسين", "D needs improvement"), T("خطر مالي متوسط", "moderate financial risk"), "#fb923c"];
        return [T("F حرج", "F critical"), T("خطر مالي كبير، ابدأ بخطوات فورية", "serious financial risk, start with immediate steps"), "#ef4444"];
    }

    /* ---------- questions, site order and wording (currency neutral: "بعملتك" instead of "ريال") ---------- */
    var F = [
        ["income", "الدخل الشهري الصافي (بعملتك)", "Net monthly income (your currency)", "بعد خصم الضرائب والتأمينات", "After taxes and insurance deductions"],
        ["expenses", "المصاريف الشهرية الكلية (بعملتك)", "Total monthly expenses (your currency)", "إيجار، طعام، مواصلات، فواتير", "Rent, food, transport, bills"],
        ["emergency", "المبلغ الحالي في صندوق الطوارئ (بعملتك)", "The amount in your emergency fund now (your currency)", "المثالي: 6 أشهر من مصاريفك", "Ideal: 6 months of your expenses"],
        ["debtPayment", "إجمالي أقساط الديون الشهرية (بعملتك)", "Total monthly debt installments (your currency)", "قروض + بطاقات ائتمان + أقساط", "Loans + credit cards + installments"],
        ["savings", "المبلغ المُدخر شهرياً (بعملتك)", "The amount saved each month (your currency)", "الموصى به: 20% من الدخل", "Recommended: 20% of income"],
        ["investments", "إجمالي قيمة الاستثمارات (بعملتك)", "Total value of investments (your currency)", "أسهم، صناديق، عقار استثماري", "Stocks, funds, investment property"],
        ["age", "عمرك الحالي", "Your current age", "", ""],
        ["retirement", "إجمالي ادخار التقاعد (بعملتك)", "Total retirement saving (your currency)", "التأمينات الاجتماعية + ادخار شخصي للتقاعد", "Social insurance + personal retirement saving"]
    ];
    var INS = [["none", "لا يوجد تأمين", "No insurance"], ["health", "تأمين طبي فقط", "Medical only"], ["health-life", "تأمين طبي + تأمين حياة", "Medical + life"], ["comprehensive", "تأمين شامل (طبي + حياة + إعاقة)", "Comprehensive (medical + life + disability)"]];

    /* ---------- the guide: the reference page's own educational sections and FAQ ---------- */
    var GUIDE = [
        ["ما هي الصحة المالية ولماذا تهم؟", "What is financial health, and why does it matter?",
            "الصحة المالية هي حالة توازن مالي تسمح لك بتلبية احتياجاتك اليومية، تحقيق أهدافك المالية، والاستعداد للمستقبل دون قلق دائم. مثل الصحة الجسدية — لا يكفي أن تكون \"بخير الآن\"، بل يجب أن تكون لديك عادات صحية تضمن استمرار هذه الحالة.\n\nالأشخاص الأصحاء مالياً يشتركون في ست صفات أساسية: دخلهم أكبر من مصاريفهم، لديهم صندوق طوارئ كافٍ، يدخرون بانتظام، يستثمرون للمستقبل، ديونهم تحت السيطرة، ومؤمنون ضد الكوارث المالية.",
            "Financial health is a state of balance that lets you cover your daily needs, reach your goals, and prepare for the future without constant worry. Like physical health, being \"fine now\" is not enough; you need habits that keep it going.\n\nFinancially healthy people share six traits: income above expenses, a sufficient emergency fund, regular saving, investing for the future, debt under control, and protection against financial disasters."],
        ["كيف تُحسب درجتك من 100؟", "How your score out of 100 is computed",
            "المقياس يعتمد على 7 معايير:\nنسبة المصاريف للدخل (200 نقطة): كلما قلّت نسبة مصاريفك للدخل، زادت مرونتك المالية.\nصندوق الطوارئ (150 نقطة): عدد أشهر المصاريف التي يغطيها. الهدف 6 أشهر.\nنسبة الديون (150 نقطة): أقساط ديونك شهرياً مقارنة بدخلك. الحد الآمن 33% فأقل.\nمعدل الادخار (150 نقطة): نسبة ما تدخره من دخلك شهرياً. الهدف 20%.\nالاستثمارات (100 نقطة): قيمة محفظتك مقارنة بدخلك السنوي.\nالتقاعد (150 نقطة): ادخار التقاعد مقارنة بما يجب أن يكون عليه في عمرك.\nالتأمين (100 نقطة): مستوى الحماية من الكوارث المالية.",
            "The score uses 7 criteria: expenses to income (200 points) - the lower, the more flexible; emergency fund (150) - months of expenses it covers, target 6; debt ratio (150) - monthly installments over income, safe at 33% or less; savings rate (150) - target 20%; investments (100) - portfolio against yearly income; retirement (150) - saving against the target for your age; insurance (100) - protection level."],
        ["تفسير الدرجات", "Reading the grades",
            "90-100 (A+): ممتاز — أنت في القمة المالية، استمر.\n80-89 (A): جيد جداً — وضعك قوي مع مجال بسيط للتحسين.\n70-79 (B): جيد — أساس متين لكن تحتاج لتحسينات واضحة.\n60-69 (C): مقبول — تحتاج لخطة تحسين فورية.\n50-59 (D): يحتاج تحسين — خطر مالي متوسط.\nأقل من 50 (F): حرج — خطر مالي كبير، ابدأ بخطوات فورية.",
            "90-100 (A+): excellent - at the top, keep going. 80-89 (A): very good - strong, a little room to improve. 70-79 (B): good - solid base, clear improvements needed. 60-69 (C): acceptable - an improvement plan is needed now. 50-59 (D): needs improvement - moderate risk. Under 50 (F): critical - serious risk, immediate steps."],
        ["خطوات فورية لتحسين درجتك", "Immediate steps to raise your score",
            "1. تتبع مصاريفك لشهر كامل: لا يمكنك تحسين ما لا تقيسه. سجّل كل ما تصرفه لمدة 30 يوماً.\n2. اتبع قاعدة 50/30/20: 50% احتياجات أساسية، 30% رغبات، 20% ادخار.\n3. ابنِ صندوق الطوارئ تدريجياً: ابدأ بهدف صغير، ثم شهر مصاريف، ثم 3 أشهر، ثم 6 أشهر.\n4. سدد الديون عالية الفائدة أولاً: بطاقات الائتمان أولاً، ثم القروض الشخصية، ثم الدين العقاري.\n5. استثمر للمدى الطويل: بعد صندوق الطوارئ وسداد الديون، ابدأ بالاستثمار البسيط في صناديق متنوعة؛ الفائدة المركبة قوة هائلة.",
            "1. Track your expenses for a full month: you cannot improve what you do not measure. 2. Follow the 50/30/20 rule: 50% needs, 30% wants, 20% saving. 3. Build the emergency fund gradually: a small goal first, then one month, then 3, then 6. 4. Pay high-interest debt first: credit cards, then personal loans, then the mortgage. 5. Invest for the long term: after the fund and the debts, start simple with diversified funds; compound interest is a huge power."],
        ["كم يجب أن يكون صندوق الطوارئ؟", "How big should the emergency fund be?",
            "الحد الأدنى الموصى به: 3 أشهر من مصاريفك الشهرية. المثالي: 6 أشهر. إذا كان عملك غير مستقر أو تعمل لحسابك الخاص، 9-12 شهراً. صندوق الطوارئ يحميك من أي حدث مفاجئ.",
            "The recommended minimum is 3 months of your monthly expenses; ideal is 6. If your work is unstable or you are self-employed, 9-12 months. The fund protects you from any sudden event."],
        ["ما هي قاعدة 50/30/20 للادخار؟", "What is the 50/30/20 saving rule?",
            "قاعدة شهيرة: 50% من دخلك للاحتياجات (إيجار، طعام، مواصلات)، 30% للرغبات (ترفيه، سفر، طعام خارج)، 20% للادخار وسداد الديون. تساعدك على تقسيم راتبك بطريقة صحية متوازنة.",
            "A well-known rule: 50% of income for needs (rent, food, transport), 30% for wants (entertainment, travel, eating out), 20% for saving and paying debt. It splits your income in a balanced way."],
        ["كم أدخر شهرياً للتقاعد؟", "How much to save monthly for retirement?",
            "القاعدة العامة: 15% من دخلك الإجمالي شهرياً. الأهم هو البدء المبكر والاستفادة من الفائدة المركبة. في عمر 25 ابدأ ولو بـ 10%، في عمر 35 ابدأ بـ 15%، في عمر 45 ابدأ بـ 20%+.",
            "The general rule is 15% of your gross income monthly. Starting early matters most, for compound interest. At 25 start even at 10%, at 35 start at 15%, at 45 start at 20% or more."],
        ["هل التأمين الطبي ضروري؟", "Is medical insurance necessary?",
            "نعم ضروري جداً. الحوادث والأمراض المفاجئة قد تكلف عشرات الآلاف. التأمين الطبي الشامل يحميك ماليًا من الكوارث الصحية.",
            "Yes, very much so. Sudden accidents and illnesses can cost tens of thousands. Comprehensive medical insurance protects you financially from health disasters."],
        ["ماذا أُدخل في الدخل الصافي والاستثمارات والتقاعد؟", "What goes into net income, investments and retirement?",
            "الدخل الشهري الصافي: ما يصلك فعليًا كل شهر بعد خصم الضرائب والتأمينات؛ وإن كان يتغير فاستخدم متوسط الأشهر الأخيرة.\nالاستثمارات: القيمة الحالية للأسهم والصناديق والعقار الاستثماري مجتمعة؛ تُقارَن بدخلك السنوي.\nادخار التقاعد: يشمل ما في التأمينات الاجتماعية مع أي ادخار شخصي للتقاعد، وتُقارَن القيمة بما ينبغي أن تكون عليه في عمرك، ولذلك يُطلب العمر.\nخانة الديون: مجموع ما تدفعه شهريًا من قروض وبطاقات ائتمان وأقساط أخرى.",
            "Net monthly income: what actually reaches you each month after taxes and insurance; if it varies, use the average of recent months. Investments: the current combined value of stocks, funds and investment property, compared to your yearly income. Retirement saving: social insurance plus any personal retirement saving, compared to what it should be at your age, which is why your age is asked. The debt field: the total you pay monthly in loans, credit cards and other installments."],
        ["من أين أبدأ إذا كانت درجتي منخفضة؟", "Where to start if my score is low?",
            "ابدأ بالبنود التي تحتاج إلى أكبر تحسين في تفاصيل الدرجة. تتبع المصاريف شهرًا كاملًا، ثم ابنِ صندوق الطوارئ تدريجيًا، ثم سدد الديون الأعلى كلفة. أعد الحساب كلما تغيرت أرقامك لترى أثر كل خطوة. وإن كان وضعك معقدًا فالأفضل استشارة مختص.",
            "Start with the criteria needing the biggest improvement in the breakdown. Track expenses for a month, build the emergency fund gradually, then pay the costliest debts. Recalculate when your numbers change to see each step's effect. If your situation is complex, consult a specialist."]
    ];
    var DISC = ["إخلاء مسؤولية: هذه الحاسبة تقدم تقييماً مبنياً على أفضل الممارسات العالمية. لا تُعتبر استشارة مالية متخصصة. ظروفك الشخصية قد تتطلب نصيحة من مستشار مالي معتمد. استخدم النتيجة كأداة توجيهية للتحسين وليس كحكم نهائي.",
        "Disclaimer: this calculator gives an assessment built on global best practices. It is not professional financial advice; your circumstances may need a licensed financial adviser. Use the result as guidance for improvement, not a final verdict."];
    var SRC = ["المصدر: أداة «مقياس الصحة المالية» على أحد المواقع المالية المتخصصة. نُقلت المعايير والعتبات والنصوص كما هي، وأصبحت العملة «بعملتك» بدل الريال.",
        "Source: the Financial Health Score tool on a specialist finance website. Criteria, thresholds and texts carried over as they are; the currency became 'your currency' instead of the riyal."];

    /* ---------- window chrome: the same brown glass as the qada window ---------- */
    var CSS = ".fh-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".fh-head{padding:28px 56px 8px}.fh-head h1{margin:0;font-size:46px;color:#d9a184}.fh-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".fh-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.fh-body h2{margin:6px 0 10px;font-size:34px}.fh-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".fh-btns{display:flex;margin-top:12px}.fh-btns>*+*{margin-inline-start:28px}.fh-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".fh-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".fh-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".fh-row small{display:block;font-size:22px;opacity:.7}.fh-ban{margin:6px 0;padding:10px 20px;font-size:24px}.fh-warn{color:#ffd9a8}.fh-list{height:100%;overflow:hidden}.fh-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".fh-score{text-align:center;font-size:96px;font-weight:800;color:#fff;line-height:1.1}.fh-grade{text-align:center;font-size:34px;font-weight:700;margin:2px 0 8px}.fh-bar{height:14px;border-radius:7px;background:rgba(255,255,255,.12);overflow:hidden;margin:8px 0}.fh-bar b{display:block;height:100%}" +
        ".fh-cat{display:flex;align-items:center;justify-content:space-between;padding:8px 18px;margin:5px 0;border-radius:14px;background:rgba(255,255,255,.06);font-size:26px}.fh-cat b{color:#d9a184;direction:ltr;unicode-bidi:isolate}" +
        ".fh-tip{margin:6px 0;padding:10px 18px;border-radius:14px;background:rgba(255,160,60,.12);font-size:26px;line-height:1.5}" +
        ".fh-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .fh-box{background:#241818}";
    var box, headT, headS, body, foot, handler, st;
    function ensureCss() { if (document.getElementById("fh-css")) return; var s = el("style"); s.id = "fh-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("fh-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function foot0(t) { foot.textContent = t; }
    function buttons(list) { var bar = el("div", "fh-btns"); list.forEach(function (t) { var b = el("div", "fh-btn", esc(t)); st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); fitAboveBar(); }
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
            var bar = body.querySelector(".fh-btns"), h = body.clientHeight - t.offsetTop - (bar ? bar.offsetHeight + 14 : 100) - pad;
            if (h > 60) { var sh = snapLast(t, h); t.style.height = sh + "px"; t.style.marginBottom = (h - sh) + "px"; }
        }
        fit(); setTimeout(fit, 0);   /* again once the layout has settled: a redraw or a font swap can move the row */
    }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }

    /* ---------- screens ---------- */
    var MENU = [
        ["start", "ابدأ القياس", "Start the assessment", "٩ أسئلة: من الدخل والمصاريف حتى التأمين", "9 questions: from income and expenses to insurance"],
        ["guide", "الدليل والأسئلة الشائعة", "Guide and FAQ", "ما هي الصحة المالية، كيف تُحسب الدرجة، تفسيرها، وخطوات التحسين", "What financial health is, how the score works, the grades, and improvement steps"],
        ["about", "عن المقياس", "About this meter", "المصدر وما ليس فيه", "The source and what it is not"]
    ];
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "fh-list"); list.style.height = "80%"; body.appendChild(list);
        MENU.forEach(function (t) { var r = el("div", "fh-row", "<div>" + esc(T(t[1], t[2])) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r); });
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "<"];
    function drawNum() {
        var q = F[st.qi];
        body.appendChild(el("h2", "", esc(dg(st.qi + 1) + "/" + dg(F.length + 1) + "  " + T(q[1], q[2]))));
        st.disp = el("div", "fh-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "fh-btn", k === "<" ? "&#9003;" : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "fh-btns"), sk = el("div", "fh-btn", esc(T("تخطي", "Skip"))), nx = el("div", "fh-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        body.appendChild(el("div", "fh-ban", esc(T(q[3], q[4]) + T(" اختياري؛ التخطي يحسبها صفراً.", " Optional; Skip counts it as zero."))));
        st.f0 = 4; refreshNum();
        foot0(T("أرقام الريموت أو الأزرار · ▲▼◀▶ · OK · رجوع · CH: تخطي", "Remote digits or buttons · ▲▼◀▶ · OK · Back · CH: Skip"));
    }
    function refreshNum() { var v = st.v[F[st.qi][0]] || ""; st.disp.textContent = v ? dg(grp(v)) : dg("0"); }
    function press(k) { var id = F[st.qi][0], v = st.v[id] || ""; if (k === "<") v = v.slice(0, -1); else if (v.length < 9) v = (v === "0" ? "" : v) + k; st.v[id] = v; refreshNum(); }
    function drawIns() {
        body.appendChild(el("h2", "", esc(dg(F.length + 1) + "/" + dg(F.length + 1) + "  " + T("نوع التأمين الذي تملكه", "The type of insurance you have"))));
        var list = el("div", "fh-list"); list.style.height = "70%"; body.appendChild(list);
        INS.forEach(function (o) { var r = el("div", "fh-row", "<div>" + esc(T(o[1], o[2])) + (o[0] === (st.v.insurance || "none") ? " ✓" : "") + "</div>"); r.setAttribute("data-o", o[0]); r.style.fontSize = "30px"; r.style.padding = "12px 24px"; st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "fh-ban", esc(T("اختياري؛ التخطي يبقي «لا يوجد تأمين».", "Optional; Skip keeps No insurance."))));
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي", "▲▼ move · OK select · Back · CH: Skip"));
    }
    function advance(skip) {
        if (st.qi < F.length) { if (skip) st.v[F[st.qi][0]] = ""; st.qi++; }
        else { if (skip) st.v.insurance = "none"; show("result"); return; }
        show(st.qi < F.length ? "num" : "ins");
    }
    function val(id) { var x = parseFloat(st.v[id] || ""); return isFinite(x) ? x : 0; }
    function drawResult() {
        var d = { income: val("income"), expenses: val("expenses"), expGiven: String(st.v.expenses || "") !== "", emergency: val("emergency"), debtPayment: val("debtPayment"), savings: val("savings"), investments: val("investments"), age: Math.round(val("age")), retirement: val("retirement"), insurance: st.v.insurance || "none" };
        var total = 0, rows = "", tips = [], i, r;
        for (i = 0; i < CATS.length; i++) { r = SCORERS[CATS[i][0]](d); total += r.score; var pct = Math.round(r.score * 100 / CATS[i][3]); rows += '<div class="fh-cat"><span>' + esc(T(CATS[i][1], CATS[i][2])) + (r.na ? ' <i style="font-style:normal;font-size:20px;opacity:.62">(' + esc(T("بيانات ناقصة", "no data")) + ')</i>' : "") + '</span><b>' + num(r.score) + " / " + num(CATS[i][3]) + "</b></div>"; for (var t = 0; t < r.tips.length; t++) tips.push(r.tips[t]); }
        var g = gradeOf(total);
        body.appendChild(el("h2", "", esc(T("درجتك المالية", "Your financial score"))));
        var wrap = el("div", "fh-txt"); wrap.style.height = "62%";
        var h = '<div class="fh-score">' + num(total) + ' <small style="font-size:34px;opacity:.7">/ ' + num(100) + "</small></div>";
        h += '<div class="fh-grade" style="color:' + g[2] + '">' + esc(g[0]) + " — " + esc(g[1]) + "</div>";
        h += '<div class="fh-bar"><b style="width:' + Math.round(total) + "%;background:" + g[2] + '"></b></div>';
        if (!(d.income > 0) || !(d.expenses > 0)) h += '<div class="fh-ban fh-warn">' + esc(T("بدون الدخل والمصاريف لا تُحسب النسب؛ أدخلهما لنتيجة أدق.", "Without income and expenses the ratios are not computed; enter them for a truer score.")) + "</div>";
        h += rows;
        if (tips.length) { h += '<div class="fh-ban" style="font-weight:700;color:#d9a184">' + esc(T("توصيات لتحسين درجتك", "Recommendations to improve your score")) + "</div>"; for (i = 0; i < tips.length; i++) h += '<div class="fh-tip">' + esc(tips[i]) + "</div>"; }
        h += '<div class="fh-ban fh-warn">' + esc(T(DISC[0], DISC[1])) + "</div>";
        wrap.innerHTML = h; body.appendChild(wrap); st.txtEl = wrap; moreCue(wrap);
        buttons([T("الدليل", "Guide"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["guide", "menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function drawGuide() {
        body.appendChild(el("h2", "", esc(T("الدليل والأسئلة الشائعة", "Guide and FAQ"))));
        var list = el("div", "fh-list"); list.style.height = "66%"; body.appendChild(list);
        GUIDE.forEach(function (g, i) { var r = el("div", "fh-row", "<div>" + esc(T(g[0], g[1])) + "</div>"); r.setAttribute("data-g", String(i)); st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "fh-ban fh-warn", esc(T(DISC[0], DISC[1]))));
        foot0(T("▲▼ للتنقل · OK للقراءة · رجوع", "▲▼ move · OK to read · Back"));
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "fh-txt", esc(st.tBody).replace(/\n/g, "<br>")); d.style.height = "66%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function drawAbout() {
        var h = '<div class="fh-ban">' + esc(T("مقياس الصحة المالية: 7 معايير (دخل ومصاريف، صندوق طوارئ، ديون، ادخار، استثمارات، تقاعد، تأمين) تعطي درجة من 100 مع توصيات للتحسين. الأسئلة على شاشتك سؤالاً سؤالاً، وكلها اختيارية (التخطي يحسبها صفراً)، ولا يُحفظ ولا يُرسل أي رقم.", "The financial health meter: 7 criteria (income and expenses, emergency fund, debt, saving, investments, retirement, insurance) giving a score out of 100 with improvement tips. Questions come one per screen, all optional (Skip counts zero); no number is saved or sent.")) + "</div>";
        h += '<div class="fh-ban">' + esc(T("ما ليس فيه: لا يحسب زكاة ولا قروضاً بتفصيل، ولا يتصل بالبنك، والنتيجة تقدير إرشادي لا حكم نهائي.", "What it is not: no zakat or detailed loan math, no bank connection; the result is a guidance estimate, not a final verdict.")) + "</div>";
        h += '<div class="fh-ban fh-warn">' + esc(T(DISC[0], DISC[1])) + "</div>";
        h += '<div class="fh-ban" style="font-size:22px;opacity:.75">' + esc(T(SRC[0], SRC[1])) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن المقياس", "About this meter"))));
        var d = el("div", "fh-txt", h); d.style.height = "70%"; st.txtEl = d; body.appendChild(d); moreCue(d);
        buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        st.kind = kind; st.items = []; st.txtEl = null; body.innerHTML = "";
        headT.textContent = T("مقياس الصحة المالية", "Financial Health Score");
        headS.textContent = T("اكتشف درجتك من 100 · 7 معايير مبنية على أفضل الممارسات العالمية · بلا إنترنت", "Your score out of 100 · 7 criteria from global best practices · offline");
        if (kind === "menu") drawMenu(); else if (kind === "num") drawNum(); else if (kind === "ins") drawIns(); else if (kind === "result") drawResult();
        else if (kind === "guide") drawGuide(); else if (kind === "text") drawText(); else if (kind === "about") drawAbout();
        setFocus(f0 !== undefined ? f0 : (kind === "num" ? (st.f0 || 0) : 0));
    }
    function startFlow(t) {
        if (t === "start") { st.v = {}; st.qi = 0; show("num"); return; }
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
        if (c === 427 || c === 428) { if (kind === "num" || kind === "ins") advance(true); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close();
            else if (kind === "num" || kind === "ins") { if (st.qi > 0 || kind === "ins") { if (kind === "ins") { st.qi = F.length - 1; show("num"); } else { st.qi--; show("num"); } } else show("menu"); }
            else if (kind === "text") show("guide");
            else if (kind === "guide" || kind === "about" || kind === "result") show("menu");
            else show("menu");
            return;
        }
        if (kind === "menu" || kind === "guide" || kind === "ins") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r = it[f];
                if (kind === "menu") startFlow(r.getAttribute("data-t"));
                else if (kind === "ins") { st.v.insurance = r.getAttribute("data-o"); show("result"); }
                else { var g = GUIDE[+r.getAttribute("data-g")]; st.tTitle = T(g[0], g[1]); st.tBody = T(g[2], g[3]); show("text"); }
            }
        } else if (kind === "num") {
            var d = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (d >= 0) press(String(d));
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 11; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }
            else if (c === K.DOWN) setFocus(f < 8 ? f + 3 : (f < 11 ? 11 : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < 11 ? f - 3 : 9 + (f - 11)));   /* claude-7a M3 nit: UP from the second bar button lands above it ("<"), not always on "0" */
            else if (c === K.ENTER) { if (f < 11) press(PAD[f]); else advance(f === 11); }
        } else if (kind === "text" || kind === "result" || kind === "about") {
            if (kind !== "text" && st.resBtn) {
                if (c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
                if (c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
                if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1);
                else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
                else if (c === K.ENTER) { var act = st.resBtn[f]; if (act === "menu") show("menu"); else if (act === "close") close(); else if (act === "guide") show("guide"); }
                return;
            }
            if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140;
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(done) {
        ensureCss(); if (box) close();
        st = { kind: "menu", items: [], f: 0, v: {}, done: done };
        box = el("div", "fh-box apl-gbox"); var head = el("div", "fh-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "fh-body"); foot = el("div", "fh-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".fh-row") || t.closest(".fh-btn")) : t, i = st.items.indexOf(host); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show("menu");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.finhealth = { open: open, close: close,
        /* CH = Skip on the number/installment steps; the global "CH opens Settings" hotkey yields in those kinds */
        usesChannelKeys: function () { return !!(box && st && (st.kind === "num" || st.kind === "ins")); } };
})(window);
