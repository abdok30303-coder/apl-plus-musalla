/* ============================================================
   bank.js — «بنك الحظ»: the Egyptian board game, two players,
   built to the v2 design spec (1920×1080, RTL, gold on navy).

   Screens: the start screen (two names, two colours, an Arabic
   keyboard driven by the remote), then the board: 28 glass cells
   with a gold medallion each, a top bar with both balances, and
   one centre panel holding the dice and the event card.

   Nothing here animates: the pieces hop by moving left/top, the
   focus is a border and a colour, and the only blur on the whole
   screen is the centre panel.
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

    var SAVE_KEY = "apl.bank.v3";
    var START_MONEY = 1400, PASS_START = 200, JAIL_PAY = 50;
    /* ألوان اللاعبين: أزرق وأحمر افتراضيًا زي المواصفة، والباقي اختيار من شاشة البداية */
    var PCOL = ["#4DA3FF", "#FF6B6B", "#E8C86A", "#3DDC97", "#B58CFF", "#FF9F43"];
    var GRP = { brown: "#8B5A2B", lblue: "#6EC6F0", pink: "#F06FB0", orange: "#FF9A3C", red: "#E85A5A",
        yellow: "#F5D33A", green: "#3DDC97", royal: "#4A6BFF", metal: "#C9BFA9" };
    var GRPLBL = { brown: "بني", lblue: "سماوي", pink: "وردي", orange: "برتقالي", red: "أحمر",
        yellow: "أصفر", green: "أخضر", royal: "أزرق", metal: "مواصلات" };

    var BOARD = [
        { t: "start", ar: "البداية", en: "Start", ic: "start" },
        { t: "p", ar: "أسوان", en: "Aswan", price: 60, grp: "brown" },
        { t: "chance", ar: "حظ", en: "Chance", ic: "chance" },
        { t: "p", ar: "الأقصر", en: "Luxor", price: 60, grp: "brown" },
        { t: "tax", ar: "ضريبة", en: "Tax", price: 100, ic: "tax" },
        { t: "transport", ar: "المحطة", en: "Station", price: 150, grp: "metal", ic: "train" },
        { t: "p", ar: "الإسكندرية", en: "Alexandria", price: 100, grp: "lblue", short: "إسكندرية" },
        { t: "jail", ar: "زيارة السجن", en: "Jail visit", ic: "bars" },
        { t: "p", ar: "دمياط", en: "Damietta", price: 100, grp: "lblue" },
        { t: "chest", ar: "كنز", en: "Treasure", ic: "chest" },
        { t: "p", ar: "بورسعيد", en: "Port Said", price: 120, grp: "pink" },
        { t: "p", ar: "الإسماعيلية", en: "Ismailia", price: 120, grp: "pink", short: "إسماعيلية" },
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
        { t: "p", ar: "شرم الشيخ", en: "Sharm el-Sheikh", price: 300, grp: "green", short: "شرم" },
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
    function cellName(c) { return ar() ? c.ar : c.en; }
    function cellShort(c) { return ar() ? (c.short || c.ar) : c.en; }

    /* الرموز: SVG مملوء، 34×34، لون الحبر على الذهبي. مفيش زائد ولا × ولا نجمة رباعية. */
    var ICO = 'fill="#1A1405" stroke="none"';
    var ICONS = {
        home: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M10 56V26L32 8l22 18v30z"/><path d="M27 56V40h10v16z" fill="#E8C86A"/></svg>',
        chance: '<svg viewBox="0 0 64 64" width="34" height="34" fill="none" stroke="#1A1405" stroke-width="8" stroke-linecap="round"><path d="M22 24a10 10 0 1 1 14 9c-3 2-4 4-4 7"/><circle cx="32" cy="49" r="4" fill="#1A1405"/></svg>',
        chest: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M10 28h44v26H10z"/><path d="M10 28a22 14 0 0 1 44 0v-6H10z"/><rect x="28" y="34" width="8" height="10" fill="#F7F1E3"/></svg>',
        tax: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + ' fill-rule="evenodd"><path d="M32 8a24 24 0 1 0 0 48 24 24 0 0 0 0-48zm0 8a16 16 0 1 1 0 32 16 16 0 0 1 0-32z"/><circle cx="32" cy="32" r="6"/></svg>',
        train: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><rect x="14" y="8" width="36" height="34" rx="7"/><rect x="20" y="16" width="24" height="12" fill="#F7F1E3"/><circle cx="23" cy="48" r="5"/><circle cx="41" cy="48" r="5"/></svg>',
        plane: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M6 36l52-18-16 22-4 14-6-10-14 4 4-8z"/></svg>',
        bars: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><rect x="12" y="8" width="8" height="48" rx="2"/><rect x="28" y="8" width="8" height="48" rx="2"/><rect x="44" y="8" width="8" height="48" rx="2"/></svg>',
        start: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M6 26h30V12l22 20-22 20V38H6z"/></svg>',
        gotojail: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M4 26h20v-9l16 15-16 15v-9H4z"/><rect x="44" y="8" width="6" height="48" rx="2"/><rect x="54" y="8" width="6" height="48" rx="2"/></svg>',
        star: '<svg viewBox="0 0 64 64" width="34" height="34" ' + ICO + '><path d="M18 18h28v28H18z"/><path d="M18 18h28v28H18z" transform="rotate(45 32 32)"/></svg>'
    };
    function cellIcon(c) { return ICONS[c.t === "p" ? "home" : (c.ic || "star")] || ICONS.star; }

    /* ---------------- الستايل (مواصفة v2) ---------------- */
    var CSS = "" +
        ".bank-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9000;direction:rtl;overflow:hidden;color:#F7F1E3;" +
        "background:radial-gradient(ellipse at 50% 45%,#16224A 0%,#0B1226 45%,#05070A 100%)}" +
        "body.perf .bank-root{background:radial-gradient(ellipse at 50% 45%,#16224A 0%,#0B1226 45%,#05070A 100%)}" +
        /* ---- شريط اللاعبين ---- */
        ".bank-bar{position:absolute;left:0;top:0;width:1920px;height:120px;box-sizing:border-box;" +
        "background:linear-gradient(180deg,#0A0F1E,#05070A);border-bottom:2px solid rgba(232,200,106,.35)}" +
        ".bank-player{position:absolute;top:10px;width:880px;height:100px;box-sizing:border-box;border-radius:24px;border:4px solid rgba(255,255,255,.12);" +
        "background:rgba(255,255,255,.05);display:flex;align-items:center;gap:18px;padding:0 22px}" +
        ".bank-player.is-cur{border-color:#F2D492;background:linear-gradient(90deg,rgba(232,200,106,.28),rgba(232,200,106,.10))}" +
        ".bank-av{flex:0 0 auto;width:68px;height:68px;border-radius:50%;border:4px solid #F7F1E3;box-sizing:border-box;" +
        "display:flex;align-items:center;justify-content:center;font-size:36px;font-weight:800;color:#0B0F18}" +
        ".bank-pname{flex:0 0 auto;display:flex;flex-direction:column;gap:2px;min-width:0;max-width:300px}" +
        ".bank-pname b{font-size:36px;font-weight:800;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".bank-pname span{font-size:28px;color:#C9BFA9;line-height:1.1}" +
        ".bank-money{margin-inline-start:auto;display:flex;flex-direction:column;align-items:flex-end;gap:0}" +
        ".bank-money b{font-size:48px;font-weight:800;color:#E8C86A;line-height:1.05;font-variant-numeric:tabular-nums}" +
        ".bank-money span{font-size:28px;color:#C9BFA9;line-height:1.05}" +
        ".bank-money.up b{color:#3DDC97}.bank-money.down b{color:#FF6B6B}" +
        ".bank-turn{flex:0 0 auto;width:160px;height:44px;border-radius:14px;background:#E8C86A;color:#1A1405;" +
        "font-size:28px;font-weight:800;display:flex;align-items:center;justify-content:center}" +
        /* ---- اللوحة ---- */
        ".bank-board{position:absolute;left:40px;top:140px;width:1840px;height:920px}" +
        ".bank-cell{position:absolute;box-sizing:border-box;border-radius:14px;border:2px solid rgba(232,200,106,.5);overflow:hidden;" +
        "background:linear-gradient(160deg,rgba(255,255,255,.13),rgba(255,255,255,.04));box-shadow:inset 0 2px 0 rgba(255,255,255,.14);" +
        "display:flex;align-items:center;justify-content:center}" +
        ".bank-cell.corner{background:linear-gradient(160deg,rgba(232,200,106,.30),rgba(232,200,106,.08));border-color:#E8C86A}" +
        ".bank-cell.is-here{border:4px solid #F2D492;background:linear-gradient(160deg,rgba(242,212,146,.38),rgba(242,212,146,.12))}" +
        ".bank-cell__in{display:flex;align-items:center;justify-content:center;width:100%;padding:8px 10px;box-sizing:border-box;gap:14px}" +
        ".bank-cell.v .bank-cell__in{flex-direction:column;gap:6px}" +
        ".bank-cell__tx{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;flex:1}" +
        ".bank-cell.h .bank-cell__tx{align-items:flex-start}" +
        ".bank-cell__nm{font-size:28px;font-weight:700;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}" +
        ".bank-cell.corner .bank-cell__nm{font-size:32px;font-weight:800}" +
        ".bank-cell__pr{font-size:28px;font-weight:800;color:#E8C86A;line-height:1.1;font-variant-numeric:tabular-nums}" +
        ".bank-medal{flex:0 0 auto;width:60px;height:60px;border-radius:50%;box-sizing:border-box;border:3px solid #FFF3C9;" +
        "background:radial-gradient(circle at 35% 30%,#FBE7A8,#E8C86A 55%,#A8802C);display:flex;align-items:center;justify-content:center}" +
        ".bank-medal svg{width:34px;height:34px}" +
        ".bank-cell.corner .bank-medal{width:72px;height:72px}" +
        ".bank-cell.corner .bank-medal svg{width:42px;height:42px}" +
        ".bank-medal.lite{background:radial-gradient(circle at 35% 30%,#FFFFFF,#E7DFC9 55%,#A89E80)}" +
        ".bank-strip{position:absolute;background:#C9BFA9}" +
        ".bank-strip.t{left:0;right:0;top:0;height:14px}" +
        ".bank-strip.b{left:0;right:0;bottom:0;height:14px}" +
        ".bank-strip.l{left:0;top:0;bottom:0;width:14px}" +
        ".bank-strip.r{right:0;top:0;bottom:0;width:14px}" +
        ".bank-piece{position:absolute;width:46px;height:46px;border-radius:50%;border:4px solid #F7F1E3;box-sizing:border-box;" +
        "display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:#0B0F18;line-height:1;z-index:5}" +
        /* ---- اللوحة الوسطى ---- */
        ".bank-center{position:absolute;left:230px;top:160px;width:1380px;height:600px;box-sizing:border-box;border-radius:28px;" +
        "border:2px solid rgba(232,200,106,.45);background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(255,255,255,.04));" +
        "backdrop-filter:blur(12px);box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}" +
        "body.perf .bank-center{backdrop-filter:none;background:rgba(16,24,48,.85)}" +
        ".bank-dice{position:absolute;right:40px;top:30px;width:520px;height:460px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}" +
        ".bank-dice__pair{display:flex;gap:40px}" +
        ".bank-die{width:150px;height:150px;border-radius:28px;background:linear-gradient(160deg,#FFFFFF,#E9E0C8);position:relative;box-shadow:0 6px 0 #8F7A3E}" +
        ".bank-die i{position:absolute;width:26px;height:26px;border-radius:50%;background:#0B0F18;margin:-13px 0 0 -13px}" +
        ".bank-dice__lbl{font-size:28px;color:#C9BFA9;margin-top:16px}" +
        ".bank-dice__sum{font-size:72px;font-weight:800;color:#F2D492;line-height:1;font-variant-numeric:tabular-nums}" +
        ".bank-hint{position:absolute;left:0;right:0;bottom:8px;height:70px;display:flex;align-items:center;justify-content:center;" +
        "font-size:30px;font-weight:700;color:#E8C86A;line-height:1.2}" +
        /* ---- الكارت ---- */
        ".bank-card{position:absolute;left:40px;top:24px;width:780px;height:440px;box-sizing:border-box;border-radius:24px;overflow:hidden;" +
        "border:2px solid rgba(232,200,106,.6);background:rgba(5,7,10,.55);display:flex;flex-direction:column}" +
        ".bank-card__head{flex:0 0 88px;display:flex;align-items:center;justify-content:space-between;padding:0 30px;box-sizing:border-box;" +
        "font-size:40px;font-weight:800;line-height:1.1}" +
        ".bank-card__body{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;" +
        "padding:14px 32px;box-sizing:border-box;text-align:center}" +
        ".bank-card__city{font-size:48px;font-weight:800;line-height:1.15}" +
        ".bank-card__grp{font-size:30px;color:#C9BFA9;line-height:1.2}" +
        ".bank-card__amt{font-size:60px;font-weight:800;color:#E8C86A;line-height:1.05;font-variant-numeric:tabular-nums}" +
        ".bank-card__txt{font-size:40px;font-weight:700;line-height:1.3}" +
        ".bank-card__note{font-size:30px;color:#C9BFA9;line-height:1.25}" +
        ".bank-card__amt.up{color:#3DDC97}.bank-card__amt.down{color:#FF6B6B}" +
        ".bank-btns{flex:0 0 104px;display:flex;gap:40px;justify-content:center;align-items:center}" +
        ".bank-btn{width:350px;height:88px;box-sizing:border-box;border-radius:22px;border:4px solid rgba(232,200,106,.55);" +
        "background:rgba(255,255,255,.08);color:#F7F1E3;font-size:40px;font-weight:800;display:flex;align-items:center;justify-content:center}" +
        ".bank-btn.primary{background:linear-gradient(160deg,#F2D492,#D1A94A);color:#1A1405;border-color:transparent}" +
        ".bank-btn.focus{border:4px solid #FFFFFF;background:#F2D492;color:#1A1405}" +
        /* ---- شاشة البداية ---- */
        ".bank-start-wrap{position:absolute;left:0;top:0;right:0;bottom:0}" +
        ".bank-start{position:absolute;left:160px;top:90px;width:1600px;height:900px;box-sizing:border-box;border-radius:32px;" +
        "border:2px solid rgba(232,200,106,.45);background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(255,255,255,.04));padding:36px 60px}" +
        ".bank-start__star{display:flex;justify-content:center}" +
        ".bank-start__title{font-size:72px;font-weight:800;color:#F2D492;text-align:center;line-height:1.15;margin-top:8px}" +
        ".bank-start__rule{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:12px}" +
        ".bank-start__rule span{display:block;width:260px;height:3px;background:#E8C86A}" +
        ".bank-start__rule i{display:block;width:8px;height:8px;border-radius:50%;background:#E8C86A}" +
        ".bank-cols{display:flex;gap:80px;margin-top:34px}" +
        ".bank-col{flex:1;min-width:0}" +
        ".bank-col__t{font-size:40px;font-weight:800;color:#E8C86A;line-height:1.2}" +
        ".bank-name{margin-top:14px;width:100%;height:104px;box-sizing:border-box;border:2px solid rgba(232,200,106,.35);border-radius:20px;" +
        "background:rgba(255,255,255,.05);display:flex;align-items:center;justify-content:center;gap:16px;font-size:44px;font-weight:800}" +
        ".bank-name i{display:block;width:26px;height:26px;border-radius:50%}" +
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
        ".bank-start__go{position:absolute;left:520px;top:770px;width:560px;height:112px;border-radius:24px;box-sizing:border-box;" +
        "background:linear-gradient(160deg,#F2D492,#D1A94A);color:#1A1405;font-size:40px;font-weight:800;" +
        "display:flex;align-items:center;justify-content:center;border:4px solid transparent}" +
        ".bank-start__go.focus{border-color:#FFFFFF;background:#F2D492}" +
        ".bank-start__go.is-off{background:rgba(255,255,255,.04);color:#8A8272;border-color:transparent}" +
        /* ---- الكيبورد ---- */
        ".bank-kb{position:absolute;left:0;top:296px;width:1600px;height:580px}" +
        ".bank-kb__show{height:96px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:52px;font-weight:800}" +
        ".bank-kb__cur{display:block;width:4px;height:56px;background:#E8C86A}" +
        ".bank-kb__grid{display:flex;flex-direction:column;gap:12px;align-items:center}" +
        ".bank-kb__row{display:flex;gap:12px;justify-content:center}" +
        ".bank-key{width:128px;height:104px;box-sizing:border-box;border:4px solid transparent;border-radius:16px;background:rgba(255,255,255,.06);" +
        "display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:700;color:#F7F1E3}" +
        ".bank-key.focus{border-color:#F2D492;background:rgba(232,200,106,.22);color:#fff}" +
        ".bank-key--wide{width:300px;font-size:40px}" +
        ".bank-key--space{width:520px;font-size:40px}" +
        ".bank-key--go{width:300px;font-size:40px;background:linear-gradient(160deg,#F2D492,#D1A94A);color:#1A1405}" +
        ".bank-key--go.focus{background:#F2D492;border-color:#FFFFFF}" +
        ".bank-kb__hint{text-align:center;font-size:30px;font-weight:700;color:#E8C86A;margin-top:10px}" +
        ".bank-hide{display:none}";

    /* ---------------- هندسة اللوحة ---------------- */
    /* 0 ركن أسفل يمين، 1-6 أسفل، 7 ركن أسفل شمال، 8-13 شمال، 14 ركن أعلى شمال،
       15-20 أعلى، 21 ركن أعلى يمين، 22-27 يمين. الحركة عكس عقارب الساعة. */
    function geo(i) {
        if (i === 0) return { x: 1610, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom", corner: 1 };
        if (i <= 6) return { x: 1610 - i * 230, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom" };
        if (i === 7) return { x: 0, y: 760, w: 230, h: 160, v: 1, edge: "t", side: "bottom", corner: 1 };
        if (i <= 13) return { x: 0, y: 160 + (13 - i) * 100, w: 230, h: 100, v: 0, edge: "r", side: "left" };
        if (i === 14) return { x: 0, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top", corner: 1 };
        if (i <= 20) return { x: (i - 14) * 230, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top" };
        if (i === 21) return { x: 1610, y: 0, w: 230, h: 160, v: 1, edge: "b", side: "top", corner: 1 };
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
            over: false, flash: [0, 0],
            players: [0, 1].map(function (k) {
                return { name: pname(k), color: k, money: START_MONEY, pos: 0, jail: false, out: false };
            }) };
    }
    function save() {
        if (!st || st.phase === "start") return;
        lsSet(SAVE_KEY, { players: st.players, cur: st.cur, owned: st.owned, msg: st.msg, log: st.log.slice(0, 6), phase: st.phase === "over" ? "over" : "roll" });
    }
    function loadSaved() {
        var s = lsGet(SAVE_KEY, null);
        if (!s || !s.players || s.players.length !== 2) return null;
        if (s.phase === "over") return null;
        var n = newState();
        n.players = s.players;
        /* مفيش إدخال أسماء بقى: أي لعبة محفوظة قديمة تتظبط على «لاعب ١» و«لاعب ٢» */
        for (var q = 0; q < n.players.length; q++) n.players[q].name = pname(q);
        n.cur = s.cur | 0; n.owned = s.owned || {}; n.msg = s.msg || ""; n.log = s.log || [];
        n.phase = "roll";
        return n;
    }
    function P() { return st.players[st.cur]; }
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
            var c = BOARD[i], g = geo(i), cell = el("div", "bank-cell " + (g.v ? "v" : "h") + (g.corner ? " corner" : ""));
            cell.style.left = g.x + "px"; cell.style.top = g.y + "px";
            cell.style.width = g.w + "px"; cell.style.height = g.h + "px";
            var strip = el("div", "bank-strip " + g.edge);
            if (c.t === "p" || c.t === "transport") strip.style.background = GRP[c.grp] || "#C9BFA9";
            else strip.className = "bank-strip bank-hide";
            cell.appendChild(strip);
            var inn = el("div", "bank-cell__in");
            var lite = (c.t === "chance" || c.t === "chest" || c.t === "tax");
            inn.innerHTML = '<div class="bank-medal' + (lite ? " lite" : "") + '">' + cellIcon(c) + "</div>" +
                '<div class="bank-cell__tx"><div class="bank-cell__nm">' +
                esc(g.v ? cellName(c) : cellShort(c)) + "</div>" +
                (c.price ? '<div class="bank-cell__pr">' + num(c.price) + "</div>" : "") + "</div>";
            cell.appendChild(inn);
            boardEl.appendChild(cell);
            cells.push(cell);
        }
        var ctr = el("div", "bank-center");
        boardEl.appendChild(ctr);
    }

    /* القطع بتحل مكان الميدالية بالظبط: فوق في الخانات الرأسية، على اليمين في الأفقية، ومتداخلة ١٤px */
    function piecePos(g, k, both) {
        var o = { left: "", right: "", top: "", bottom: "" };
        if (g.v) {
            o.top = g.corner ? "14px" : "8px";
            o.left = (both ? (k === 0 ? g.w / 2 - 54 : g.w / 2 - 8) : g.w / 2 - 23) + "px";
        } else {
            o.right = "10px";
            o.top = (both ? (k === 0 ? 3 : 43) : 23) + "px";
        }
        return o;
    }

    /* ---------------- الرسم ---------------- */
    function paint() {
        if (!root || !st) return;
        var onStart = st.phase === "start";
        barEl.style.display = onStart ? "none" : "block";
        boardEl.style.display = onStart ? "none" : "block";
        startEl.style.display = onStart ? "block" : "none";
        if (onStart) { paintStart(); return; }
        paintBar(); paintBoard(); paintCenter();
    }

    function paintBar() {
        var h = "", k;
        for (k = 0; k < 2; k++) {
            var p = st.players[k], own = 0;
            Object.keys(st.owned).forEach(function (key) { if (st.owned[key] === k) own++; });
            var cur = k === st.cur;
            h += '<div class="bank-player' + (cur ? " is-cur" : "") + '" style="' + (k === 0 ? "right" : "left") + ':40px">' +
                '<span class="bank-av" style="background:' + PCOL[p.color % PCOL.length] + '">' + num(st.players.indexOf(p) + 1) + "</span>" +
                '<span class="bank-pname"><b>' + esc(p.name) + "</b><span>" + num(own) + " " + esc(T("عقارات", "properties")) + "</span></span>" +
                (cur ? '<span class="bank-turn">' + esc(T("دورك", "your turn")) + "</span>" : "") +
                '<span class="bank-money' + (st.flash[k] === 1 ? " up" : (st.flash[k] === -1 ? " down" : "")) + '"><b>' + num(p.money) + "</b>" +
                "<span>" + esc(T("الرصيد", "balance")) + "</span></span></div>";
        }
        barEl.innerHTML = h;
    }

    function paintBoard() {
        var i, k;
        for (i = 0; i < BOARD.length; i++) {
            var cell = cells[i], g = geo(i), ow = st.owned[i];
            var here = [];
            for (k = 0; k < 2; k++) if (st.players[k].pos === i) here.push(k);
            cell.classList.toggle("is-here", here.length > 0);
            cell.style.borderColor = ow != null ? PCOL[st.players[ow].color % PCOL.length] : "";
            cell.style.borderWidth = ow != null ? "4px" : "";
            var medal = cell.querySelector(".bank-medal");
            if (medal) {
                medal.style.borderColor = ow != null ? PCOL[st.players[ow].color % PCOL.length] : "";
                medal.style.borderWidth = ow != null ? "6px" : "";
                medal.style.visibility = here.length ? "hidden" : "visible";
            }
            var old = cell.querySelectorAll(".bank-piece"), j;
            for (j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);
            here.forEach(function (kk) {
                var pc = el("div", "bank-piece", num(kk + 1));
                var pos = piecePos(g, kk, here.length > 1);
                pc.style.background = PCOL[st.players[kk].color % PCOL.length];
                if (pos.left) pc.style.left = pos.left;
                if (pos.right) pc.style.right = pos.right;
                if (pos.top) pc.style.top = pos.top;
                if (pos.bottom) pc.style.bottom = pos.bottom;
                pc.style.zIndex = kk === st.cur ? 6 : 5;
                cell.appendChild(pc);
            });
        }
    }

    function dieHtml(v) {
        var PIPS = { 1: [[50, 50]], 2: [[30, 30], [70, 70]], 3: [[30, 30], [50, 50], [70, 70]],
            4: [[30, 30], [70, 30], [30, 70], [70, 70]], 5: [[30, 30], [70, 30], [50, 50], [30, 70], [70, 70]],
            6: [[30, 30], [70, 30], [30, 50], [70, 50], [30, 70], [70, 70]] };
        return '<div class="bank-die">' + (PIPS[v] || PIPS[1]).map(function (p) {
            return '<i style="left:' + p[0] + "%;top:" + p[1] + '%"></i>';
        }).join("") + "</div>";
    }

    var HEADS = {
        buy: { bg: "linear-gradient(160deg,#F2D492,#D1A94A)", fg: "#1A1405", t: T("فرصة شراء", "For sale") },
        rent: { bg: "linear-gradient(160deg,#8E96A8,#5C6475)", fg: "#FFFFFF", t: T("إيجار", "Rent") },
        chance: { bg: "linear-gradient(160deg,#7C5CFF,#5238C8)", fg: "#FFFFFF", t: T("حظ", "Chance") },
        chest: { bg: "linear-gradient(160deg,#3DDC97,#1FA06A)", fg: "#05100B", t: T("صندوق الكنز", "Treasure") },
        tax: { bg: "linear-gradient(160deg,#FF6B6B,#C93A3A)", fg: "#FFFFFF", t: T("ضريبة", "Tax") },
        jail: { bg: "#2A2F3E", fg: "#F2D492", t: T("في السجن", "In jail") },
        over: { bg: "linear-gradient(160deg,#F2D492,#D1A94A)", fg: "#1A1405", t: T("خلصت اللعبة", "Game over") },
        exit: { bg: "#2A2F3E", fg: "#F2D492", t: T("خروج", "Exit") },
        none: { bg: "rgba(232,200,106,.16)", fg: "#E8C86A", t: T("ملخص الدور", "Turn summary") }
    };

    function cardHtml() {
        var c = st.card, H = HEADS[c ? c.kind : "none"] || HEADS.none;
        var body = "";
        if (!c) body = '<div class="bank-card__txt">' + esc(st.msg) + "</div>";
        else if (c.kind === "buy") {
            body = '<div class="bank-card__city">' + esc(c.city) + "</div>" +
                (c.grp ? '<div class="bank-card__grp">' + esc(c.grp) + "</div>" : "") +
                '<div class="bank-card__amt">' + num(c.price) + "</div>" +
                '<div class="bank-card__note">' + esc(T("رصيدك بعد الشراء: ", "Your balance after: ") + num(c.after)) + "</div>";
        } else if (c.kind === "rent") {
            body = '<div class="bank-card__city">' + esc(c.city) + "</div>" +
                '<div class="bank-card__txt">' + esc(T("تدفع ", "You pay ") + num(c.price) + T(" لـ ", " to ") + c.owner) + "</div>";
        } else if (c.kind === "tax") {
            body = '<div class="bank-card__txt">' + esc(T("ادفع ", "Pay ") + num(c.price)) + "</div>";
        } else if (c.kind === "chance" || c.kind === "chest") {
            body = '<div class="bank-card__txt">' + esc(c.text) + "</div>" +
                (c.amount != null ? '<div class="bank-card__amt ' + (c.amount > 0 ? "up" : "down") + '">' +
                    (c.amount > 0 ? "+" : "-") + num(Math.abs(c.amount)) + "</div>" : "");
        } else if (c.kind === "jail") {
            body = '<div class="bank-card__txt">' + esc(c.text) + "</div>";
        } else if (c.kind === "over") {
            body = '<div class="bank-card__city">' + esc(c.text) + "</div>" + (c.sub ? '<div class="bank-card__note">' + esc(c.sub) + "</div>" : "");
        } else if (c.kind === "exit") {
            body = '<div class="bank-card__txt">' + esc(c.text) + "</div>" + (c.sub ? '<div class="bank-card__note">' + esc(c.sub) + "</div>" : "");
        }
        var head = '<div class="bank-card__head" style="background:' + H.bg + ";color:" + H.fg + '">' + esc(H.t) +
            (c && c.badge ? "<span>" + esc(c.badge) + "</span>" : "") + "</div>";
        return '<div class="bank-card">' + head + '<div class="bank-card__body">' + body + "</div>" + btnsHtml() + "</div>";
    }

    function btnsHtml() {
        var c = st.card;
        if (!c || !c.btns || !c.btns.length) return "";
        return '<div class="bank-btns">' + c.btns.map(function (b, i) {
            return '<div class="bank-btn' + (b.primary ? " primary" : "") + (st.btn === i ? " focus" : "") + '">' + esc(b.label) + "</div>";
        }).join("") + "</div>";
    }

    function paintCenter() {
        var ctr = boardEl.querySelector(".bank-center");
        if (!ctr) return;
        var sum = st.dice[0] + st.dice[1];
        var showRoll = (st.phase === "roll" || st.phase === "end") && !(st.card && st.card.btns && st.card.btns.length);
        var rollLabel = st.phase === "end" ? T("كمّل الدور", "Next turn") : T("ارمِ النرد", "Roll the dice");
        var diceBtn = showRoll ? '<div class="bank-btn primary' + (st.btn === 0 ? " focus" : "") +
            '" style="width:350px;height:88px;margin-top:10px">' + esc(rollLabel) + "</div>" : "";
        ctr.innerHTML = cardHtml() +
            '<div class="bank-dice"><div class="bank-dice__pair">' + dieHtml(st.dice[0]) + dieHtml(st.dice[1]) + "</div>" +
            '<div class="bank-dice__lbl">' + esc(T("المجموع", "Total")) + "</div>" +
            '<div class="bank-dice__sum">' + num(sum) + "</div>" + diceBtn + "</div>" +
            '<div class="bank-hint">' + esc(T("الأسهم للتنقل • OK للاختيار • رجوع للخروج", "Arrows to move • OK to choose • Back to exit")) + "</div>";
    }

    /* ---------------- شاشة البداية ---------------- */
    var STAR8 = '<svg viewBox="0 0 64 64" width="40" height="40" fill="none" stroke="#F2D492" stroke-width="3">' +
        '<path d="M18 18h28v28H18z"/><path d="M18 18h28v28H18z" transform="rotate(45 32 32)"/></svg>';

    /* الأسماء ثابتة «لاعب ١» و«لاعب ٢» (طلب المستخدم: مفيش إدخال أسماء)، واللي بيتختار هو اللون بس */
    function swatchHtml(k) {
        var p = st.players[k], oth = st.players[1 - k], h = "", i;
        for (i = 0; i < PCOL.length; i++) {
            var taken = oth.color === i, sel = p.color === i;
            h += '<div class="bank-sw__w"><div class="bank-sw__c' + (sel ? " sel" : "") + (taken ? " taken" : "") +
                (st.focus === k && sel ? " focus" : "") + '" style="background:' + PCOL[i] + '"><b></b></div>' +
                '<div class="bank-sw__l">' + (taken ? esc(T("مأخوذ", "taken")) : "") + "</div></div>";
        }
        return '<div class="bank-sw">' + h + "</div>";
    }

    function paintStart() {
        var h = '<div class="bank-start__star">' + STAR8 + "</div>" +
            '<div class="bank-start__title">' + esc(T("بنك الحظ", "Bank El-Haz")) + "</div>" +
            '<div class="bank-start__rule"><i></i><span></span><i></i></div><div class="bank-cols">', k;
        for (k = 0; k < 2; k++) {
            h += '<div class="bank-col"><div class="bank-col__t">' + esc(T("اللاعب ", "Player ") + num(k + 1)) + "</div>" +
                '<div class="bank-name"><i style="background:' + PCOL[st.players[k].color % PCOL.length] + '"></i>' +
                esc(st.players[k].name) + "</div>" +
                swatchHtml(k) + "</div>";
        }
        h += "</div>";
        h += '<div class="bank-start__go' + (st.focus === 2 ? " focus" : "") + '">' +
            esc(T("ابدأ اللعب", "Start playing")) + "</div>";
        startEl.innerHTML = '<div class="bank-start">' + h + "</div>";
    }

    function canStart() {
        return st.players[0].color !== st.players[1].color;
    }

    /* ---------------- اللعب ---------------- */
    function addMoney(p, d, k) {
        p.money += d;
        if (k != null) {
            st.flash[k] = d > 0 ? 1 : -1;
            later(function () { if (st) { st.flash[k] = 0; paint(); } }, 1200);
        }
    }
    function broke() {
        var k;
        for (k = 0; k < 2; k++) {
            if (st.players[k].money < 0) {
                st.players[k].out = true;
                st.over = true; st.phase = "over";
                st.card = { kind: "over", text: st.players[1 - k].name + " " + T("كسب", "wins"),
                    sub: T("الرصيد خلص على ", "Out of money: ") + st.players[k].name,
                    btns: [{ label: T("لعبة جديدة", "New game"), primary: 1, act: "again" }] };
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
            st.phase = "end"; st.card = null; st.btn = 0;
            say(p.name + ": " + num(st.dice[0]) + " + " + num(st.dice[1]) + " · " + T("محتاج دبل عشان تخرج", "You need a double to get out"), true);
            paint(); save();
            return;
        }
        if (jail) p.jail = false;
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

    function jailCard() {
        st.phase = "jail"; st.btn = 0;
        st.card = { kind: "jail", text: T("ارمِ النرد للخروج، أو ادفع ", "Roll to get out, or pay ") + num(JAIL_PAY),
            btns: [{ label: T("ارمِ النرد", "Roll"), primary: 1, act: "jailroll" }, { label: T("ادفع ", "Pay ") + num(JAIL_PAY), act: "jailpay" }] };
        paint(); save();
    }

    function land() {
        var p = P(), c = BOARD[p.pos], ow = st.owned[p.pos];
        if (c.t === "p" || c.t === "transport") {
            if (ow == null) {
                st.phase = "buy";
                st.card = { kind: "buy", city: cellName(c), grp: c.grp ? (GRPLBL[c.grp] || "") : "", price: c.price,
                    after: p.money - c.price,
                    btns: [{ label: T("اشترِ", "Buy"), primary: 1, act: "buy" }, { label: T("تجاهل", "Ignore"), act: "pass" }] };
                st.btn = 0; paint(); save(); return;
            }
            if (ow === st.cur) {
                st.phase = "end"; st.card = null;
                say(p.name + ": " + T("وقفت على أرضك", "You landed on your own land"), true);
                paint(); save(); return;
            }
            st.phase = "rent";
            st.card = { kind: "rent", city: cellName(c), price: rentOf(c), owner: st.players[ow].name,
                btns: [{ label: T("ادفع", "Pay"), primary: 1, act: "rent" }] };
            st.btn = 0; paint(); save(); return;
        }
        if (c.t === "chance" || c.t === "chest") {
            var deck = c.t === "chance" ? CHANCE : CHEST, cd = deck[Math.floor(Math.random() * deck.length)];
            st.pending = cd; st.phase = c.t;
            st.card = { kind: c.t, text: ar() ? cd.ar : cd.en, amount: cd.d != null ? cd.d : null,
                btns: [{ label: T("تمام", "OK"), primary: 1, act: "card" }] };
            st.btn = 0; paint(); save(); return;
        }
        if (c.t === "tax") {
            st.phase = "tax";
            st.card = { kind: "tax", price: c.price, btns: [{ label: T("ادفع", "Pay"), primary: 1, act: "tax" }] };
            st.btn = 0; paint(); save(); return;
        }
        if (c.t === "gotojail") {
            p.pos = 7; p.jail = true;
            say(p.name + ": " + T("اتنقل للسجن", "Moved to jail"), true);
            jailCard(); return;
        }
        st.phase = "end"; st.card = null;
        say(p.name + ": " + cellName(c), true);
        paint(); save();
    }

    function act(a) {
        var p = P(), c = BOARD[p.pos];
        if (a === "buy") {
            if (p.money >= c.price) {
                addMoney(p, -c.price, st.cur); st.owned[p.pos] = st.cur;
                say(p.name + ": " + T("اشتري ", "Bought ") + cellName(c), true);
            } else say(T("معاكش تمنها", "You cannot afford it"), true);
            st.card = null;
            if (broke()) return;
            st.phase = "end"; st.btn = 0; paint(); save(); return;
        }
        if (a === "pass") { say(p.name + ": " + T("تجاهل ", "Ignored ") + cellName(c), true); st.card = null; st.phase = "end"; st.btn = 0; paint(); save(); return; }
        if (a === "rent") {
            var ow = st.owned[p.pos], amt = rentOf(c);
            addMoney(p, -amt, st.cur); addMoney(st.players[ow], amt, ow);
            say(p.name + ": " + T("دفع إيجار ", "Paid rent ") + num(amt) + " → " + st.players[ow].name, true);
            st.card = null;
            if (broke()) return;
            st.phase = "end"; st.btn = 0; paint(); save(); return;
        }
        if (a === "tax") {
            addMoney(p, -c.price, st.cur);
            say(p.name + ": " + T("دفع ", "Paid ") + num(c.price), true);
            st.card = null;
            if (broke()) return;
            st.phase = "end"; st.btn = 0; paint(); save(); return;
        }
        if (a === "card") {
            var cd = st.pending || {}; st.pending = null; st.card = null;
            if (cd.d != null) {
                addMoney(p, cd.d, st.cur);
                say(p.name + ": " + (cd.d > 0 ? "+" : "-") + num(Math.abs(cd.d)), true);
                if (broke()) return;
            }
            if (cd.jail) { p.pos = 7; p.jail = true; jailCard(); return; }
            if (cd.mv) {
                var steps = Math.abs(cd.mv), dir = cd.mv > 0 ? 1 : -1;
                st.phase = "move"; st.btn = 0; paint();
                (function hop2() {
                    if (!st || st.phase !== "move") return;
                    if (steps <= 0) { land(); return; }
                    p.pos = stepFrom(p.pos, dir); steps--;
                    if (p.pos === 0) addMoney(p, PASS_START, st.cur);
                    paint(); later(hop2, 220);
                })();
                return;
            }
            st.phase = "end"; st.btn = 0; paint(); save(); return;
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
        if (a === "exit") { close(); return; }
        if (a === "keep") { st.phase = st.prevPhase || "roll"; st.card = null; st.btn = 0; paint(); return; }
    }

    function nextTurn() {
        st.card = null; st.btn = 0; st.pending = null;
        st.cur = 1 - st.cur;
        var p = P();
        if (p.jail) { jailCard(); return; }
        st.phase = "roll";
        say(p.name + ": " + T("ارمِ النرد", "Roll the dice"), true);
        paint(); save();
    }

    function askExit() {
        if (st.phase === "over") { close(); return; }
        st.prevPhase = st.phase;
        st.phase = "exit";
        st.card = { kind: "exit", text: T("تخرج من اللعبة؟", "Leave the game?"),
            sub: T("اللعبة محفوظة، هتكمل من مكانها", "The game is saved; you can resume"),
            btns: [{ label: T("أيوه اخرج", "Yes, leave"), primary: 1, act: "exit" }, { label: T("كمّل", "Keep playing"), act: "keep" }] };
        st.btn = 0;
        paint();
    }

    /* ---------------- الريموت ---------------- */
    function startKey(c, K) {
        if (c === K.ENTER) { if (st.focus === 2) startGame(); return; }
        if (c === K.LEFT || c === K.RIGHT) {
            if (st.focus === 0 || st.focus === 1) {
                var k = st.focus, oth = st.players[1 - k].color, dir = c === K.RIGHT ? -1 : 1, i;
                for (i = 1; i <= PCOL.length; i++) {
                    var cand = ((st.players[k].color + dir * i) % PCOL.length + PCOL.length) % PCOL.length;
                    if (cand !== oth) { st.players[k].color = cand; break; }
                }
                paint();
            }
            return;
        }
        if (c === K.DOWN) { st.focus = (st.focus + 1) % 3; paint(); return; }
        if (c === K.UP) { st.focus = (st.focus + 2) % 3; paint(); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) close();
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY || {};
        if (!st) return;
        e.preventDefault(); e.stopPropagation();
        var back = c === K.RETURN || c === K.ESC || c === K.BACKSPACE;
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
