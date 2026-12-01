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
        { id: "subhan", ar: "سُبْحَانَ الله", en: "SUBHANALLAH", target: 33, mAr: "تنزيه لله عن كل نقص", mEn: "Glory to Allah", fadlAr: "أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "رواه مسلم 2137", fadlRefEn: "Sahih Muslim 2137" },
        { id: "hamd", ar: "الْحَمْدُ لِلَّه", en: "ALHAMDULILLAH", target: 33, mAr: "الثناء على الله والشكر له", mEn: "Praise and thanks to Allah", fadlAr: "أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "رواه مسلم 2137", fadlRefEn: "Sahih Muslim 2137" },
        { id: "akbar", ar: "اللَّهُ أَكْبَر", en: "ALLAHU AKBAR", target: 34, mAr: "الله أعظم من كل شيء", mEn: "Allah is the Greatest", fadlAr: "أحبُّ الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر.", fadlEn: "The most beloved words to Allah are four: Subhanallah, Alhamdulillah, La ilaha illallah, Allahu Akbar.", fadlRefAr: "رواه مسلم 2137", fadlRefEn: "Sahih Muslim 2137" },
        { id: "istighfar", ar: "أَسْتَغْفِرُ الله", en: "ASTAGHFIRULLAH", target: 100, mAr: "طلب مغفرة الله", mEn: "I seek Allah's forgiveness", fadlAr: "من لزم الاستغفار جعل الله له من كل همٍّ فرجاً، ومن كل ضيقٍ مخرجاً، ورزقه من حيث لا يحتسب.", fadlEn: "Whoever keeps to istighfar: Allah gives him relief from every worry, a way out of every hardship, and provision from where he does not expect.", fadlRefAr: "رواه أبو داود وابن ماجه", fadlRefEn: "Abu Dawud and Ibn Majah" },
        { id: "tahlil", ar: "لَا إِلَهَ إِلَّا الله", en: "LA ILAHA ILLALLAH", target: 100, mAr: "لا معبود بحق إلا الله", mEn: "There is no god but Allah", fadlAr: "أفضلُ الذكر قول: لا إله إلا الله.", fadlEn: "The best dhikr is: La ilaha illallah.", fadlRefAr: "رواه الترمذي وابن ماجه", fadlRefEn: "At-Tirmidhi and Ibn Majah" },
        { id: "subhanbih", ar: "سُبْحَانَ اللهِ وَبِحَمْدِه", en: "SUBHANALLAHI WA BIHAMDIH", target: 100, mAr: "تنزيه لله وحمده", mEn: "Glory be to Allah, and praise be to Him", fadlAr: "من قال سبحان الله وبحمده في يومٍ مائةَ مرّةٍ حُطَّتْ خطاياه ولو كانت مثل زبد البحر.", fadlEn: "Whoever says Subhanallahi wa bihamdih a hundred times in a day: his sins fall away even if they were like the foam of the sea.", fadlRefAr: "متفق عليه: البخاري 6405 ومسلم 2691", fadlRefEn: "Agreed upon: Al-Bukhari 6405 and Muslim 2691" },
        { id: "durood", ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", en: "ALLAHUMMA SALLI ALA MUHAMMAD", target: 100, mAr: "سؤال الله أن يصلّي على نبيه محمد", mEn: "O Allah, send blessings upon Muhammad", fadlAr: "من صلّى عليّ واحدةً صلّى الله عليه بها عشراً.", fadlEn: "Whoever sends one blessing upon me: Allah sends ten upon him.", fadlRefAr: "رواه مسلم 408", fadlRefEn: "Sahih Muslim 408" },
        { id: "lahawla", ar: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِالله", en: "LA HAWLA WA LA QUWWATA ILLA BILLAH", target: 100, mAr: "لا تحوّل ولا قوة إلا بالله", mEn: "There is no power or strength except through Allah", fadlAr: "لا حول ولا قوة إلا بالله كنزٌ من كنوز الجنة.", fadlEn: "La hawla wa la quwwata illa billah is a treasure of Paradise.", fadlRefAr: "متفق عليه", fadlRefEn: "Agreed upon" }
    ];
    var STYLES = ["wood", "turquoise", "amber"];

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

    function blank(ymd) { return { day: ymd, per: {}, dhikr: DHIKRS[0].id, style: STYLES[0] }; }

    /* Date-change rollover: today's counts reset, choices survive. */
    function rollover(st, ymd) {
        if (!st || typeof st !== "object") return blank(ymd);
        if (st.day !== ymd) { st.day = ymd; st.per = {}; }
        if (!st.per || typeof st.per !== "object") st.per = {};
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
        var disp = displayCount(st.per[d.id], d.target);
        return { display: disp, target: d.target, complete: complete(disp, d.target), diamonds: diamonds(disp, d.target), today: st.per[d.id] };
    }

    /* Reset today's count for one dhikr (yellow key / menu row). */
    function reset(st, id, ymd) {
        st = rollover(st, ymd);
        st.per[dhikr(id).id] = 0;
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
        tick: tick, reset: reset, grandTotal: grandTotal, load: load, save: save
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else if (global && global.APL) global.APL.tasbihEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
