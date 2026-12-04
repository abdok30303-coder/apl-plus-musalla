/* tasbih-engine.js — the digital tasbih's counting brain (his request, Telegram 45112252, with a reference
   video: vertical bead string, dhikr + transliteration, big count "29 OF 33", three diamond round markers,
   a tassel at the end of a round, and a "100 A HUNDRED TODAY" completion state).

   Model: every dhikr has a round target (33/34/100). The store keeps TODAY's total per dhikr; the number on
   screen is the position inside the current round: total 0 -> 0, then ((today-1) % target) + 1. Pressing the
   bead past the target simply starts the next round and today keeps growing. The three diamonds fill at 33,
   66 and 100 of the current round, exactly like the reference frames (29/33 all hollow, 66/100 two filled,
   99/100 two filled + one hollow, 100/100 all filled). Counts reset on date change; the chosen dhikr and the
   bead style survive. Nothing leaves the device.

   Environment-agnostic: attaches to APL.tasbihEngine on the TV, module.exports under node. */
(function (global) {
    "use strict";
    var KEY = "apl.sibha.v1"; /* NOT apl.tasbih.v1: the adhkar reader counter owns that key */

    /* id, Arabic calligraphy line, transliteration, round target. Defaults: first dhikr, first style. */
    var DHIKRS = [
        { id: "subhan", ar: "سُبْحَانَ الله", en: "SUBHANALLAH", target: 33, mAr: "تنزيه لله عن كل نقص", mEn: "Glory to Allah", fadlAr: "في كل تسبيحةٍ صدقة. وسبحان الله والحمد لله تملآن ما بين السماوات والأرض. أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "Every Subhanallah is a charity. Subhanallah and Alhamdulillah fill what is between the heavens and the earth. The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "صحيح مسلم 1006 و223 و2137", fadlRefEn: "Sahih Muslim 1006, 223 and 2137 (all Sahih)", xAr: "«تملآن ما بين السماء والأرض»: عِظَم ثوابهما، لاشتمالهما على تنزيه الله عن كل نقص وإثبات الكمال له. وكل تسبيحة صدقة منك على نفسك، يثبت بها الأجر كما يثبت بالمال (مقال «شرح حديث الطهور شطر الإيمان» في الألوكة، وشرح الأربعين لعبد الكريم الخضير).", xEn: "\u00abFill what is between the heavens and the earth\u00bb means the greatness of their reward, since they hold glorifying Allah above every deficiency and affirming His perfection. And every tasbih is a charity from you to yourself, earning reward as spending money does (the Alukah article on the hadith \u00abPurity is half of faith\u00bb, and Abdul Karim al-Khudair's commentary on the Forty Hadith)." },
        { id: "hamd", ar: "الْحَمْدُ لِلَّه", en: "ALHAMDULILLAH", target: 33, mAr: "الثناء على الله والشكر له", mEn: "Praise and thanks to Allah", fadlAr: "الحمد لله تملأ الميزان، وفي كل تحميدةٍ صدقة، وأفضل الدعاء الحمد لله. أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "Alhamdulillah fills the scale; every Alhamdulillah is a charity; and the best supplication is Alhamdulillah. The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "صحيح مسلم 223 و1006 و2137، وجامع الترمذي 3383 (حسن)", fadlRefEn: "Sahih Muslim 223, 1006 and 2137; Jami' at-Tirmidhi 3383 (Hasan)", xAr: "«تملأ الميزان»: يثقل بها ميزان الحسنات يوم القيامة لعظمها عند الله، فهي وصف له بالكمالات. وكل تحميدة صدقة منك على نفسك (الألوكة، وشرح الأربعين لعبد الكريم الخضير). «أفضل الدعاء الحمد لله» رواه الترمذي وقال: حسن غريب.", xEn: "\u00abFills the scale\u00bb: it weighs down the scale of good deeds on the Day of Resurrection because it is great with Allah, describing Him with every perfection. Every tahmid is a charity from you to yourself (Alukah; Abdul Karim al-Khudair on the Forty Hadith). \u00abThe best supplication is Alhamdulillah\u00bb is in At-Tirmidhi, who said Hasan Gharib." },
        { id: "akbar", ar: "اللَّهُ أَكْبَر", en: "ALLAHU AKBAR", target: 34, mAr: "الله أعظم من كل شيء", mEn: "Allah is the Greatest", fadlAr: "في كل تكبيرةٍ صدقة. أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "Every Allahu Akbar is a charity. The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "صحيح مسلم 1006 و2137", fadlRefEn: "Sahih Muslim 1006 and 2137 (both Sahih)", xAr: "كل تكبيرة صدقة منك على نفسك، تؤجر عليها كما يؤجر المتصدق بماله، وبلا كلفة عليك (شرح الأربعين لعبد الكريم الخضير).", xEn: "Every takbir is a charity from you to yourself, rewarded as the one who gives money is rewarded, and it costs you nothing (Abdul Karim al-Khudair on the Forty Hadith)." },
        { id: "istighfar", ar: "أَسْتَغْفِرُ الله", en: "ASTAGHFIRULLAH", target: 100, mAr: "طلب مغفرة الله", mEn: "I seek Allah's forgiveness", fadlAr: "قال النبي صلى الله عليه وسلم: والله إني لأستغفر الله وأتوب إليه في اليوم أكثر من سبعين مرة. وقال تعالى على لسان نوح: استغفروا ربكم إنه كان غفاراً، يرسل السماء عليكم مدراراً، ويمددكم بأموال وبنين.", fadlEn: "The Prophet (peace be upon him) said: By Allah, I ask Allah's forgiveness and repent to Him more than seventy times a day. And Allah says on the tongue of Nuh: Ask forgiveness of your Lord, He is ever Forgiving; He will send rain upon you in abundance and give you wealth and children.", fadlRefAr: "صحيح البخاري 6307، ونوح 10-12", fadlRefEn: "Sahih al-Bukhari 6307; Qur'an 71:10-12", xAr: "إذا كان النبي صلى الله عليه وسلم يستغفر في اليوم أكثر من سبعين مرة، فنحن أحوج. قال ابن حجر: ظاهره أنه يطلب المغفرة ويعزم على التوبة (فتح الباري).", xEn: "If the Prophet (peace be upon him) asked forgiveness more than seventy times a day, we need it even more. Ibn Hajar said: it appears he asks forgiveness and resolves to repent (Fath al-Bari)." },
        { id: "tahlil", ar: "لَا إِلَهَ إِلَّا الله", en: "LA ILAHA ILLALLAH", target: 100, mAr: "لا معبود بحق إلا الله", mEn: "There is no god but Allah", fadlAr: "أفضلُ الذكر لا إله إلا الله، وأفضلُ الدعاء الحمد لله.", fadlEn: "The best dhikr is La ilaha illallah, and the best supplication is Alhamdulillah.", fadlRefAr: "جامع الترمذي 3383، وسنن ابن ماجه 3800 (حسن)", fadlRefEn: "Jami' at-Tirmidhi 3383 and Sunan Ibn Majah 3800 (Hasan)", xAr: "هي أفضل الذكر لأنها كلمة التوحيد، والتوحيد لا يماثله شيء (تحفة الأحوذي للمباركفوري). قال الترمذي: حسن غريب.", xEn: "It is the best dhikr because it is the word of tawhid, and nothing equals tawhid (Tuhfat al-Ahwadhi by al-Mubarakfuri). At-Tirmidhi said: Hasan Gharib." },
        { id: "subhanbih", ar: "سُبْحَانَ اللهِ وَبِحَمْدِه", en: "SUBHANALLAHI WA BIHAMDIH", target: 100, mAr: "تنزيه لله وحمده", mEn: "Glory be to Allah, and praise be to Him", fadlAr: "من قال سبحان الله وبحمده في يومٍ مائةَ مرّةٍ حُطَّتْ خطاياه ولو كانت مثل زبد البحر. وكلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن: سبحان الله وبحمده، سبحان الله العظيم.", fadlEn: "Whoever says Subhanallahi wa bihamdih a hundred times in a day: his sins fall away even if they were like the foam of the sea. Two words light on the tongue, heavy in the scale, dear to the Most Merciful: Subhanallahi wa bihamdih, Subhanallahil-Azim.", fadlRefAr: "صحيح البخاري 6405 و6406، وصحيح مسلم 2691", fadlRefEn: "Sahih al-Bukhari 6405 and 6406; Sahih Muslim 2691 (all Sahih)", xAr: "«خفيفتان على اللسان ثقيلتان في الميزان»: عمل قليل وثواب كثير، وذُكر «الرحمن» لسعة رحمته التي تجازي القليل بالجزيل (ابن حجر، فتح الباري). والمغفور بهذا الصغائر دون الكبائر عند ابن باز (binbaz.org.sa).", xEn: "\u00abLight on the tongue, heavy in the scale\u00bb: little effort, much reward, and \u00abAr-Rahman\u00bb is named for His wide mercy that repays a little with a lot (Ibn Hajar, Fath al-Bari). What is forgiven by this is the minor sins, not the major ones, according to Ibn Baz (binbaz.org.sa)." },
        { id: "durood", ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", en: "ALLAHUMMA SALLI ALA MUHAMMAD", target: 100, mAr: "سؤال الله أن يصلّي على نبيه محمد", mEn: "O Allah, send blessings upon Muhammad", fadlAr: "من صلّى عليّ واحدةً صلّى الله عليه بها عشراً.", fadlEn: "Whoever sends one blessing upon me: Allah sends ten upon him.", fadlRefAr: "رواه مسلم 408", fadlRefEn: "Sahih Muslim 408", xAr: "أي أعطاه الله بالصلاة الواحدة عشراً من الرحمة (تحفة الأحوذي، في فتوى إسلام ويب 128920). وصلاتك عليه أن تسأل الله له مزيداً من الرحمة والثناء.", xEn: "Allah gives him ten mercies for that one blessing (Tuhfat al-Ahwadhi, in Islamweb fatwa 128920). Your blessing upon him means asking Allah to grant him more mercy and honor." },
        { id: "lahawla", ar: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِالله", en: "LA HAWLA WA LA QUWWATA ILLA BILLAH", target: 100, mAr: "لا تحوّل ولا قوة إلا بالله", mEn: "There is no power or strength except through Allah", fadlAr: "قال النبي صلى الله عليه وسلم: لا حول ولا قوة إلا بالله كنزٌ من كنوز الجنة.", fadlEn: "The Prophet (peace be upon him) said: La hawla wa la quwwata illa billah is a treasure from the treasures of Paradise.", fadlRefAr: "صحيح البخاري 6384، وصحيح مسلم 2704", fadlRefEn: "Sahih al-Bukhari 6384; Sahih Muslim 2704 (both Sahih)", xAr: "«كنز»: أجرها مدّخر لقائلها كما يُدّخر الكنز (السندي، في فتوى إسلام ويب 253147). ومعناها: لا حركة ولا استطاعة إلا بمشيئة الله وقدرته، فهي تسليم وتفويض إليه (إسلام ويب، وإسلام سؤال وجواب 292339).", xEn: "\u00abTreasure\u00bb: its reward is stored up for the one who says it as a treasure is stored (as-Sindi, in Islamweb fatwa 253147). It means: no movement and no ability except by Allah's will and power, so it is surrender and entrusting to Him (Islamweb; IslamQA 292339)." }
    ];
    var STYLES = ["wood", "turquoise", "amber", "ruby"];

    /* The window's active list (his 45787934: the tasbih shows the morning or evening adhkar by
       time, then the short dhikrs). tasbih.js builds it and sets it here; without a set list the
       engine works on the eight short dhikrs alone (tests, harness without adhkar data). */
    var ACTIVE = DHIKRS;
    function setList(list) { ACTIVE = (list && list.length) ? list : DHIKRS; }
    function list() { return ACTIVE; }

    function dhikr(id) {
        for (var i = 0; i < ACTIVE.length; i++) if (ACTIVE[i].id === id) return ACTIVE[i];
        return ACTIVE[0];
    }
    /* When a round finishes the tasbih moves to the next dhikr by itself, wrapping at the end
       (his 45506230: "when a dhikr finishes, it switches to the next dhikr automatically"). */
    function nextDhikr(id) {
        for (var i = 0; i < ACTIVE.length; i++) if (ACTIVE[i].id === id) return ACTIVE[(i + 1) % ACTIVE.length].id;
        return ACTIVE[0].id;
    }
    function style(s) { return STYLES.indexOf(s) >= 0 ? s : STYLES[0]; }

    function blank(ymd) { return { day: ymd, per: {}, days: {}, dhikr: DHIKRS[0].id, style: STYLES[0] }; }

    /* v8.9.108 (audit B50): the seven-day strip needs yesterday, so each day's totals are kept in st.days.
       Only the last DAYS_KEEP days are kept: this is a small strip on the adhkar page, not a history log. */
    var DAYS_KEEP = 8;
    function dayNum(d) { var p = String(d || "").split("-"); return p.length === 3 ? (+p[0]) * 10000 + (+p[1]) * 100 + (+p[2]) : 0; }
    function copyPer(per) { var o = {}, k; if (!per || typeof per !== "object") return o; for (k in per) if (per.hasOwnProperty(k)) { var n = +per[k]; if (isFinite(n) && n > 0) o[k] = Math.floor(n); } return o; }
    function perTotal(per) { var t = 0, k; for (k in per) if (per.hasOwnProperty(k)) t += (+per[k] || 0); return t; }
    function pruneDays(days, ymd) {
        var k, floor = dayNum(ymd) - DAYS_KEEP;
        for (k in days) if (days.hasOwnProperty(k) && (!/^\d{4}-\d{2}-\d{2}$/.test(k) || dayNum(k) < floor)) delete days[k];
    }
    /* the last n days, oldest first, as { date, total, isToday } — what the strip draws */
    function lastDays(st, n, ymd) {
        n = Math.max(1, Math.min(31, Math.floor(n || 7)));
        var out = [], days = (st && st.days) || {}, i, d;
        for (i = n - 1; i >= 0; i--) {
            d = new Date(+String(ymd).slice(0, 4), +String(ymd).slice(5, 7) - 1, +String(ymd).slice(8, 10) - i);
            var key = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
            out.push({ date: key, total: key === ymd ? perTotal(st && st.per) : perTotal(days[key]), isToday: key === ymd });
        }
        return out;
    }

    /* Date-change rollover: today's counts reset, choices survive, and the day that ended is kept for the strip. */
    function rollover(st, ymd) {
        if (!st || typeof st !== "object") return blank(ymd);
        if (!st.days || typeof st.days !== "object" || Array.isArray(st.days)) st.days = {};
        if (st.day !== ymd) {
            if (st.per && typeof st.per === "object") { var t = perTotal(st.per); if (t > 0) st.days[st.day] = copyPer(st.per); }
            st.day = ymd; st.per = {};
        }
        if (!st.per || typeof st.per !== "object") st.per = {};
        st.days[st.day] = copyPer(st.per);
        pruneDays(st.days, ymd);
        st.dhikr = dhikr(st.dhikr).id;
        st.style = style(st.style);
        return st;
    }

    function todayOf(st, id) { var n = st.per[id]; return (typeof n === "number" && isFinite(n) && n > 0) ? Math.floor(n) : 0; }

    /* The number on screen: position inside the current round. */
    function displayCount(today, target) { return today <= 0 ? 0 : ((today - 1) % target) + 1; }

    /* The three round diamonds of the reference: they fill at 33, 66 and 100 of a hundred-round.
       Short adhkar rounds (x1, x3, x7...) fill them in proportional thirds instead (his 45787934
       brought those rounds into the tasbih). */
    function diamonds(display, target) {
        if (target == null || target >= 33) return [display >= 33, display >= 66, display >= 100];
        return [display >= Math.ceil(target / 3), display >= Math.ceil(2 * target / 3), display >= target];
    }

    function complete(display, target) { return target > 0 && display === target; }

    /* One press of the bead: today's total grows by one; the round position wraps past the target. */
    function tick(st, id, ymd) {
        st = rollover(st, ymd);
        var d = dhikr(id);
        st.dhikr = d.id;
        st.per[d.id] = todayOf(st, d.id) + 1;
        st.days[st.day] = copyPer(st.per);   /* the strip's today follows every press */
        var disp = displayCount(st.per[d.id], d.target);
        return { display: disp, target: d.target, complete: complete(disp, d.target), diamonds: diamonds(disp, d.target), today: st.per[d.id] };
    }

    /* Reset today's count for one dhikr (yellow key / menu row). */
    function reset(st, id, ymd) {
        st = rollover(st, ymd);
        st.per[dhikr(id).id] = 0;
        st.days[st.day] = copyPer(st.per);
        return st;
    }

    function grandTotal(st) {
        var t = 0, k;
        for (k in st.per) if (st.per.hasOwnProperty(k)) t += todayOf(st, k);
        return t;
    }

    /* Corrupt-safe load/save, same contract as the qada store: a damaged record is quarantined
       to KEY.bad.<ts> when storage allows, never silently deleted. */
    function load(store, ymd) {
        var raw = null;
        try { raw = store.getItem(KEY); } catch (e) { return blank(ymd); }
        if (raw === null || raw === undefined) return blank(ymd);
        var st = null;
        try { st = JSON.parse(raw); } catch (e) { st = null; }
        if (!st || typeof st !== "object") {
            try { store.setItem(KEY + ".bad." + Date.now(), raw); } catch (e2) {}
            try { store.removeItem(KEY); } catch (e3) {}
            return blank(ymd);
        }
        return rollover(st, ymd);
    }
    function save(store, st) {
        try {
            var s = JSON.stringify(st);
            store.setItem(KEY, s);
            return store.getItem(KEY) === s;
        } catch (e) { return false; }
    }

    var api = {
        KEY: KEY, DHIKRS: DHIKRS, STYLES: STYLES,
        setList: setList, list: list,
        dhikr: dhikr, nextDhikr: nextDhikr, style: style, blank: blank, rollover: rollover,
        todayOf: todayOf, displayCount: displayCount, diamonds: diamonds, complete: complete,
        tick: tick, reset: reset, grandTotal: grandTotal, load: load, save: save,
        lastDays: lastDays, DAYS_KEEP: DAYS_KEEP, perTotal: perTotal
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else if (global && global.APL) global.APL.tasbihEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
