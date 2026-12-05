/* ============================================================
   support-page.js — Settings > Support > Contact Support.

   The address in letters big enough to read across a room, a QR of
   mailto:<address> under it, and one line asking the viewer to scan it with a
   phone camera: the screen cannot open a mailto link, so the phone does the
   writing. The remote only opens this page and closes it (Back): there is no
   row to walk and nothing to press, so nothing scales when it opens.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL;

    var root = null, nav = null, openFlag = false;

    /* The address is kept in js/site-config.js (support.mail), so it is changed in one place. */
    function mail() {
        var s = (global.APL_SITE && global.APL_SITE.support) || {};
        return String(s.mail || "support@salahlauncher.anonaddy.me");
    }

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function build() {
        root = el("section", "aplpage aplpage--support");
        /* the pane is the Settings window's own element, class for class: the same gradient, blur(40px) saturate(1.5),
           and the same .perf / .theme-light fallbacks, with nothing redefined here */
        root.appendChild(el("div", "settings__bg"));

        var head = el("div", "aplpage__head"), wrap = el("div", "aplpage__titlewrap");
        wrap.appendChild(el("h1", "aplpage__title", APL.t("Contact Support")));
        wrap.appendChild(el("p", "aplpage__sub", APL.t("Write to us about a problem, a suggestion or a question about Salah Launcher.")));
        head.appendChild(wrap);

        var body = el("div", "aplpage__body"), card = el("div", "supportcard");
        card.appendChild(el("div", "supportcard__mail", mail()));
        var rule = el("div", "supportcard__rule");
        rule.appendChild(el("span", "supportcard__dot"));
        card.appendChild(rule);
        var qr = el("div", "supportcard__qr");
        if (APL.qr) qr.appendChild(APL.qr.canvas("mailto:" + mail(), 360));
        card.appendChild(qr);
        card.appendChild(el("p", "supportcard__scan",
            APL.t("Scan the code with your phone's camera: the mail app opens with our address ready to write.")));
        card.appendChild(el("p", "supportcard__note",
            APL.t("The screen cannot send email by itself, so the code is for your phone.")));
        body.appendChild(card);

        root.appendChild(head);
        root.appendChild(body);
        root.appendChild(el("p", "aplpage__hint", APL.t("Back closes this page.")));
        document.body.appendChild(root);

        nav = new APL.Nav({ onBack: close });
        nav.setTiles([]);      /* no row to walk: OK does nothing, Back closes */
    }

    function open() {
        if (!root) build();
        openFlag = true;
        root.classList.add("is-open");
        document.body.classList.add("has-aplpage");
        APL.pushNav(nav);
    }

    function close() {
        if (!openFlag) return;
        openFlag = false;
        root.classList.remove("is-open");
        document.body.classList.remove("has-aplpage");
        APL.popNav(nav);
    }

    APL.supportPage = { open: open, close: close, isOpen: function () { return openFlag; } };
})(window);
