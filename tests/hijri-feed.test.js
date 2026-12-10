/* tools/hijri_feed.py: the GitHub Action's updater for feed/hijri-announced.json.
   Runs the real script on a copy of the feed with a saved page, so nothing here touches the network.
   It checks the three rules the owner set: only a missing month is added, an entry already in the file
   is never rewritten, and a page that does not carry the expected month (or a date far from the
   estimate) changes nothing. It also checks the engine rule that a date corrected by hand wins over
   an online announcement even when the correction predates the stored base (v8.7.52). */
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var root = path.join(__dirname, "..");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hijri-feed-"));
var feedPath = path.join(tmp, "hijri-announced.json");
/* The working copy is the shipped feed with the newest announced month taken out, so these checks keep meaning the
   same thing every time a month is added (they used to break the day a new month landed in the file). */
function monthAtLeast(key, y, m) {
    var p = String(key).split("-");
    return Number(p[0]) > y || (Number(p[0]) === y && Number(p[1]) >= m);
}
var shippedFeed = JSON.parse(fs.readFileSync(path.join(root, "feed/hijri-announced.json"), "utf8"));
var newestMonth = Object.keys(shippedFeed.countries.EG).sort(function (a, b) {
    var x = a.split("-"), y = b.split("-");
    return (Number(x[0]) - Number(y[0])) || (Number(x[1]) - Number(y[1]));
}).pop();
delete shippedFeed.countries.EG[newestMonth];
fs.writeFileSync(feedPath, JSON.stringify(shippedFeed, null, 2) + "\n", "utf8");
var page = path.join(tmp, "ok.html");
fs.writeFileSync(page, "<html><body><div class=\"article\"><p>تعلن دار الإفتاء المصرية أن غرة شهر رجب لعام ١٤٤٨ هـ " +
    "ستكون يوم الأربعاء الموافق ١٠ ديسمبر ٢٠٢٦ م، بعد ثبوت رؤية الهلال.</p></div></body></html>", "utf8");
var wrongMonth = path.join(tmp, "wrong.html");
fs.writeFileSync(wrongMonth, fs.readFileSync(page, "utf8").replace("رجب", "شعبان"), "utf8");
var farDate = path.join(tmp, "far.html");
fs.writeFileSync(farDate, fs.readFileSync(page, "utf8").replace("١٠ ديسمبر ٢٠٢٦", "٨ فبراير ٢٠٢٧"), "utf8");

function run(html, today, extra) {
    var args = [path.join(root, "tools/hijri_feed.py"), "--file", feedPath, "--html", html, "--force", "--today", today]
        .concat(extra || []);
    var r = cp.spawnSync("python3", args, { encoding: "utf8" });
    return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}
function feed() { return JSON.parse(fs.readFileSync(feedPath, "utf8")); }

var before = fs.readFileSync(feedPath, "utf8");
var r1 = run(page, "2026-12-05");
ok(r1.code === 0, "day 25 of the month exits 0");
ok(/not ending yet/.test(r1.out), "day 25 is before the month-end window, so nothing is fetched");
ok(fs.readFileSync(feedPath, "utf8") === before, "and the feed is untouched");

var r2 = run(wrongMonth, "2026-12-09");
ok(r2.code === 0 && fs.readFileSync(feedPath, "utf8") === before, "a page about another month changes nothing");
ok(/no clear announcement/.test(r2.out), "and says so in the log");

var r3 = run(farDate, "2026-12-09");
ok(r3.code === 0 && fs.readFileSync(feedPath, "utf8") === before, "a date far from the estimate (8 Feb 2027) is refused");

var r4 = run(page, "2026-12-09", ["--no-commit"]);
ok(r4.code === 0, "the announcement run exits 0");
ok(feed().countries.EG["1448-7"] === "2026-12-10", "it added 1448-7 = 2026-12-10");
ok(feed().updated === "2026-12-09", "updated is the Cairo run date");
ok(feed().countries.EG["1448-6"] === "2026-11-11", "the month before it is unchanged");

var after = fs.readFileSync(feedPath, "utf8");
var r5 = run(page, "2026-12-09", ["--no-commit"]);
ok(r5.code === 0 && /already in the file/.test(r5.out), "a second run on the same day sees the month is already there");
ok(fs.readFileSync(feedPath, "utf8") === after, "and rewrites nothing");
var r6 = run(page, "2026-12-10", ["--no-commit"]);
ok(r6.code === 0 && /not ending yet/.test(r6.out) && fs.readFileSync(feedPath, "utf8") === after,
    "on the first day of the new month the file is complete and nothing is added");

/* the file the launcher reads: the format js/islamic.js feedSanitize accepts, month keys sorted */
var raw = fs.readFileSync(path.join(root, "feed/hijri-announced.json"), "utf8");
ok(/"updated": "\d{4}-\d{2}-\d{2}"/.test(raw) && /"countries"/.test(raw) && /"EG"/.test(raw), "the shipped feed keeps its updated/countries/EG shape");

