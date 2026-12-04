/* ============================================================
   bank.js — «بنك الحظ»: the Egyptian board game, two players,
   built to the design spec (1920×1080, RTL, gold on navy).

   Screens: the start screen (two names, two colours, an Arabic
   keyboard driven by the remote), then the board: 28 cells,
   a top bar with both balances, and one centre panel holding
   the dice and the event card. Nothing here animates: the
   pieces hop by moving left/top, the focus is a border and a
   colour, and the only blur is the centre panel.
   ============================================================ */
(function (global) {
    var APL = global.APL || (global.APL = {});
    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function grp(t) { var a = String(t), o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o; }
    function num(x) { return dg(grp(String(Math.round(x)))); }
    function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; }
    function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

    var SAVE_KEY = "apl.bank.v2";
    var START_MONEY = 1400, PASS_START = 200, JAIL_PAY = 50;
    var PCOL = ["#E8C86A", "#4DA3FF", "#3DDC97", "#FF6B6B", "#B58CFF", "#FF9F43"];
    var GRP = { brown: "#8B5E3C", lblue: "#6EC1E4", pink: "#E86AA6", orange: "#FF9F43", red: "#E85A5A",
        yellow: "#F2D44D", green: "#3DDC97", royal: "#4D6BFF", metal: "#C9BFA9" };

    /* 28 خانة على محيط اللوحة: ٤ أركان، ١٥ عقار، ٢ نقل، ٣ حظ، ٢ كنز، ٢ ضريبة */
    var BOARD = [
        { t: "start", ar: "البداية", en: "Start", ic: "start" },
        { t: "p", ar: "أسوان", en: "Aswan", price: 60, grp: "brown" },
        { t: "chance", ar: "حظ", en: "Chance", ic: "chance" },
        { t: "p", ar: "الأقصر", en: "Luxor", price: 60, grp: "brown" },
        { t: "tax", ar: "ضريبة", en: "Tax", price: 100, ic: "tax" },
        { t: "transport", ar: "المحطة", en: "Station", price: 150, grp: "metal", ic: "train" },
        { t: "p", ar: "الإسكندرية", en: "Alexandria", price: 100, grp: "lblue" },
        { t: "jail", ar: "زيارة السجن", en: "Jail visit", ic: "bars" },
        { t: "p", ar: "دمياط", en: "Damietta", price: 100, grp: "lblue" },
        { t: "chest", ar: "كنز", en: "Treasure", ic: "chest" },
        { t: "p", ar: "بورسعيد", en: "Port Said", price: 120, grp: "pink" },
        { t: "p", ar: "الإسماعيلية", en: "Ismailia", price: 120, grp: "pink" },
        { t: "transport", ar: "المطار", en: "Airport", price: 150, grp: "metal", ic: "plane" },
        { t: "p", ar: "طنطا", en: "Tanta", price: 140, grp: "orange" },
        { t: "rest", ar: "استراحة", en: "Rest", ic: "star" },
        { t: "p", ar: "أسيوط", en: "Assiut", price: 160, grp: "orange" },
        { t: "chance", ar: "حظ", en: "Chance", ic: "chance" },
        { t: "p", ar: "الفيوم", en: "Fayoum", price: 180, grp: "red" },
        { t: "p", ar: "سوهاج", en: "Sohag", price: 180, grp: "red" },
        { t: "tax", ar: "رسوم", en: "Fees", price: 75, ic: "tax" },
        { t: "p", ar: "بني سويف", en: "Beni Suef", price: 200, grp: "yellow" },
        { t: "gotojail", ar: "اذهب للسجن", en: "Go to jail", ic: "gotojail" },
        { t: "p", ar: "المنيا", en: "Minya", price: 220, grp: "yellow" },
        { t: "chest", ar: "كنز", en: "Treasure", ic: "chest" },
        { t: "p", ar: "الغردقة", en: "Hurghada", price: 260, grp: "green" },
        { t: "p", ar: "شرم الشيخ", en: "Sharm el-Sheikh", price: 300, grp: "green" },
        { t: "chance", ar: "حظ", en: "Chance", ic: "chance" },
        { t: "p", ar: "القاهرة", en: "Cairo", price: 400, grp: "royal" }
    ];

    var CHANCE = [
        { d: 100, ar: "البنك صرفلك مكافأة", en: "The bank paid you a bonus" },
        { d: -50, ar: "غرامة مرور", en: "A traffic fine" },
        { d: 150, ar: "عقارك جاب إيجار", en: "Your property earned rent" },
        { d: -75, ar: "مصاريف صيانة", en: "Maintenance costs" },
        { d: 200, ar: "مكافأة شغل", en: "A work bonus" },
        { d: -100, ar: "تأمين العربية", en: "Car insurance" },
        { mv: 2, ar: "اتقدم خانتين", en: "Move forward two" },
        { mv: -2, ar: "ارجع خانتين", en: "Go back two" },
        { jail: true, ar: "روح السجن", en: "Go to jail" }
    ];
    var CHEST = [
        { d: 200, ar: "كنز صغير", en: "A small treasure" },
        { d: -100, ar: "مصاريف مدرسة", en: "School fees" },
        { d: 120, ar: "هدية من صاحبك", en: "A gift from a friend" },
        { d: -60, ar: "فاتورة كهربا", en: "An electricity bill" },
        { d: 300, ar: "كنز كبير", en: "A big treasure" },
        { d: -80, ar: "تصليح البيت", en: "Home repairs" }
    ];

    function rentOf(c) { return c && c.price ? Math.max(30, Math.round(c.price * 0.5 / 10) * 10) : 0; }
    function stepFrom(i, n) { return ((i + n) % BOARD.length + BOARD.length) % BOARD.length; }

    /* الأيقونات: خط ذهبي ٣px، ٤٨×٤٨، كلها SVG مرسوم */
    var S0 = '<svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="#E8C86A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">';
    var ICONS = {
        home: S0 + '<path d="M11 42V21a13 13 0 0 1 26 0v21"/><path d="M24 42V27"/></svg>',
        chance: S0 + '<path d="M18 18a6 6 0 1 1 8 5.7c-1.5.6-2 1.7-2 3.3"/><circle cx="24" cy="34" r="1.6" fill="#E8C86A"/></svg>',
        chest: S0 + '<rect x="10" y="20" width="28" height="18" rx="3"/><path d="M10 27h28"/><path d="M24 27v5"/></svg>',
        tax: S0 + '<circle cx="24" cy="24" r="12"/><circle cx="24" cy="24" r="2.4" fill="#E8C86A"/></svg>',
        train: S0 + '<rect x="14" y="11" width="20" height="23" rx="4"/><path d="M14 26h20"/><circle cx="19" cy="38" r="2"/><circle cx="29" cy="38" r="2"/></svg>',
        plane: S0 + '<path d="M8 27l32-11-9 14-2 9-4-6-9 2 3-5z"/></svg>',
        bars: S0 + '<path d="M14 11v26M24 11v26M34 11v26"/><path d="M9 42h30"/></svg>',
        start: S0 + '<path d="M11 24h24"/><path d="M27 16l8 8-8 8"/></svg>',
        gotojail: S0 + '<path d="M8 24h16"/><path d="M18 17l6 7-6 7"/><path d="M31 13v22M38 13v22"/></svg>',
        star: S0 + '<rect x="14" y="14" width="20" height="20"/><rect x="14" y="14" width="20" height="20" transform="rotate(45 24 24)"/></svg>'
    };
    function cellIcon(c) { return ICONS[c.t === "p" ? "home" : (c.ic || "star")] || ICONS.star; }

    /* ---------------- الستايل ---------------- */
    var CSS = "" +
        ".bank-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9000;direction:rtl;overflow:hidden;color:#F7F1E3;" +
        "background:linear-gradient(180deg,#05070A 0%,#0B1226 100%)}" +
        "body.perf .bank-root{background:#05070A}" +
        /* الشريط العلوي */
        ".bank-bar{position:absolute;left:0;top:0;width:1920px;height:120px;background:#05070A;border-bottom:2px solid rgba(212,175,106,.35);box-sizing:border-box}" +
        ".bank-player{position:absolute;top:10px;width:880px;height:100px;box-sizing:border-box;border-radius:20px;display:flex;align-items:center;gap:18px;padding:0 24px;" +
        "background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12)}" +
        ".bank-player.is-cur{border:4px solid #F2D492;background:rgba(212,175,106,.18)}" +
        ".bank-player__dot{flex:0 0 auto;width:36px;height:36px;border-radius:50%}" +
        ".bank-player__name{flex:0 0 auto;font-size:36px;font-weight:800;line-height:1.1;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
        ".bank-player__money{flex:0 0 auto;font-size:44px;font-weight:800;color:#E8C86A;font-variant-numeric:tabular-nums}" +
        ".bank-player.is-cur .bank-player__money{color:#F2D492}" +
        ".bank-player__money.up{color:#3DDC97}.bank-player__money.down{color:#FF6B6B}" +
        ".bank-player__own{flex:0 0 auto;font-size:28px;color:#C9BFA9}" +
        ".bank-player__chips{flex:1;display:flex;gap:8px;align-items:center;justify-content:flex-end}" +
        ".bank-chip{width:14px;height:14px;border-radius:50%}" +
        ".bank-turn{flex:0 0 auto;width:160px;height:44px;border-radius:12px;background:#E8C86A;color:#1A1405;font-size:28px;font-weight:800;" +
        "display:flex;align-items:center;justify-content:center}" +
        /* اللوحة */
        ".bank-board{position:absolute;left:40px;top:140px;width:1840px;height:920px}" +
        ".bank-cell{position:absolute;box-sizing:border-box;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(212,175,106,.35);" +
        "overflow:hidden;display:flex;align-items:center;justify-content:center}" +
        ".bank-cell.is-here{border:3px solid #F2D492;background:rgba(212,175,106,.14)}" +
        ".bank-cell.owned{border:3px solid #E8C86A}" +
        ".bank-cell__in{display:flex;align-items:center;justify-content:center;width:100%;padding:6px 10px;box-sizing:border-box}" +
        ".bank-cell--v .bank-cell__in{flex-direction:column;gap:4px;padding-bottom:48px}" +
        ".bank-cell--h .bank-cell__in{flex-direction:row;gap:12px}" +
        ".bank-cell__tx{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}" +
        ".bank-cell--h .bank-cell__tx{align-items:flex-start}" +
        ".bank-cell__nm{font-size:28px;font-weight:700;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}" +
        ".bank-cell__pr{font-size:28px;font-weight:800;color:#E8C86A;font-variant-numeric:tabular-nums}" +
        ".bank-cell svg{flex:0 0 auto}" +
        ".bank-strip{position:absolute;background:#C9BFA9}" +
        ".bank-strip.t{left:0;right:0;top:0;height:12px}" +
        ".bank-strip.b{left:0;right:0;bottom:0;height:12px}" +
        ".bank-strip.l{left:0;top:0;bottom:0;width:12px}" +
        ".bank-strip.r{right:0;top:0;bottom:0;width:12px}" +
        ".bank-own-dot{position:absolute;width:20px;height:20px;border-radius:50%}" +
        ".bank-piece{position:absolute;width:40px;height:40px;border-radius:50%;border:4px solid #F7F1E3;box-sizing:border-box;" +
        "display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:800;color:#0B0F18;line-height:1}" +
        /* الوسط */
        ".bank-center{position:absolute;left:230px;top:160px;width:1380px;height:600px;box-sizing:border-box;padding:20px;border-radius:28px;" +
        "background:rgba(255,255,255,.06);border:2px solid rgba(212,175,106,.45);backdrop-filter:blur(12px);display:flex;flex-direction:column;gap:12px}" +
        "body.perf .bank-center{backdrop-filter:none;background:rgba(12,18,32,.94)}" +
        ".bank-center__row{flex:1;min-height:0;display:flex;gap:40px}" +
        ".bank-dice{flex:0 0 520px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}" +
        ".bank-dice__pair{display:flex;gap:40px}" +
        ".bank-die{width:150px;height:150px;border-radius:28px;background:#F7F1E3;position:relative}" +
        ".bank-die i{position:absolute;width:24px;height:24px;border-radius:50%;background:#0B0F18;margin:-12px 0 0 -12px}" +
        ".bank-dice__sum{font-size:72px;font-weight:800;color:#F2D492;line-height:1}" +
        ".bank-hint{flex:0 0 56px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:700;color:#E8C86A;line-height:1.2}" +
        ".bank-card{flex:1;min-width:0;box-sizing:border-box;border-radius:24px;background:rgba(10,16,28,.72);border:2px solid rgba(212,175,106,.45);overflow:hidden;display:flex;flex-direction:column}" +
        ".bank-card__head{flex:0 0 88px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;font-size:40px;font-weight:800;box-sizing:border-box}" +
        ".bank-card__body{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:22px 28px;box-sizing:border-box}" +
        ".bank-card__t{font-size:40px;font-weight:800;line-height:1.2}" +
        ".bank-card__s{font-size:32px;font-weight:600;line-height:1.35;color:#F7F1E3}" +
        ".bank-card__amt{font-size:56px;font-weight:800;color:#E8C86A;line-height:1.1;font-variant-numeric:tabular-nums}" +
        ".bank-card__btns{display:flex;gap:40px;padding:0 28px 24px;box-sizing:border-box}" +
        ".bank-btn{box-sizing:border-box;border:4px solid transparent;border-radius:18px;font-size:36px;font-weight:800;padding:0 28px;" +
        "display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);color:#F7F1E3;height:88px}" +
        ".bank-btn.primary{background:#E8C86A;color:#1A1405}" +
        ".bank-btn.focus{border-color:#F2D492;background:rgba(212,175,106,.22);color:#fff}" +
        ".bank-btn.primary.focus{background:#F2D492;color:#1A1405}" +
        ".bank-btn.is-off{background:rgba(255,255,255,.04);color:#8A8272;border-color:transparent}" +
        /* شاشة البداية */
        ".bank-start-wrap{position:absolute;left:0;top:0;right:0;bottom:0}" +
        ".bank-start{position:absolute;left:160px;top:90px;width:1600px;height:900px;box-sizing:border-box;border-radius:32px;" +
        "background:rgba(255,255,255,.05);border:2px solid rgba(212,175,106,.45);padding:36px 60px}" +
        ".bank-start__star{display:flex;justify-content:center}" +
        ".bank-start__title{font-size:72px;font-weight:800;color:#F2D492;text-align:center;line-height:1.15;margin-top:10px}" +
        ".bank-start__rule{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:12px}" +
        ".bank-start__rule span{display:block;width:260px;height:3px;background:#E8C86A}" +
        ".bank-start__rule i{display:block;width:8px;height:8px;border-radius:50%;background:#E8C86A}" +
        ".bank-cols{display:flex;gap:80px;margin-top:34px}" +
        ".bank-col{flex:1;min-width:0}" +
        ".bank-col__t{font-size:40px;color:#E8C86A;font-weight:800;line-height:1.2}" +
        ".bank-name{margin-top:14px;width:100%;height:104px;box-sizing:border-box;border:4px solid transparent;border-radius:20px;" +
        "background:rgba(255,255,255,.06);display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:700}" +
        ".bank-name.focus{border-color:#F2D492;background:rgba(212,175,106,.22);color:#fff}" +
        ".bank-sw{display:flex;gap:28px;margin-top:22px;justify-content:center}" +
        ".bank-sw__w{width:96px;display:flex;flex-direction:column;align-items:center;gap:8px}" +
        ".bank-sw__c{width:96px;height:96px;border-radius:50%;box-sizing:border-box;border:4px solid transparent;position:relative}" +
        ".bank-sw__c.focus{border-color:#F2D492}" +
        ".bank-sw__c.sel{box-shadow:inset 0 0 0 6px #FFFFFF}" +
        ".bank-sw__c.taken{opacity:.4}" +
        ".bank-sw__c b{position:absolute;left:50%;top:50%;width:34px;height:18px;margin:-14px 0 0 -17px;border-left:6px solid #fff;border-bottom:6px solid #fff;" +
        "transform:rotate(-45deg);display:none}" +
        ".bank-sw__c.sel b{display:block}" +
        ".bank-sw__l{font-size:28px;color:#C9BFA9;height:34px;line-height:1.2}" +
        ".bank-start__go{position:absolute;left:520px;top:770px;width:560px;height:112px;border-radius:24px;background:#E8C86A;color:#1A1405;" +
        "font-size:40px;font-weight:800;display:flex;align-items:center;justify-content:center;border:4px solid transparent;box-sizing:border-box}" +
        ".bank-start__go.focus{border-color:#FFFFFF;background:#F2D492}" +
        ".bank-start__go.is-off{background:rgba(255,255,255,.04);color:#8A8272;border-color:transparent}" +
        /* الكيبورد */
        ".bank-kb{position:absolute;left:0;top:296px;width:1600px;height:580px}" +
        ".bank-kb__show{height:96px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:52px;font-weight:800}" +
        ".bank-kb__cur{display:block;width:4px;height:56px;background:#E8C86A}" +
        ".bank-kb__grid{display:flex;flex-direction:column;gap:12px;align-items:center}" +
        ".bank-kb__row{display:flex;gap:12px;justify-content:center}" +
        ".bank-key{width:128px;height:104px;box-sizing:border-box;border:4px solid transparent;border-radius:16px;background:rgba(255,255,255,.06);" +
        "display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:700;color:#F7F1E3}" +
        ".bank-key.focus{border-color:#F2D492;background:rgba(212,175,106,.22);color:#fff}" +
        ".bank-key--wide{width:300px;font-size:40px}" +
        ".bank-key--space{width:520px;font-size:40px}" +
        ".bank-key--go{width:300px;font-size:40px;background:#E8C86A;color:#1A1405}" +
        ".bank-key--go.focus{background:#F2D492;border-color:#FFFFFF}" +
        ".bank-kb__hint{text-align:center;font-size:30px;font-weight:700;color:#E8C86A;margin-top:10px}" +
        ".bank-hide{display:none}";

    /* ---------------- هندسة اللوحة ---------------- */
    /* 0 ركن أسفل يمين، 1-6 أسفل، 7 ركن أسفل شمال، 8-13 شمال، 14 ركن أعلى شمال،
       15-20 أعلى، 21 ركن أعلى يمين، 22-27 يمين. الحركة عكس عقارب الساعة. */
    function geo(i) {
        if (i === 0) return { x: 1610, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom" };
        if (i <= 6) return { x: 1610 - i * 230, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom" };
        if (i === 7) return { x: 0, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom" };
        if (i <= 13) return { x: 0, y: 160 + (13 - i) * 100, w: 230, h: 100, v: 0, edge: "r", side: "left" };
        if (i === 14) return { x: 0, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top" };
        if (i <= 20) return { x: (i - 14) * 230, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top" };
        if (i === 21) return { x: 1610, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top" };
        return { x: 1610, y: 160 + (i - 22) * 100, w: 230, h: 100, v: 0, edge: "l", side: "right" };
    }

    var root = null, barEl = null, boardEl = null, startEl = null, cells = [], handler = null, st = null, timers = [];
    function later(fn, ms) { timers.push(global.setTimeout(fn, ms)); }
    function clearTimers() { timers.forEach(function (t) { global.clearTimeout(t); }); timers = []; }
    function ensureCss() {
        if (document.getElementById("bank-css")) return;
        var s = document.createElement("style"); s.id = "bank-css"; s.textContent = CSS;
        document.head.appendChild(s);
    }

    /* ---------------- الحالة ---------------- */
    function pname(k) { return T("لاعب ", "Player ") + num(k + 1); }
    function newState() {
        return { phase: "start", cur: 0, dice: [1, 1], owned: {}, log: [], msg: "", card: null, focus: 0, btn: 0,
            kb: { r: 0, c: 0, field: 0, fresh: true }, over: false, flash: [0, 0],
            players: [0, 1].map(function (k) {
                return { name: pname(k), color: k, money: START_MONEY, pos: 0, jail: false, out: false };
            }) };
    }
    function save() {
        if (!st || st.phase === "start" || st.phase === "keys") return;
        lsSet(SAVE_KEY, { players: st.players, cur: st.cur, owned: st.owned, msg: st.msg, log: st.log.slice(0, 6), phase: st.phase === "over" ? "over" : "roll" });
    }
    function loadSaved() {
        var s = lsGet(SAVE_KEY, null);
        if (!s || !s.players || s.players.length !== 2) return null;
        if (s.phase === "over") return null;
        var n = newState();
        n.players = s.players; n.cur = s.cur | 0; n.owned = s.owned || {}; n.msg = s.msg || ""; n.log = s.log || [];
        n.phase = "roll";
        return n;
    }
    function P() { return st.players[st.cur]; }
    function other() { return st.players[1 - st.cur]; }
    function say(a, e, log) {
        st.msg = T(a, e);
        if (log) { st.log.unshift(st.msg); st.log = st.log.slice(0, 6); }
    }

    /* ---------------- بناء الشاشات ---------------- */
    function buildRoot() {
        root = el("div", "bank-root");
        root.setAttribute("dir", "rtl");
        barEl = el("div", "bank-bar");
        boardEl = el("div", "bank-board");
        startEl = el("div", "bank-start-wrap");
        root.appendChild(barEl); root.appendChild(boardEl); root.appendChild(startEl);
        document.body.appendChild(root);
        buildBoard();
        handler = onKey; document.addEventListener("keydown", handler, true);
    }

    function buildBoard() {
        boardEl.innerHTML = ""; cells = [];
        var i;
        for (i = 0; i < BOARD.length; i++) {
            var c = BOARD[i], g = geo(i), cell = el("div", "bank-cell bank-cell--" + (g.v ? "v" : "h"));
            cell.style.left = g.x + "px"; cell.style.top = g.y + "px";
            cell.style.width = g.w + "px"; cell.style.height = g.h + "px";
            var strip = el("div", "bank-strip " + g.edge);
            if (c.t === "p" || c.t === "transport") strip.style.background = GRP[c.grp] || "#C9BFA9";
            else strip.className = "bank-strip bank-hide";
            cell.appendChild(strip);
            var inn = el("div", "bank-cell__in");
            inn.innerHTML = cellIcon(c) + '<div class="bank-cell__tx"><div class="bank-cell__nm">' +
                esc(ar() ? c.ar : c.en) + "</div>" + (c.price ? '<div class="bank-cell__pr">' + num(c.price) + "</div>" : "") + "</div>";
            cell.appendChild(inn);
            cell.appendChild(el("div", "bank-own-dot bank-hide"));
            boardEl.appendChild(cell);
            cells.push(cell);
        }
        var ctr = el("div", "bank-center");
        boardEl.appendChild(ctr);
    }

    function piecePos(g, k, both) {
        var o = { left: "", right: "", top: "", bottom: "" };
        var half = g.w / 2;
        if (g.side === "bottom" || g.side === "top") {
            o.top = g.side === "bottom" ? "14px" : "";
            o.bottom = g.side === "top" ? "14px" : "";
            o.left = (both ? (k === 0 ? half - 62 : half + 22) : half - 20) + "px";
        } else {
            o.left = g.side === "right" ? "6px" : "";
            o.right = g.side === "left" ? "6px" : "";
            o.top = (both ? (k === 0 ? 4 : 52) : 30) + "px";
        }
        return o;
    }

    /* ---------------- الرسم ---------------- */
    function paint() {
        if (!root || !st) return;
        var onStart = st.phase === "start" || st.phase === "keys";
        barEl.style.display = onStart ? "none" : "block";
        boardEl.style.display = onStart ? "none" : "block";
        startEl.style.display = onStart ? "block" : "none";
        if (onStart) { paintStart(); return; }
        paintBar(); paintBoard(); paintCenter();
    }

    function paintBar() {
        var h = "", k;
        for (k = 0; k < 2; k++) {
            var p = st.players[k], own = 0, chips = "", seen = {};
            Object.keys(st.owned).forEach(function (key) {
                if (st.owned[key] === k) {
                    own++;
                    var g = BOARD[key] && BOARD[key].grp;
                    if (g && !seen[g]) { seen[g] = 1; chips += '<span class="bank-chip" style="background:' + (GRP[g] || "#C9BFA9") + '"></span>'; }
                }
            });
            var cur = k === st.cur;
            h += '<div class="bank-player' + (cur ? " is-cur" : "") + '" style="right:' + (k === 0 ? 40 : 1000) + 'px">' +
                '<span class="bank-player__dot" style="background:' + PCOL[p.color % PCOL.length] + '"></span>' +
                '<span class="bank-player__name">' + esc(p.name) + "</span>" +
                '<span class="bank-player__money' + (st.flash[k] === 1 ? " up" : (st.flash[k] === -1 ? " down" : "")) + '">' + num(p.money) + "</span>" +
                '<span class="bank-player__own">' + num(own) + " " + esc(T("عقار", "properties")) + "</span>" +
                '<span class="bank-player__chips">' + chips + "</span>" +
                (cur ? '<span class="bank-turn">' + esc(T("دورك", "your turn")) + "</span>" : "") + "</div>";
        }
        barEl.innerHTML = h;
    }

    function paintBoard() {
        var i, k;
        for (i = 0; i < BOARD.length; i++) {
            var cell = cells[i], g = geo(i), ow = st.owned[i];
            cell.classList.toggle("owned", ow != null);
            cell.style.borderColor = ow != null ? PCOL[st.players[ow].color % PCOL.length] : "";
            cell.classList.toggle("is-here", st.players.some(function (p) { return p.pos === i; }));
            var dot = cell.querySelector(".bank-own-dot");
            if (ow != null) {
                dot.classList.remove("bank-hide");
                dot.style.background = PCOL[st.players[ow].color % PCOL.length];
                dot.style.top = g.side === "top" ? "14px" : "";
                dot.style.bottom = g.side === "bottom" ? "14px" : "";
                dot.style.right = g.side === "left" ? "16px" : "";
                dot.style.left = g.side === "right" ? "16px" : "";
            } else dot.classList.add("bank-hide");
            var old = cell.querySelectorAll(".bank-piece"), j;
            for (j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);
            var here = [];
            for (k = 0; k < 2; k++) if (st.players[k].pos === i) here.push(k);
            here.forEach(function (kk) {
                var pc = el("div", "bank-piece", esc(String(st.players[kk].name).charAt(0)));
                var pos = piecePos(g, kk, here.length > 1);
                pc.style.background = PCOL[st.players[kk].color % PCOL.length];
                if (pos.left) pc.style.left = pos.left;
                if (pos.right) pc.style.right = pos.right;
                if (pos.top) pc.style.top = pos.top;
                if (pos.bottom) pc.style.bottom = pos.bottom;
                pc.style.zIndex = kk === st.cur ? 5 : 4;
                cell.appendChild(pc);
            });
        }
    }

    function dieHtml(v) {
        var PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]],
            4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
            6: [[28, 28], [72, 28], [28, 50], [72, 50], [28, 72], [72, 72]] };
        return '<div class="bank-die">' + (PIPS[v] || PIPS[1]).map(function (p) {
            return '<i style="left:' + p[0] + "%;top:" + p[1] + '%"></i>';
        }).join("") + "</div>";
    }

    function cardHtml() {
        var c = st.card;
        if (!c) return '<div class="bank-card"><div class="bank-card__head" style="background:rgba(212,175,106,.18);color:#E8C86A">' +
            esc(T("ملخص الدور", "Turn summary")) + '</div><div class="bank-card__body"><div class="bank-card__s">' + esc(st.msg) + "</div></div></div>";
        var head = '<div class="bank-card__head" style="background:' + c.bg + ";color:" + c.fg + '">' + esc(c.head) +
            (c.amt != null ? "<span>" + num(c.amt) + "</span>" : "") + "</div>";
        var body = '<div class="bank-card__body"><div class="bank-card__t">' + esc(c.title) + "</div>" +
            (c.sub ? '<div class="bank-card__s">' + esc(c.sub) + "</div>" : "") + "</div>";
        var btns = "";
        if (c.btns && c.btns.length) {
            btns = '<div class="bank-card__btns">' + c.btns.map(function (b, i) {
                return '<div class="bank-btn' + (b.primary ? " primary" : "") + (st.btn === i ? " focus" : "") + '">' + esc(b.label) + "</div>";
            }).join("") + "</div>";
        }
        return '<div class="bank-card">' + head + body + btns + "</div>";
    }

    function paintCenter() {
        var ctr = boardEl.querySelector(".bank-center");
        if (!ctr) return;
        var sum = st.dice[0] + st.dice[1];
        var showRoll = st.phase === "roll" || st.phase === "end";
        var rollLabel = st.phase === "end" ? T("كمّل الدور", "Next turn") : T("ارمِ النرد", "Roll the dice");
        var diceBtn = showRoll ? '<div class="bank-btn primary' + (st.btn === 0 && !st.card ? " focus" : "") +
            '" style="width:460px;height:96px;font-size:40px">' + esc(rollLabel) + "</div>" : "";
        ctr.innerHTML = '<div class="bank-center__row">' +
            '<div class="bank-dice">' +
            '<div class="bank-dice__pair">' + dieHtml(st.dice[0]) + dieHtml(st.dice[1]) + "</div>" +
            '<div class="bank-dice__sum">' + num(sum) + "</div>" + diceBtn + "</div>" +
            cardHtml() + "</div>" +
            '<div class="bank-hint">' + esc(T("الأسهم للتنقل • OK للاختيار • رجوع للخروج", "Arrows to move • OK to choose • Back to exit")) + "</div>";
    }

    /* ---------------- شاشة البداية ---------------- */
    var KB = [
        ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر"],
        ["ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف"],
        ["ق", "ك", "ل", "م", "ن", "ه", "و", "ي", "ء"],
        ["space", "del", "done"]
    ];
    var STAR8 = '<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="#F2D492" stroke-width="3">' +
        '<rect x="13" y="13" width="22" height="22"/><rect x="13" y="13" width="22" height="22" transform="rotate(45 24 24)"/></svg>';

    function swatchHtml(k) {
        var p = st.players[k], oth = st.players[1 - k], h = "", i;
        for (i = 0; i < PCOL.length; i++) {
            var taken = oth.color === i, sel = p.color === i;
            h += '<div class="bank-sw__w"><div class="bank-sw__c' + (sel ? " sel" : "") + (taken ? " taken" : "") +
                (st.focus === (k === 0 ? 1 : 3) && sel ? " focus" : "") + '" style="background:' + PCOL[i] + '"><b></b></div>' +
                '<div class="bank-sw__l">' + (taken ? esc(T("مأخوذ", "taken")) : "") + "</div></div>";
        }
        return '<div class="bank-sw">' + h + "</div>";
    }

    function paintStart() {
        if (st.phase === "keys") { paintKeys(); return; }
        var p1 = st.players[0], p2 = st.players[1], k;
        var h = '<div class="bank-start__star">' + STAR8 + "</div>" +
            '<div class="bank-start__title">' + esc(T("بنك الحظ", "Bank el-Haz")) + "</div>" +
            '<div class="bank-start__rule"><i></i><span></span><i></i></div><div class="bank-cols">';
        for (k = 0; k < 2; k++) {
            h += '<div class="bank-col"><div class="bank-col__t">' + esc(T("اللاعب ", "Player ") + num(k + 1)) + "</div>" +
                '<div class="bank-name' + (st.focus === (k === 0 ? 0 : 2) ? " focus" : "") + '">' + esc(st.players[k].name) + "</div>" +
                swatchHtml(k) + "</div>";
        }
        h += "</div>";
        var ok = canStart();
        h += '<div class="bank-start__go' + (st.focus === 4 ? " focus" : "") + (ok ? "" : " is-off") + '">' +
            esc(T("ابدأ اللعب", "Start playing")) + "</div>";
        startEl.innerHTML = '<div class="bank-start">' + h + "</div>";
    }

    function canStart() {
        var a = st.players[0].name.trim(), b = st.players[1].name.trim();
        return !!a && !!b && a !== b && st.players[0].color !== st.players[1].color;
    }

    function paintKeys() {
        var k = st.kb.field, name = st.players[k].name, h = "", r, c;
        h += '<div class="bank-kb"><div class="bank-kb__show">' + esc(name) + '<i class="bank-kb__cur"></i></div><div class="bank-kb__grid">';
        for (r = 0; r < KB.length; r++) {
            h += '<div class="bank-kb__row">';
            for (c = 0; c < KB[r].length; c++) {
                var key = KB[r][c], lbl = key, cls = "";
                if (key === "space") { lbl = T("مسافة", "Space"); cls = " bank-key--space"; }
                else if (key === "del") { lbl = T("حذف", "Delete"); cls = " bank-key--wide"; }
                else if (key === "done") { lbl = T("تم", "Done"); cls = " bank-key--go"; }
                h += '<div class="bank-key' + cls + (st.kb.r === r && st.kb.c === c ? " focus" : "") + '">' + esc(lbl) + "</div>";
            }
            h += "</div>";
        }
        h += '</div><div class="bank-kb__hint">' +
            esc(T("OK يكتب الحرف • الزر الأخضر يحذف • رجوع = تم", "OK types • Green deletes • Back = done")) + "</div></div>";
        startEl.innerHTML = '<div class="bank-start" style="padding-top:24px"><div class="bank-start__title" style="font-size:52px">' +
            esc(T("اسم اللاعب ", "Player name ") + num(k + 1)) + "</div>" + h + "</div>";
    }

    /* ---------------- اللعب ---------------- */
    function addMoney(p, d, k) {
        p.money += d;
        if (k != null) {
            st.flash[k] = d > 0 ? 1 : -1;
            later(function () { st.flash[k] = 0; paint(); }, 1200);
        }
    }
    function broke() {
        var k;
        for (k = 0; k < 2; k++) {
            if (st.players[k].money < 0) {
                st.players[k].out = true;
                st.over = true; st.phase = "over";
                st.card = { head: T("خلصت اللعبة", "Game over"), bg: "#E8C86A", fg: "#1A1405",
                    title: T("كسب ", "Winner: ") + st.players[1 - k].name,
                    sub: T("الرصيد خلص على ", "Out of money on ") + st.players[k].name,
                    btns: [{ label: T("لعبة جديدة", "New game"), primary: 1 }] };
                st.btn = 0; paint(); save();
                return true;
            }
        }
        return false;
    }

    function startGame() {
        if (!canStart()) return;
        st.phase = "roll"; st.cur = 0; st.owned = {}; st.log = []; st.card = null; st.btn = 0; st.over = false;
        st.players.forEach(function (p) { p.money = START_MONEY; p.pos = 0; p.jail = false; p.out = false; });
        say(P().name + ": " + T("ارمِ النرد", "Roll the dice"), true);
        paint(); save();
    }

    function roll(jail) {
        st.dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        var p = P(), sum = st.dice[0] + st.dice[1], dbl = st.dice[0] === st.dice[1];
        if (jail && !dbl) {
            st.phase = "end"; st.btn = 0;
            say(p.name + ": " + num(st.dice[0]) + " + " + num(st.dice[1]) + " · " + T("محتاج دبل عشان تخرج", "You need a double to get out"), true);
            paint(); save();
            return;
        }
        if (jail) { p.jail = false; }
        st.phase = "move"; st.card = null; st.btn = 0;
        say(p.name + ": " + num(st.dice[0]) + " + " + num(st.dice[1]) + " = " + num(sum), true);
        paint();
        var left = sum;
        (function hop() {
            if (!st || st.phase !== "move") return;
            if (left <= 0) { land(); return; }
            p.pos = stepFrom(p.pos, 1); left--;
            if (p.pos === 0) { addMoney(p, PASS_START, st.cur); say(p.name + ": " + T("عدّيت البداية +", "Passed start +") + num(PASS_START), true); }
            paint();
            if (APL.sound && APL.sound.tick) APL.sound.tick();
            later(hop, 220);
        })();
    }

    function cardFor(kind, title, sub, amt, btns) {
        var H = { buy: ["#E8C86A", "#1A1405", T("شراء", "Buy")], rent: ["#E8A33D", "#1A1405", T("إيجار", "Rent")],
            chance: ["#B58CFF", "#140A2B", T("حظ", "Chance")], chest: ["#3DDC97", "#04170E", T("كنز", "Treasure")],
            jail: ["#FF6B6B", "#2A0808", T("سجن", "Jail")], tax: ["#C9BFA9", "#1A1405", T("ضريبة", "Tax")] }[kind];
        st.card = { kind: kind, head: H[2], bg: H[0], fg: H[1], title: title, sub: sub, amt: amt, btns: btns };
        st.btn = 0;
        paint(); save();
    }

    function land() {
        var p = P(), c = BOARD[p.pos], ow = st.owned[p.pos];
        if (c.t === "p" || c.t === "transport") {
            if (ow == null) {
                st.phase = "buy";
                cardFor("buy", ar() ? c.ar : c.en, T("الإيجار ", "Rent ") + num(rentOf(c)), c.price,
                    [{ label: T("اشترِ", "Buy"), primary: 1, act: "buy" }, { label: T("تجاهل", "Ignore"), act: "pass" }]);
                return;
            }
            if (ow === st.cur) {
                st.phase = "end"; st.card = null;
                say(p.name + ": " + T("وقفت على أرضك", "You landed on your own land"), true);
                paint(); save(); return;
            }
            st.phase = "rent";
            cardFor("rent", ar() ? c.ar : c.en, T("الأرض بتاعة ", "Owned by ") + st.players[ow].name, rentOf(c),
                [{ label: T("ادفع الإيجار", "Pay the rent"), primary: 1, act: "rent" }]);
            return;
        }
        if (c.t === "chance" || c.t === "chest") {
            var deck = c.t === "chance" ? CHANCE : CHEST, cd = deck[Math.floor(Math.random() * deck.length)];
            st.phase = c.t; st.pending = cd;
            cardFor(c.t, T("بطاقة", "Card"), ar() ? cd.ar : cd.en, cd.d != null ? Math.abs(cd.d) : null,
                [{ label: T("تم", "OK"), primary: 1, act: "card" }]);
            return;
        }
        if (c.t === "tax") {
            st.phase = "tax";
            cardFor("tax", ar() ? c.ar : c.en, T("دفعة للبنك", "A payment to the bank"), c.price,
                [{ label: T("ادفع", "Pay"), primary: 1, act: "tax" }]);
            return;
        }
        if (c.t === "gotojail") {
            p.pos = 7; p.jail = true;
            st.phase = "jail";
            cardFor("jail", T("السجن", "Jail"), T("اتنقلت للسجن", "You were moved to jail"), null,
                [{ label: T("ادفع ", "Pay ") + num(JAIL_PAY), primary: 1, act: "jailpay" }, { label: T("ارمِ النرد", "Roll"), act: "jailroll" }]);
            return;
        }
        st.phase = "end"; st.card = null;
        say(p.name + ": " + (ar() ? c.ar : c.en), true);
        paint(); save();
    }

    function afterCard() {
        st.card = null; st.phase = "end"; st.btn = 0;
        paint(); save();
    }

    function act(a) {
        var p = P(), c = BOARD[p.pos];
        if (a === "buy") {
            if (p.money >= c.price) {
                addMoney(p, -c.price, st.cur); st.owned[p.pos] = st.cur;
                say(p.name + ": " + T("اشتري ", "Bought ") + (ar() ? c.ar : c.en), true);
            } else {
                say(T("معاكش تمنها", "You cannot afford it"), true);
            }
            st.card = null;
            if (broke()) return;
            afterCard(); return;
        }
        if (a === "pass") { say(p.name + ": " + T("تجاهل ", "Ignored ") + (ar() ? c.ar : c.en), true); st.card = null; afterCard(); return; }
        if (a === "rent") {
            var ow = st.owned[p.pos], amt = rentOf(c);
            addMoney(p, -amt, st.cur); addMoney(st.players[ow], amt, ow);
            say(p.name + ": " + T("دفع إيجار ", "Paid rent ") + num(amt) + " → " + st.players[ow].name, true);
            st.card = null;
            if (broke()) return;
            afterCard(); return;
        }
        if (a === "tax") {
            addMoney(p, -c.price, st.cur);
            say(p.name + ": " + T("دفع ", "Paid ") + num(c.price), true);
            st.card = null;
            if (broke()) return;
            afterCard(); return;
        }
        if (a === "card") {
            var cd = st.pending || {}; st.pending = null; st.card = null;
            if (cd.d != null) {
                addMoney(p, cd.d, st.cur);
                say(p.name + ": " + (cd.d > 0 ? "+" : "-") + num(Math.abs(cd.d)), true);
                if (broke()) return;
            }
            if (cd.jail) {
                p.pos = 7; p.jail = true;
                st.phase = "jail";
                cardFor("jail", T("السجن", "Jail"), T("اتنقلت للسجن", "You were moved to jail"), null,
                    [{ label: T("ادفع ", "Pay ") + num(JAIL_PAY), primary: 1, act: "jailpay" }, { label: T("ارمِ النرد", "Roll"), act: "jailroll" }]);
                return;
            }
            if (cd.mv) {
                var steps = Math.abs(cd.mv), dir = cd.mv > 0 ? 1 : -1;
                st.phase = "move";
                (function hop2() {
                    if (!st || st.phase !== "move") return;
                    if (steps <= 0) { land(); return; }
                    p.pos = stepFrom(p.pos, dir); steps--;
                    if (p.pos === 0) addMoney(p, PASS_START, st.cur);
                    paint(); later(hop2, 220);
                })();
                return;
            }
            afterCard(); return;
        }
        if (a === "jailpay") {
            addMoney(p, -JAIL_PAY, st.cur); p.jail = false;
            say(p.name + ": " + T("دفع وخرج من السجن", "Paid and left jail"), true);
            st.card = null;
            if (broke()) return;
            st.phase = "roll"; st.btn = 0; paint(); save(); return;
        }
        if (a === "jailroll") { st.card = null; roll(true); return; }
        if (a === "again") { st = newState(); paint(); save(); return; }
        if (a === "next") { nextTurn(); return; }
        if (a === "exit") { close(); return; }
        if (a === "keep") { st.phase = st.prevPhase || "roll"; st.card = null; st.btn = 0; paint(); return; }
    }

    function nextTurn() {
        st.card = null; st.btn = 0; st.pending = null;
        st.cur = 1 - st.cur;
        var p = P();
        if (p.jail) {
            st.phase = "jail";
            cardFor("jail", T("السجن", "Jail"), T("ادفع ", "Pay ") + num(JAIL_PAY) + T(" أو ارمِ النرد", " or roll the dice"), null,
                [{ label: T("ادفع ", "Pay ") + num(JAIL_PAY), primary: 1, act: "jailpay" }, { label: T("ارمِ النرد", "Roll"), act: "jailroll" }]);
            return;
        }
        st.phase = "roll";
        say(p.name + ": " + T("ارمِ النرد", "Roll the dice"), true);
        paint(); save();
    }

    function askExit() {
        if (st.phase === "over") { close(); return; }
        st.prevPhase = st.phase;
        st.phase = "exit";
        st.card = { kind: "exit", head: T("خروج", "Exit"), bg: "#C9BFA9", fg: "#1A1405",
            title: T("تخرج من اللعبة؟", "Leave the game?"),
            sub: T("اللعبة محفوظة، هتكمل من مكانها", "The game is saved; you can resume"),
            btns: [{ label: T("أيوه اخرج", "Yes, leave"), primary: 1, act: "exit" }, { label: T("كمّل", "Keep playing"), act: "keep" }] };
        st.btn = 0;
        paint();
    }

    /* ---------------- الريموت ---------------- */
    function startKey(c, K) {
        if (c === K.ENTER) {
            if (st.focus === 0 || st.focus === 2) {
                st.phase = "keys"; st.kb = { r: 0, c: 0, field: st.focus === 0 ? 0 : 1, fresh: true };
                paint();
            } else if (st.focus === 4) startGame();
            return;
        }
        if (c === K.LEFT || c === K.RIGHT) {
            if (st.focus === 1 || st.focus === 3) {
                var k = st.focus === 1 ? 0 : 1, oth = st.players[1 - k].color, dir = c === K.RIGHT ? -1 : 1, i;
                for (i = 1; i <= PCOL.length; i++) {
                    var cand = ((st.players[k].color + dir * i) % PCOL.length + PCOL.length) % PCOL.length;
                    if (cand !== oth) { st.players[k].color = cand; break; }
                }
                paint();
            }
            return;
        }
        if (c === K.DOWN) { st.focus = (st.focus + 1) % 5; paint(); return; }
        if (c === K.UP) { st.focus = (st.focus + 4) % 5; paint(); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) close();
    }

    function kbType(key) {
        var p = st.players[st.kb.field];
        if (key === "done") { kbDone(); return; }
        if (key === "del") { p.name = p.name.slice(0, -1); st.kb.fresh = false; paint(); return; }
        if (key === "space") { if (p.name.length < 10) { if (st.kb.fresh) p.name = ""; p.name += " "; st.kb.fresh = false; } paint(); return; }
        if (p.name.length >= 10) return;
        if (st.kb.fresh) { p.name = ""; st.kb.fresh = false; }
        p.name += key;
        paint();
    }
    function kbDone() {
        var p = st.players[st.kb.field];
        if (!p.name.trim()) p.name = pname(st.kb.field);
        st.phase = "start";
        st.focus = st.kb.field === 0 ? 1 : 3;
        paint();
    }

    function keysKey(c, K) {
        var kb = st.kb, row = KB[kb.r];
        if (c === K.LEFT) kb.c = Math.max(0, kb.c - 1);
        else if (c === K.RIGHT) kb.c = Math.min(row.length - 1, kb.c + 1);
        else if (c === K.UP) { kb.r = Math.max(0, kb.r - 1); kb.c = Math.min(kb.c, KB[kb.r].length - 1); }
        else if (c === K.DOWN) { kb.r = Math.min(KB.length - 1, kb.r + 1); kb.c = Math.min(kb.c, KB[kb.r].length - 1); }
        else if (c === K.ENTER) { kbType(KB[kb.r][kb.c]); return; }
        else if (c === K.GREEN) { st.players[kb.field].name = st.players[kb.field].name.slice(0, -1); }
        else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { kbDone(); return; }
        else return;
        paint();
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY || {};
        if (!st) return;
        e.preventDefault(); e.stopPropagation();
        var back = c === K.RETURN || c === K.ESC || c === K.BACKSPACE;
        if (st.phase === "keys") { keysKey(c, K); return; }
        if (st.phase === "start") { startKey(c, K); return; }
        if (st.phase === "exit") {
            if (c === K.ENTER) act(st.btn === 0 ? "exit" : "keep");
            else if (back) act("keep");
            else if (c === K.LEFT || c === K.RIGHT) { st.btn = 1 - st.btn; paint(); }
            return;
        }
        if (st.phase === "over") {
            if (c === K.ENTER) act("again");
            else if (back) close();
            return;
        }
        if (back) { askExit(); return; }
        if (st.phase === "move") return;
        if (st.card && st.card.btns && st.card.btns.length > 1 && (c === K.LEFT || c === K.RIGHT)) {
            st.btn = st.btn === 0 ? 1 : 0; paint(); return;
        }
        if (c === K.ENTER) {
            if (st.card && st.card.btns && st.card.btns.length) act(st.card.btns[st.btn].act);
            else if (st.phase === "roll") roll(false);
            else if (st.phase === "end") nextTurn();
        }
    }

    /* ---------------- الفتح والغلق ---------------- */
    function open() {
        if (root) close();
        ensureCss();
        var s = loadSaved();
        buildRoot();
        st = s || newState();
        if (s) say(T("كمّلت اللعبة المحفوظة", "Resumed the saved game"), false);
        paint();
    }
    function close() {
        clearTimers();
        if (handler) { document.removeEventListener("keydown", handler, true); handler = null; }
        if (root && root.parentNode) root.parentNode.removeChild(root);
        root = null; barEl = null; boardEl = null; startEl = null; cells = []; st = null;
    }

    APL.bank = { open: open, close: close, _board: BOARD, _geo: geo, _rent: rentOf, _new: newState, _saveKey: SAVE_KEY };
})(window);
