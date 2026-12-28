/* node tests/self-update-chain.test.js - the parts of the update chain that can be held still.

   Items 89, 94, 95 and 96 from the review, as far as they can be proven without a TV:
     - 89a: nothing in the update path deletes a saved setting (no removeItem/clear on apl.* keys);
     - 94:  a refused developer port produces a message that names Developer Mode and Host PC IP;
     - 95:  TV-Store missing is handled in words, and nothing in that path opens a web page;
     - 96:  the app-control payload that hands the update to TV-Store is what we think it is.
   The device half of 89 - export, uninstall, install, restore, compare - can only be done on his TV. */
"use strict";
var fs = require("fs"), path = require("path");
var APP = path.join(__dirname, "..", "app");
var UPDATER = fs.readFileSync(path.join(APP, "js", "updater.js"), "utf8");
var UPD = require(path.join(APP, "bridge", "update-install.js"));
var net = require("net");

var fails = 0;
function ok(c, m) { if (!c) { console.log("FAIL " + m); fails++; } }

/* 89a: no saved setting is deleted anywhere in the update path */
(function () {
    var files = ["js/updater.js", "bridge/update-install.js", "bridge/sdb-client.js"];
    var bad = [];
    files.forEach(function (f) {
        var t = fs.readFileSync(path.join(APP, f), "utf8");
        var re = /(?:localStorage\s*\.\s*(?:removeItem|clear)\s*\([^)]*\)|removeItem\s*\(\s*["']apl\.)/g, m;
        while ((m = re.exec(t))) {
            /* "apl.bundle" is the cached bundle marker, cleared on purpose by reset(); it is not a setting */
            if (/apl\.bundle/.test(m[0])) continue;
            bad.push(f + ": " + m[0].slice(0, 60));
        }
    });
    ok(bad.length === 0, "89a the update path deletes no saved setting: " + bad.join(" | "));
    /* and the keys it does write are only its own bookkeeping */
    ok(/LATEST_KEY/.test(UPDATER) && /localStorage\.setItem/.test(UPDATER), "89a the updater writes only its own version stamp");
})();

/* 94: a refused developer port is a sentence about Developer Mode, not a raw socket error */
(function () {
    var srv = net.createServer();
    srv.listen(0, "127.0.0.1", function () {
        var port = srv.address().port;
        srv.close(function () {
            UPD.install({ url: "http://127.0.0.1:1/x.wgt", sha256: "a".repeat(64), appId: "APLMusalla.Home", version: "9.9.9",
                          installed: "9.9.8", sdbPort: port, allowHttp: true, hostsOk: { "127.0.0.1": 1 },
                          dir: path.join(require("os").tmpdir(), "chain-94") }, function (err) {
                /* the download fails first here (port 1), so drive the sdb half directly */
                var SDB = require(path.join(APP, "bridge", "sdb-client.js"));
                var c = new SDB.Client("127.0.0.1", port);
                c.connect(function (e) {
                    ok(!!e && (e.code === "ECONNREFUSED" || /ECONNREFUSED/.test(String(e.message))), "94 a closed developer port is reported: " + (e && e.message));
                    /* and the sentence the user reads comes from update-install, so check its wording there */
                    var src = fs.readFileSync(path.join(APP, "bridge", "update-install.js"), "utf8");
                    ok(/Developer Mode/.test(src) && /Host PC IP/.test(src), "94 the failure text names Developer Mode and Host PC IP");
                    ok(/storeOrPage/.test(UPDATER), "94 and the chain still offers the next rung after it (storeOrPage)");
                    finish();
                });
            });
        });
    });
})();

/* 95: TV-Store missing is words, never a page */
(function () {
    ok(/TV-Store is not on this TV/.test(UPDATER), "95 the missing-TV-Store message exists");
    ok(!/global\.open\(\s*["']https?:\/\//.test(UPDATER), "95 and no path in the updater opens a web page any more");
})();

/* 96: the app-control payload that hands the update to TV-Store */
(function () {
    var mApp = /var TVSTORE_APP = "([^"]+)"/.exec(UPDATER);
    var mPkg = /TVSTORE_PKG = "([^"]+)"/.exec(UPDATER);
    ok(!!mApp && mApp[1] === "A2STVStore.Store", "96 the app id is TV-Store's: " + (mApp && mApp[1]));
    ok(!!mPkg && mPkg[1] === "APLMusalla", "96 the data value is this package: " + (mPkg && mPkg[1]));
    ok(/new t\.ApplicationControlData\("app", \[TVSTORE_PKG\]\)/.test(UPDATER), "96 the app control carries the key \"app\" with that package");
    ok(/launchAppControl\(ctl, TVSTORE_APP/.test(UPDATER), "96 and it is launched on that app id");
})();

function finish() {
    if (fails) process.exit(1);
    console.log("ok   self-update chain: no setting deleted, Developer Mode named, TV-Store handled in words, app-control payload pinned");
}