/* the engine rule: a hand correction wins over an announcement, even with no stored base */
var ij = fs.readFileSync(path.join(root, "app/js/islamic.js"), "utf8");
ok(/if \(typeof fb\[key\] === "number" && Math\.abs\(fb\[key\] - r\.start\) <= 5\) s = fb\[key\] \+ dd;/.test(ij),
    "a corrected month with a stored base is taken from that base");
ok(/else s = r\.start \+ dd;/.test(ij), "a correction without a base is counted from the estimate, never from the announcement");
ok(/if \(fm\[key\] !== undefined && Math\.abs\(fm\[key\] - r\.start\) <= 3\)/.test(ij), "an online announcement more than 3 days from the estimate is ignored");
ok(!/feedSave\([^)]*hijriFix/.test(ij), "a feed update never writes the manual correction keys");


/* the self-test the workflow runs before it does anything */
var c1 = cp.spawnSync("python3", [path.join(root, "tools/hijri_feed.py"), "--check"], { encoding: "utf8" });
ok(c1.status === 0 && /PASS/.test(c1.stdout), "--check passes on the shipped feed and the workflow");
var brokenPath = path.join(tmp, "broken.json");
var bj = JSON.parse(fs.readFileSync(path.join(root, "feed/hijri-announced.json"), "utf8"));
bj.countries.EG["1448-7"] = "2026-12-30";                    /* 49 days after 1448-6: not a Hijri month */
fs.writeFileSync(brokenPath, JSON.stringify(bj, null, 2));
var c2 = cp.spawnSync("python3", [path.join(root, "tools/hijri_feed.py"), "--check", "--file", brokenPath], { encoding: "utf8" });
ok(c2.status === 1 && /FAIL/.test(c2.stdout), "--check fails when a month is not 29 or 30 days after the one before");
var noScript = path.join(tmp, "wf.yml");
fs.writeFileSync(noScript, "name: x\non:\n  workflow_dispatch:\n");
var c3 = cp.spawnSync("python3", [path.join(root, "tools/hijri_feed.py"), "--check", "--workflow", noScript], { encoding: "utf8" });
ok(c3.status === 1 && /cron/.test(c3.stdout), "--check fails when the workflow loses its schedule");

/* the real bulletins write the day and the year in words, and only the sentence that says
   "أول أيام شهر" may give the date: the publication date in the page header never can. */
var spelled = path.join(tmp, "spelled.html");
fs.writeFileSync(spelled, "<html><body><p>09 نوفمبر 2026 م</p><p>وأن يوم الأربعاء الموافق الحادي عشر من شهر نوفمبر " +
    "لعام ألفين وستة وعشرين ميلاديًّا هو أول أيام شهر جمادى الآخرة لعام ألف وأربعمائة وثمانية وأربعين هجريًّا.</p></body></html>", "utf8");
var feed1448_5 = path.join(tmp, "up-to-1448-5.json");
var fj = JSON.parse(fs.readFileSync(path.join(root, "feed/hijri-announced.json"), "utf8"));
Object.keys(fj.countries.EG).forEach(function (k) { if (monthAtLeast(k, 1448, 6)) delete fj.countries.EG[k]; });
fs.writeFileSync(feed1448_5, JSON.stringify(fj, null, 2));
function runOn(file, html, today) {
    var r = cp.spawnSync("python3", [path.join(root, "tools/hijri_feed.py"), "--file", file, "--html", html,
        "--force", "--today", today, "--no-commit"], { encoding: "utf8" });
    return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}
var r7 = runOn(feed1448_5, spelled, "2026-11-10");
ok(r7.code === 0 && JSON.parse(fs.readFileSync(feed1448_5, "utf8")).countries.EG["1448-6"] === "2026-11-11",
    "a bulletin that spells the date out gives 11 November, not the 9 November in its header");

var relPath = path.join(tmp, "relative.html");
fs.writeFileSync(relPath, "<html><body><h1>09 نوفمبر 2026 م</h1><p>دار الإفتاء: بعد غد أول أيام شهر جمادى الآخرة 1448</p></body></html>", "utf8");
var feedCopy = path.join(tmp, "rel.json");
fs.copyFileSync(feed1448_5, feedCopy);
var beforeRel = fs.readFileSync(feedCopy, "utf8");
var r8 = runOn(feedCopy, relPath, "2026-11-10");
ok(r8.code === 0 && fs.readFileSync(feedCopy, "utf8") === beforeRel,
    "a headline that only says \"بعد غد\" changes nothing (the header date is never taken as the announcement)");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? ("FAILED " + fails) : "PASS: hijri feed updater: adds only a missing month, never rewrites, never moves a hand correction");
process.exit(fails ? 1 : 0);
