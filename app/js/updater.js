/* ============================================================
   updater.js - Salah Launcher updates from OUR GitHub repository (v8.7.31).

   Source of truth: https://github.com/abdok30303-coder/apl-plus-musalla
     - the newest version number is read from app/version.json on the main branch
     - the package is releases/salah-launcher-v<version>.wgt in the same repository
   Nothing is ever taken from the original APL Launcher project.

   Check:   reads version.json (no download of the package).
   Install: asks, then (through Vetro root exec, the same way safe-restore.js works) downloads the .wgt
            to /tmp, tests it, unpacks it, checks it holds this launcher's index.html and the new version,
            and only then copies the files over the installed ones and restarts the launcher.
            If anything fails nothing is replaced, and the message names the exact step that failed and why
            (v8.7.34: 1 Vetro, 2 launcher folder, 3 tools on the TV, 4 download, 5 file check, 6 unpack, 7 copy),
            then shows the file to install from a USB drive / Apps2Samsung.
   Never touches: the saved settings (localStorage), audio files, radio.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL || (global.APL = {});
    var U = global.APL_UPDATE || { installed: "0", running: "0", fromBundle: false };
    var REPO = "abdok30303-coder/apl-plus-musalla";
    var RAW = "https://raw.githubusercontent.com/" + REPO + "/main/";
    var DIR = "/tmp/apl-upd";
    /* v8.9.196 (LG): on an LG TV the Samsung .wgt is not this app's package. webOS installs an .ipk, and the swap
       in doInstall needs Vetro root, which does not exist on an LG screen - so the check reads the LG channel index
       (the same apps.json the Homebrew Channel reads) and install() never runs the .wgt script there. Guarded by
       IS_WEBOS (set by webos-boot.js before the bundle); the Samsung path is untouched. */
    var LG_REPO = "https://abdok30303-coder.github.io/apl-plus-musalla/lg-repo/apps.json";
    function isLG() { return !!global.IS_WEBOS; }
    function lgCheck(loud) {
        lastCheck = Date.now();
        return getJson(LG_REPO).then(function (j) {
            var pkgs = (j && j.packages) || [], m = (pkgs.length && pkgs[0].manifest) || {};
            var v = String(m.version || "");
            if (!/^\d+(\.\d+){1,3}$/.test(v)) throw new Error("version");
            latest = { version: v, notes: "" };
            try { global.localStorage.setItem(LATEST_KEY, v); } catch (eL) {}
            var newer = cmp(v, U.running) > 0;
            if (loud) toast(newer ? tr("فيه نسخة LG جديدة: " + v + " (الحالية " + U.running + ")", "New LG version: " + v + " (running " + U.running + ")")
                                  : tr("اللانشر محدّث (" + U.running + ")", "Up to date (" + U.running + ")"), !newer);
            return { ok: true, newer: newer, version: v, running: U.running, lg: true,
                     ipk: String(m.ipkUrl || ""), size: m.ipkSize || 0, sha256: String((m.ipkHash && m.ipkHash.sha256) || "") };
        }, function (e) {
            if (loud) toast(tr("ماقدرتش أوصل لصفحة نسخة LG: اتأكد من النت", "Could not reach the LG channel index: check the Internet"), false);
            return { ok: false, newer: false, version: U.running, message: String((e && e.message) || e) };
        });
    }
    var latest = null, busy = false, lastCheck = 0, lastPeek = 0;
    var LATEST_KEY = "apl.upd.latest";   /* v8.7.40: the last version GitHub reported, shown at once on the update page */

    function ar() { return APL.lang === "ar"; }
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function tr(a, e) { return ar() ? a : TX(e); }
    function toast(m, ok) { try { if (APL.toast) APL.toast(m, ok); } catch (e) {} }

    /* 28 Dec 2026: the update the TV installs on the screen, by itself.
       A sideloaded app cannot install a package: the TV's only door for a sideloaded package is its developer
       connection (sdbd), and driving that needs the signing key and the install token, which only Apps2Samsung's
       TV-Store holds on the TV (its own private folder, where no other app can read it). TV-Store does accept
       being opened on one app's page, so the update happens on the screen: it downloads, signs with the same
       certificate - which is why the settings are kept - and installs. One OK press there, no computer, no USB. */
    var TVSTORE_APP = "A2STVStore.Store", TVSTORE_PKG = "APLMusalla";
    /* cb(ok): ok=false means TV-Store is not on this TV. */
    function openStore(cb) {
        cb = cb || function () {};
        var t;
        try { t = global.tizen; } catch (e) { t = null; }
        try {
            if (t && t.application && t.application.launchAppControl && t.ApplicationControl && t.ApplicationControlData) {
                var ctl = new t.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null,
                                                   [new t.ApplicationControlData("app", [TVSTORE_PKG])]);
                t.application.launchAppControl(ctl, TVSTORE_APP,
                    function () { cb(true); }, function () { cb(false); }, function () {});
                return true;
            }
            if (t && t.application && t.application.launch) {
                t.application.launch(TVSTORE_APP, function () { cb(true); }, function () { cb(false); });
                return true;
            }
        } catch (e2) {}
        cb(false);
        return false;
    }
    /* TV-Store, and when it is not on the TV, what to do once - never a web page: a TV cannot download a file
       from a browser page at all, so sending him there is a dead end (his words, 28 Dec). */
    function storeOrPage() {
        var tt = null;
        try { tt = global.tizen; } catch (eT) {}
        if (!tt || !tt.application) {
            /* not a Tizen TV (the LG build): there is no TV-Store to open, so say where the package is instead */
            saveReport("no-tv-store");
            try {
                APL.alert({ title: tr("تحديث اللانشر", "Update the launcher"),
                            message: tr("التحديث من جوه التطبيق مش ماشي على الجهاز ده. نزّل النسخة الجديدة من صفحة الإصدار:\n", "The in-app update is not working on this device. Get the new version from the release page:\n") + "https://github.com/" + REPO + "/releases/latest",
                            buttons: [{ label: tr("تمام", "OK") }] });
            } catch (e1) {}
            return;
        }
        openStore(function (ok) {
            if (ok) { toast(tr("TV-Store فتح على صفحة اللانشر: اضغط OK لتثبيت النسخة", "TV-Store is open on the launcher's page: press OK to install the update"), true); return; }
            saveReport("no-tv-store");
            toast(tr("TV-Store مش متسطب على التلفزيون", "TV-Store is not on this TV"), false);
            try {
                APL.alert({
                    title: tr("التحديث من على الشاشة", "Update from the screen"),
                    message: tr("التحديث من على الشاشة محتاج TV-Store متسطب على التلفزيون مرة واحدة من Apps2Samsung من الموبايل أو الكمبيوتر.\n\nوبعد كده التحديث بيتم من الريموت: تفتح TV-Store، تلاقي صفحة صلاة لانشر، وتضغط OK.",
                               "Updating from the screen needs TV-Store installed on the TV once, from Apps2Samsung on a phone or computer.\n\nAfter that the update runs from the remote: open TV-Store, find the Salah Launcher page, press OK."),
                    buttons: [{ label: tr("تمام", "OK") }]
                });
            } catch (e) {}
        });
    }
    function cmp(a, b) {
        var x = String(a || "0").split("."), y = String(b || "0").split("."), i, d;
        for (i = 0; i < 4; i++) { d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d > 0 ? 1 : -1; }
        return 0;
    }
    function wgtUrl(v) { return RAW + "releases/salah-launcher-v" + v + ".wgt"; }
    function www() {
        var p = (global.location && global.location.pathname) || "";
        var d = p.replace(/\/[^\/]*$/, "");
        return /^\/[\w\-\.\/]+$/.test(d) ? d : "";
    }
    function getJson(url) {
        return new Promise(function (resolve, reject) {
            try {
                var x = new XMLHttpRequest();
                x.open("GET", url + "?t=" + Date.now(), true);
                x.timeout = 20000;
                x.onload = function () {
                    if (x.status !== 200) { reject(new Error("HTTP " + x.status)); return; }
                    try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(e); }
                };
                x.onerror = x.ontimeout = function () { reject(new Error("network")); };
                x.send();
            } catch (e) { reject(e); }
        });
    }

    /* Reads the newest version from GitHub. Resolves { ok, newer, version, running, message }. */
    function check(loud) {
        if (isLG()) return lgCheck(loud);
        lastCheck = Date.now();
        return getJson(RAW + "app/version.json").then(function (j) {
            var v = String((j && j.version) || "");
            if (!/^\d+(\.\d+){1,3}$/.test(v)) throw new Error("version");
            latest = { version: v, notes: String((j && j.notes) || "") };
            try { global.localStorage.setItem(LATEST_KEY, v); } catch (eL) {}
            var newer = cmp(v, U.running) > 0;
            if (loud) toast(newer ? tr("فيه نسخة جديدة: " + v + " (الحالية " + U.running + ")", "New version available: " + v + " (running " + U.running + ")")
                                  : tr("اللانشر محدّث (" + U.running + ")", "Up to date (" + U.running + ")"), !newer);
            return { ok: true, newer: newer, version: v, running: U.running };
        }, function (e) {
            if (loud) toast(tr("ماقدرتش أوصل لـ GitHub: اتأكد من النت", "Could not reach GitHub: check the Internet"), false);
            return { ok: false, newer: false, version: U.running, message: String(e && e.message || e) };
        });
    }

    /* ---------------- v8.7.34: every step reports its own name and reason ----------------
       Steps: 1 Vetro (root command) | 2 the launcher folder | 3 tools on the TV (downloader, unzip) |
              4 download | 5 check of the file | 6 unpack | 7 copy into the launcher folder.
       Rules for the commands we send through Vetro: no backslashes (Vetro doubles them), no single quotes
       inside the background script, and one single line (no heredoc). */
    var STORE = "apl.upd.report";
    /* v8.9.193: free space the install needs before it starts. The package is ~28 MB: the owner-home side keeps the
       download plus the unpacked tree (~2x), the launcher side keeps one staged tree (~1x) with a margin. */
    var NEED_D_KB = 70000, NEED_W_KB = 40000;
    var CANDIDATES = ["/opt/usr/apps/APLMusalla/res/wgt"];
    var info = null;   /* what the TV told us before the install */

    function saveReport(text) {
        try { global.localStorage.setItem(STORE, new Date().toISOString().slice(0, 16).replace("T", " ") + "  " + text); } catch (e) {}
    }
    function lastReport() { try { return global.localStorage.getItem(STORE) || ""; } catch (e) { return ""; } }

    function kv(out) {
        var o = {}, m, re = /^([A-Za-z_0-9]+)=(.*)$/gm;
        while ((m = re.exec(String(out || "")))) o[m[1]] = m[2].replace(/\s+$/, "");
        return o;
    }
    function has(o, t) { return !!(o["T_" + t] && o["T_" + t] !== "-"); }

    /* One short command: who we are, which tools exist, which folder is the launcher, can we write there, can curl reach GitHub. */
    function preflightCmd() {
        var c = ["echo UID=$(id -u)"];
        c.push("for t in curl wget busybox unzip bsdtar python3 sha256sum nohup; do echo T_$t=$(command -v $t || echo -); done");
        c.push("W=; for p in " + [www()].concat(CANDIDATES).join(" ") + "; do [ -s $p/js/app.bundle.js ] && W=$p && break; done; echo W=$W");
        c.push("if [ -n \"$W\" ]; then touch $W/.apl-w 2>/dev/null && echo WRITABLE=1 || echo WRITABLE=0; rm -f $W/.apl-w 2>/dev/null; fi");
        c.push("D=/opt/usr/home/owner/APL/upd; mkdir -p $D 2>/dev/null; touch $D/.t 2>/dev/null && echo DIR=$D || echo DIR=/tmp/apl-upd; rm -f $D/.t 2>/dev/null");
        c.push("echo FREE_KB=$(df -k /opt/usr/home/owner 2>/dev/null | tail -n 1 | tr -s ' ' | cut -d ' ' -f4)");
        /* v8.9.193: the swap needs room on the launcher folder's own partition (the staged tree lives beside it). */
        c.push("if [ -n \"$W\" ]; then echo FREE_W_KB=$(df -k $W 2>/dev/null | tail -n 1 | tr -s ' ' | cut -d ' ' -f4); fi");
        c.push("echo CURLV=$(curl -V 2>/dev/null | head -n 1)");
        c.push("command -v curl >/dev/null 2>&1 && { N=$(curl -s -m 15 -o /dev/null -w %{http_code} https://raw.githubusercontent.com/ 2>&1); echo NETCURL=$N/$?; }");
        c.push("true");
        return c.join("; ");
    }

    function script(v, o, hash) {
        var T = o.DIR, W = o.W;
        var s = [
            "T=" + T, "W=" + W, "V=" + v, "U=" + wgtUrl(v), "H=" + (hash || "-"), "S=$T/status", "L=$T/log",
            "f() { echo FAIL:$1:$2 > $S; exit 0; }",
            "sz() { wc -c < $T/u.wgt 2>/dev/null || echo 0; }",
            "big() { [ $(sz) -gt 1000000 ]; }",
            /* v8.9.267: one update at a time. mkdir is atomic, so two helpers can never both win; a lock left by a
               helper that died is dropped after half an hour instead of blocking updates for ever. */
            "mkdir -p $T 2>/dev/null; if ! mkdir $T/lock 2>/dev/null; then if [ -n \"$(find $T/lock -maxdepth 0 -mmin +30 2>/dev/null)\" ]; then rm -rf $T/lock; mkdir $T/lock 2>/dev/null || f prepare lock-busy; else f prepare lock-busy; fi; fi",
            /* the lock is dropped however this script ends, so a refusal never blocks the next attempt */
            "trap \"rm -rf $T/lock\" EXIT",
            "rm -rf $T/x $T/u.wgt $L; mkdir -p $T/x || { rmdir $T/lock 2>/dev/null; f prepare cannot-create-$T; }",
            "NW=$W.aplnew; OW=$W.aplold; BAD=$W.aplbad",
            /* v8.9.194: if an earlier run died between the two renames the live folder is gone and the old tree sits
               beside it. Put it back before anything else can fail on a missing folder. */
            "if [ ! -d $W ]; then [ -d $OW ] && mv $OW $W; [ -d $W ] || f swap recover-failed; fi",
            /* v8.9.277: the "I booted" flag from an EARLIER update must never be read as this one's. It sits beside the
               folder and was never cleared, so cleanOld deleted the safety copy at 4 s and the watchdog then moved the
               live folder away with nothing to put back - the widget folder was gone and the TV opened
               file:///index.html (ERR_FILE_NOT_FOUND). Both flags are cleared here, before anything is swapped. */
            "rm -f $W.apl-boot-ok $W.aplold.apl-boot-ok 2>/dev/null",
            "echo DOWNLOAD > $S",
            "ok=0; INS=0; CE=none; WE=none; BE=none; KE=none",
            "if command -v curl >/dev/null 2>&1; then curl -fsSL --connect-timeout 25 -m 900 -o $T/u.wgt $U >>$L 2>&1; CE=$?; [ $CE = 0 ] && big && ok=1; fi",
            "if [ $ok = 0 ] && command -v wget >/dev/null 2>&1; then wget -q -O $T/u.wgt $U >>$L 2>&1; WE=$?; [ $WE = 0 ] && big && ok=1; fi",
            "if [ $ok = 0 ] && command -v busybox >/dev/null 2>&1; then busybox wget -q -O $T/u.wgt $U >>$L 2>&1; BE=$?; [ $BE = 0 ] && big && ok=1; fi",
            "if [ $ok = 0 ] && [ $H != - ] && command -v curl >/dev/null 2>&1; then curl -fsSLk --connect-timeout 25 -m 900 -o $T/u.wgt $U >>$L 2>&1; KE=$?; [ $KE = 0 ] && big && ok=1 && INS=1; fi",
            "[ $ok = 1 ] || f download curl=$CE,wget=$WE,busybox=$BE,curl-k=$KE,bytes=$(sz)",
            /* v8.9.277: the file must also be readable by the step that unpacks it - a download that lands somewhere the
               installer cannot read used to fail later, at unpack, with a misleading reason. */
            "[ -r $T/u.wgt ] || f download not-readable-$T",
            "echo CHECK > $S",
            "if [ $H != - ]; then if command -v sha256sum >/dev/null 2>&1; then A=$(sha256sum $T/u.wgt); A=${A%% *}; [ $A = $H ] || f hash got-$A; else [ $INS = 0 ] || f hash no-sha256sum; fi; fi",
            "echo UNPACK > $S",
            "X=0",
            "if command -v unzip >/dev/null 2>&1; then unzip -oq $T/u.wgt -d $T/x >>$L 2>&1 && X=1; fi",
            "[ $X = 1 ] || { busybox unzip -oq $T/u.wgt -d $T/x >>$L 2>&1 && X=1; }",
            "[ $X = 1 ] || { bsdtar -xf $T/u.wgt -C $T/x >>$L 2>&1 && X=1; }",
            "[ $X = 1 ] || { python3 -c \"import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])\" $T/u.wgt $T/x >>$L 2>&1 && X=1; }",
            "[ $X = 1 ] || f unpack all-unpackers-failed-or-file-damaged",
            "echo VERIFY > $S",
            "[ -n $V ] || f verify no-version",
            "[ -s $T/x/index.html ] && [ -s $T/x/js/boot.js ] && [ -s $T/x/js/app.bundle.js ] || f verify files-missing-in-package",
            "grep -q $V $T/x/js/build.js || f verify wrong-version-in-package",
            /* v8.9.193: keep the package that unpacked and checked out, on the TV, so a repair never needs the network. */
            "cp -f $T/u.wgt $T/last-good.wgt 2>>$L",
            /* v8.9.267: a package that changed config.xml is refused here, with the working tree untouched.
               config.xml carries the widget manifest and the privileges; a changed one is a different install,
               not an update, and carrying the installed copy over it (below) is what once left ERR_FILE_NOT_FOUND.
               The version attribute is the one line an update is allowed to change. */
            /* the version number is the only thing an update may change in config.xml: with the digits taken out of both
               copies, any other difference - a privilege, a manifest line, a permission - is a different install. */
            "if grep -q widget $W/config.xml 2>/dev/null && [ -s $T/x/config.xml ]; then tr -d 0-9 < $W/config.xml > $T/c1 2>/dev/null; tr -d 0-9 < $T/x/config.xml > $T/c2 2>/dev/null; if ! cmp -s $T/c1 $T/c2; then rm -rf $T/lock; f swap config-changed-install-by-hand; fi; rm -f $T/c1 $T/c2; fi",
            "echo WRITE > $S",
            "touch $W/.apl-w 2>>$L || mount -o remount,rw $W >>$L 2>&1",
            "touch $W/.apl-w 2>>$L || f writable uid-$(id -u)",
            "rm -f $W/.apl-w",
            /* v8.9.193: the new tree is built BESIDE the launcher folder, checked there, and only then swapped in
               with renames. Nothing is ever copied file-by-file over the running folder, so an interrupted copy can
               no longer leave it without index.html. The old folder is kept until the new one is verified in place. */
            "echo SWAP > $S",
            /* the app is running, so $W exists: a tree left in $OW is stale and is replaced, never nested into */
            "rm -rf $NW $BAD $OW",
            "mkdir -p $NW || f swap cannot-create-staging",
            "cp -a $T/x/. $NW/ >>$L 2>&1 || { rm -rf $NW; f swap staging-copy-failed; }",
            /* v8.9.214: the installed config.xml and signatures are kept ONLY when the installed config.xml is a real
               widget manifest. An update used to carry a defective config.xml forward for ever, and a tree without one
               never starts (file:///index.html). When the installed copy is missing or not a manifest, the package's own
               config.xml and signatures stay in the staged tree - they belong together. */
            "if grep -q widget $W/config.xml 2>/dev/null; then for f in config.xml author-signature.xml signature1.xml; do [ -f $W/$f ] && cp -p $W/$f $NW/$f; done; fi",
            "chmod -R a+rX $NW 2>/dev/null",
            /* Tizen labels files with SMACK, and a copied tree can carry the helper's label: take the old tree's label
               when chsmack is there to do it. Best effort - a missing chsmack changes nothing. */
            "if command -v chsmack >/dev/null 2>&1; then LB=$(chsmack $OW 2>/dev/null | sed -n s/.*access=//p); [ -n $LB ] && chsmack -a $LB -r $NW 2>/dev/null; fi",
            "sync",
            "[ -s $NW/index.html ] && [ -s $NW/js/boot.js ] && [ -s $NW/js/app.bundle.js ] && [ -s $NW/config.xml ] || { rm -rf $NW; f swap staged-incomplete; }",
            /* v8.9.214: a config.xml that is present but empty of a manifest never starts either: refuse here, with the old
               tree still in place, instead of swapping in something the TV cannot open. */
            "grep -q widget $NW/config.xml 2>/dev/null || { rm -rf $NW; f swap staged-no-manifest; }",
            "grep -Fqw $V $NW/js/build.js || { rm -rf $NW; f swap staged-wrong-version; }",
            /* the swap itself: a killed helper cannot be caught, but HUP/TERM/INT can, and the app's own start
               removes $OW once it is running (updater.cleanOld), so a bad tree is still recoverable by hand. */
            "trap \"\" HUP TERM INT",
            "mv $W $OW >>$L 2>&1 || { rm -rf $NW; f swap cannot-move-old-aside; }",
            "mv $NW $W >>$L 2>&1 || { mv $OW $W >>$L 2>&1; sync; f swap swap-failed-old-restored; }",
            "sync",
            /* verify in place; on failure the new tree is moved aside first, so a partial rm can never bury $OW inside $W */
            "[ -s $W/index.html ] && [ -s $W/js/boot.js ] && [ -s $W/js/app.bundle.js ] && [ -s $W/config.xml ] || { mv $W $BAD >>$L 2>&1; mv $OW $W >>$L 2>&1; sync; f swap verify-failed-old-restored; }",
            "grep -Fqw $V $W/js/build.js || { mv $W $BAD >>$L 2>&1; mv $OW $W >>$L 2>&1; sync; f swap version-mismatch-old-restored; }",
            "rm -rf $BAD",
            "rm -f $W/.apl-boot-ok 2>/dev/null",
            "echo OK > $S",
            "rm -rf $T/x $T/u.wgt",
            "rmdir $T/lock 2>/dev/null",
            /* v8.9.267: the new tree has to say it booted. It writes $W/.apl-boot-ok ten seconds after its first
               frame; if the file is not there 25 seconds after the swap, this watchdog puts the old tree back by
               itself - the app cannot do it, because an app that does not start runs no code. */
            /* v8.9.277: the watchdog only acts when it can actually undo the swap. It used to move the live folder
               aside first and then look for $W.aplold - if that copy was already gone the launcher folder vanished and
               the TV could not start the app at all. Now it needs a complete old tree in hand, moves the new tree aside
               only if that move worked, and touches nothing otherwise. */
            "nohup sh -c \"sleep 25; if [ ! -f $W/.apl-boot-ok ] && [ ! -f $W.apl-boot-ok ] && [ -s $W.aplold/index.html ] && [ -s $W.aplold/js/boot.js ]; then if mv $W $W.aplbad2 2>/dev/null; then mv $W.aplold $W 2>/dev/null || mv $W.aplbad2 $W 2>/dev/null; sync; fi; fi\" >/dev/null 2>&1 &"
        ];
        return s.join("; ");
    }

    function curlWhy(n) {
        var m = { 6: ["ما قدرش يحل اسم github (DNS)", "could not resolve github.com (DNS)"],
                  7: ["ما قدرش يتصل بـ github", "could not connect to github.com"],
                  22: ["GitHub رد بخطأ (الملف مش موجود؟)", "GitHub answered with an error (file not found?)"],
                  23: ["خطأ كتابة على التلفزيون (مساحة؟)", "write error on the TV (disk space?)"],
                  28: ["انتهت المهلة (النت بطيء)", "timed out (slow Internet)"],
                  35: ["اتصال آمن (TLS) مرفوض", "secure (TLS) connection refused"],
                  51: ["شهادة الموقع مرفوضة", "certificate refused"], 58: ["شهادة مرفوضة", "certificate refused"],
                  60: ["شهادة github مش معروفة للتلفزيون", "the TV does not trust GitHub's certificate"],
                  77: ["ملف الشهادات مفقود على التلفزيون", "the TV's certificate file is missing"],
                  56: ["انقطع الاتصال أثناء التحميل", "connection dropped while downloading"] };
        return m[n] ? tr(m[n][0], m[n][1]) : "";
    }

    /* step: [number, Arabic name, English name]; reason: text; extra: technical detail */
    var STEPS = {
        vetro: [1, "Vetro (أوامر الروت)", "Vetro (root commands)"],
        folder: [2, "مكان اللانشر", "the launcher folder"],
        tools: [3, "أدوات التلفزيون", "tools on the TV"],
        prepare: [4, "تجهيز مكان التحميل", "preparing the download folder"],
        download: [4, "التحميل", "download"],
        hash: [5, "فحص الملف", "checking the file"],
        verify: [5, "فحص الملف", "checking the file"],
        unpack: [6, "فك الضغط", "unpacking"],
        writable: [7, "الكتابة في مجلد اللانشر", "writing to the launcher folder"],
        copy: [7, "نسخ الملفات", "copying the files"],
        space: [4, "مساحة التلفزيون", "free space on the TV"],
        swap: [7, "تبديل الملفات", "swapping the files"],
        sdb: [8, "التلفزيون يثبت النسخة بنفسه", "the TV installing it itself"]
    };
    function fail(step, reason, extra, v) {
        busy = false;
        var st = STEPS[step] || [0, step, step];
        var head = tr("فشل في الخطوة " + st[0] + ": " + st[1], TX("Failed at step ") + st[0] + ": " + TX(st[2]));
        var msg = head + "\n" + tr("السبب: ", "Reason: ") + reason + (extra ? "\n(" + extra + ")" : "");
        saveReport(head + " | " + reason + (extra ? " | " + extra : ""));
        toast(head, false);
        try {
            APL.alert({
                title: tr("التثبيت من اللانشر ماتمّش", "Install did not finish"),
                /* 28 Dec 2026: the way out of a failed in-app install is the update from the screen, not a web page.
                   TV-Store installs it on the TV with the same certificate, so the settings stay. The release page
                   is only the last resort, when TV-Store is not on the TV at all (storeOrPage falls back to it). */
                message: msg + "\n\n" + tr("التحديث من جوه اللانشر مش ماشي على التلفزيون ده دلوقتي. TV-Store بيثبت النسخة من على الشاشة بنفس الشهادة، والإعدادات بتفضل زي ما هي.",
                                            "The in-app install is not working on this TV right now. TV-Store installs the update from the screen itself, with the same certificate, and the settings are kept."),
                buttons: [{ label: tr("حدّث من TV-Store", "Update from TV-Store"), run: storeOrPage }, { label: tr("تمام", "OK") }]
            });
        } catch (e) {}
    }
    function explain(code, detail) {
        var d = String(detail || ""), m;
        if (code === "download") {
            m = /curl=(\d+)/.exec(d);
            var n = m ? parseInt(m[1], 10) : -1, why = curlWhy(n);
            if (/curl=none/.test(d) && /wget=none/.test(d) && /busybox=none/.test(d)) why = tr("مفيش curl ولا wget على التلفزيون", "the TV has no curl or wget");
            return { r: why || tr("التحميل ماكملش", "the download did not complete"), x: d };
        }
        if (code === "hash") return { r: /no-sha256sum/.test(d) ? tr("التلفزيون مش بيقدر يتحقق من سلامة الملف", "the TV cannot verify the file") : tr("الملف المحمّل مش مطابق للأصلي", "the downloaded file does not match the original"), x: d };
        if (code === "verify") return { r: tr("الملف المحمّل مش نسخة صالحة من اللانشر", "the downloaded file is not a valid launcher package"), x: d };
        if (code === "unpack") return { r: tr("فك الضغط فشل (مفيش unzip شغال أو الملف تالف)", "unpacking failed (no working unzip, or the file is damaged)"), x: d };
        if (code === "writable") return { r: tr("مجلد اللانشر مقفول للكتابة", "the launcher folder is read-only"), x: d };
        if (code === "copy") return { r: tr("نسخ الملفات فشل (مساحة أو صلاحيات). لو اللانشر ماشتغلش، النسخة الاحتياطية بترجّعه.", "copying failed (space or permissions). If the launcher does not start, the safety copy restores it."), x: d };
        if (code === "space") return { r: tr("مساحة التلفزيون مش كفاية للتحديث", "the TV does not have enough free space for the update"), x: d };
        if (code === "swap" && /recover-failed/.test(d)) return { r: tr("مجلد اللانشر نفسه مش موجود على التلفزيون — لازم تثبيت من فلاشة أو Apps2Samsung", "the launcher folder itself is missing on the TV - it has to be installed from a USB drive or Apps2Samsung"), x: d };
        if (code === "swap") return { r: tr("تبديل ملفات اللانشر ماتمّش، والنسخة القديمة زي ما هي", "the file swap did not finish; the old version is left as it was"), x: d };
        if (code === "prepare") return { r: tr("ماقدرتش أجهز مكان التحميل", "could not create the download folder"), x: d };
        return { r: tr("سبب غير معروف", "unknown reason"), x: d };
    }

    function poll(v, tries, o) {
        var sys = APL.sys, T = o.DIR;
        sys.exec("cat " + T + "/status 2>/dev/null; echo; tail -c 300 " + T + "/log 2>/dev/null; true").then(function (r) {
            var raw = String((r && r.output) || ""), s = raw.split(/\r?\n/)[0].replace(/\s+/g, "");
            if (s === "OK") {
                busy = false;
                saveReport("OK " + v);
                toast(tr("اتثبّتت النسخة " + v + ". بعيد التشغيل...", "Version " + v + " installed. Restarting..."), true);
                global.setTimeout(function () { try { global.location.reload(); } catch (e) {} }, 2200);
            } else if (/^FAIL:/.test(s)) {
                var p = s.split(":"), e = explain(p[1], p.slice(2).join(":"));
                var tail = raw.split(/\r?\n/).slice(1).join(" ").replace(/\s+/g, " ").trim().slice(-160);
                fail(p[1], e.r, e.x + (tail ? " | " + tail : ""), v);
            } else if (tries <= 0) {
                fail("download", tr("الخطوة " + (s || "؟") + " أخدت وقت طويل جداً", TX("step ") + (s || "?") + TX(" took too long")), "status=" + s, v);
            } else {
                if (s === "DOWNLOAD" && tries % 15 === 0) toast(tr("بنزّل النسخة " + v + "...", "Downloading version " + v + "..."), true);
                global.setTimeout(function () { poll(v, tries - 1, o); }, 4000);
            }
        }, function (e) {
            if (tries <= 0) fail("vetro", tr("Vetro وقف يرد أثناء التثبيت", "Vetro stopped answering during the install"), String(e && e.message || e), v);
            else global.setTimeout(function () { poll(v, tries - 1, o); }, 4000);
        });
    }

    /* 28 Dec 2026: the second rung of the chain the owner set - root/Vetro first, then this, then TV-Store.
       With no root the bridge downloads the package, checks it against the .sha256 and pushes it to the
       TV's own installer. Started and polled, because a 28 MB download outlives one message. */
    var sdbBusy = false;
    function sdbTry(v, hash, why) {
        if (sdbBusy) return;
        if (!APL.sys || typeof APL.sys.bridge !== "function") { fail("vetro", why, "", v); return; }
        sdbBusy = true; busy = true;
        toast(tr("مفيش روت — بجرّب طريق تاني: التلفزيون يثبت النسخة بنفسه", "No root - trying the other way: the TV installs it itself"), true);
        function stop(reason, extra) { sdbBusy = false; fail("sdb", reason, extra, v); }
        APL.sys.bridge("POST", "/self-update",
            JSON.stringify({ url: wgtUrl(v), sha256: hash, appId: "APLMusalla.Home", version: v, installed: U.running }), 20000)
            .then(function () {
                var left = 80;   /* about four minutes at three seconds a look */
                (function look() {
                    APL.sys.bridge("GET", "/self-update", "", 15000).then(function (r) {
                        var st = null;
                        try { st = r && r.body ? JSON.parse(r.body) : r; } catch (e) { st = r; }
                        if (st && st.running) {
                            if (left-- > 0) { global.setTimeout(look, 3000); return; }
                            stop(tr("التحديث أخد وقت طويل من غير نتيجة", "the update took too long with no result"), "self-update-timeout");
                            return;
                        }
                        if (st && st.ok) {
                            sdbBusy = false; busy = false;
                            saveReport("OK " + v + " (the TV installed it)");
                            toast(tr("اتثبّتت النسخة " + v + ". بعيد التشغيل...", "Version " + v + " installed. Restarting..."), true);
                            global.setTimeout(function () { try { global.location.reload(); } catch (e) {} }, 2500);
                            return;
                        }
                        stop(st && st.error ? String(st.error) : tr("التلفزيون رفض التثبيت", "the TV refused the install"), "self-update");
                    }, function (e) {
                        stop(tr("ماقدرتش أتابع التثبيت", "could not follow the install"), String(e && e.message || e));
                    });
                })();
            }, function (e) {
                stop(why + " / " + tr("طريق التلفزيون مش متاح", "the TV's own installer is not reachable"), String(e && e.message || e));
            });
    }

    function doInstall(v, hash) {
        var sys = APL.sys;
        if (!sys || typeof sys.exec !== "function") { sdbTry(v, hash, tr("اللانشر مفيهوش وصلة لـ Vetro", "this launcher has no connection to Vetro")); return; }
        busy = true;
        toast(tr("بفحص التلفزيون قبل التحديث...", "Checking the TV before the update..."), true);
        sys.exec(preflightCmd()).then(function (r) {
            var o = kv(r && r.output), why;
            info = o;
            var det = "uid=" + (o.UID || "?") + " dir=" + (o.W || "-") + " curl=" + (has(o, "curl") ? "y" : "n") + " wget=" + ((has(o, "wget") || has(o, "busybox")) ? "y" : "n") +
                      " unzip=" + ((has(o, "unzip") || has(o, "busybox") || has(o, "bsdtar") || has(o, "python3")) ? "y" : "n") + " net=" + (o.NETCURL || "-") + " free=" + (o.FREE_KB || "?") + "KB wfree=" + (o.FREE_W_KB || "?") + "KB";
            if (!o.UID) { sdbTry(v, hash, tr("Vetro رد بس مش بيشغّل الأوامر", "Vetro answered but did not run the command")); return; }
            if (!o.W) { fail("folder", tr("ماقدرتش ألاقي مجلد اللانشر على التلفزيون", "could not find the launcher folder on the TV"), "page=" + ((global.location && global.location.pathname) || "?"), v); return; }
            if (!has(o, "curl") && !has(o, "wget") && !has(o, "busybox")) { fail("tools", tr("مفيش curl ولا wget على التلفزيون", "the TV has no curl or wget"), det, v); return; }
            if (!has(o, "unzip") && !has(o, "busybox") && !has(o, "bsdtar") && !has(o, "python3")) { fail("tools", tr("مفيش أداة فك ضغط (unzip) على التلفزيون", "the TV has no unzip tool"), det, v); return; }
            if (o.WRITABLE === "0") { fail("writable", tr("مجلد اللانشر مقفول للكتابة", "the launcher folder is read-only"), det, v); return; }
            /* v8.9.193: room for the download + the unpacked tree (owner home) and for the staged tree beside the launcher
               folder. Checked before anything is downloaded, so a full TV refuses instead of half-copying. */
            var freeD = parseInt(o.FREE_KB, 10), freeW = parseInt(o.FREE_W_KB, 10);
            /* v8.9.194: an unreadable or zero figure is a refusal, not a pass (the old test skipped the check on 0). */
            if (!(freeD > 0) || freeD < NEED_D_KB) { fail("space", tr("مساحة التلفزيون مش كفاية للتحديث", "the TV does not have enough free space for the update"), det + " need=" + NEED_D_KB + "KB", v); return; }
            if (!(freeW > 0) || freeW < NEED_W_KB) { fail("space", tr("مساحة التلفزيون مش كفاية للتحديث", "the TV does not have enough free space for the update"), det + " need=" + NEED_W_KB + "KB", v); return; }
            var cmd = "mkdir -p " + o.DIR + "; rm -f " + o.DIR + "/status; N=; command -v nohup >/dev/null 2>&1 && N=nohup; " +
                      "$N sh -c '" + script(v, o, hash) + "' </dev/null >" + o.DIR + "/log2 2>&1 & sleep 1; echo STARTED";
            return sys.exec(cmd).then(function () {
                toast(tr("بدأ التحديث...", "Update started..."), true);
                global.setTimeout(function () { poll(v, 300, o); }, 3000);
            }, function (e) { fail("vetro", tr("Vetro مارضيش يشغّل التحديث", "Vetro would not start the update"), String(e && e.message || e), v); });
        }, function (e) {
            sdbTry(v, hash, tr("Vetro مش بيرد (افتح Vetro مرة على الشاشة)", "Vetro is not answering (open Vetro once on the screen)") + " " + String(e && e.message || e));
        });
    }

    function getText(url) {
        return new Promise(function (resolve, reject) {
            try {
                var x = new XMLHttpRequest();
                x.open("GET", url + "?t=" + Date.now(), true);
                x.timeout = 15000;
                x.onload = function () { x.status === 200 ? resolve(String(x.responseText || "")) : reject(new Error("HTTP " + x.status)); };
                x.onerror = x.ontimeout = function () { reject(new Error("network")); };
                x.send();
            } catch (e) { reject(e); }
        });
    }
    /* The package's SHA-256 is published beside it (releases/<file>.sha256) and read over the launcher's own HTTPS. */
    function getHash(v) {
        return getText(wgtUrl(v) + ".sha256").then(function (t) {
            var m = /\b([0-9a-fA-F]{64})\b/.exec(t);
            return m ? m[1].toLowerCase() : "-";
        }, function () { return "-"; });
    }

    /* Settings > Launcher Update > Install Update: checks, asks, installs. */
    function install() {
        /* v8.9.196 (LG): an LG screen cannot install a .wgt and has no Vetro to run the swap. Say where the LG package
           comes from instead of starting an install that cannot work. */
        if (isLG()) {
            return check(false).then(function (r) {
                var url = (r && r.ipk) || "https://github.com/abdok30303-coder/apl-plus-musalla/releases?q=lg-";
                var line = (r && r.newer)
                    ? tr("النسخة الحالية " + U.running + "، وفيه " + r.version + " على قناة LG.", "Running " + U.running + ", and " + r.version + " is on the LG channel.")
                    : tr("النسخة الحالية " + U.running + " وهي أحدث نسخة LG.", "Running " + U.running + ", the newest LG version.");
                var how = tr("نسخة LG بتتثبت من كمبيوتر على نفس الشبكة: نزّل ملف .ipk وشغّل ares-install، أو ضيف قناة LG في Homebrew Channel.",
                             "The LG build installs from a computer on the same network: download the .ipk and run ares-install, or add the LG channel in the Homebrew Channel.");
                try { APL.alert({ title: tr("تحديث نسخة LG", "Update the LG build"), message: line + "\n" + how + "\n" + url, buttons: [{ label: tr("تمام", "OK") }] }); }
                catch (e) { toast(line, true); }
                return false;
            });
        }
        if (busy) { toast(tr("التحديث شغال بالفعل", "An update is already running"), false); return Promise.resolve(false); }
        return check(false).then(function (r) {
            if (!r.ok) { toast(tr("ماقدرتش أوصل لـ GitHub: اتأكد من النت", "Could not reach GitHub: check the Internet"), false); return false; }
            if (!r.newer) { toast(tr("اللانشر محدّث (" + U.running + ")", "Up to date (" + U.running + ")"), true); return false; }
            try {
                APL.alert({
                    title: tr("تحديث اللانشر", "Update the launcher"),
                    message: tr("النسخة الحالية " + U.running + "، الجديدة " + r.version + ".\nهتتحمّل من GitHub وتتثبت وبعدها اللانشر يعيد التشغيل. الإعدادات بتفضل زي ما هي.",
                                TX("Running ") + U.running + TX(", new ") + r.version + TX(".\nIt downloads from GitHub, installs, then the launcher restarts. Your settings are kept.")),
                    buttons: [{ label: tr("نزّل وثبّت", "Download and install"), run: function () { getHash(r.version).then(function (h) { if (h === "-") { toast(tr("مقدرتش أتحقق من سلامة الملف، فالتحديث اتوقف", "Could not verify the package checksum, so the update was stopped"), false); return; } doInstall(r.version, h); }); } }, { label: tr("مش دلوقتي", "Not now") }]
                });
            } catch (e) { getHash(r.version).then(function (h) { doInstall(r.version, h); }); }
            return true;
        });
    }

    function reset() { try { global.localStorage.removeItem("apl.bundle"); } catch (e) {} return Promise.resolve(false); }

    /* v8.7.33: a quiet check shortly after start-up, then at most ONE check every 24 hours (only when
       "Automatic updates" is on). The last check's time is kept in localStorage, so a TV that restarts
       often still gets one check a day, not one per start. It only tells you; it never installs by itself. */
    var CHECK_KEY = "apl.upd.lastAuto";
    /* v8.9.194: the install keeps the previous tree as <folder>.aplold until the new one is verified in place.
       Reaching this on a start is the first proof the new tree really boots, so the copy is dropped here.
       If the app never starts, the copy is still there for a hand repair (mv <folder>.aplold <folder>). */
    /* v8.9.267: the old tree stays beside the live one until this build has really booted (the flag the helper's
       watchdog waits for). Then, and only then, it is deleted. */
    function markBootOk() {
        try {
            if (!APL.sys || typeof APL.sys.exec !== "function") return;
            var p = www();
            if (!p) return;
            /* v8.9.277: the flag is written in BOTH places - beside the folder (what the helper's watchdog reads) and
               inside the tree - so a missing or root-owned path can never leave the watchdog guessing. */
            APL.sys.exec("touch " + p + ".apl-boot-ok " + p + "/.apl-boot-ok 2>/dev/null; rm -rf " + p + ".aplold " + p + ".aplbad " + p + ".aplbad2 2>/dev/null; true");
        } catch (e) {}
    }
    function cleanOld() {
        try {
            if (!APL.sys || typeof APL.sys.exec !== "function") return;
            var p = www();
            if (!p) return;
            /* v8.9.277: this only drops leftovers that are never needed for a rollback. The safety copy ($p.aplold) is
               NOT touched here any more: a flag left by an earlier update made this delete it four seconds into the
               start, before this build had proved anything, and the watchdog then had nothing to restore. */
            APL.sys.exec("rm -rf " + p + ".aplbad " + p + ".aplbad2 2>/dev/null; true");
        } catch (e) {}
    }

    function auto() {
        try { if (APL.sys && APL.sys.pref("autoUpdate") === false) return; } catch (e) {}
        var now = Date.now(), last = 0;
        try { last = parseInt(global.localStorage.getItem(CHECK_KEY), 10) || 0; } catch (e) {}
        if (now - last < 24 * 3600000) return;
        /* v8.9.108 (audit): the full 24-hour stamp is written only after a check that reached GitHub. Before the check a provisional stamp
           holds off the next try for 3 hours (so a failing network, or a crash mid-check, can never retry on every start); a failed check
           leaves it, a good one replaces it with the real time. */
        try { global.localStorage.setItem(CHECK_KEY, String(now - 21 * 3600000)); } catch (e) {}
        check(false).then(function (r) {
            if (r && r.ok) { try { global.localStorage.setItem(CHECK_KEY, String(now)); } catch (e) {} }
            if (r.ok && r.newer) toast(tr("فيه نسخة جديدة من اللانشر: " + r.version + ". الإعدادات ثم الدعم ثم تحديث اللانشر.", TX("New launcher version ") + r.version + TX(". Settings > Support > Launcher Update.")), true);
        });
    }
    /* v8.9.267: ten seconds after the first frame this build says it booted: the old tree can go, and the helper's
       watchdog stops waiting for it. */
    global.setTimeout(markBootOk, 10000);
    global.setTimeout(cleanOld, 4000);
    global.setTimeout(function () { lastPeek = Date.now(); check(false); }, 8000);   /* v8.7.40: fills the saved "latest" copy early, no toast */
    global.setTimeout(auto, 60000);
    global.setInterval(auto, 3600000);   /* an hourly look; the 24-hour stamp above decides */


    APL.updater = {
        check: check, install: install, reset: reset, openStore: openStore, storeOrPage: storeOrPage,
        running: function () { return U.running; },
        installed: function () { return U.installed; },
        latest: function () {
            /* v8.7.40: the newest version known so far (this run, else the saved copy) comes back at once; a quiet refresh runs
               in the background (at most one per 5 minutes) so the next look shows the current one. Never a bare dash after the first check. */
            var v = latest ? latest.version : "", saved = "";
            try { saved = global.localStorage.getItem(LATEST_KEY) || ""; } catch (eS) {}
            if (!v || (saved && cmp(saved, v) > 0)) v = saved || v;
            if (Date.now() - lastPeek > 300000 && !busy) { lastPeek = Date.now(); check(false); }
            return v;
        },
        fromBundle: function () { return false; },
        repo: REPO,
        report: lastReport,
        markBootOk: markBootOk,
        _script: script,   /* the helper's shell, so a test can hold it to sh -n */
        custom: true
    };
})(window);
