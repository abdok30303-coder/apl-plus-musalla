/* ============================================================
   safe-store.js — a full browser storage no longer loses a save silently (v1.2.102). Loaded right after errlog.js.

   Before: every `localStorage.setItem` in the launcher sat in its own try/catch, so when the storage was
   full the write simply failed and nothing told anyone (a task or a setting could be lost without a trace).

   Now: ONLY when a write fails because the storage is full, this layer
     1. frees space by removing two things that are rebuilt by themselves — the Error Log copy
        ("apl.errlog") and the last weather snapshot ("apl.weather.last", fetched again at the next refresh),
        one at a time, trying the write again after each;
     2. if the write still does not fit, throws the SAME error as before, so every caller behaves exactly
        as it did (their own try/catch);
     3. in both cases the Error Log gets one line ("storage full ..."), so it can be read in Settings;
     4. when the write still does not fit, the viewer is told once per session in plain words (audit B43).
   Nothing else is touched: no user data (tasks, settings, backups, profiles, icons, prayer data) is ever
   removed, and a write that succeeds goes through unchanged.
   ============================================================ */
(function (global) {
    "use strict";
    if (global.__aplSafeStore) return;
    var proto = null, orig = null;
    try { proto = global.Storage && global.Storage.prototype; orig = proto && proto.setItem; } catch (e0) {}
    if (!proto || typeof orig !== "function") return;

    var DISPOSABLE = ["apl.errlog", "apl.weather.last"];

    function isQuota(e) {
        if (!e) return false;
        return e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
               e.code === 22 || e.code === 1014 || /quota/i.test(String(e.message || ""));
    }
    /* v8.9.108 (audit B43): when the write really does not fit, say it once in plain words instead of failing silently.
       Once per session, and only if the UI is up, so a boot-time failure cannot spam or crash. */
    var toldFull = 0;
    function tellUser() {
        if (toldFull) return;
        var A = global.APL;
        if (!A || typeof A.toast !== "function") return;        /* no UI yet: the next failure tries again */
        toldFull = 1;
        try {
            A.toast(A.lang === "en"
                ? "The device storage is full, so the last change was not saved. Clear the error log or an old backup in Settings, then try again."
                : "ذاكرة الجهاز امتلأت، فالتغيير الأخير لم يُحفظ. امسح سجل الأخطاء أو نسخة احتياطية قديمة من الإعدادات، وبعدها جرّب تاني.");
        } catch (e) {}
    }
    function note(msg, key) {
        try { if (global.APL_ERRLOG && global.APL_ERRLOG.push) global.APL_ERRLOG.push("storage", msg, String(key || "").slice(0, 60)); } catch (e) {}
    }

    var patched = function (key, value) {
        try {
            return orig.call(this, key, value);
        } catch (e) {
            if (!isQuota(e) || this !== global.localStorage) throw e;
            if (String(key) === "apl.errlog") throw e;               // the log itself is disposable; never log about it (no loop)
            var self = this, freed = [];
            for (var i = 0; i < DISPOSABLE.length; i++) {
                var dk = DISPOSABLE[i];
                if (dk === String(key)) continue;                    // never delete the very key being written
                try { if (self.getItem(dk) === null) continue; self.removeItem(dk); freed.push(dk); } catch (e1) { continue; }
                try {
                    orig.call(self, key, value);
                    note("storage full: saved after freeing " + freed.join(", "), key);
                    return;
                } catch (e2) { if (!isQuota(e2)) throw e2; }
            }
            note("storage full: could not save", key);
            tellUser();
            throw e;                                                  // same error as before for the caller
        }
    };
    try {
        proto.setItem = patched;
        global.__aplSafeStore = true;
    } catch (e3) {}
})(window);
