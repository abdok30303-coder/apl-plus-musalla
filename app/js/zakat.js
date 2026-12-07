/* zakat.js - Zakat Calculator screens (lazy-loaded from the Prayer and Quran page, next to the inheritance calculator).
   Needs js/zakat-engine.js (APL.zakatEngine). Remote only: arrows, OK, Back, digits; ChannelUp/Down (427/428) = Skip.
   One question per screen, every question is optional (Skip keeps the default). Arabic / English follow APL.lang.
   Menu: total zakat, money, gold, silver, stocks, fitr, history (kept on this device), guide, assumptions. Guidance only, not a fatwa. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.zakatEngine) return;
    var Z = APL.zakatEngine;
    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; }   /* v8.9.4: cue is a 'you can scroll' invite - once he scrolls it has done its job, and a floating cue can cover a full-width note mid-scroll */ host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }
    function grp(t) { var p = String(t).split("."), a = p[0], o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o + (p.length > 1 ? "." + p[1] : ""); }
    function money(x) { return dg(grp(String(Math.round(x * 100) / 100))); }
    function mc(x) { return money(x) + " " + (st ? st.cur : ""); }

    /* ---------- settings and history (kept in this device's localStorage only) ---------- */
    var SKEY = "apl.zakat.set", HKEY = "apl.zakat.hist";
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { var raw = JSON.stringify(v); global.localStorage.setItem(k, raw); return global.localStorage.getItem(k) === raw; } catch (e) { return false; } /* false: storage full or blocked */ }
    function saveFail() { if (typeof APL !== "undefined" && APL.toast) APL.toast(ar() ? "تعذّر الحفظ على هذا الجهاز؛ قد لا يبقى هذا التغيير." : TX("Could not save on this device; this change may not be kept.")); }
    /* v8.9.108 (audit B17): keep every other saved key. The old version rebuilt only these three, so saveSetting("goldPrice")
       followed by saveSetting("goldPriceAt") wiped the price it had just written. */
    function setting() {
        var s = lsGet(SKEY, {}); if (!s || typeof s !== "object" || Array.isArray(s)) s = {};
        var o = {}, k; for (k in s) if (Object.prototype.hasOwnProperty.call(s, k)) o[k] = s[k];
        o.basis = s.basis === "silver" ? "silver" : "gold";   /* v8.9.99: a saved "gold21" falls back to the pure-gold nisab */
        o.debt = s.debt === "none" ? "none" : "deduct";
        o.cur = typeof s.cur === "string" ? s.cur : "";
        return o;
    }
    function saveSetting(k, v) { var s = setting(); s[k] = v; if (!lsSet(SKEY, s)) saveFail(); }
    /* v8.9.108 (audit B17/B52): the gram price is a setting, not a question every time. It is kept with the day it
       was entered, so the result can say when it was last updated and warn once it is older than 30 days. */
    function savedGold() {
        var s = lsGet(SKEY, {});
        var p = s && parseFloat(s.goldPrice);
        if (!(p > 0)) return null;
        return { price: p, at: typeof s.goldPriceAt === "string" ? s.goldPriceAt : "" };
    }
    function todayIso() {
        /* v8.9.108 (audit): the app's one "today" (APL.today, the city's day); the device date only as the fallback */
        try { var t = (typeof APL !== "undefined" && APL.today) ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {}
        var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    function daysSince(iso) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
        if (!m) return 9999;
        var then = new Date(+m[1], +m[2] - 1, +m[3]);          /* calendar days, so today is 0 whatever the hour */
        var now = new Date();
        return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - then) / 86400000);
    }

    var CURS = [["EGP", "جنيه مصري", "Egyptian pound"], ["SAR", "ريال سعودي", "Saudi riyal"], ["AED", "درهم إماراتي", "UAE dirham"], ["KWD", "دينار كويتي", "Kuwaiti dinar"], ["QAR", "ريال قطري", "Qatari riyal"], ["USD", "دولار أمريكي", "US dollar"], ["EUR", "يورو", "Euro"], ["GBP", "جنيه إسترليني", "Pound sterling"], ["JOD", "دينار أردني", "Jordanian dinar"], ["BHD", "دينار بحريني", "Bahraini dinar"], ["OMR", "ريال عماني", "Omani rial"], ["MAD", "درهم مغربي", "Moroccan dirham"], ["DZD", "دينار جزائري", "Algerian dinar"], ["TND", "دينار تونسي", "Tunisian dinar"], ["LYD", "دينار ليبي", "Libyan dinar"], ["TRY", "ليرة تركية", "Turkish lira"]];
    /* Zakat al-Fitr value: Egypt's Dar al-Ifta figure for 1447 / 2026 = 35 EGP minimum per person (dar-alifta.org, 18 Feb 2026). The yearly value is also
       read online from fitr-values.json in the project repository (updated once a year when Dar al-Ifta announces it); this built-in one is the fallback. */
    var FITR = { year: "1447 / 2026", egp: 35, kg: 2.04 }, FITR_URL = "https://raw.githubusercontent.com/abdok30303-coder/apl-plus-musalla/main/fitr-values.json";
    var FOOD_KG = { wheat: 2.04, rice: 2.5, dates: 1.5, barley: 2, other: 2.04 };   /* approximate weight of one sa' per food; the sa' is a volume and estimates differ */
    var px = null, pxGen = 0;   /* online prices, fetched once per opening; pxGen drops late replies from an earlier opening: { gold: USD per gram 24k, silver: USD per gram, rates: {USD:1,EGP:..}, at } ; false when the fetch failed */
    function getJson(url, cb) {
        var x = new global.XMLHttpRequest(), done = false;
        function fin(v) { if (!done) { done = true; cb(v); } }
        var off = function () { if (APL.netBusy) APL.netBusy(false); };
        try {
            x.open("GET", url, true); x.timeout = 9000;
            if (APL.netBusy) APL.netBusy(true, ar() ? "أسعار الذهب" : TX("gold prices"));   /* v8.9.108 (audit B42) */
            x.onload = function () { off(); try { fin(x.status === 200 ? JSON.parse(x.responseText) : null); } catch (e) { fin(null); } };
            x.onerror = x.ontimeout = function () { off(); fin(null); };
            x.send();
        } catch (e) { off(); fin(null); }   /* v8.9.108 (review 5/27): a throw here left the loading line raised */
    }
    /* v8.9.108 (audit B17): js/nisab-data.js is loaded before this file and holds the bundled nisab figures (the readable
       copy is app/nisab.json). If it is missing or carries a bad figure, the engine keeps its built-in values. */
    var nisabTried = 0;
    function loadNisab() {
        if (nisabTried) return; nisabTried = 1;
        var j = global.APL_NISAB;
        if (!j || typeof j !== "object") return;
        try { Z.setNisab(j); } catch (e) {}
    }
    function fetchPrices(after) {
        var gen = ++pxGen, out = { gold: 0, silver: 0, rates: null, at: "", fitr: null }, left = 5;
        function one() { if (--left === 0) { if (gen === pxGen) { px = (out.rates && (out.gold || out.silver)) ? out : false; if (px === false && out.fitr) px = { gold: 0, silver: 0, rates: null, at: "", fitr: out.fitr }; } if (after) after(); } }
        getJson("https://api.gold-api.com/price/XAU", function (j) { if (j && j.price > 0) { out.gold = j.price / 31.1035; out.at = j.updatedAt || ""; } one(); });
        getJson("https://api.gold-api.com/price/XAG", function (j) { if (j && j.price > 0) out.silver = j.price / 31.1035; one(); });
        getJson("https://open.er-api.com/v6/latest/USD", function (j) { if (j && j.rates) out.rates = j.rates; one(); });
        getJson(FITR_URL, function (j) { if (j && j.egp > 0 && j.egp < 1000 && j.year) out.fitr = { year: String(j.year), egp: +j.egp, kg: +j.kg > 0 ? +j.kg : FITR.kg }; one(); });
        one();
    }
    function fitrSrc() { return (px && px.fitr) || FITR; }
    function autoPrice(id) {
        if (!st) return 0;
        if (id === "pp") { var fr = fitrSrc(); if (st.cur === "EGP") return fr.egp; var rr = px && px.rates; return (rr && rr.EGP && rr[st.cur]) ? Math.round(fr.egp / rr.EGP * rr[st.cur] * 100) / 100 : 0; }
        if (!px || !px.rates) return 0;
        var r = px.rates[st.cur], u = id === "gp" ? px.gold : px.silver; return (r && u) ? Math.round(u * r * 100) / 100 : 0;
    }

    var TYPES = [
        ["total", "إجمالي الزكاة", "Total zakat", "كل أموالك معاً ثم نصاب واحد", "All your assets together, one nisab"],
        ["money", "زكاة المال", "Zakat on money", "نقد في البيت وبنك وادخار وديون لك", "Cash at home, bank, savings, debts owed to you"],
        ["gold", "زكاة الذهب", "Zakat on gold", "حسب العيار (٢٤ و٢٢ و٢١ و١٨)", "By karat (24, 22, 21, 18)"],
        ["silver", "زكاة الفضة", "Zakat on silver", "بالجرام، نصاب ٥٩٥ جم", "In grams, nisab 595 g"],
        ["stocks", "زكاة الأسهم", "Zakat on stocks", "أسهم متاجرة وصناديق واستثمارات", "Trading shares, funds, other investments"],
        ["fitr", "زكاة الفطر", "Zakat al-Fitr", "مبلغ ثابت للفرد أو حسب نوع الطعام", "A fixed amount per person, or by food type"],
        ["crops", "الزروع والأنعام والركاز", "Crops, livestock and rikaz", "العشر للمحصول، جداول السائمة، خمس الركاز", "10% on the harvest, grazing-animal tables, a fifth for rikaz"],
        ["hist", "السجل", "History", "حساباتك السابقة على هذا الجهاز", "Your earlier results on this device"],
        ["guide", "دليل الزكاة", "Zakat guide", "شروطها ومصارفها وأسئلة شائعة", "Conditions, recipients, common questions"],
        ["assume", "الافتراضات", "Assumptions", "أساس النصاب وطريقة خصم الديون", "Nisab basis and how debts are deducted"]
    ];
    /* numeric questions: [Arabic title, English title, decimal point allowed] */
    var F = {
        cash: ["النقد والمدخرات وعروض التجارة (ما لم تُدخله في خانة التجارة)", "Cash, savings and trade goods (not entered under business assets)", 0],
        ch: ["نقد في البيت أو المحفظة", "Cash at home or in your wallet", 0], bank: ["رصيد الحساب البنكي", "Bank account balance", 0], sav: ["حساب الادخار أو الشهادات", "Savings account or certificates", 0],
        ow: ["ديون لك يمكنك استردادها (دين قوي؛ اترك المشكوك فيه وما دخل في أصول التجارة)", "Money owed to you that you can recover (leave out doubtful debts and anything under business assets)", 0], oc: ["أصول نقدية أخرى", "Other cash assets", 0],
        dv: ["أرباح الأسهم التي استلمتها هذه السنة", "Dividends and profit you received this year", 0],
        dd: ["ديون عليك وفواتير مستحقة تُسدَّد خلال سنة هجرية", "Debts and overdue bills you will pay within the next lunar year", 0],
        gp: ["سعر جرام الذهب عيار ٢٤", "Price of 1 g of 24k gold", 1],
        w24: ["وزن الذهب عيار ٢٤ (جرام)", "Gold weight, 24k (grams)", 1], w22: ["وزن الذهب عيار ٢٢ (جرام)", "Gold weight, 22k (grams)", 1],
        w21: ["وزن الذهب عيار ٢١ (جرام)", "Gold weight, 21k (grams)", 1], w18: ["وزن الذهب عيار ١٨ (جرام)", "Gold weight, 18k (grams)", 1],
        sg: ["وزن الفضة (جرام)", "Silver weight (grams)", 1], sp: ["سعر جرام الفضة", "Price of 1 g of silver", 1],
        sh: ["القيمة السوقية لأسهمك اليوم", "Market value of your shares today", 0], cr: ["قيمة العملات الرقمية", "Value of crypto assets", 0],
        pr: ["أراضٍ أو عقارات معروضة للبيع (للتجارة فقط، لا العقار المؤجر)", "Property bought to resell (not your home or a rented property)", 0], bu: ["أصول التجارة: نقدها ومخزونها للبيع وديونها (لا تُدخلها أيضاً في خانة أخرى)", "Business assets: its cash, stock for sale and receivables (do not enter them again elsewhere)", 0],
        tv: ["القيمة السوقية لأسهم المتاجرة اليوم", "Market value of trading shares today", 0], fund: ["قيمة صناديق الاستثمار", "Value of investment funds", 0], oth: ["استثمارات أخرى (قيمتها السوقية)", "Other investments (market value)", 0],
        penv: ["قيمة صندوق التقاعد اليوم", "Current value of the pension fund", 0],
        harv: ["كمية المحصول (كجم)", "Harvest quantity (kg)", 1], cprice: ["سعر الكيلو من هذا المحصول يوم الحصاد", "Price per kg of this crop on harvest day", 1],
        cam: ["عدد الإبل السائمة (التي ترعى)", "Number of grazing camels", 0], cow: ["عدد البقر والجاموس السائم", "Number of grazing cattle and buffalo", 0], sho: ["عدد الغنم والماعز السائم", "Number of grazing sheep and goats", 0],
        rkz: ["قيمة الركاز", "Value of the rikaz", 0],
        hd: ["يوم بلوغ النصاب (اليوم)", "Day you reached the nisab (day)", 0], hm: ["شهر بلوغ النصاب (الشهر)", "Month you reached the nisab (month)", 0], hy: ["سنة بلوغ النصاب (السنة الميلادية)", "Year you reached the nisab (Gregorian year)", 0],
        pe: ["عدد أفراد الأسرة الذين تخرج عنهم", "Number of family members you pay for", 0], pp: ["مبلغ زكاة الفطر عن الفرد", "Zakat al-Fitr amount per person", 1],
        fkg: ["الكمية عن الفرد (كجم)", "Quantity per person (kg)", 1], fpr: ["سعر الكيلو من هذا الصنف", "Price per kg of this food", 1]
    };
    /* choice questions: [Arabic title, English title, options [value, Arabic, English], hint key] ; the default is the first option unless def() says otherwise */
    var CH = {
        hawl: ["هل مرّت سنة هجرية كاملة على هذا المال (الحول)؟", "Has a full lunar year passed on this wealth (hawl)?", [["1", "نعم", "Yes"], ["0", "لا، لم تمر بعد", "No, not yet"]], "hawlHint"],
        jewel: ["هل الذهب والفضة حلي تلبسه للزينة؟", "Is the gold and silver jewellery you wear for adornment?", [["count", "لا، ادخار أو تجارة (يُحسب)", "No, savings or trade (count it)"], ["worn", "نعم، حلي للزينة (لا يُحسب)", "Yes, worn jewellery (do not count it)"]], "jewelHint"],
        shr: ["هل الأسهم للمتاجرة أم للاستثمار طويل الأجل؟", "Are the shares for trading or long-term investment?", [["trade", "للمتاجرة (القيمة السوقية)", "Trading (market value)"], ["long", "استثمار طويل الأجل (الأرباح)", "Long-term investment (the profits)"], ["proxy", "استثمار طويل الأجل (٣٠٪ من القيمة تقريباً)", "Long-term (about 30% of the value)"]], "shrHint"],
        ded: ["هل تخصم ديونك المستحقة خلال السنة؟", "Deduct the debts you must pay within the year?", [["1", "نعم، اخصمها", "Yes, deduct them"], ["0", "لا تخصم", "No, do not deduct"]], "dedHint"],
        pen: ["هل لديك معاش أو صندوق تقاعد؟", "Do you have a pension or retirement fund?", [["none", "لا يوجد", "None"], ["fund", "صندوق أملكه (مساهمات محددة)", "A fund I own (defined contribution)"], ["monthly", "معاش شهري فقط (كالتأمينات)", "Monthly payments only (e.g. social insurance)"]], "penHint"],
        w3: ["ماذا تحسب؟", "What are you counting?", [["crops", "الزروع والثمار", "Crops and fruit"], ["live", "الأنعام (إبل وبقر وغنم)", "Livestock (camels, cattle, sheep)"], ["rikaz", "ركاز (كنز مدفون قديم)", "Rikaz (old buried treasure)"]], "w3Hint"],
        croptype: ["كيف تُروى الزروع؟", "How are the crops watered?", [["rain", "بمطر أو بلا تكلفة (العشر ١٠٪)", "Rain-fed or free water (10%)"], ["irr", "بكلفة وري (نصف العشر ٥٪)", "Irrigated at cost (5%)"], ["mixed", "مختلط (٧٫٥٪)", "Mixed (7.5%)"]], "cropHint"],
        mode: ["كيف تحسب زكاة الفطر؟", "How do you want to work out zakat al-Fitr?", [["fixed", "مبلغ ثابت عن كل فرد", "A fixed amount per person"], ["food", "حسب نوع الطعام والكمية", "By food type and quantity"]], "modeHint"],
        food: ["نوع الطعام", "Food type", [["wheat", "قمح", "Wheat"], ["rice", "أرز", "Rice"], ["dates", "تمر", "Dates"], ["barley", "شعير", "Barley"], ["other", "صنف آخر", "Other"]], "foodHint"],
        basis: ["بماذا يُقدَّر النصاب؟", "What decides the nisab?", [["gold", "الذهب: ٨٥ جم صافي (عيار ٢٤)", "Gold: 85 g pure (24k)"], ["silver", "الفضة: ٥٩٥ جم", "Silver: 595 g"]], "basisHint"],
        debtset: ["كيف تُحسب الديون؟", "How should debts be treated?", [["deduct", "اخصم الديون المستحقة خلال السنة", "Deduct debts due within the year"], ["none", "لا تخصم الديون", "Do not deduct debts"]], "debtHint"]
    };
    var FLOW = {
        total: ["hawl", "hd", "hm", "hy", "ded", "jewel", "shr", "pen", "cash", "w24", "w22", "w21", "w18", "sg", "sh", "dv", "penv", "cr", "pr", "bu", "ow", "dd", "gp", "sp"],
        money: ["hawl", "hd", "hm", "hy", "ch", "bank", "sav", "ow", "oc", "ded", "dd", "gp", "sp"],
        gold: ["hawl", "hd", "hm", "hy", "jewel", "w24", "w22", "w21", "w18", "gp"],
        silver: ["hawl", "hd", "hm", "hy", "jewel", "sg", "sp"],
        stocks: ["hawl", "hd", "hm", "hy", "shr", "pen", "tv", "fund", "oth", "dv", "penv", "gp", "sp"],
        fitr: ["pe", "mode", "pp", "food", "fkg", "fpr"],
        crops: ["w3", "croptype", "harv", "cprice", "cam", "cow", "sho", "rkz"],
        assume: ["basis", "debtset"]
    };
    function CD(id) {   /* the value of a choice question: what was picked, or its default */
        var v = st.v[id]; if (v) return v;
        if (id === "ded") return setting().debt === "deduct" ? "1" : "0";
        if (id === "basis") return setting().basis;
        if (id === "debtset") return setting().debt;
        return CH[id][2][0][0];
    }
    function ask(id) {
        var t = st.type, b = setting().basis;
        if (id === "dd") return CD("ded") === "1";
        if (/^(hd|hm|hy)$/.test(id)) return CD("hawl") === "0";
        if (id === "penv") return CD("pen") === "fund";
        if (id === "croptype" || id === "harv" || id === "cprice") return CD("w3") === "crops";
        if (/^(cam|cow|sho)$/.test(id)) return CD("w3") === "live";
        if (id === "rkz") return CD("w3") === "rikaz";
        if (id === "gp") return t === "gold" || t === "total" || ((t === "money" || t === "stocks") && b !== "silver");
        if (id === "sp") return t === "silver" || t === "total" || ((t === "money" || t === "stocks") && b === "silver");
        if (/^(w24|w22|w21|w18|sg)$/.test(id)) return CD("jewel") !== "worn";
        if (/^(tv|fund|oth|sh)$/.test(id)) return CD("shr") !== "long";
        if (id === "dv") return CD("shr") === "long";
        if (id === "pp") return CD("mode") === "fixed";
        if (id === "food" || id === "fkg" || id === "fpr") return CD("mode") === "food";
        return true;
    }
    function flow() { return FLOW[st.type].filter(ask); }
    function curId() { return flow()[st.qi]; }

    var TXT = {
        title: ["حاسبة الزكاة", "Zakat Calculator"], sub: ["استرشادية · بدون إنترنت", "Guidance · works offline"],
        pick: ["ما الذي تريد حسابه؟", "What would you like to work out?"],
        optHint: ["اختياري - يمكنك التخطي، والافتراضي صفر.", "Optional - you can skip; the default is 0."],
        dateHint: ["اختياري - لتظهر لك في النتيجة تاريخ اكتمال الحول بالميلادي والهجري.", "Optional - fills in your hawl completion date (Gregorian and Hijri) in the result."],
        chHint: ["اختياري - يمكنك التخطي، والافتراضي أول خيار.", "Optional - you can skip; the first option is the default."],
        hawlHint: ["اختياري - يمكنك التخطي، والافتراضي نعم. إن لم يكتمل الحول فلا تجب الزكاة بعد.", "Optional - you can skip; the default is Yes. If the year is not complete, zakat is not due yet."],
        dedHint: ["اختياري - يمكنك التخطي. الافتراضي حسب إعدادات الافتراضات (الخصم).", "Optional - you can skip. The default follows your Assumptions setting (deduct)."],
        modeHint: ["اختياري - يمكنك التخطي، والافتراضي مبلغ ثابت من دار الإفتاء.", "Optional - you can skip; the default is the fixed amount from Dar al-Ifta."],
        foodHint: ["اختياري - يمكنك التخطي، والافتراضي القمح (الغالب في مصر).", "Optional - you can skip; the default is wheat (the common staple in Egypt)."],
        basisHint: ["الافتراضي الذهب: ٨٥ جم صافي (عيار ٢٤). نصاب الفضة أقل فيجب على عدد أكبر، واختلف العلماء، فاسأل مختصاً.", "The default is 85 g of pure (24k) gold. The silver nisab is lower, so more people owe; scholars differ, ask a specialist."],
        debtHint: ["الافتراضي خصم الديون المستحقة خلال السنة فقط، أما غير المستحقة فلا تُخصم.", "The default deducts only debts due within the year, not later ones."],
        jewelHint: ["اختياري - يمكنك التخطي، والافتراضي أن يُحسب. دار الإفتاء المصرية: الحلي المباح للزينة لا زكاة فيه، والحنفية: فيه زكاة. اسأل من تثق به.", "Optional - you can skip; the default is to count it. Egypt's Dar al-Ifta: ordinary worn jewellery is exempt; the Hanafis say zakat is due. Ask someone you trust."],
        shrHint: ["اختياري - يمكنك التخطي، والافتراضي المتاجرة. في الاستثمار طويل الأجل يرى بعضهم الزكاة على الأرباح فقط (تقدير تقريبي، واختلف العلماء).", "Optional - you can skip; the default is trading. For long-term holdings some count only the profits (approximate; scholars differ)."],
        hawlDate: ["موعد زكاتك القادم تقريباً: %s (بعد نحو ٣٥٤ يوماً). أخرجها عند اكتمال حولك أنت.", "Your next zakat date is about %s (around 354 days from now). Pay it when your own hawl completes."],
        jewNote: ["لم يُحسب الحلي الذي تلبسه، على رأي دار الإفتاء. غيّر ذلك من السؤال إن أردت.", "Worn jewellery was not counted, following Egypt's Dar al-Ifta. Change the answer if you follow another view."],
        longNote: ["للاستثمار طويل الأجل حُسبت أرباح السنة فقط. هذا رأي واحد وغير مؤكد، واختلف العلماء هل يُشترط النصاب في هذه الأرباح؛ اسأل مختصاً.", "For long-term investment only this year's profits were counted. This is one view, not independently verified, and scholars differ on whether nisab applies to such profits; ask a specialist."],
        stale: ["قد يكون السعر قديماً، تأكد منه.", "This price may be out of date, check it."],
        gpHint: ["اختياري - يمكنك التخطي.", "Optional - you can skip."],
        curQ: ["ما العملة؟", "Which currency?"], curHint: ["اختياري - يمكنك التخطي، ويُحفظ اختيارك للمرة القادمة.", "Optional - you can skip; your choice is remembered for next time."],
        autoP: ["السعر من الإنترنت الآن:", "Online price now:"], autoUse: ["اضغط تخطي لاستخدامه، أو اكتب سعرك.", "Press Skip to use it, or type your own."],
        delay: ["الأسعار قد تتأخر قليلاً.", "Prices may be slightly delayed."],
        manualP: ["تعذر جلب السعر من الإنترنت، فاكتب السعر بنفسك (اختياري).", "The online price could not be fetched, so type the price yourself (optional)."],
        loadingP: ["جارٍ جلب السعر من الإنترنت... يمكنك كتابته بنفسك.", "Fetching the online price... you can type your own."],
        priceSrc: ["السعر المستخدم", "Price used"], lastUpd: ["آخر تحديث", "last updated"],
        srcSaved: ["سعرك المحفوظ من حساب سابق", "your saved price from an earlier calculation"],
        savedP: ["سعرك المحفوظ", "your saved price"], srcAuto: ["من الإنترنت (تقريبي، قد يختلف عن سعر السوق المحلي)", "online (approximate, may differ from the local market price)"], srcMan: ["أدخلته بنفسك", "entered by you"],
        next: ["التالي", "Next"], skip: ["تخطي", "Skip"], menu: ["القائمة", "Menu"], close: ["إغلاق", "Close"],
        keys: ["أرقام الريموت أو الأزرار · OK للاختيار · رجوع", "Remote digits or the keys · OK select · Back"],
        disc: ["حاسبة استرشادية وليست فتوى. اسأل جهة الفتوى في الحالات الخاصة. الأرقام وفق القواعد الشائعة (النصاب ٨٥ جم ذهب خالص أو ٥٩٥ جم فضة، ٢٫٥٪، مرور سنة هجرية) وقد يختلف العلماء في التفاصيل، ولم تُراجع من مختص.", "Guidance, not a fatwa. Ask a fatwa authority for special cases. Figures follow the commonly published rules (nisab 85 g of pure gold or 595 g of silver, 2.5%, one lunar year); scholars differ on details and it was not reviewed by a scholar."],
        net: ["الصافي بعد الديون", "Net after debts"], nisab: ["النصاب", "Nisab"], zakat: ["الزكاة الواجبة", "Zakat due"],
        nGold: ["النصاب (٨٥ جم ذهب صافي)", "Nisab (85 g of pure gold)"], nSilver: ["النصاب (٥٩٥ جم فضة)", "Nisab (595 g of silver)"],
        belowN: ["لم يبلغ النصاب، فلا زكاة عليك الآن.", "Below the nisab, so no zakat is due now."],
        aboveCrop: ["بلغ النصاب، فتجب الزكاة وتُخرج يوم الحصاد (لا يُشترط الحول).", "At or above the nisab: zakat is due and paid on harvest day (no hawl required)."],
        aboveN: ["بلغ النصاب. تجب الزكاة إذا مرّت سنة هجرية كاملة على ملكه.", "At or above the nisab. Zakat is due once a full lunar year has passed on it."],
        noHawl: ["لم يكتمل الحول، فلا تجب الزكاة الآن. تجب عند مرور سنة هجرية على بلوغ النصاب.", "The year (hawl) is not complete, so zakat is not due yet. It becomes due when a lunar year passes on the nisab."],
        noPrice: ["لم يتوفر سعر للتحقق من النصاب (أو تعذّر تقييم أصل من الأصول). هذه الزكاة إن بلغ المال النصاب:", "No price is available to check the nisab (or an asset could not be valued). This is the zakat if the total reaches the nisab:"],
        fitrStale: ["هذه القيمة المضمّنة لسنة ١٤٤٧هـ / ٢٠٢٦م وقد تكون قديمة؛ تحقق من قيمة هذا العام من دار الإفتاء.", "This is the built-in value for 1447 / 2026 and may be outdated; check this year's value from Dar al-Ifta."],
        pure: ["ما يعادل الذهب الخالص (٢٤)", "Pure gold equivalent (24k)"], nisabG: ["النصاب بالجرام", "Nisab in grams"], zakatG: ["الزكاة بالجرام", "Zakat in grams"], zakatV: ["قيمة الزكاة", "Zakat value"], zakatKgL: ["الزكاة بالكيلو", "Zakat in kilograms"],
        goldNote: ["الحلي المستعمل للزينة: العلماء مختلفون في وجوب الزكاة فيه، فاسأل مختصاً. تُحسب هنا كل أنواع الذهب المُدخلة.", "Jewellery worn for adornment: scholars differ on whether zakat is due on it; ask a specialist. All the gold entered is counted here."],
        stockNote: ["الأسهم والصناديق محسوبة بقيمتها السوقية كاملة. بعض الجهات تحسب الاستثمار طويل الأجل بنسبة جزئية من قيمته؛ اسأل مختصاً.", "Shares and funds are counted at their full market value. Some bodies count long-term investments at a fraction of their value; ask a specialist."],
        tAssets: ["إجمالي الأصول", "Total assets"], tLiab: ["الديون المخصومة", "Debts deducted"], tNisabS: ["للمعلومة: نصاب الفضة (٥٩٥ جم)", "For information: silver nisab (595 g)"], tNisabG: ["للمعلومة: نصاب الذهب (٨٥ جم)", "For information: gold nisab (85 g)"],
        tMiss: ["لم يتوفر سعر لـ%s فلم يُحسب ضمن الإجمالي.", "No price available for %s, so it is not counted in the total."], gName: ["الذهب", "gold"], sName: ["الفضة", "silver"],
        tNote: ["الدين المحسوب لك هو الدين القوي فقط، ولا زكاة على بيتك الذي تسكنه ولا على سيارتك الشخصية ولا على قيمة العقار المؤجر (الإيجار المدخر يدخل ضمن النقد).", "Only strong debts owed to you are counted, and there is no zakat on the home you live in, your personal car, or the value of a rented property (saved rent joins your cash)."],
        assumed: ["الافتراضات", "Assumptions"], aGold: ["النصاب بالذهب ٨٥ جم صافي (عيار ٢٤)", "nisab by gold, 85 g pure (24k)"], aSilver: ["النصاب بالفضة ٥٩٥ جم", "nisab by silver, 595 g"], aDed: ["تُخصم الديون المستحقة خلال السنة", "debts due within the year are deducted"], aNoDed: ["لا تُخصم الديون", "debts are not deducted"],
        persons: ["عدد الأفراد", "People"], kg: ["أو بالقمح ونحوه (تقريباً)", "Or in staple food (approx.)"], amt: ["الإجمالي بالمال", "Total in money"], totKg: ["إجمالي الكمية", "Total quantity"],
        fitrNote: ["الكمية ٢٫٠٤ كجم من القمح عن الفرد حسب دار الإفتاء المصرية (وتذكر بعض المصادر ٢٫٥ كجم). القيمة النقدية حد أدنى تعلنه الدار كل عام قبل رمضان، وتُخرج قبل صلاة عيد الفطر، ويُستحب الزيادة.", "The amount is 2.04 kg of wheat per person according to Egypt's Dar al-Ifta (some sources say 2.5 kg). The cash value is a minimum announced each year before Ramadan; pay before the Eid prayer, and more is encouraged."],
        foodNote: ["الكمية الافتراضية تقريبية حسب الصنف (قمح ٢٫٠٤ وأرز ٢٫٥ وتمر ١٫٥ وشعير ٢ كجم) لأن الصاع كيل لا وزن وتقديرات العلماء تختلف؛ اكتب كمية وسعر بلدك إن اختلفا.", "The default quantity is approximate per food (wheat 2.04, rice 2.5, dates 1.5, barley 2 kg), because the sa' is a volume and scholars' weight estimates differ; type your community's quantity and price if different."],
        noAmt: ["لم يتوفر سعر الكيلو، فاحسب المبلغ من سعر السوق.", "No price per kg entered; work out the amount from the market price."],
        fitrAuto: ["قيمة دار الإفتاء المصرية (حد أدنى للفرد)", "Egypt's Dar al-Ifta value (minimum per person)"], fitrConv: ["مُحوَّلة من قيمة مصر (تقريبي، راجع جهة الفتوى في بلدك):", "Converted from Egypt's figure (approximate, check your own country's authority):"],
        fitrSrcE: ["من دار الإفتاء المصرية (حد أدنى، تقريبي)", "Dar al-Ifta (Egypt), minimum, approximate"], fitrConv2: ["محوّلة من قيمة مصر، تقريبي", "converted from Egypt's figure, approximate"],
        histEmpty: ["لا توجد حسابات محفوظة بعد. تُحفظ نتيجة كل حساب هنا على هذا الجهاز فقط.", "No saved results yet. Each result is saved here, on this device only."],
        histClear: ["مسح السجل", "Clear history"], histClearSure: ["اضغط موافق مرة أخرى للتأكيد، سيُمسح السجل كله", "Press OK again to confirm: the whole history will be cleared"], histNote: ["يُحفظ آخر ٢٠ حساباً على هذا الجهاز فقط.", "The last 20 results are kept on this device only."],
        guidePick: ["دليل الزكاة", "Zakat guide"], saved: ["حُفظت النتيجة في السجل", "Saved to history"],
        penHint: ["اختياري - يمكنك التخطي، والافتراضي لا يوجد. المعاش الشهري (كالتأمينات) لا يُحسب منه شيء هنا؛ ما يصلك منه يدخل ضمن نقودك.", "Optional - you can skip; the default is none. A monthly pension (e.g. social insurance) is not counted here; what you receive from it joins your cash."],
        w3Hint: ["اختياري - يمكنك التخطي، والافتراضي الزروع والثمار.", "Optional - you can skip; the default is crops and fruit."],
        cropHint: ["اختياري - يمكنك التخطي، والافتراضي الري بالمطر (العشر ١٠٪).", "Optional - you can skip; the default is rain-fed (10%)."],
        harvest: ["المحصول", "Harvest"], rateL: ["النسبة", "Rate"], nisabKgL: ["النصاب (٥ أوسق ≈ ٦١٢ كجم)", "Nisab (5 awsuq, about 612 kg)"], valueL: ["القيمة", "Value"],
        camL: ["الإبل", "Camels"], cowL: ["البقر والجاموس", "Cattle and buffalo"], shoL: ["الغنم والماعز", "Sheep and goats"],
        hawlIn: ["حولك يكتمل تقريباً في %s (بعد نحو ٣٥٤ يوماً من بلوغ النصاب).", "Your hawl completes about %s (around 354 days after you reached the nisab)."],
        penNote: ["صندوق التقاعد (مساهمات محددة): حُسب ٢٥٪ من قيمته ضمن الأصول، وهو تقدير تستخدمه بعض الجهات (NZF) حين يكون الصندوق في أسهم؛ واختلف العلماء في زكاة الصناديق، فاسأل مختصاً.", "Pension fund (defined contribution): 25% of its value was counted with your assets, a proxy some bodies (NZF) use when the fund is held in shares; scholars differ on pension funds, ask a specialist."],
        monthlyNote: ["المعاش الشهري لا يُحسب هنا شيء من قيمته؛ ما يصلك منه يدخل ضمن نقودك وتزكيه معها.", "A monthly pension contributes no value here; what you receive from it joins your cash and is zakated with it."],
        proxyNote: ["حُسب ٣٠٪ من القيمة السوقية تقديراً تقريبياً لنصيب الأصول الزكوية في الاستثمار طويل الأجل (طريقة NZF)؛ واختلف العلماء، فاسأل مختصاً.", "30% of the market value was counted as an approximate proxy for the zakatable assets of a long-term holding (the NZF method); scholars differ, ask a specialist."],
        cropNote: ["تُخرج زكاة الزروع يوم الحصاد ولا يُشترط الحول. النصاب خمسة أوسق ≈ ٦١٢ كجم عند دار الإفتاء المصرية (وتقدّره جهات أخرى بنحو ٦٥٣ كجم)، والعشر ١٠٪ لما سقت السماء ونصف العشر ٥٪ لما سقي بكلفة والمختلط ٧٫٥٪. ودار الإفتاء توسّع الوجوب لكل ما يُؤكل من نبات الأرض على قول أبي حنيفة. ويجوز الإخراج نقداً بقيمة يوم الحصاد.", "Crop zakat is paid on harvest day; no hawl is required. The nisab is 5 awsuq, about 612 kg per Egypt's Dar al-Ifta (other bodies say about 653 kg); 10% rain-fed, 5% irrigated at cost, 7.5% mixed. Dar al-Ifta, following Abu Hanifa, extends it to all edible plants. Paying the cash value on harvest day is allowed."],
        liveNote: ["الزكاة في السائمة (التي ترعى الكلأ أكثر الحول) لا في المعلوفة ولا العاملة عند الجمهور، وخالف مالك؛ ويُشترط الحول. الأصل إخراج الحيوان نفسه، وأجاز كثير من المعاصرين إخراج القيمة. الجداول وفق القواعد الشائعة وقد يختلف العلماء.", "Zakat is on grazing animals (sa'ima, grazing most of the year), not fed or working ones per the majority, with Malik disagreeing; a hawl is required. The animal itself is due; many contemporaries allow paying its value. Tables follow the commonly published rules; scholars may differ."],
        rikazNote: ["الركاز هو دفن الجاهلية إذا وُجدت فيه علاماتهم: فيه الخمس ٢٠٪ بلا نصاب ولا حول، يُخرج عند استخراجه، ويُصرف كخمس الغنيمة في مصالح المسلمين عند كثير من العلماء. أما المعادن واللقطة فلهما أحكام أخرى، فاسأل جهة الفتوى.", "Rikaz is pre-Islamic buried treasure bearing its people's marks: a fifth (20%) is due with no nisab and no hawl, paid on extraction, and many scholars direct it like the fifth of war gains to public benefit. Minerals and found property have different rules; ask a fatwa authority."],
        assumeSaved: ["تم حفظ الافتراضات.", "Assumptions saved."]
    };
    function T(k) { var v = TXT[k]; return v ? LT(v, 0, 1) : k; }

    /* ---------- the guide: short general notes in our own words ---------- */
    var GUIDE = [
        ["ما هي الزكاة؟", "What is zakat?",
            "الزكاة ركن من أركان الإسلام، وهي حق مالي واجب في المال الذي بلغ النصاب وتمّ عليه الحول، تُدفع لمستحقيها المذكورين في القرآن. وهي تطهّر المال والنفس، والمقدار المعتاد فيها ربع العشر أي ٢٫٥٪.",
            "Zakat is one of the five pillars of Islam: an obligatory share of wealth that has reached the nisab and been held for a lunar year, paid to the recipients named in the Quran. It purifies wealth and the soul, and the usual rate is one fortieth, 2.5%."],
        ["شروط وجوبها", "Conditions",
            "١. الإسلام. ٢. الحرية. ٣. ملك النصاب: أي مال زائد عن الحاجات الأصلية والديون المستحقة. ٤. تمام الملك: أن يكون المال في يدك وتتصرف فيه. ٥. مرور الحول: سنة هجرية كاملة على بلوغ النصاب. ٦. أن يكون المال مما يُنمّى أو يُتّجر به، كالنقد والذهب والفضة وعروض التجارة. وللعلماء تفصيلات في بعض الشروط، فاسأل عند الحاجة.",
            "1. Being Muslim. 2. Being free. 3. Owning the nisab: wealth above basic needs and debts that are due. 4. Full ownership: the wealth is in your hands and you can use it. 5. The hawl: a full lunar year after reaching the nisab. 6. The wealth is of a kind that grows or is traded, such as cash, gold, silver and trade goods. Scholars give more detail on some conditions, so ask when in doubt."],
        ["أنواع الزكاة", "Types of zakat",
            "زكاة المال: النقد والمدخرات والذهب والفضة وعروض التجارة والأسهم المعدّة للتجارة. زكاة الزروع والثمار. زكاة الأنعام (الإبل والبقر والغنم). زكاة الفطر عن كل فرد في آخر رمضان. هذه الحاسبة تغطي النقد والذهب والفضة والأسهم والفطر فقط، ولا تغطي الزروع ولا الأنعام ولا العقارات المؤجرة.",
            "Zakat on money: cash, savings, gold, silver, trade goods and shares held for trade. Zakat on crops and fruit. Zakat on livestock (camels, cattle, sheep). Zakat al-Fitr for each person at the end of Ramadan. This calculator covers cash, gold, silver, shares and fitr only, not crops, livestock or rented property."],
        ["النصاب ومثال", "Nisab and an example",
            "نصاب النقد والتجارة يُقدَّر بقيمة ٨٥ جراماً من الذهب الخالص (عيار ٢٤)، ونصاب الفضة ٥٩٥ جراماً. مثال: إذا كان سعر جرام الذهب ٣٠٠٠ فالنصاب ٨٥ × ٣٠٠٠ = ٢٥٥٬٠٠٠. من يملك ٣٠٠٬٠٠٠ صافية بعد الديون المستحقة ومرّت عليها سنة هجرية يخرج ٢٫٥٪ منها = ٧٬٥٠٠. ومن يملك ٢٠٠٬٠٠٠ فلا زكاة عليه لأنه دون النصاب.",
            "The nisab for cash and trade is the value of 85 g of pure (24k) gold. For silver it is 595 g. Example: if 1 g of gold costs 3,000, the nisab is 85 x 3,000 = 255,000. Someone with 300,000 net after debts due, held for a lunar year, pays 2.5% = 7,500. Someone with 200,000 owes nothing because it is below the nisab."],
        ["مصارف الزكاة الثمانية", "The eight recipients",
            "ذكرها الله في سورة التوبة آية ٦٠: ١. الفقراء. ٢. المساكين. ٣. العاملون عليها (الذين يجمعونها ويوزعونها). ٤. المؤلفة قلوبهم. ٥. في الرقاب (تحرير العبيد وفكّ الأسرى). ٦. الغارمون (المدينون العاجزون عن السداد). ٧. في سبيل الله. ٨. ابن السبيل (المسافر المنقطع). ولا تُعطى الزكاة لمن تلزمك نفقته كالوالدين والأولاد والزوجة.",
            "Named in the Quran, Surat at-Tawba 9:60: 1. The poor. 2. The needy. 3. Those who collect and distribute it. 4. Those whose hearts are to be reconciled. 5. Freeing captives and slaves. 6. People in debt who cannot repay. 7. In the cause of God. 8. The stranded traveller. Zakat is not given to people you must support, such as parents, children and your spouse."],
        ["زكاة المال وزكاة الفطر", "Zakat al-Mal vs zakat al-Fitr",
            "زكاة المال تجب على من ملك نصاباً وتمّ الحول، ومقدارها ٢٫٥٪ من المال، ويكون وقتها عند تمام الحول في أي شهر. زكاة الفطر تجب عن كل فرد مسلم في آخر رمضان، حتى الصغير، على من عنده فضل عن قوته وقوت من يعول يوم العيد، ومقدارها صاع من قوت البلد (نحو ٢٫٠٤ كجم قمح عند دار الإفتاء المصرية) أو قيمته، وتخرج قبل صلاة العيد.",
            "Zakat al-Mal is due on someone who owns the nisab for a full year; it is 2.5% of the wealth and falls due on the anniversary, in any month. Zakat al-Fitr is due for each Muslim, including children, at the end of Ramadan, on anyone who has food beyond their own needs and those they support on Eid day. It is one sa' of the local staple (about 2.04 kg of wheat per Egypt's Dar al-Ifta) or its value, paid before the Eid prayer."],
        ["أسئلة شائعة: الراتب", "FAQ: salary",
            "الراتب الذي يُنفق خلال الشهر لا زكاة فيه. أما ما يبقى منه مدخراً فيُضم إلى مدخراتك، فإن بلغ مجموعها النصاب ومرّ الحول زكّيته. ويسهل عملياً أن تحدد يوماً في السنة تحسب فيه كل ما تملك وتخرج زكاته. وللعلماء في ضم كل دفعة بحولها الخاص أو بحول واحد خلاف، فاسأل مختصاً.",
            "A salary that is spent during the month carries no zakat. What is left over joins your savings, and if the total reaches the nisab and a year passes, you pay on it. In practice it is easier to pick one day a year to count everything you own and pay on it. Scholars differ on whether each deposit has its own year or one date is used for all, so ask a specialist."],
        ["أسئلة شائعة: الحلي", "FAQ: jewellery",
            "الذهب والفضة المُعدّان للتجارة أو الادخار فيهما الزكاة بالإجماع. أما الحلي المستعمل للزينة فاختلف العلماء: فعند الحنفية تجب فيه الزكاة، وعند جمهور المالكية والشافعية والحنابلة لا تجب في الحلي المباح المستعمل. والأحوط إخراجها، فاسأل جهة الفتوى التي تثق بها. وتُحسب أوزان الذهب الخالص دون الأحجار.",
            "Gold and silver kept for trade or saving are subject to zakat by agreement. For jewellery worn for adornment scholars differ: the Hanafis hold zakat is due, while most Malikis, Shafi'is and Hanbalis say it is not due on permitted jewellery in use. Paying is the safer course; ask a fatwa authority you trust. Count the weight of the metal, not stones."],
        ["أسئلة شائعة: الأقساط والديون", "FAQ: instalments and debts",
            "تُخصم الديون التي حلّ سدادها في السنة القادمة. وفي القرض طويل الأجل (كالتمويل العقاري) يُخصم عند كثير من العلماء الأقساط المستحقة خلال السنة فقط دون الباقي والفوائد. والدين الذي لك على غيرك تجب زكاته إن كان مرجوّ السداد، أما المشكوك فيه فتزكّيه عند قبضه.",
            "Debts that fall due within the coming year are deducted. For a long loan such as a mortgage, many scholars deduct only the instalments due within the year, not the rest or the interest. Money owed to you is counted if you expect it back; a doubtful debt is zakated when you receive it."],
        ["أسئلة شائعة: إعطاء الأقارب", "FAQ: giving to relatives",
            "يجوز إعطاء الزكاة للأقارب المستحقين كالإخوة والأخوات والأعمام والأخوال إن كانوا فقراء ولا تلزمك نفقتهم، ولك أجر الصدقة وصلة الرحم. ولا تعطها لأصولك وفروعك الذين تنفق عليهم، ولا لزوجتك.",
            "You may give zakat to relatives who qualify, such as brothers, sisters, paternal and maternal uncles, if they are poor and you are not obliged to support them; you earn the reward of charity and of keeping family ties. Do not give it to your parents, grandparents, children or spouse, whom you support."],
        ["الزروع والأنعام والركاز", "Crops, livestock and rikaz",
            "زكاة الزروع والثمار تجب يوم الحصاد بلا حول إذا بلغ المحصول خمسة أوسق (نحو ٦١٢ كجم عند دار الإفتاء المصرية): العشر ١٠٪ فيما سقت السماء، ونصف العشر ٥٪ فيما سقي بكلفة، و٧٫٥٪ للمختلط. وزكاة السائمة من الأنعام: الإبل من خمسة (شاة)، والبقر من ثلاثين (تبيع)، والغنم من أربعين (شاة)، وبجداول معروفة بعد ذلك، ويُشترط الحول. والركاز (دفن الجاهلية) فيه الخمس بلا نصاب ولا حول. التفاصيل والخلافات في صفحة «عن الزكاة» وعند أهل العلم.",
            "Crop and fruit zakat is due on harvest day, with no hawl, once the harvest reaches 5 awsuq (about 612 kg per Egypt's Dar al-Ifta): 10% for rain-fed, 5% for irrigated at cost, 7.5% for mixed. Grazing livestock: camels from five (one sheep), cattle from thirty (a tabi'), sheep from forty (one sheep), with known tables beyond that, and a hawl is required. Rikaz (pre-Islamic buried treasure) owes a fifth, with no nisab and no hawl. Details and differences are on the About page and with scholars."],
        ["أسئلة شائعة: متى أدفع؟", "FAQ: when to pay",
            "زكاة المال تجب عند تمام الحول، ويجوز تعجيلها قبله، ولا يجوز تأخيرها بلا عذر. وتحسب القيمة يوم وجوبها. وزكاة الفطر تخرج من أول رمضان (عند دار الإفتاء المصرية) إلى قبيل صلاة العيد. ويُستحب إخراجها سراً ومباشرة إلى مستحقيها أو عبر جهة موثوقة.",
            "Zakat on wealth falls due when the year is complete; it may be paid earlier but should not be delayed without a reason. The value is taken on the day it falls due. Zakat al-Fitr may be paid from the start of Ramadan (per Egypt's Dar al-Ifta) until just before the Eid prayer. Paying quietly, directly to those who qualify or through a trusted body, is encouraged."],
        ["أسئلة معاصرة: المعاش والأسهم والعقار المؤجر", "Contemporary questions: pensions, shares, rentals",
            "المعاش: إن كان صندوقاً تملكه (مساهمات محددة) حُسب هنا ٢٥٪ من قيمته تقديراً لنصيب الأسهم فيه (طريقة NZF)، وإن كان معاشاً شهرياً كالتأمينات فلا تُحسب له قيمة، وما يصلك منه يدخل في نقودك. الأسهم: للمتاجرة تُزكّى بالقيمة السوقية كاملة، وللاستثمار طويل الأجل يُحسب إما الأرباح الموزعة فقط على رأي، أو نحو ٣٠٪ من القيمة تقديراً تقريبياً (NZF) على رأي آخر. العقار المؤجر لا زكاة في قيمته، والإيجار المدخر يدخل في النقد. والفواتير المستحقة خلال السنة تُخصم كالديون. هذه مواضع خلاف معاصر وليست فتوى، فاسأل مختصاً.",
            "A pension: a fund you own (defined contribution) is counted here at 25% of its value as a proxy for its share portion (the NZF method); a monthly pension such as social insurance carries no value, and what you receive from it joins your cash. Shares: trading shares are zakated at full market value; long-term investment shares are counted either by the paid-out profits (one view) or at about 30% of the value as an approximate proxy (NZF, another view). A rented property carries no zakat on its value; saved rent joins your cash. Bills due within the year are deducted like debts. These are contemporary questions with scholarly differences, not a fatwa; ask a specialist."]
    ];

    /* The result list ends where the button row starts, measured from the row itself: a height in per cent let the
       last rows sit under the buttons on a TV, where the fonts are taller than a desktop's. */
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
        if (!t) return;
        function fit() {
            var bar = body.querySelector(".zk-btns"); if (!bar) return;
            var cs = getComputedStyle(t), pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
            /* count everything below the list (the disclaimer note and the button row), not a guessed reserve */
            var rest = 0, n = t.nextElementSibling;
            while (n) { var ns = getComputedStyle(n); rest += n.offsetHeight + (parseFloat(ns.marginTop) || 0) + (parseFloat(ns.marginBottom) || 0); n = n.nextElementSibling; }
            var h = body.clientHeight - t.offsetTop - rest - 12 - pad;
            if (h > 60) { var sh = snapLast(t, h); t.style.height = sh + "px"; t.style.marginBottom = (h - sh) + "px"; }
        }
        fit(); setTimeout(fit, 0);   /* again once the layout has settled: a redraw or a font swap can move the row */
    }
    var CSS = ".zk-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".zk-head{padding:28px 56px 8px}.zk-head h1{margin:0;font-size:46px;color:#d9a184}.zk-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".zk-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.zk-body h2{margin:6px 0 10px;font-size:34px}.zk-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".zk-btns{display:flex;margin-top:12px}.zk-btns>*+*{margin-inline-start:28px}.zk-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".zk-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".zk-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".zk-row small{display:block;font-size:22px;opacity:.7}.zk-v{font-size:36px;color:#d9a184;direction:ltr;unicode-bidi:isolate;font-weight:700}" +
        ".zk-ab{padding-bottom:30px}.zk-abn{font-size:22px;opacity:.75;margin:4px 0 10px}.zk-abh{font-size:34px;font-weight:700;color:#d9a184;margin:18px 0 8px;padding-bottom:6px;border-bottom:2px solid rgba(177,124,106,.35)}.zk-abi>*+*{margin-inline-start:16px}.zk-abi{display:flex;align-items:flex-start;margin:8px 0;padding:12px 18px;border-radius:14px;background:rgba(255,255,255,.07);font-size:30px;line-height:1.7;text-align:right}.zk-abp{font-size:38px;font-weight:700;margin:22px 0 8px;padding:10px 20px;border-radius:16px;background:rgba(177,124,106,.16);color:#d9a184}.zk-abt,.zk-abx{display:inline-block;margin:0 12px;padding:2px 14px;border-radius:14px;font-size:20px;font-weight:600;vertical-align:middle;background:rgba(80,160,255,.22);color:#cfe3ff}.zk-abx{background:rgba(255,160,60,.22);color:#ffd9a8}.zk-abi2{line-height:1.7}.zk-abl{text-align:left;direction:ltr}.zk-abr{margin:2px 0 8px;padding:8px 16px;border-inline-start:5px solid #d9a184;background:rgba(177,124,106,.08);border-radius:10px;font-size:26px;line-height:1.6}.zk-abs{margin-top:20px;font-size:24px}.zk-abd{flex:none;min-width:44px;height:44px;line-height:44px;border-radius:22px;background:rgba(177,124,106,.2);color:#d9a184;font-size:24px;text-align:center;font-weight:700}" +
        ".zk-ban{margin:6px 0;padding:10px 20px;font-size:24px}.zk-warn{color:#ffd9a8}.zk-list{height:100%;overflow:hidden}.zk-txt{overflow:hidden;font-size:30px;line-height:1.7;height:70%}" +
        ".zk-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .zk-box{background:#241818}";
    var box, headT, headS, body, foot, handler, st;
    function ensureCss() { if (document.getElementById("zk-css")) return; var s = el("style"); s.id = "zk-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        if (st.armClear && st.kind === "hist" && !l[st.f].getAttribute("data-clear")) {   /* moving off the clear row cancels the armed confirm */
            st.armClear = false;
            for (var q = 0; q < l.length; q++) if (l[q].getAttribute("data-clear")) l[q].firstChild.textContent = T("histClear");
        }
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("zk-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function fitLists() {
        var ls = body.querySelectorAll(".zk-list"), i, j;
        for (i = 0; i < ls.length; i++) {
            var l = ls[i], rest = 0, n = l.nextElementSibling, ch = l.children, rows = ch.length > 1;
            while (n) { rest += n.offsetHeight + 14; n = n.nextElementSibling; }
            var avail = body.clientHeight - 24 - l.offsetTop - rest;
            if (avail < 120) continue;
            for (j = 0; j < ch.length; j++) if (ch[j].className.indexOf("zk-row") < 0) rows = false;
            if (rows) { var h = 0, top = ch[0].offsetTop; for (j = 0; j < ch.length; j++) { var b = ch[j].offsetTop + ch[j].offsetHeight - top; if (b <= avail) h = b; else break; } if (h > 0 && j < ch.length) avail = h + 4; }
            l.style.height = avail + "px";
        }
    }
    function show(kind, f0) {
        st.kind = kind; st.items = []; st.armClear = false; body.innerHTML = ""; headT.textContent = T("title"); headS.textContent = T("sub");
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        if (kind === "cur") drawCur(); else if (kind === "menu") drawMenu(); else if (kind === "num") drawNum(); else if (kind === "cho") drawCho(); else if (kind === "hist") drawHist(); else if (kind === "guide") drawGuide(); else if (kind === "text") drawText(); else drawResult();
        fitLists(); setFocus(f0 || st.f0 || 0); st.f0 = 0;
    }
    function drawCur() {
        body.appendChild(el("h2", "", esc(T("curQ"))));
        var list = el("div", "zk-list"); list.style.height = "70%"; body.appendChild(list);
        CURS.forEach(function (c) { var r = el("div", "zk-row", "<div>" + esc(LT(c, 1, 2)) + (c[0] === st.cur ? " \u2713" : "") + '</div><div class="zk-v">' + c[0] + "</div>"); r.setAttribute("data-c", c[0]); st.items.push(r); list.appendChild(r); });
        moreCue(list);
        body.appendChild(el("div", "zk-ban", esc(T("curHint"))));
        st.f0 = Math.max(0, CURS.map(function (c) { return c[0]; }).indexOf(st.cur));
        foot.textContent = (ar() ? "▲▼ للتنقل · OK للاختيار · رجوع" : TX("▲▼ move · OK select · Back")) + (ar() ? " · CH: تخطي" : TX(" · CH: Skip"));
    }
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("pick"))));
        var list = el("div", "zk-list"); body.appendChild(list);
        TYPES.forEach(function (t) { var r = el("div", "zk-row", "<div>" + esc(LT(t, 1, 2)) + "<small>" + esc(LT(t, 3, 4)) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r); });
        list.style.height = "68%"; moreCue(list);
        var dn = el("div", "zk-ban zk-warn", esc(T("disc"))); dn.style.cssText = "font-size:28px;padding:6px 16px;line-height:1.35"; body.appendChild(dn);
        foot.textContent = ar() ? "▲▼ للتنقل · OK للاختيار · رجوع لتغيير العملة" : TX("▲▼ move · OK select · Back to change the currency");
    }
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<"];
    function title(q) { var n = flow().length; return dg(st.qi + 1) + "/" + dg(n) + "  " + LT(q, 0, 1); }
    function priceHint(id) {
        if (id === "gp") {
            var sv0 = savedGold();
            if (sv0) {
                var oldD = daysSince(sv0.at) > 30;
                return T("savedP") + ": " + mc(sv0.price) + " (" + T("lastUpd") + " " + dg(sv0.at) + "). " + T("autoUse") + (oldD ? " " + T("stale") : "");
            }
        }
        var ap = autoPrice(id);
        if (id === "pp") { var fs = fitrSrc(); return ap ? (st.cur === "EGP" ? T("fitrAuto") + " " + fs.year + ": " + mc(ap) + ". " : T("fitrConv") + " " + mc(ap) + " (" + fs.egp + " EGP). ") + T("autoUse") : (px === null ? T("loadingP") : T("manualP")); }
        return ap ? T("autoP") + " " + mc(ap) + ". " + T("autoUse") + " " + T("delay") + (px && px.at ? " (" + px.at.slice(0, 16).replace("T", " ") + " UTC)" : "") : (px === null ? T("loadingP") : T("manualP"));
    }
    function drawNum() {
        var id = curId(), q = F[id];
        body.appendChild(el("h2", "", esc(title(q))));
        st.disp = el("div", "zk-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "zk-btn", k === "<" ? (APL.lang === "ar" ? "حذف" : (APL.tx ? APL.tx("Delete") : "Delete")) : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "zk-btns"), sk = el("div", "zk-btn", esc(T("skip"))), nx = el("div", "zk-btn", esc(T("next")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        st.hintEl = el("div", "zk-ban", esc(id === "pp" || id === "gp" || id === "sp" ? priceHint(id) : (id === "hd" || id === "hm" || id === "hy" ? T("dateHint") : T("optHint"))));
        body.appendChild(st.hintEl);
        st.f0 = 4; refreshNum();
        foot.textContent = T("keys") + (ar() ? " · CH: تخطي" : TX(" · CH: Skip"));
    }
    function refreshNum() { var v = st.v[curId()] || ""; st.disp.textContent = v ? (curId() === "hy" ? dg(v) : dg(grp(v))) : dg("0"); }
    function press(k) {
        var id = curId(), v = st.v[id] || "";
        if (k === "<") v = v.slice(0, -1);
        else if (k === ".") { if (!F[id][2] || v.indexOf(".") >= 0) return; v = (v || "0") + "."; }
        else if (v.length < 12) v = (v === "0" ? "" : v) + k;
        st.v[id] = v; refreshNum();
    }
    function drawCho() {
        var id = curId(), q = CH[id], cur = CD(id);
        body.appendChild(el("h2", "", esc(title(q))));
        var list = el("div", "zk-list"); list.style.height = q[2].length > 3 ? "68%" : "58%"; body.appendChild(list);
        q[2].forEach(function (o, i) { var r = el("div", "zk-row", "<div>" + esc(LT(o, 1, 2)) + (o[0] === cur ? " \u2713" : "") + "</div>"); r.setAttribute("data-o", o[0]); r.style.fontSize = "34px"; r.style.padding = "18px 24px"; st.items.push(r); list.appendChild(r); if (o[0] === cur) st.f0 = i; });
        body.appendChild(el("div", "zk-ban", esc(T(q[3]))));
        foot.textContent = (ar() ? "▲▼ للتنقل · OK للاختيار · رجوع" : TX("▲▼ move · OK select · Back")) + (ar() ? " · CH: تخطي" : TX(" · CH: Skip"));
    }
    function advance(skip) {
        var id = curId();
        if (skip && F[id]) st.v[id] = "";
        if (id === "basis" || id === "debtset") saveSetting(id === "basis" ? "basis" : "debt", CD(id));
        if (id === "gp" && !skip) { var _gp = pf(st.v.gp || "0"); if (_gp > 0) { saveSetting("goldPrice", _gp); saveSetting("goldPriceAt", todayIso()); } }
        var n = flow().length;
        if (st.qi + 1 < n) { st.qi++; showQ(); } else if (st.type === "assume") show("menu"); else show("result");
    }
    function showQ() { show(CH[curId()] ? "cho" : "num"); }
    /* v8.9.108 (audit): every typed number goes through the engine's reader (separators, Arabic-Indic digits); the pad only types plain digits today */
    function pf(s) { var E = APL.zakatEngine; var x = (E && E.norm) ? E.norm(s) : parseFloat(s); return isFinite(x) ? x : NaN; }
    function V(id) {
        var x = pf(st.v[id] || "0") || 0;
        if (!x && id === "gp") { var sv = savedGold(); if (sv) x = sv.price; }   /* v8.9.108: your saved price first */
        if (!x && (id === "gp" || id === "sp" || id === "pp")) x = autoPrice(id);
        return x;
    }
    function priceNote(id) {
        if (!V(id)) return; var man = pf(st.v[id] || "0");
        var sv = (!man && id === "gp") ? savedGold() : null;
        var when = man ? "" : (sv ? " (" + T("lastUpd") + " " + dg(sv.at) + ")" : ((px && px.at) ? " (" + px.at.slice(0, 16).replace("T", " ") + " UTC)" : ""));
        note(T("priceSrc") + ": " + mc(V(id)) + " - " + (man ? T("srcMan") : (sv ? T("srcSaved") : T("srcAuto"))) + when, false);
        var old = man || (sv ? daysSince(sv.at) > 30 : (!px || !px.at || (Date.now() - Date.parse(px.at) > 12 * 3600 * 1000) || isNaN(Date.parse(px.at))));
        if (old) note(T("stale"), true);
    }
    /* v8.9.108: 354 days added as calendar days, not as 354*86400000 milliseconds. Adding fixed hours
       crosses a daylight-saving change and lands an hour off, which shows (and reminds) a day early:
       1 May 2026 00:00 in Cairo + 354*86400000 ms = 19 Apr 2027 23:00, while the hawl's 354th day is 20 Apr. */
    function hawlPlus(base, days) { return new Date(base.getFullYear(), base.getMonth(), base.getDate() + (days || 354)); }
    function hawlAnnivNote(due) {   /* hawl answered No + a typed date: show when the hawl completes.
        v8.9.99: only for a zakat that is actually due - below the nisab, or exempt worn jewellery, a
        date and its reminder button would point at a zakat that will not be owed */
        if (due !== true) return;
        var d = parseInt(st.v.hd || "0", 10), m = parseInt(st.v.hm || "0", 10), y = parseInt(st.v.hy || "0", 10);
        if (!d || !m || !y || y < 1900 || y > 2100 || m > 12) return;
        var dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return;   /* invalid day (e.g. Feb 31) */
        var a = hawlPlus(dt), g = "", h = "";
        try { g = a.toLocaleDateString(ar() ? "ar-EG" : (APL.lang === "fr" ? "fr-FR" : "en-GB"), { day: "numeric", month: "long", year: "numeric" }); } catch (e) { g = a.toISOString().slice(0, 10); }
        try { h = new Intl.DateTimeFormat((ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en")) + "-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(a); } catch (e2) { h = ""; }
        st.remDate = a; note(T("hawlIn").replace("%s", dg(g + (h && h !== g ? " / " + h : ""))), false);
    }
    function hawlDateNote(due) {
        /* v8.9.99: same rule as hawlAnnivNote - no due date and no reminder button unless zakat is due */
        if (due !== true) return;
        var d = hawlPlus(new Date()), g = "", h = "";
        try { g = d.toLocaleDateString(ar() ? "ar-EG" : (APL.lang === "fr" ? "fr-FR" : "en-GB"), { day: "numeric", month: "long", year: "numeric" }); } catch (e) { g = d.toISOString().slice(0, 10); }
        try { h = new Intl.DateTimeFormat((ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en")) + "-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(d); } catch (e2) { h = ""; }
        st.remDate = d; note(T("hawlDate").replace("%s", dg(g + (h && h !== g ? " / " + h : ""))), false);
    }
    /* v8.9.97: OK on the reminder button puts the zakat date in Tasks (08:00 that day); it never adds one by itself */
    function remIso(d) { return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
    function addZakatReminder() {
        if (!APL.tasks || !st.remDate) return;
        var iso = remIso(st.remDate), title = (ar() ? "موعد إخراج الزكاة" : TX("Zakat due date")), all = APL.tasks.list(), i;
        for (i = 0; i < all.length; i++) if (all[i].repeat === "once" && all[i].date === iso && all[i].title === title) { if (APL.toast) APL.toast((ar() ? "التذكير موجود بالفعل" : TX("The reminder is already there")), true); return; }
        APL.tasks.add({ title: title, date: iso, time: "08:00", repeat: "once" });
        if (APL.toast) APL.toast((ar() ? "تمت إضافة التذكير في المهام: " : TX("Reminder added to Tasks: ")) + iso, true);
    }
    function line(a, b) { var r = el("div", "zk-row", "<div>" + esc(a) + '</div><div class="zk-v">' + b + "</div>"); st.items.push(r); st.list.appendChild(r); st.sum.push(a + ": " + r.lastChild.textContent); return r; }
    function note(t, warn) { st.list.appendChild(el("div", "zk-ban" + (warn ? " zk-warn" : ""), esc(t))); }
    function verdict(due) { if (due === false) note(T("belowN"), false); else if (due === true) note(T("aboveN"), false); }
    function assumedNote(basis, ded) { note(T("assumed") + ": " + (basis === "silver" ? T("aSilver") : T("aGold")) + "; " + (ded ? T("aDed") : T("aNoDed")), false); }

    function resultTotal(t) {
        var wj = CD("jewel") === "worn", hawl = CD("hawl") === "1", b = setting().basis, ded = (t === "money" || t === "total") ? CD("ded") === "1" : false, a, debts = ded ? V("dd") : 0;
        var penV = (t === "total" || t === "stocks") && CD("pen") === "fund" ? Z.pension(V("penv")).proxy : 0;
        function shrVal(v) { return CD("shr") === "long" ? V("dv") : (CD("shr") === "proxy" ? Math.round(Z.SHARE_PROXY * v * 100) / 100 : v); }
        if (t === "money") a = { cash: V("ch") + V("bank") + V("sav") + V("oc"), owed: V("ow") };
        else if (t === "stocks") a = { shares: shrVal(V("tv") + V("fund") + V("oth")), pension: penV };
        else a = { cash: V("cash"), w: wj ? {} : { 24: V("w24"), 22: V("w22"), 21: V("w21"), 18: V("w18") }, silverG: wj ? 0 : V("sg"), shares: shrVal(V("sh")), crypto: V("cr"), property: V("pr"), business: V("bu"), owed: V("ow"), pension: penV };
        var tt = Z.total(a, debts, V("gp"), V("sp"), t === "total" ? setting().basis : b);
        line(T("tAssets"), mc(tt.assets)); if (ded) line(T("tLiab"), mc(tt.liabilities)); line(T("net"), mc(tt.net));
        if (tt.nisab !== null) { line(tt.basis === "silver" ? T("nSilver") : T("nGold"), mc(tt.nisab)); priceNote(tt.basis === "silver" ? "sp" : "gp"); }
        if (t === "total") { if (tt.basis !== "silver" && tt.silverNisab !== null) line(T("tNisabS"), mc(tt.silverNisab)); else if (tt.basis === "silver" && tt.goldNisab !== null) line(T("tNisabG"), mc(tt.goldNisab)); }
        tt.missing.forEach(function (w) { note(T("tMiss").replace("%s", T(w === "gold" ? "gName" : "sName")), true); });
        if (!hawl) { note(T("noHawl"), true); hawlAnnivNote(tt.due === true); line(T("zakat"), mc(0)); }
        else if (tt.due === null) { note(T("noPrice"), true); line(ar() ? "تقدير مشروط للأصول المسعّرة فقط" : TX("Conditional estimate for priced assets only"), mc(tt.zakatIfDue)); }
        else { verdict(tt.due); line(T("zakat"), mc(tt.zakat)); }
        if (CD("shr") === "proxy") note(T("proxyNote"), true);
        else if ((t === "stocks" || t === "total") && CD("shr") === "long") note(T("longNote"), true);
        else if (t === "stocks") note(T("stockNote"), true);
        if (t === "total") note(T("tNote"), true);
        if (wj && t === "total") note(T("jewNote"), true);
        if (CD("pen") === "fund" && V("penv") > 0) note(T("penNote"), true);
        else if (CD("pen") === "monthly") note(T("monthlyNote"), true);
        if (hawl) hawlDateNote(tt.due === true);
        assumedNote(tt.basis, ded);
    }
    function drawResult() {
        var t = st.type, ty = TYPES.filter(function (x) { return x[0] === t; })[0];
        body.appendChild(el("h2", "", esc(LT(ty, 1, 2))));
        st.list = el("div", "zk-list"); body.appendChild(st.list); st.sum = []; st.remDate = null;
        var hawl = CD("hawl") === "1";
        if (t === "total" || t === "money" || t === "stocks") resultTotal(t);
        else if (t === "gold") {
            var gj = CD("jewel") === "worn", g = Z.gold(gj ? {} : { 24: V("w24"), 22: V("w22"), 21: V("w21"), 18: V("w18") }, V("gp"));
            if (gj) note(T("jewNote"), true); if (hawl) hawlDateNote(g.due === true);
            line(T("pure"), dg(g.pureGrams)); line(T("nisabG"), dg(g.nisabGrams));
            if (!hawl) { note(T("noHawl"), true); hawlAnnivNote(g.due === true); } else if (!gj) verdict(g.due);
            line(T("zakatG"), dg(hawl ? g.zakatGrams : 0)); if (g.zakatValue !== null) { line(T("zakatV"), mc(hawl ? g.zakatValue : 0)); priceNote("gp"); }
            note(T("goldNote"), true);
        } else if (t === "silver") {
            var s = Z.silver(CD("jewel") === "worn" ? 0 : V("sg"), V("sp"));
            if (CD("jewel") === "worn") note(T("jewNote"), true); if (hawl) hawlDateNote(s.due === true);
            line(T("nisabG"), dg(s.nisabGrams)); if (!hawl) { note(T("noHawl"), true); hawlAnnivNote(s.due === true); } else if (CD("jewel") !== "worn") verdict(s.due);
            line(T("zakatG"), dg(hawl ? s.zakatGrams : 0)); if (s.zakatValue !== null) { line(T("zakatV"), mc(hawl ? s.zakatValue : 0)); priceNote("sp"); }
        } else if (t === "crops") {
            var w3 = CD("w3");
            if (w3 === "crops") {
                var cr = Z.crops(V("harv"), V("cprice"), CD("croptype")), crName = CH.croptype[2].filter(function (o) { return o[0] === CD("croptype"); })[0];
                line(T("harvest"), dg(cr.kg) + " " + (ar() ? "كجم" : "kg"));
                line(T("nisabKgL"), dg(cr.nisabKg) + " " + (ar() ? "كجم" : "kg"));
                line(T("rateL"), esc(LT(crName, 1, 2)));
                if (cr.due) note(T("aboveCrop"), false); else note(T("belowN"), false);
                line(T("zakatKgL"), dg(cr.zakatKg) + " " + (ar() ? "كجم" : "kg"));
                if (cr.zakatValue !== null) line(T("zakatV"), mc(cr.zakatValue));
                note(T("cropNote"), true);
            } else if (w3 === "live") {
                var lv = Z.livestock(V("cam"), V("cow"), V("sho"));
                line(T("camL"), dg(Math.floor(V("cam"))) + " - " + fmtDue(lv.camels));
                line(T("cowL"), dg(Math.floor(V("cow"))) + " - " + fmtDue(lv.cattle));
                line(T("shoL"), dg(Math.floor(V("sho"))) + " - " + (lv.sheep > 0 ? dg(lv.sheep) + " × " + LT(AN.sheep, 0, 1) : (ar() ? "لا شيء" : TX("Nothing"))));
                note(T("liveNote"), true);
            } else {
                var rk = Z.rikaz(V("rkz"));
                line(T("valueL"), mc(rk.value));
                line(T("rateL"), dg(20) + "% (" + (ar() ? "الخمس" : TX("the fifth")) + ")");
                line(T("zakat"), mc(rk.zakat));
                note(T("rikazNote"), true);
            }
        } else {
            var food = CD("mode") === "food", f = Z.fitr(V("pe"), V("pp"));
            line(T("persons"), dg(f.persons));
            if (!food) {
                line(T("kg"), dg(Math.round(f.persons * fitrSrc().kg * 100) / 100) + " " + (ar() ? "كجم" : "kg"));
                if (f.total !== null) { line(T("amt"), mc(f.total)); var typed = pf(st.v.pp || "0") || 0;
                    note(T("priceSrc") + ": " + mc(V("pp")) + " - " + (typed ? T("srcMan") : (st.cur === "EGP" ? T("fitrSrcE") + " " + fitrSrc().year : T("fitrConv2"))), false);
                    if (!typed && !(px && px.fitr)) note(T("fitrStale"), true); }
                else note(T("noAmt"), true);
            } else {
                var fk = pf(st.v.fkg || "0") || FOOD_KG[CD("food")] || fitrSrc().kg, fp = pf(st.v.fpr || "0") || 0, fo = CH.food[2].filter(function (o) { return o[0] === CD("food"); })[0];
                if (!pf(st.v.fkg || "0") && !(px && px.fitr)) note(T("fitrStale"), true);
                line(T("totKg"), esc(LT(fo, 1, 2)) + " " + dg(Math.round(f.persons * fk * 100) / 100) + " " + (ar() ? "كجم" : "kg"));
                if (fp) line(T("amt"), mc(f.persons * fk * fp)); else note(T("noAmt"), true);
                note(T("foodNote"), true);
            }
            note(T("fitrNote"), true);
        }
        note(T("disc"), false);
        /* the disclaimer stays visible above the buttons instead of scrolling away under them */
        var disc = st.list.lastChild;
        if (disc && /zk-ban/.test(disc.className)) { st.list.removeChild(disc); disc.className += " zk-disc"; disc.style.marginBottom = "12px"; }
        st.list.style.height = "78%"; st.list.style.paddingBottom = "0px"; moreCue(st.list);
        var bar = el("div", "zk-btns"), a = el("div", "zk-btn", esc(T("menu"))), c = el("div", "zk-btn", esc(T("close"))), ab = el("div", "zk-btn", esc(ar() ? "عن الزكاة" : TX("About"))); ab.style.cssText = "flex:0 0 auto;font-size:24px;padding:10px 22px;align-self:center";
        if (disc && disc.parentNode !== body) body.appendChild(disc);
        bar.appendChild(a); bar.appendChild(c); bar.appendChild(ab); body.appendChild(bar); st.items.push(a); st.items.push(c); st.items.push(ab); st.resBtn = [a, c, ab];
        if (st.remDate && APL.tasks) { var rb = el("div", "zk-btn", esc((ar() ? "ذكّرني بموعد الزكاة" : TX("Remind me of the zakat date")))); rb.style.cssText = ab.style.cssText; bar.appendChild(rb); st.items.push(rb); st.resBtn.push(rb); }
        fitAboveBar(st.list);
        var didSave = !st.fromAbout; if (didSave) saveHist(ty); st.fromAbout = false;
        foot.textContent = (ar() ? "▲▼ للتمرير · OK للاختيار · رجوع للخروج" : TX("▲▼ scroll · OK select · Back to close")) + (didSave ? " · " + T("saved") : "");
    }
    function saveHist(ty) {
        var h = lsGet(HKEY, []); if (!Array.isArray(h)) h = []; h = h.filter(function (e) { return e && typeof e === "object" && typeof e.s === "string"; });
        var d = new Date();
        h.unshift({ d: d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2), t: ty[0], c: st.cur, s: st.sum.join("\n") });
        if (!lsSet(HKEY, h.slice(0, 20))) saveFail();
    }
    function typeName(k) { var t = TYPES.filter(function (x) { return x[0] === k; })[0]; return t ? LT(t, 1, 2) : k; }
    var AN = { sheep: ["شاة", "sheep"], bintMakhad: ["بنت مخاض", "bint makhad (2nd-year she-camel)"], bintLabun: ["بنت لبون", "bint labun (3rd-year she-camel)"], hiqqah: ["حقة", "hiqqah (4th-year she-camel)"], jadhaah: ["جذعة", "jadha'ah (5th-year she-camel)"], tabi: ["تبيع", "tabi' (yearling calf)"], musinnah: ["مسنة", "musinnah (2-year-old cow)"] };
    function fmtDue(o) { if (!o) return ar() ? "لا شيء" : TX("Nothing"); var ps = []; for (var k in o) ps.push((o[k] > 1 ? dg(o[k]) + " × " : "") + LT(AN[k], 0, 1)); return ps.length ? ps.join(" + ") : (ar() ? "لا شيء" : TX("Nothing")); }
    function drawHist() {
        var h = lsGet(HKEY, []); if (!Array.isArray(h)) h = []; h = h.filter(function (e) { return e && typeof e === "object" && typeof e.s === "string"; });
        body.appendChild(el("h2", "", esc(typeName("hist"))));
        var list = el("div", "zk-list"); list.style.height = "66%"; body.appendChild(list);
        if (!h.length) body.appendChild(el("div", "zk-ban", esc(T("histEmpty"))));
        h.forEach(function (e, i) { var r = el("div", "zk-row", "<div>" + esc(typeName(e.t)) + "<small>" + esc(e.d + " · " + e.c) + "</small></div>"); r.setAttribute("data-h", i); st.items.push(r); list.appendChild(r); });
        if (h.length) { var c = el("div", "zk-row", "<div>" + esc(T("histClear")) + "</div>"); c.setAttribute("data-clear", "1"); st.items.push(c); list.appendChild(c); }
        moreCue(list);
        if (!st.items.length) { var b = el("div", "zk-btn", esc(T("menu"))); b.setAttribute("data-back", "1"); st.items.push(b); body.appendChild(b); }
        else body.appendChild(el("div", "zk-ban", esc(T("histNote"))));
        foot.textContent = ar() ? "▲▼ للتنقل · OK للعرض · رجوع" : TX("▲▼ move · OK open · Back");
    }
    function drawGuide() {
        body.appendChild(el("h2", "", esc(T("guidePick"))));
        var list = el("div", "zk-list"); list.style.height = "72%"; body.appendChild(list);
        GUIDE.forEach(function (g, i) { var r = el("div", "zk-row", "<div>" + esc(LT(g, 0, 1)) + "</div>"); r.setAttribute("data-g", i); st.items.push(r); list.appendChild(r); });
        moreCue(list);
        foot.textContent = ar() ? "▲▼ للتنقل · OK للقراءة · رجوع" : TX("▲▼ move · OK read · Back");
    }
    /* ---------- "عن الزكاة": the user's own notebook notes, copied as he wrote them. (؟) marks a word not read with certainty. ---------- */
    var ABOUT = [
        ["الزكاة", "Zakat", [
            "الزكاة: تكون لـ (٨) أصناف (إنما الصدقات … (؟))",
            "النصاب: ٨٥ جرام ذهب عيار ٢٤",
            "أي الأصول الزكوية: نقود - كل سلعة للتجارة - ريع وإيجار (؟)",
            "الحول: وقت حولان الحول وهو مرور عام من بلوغ النصاب",
            "ونسبة الزكاة ٢٫٥٪ كل عام ميلادي أو هجري",
            "كمان الديون الجيدة فيها زكاة، يعني غالب الظن أن ترد إليك",
            "ويزكى عن جميع المال الموجود وقت الحول، وليس المال الذي كان موجوداً ببداية العام فقط، وكذلك يخصم ما نزل (؟) من المال",
            "والعبرة بالحول، يعني قد يتأخر (؟) لرمضان مثلاً",
            "كل فرد له ذمة مالية مستقلة، فلا يجمع نصاب الزوجين",
            "الأولى أن تكون الزكاة بنفس البلد والمكان [محل (؟) صدقة ومصر (؟)]",
            "لو أصل غير قابل للبيع، مش عارف أبيعه، يبقى برة الزكاة (لعدم الملك التام (؟))",
            "ذهب الزينة ليس في الزكاة",
            "لو النية في الأسهم المضاربة وليس احتفاظ، يدخل في الزكاة. لو متربص للبيع عند الزيادة، يبقى زكاة. لو توزيع أرباح والوراثة (؟)، يبقى (لا زكاة (؟)) يبقى زي عقار الإيجار"
        ]],
        ["تابع الزكاة", "Zakat, continued", [
            "السهم الذي بغرض الاحتفاظ قد يكون شركة ذات أصول طويلة الأجل أو أصول متداولة مثل مخزون الشركة (اللي … (؟))، والمفروض كل شركة تطلع البيانات دي بس مبيحصلش",
            "فيمكن لو مصدرتش (؟) تحسبها، فتحسب الريع، يعني توزيع الأرباح، هو اللي بيزكي",
            "العقارات والعروض تحسب حسب النية",
            "العقار الكاسد يزكى فيه عن عام واحد فقط، ويجتهد في تحديد السعر (٣ (؟))",
            "الالتزامات طويلة الأجل لو مرتبطة بالتجارة تخصم، لو (؟) كهربا ومصروفات مستحقة السداد تخصم لنفس عام النصاب فقط"
        ]]
    ];
    /* part 2 of the page: our own explanations (the guide) tied to the reference notes. DIFF = scholars differ; REF = a reference note that overlaps. */
    var ABOUT_DIFF = { 3: 1, 6: 1, 7: 1, 8: 1, 10: 1 };
    var ABOUT_REF = {
        1: ["في ملاحظاتك: الحول هو مرور عام من بلوغ النصاب، وكل فرد له ذمة مالية مستقلة فلا يجمع نصاب الزوجين.", "In your notes: the hawl is one year from reaching the nisab, and each person has a separate financial liability, so spouses' nisab is not combined."],
        2: ["في ملاحظاتك: الأصول الزكوية هي النقود وكل سلعة للتجارة.", "In your notes: the zakatable assets are cash and every item held for trade."],
        3: ["في ملاحظاتك: النصاب ٨٥ جرام ذهب عيار ٢٤، وهو الافتراضي في الحاسبة.", "In your notes: the nisab is 85 g of 24k gold, which is the calculator's default."],
        4: ["في ملاحظاتك: الزكاة تكون لـ (٨) أصناف، والأولى أن تكون بنفس البلد والمكان.", "In your notes: zakat goes to 8 categories, and it is better paid in the same country and place."],
        6: ["في ملاحظاتك: يُزكّى جميع المال الموجود وقت الحول وليس أول العام فقط، والعبرة بالحول.", "In your notes: zakat is paid on all the money present at the hawl, not only at the start of the year; the hawl is what counts."],
        7: ["في ملاحظاتك: ذهب الزينة ليس في الزكاة، وبه تأخذ الحاسبة إن اخترت «حلي للزينة».", "In your notes: jewellery gold is not in zakat; the calculator follows that when you choose worn jewellery."],
        8: ["في ملاحظاتك: الديون الجيدة فيها زكاة، والالتزامات طويلة الأجل المرتبطة بالتجارة تُخصم لنفس عام النصاب فقط.", "In your notes: good debts carry zakat, and long-term trade obligations are deducted for the nisab year only."],
        9: ["في ملاحظاتك: الأولى أن تكون الزكاة بنفس البلد والمكان.", "In your notes: it is better to pay zakat in the same country and place."]
    };
    var ABOUT_JEW = ["الذهب والفضة المُعدّان للتجارة أو الادخار فيهما الزكاة بالإجماع. أما الحلي المستعمل للزينة فاختلف العلماء: فعند الحنفية تجب فيه الزكاة، وعند المالكية والشافعية والحنابلة لا تجب. والمعتمد في فتاوى دار الإفتاء المصرية عدم وجوب الزكاة في حلي المرأة المستعمل للزينة. الحاسبة تسألك وتحسب حسب إجابتك. اسأل جهة فتوى تثق بها.",
        "Gold and silver kept for trade or saving are subject to zakat by agreement. For jewellery worn for adornment scholars differ: the Hanafis hold that zakat is due; the Malikis, Shafi'is and Hanbalis hold that it is not. Egypt's Dar al-Ifta fatwas follow the view that zakat is not due on a woman's jewellery in regular use. The calculator asks you and works from your answer. Ask a fatwa authority you trust."];
    var ABOUT_EXTRA = [["الأسهم والعقارات", "Shares and property",
        "الأسهم المشتراة للمتاجرة تُزكّى بقيمتها السوقية وقت الحول. أما الأسهم المحتفَظ بها للاستثمار طويل الأجل فيرى بعضهم الزكاة على الأرباح الموزعة، ويرى آخرون الزكاة على الأصول الزكوية للشركة. والعقار المعدّ للبيع تُزكّى قيمته، أما بيتك الذي تسكنه فلا زكاة فيه. والعقار المؤجَّر يختلف العلماء في زكاة أجرته. غير مؤكد من مصدر مستقل.",
        "Shares bought to trade are zakated on their market value at the hawl. Shares kept as a long-term investment: some count the profits paid out, others the zakatable assets of the company. Property held for sale is zakated on its value; the home you live in carries no zakat. Scholars differ on zakat for rented property. Not independently verified.",
        ["في ملاحظاتك: العقارات والعروض تحسب حسب النية، والأسهم للمضاربة تدخل في الزكاة وليس للاحتفاظ.", "In your notes: property and goods are judged by intention; shares held to trade are in zakat, shares held to keep are not."], 1]];
    var ABOUT_SRC = ["المصادر: فتاوى دار الإفتاء المصرية (النصاب ٨٥ جم صافي عيار ٢٤، وحلي الزينة، وزكاة الفطر السنوية ونصاب الزروع ٦١٢ كجم)، وجداول زكاة الأنعام السائمة والخُمس في الركاز، وتقديرا NZF كندا لصناديق التقاعد (٢٥٪) والأسهم طويلة الأجل (٣٠٪)، وصفحات مواقع إسلامية متخصصة لترتيب الأسئلة، وتطبيقاتك التي وصفتها. راجعنا الصياغة بمساعدة أدوات ذكاء اصطناعي كنصيحة فقط. حاسبة استرشادية وليست فتوى. عند فتحها يطلب التطبيق من الإنترنت أسعار الذهب والفضة وأسعار الصرف وقيمة زكاة الفطر من مصادر عامة؛ لا يُرسل إليها أي مبلغ أو بيانات شخصية، وإن تعذر الاتصال تكتب الأسعار بنفسك.",
        "Sources: Egypt's Dar al-Ifta fatwas (nisab 85 g of pure 24k gold, jewellery, the annual Fitr value, the 612 kg crops nisab), the grazing livestock tables and the rikaz fifth, the NZF Canada pension (25%) and long-term shares (30%) proxies, specialist Islamic web pages for the question order, and the apps you described. The wording was cross-checked with AI tools as advice only. Guidance, not a fatwa. When opened, the app requests gold and silver prices, exchange rates and the Fitr value from public sources on the internet; no amount or personal data is sent, and if offline you type the prices yourself."];
    function aboutHtml() {
        var n = ["١","٢","٣","٤","٥","٦","٧","٨","٩","١٠","١١","١٢","١٣"];
        var h = '<div class="zk-ab">';
        h += '<div class="zk-abp zk-abp1">' + esc(ar() ? "الجزء الأول: ملاحظاتك بخط يدك" : TX("Part 1: your handwritten notes")) + "</div>";
        h += '<div class="zk-abn">' + esc(ar() ? "هذا كلامك كما كتبته، دون إضافة منا. العلامة (؟) تعني كلمة لم تُقرأ بيقين." : TX("Your own words as you wrote them, with nothing added by us. (؟) marks a word that could not be read with certainty. The notes are in Arabic.")) + "</div>";
        ABOUT.forEach(function (sec) {
            h += '<div class="zk-abh">' + esc(LT(sec, 0, 1)) + "</div>";
            sec[2].forEach(function (t, i) { h += '<div class="zk-abi" dir="rtl" lang="ar"><span class="zk-abd">' + n[i] + "</span><span>" + esc(t) + "</span></div>"; });
        });
        h += '<div class="zk-abp zk-abp2">' + esc(ar() ? "الجزء الثاني: معلومات إضافية منّا" : TX("Part 2: more information, added by us")) + "</div>";
        h += '<div class="zk-abn">' + esc(ar() ? "هذه الأقسام ليست من كلامك. هي شرح بصياغتنا من المراجع المذكورة في آخر الصفحة، وتحت كل قسم ما يوافقه من ملاحظاتك. * تعني أن العلماء اختلفوا." : TX("These sections are not your words. They are our own explanation from the sources listed at the end, and each one shows the matching note of yours. * means scholars differ.")) + "</div>";
        function sect(i, title, body, ref, diff) {
            var b = esc(body).replace(new RegExp(" (?=[" + (ar() ? "١٢٣٤٥٦٧٨" : "1-8") + "]\\. )", "g"), "<br>");
            h += '<div class="zk-abh">' + esc(title) + '<span class="zk-abt">' + esc(ar() ? "إضافة منّا" : TX("Added by us")) + "</span>" + (diff ? '<span class="zk-abx">' + esc(ar() ? "* اختلف العلماء" : TX("* Scholars differ")) + "</span>" : "") + "</div>";
            h += '<div class="zk-abi zk-abi2' + (ar() ? "" : " zk-abl") + '"><span>' + b + "</span></div>";
            if (ref) h += '<div class="zk-abr">' + esc(LT(ref, 0, 1)) + "</div>";
        }
        GUIDE.forEach(function (g, i) { sect(i, LT(g, 0, 1), i === 7 ? LT(ABOUT_JEW, 0, 1) : LT(g, 2, 3), ABOUT_REF[i], ABOUT_DIFF[i]); });
        ABOUT_EXTRA.forEach(function (x) { sect(99, LT(x, 0, 1), LT(x, 2, 3), x[4], x[5]); });
        h += '<div class="zk-abn zk-abs">' + esc(LT(ABOUT_SRC, 0, 1)) + "</div>";
        return h + "</div>";
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "zk-txt", st.tHtml ? st.tHtml : esc(st.tBody).replace(/\n/g, "<br>")); st.tHtml = null; st.txtEl = d; if (d.firstChild && d.firstChild.className === "zk-ab") d.style.height = "80%"; body.appendChild(d); moreCue(d);
        foot.textContent = ar() ? "▲▼ للتمرير · رجوع" : TX("▲▼ scroll · Back");
    }
    function startFlow(t) {
        if (t === "hist") { show("hist"); return; }
        if (t === "guide") { show("guide"); return; }
        if (t === "about") { st.tTitle = ar() ? "عن الزكاة" : TX("About zakat"); st.tHtml = aboutHtml(); st.tBack = "menu"; show("text"); return; }
        st.type = t; st.qi = 0; st.v = {}; showQ();
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        /* key-repeat gate: held keys land one step per 170 ms; deliberate presses and digits are not dropped */
        var _now = Date.now();
        if (e.repeat && !(c >= 48 && c <= 57) && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        st._lk = c; st._lt = _now;
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) { if (kind === "num" || kind === "cho") advance(true); else if (kind === "cur") show("menu"); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") show("cur"); else if (kind === "cur") close();
            else if (kind === "result") close();   /* v8.8.5: his call - Back on the result screen leaves the calculator for the Prayer page */ else if (kind === "hist" || kind === "guide") show("menu");
            else if (kind === "text") show(st.tBack);
            else if (st.qi > 0) { st.qi--; showQ(); } else show("menu");
            return;
        }
        if (kind === "cur") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { st.cur = it[f].getAttribute("data-c"); saveSetting("cur", st.cur); show("menu"); }
        } else if (kind === "menu") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) startFlow(it[f].getAttribute("data-t"));
        } else if (kind === "cho") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { st.v[curId()] = it[f].getAttribute("data-o"); advance(false); }
        } else if (kind === "num") {
            var d = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (d >= 0) press(String(d));
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 12; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }   /* v8.8.3: pad LTR, buttons bar RTL */
            else if (c === K.DOWN) setFocus(f < 9 ? f + 3 : (f < 12 ? 12 : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < 12 ? f - 3 : 10));
            else if (c === K.ENTER) { if (f < 12) press(PAD[f]); else advance(f === 12); }
        } else if (kind === "text") {
            if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140;
        } else if (kind === "hist" || kind === "guide") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r = it[f];
                if (r.getAttribute("data-back")) show("menu");
                else if (r.getAttribute("data-clear")) { if (!st.armClear) { st.armClear = true; r.firstChild.textContent = T("histClearSure"); } else { if (!lsSet(HKEY, [])) saveFail(); show("hist"); } }
                else if (r.getAttribute("data-h") !== null) { var hs = lsGet(HKEY, []); if (!Array.isArray(hs)) return; hs = hs.filter(function (e) { return e && typeof e === "object" && typeof e.s === "string"; }); var e2 = hs[+r.getAttribute("data-h")]; if (!e2) return; st.tTitle = typeName(e2.t) + " · " + e2.d + " · " + e2.c; st.tBody = e2.s; st.tHtml = null; st.tBack = "hist"; show("text"); }
                else if (r.getAttribute("data-g") !== null) { var g = GUIDE[+r.getAttribute("data-g")]; st.tTitle = LT(g, 0, 1); st.tBody = LT(g, 2, 3); st.tHtml = null; st.tBack = "guide"; show("text"); }
            }
        } else {
            if (c === K.DOWN && st.list.scrollTop + st.list.clientHeight < st.list.scrollHeight - 1) { st.list.scrollTop += 140; return; }
            if (c === K.UP && st.list.scrollTop > 0) { st.list.scrollTop -= 140; return; }
            /* v8.8.3: the buttons row is RTL, so LEFT/RIGHT follow the screen, not the index */
            if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1); else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
            else if (c === K.ENTER) { if (it[f] === st.resBtn[0]) show("menu"); else if (it[f] === st.resBtn[1]) close(); else if (st.resBtn[3] && it[f] === st.resBtn[3]) addZakatReminder(); else if (it[f] === st.resBtn[2]) { st.tTitle = ar() ? "عن الزكاة" : TX("About zakat"); st.tHtml = aboutHtml(); st.tBack = "result"; st.fromAbout = true; show("text"); } }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(done) {
        ensureCss(); if (box) close();
        var sc = setting().cur;
        st = { kind: "cur", items: [], f: 0, v: {}, cur: CURS.some(function (c0) { return c0[0] === sc; }) ? sc : "EGP", done: done };
        loadNisab(); px = null; fetchPrices(function () { if (st && st.kind === "num" && st.hintEl && /^(gp|sp|pp)$/.test(curId())) st.hintEl.textContent = priceHint(curId()); });
        box = el("div", "zk-box apl-gbox"); var head = el("div", "zk-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "zk-body"); foot = el("div", "zk-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) { var t = ev.target, i = st.items.indexOf(t.closest ? (t.closest(".zk-row") || t.closest(".zk-btn")) : t); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show("cur");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.zakat = { open: open, close: close };
})(window);
