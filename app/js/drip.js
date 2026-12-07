/* drip.js - the DRIP returns calculator window (lazy-loaded, opened from the "أخرى" menu).
   A faithful port of the Dividend Channel "DRIP Returns Calculator":
   symbol, start date, end date, an optional comparison (none / S&P 500 / Nasdaq 100 / Dow 30 / other),
   then the growth of the investment two ways - with dividends reinvested and with dividends taken in
   cash - each with its line chart and its full table (start/end price per share, starting and ending
   shares, dividends per share, total return, average annual total return, starting and ending
   investment, years). Adaptations (all flagged in About): the amount is an optional question with the
   site's fixed $10,000 as the default, market data comes from Yahoo Finance (the site's feed is
   proprietary), and the list offers QQQ in place of the defunct QQQQ (nothing is converted: a typed QQQQ finds no data and says so). Math lives in drip-engine.js.
   Same brown TV style, remote only; needs the internet for market data; nothing is saved. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var ar = function () { return String(APL.lang || "en").indexOf("ar") === 0; };
        function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }
    function grp(t) { var neg = t.charAt(0) === "-"; var a = neg ? t.slice(1) : t, o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return (neg ? "-" : "") + o; }
    function cur() { return st && st.cur && st.cur !== "USD" ? st.cur + " " : "$"; }
    function money(x, dec) {
        var v = isFinite(x) ? x : 0;
        var parts = (dec === 0 ? String(Math.round(v)) : v.toFixed(dec == null ? 2 : dec)).split(".");
        var ng = parts[0].charAt(0) === "-";
        return (ng ? "-" : "") + cur() + dg(grp(ng ? parts[0].slice(1) : parts[0])) + (parts[1] ? "." + dg(parts[1]) : "");
    }
    function pctv(x) { return dg((isFinite(x) ? x : 0).toFixed(2)) + "%"; }
    /* the launcher's own date form (see js/islamic.js gregorian().date and js/personal.js): day, month name, year,
       in the launcher's digits - not a US MM/DD/YYYY with padded zeros */
    function dateStr(t) { var d = new Date(t); return dg(d.getUTCDate()) + " " + LT(MONTHS[d.getUTCMonth()], 0, 1) + " " + dg(d.getUTCFullYear()); }
    var DAY = 86400000;
    var MONTHS = [["يناير", "January"], ["فبراير", "February"], ["مارس", "March"], ["أبريل", "April"], ["مايو", "May"], ["يونيو", "June"], ["يوليو", "July"], ["أغسطس", "August"], ["سبتمبر", "September"], ["أكتوبر", "October"], ["نوفمبر", "November"], ["ديسمبر", "December"]];
    var COMPARES = [
        ["none", "بلا مقارنة", "None", "رمزك فقط", "Your symbol only"],
        ["SPY", "S&P 500", "S&P 500", "صندوق SPY مؤشر السوق الأمريكي", "The SPY fund, the US market index"],
        ["QQQ", "Nasdaq 100", "Nasdaq 100", "صندوق QQQ مؤشر التقنية", "The QQQ fund, the tech index"],
        ["DIA", "Dow 30", "Dow 30", "صندوق DIA مؤشر داو جونز", "The DIA fund, the Dow Jones index"],
        ["other", "رمز آخر…", "Another symbol…", "اكتب أي رمز أمريكي للمقارنة", "Type any US symbol to compare"]
    ];
    var GUIDE = [
        ["ماذا تحسب هذه الحاسبة؟", "What does this calculator compute?",
            "تستثمر مبلغاً (الافتراضي 10,000 دولار مثل الموقع) في سهم واحد من تاريخ إلى تاريخ، وتعرض النتيجة بطريقتين:\n١. مع إعادة استثمار الأرباح (DRIP): كل توزيع نقدي يشتري أسهماً جديدة بسعر إغلاق يومه، فتنمو حصتك مع الوقت.\n٢. بدون إعادة الاستثمار: أسهمك ثابتة والتوزيعات تتراكم نقداً بلا عائد.\nوتعرض لكل طريقة: سعر السهم في البداية والنهاية، عدد الأسهم، التوزيعات للسهم الواحد، العائد الكلي، متوسط العائد السنوي، قيمة الاستثمار في البداية والنهاية، وعدد السنوات، مع رسم بياني لنمو الاستثمار. ويمكن إضافة رمز للمقارنة (S&P 500 أو Nasdaq 100 أو Dow 30 أو أي رمز آخر) في عمود وخط ثانٍ.",
            "It invests an amount (10,000 dollars by default, like the site) in one stock between two dates and shows the outcome two ways: 1) With dividends reinvested (DRIP): every cash dividend buys more shares at that day's close, so your holding compounds. 2) Without reinvestment: shares stay fixed and dividends pile up as cash earning nothing. Each view shows the start and end price per share, the share counts, the dividends per share, the total return, the average annual total return, the starting and ending investment and the years, with a growth line chart. A comparison symbol (S&P 500, Nasdaq 100, Dow 30 or any other) adds a second column and line."],
        ["كيف تجري الحسابات؟", "How the math works",
            "في البداية تُشترى الأسهم = المبلغ ÷ سعر أول يوم تداول في المدة. مع إعادة الاستثمار: عند كل توزيع، النقدية = الأسهم المملوكة × التوزيع للسهم، وتُشترى بها أسهم جديدة بسعر إغلاق ذلك اليوم (أو أول يوم تداول بعده). القيمة النهائية = الأسهم النهائية × سعر الإغلاق الأخير. بدون إعادة الاستثمار: القيمة النهائية = الأسهم الأولى × السعر الأخير + الأسهم الأولى × مجموع التوزيعات للسهم. العائد الكلي = (النهاية ÷ البداية - 1) × 100. متوسط العائد السنوي = (النهاية ÷ البداية)^(1 ÷ السنوات) - 1، والسنوات تُحسب بالأيام ÷ 365.25.",
            "At the start the shares bought = the amount / the first trading day's close. With reinvestment: at each dividend, the cash = shares held x the dividend per share, and new shares are bought at that day's close (or the first trading day after it). The ending value = the final shares x the last close. Without reinvestment: the ending value = the initial shares x the last close + the initial shares x the summed dividends per share. Total return = (end / start - 1) x 100. The average annual total return = (end / start)^(1 / years) - 1, with years counted as days / 365.25."],
        ["من أين تأتي البيانات؟", "Where does the data come from?",
            "أسعار الإغلاق اليومية (معدلة بالتجزئة) والتوزيعات النقدية للسهم تأتي من مصدر بيانات سوق عام ومجاني، لأن بيانات الموقع الأصلي خاصة به. لذلك قد تختلف الأرقام قليلاً عن الموقع (فروق تقريب أو مصدر بيانات). إن حجبت الشبكة الطلب المباشر يمر عبر وسيط قراءة عام ليجلب نفس البيانات، والوسيط يرى رمز السهم الذي كتبته فقط. الحاسبة تحتاج اتصالاً بالإنترنت لحظة الحساب فقط، ولا يُحفظ ولا يُرسل أي شيء عنك.",
            "Daily (split-adjusted) closing prices and per-share cash dividends come from a free public market-data source, because the original site's data feed is proprietary. Figures can differ slightly from the site (rounding or data-source differences). If the network blocks the direct request, it goes through a public reader relay for the same data, and that relay sees only the symbol you typed. The calculator needs the internet only while it computes; nothing about you is saved or sent."],
        ["ما حدود هذه الحاسبة؟", "What are its limits?",
            "لا تحسب ضرائب على التوزيعات ولا عمولات شراء، والتوزيعات المأخوذة نقداً لا تكسب أي عائد حتى نهاية المدة. الأسعار معدلة بتجزئة السهم فقط. النتائج تاريخية: الأداء السابق لا يضمن المستقبل. البيانات قد تحمل أخطاء مصدرها أحياناً، فراجع الأرقام المهمة من أكثر من مصدر.",
            "It counts no dividend taxes and no trading commissions, and dividends taken as cash earn no return until the end of the period. Prices are adjusted for splits only. Results are historical: past performance does not guarantee the future. Market data can carry source errors, so verify important figures with more than one source."],
        ["كيف أقرأ النتيجة؟", "How do I read the result?",
            "قارن «النهاية» في الطريقتين: الفرق هو أثر إعادة الاستثمار وحده. ومع رمز مقارنة ترى أداء سهمك بجانب السوق (SPY مثلاً) في نفس المدة. العائد الكلي يقيس المدة كلها، ومتوسط العائد السنوي يسهّل مقارنة مدد مختلفة.",
            "Compare the ending value in the two views: the difference is the effect of reinvestment alone. With a comparison symbol you see your stock next to the market (SPY for example) over the same period. The total return covers the whole span; the average annual return makes different spans comparable."]
    ];
    var DISC = ["إخلاء مسؤولية: هذه الحاسبة أداة تعليمية لعرض أثر إعادة استثمار التوزيعات تاريخياً، وليست توصية شراء أو بيع ولا استشارة استثمارية. الأرقام تقديرات من بيانات سوق قد تحمل أخطاء، والأداء السابق لا يضمن النتائج المستقبلية.",
        "Disclaimer: this calculator is an educational tool showing the historical effect of dividend reinvestment; it is not a recommendation to buy or sell and not investment advice. Figures are estimates from market data that can carry errors, and past performance does not guarantee future results."];
    var SRC = ["المصدر: حاسبة «DRIP Returns Calculator» على أحد مواقع الاستثمار (المدخلات والمخرجات والفكرة كما هي). اختلافات موثقة: بيانات السوق من مصدر عام بدل مزود الموقع الخاص، ومبلغ الاستثمار سؤال اختياري افتراضه 10,000 دولار (ثابت في الموقع)، ورمز Nasdaq 100 هو QQQ بدل QQQQ القديم الملغى، والرسم يُرسم داخل التطبيق.",
        "Source: the DRIP Returns Calculator on an investing website (inputs, outputs and concept as they are). Documented differences: market data comes from a public source instead of the site's proprietary feed, the investment amount is an optional question defaulting to the site's fixed $10,000, the Nasdaq 100 symbol is QQQ instead of the retired QQQQ, and the chart is drawn inside the app."];

    /* ---------- window chrome ---------- */
    var CSS = ".dr-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".dr-head{padding:28px 56px 8px}.dr-head h1{margin:0;font-size:46px;color:#d9a184}.dr-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".dr-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.dr-body h2{margin:6px 0 10px;font-size:34px}.dr-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".dr-btns{display:flex;margin-top:12px}.dr-btns>*+*{margin-inline-start:28px}.dr-btn{flex:1;text-align:center;padding:10px;border-radius:22px;background:rgba(255,255,255,.1);font-size:30px;border:4px solid transparent;box-sizing:border-box}" +
        ".dr-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".dr-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".dr-row small{display:block;font-size:22px;opacity:.7}.dr-ban{margin:6px 0;padding:10px 20px;font-size:24px}.dr-warn{color:#ffd9a8}.dr-list{height:100%;overflow:hidden}.dr-txt{overflow:hidden;font-size:30px;line-height:1.7}" +
        ".dr-out{display:flex;align-items:center;justify-content:space-between;padding:6px 20px;margin:4px 0;border-radius:14px;background:rgba(255,255,255,.06);font-size:26px}" +
        ".dr-out span{flex:1}.dr-out b{flex:none;min-width:210px;color:#d9a184;direction:ltr;unicode-bidi:isolate;text-align:end;font-weight:700}" +
        ".dr-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .dr-box{background:#241818}";
    var box, headT, headS, body, foot, handler, st;
    function ensureCss() { if (document.getElementById("dr-css")) return; var s = el("style"); s.id = "dr-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("dr-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function foot0(t) { foot.textContent = t; }
    function fillRest(elm, reserve) {
        body.appendChild(elm);
        var h = body.clientHeight - elm.offsetTop - (reserve == null ? 100 : reserve);
        if (h > 60) elm.style.height = h + "px";
    }
    function buttons(list) { var bar = el("div", "dr-btns"); list.forEach(function (t) { var b = el("div", "dr-btn", esc(t)); st.items.push(b); bar.appendChild(b); }); body.appendChild(bar); fitAboveBar(); }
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
            var bar = body.querySelector(".dr-btns"), h = body.clientHeight - t.offsetTop - (bar ? bar.offsetHeight + 14 : 100) - pad;
            if (h > 60) { var sh = snapLast(t, h); t.style.height = sh + "px"; t.style.marginBottom = (h - sh) + "px"; }
        }
        fit(); setTimeout(fit, 0);   /* again once the layout has settled: a redraw or a font swap can move the row */
    }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }

    /* ---------- the flow: symbol, start date, end date, compare, amount ---------- */
    function defaults() {
        var now = new Date();
        return {
            symbol: "",
            /* cgn-25: the TV's local date (UTC gave yesterday between 00:00 and 02:59 in Egypt) */
            sy: String(now.getFullYear() - 10), sm: "1", sd: "1",
            ey: String(now.getFullYear()), em: String(now.getMonth() + 1), ed: String(now.getDate()),
            compare: "none", other: "",
            amount: "10000"
        };
    }
    /* the ordered question ids; d* and m* render their own screen kinds */
    var FLOW = ["symbol", "sy", "sm", "sd", "ey", "em", "ed", "compare", "amount"];
    function qTitle(q) {
        var m = {
            symbol: ["رمز السهم", "The stock symbol"],
            sy: ["سنة البداية", "The start year"], sm: ["شهر البداية", "The start month"], sd: ["يوم البداية", "The start day"],
            ey: ["سنة النهاية", "The end year"], em: ["شهر النهاية", "The end month"], ed: ["يوم النهاية", "The end day"],
            compare: ["قارن مع", "Compare to"],
            amount: ["مبلغ الاستثمار ($)", "The investment amount ($)"]
        };
        return T(m[q][0], m[q][1]);
    }
    function qHint(q) {
        var m = {
            symbol: ["أحرف إنجليزية ونقطة وشرطة؛ مثلاً AAPL لآبل وBRK.B لبيركشاير", "English letters, dot, dash; e.g. AAPL for Apple, BRK.B for Berkshire"],
            sy: ["يفضل 10 سنوات على الأقل ليظهر أثر إعادة الاستثمار", "10 years or more shows the reinvestment effect best"],
            sm: ["شهر شراء الأسهم", "The month the shares are bought"], sd: ["يوم شراء الأسهم؛ إن لم يكن يوم تداول تُستخدم أقرب جلسة بعده", "The purchase day; if it is not a trading day the next session is used"],
            ey: ["سنة بيع الأسهم (عادة اليوم)", "The selling year (usually today)"], em: ["شهر بيع الأسهم", "The selling month"], ed: ["يوم بيع الأسهم؛ تُستخدم أقرب جلسة قبله", "The selling day; the nearest earlier session is used"],
            compare: ["يظهر في عمود وخط ثانٍ بجانب رمزك", "Shown in a second column and line beside yours"],
            amount: ["مثل الموقع: 10,000 دولار؛ التخطي يبقيها", "Like the site: 10,000 dollars; Skip keeps it"]
        };
        return T(m[q][0], m[q][1]);
    }

    /* ---------- symbol pad ---------- */
    var SPAD = ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-^").split("").concat(["<"]);
    var SCOLS = 8;
    function drawSymbol() {
        var other = st.q === "other";
        body.appendChild(el("h2", "", esc(other ? T("رمز المقارنة", "The comparison symbol") : dg(st.qi + 1) + "/" + dg(st.flow.length) + "  " + qTitle("symbol"))));
        st.disp = el("div", "dr-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center;min-height:60px;letter-spacing:4px"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:1160px;margin:0 auto";
        SPAD.forEach(function (k) { var b = el("div", "dr-btn", k === "<" ? "&#9003;" : k); b.style.cssText = "flex:0 0 130px;margin:4px;padding:4px;font-size:30px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "dr-btns"), nx = el("div", "dr-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(nx); body.appendChild(bar); st.items.push(nx);
        body.appendChild(el("div", "dr-ban", esc(other ? qHint("compare") : qHint("symbol"))));
        refreshSym();
        foot0(T("▲▼◀▶ للأحرف · OK لكتابتها · رجوع", "▲▼◀▶ to the letters · OK types · Back"));
    }
    function refreshSym() { st.disp.textContent = st.v[st.q === "other" ? "other" : "symbol"] || "—"; }
    function pressSym(k) {
        var key = st.q === "other" ? "other" : "symbol", v = st.v[key] || "";
        if (k === "<") v = v.slice(0, -1);
        else if (v.length < 12) v += k;
        st.v[key] = v; refreshSym();
    }

    /* ---------- numeric pad (years, days, amount) ---------- */
    var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<"];
    function drawNum() {
        var q = st.q;
        body.appendChild(el("h2", "", esc(dg(st.qi + 1) + "/" + dg(st.flow.length) + "  " + qTitle(q))));
        st.disp = el("div", "dr-ban", ""); st.disp.style.cssText = "font-size:44px;direction:ltr;text-align:center"; body.appendChild(st.disp);
        var pad = el("div", ""); pad.style.cssText = "display:flex;flex-wrap:wrap;direction:ltr;width:720px;margin:0 auto";
        PAD.forEach(function (k) { var b = el("div", "dr-btn", k === "<" ? "&#9003;" : k); b.style.cssText = "flex:0 0 220px;margin:4px;padding:4px;font-size:32px"; b.setAttribute("data-p", k); st.items.push(b); pad.appendChild(b); });
        body.appendChild(pad);
        var bar = el("div", "dr-btns"), sk = el("div", "dr-btn", esc(T("تخطي", "Skip"))), nx = el("div", "dr-btn", esc(T("متابعة", "Continue")));
        bar.appendChild(sk); bar.appendChild(nx); body.appendChild(bar); st.items.push(sk); st.items.push(nx);
        body.appendChild(el("div", "dr-ban", esc(qHint(q) + T(" التخطي يبقي القيمة المعروضة، والكتابة تستبدلها.", " Skip keeps the shown value; typing replaces it."))));
        st.f0 = 4; st.dirty = 0; refreshNum();
        foot0(T("أرقام الريموت أو الأزرار · ▲▼◀▶ · OK · رجوع · CH: تخطي", "Remote digits or buttons · ▲▼◀▶ · OK · Back · CH: Skip"));
    }
    function grpRaw(s) { var p = String(s).split("."); return grp(p[0]) + (p.length > 1 ? "." + p[1] : ""); }
    function refreshNum() { var v = st.v[st.q] || "0"; st.disp.textContent = dg(st.q === "amount" ? grpRaw(v) : v); }
    function pressNum(k) {
        var v = st.v[st.q] || "";
        if (!st.dirty && k !== "<") { v = ""; st.dirty = 1; }      /* first digit replaces the shown default */
        if (k === "<") { v = v.slice(0, -1); st.dirty = 1; }
        else if (k === ".") { if (st.q === "amount" && v.indexOf(".") < 0) v = (v || "0") + "."; }
        else if (v.replace(".", "").length < (st.q === "amount" ? 9 : 4)) v = (v === "0" ? "" : v) + k;
        st.v[st.q] = v; refreshNum();
    }

    /* ---------- month and compare pickers ---------- */
    function drawMonth() {
        body.appendChild(el("h2", "", esc(dg(st.qi + 1) + "/" + dg(st.flow.length) + "  " + qTitle(st.q))));
        var list = el("div", "dr-list"); fillRest(list, 80);
        MONTHS.forEach(function (m, i) {
            var r = el("div", "dr-row", "<div>" + esc(dg(i + 1) + " - " + T(m[0], m[1])) + "</div>"); r.setAttribute("data-i", String(i + 1)); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "dr-ban", esc(qHint(st.q) + T(" الافتراضي مظلل.", " The default is shaded."))));
        st.f0 = (+st.v[st.q] || 1) - 1;
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي", "▲▼ move · OK select · Back · CH: Skip"));
    }
    function drawCompare() {
        body.appendChild(el("h2", "", esc(dg(st.qi + 1) + "/" + dg(st.flow.length) + "  " + qTitle("compare"))));
        var list = el("div", "dr-list"); fillRest(list, 80);
        COMPARES.forEach(function (o) {
            var r = el("div", "dr-row", "<div>" + esc(T(o[1], o[2])) + "<small>" + esc(T(o[3], o[4])) + "</small></div>"); r.setAttribute("data-c", o[0]); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "dr-ban", esc(qHint("compare"))));
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع · CH: تخطي", "▲▼ move · OK select · Back · CH: Skip"));
    }

    /* ---------- loading / error ---------- */
    function drawLoading() {
        body.appendChild(el("h2", "", esc(T("جاري تحميل بيانات السوق…", "Fetching market data…"))));
        body.appendChild(el("div", "dr-ban", esc(T("نجلب أسعار الإغلاق اليومية والتوزيعات من الإنترنت. لحظات.", "Fetching daily closes and dividends from the internet. One moment."))));
        foot0(T("رجوع للإلغاء", "Back to cancel"));
    }
    function drawError() {
        body.appendChild(el("h2", "", esc(T("تعذر الحساب", "Could not compute"))));
        body.appendChild(el("div", "dr-ban dr-warn", esc(st.err || "")));
        buttons([T("إعادة المحاولة", "Retry"), T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["retry", "menu", "close"];
        foot0(T("◀▶ للأزرار · OK · رجوع", "◀▶ buttons · OK · Back"));
    }

    /* ---------- the result ---------- */
    function chartSvg(res, res2, which, syms) {
        var W = 1600, H = 300, PADL = 110, PADR = 24, PADT = 14, PADB = 40;
        var s1 = APL.dripEngine.sample(which === "reinv" ? res.series : res.seriesNo, 200);
        var s2 = res2 ? APL.dripEngine.sample(which === "reinv" ? res2.series : res2.seriesNo, 200) : null;
        var lo = Infinity, hi = -Infinity, i;
        [s1, s2].forEach(function (s) { if (s) s.forEach(function (p) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; }); });
        if (!(hi > lo)) { lo = 0; hi = 1; }
        function X(j, s) { return PADL + (W - PADL - PADR) * (j / (s.length - 1 || 1)); }
        function Y(v) { return PADT + (H - PADT - PADB) * (1 - (v - lo) / (hi - lo)); }
        function pts(s) { var o = []; for (i = 0; i < s.length; i++) o.push(X(i, s).toFixed(1) + "," + Y(s[i].v).toFixed(1)); return o.join(" "); }
        var h = '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto;display:block;direction:ltr" aria-hidden="true">';
        for (i = 0; i <= 3; i++) {
            var y = PADT + (H - PADT - PADB) * i / 3, v = hi - (hi - lo) * i / 3;
            h += '<line x1="' + PADL + '" y1="' + y + '" x2="' + (W - PADR) + '" y2="' + y + '" stroke="rgba(255,255,255,.14)" stroke-width="2"/>';
            h += '<text x="' + (PADL - 10) + '" y="' + (y + 8) + '" fill="rgba(255,255,255,.65)" font-size="24" text-anchor="end">' + cur() + dg(grp(String(Math.round(v)))) + "</text>";
        }
        h += '<text x="' + PADL + '" y="' + (H - 10) + '" fill="rgba(255,255,255,.65)" font-size="24">' + dateStr(res.startT) + "</text>";
        h += '<text x="' + (W - PADR) + '" y="' + (H - 10) + '" fill="rgba(255,255,255,.65)" font-size="24" text-anchor="end">' + dateStr(res.endT) + "</text>";
        h += '<polyline fill="none" stroke="#ffd36b" stroke-width="4" points="' + pts(s1) + '"/>';
        if (s2) h += '<polyline fill="none" stroke="#60a5fa" stroke-width="4" points="' + pts(s2) + '"/>';
        h += '<text x="' + (W - PADR - 8) + '" y="' + (PADT + 18) + '" fill="#ffd36b" font-size="26" text-anchor="end">' + esc(syms[0]) + "</text>";
        if (s2) h += '<text x="' + (W - PADR - 8) + '" y="' + (PADT + 48) + '" fill="#60a5fa" font-size="26" text-anchor="end">' + esc(syms[1]) + "</text>";
        return h + "</svg>";
    }
    function row(label, v1, v2) {
        return '<div class="dr-out"><span>' + esc(label) + "</span><b" + (v2 == null ? "" : ' style="color:#ffd36b"') + ">" + v1 + "</b>" + (v2 == null ? "" : '<i style="flex:none;width:28px"></i><b style="color:#60a5fa">' + v2 + "</b>") + "</div>";
    }
    function drawResult() {
        var r = st.res, r2 = st.res2, reinv = st.view !== "cash";
        var syms = [st.v.symbol]; if (r2) syms.push(st.cmpSymbol);
        body.appendChild(el("h2", "", esc(T("نمو ", "Growth of ") + money(r.amount) + (reinv ? T(" - مع إعادة استثمار الأرباح", " - With Dividends Reinvested") : T(" - بدون إعادة استثمار الأرباح", " - Without Dividends Reinvested")))));
        var chart = el("div", "", chartSvg(r, r2, reinv ? "reinv" : "cash", syms)); chart.style.cssText = "background:rgba(255,255,255,.05);border-radius:16px;padding:6px"; body.appendChild(chart);
        var wrap = el("div", "dr-txt");
        var h = "";
        h += row(T("الرمز", "Symbol"), esc(syms[0]), r2 ? esc(syms[1]) : null);
        h += row(T("تاريخ البداية", "Start date"), '<span style="direction:ltr;unicode-bidi:isolate">' + dateStr(r.startT) + "</span>", r2 ? '<span style="direction:ltr;unicode-bidi:isolate">' + dateStr(r2.startT) + "</span>" : null);
        h += row(T("تاريخ النهاية", "End date"), '<span style="direction:ltr;unicode-bidi:isolate">' + dateStr(r.endT) + "</span>", r2 ? '<span style="direction:ltr;unicode-bidi:isolate">' + dateStr(r2.endT) + "</span>" : null);
        h += row(T("سعر السهم في البداية", "Start price/share"), money(r.startPrice), r2 ? money(r2.startPrice) : null);
        h += row(T("سعر السهم في النهاية", "End price/share"), money(r.endPrice), r2 ? money(r2.endPrice) : null);
        if (reinv) {
            h += row(T("الأسهم في البداية", "Starting shares"), dg(r.startShares.toFixed(2)), r2 ? dg(r2.startShares.toFixed(2)) : null);
            h += row(T("الأسهم في النهاية", "Ending shares"), dg(r.endShares.toFixed(2)), r2 ? dg(r2.endShares.toFixed(2)) : null);
            h += row(T("التوزيعات المُعاد استثمارها للسهم", "Dividends reinvested/share"), money(r.divPerShare), r2 ? money(r2.divPerShare) : null);
        } else {
            h += row(T("التوزيعات المُحصّلة للسهم", "Dividends collected/share"), money(r.divPerShare), r2 ? money(r2.divPerShare) : null);
        }
        h += row(T("العائد الكلي", "Total return"), pctv(reinv ? r.trReinv : r.trNoReinv), r2 ? pctv(reinv ? r2.trReinv : r2.trNoReinv) : null);
        h += row(T("متوسط العائد السنوي الكلي", "Average annual total return"), pctv(reinv ? r.cagrReinv : r.cagrNoReinv), r2 ? pctv(reinv ? r2.cagrReinv : r2.cagrNoReinv) : null);
        h += row(T("الاستثمار في البداية", "Starting investment"), money(r.amount), r2 ? money(r2.amount) : null);
        h += row(T("الاستثمار في النهاية", "Ending investment"), money(reinv ? r.endReinv : r.endNoReinv), r2 ? money(reinv ? r2.endReinv : r2.endNoReinv) : null);
        h += row(T("السنوات", "Years"), dg(r.years.toFixed(2)), r2 ? dg(r2.years.toFixed(2)) : null);
        if (r2 && st.cur2 && st.cur2 !== (st.cur || "USD")) h += '<div class="dr-ban dr-warn">' + esc(T("عملة رمز المقارنة (" + st.cur2 + ") تختلف عن عملة رمزك (" + (st.cur || "USD") + ")، فالمبالغ في عمود المقارنة بعملتها هي وليست بعملة رمزك.", "The comparison symbol trades in " + st.cur2 + ", your symbol in " + (st.cur || "USD") + ": the comparison column's amounts are in its own currency, not yours.")) + "</div>";
        if (!r.divCount) h += '<div class="dr-ban dr-warn">' + esc(T("هذا الرمز لم يوزع أرباحاً في المدة، فالطريقتان متساويتان.", "This symbol paid no dividends in the period, so both views are equal.")) + "</div>";
        h += '<div class="dr-ban" style="font-size:21px;opacity:.7">' + esc(T("أرقام تاريخية إرشادية وليست توصية استثمارية؛ الافتراضات والمعادلات في الدليل.", "Historical guidance figures, not investment advice; assumptions and formulas are in the guide.")) + "</div>";
        wrap.innerHTML = h; st.txtEl = wrap; fillRest(wrap, 100); moreCue(wrap);
        buttons([reinv ? T("بدون إعادة الاستثمار", "Without reinvestment") : T("مع إعادة الاستثمار", "With reinvestment"), T("القائمة", "Menu"), T("إغلاق", "Close")]);
        st.resBtn = ["toggle", "menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function drawGuide() {
        body.appendChild(el("h2", "", esc(T("الدليل والأسئلة الشائعة", "Guide and FAQ"))));
        var list = el("div", "dr-list"); fillRest(list, 110);
        GUIDE.forEach(function (g, i) { var r = el("div", "dr-row", "<div>" + esc(T(g[0], g[1])) + "</div>"); r.setAttribute("data-g", String(i)); st.items.push(r); list.appendChild(r); });
        body.appendChild(el("div", "dr-ban dr-warn", esc(T(DISC[0], DISC[1]))));
        foot0(T("▲▼ للتنقل · OK للقراءة · رجوع", "▲▼ move · OK to read · Back"));
    }
    function drawText() {
        body.appendChild(el("h2", "", esc(st.tTitle)));
        var d = el("div", "dr-txt", esc(st.tBody).replace(/\n/g, "<br>")); st.txtEl = d; fillRest(d, 14); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function drawAbout() {
        var h = '<div class="dr-ban">' + esc(T("حاسبة عوائد إعادة استثمار التوزيعات (DRIP): تستثمر مبلغاً (افتراضياً 10,000 دولار مثل الموقع) في سهم أمريكي بين تاريخين، وتعرض نموه بطريقتين - بإعادة استثمار التوزيعات في أسهم جديدة، أو بتحصيلها نقداً - ولكل طريقة رسم بياني وجدول كامل: سعر السهم في البداية والنهاية، عدد الأسهم في البداية والنهاية، التوزيعات للسهم، العائد الكلي، متوسط العائد السنوي، الاستثمار في البداية والنهاية، وعدد السنوات. وتقارن اختيارياً مع S&P 500 أو Nasdaq 100 أو Dow 30 أو أي رمز آخر في عمود وخط ثانٍ. الأسئلة سؤالاً سؤالاً والتخطي يبقي الافتراضي، ولا يُحفظ ولا يُرسل أي شيء.", "A dividend-reinvestment (DRIP) returns calculator: it invests an amount (10,000 dollars by default, like the site) in a US stock between two dates and shows its growth two ways - reinvesting dividends into new shares, or collecting them as cash - each with a line chart and the full table: start and end price per share, starting and ending shares, dividends per share, total return, average annual total return, starting and ending investment, and the years. It optionally compares with the S&P 500, Nasdaq 100, Dow 30 or any other symbol in a second column and line. Questions come one per screen, Skip keeps the default, and nothing is saved or sent.")) + "</div>";
        h += '<div class="dr-ban">' + esc(T("ما ليس فيه: لا ضرائب ولا عمولات، والنقدية المُحصّلة بلا عائد، والبيانات تاريخية لا تتنبأ بالمستقبل.", "What it is not: no taxes and no commissions, collected cash earns no return, and the data is historical, not a forecast.")) + "</div>";
        h += '<div class="dr-ban dr-warn">' + esc(T(DISC[0], DISC[1])) + "</div>";
        h += '<div class="dr-ban" style="font-size:22px;opacity:.75">' + esc(T(SRC[0], SRC[1])) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن الحاسبة", "About the calculator"))));
        var d = el("div", "dr-txt", h); st.txtEl = d; fillRest(d, 100); moreCue(d);
        buttons([T("القائمة", "Menu"), T("إغلاق", "Close")]); st.resBtn = ["menu", "close"];
        foot0(T("▲▼ للتمرير · ◀▶ للأزرار · OK · رجوع", "▲▼ scroll · ◀▶ buttons · OK · Back"));
    }
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "dr-list"); fillRest(list, 14);
        [["start", "ابدأ الحساب", "Start the calculation", "الرمز وتاريخا البداية والنهاية والمقارنة والمبلغ", "The symbol, the start and end dates, the comparison and the amount"],
         ["guide", "الدليل والأسئلة الشائعة", "Guide and FAQ", "ماذا تحسب، كيف تجري الحسابات، مصدر البيانات وحدودها", "What it computes, the math, the data source and its limits"],
         ["about", "عن الحاسبة", "About the calculator", "المصدر وما ليس فيه", "The source and what it is not"]].forEach(function (t) {
            var r = el("div", "dr-row", "<div>" + esc(T(t[1], t[2])) + "<small>" + esc(T(t[3], t[4])) + "</small></div>"); r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r);
        });
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }

    /* ---------- fetching (injectable for tests: APL.dripFetch) ---------- */
    function xhrFetch(sym, cb) {
        var p1 = Math.floor((st.startT - 14 * DAY) / 1000), p2 = Math.floor((st.endT + DAY) / 1000);
        var url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?period1=" + p1 + "&period2=" + p2 + "&interval=1d&events=div";
        get(url, 20000, function (err, h) {
            if (!err) return cb(null, h);
            /* Yahoo's edge answers some clients (his TV among them) with 429 on the very first request, which the
               app reported as "no internet". Fall back to a public reader relay that fetches the same JSON. */
            get("https://r.jina.ai/" + url, 30000, cb);   /* v8.9.108 (review 13/53): the worst case was 20 s + 45 s on a loading screen; the relay gets 30 */
        });
    }
    var inflight = [], reqGen = 0;   /* cgn-25/M3: leaving the loading screen aborts the requests instead of waiting up to 130 s */
    function dropXhr(x) { var i = inflight.indexOf(x); if (i >= 0) inflight.splice(i, 1); }
    function abortFetches() {
        reqGen++;
        for (var i = 0; i < inflight.length; i++) { try { inflight[i].abort(); } catch (e) {} }
        inflight = [];
    }
    function get(url, timeout, cb) {
        var myGen = reqGen;
        function once(err, h) { if (myGen === reqGen) cb(err, h); }
        var x = new XMLHttpRequest();
        x.open("GET", url, true);
        x.timeout = timeout;
        x.onload = function () {
            dropXhr(x);
            if (x.status !== 200 || !x.responseText) return once("http");
            var j = APL.dripEngine.parsePayload(x.responseText);
            if (!j) return once("http");
            var h = APL.dripEngine.parseYahoo(j);
            once(h ? null : "nodata", h);
        };
        x.onerror = x.ontimeout = function () { dropXhr(x); once("http"); };
        inflight.push(x);
        try { x.send(); } catch (e) { dropXhr(x); once("http"); }
    }
    function errText(kind, sym) {
        if (kind === "nodata") return T("لا توجد بيانات للرمز «", "No market data for the symbol \"") + sym + T("». راجع كتابته (الرموز الأمريكية أحرف إنجليزية).", "\". Check its spelling (US symbols are English letters).");
        if (kind === "order") return T("لا توجد أيام تداول بين التاريخين؛ وسّع المدة أو عدّل التواريخ.", "No trading days between the two dates; widen the range or adjust the dates.");
        return T("تعذر الوصول لبيانات السوق. تحقق من اتصال التلفزيون بالإنترنت وحاول مرة أخرى؛ وقد تكون خدمة البيانات متوقفة أو تغيّرت مؤقتاً.", "Could not reach the market data. Check the TV's internet connection and try again; the data service may also be down or changed for now.");
    }
    function fetchSym(sym, cb) {
        var fetch = global.APL.dripFetch || xhrFetch;
        fetch(sym, function (err, h) {
            if (err === "nodata" && sym.indexOf(".") >= 0) return fetch(sym.replace(/\./g, "-"), cb);   /* Yahoo spells class shares BRK-B, not BRK.B */
            cb(err, h);
        });
    }
    function startFetch() {
        show("loading");
        var req = st.req = (st.req || 0) + 1;                /* stale responses lose */
        var sym = st.v.symbol;
        fetchSym(sym, function (err, h) {
            if (!st || st.kind !== "loading" || req !== st.req) return;   /* cancelled, closed or superseded */
            if (err) { st.err = errText(err, sym); show("error"); return; }
            st.res = APL.dripEngine.simulate(h, st.startT, st.endT, +st.v.amount || 10000);
            if (!st.res.ok) { st.err = errText(st.res.reason === "nodata" ? "nodata" : "order", sym); show("error"); return; }
            st.cur = (h.currency || "USD").toUpperCase();
            if (st.v.compare === "other" && !/^[A-Za-z0-9.^=-]{1,12}$/.test(st.v.other || "")) st.v.compare = "none";   // an empty or odd comparison symbol is not fetched
            if (st.v.compare === "none") { st.res2 = null; st.view = "reinv"; show("result"); return; }
            var csym = st.cmpSymbol = st.v.compare === "other" ? st.v.other : st.v.compare;
            fetchSym(csym, function (err2, h2) {
                if (!st || st.kind !== "loading" || req !== st.req) return;
                if (err2) { st.err = errText(err2, csym); show("error"); return; }
                var r2 = APL.dripEngine.simulate(h2, st.startT, st.endT, +st.v.amount || 10000);
                if (!r2.ok) { st.err = errText(r2.reason === "nodata" ? "nodata" : "order", csym); show("error"); return; }
                st.cur2 = (h2.currency || "USD").toUpperCase();
                st.res2 = r2; st.view = "reinv"; show("result");
            });
        });
    }

    /* ---------- navigation ---------- */
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        st.kind = kind; st.items = []; st.txtEl = null; st.f0 = 0; body.innerHTML = "";
        headT.textContent = T("حاسبة إعادة استثمار الأرباح", "DRIP Returns Calculator");
        headS.textContent = T("نمو استثمار مع أو بدون إعادة استثمار التوزيعات · يحتاج إنترنت ولا يُحفظ شيء", "Growth with or without reinvested dividends · online, nothing saved");
        if (kind === "menu") drawMenu(); else if (kind === "symbol") drawSymbol(); else if (kind === "num") drawNum();
        else if (kind === "month") drawMonth(); else if (kind === "compare") drawCompare();
        else if (kind === "loading") drawLoading(); else if (kind === "error") drawError();
        else if (kind === "result") drawResult();
        else if (kind === "guide") drawGuide(); else if (kind === "text") drawText(); else if (kind === "about") drawAbout();
        setFocus(f0 !== undefined ? f0 : (st.f0 || 0));
    }
    function kindOf(q) { return q === "symbol" || q === "other" ? "symbol" : (q === "sm" || q === "em") ? "month" : q === "compare" ? "compare" : "num"; }
    function advance() {
        if (st.q === "other") { st.qi = st.flow.length - 1; st.q = st.flow[st.qi]; show("num"); return; }   /* the other-symbol pad leads to the amount question */
        st.qi++;
        if (st.qi >= st.flow.length) { finish(); return; }
        st.q = st.flow[st.qi];
        show(kindOf(st.q));
    }
    function finish() {
        var v = st.v;
        var sy = Math.min(Math.max(parseInt(v.sy, 10) || 0, 1920), 2100), ey = Math.min(Math.max(parseInt(v.ey, 10) || 0, 1920), 2100);
        var sm = Math.min(Math.max(parseInt(v.sm, 10) || 1, 1), 12), em = Math.min(Math.max(parseInt(v.em, 10) || 1, 1), 12);
        var sd = Math.min(Math.max(parseInt(v.sd, 10) || 1, 1), 31), ed = Math.min(Math.max(parseInt(v.ed, 10) || 1, 1), 31);
        sd = Math.min(sd, new Date(Date.UTC(sy, sm, 0)).getUTCDate());          /* no Feb 31 rolling into March */
        ed = Math.min(ed, new Date(Date.UTC(ey, em, 0)).getUTCDate());
        st.startT = Date.UTC(sy, sm - 1, sd); st.endT = Date.UTC(ey, em - 1, ed);
        if (!(st.endT > st.startT)) { st.err = T("تاريخ النهاية يجب أن يكون بعد تاريخ البداية.", "The end date must be after the start date."); show("error"); return; }
        if (!(+v.amount > 0)) v.amount = "10000";
        startFetch();
    }
    function back() {
        var kind = st.kind;
        if (kind === "menu") { close(); return; }
        if (kind === "loading") { abortFetches(); show("menu"); return; }
        if (kind === "result" || kind === "error") { show("menu"); return; }
        if (kind === "text") { show("guide"); return; }
        if (kind === "guide" || kind === "about") { show("menu"); return; }
        if (st.q === "other") { st.q = "compare"; show("compare"); return; }   /* the extra pad returns to the compare screen */
        if (st.qi > 0) {
            st.qi--;
            st.q = st.flow[st.qi];
            show(kindOf(st.q));
        } else show("menu");
    }
    function startFlow() {
        st.v = defaults(); st.flow = FLOW.slice(); st.qi = 0; st.q = "symbol"; st.res = null; st.res2 = null;
        show("symbol");
    }
    function onKey(e) {
        /* cgn-25/M4: while an alert or a context menu is open it owns the keys; swallowing them here made it deaf */
        if ((APL.alert && APL.alert.isOpen && APL.alert.isOpen()) || (APL.contextMenu && APL.contextMenu.isOpen && APL.contextMenu.isOpen())) return;
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var _now = Date.now();
        if (e.repeat && !(c >= 48 && c <= 57) && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { back(); return; }
        if (c === 427 || c === 428) {                            /* CH Up/Down = Skip: keep the shown default */
            if (kind === "num" || kind === "month" || kind === "compare") { if (kind === "compare") st.v.compare = st.v.compare || "none"; advance(); }
            return;
        }
        if (kind === "menu" || kind === "guide") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var r = it[f];
                if (kind === "menu") { var t = r.getAttribute("data-t"); if (t === "start") startFlow(); else show(t); }
                else { var g = GUIDE[+r.getAttribute("data-g")]; st.tTitle = T(g[0], g[1]); st.tBody = T(g[2], g[3]); show("text"); }
            }
        } else if (kind === "symbol") {
            var nb = it.length - 1;                              /* last is Continue */
            if (c === K.DOWN) setFocus(f + SCOLS > nb ? nb : f + SCOLS);
            else if (c === K.UP) setFocus(f - SCOLS < 0 ? f : f - SCOLS);
            else if (c === K.LEFT || c === K.RIGHT) setFocus(f + (c === K.RIGHT ? 1 : -1));
            else if (c === K.ENTER) {
                if (f >= nb) { if ((st.v[st.q === "other" ? "other" : "symbol"] || "").length) advance(); }
                else pressSym(SPAD[f]);
            }
        } else if (kind === "num") {
            var d = (c >= 48 && c <= 57) ? c - 48 : ((c >= 96 && c <= 105) ? c - 96 : -1);
            if (d >= 0) pressNum(String(d));
            else if ((c === 190 || c === 110 || c === 46) && st.q === "amount") pressNum(".");
            else if (c === K.LEFT || c === K.RIGHT) { var rtlBar = ar() && f >= 12; setFocus(f + ((c === K.RIGHT) !== rtlBar ? 1 : -1)); }
            else if (c === K.DOWN) setFocus(f < 9 ? f + 3 : (f < 12 ? 12 : f)); else if (c === K.UP) setFocus(f < 3 ? f : (f < 12 ? f - 3 : 9));
            else if (c === K.ENTER) { if (f < 12) pressNum(PAD[f]); else advance(); }
        } else if (kind === "month") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { st.v[st.q] = it[f].getAttribute("data-i"); advance(); }
        } else if (kind === "compare") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) {
                var cv = it[f].getAttribute("data-c");
                st.v.compare = cv;
                if (cv === "other") { st.q = "other"; st.v.other = ""; show("symbol"); }
                else advance();
            }
        } else if (kind === "result" || kind === "error" || kind === "about") {
            if (kind === "result" && st.resBtn) {
                if (c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
                if (c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
            } else if (kind === "about" && st.resBtn) {
                if (c === K.DOWN && st.txtEl && st.txtEl.scrollTop + st.txtEl.clientHeight < st.txtEl.scrollHeight - 1) { st.txtEl.scrollTop += 140; return; }
                if (c === K.UP && st.txtEl && st.txtEl.scrollTop > 0) { st.txtEl.scrollTop -= 140; return; }
            }
            if (c === K.DOWN || (c === K.RIGHT && !ar()) || (c === K.LEFT && ar())) setFocus(f + 1);
            else if (c === K.UP || (c === K.LEFT && !ar()) || (c === K.RIGHT && ar())) setFocus(f - 1);
            else if (c === K.ENTER) {
                var act = st.resBtn[f];
                if (act === "menu") show("menu");
                else if (act === "close") close();
                else if (act === "retry") startFetch();
                else if (act === "toggle") { st.view = st.view === "cash" ? "reinv" : "cash"; show("result"); }
            }
        } else if (kind === "text") {
            if (c === K.DOWN) st.txtEl.scrollTop += 140; else if (c === K.UP) st.txtEl.scrollTop -= 140;
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(done) {
        ensureCss(); if (box) close();
        st = { kind: "menu", items: [], f: 0, v: {}, done: done };
        box = el("div", "dr-box apl-gbox"); var head = el("div", "dr-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "dr-body"); foot = el("div", "dr-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        try { global.addEventListener("tizenhwkey", hwBack, true); } catch (e) {}
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".dr-row") || t.closest(".dr-btn")) : t, i = st.items.indexOf(host); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show("menu");
    }
    function hwBack(e) { if (!box || !st) return; if (e && e.keyName === "back") { if (e.preventDefault) e.preventDefault(); back(); } }
    function close() {
        if (!box) return;
        abortFetches();
        try { global.removeEventListener("tizenhwkey", hwBack, true); } catch (e) {}
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.drip = { open: open, close: close,
        /* CH = Skip on the number/month/compare steps; the global "CH opens Settings" hotkey yields in those kinds */
        usesChannelKeys: function () { return !!(box && st && (st.kind === "num" || st.kind === "month" || st.kind === "compare")); } };
})(window);
