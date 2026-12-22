"""Builds the LG webOS side of Salah Launcher (branch feat/lg-webos).

    python tools/make-webos.py --preview      the browser preview: a folder that can be served as it is
    python tools/make-webos.py --ipk          the installable package for an LG TV (dist/*.ipk)

Neither touches the Tizen build: app/config.xml, app/background/, app/bridge/ and the Tizen-only
files stay out, and nothing in the shared code is edited here - the LG difference is webos-boot.js
and webos-tizen.js, loaded before everything else.

The preview is built from the same app/ tree, so there is never a second copy of the launcher to
keep in step. What it leaves out is only what is Tizen-only (config.xml, background/, bridge/,
native/, the $WEBAPIS script): every file the pages read travels with it, so the preview shows the
same text the TV shows.
"""
import json, os, re, shutil, subprocess, sys, hashlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
APP = os.path.join(ROOT, "app")
DIST = os.path.join(ROOT, "dist")
APP_ID = "com.abdok.salahlauncher"
# v8.9.193: the LG package follows the launcher's own version, so one number names the build on both
# platforms. app/version.json is the source of truth (it is the file the updater reads).
VERSION = json.load(open(os.path.join(ROOT, "app", "version.json"), encoding="utf-8"))["version"]

# Tizen only: never in an LG package or preview
# v8.9.195: nothing the app reads is dropped any more. The Hadith page (data/riyad), the tafsir inside the
# Quran reader (data/tafsir, data/tafsir-muyassar) and the wisdom library (data/hekam/sec_*.json) were being
# cut for weight, and the pages that read them opened empty on the TV. A page that cannot load its own text
# is not a saving: the LG build now carries the same content as the Samsung one.
DROP = ("config.xml", "TV-TEST.md", "apl-diag.sh", "background", "bridge", "native",
        "js/keys.local.js", "CHANGELOG.md", "docs")

# Inside a kept folder: the Quran audio is out, the short interface sounds stay (the launcher asks for
# them on every key press, and a 404 there is a broken sound, not a saving), and the hekam sections go
# but the index that lists them stays, so nothing asks for a file that is not there.
STAMPS = {}   # files whose final content is only known after the build (js/build.js carries the bundle stamp)

def stamp_bundle(dst):
    """boot.js loads BUILD.bundle by name, so the bundle needs its own stamp or a changed build never arrives."""
    b = os.path.join(dst, "js", "app.bundle.js")
    f = os.path.join(dst, "js", "build.js")
    if not (os.path.isfile(b) and os.path.isfile(f)):
        return
    h = hashlib.md5(open(b, "rb").read()).hexdigest()[:8]
    s2 = open(f, encoding="utf-8").read().replace('"bundle": "js/app.bundle.js"', '"bundle": "js/app.bundle.js?v=%s"' % h)
    open(f, "w", encoding="utf-8").write(s2)

def prune(dst):
    """v8.9.195: no pruning. This used to delete every sound over 200 KB (the adhan and the Ramadan
    cannon) and every data/hekam/sec_*.json, so the adhan was silent and the wisdom page had no text on
    LG while the Samsung build had both. The package now matches the Samsung content exactly."""
    return

# The webOS page: the Tizen page without the $WEBAPIS script, with the two LG files first
def index_html():
    src = open(os.path.join(APP, "index.html"), encoding="utf-8").read()
    src = re.sub(r'[ \t]*<script src="\$WEBAPIS/[^"]*"></script>\n', "", src)
    # a content stamp on the two LG files: the preview is served with a 10-minute cache, and a changed
    # file must reach the browser the moment it is published
    def stamp(name):
        h = hashlib.md5(open(os.path.join(APP, "js", name), "rb").read()).hexdigest()[:8]
        return 'js/%s?v=%s' % (name, h)
    th = hashlib.md5(open(os.path.join(ROOT, "webos", "touch.js"), "rb").read()).hexdigest()[:8]
    lg = ('    <script src="%s"></script>\n    <script src="%s"></script>\n    <script src="js/webos-touch.js?v=%s"></script>\n'
          % (stamp("webos-boot.js"), stamp("webos-tizen.js"), th))
    src = src.replace('    <script src="js/idb-mirror.js"></script>\n', lg + '    <script src="js/idb-mirror.js"></script>\n', 1)
    # every local script and stylesheet gets a content stamp: Pages serves them with a 10-minute cache, and a
    # changed bundle behind an unchanged URL is a page that mixes two versions (the LG boot, then a stale app)
    def stamp_ref(m):
        url = m.group(2)
        if url.startswith(("http", "//", "data:", "$")):
            return m.group(0)
        if url.split("?")[0] == "js/build.js" and "js/build.js" in STAMPS:
            return '%s="js/build.js?v=%s"' % (m.group(1), STAMPS["js/build.js"])
        f = os.path.join(APP, url.split("?")[0])
        if not os.path.isfile(f):
            return m.group(0)
        h = hashlib.md5(open(f, "rb").read()).hexdigest()[:8]
        return '%s="%s?v=%s"' % (m.group(1), url.split("?")[0], h)
    src = re.sub(r'(src|href)="([^"]+)"', stamp_ref, src)
    return src

def copy_app(dst, skip_dirs=()):
    os.makedirs(dst, exist_ok=True)
    for name in os.listdir(APP):
        if name in DROP or name in skip_dirs:
            continue
        s, d = os.path.join(APP, name), os.path.join(dst, name)
        if os.path.isdir(s):
            shutil.copytree(s, d, dirs_exist_ok=True)
        else:
            shutil.copy2(s, d)
    prune(dst)
    stamp_bundle(dst)
    # v8.9.203: index.html stamped js/build.js with the hash of the SOURCE file, but stamp_bundle has just written the
    # bundle's stamp into the copy - so the hash never matched what was served and the browser kept the old build.js
    # for its ten minutes, which kept the old bundle with it (a release that never reaches the page). Stamp the file
    # that is really shipped.
    STAMPS["js/build.js"] = hashlib.md5(open(os.path.join(dst, "js", "build.js"), "rb").read()).hexdigest()[:8]
    # the touch/pointer layer: LG only, so it is copied in here and never lives in app/js (the Tizen bundle)
    shutil.copy2(os.path.join(ROOT, "webos", "touch.js"), os.path.join(dst, "js", "webos-touch.js"))
    for name in DROP:                       # nested paths too (js/keys.local.js, data/tafsir, ...)
        if "/" in name:
            p = os.path.join(dst, name)
            if os.path.isdir(p):
                shutil.rmtree(p, ignore_errors=True)
            elif os.path.isfile(p):
                os.remove(p)                # a file, not a folder: rmtree alone left it in the package
    open(os.path.join(dst, "index.html"), "w", encoding="utf-8").write(index_html())

def card_html():
    return """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>صلاة لانشر — معاينة / Salah Launcher preview</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1220;color:#eef2f8;
 font:16px/1.7 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;padding:28px}
.card{max-width:640px;width:100%;background:#111a2b;border:1px solid #1f2c45;border-radius:20px;padding:28px}
h1{font-size:26px;margin:0 0 6px}
p{margin:0 0 14px;color:#c3cee0}
.badge{display:inline-block;background:#3a1d1d;color:#ffb4b4;border:1px solid #6b2b2b;border-radius:999px;
 padding:3px 12px;font-size:14px;margin:0 0 18px}
a.go{display:block;text-align:center;background:#1f6feb;color:#fff;text-decoration:none;font-weight:700;
 padding:14px 18px;border-radius:14px;font-size:18px}
a.go:hover{background:#2f81f7}
small{display:block;margin-top:14px;color:#8ea0bb;font-size:13px}
</style>
</head>
<body>
<div class="card">
  <h1>صلاة لانشر — نسخة LG</h1>
  <p>لانشر لشاشة التلفزيون: مواقيت الصلاة والأذان، الأذكار والتسبيح، المصحف، الراديو، والخلفيات.</p>
  <div class="badge">معاينة ببيانات تجريبية · Demo preview with sample data</div>
  <a class="go" href="play.html">افتح المعاينة · Open the preview</a>
  <small>هذه ليست نسخة التلفزيون: التطبيقات والأصوات هنا تجريبية. النسخة الحقيقية تُثبَّت على شاشة LG.</small>
</div>
</body>
</html>
"""

PLAY_HTML = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>صلاة لانشر — معاينة / Salah Launcher preview</title>
<style>
html,body{margin:0;height:100%;background:#05070c;overflow:hidden;touch-action:none;overscroll-behavior:none;
 -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#fit{position:absolute;top:0;left:0;width:1920px;height:1080px;border:0;transform-origin:top left}
#note{position:fixed;left:10px;bottom:10px;z-index:9;font:600 12px/1.5 -apple-system,system-ui,sans-serif;
 color:#ffb4b4;background:rgba(58,29,29,.9);border:1px solid #6b2b2b;border-radius:999px;padding:2px 10px}
#rot{display:none;position:fixed;top:0;left:0;right:0;z-index:8;padding:8px 12px;text-align:center;
 font:600 13px/1.5 -apple-system,system-ui,sans-serif;color:#cfe0ff;background:#12203a;border-bottom:1px solid #1f2c45}
</style>
</head>
<body>
<div id="rot">لف الموبايل بالعرض · Turn your phone sideways for a bigger picture</div>
<iframe id="fit" src="app/index.html" title="Salah Launcher preview" allow="autoplay"></iframe>
<div id="note">معاينة · preview</div>
<script>
/* The launcher is a 1920 x 1080 screen. On a phone held upright that is a narrow strip in the middle,
   so the page says which way to turn it and gives the strip the whole width until then. */
function fit(){
  var f = document.getElementById("fit"), rot = document.getElementById("rot");
  var portrait = window.innerHeight > window.innerWidth;
  rot.style.display = portrait ? "block" : "none";
  var top = portrait ? rot.offsetHeight : 0;
  var h = window.innerHeight - top;
  var s = Math.min(window.innerWidth/1920, h/1080);
  f.style.transform = "scale(" + s + ")";
  f.style.left = Math.max(0, (window.innerWidth - 1920*s)/2) + "px";
  f.style.top  = (top + Math.max(0, (h - 1080*s)/2)) + "px";
}
window.addEventListener("resize", fit); window.addEventListener("orientationchange", function(){ setTimeout(fit, 120); }); fit();
</script>
</body>
</html>
"""

def build_preview(out):
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    copy_app(os.path.join(out, "app"))
    open(os.path.join(out, "play.html"), "w", encoding="utf-8").write(PLAY_HTML)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(card_html())
    size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(out) for f in fs)
    print("preview: %s (%.1f MB)" % (out, size / 1048576.0))

def build_ipk():
    stage = os.path.join(DIST, "ipk")
    if os.path.isdir(stage):
        shutil.rmtree(stage)
    data = os.path.join(stage, "data")
    os.makedirs(data)
    copy_app(data)
    # the licence of the code this launcher is built on (MIT, Knikt / APL Launcher) and the notice that
    # says what the LG layer is: both travel with the package, as MIT requires
    for src, name in ((os.path.join(ROOT, "LICENSE"), "LICENSE"),
                      (os.path.join(ROOT, "webos", "NOTICE.md"), "NOTICE.md")):
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(data, name))
    json.dump({
        "id": APP_ID, "version": VERSION, "vendor": "Abdulrahman Elsied",
        "type": "web", "main": "index.html", "title": "صلاة لانشر", "icon": "icon.png",
        "resolution": "1920x1080", "disableBackHistoryAPI": True, "handlesRelaunch": True,
        "noSplashOnLaunch": False, "trustLevel": "default",
    }, open(os.path.join(data, "appinfo.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=4)
    ctl = os.path.join(stage, "control")
    os.makedirs(ctl)
    open(os.path.join(ctl, "control"), "w").write(
        "Package: %s\nVersion: %s\nArchitecture: all\nMaintainer: Abdulrahman Elsied\n"
        "Description: Salah Launcher for LG webOS - prayer times, adhan and the Quran on the TV\n" % (APP_ID, VERSION))
    open(os.path.join(stage, "debian-binary"), "w").write("2.0\n")
    for name, src in (("control.tar.gz", ctl), ("data.tar.gz", data)):
        subprocess.check_call(["tar", "-czf", os.path.join(stage, name), "-C", src, "."])
    # The official packager when it is installed (proper packageinfo.json + control, the format the
    # Homebrew Channel and the TV expect); the plain ar/tar layout otherwise. Neither signs the package:
    # signing needs an LG developer certificate.
    ares = os.environ.get("ARES_PACKAGE") or shutil.which("ares-package")
    out = os.path.join(DIST, "salah-launcher-lg-v%s.ipk" % VERSION)
    if ares:
        tmp = os.path.join(stage, "out")
        os.makedirs(tmp, exist_ok=True)
        subprocess.check_call([ares, "-o", tmp, data])
        built = [os.path.join(tmp, f) for f in os.listdir(tmp) if f.endswith(".ipk")]
        if built:
            if os.path.exists(out):
                os.remove(out)
            shutil.move(built[0], out)
            print("ipk (ares-package, unsigned): %s (%.1f MB)" % (out, os.path.getsize(out) / 1048576.0))
            print("sha256: %s" % hashlib.sha256(open(out, "rb").read()).hexdigest())
            return
    if os.path.exists(out):
        os.remove(out)
    subprocess.check_call(["ar", "rc", out, os.path.join(stage, "debian-binary"),
                           os.path.join(stage, "control.tar.gz"), os.path.join(stage, "data.tar.gz")])
    print("ipk: %s (%.1f MB)" % (out, os.path.getsize(out) / 1048576.0))
    print("sha256: %s" % hashlib.sha256(open(out, "rb").read()).hexdigest())

if "--preview" in sys.argv:
    i = sys.argv.index("--preview")
    out = sys.argv[i + 1] if len(sys.argv) > i + 1 and not sys.argv[i + 1].startswith("-") else os.path.join(DIST, "lg-preview")
    build_preview(out)
elif "--ipk" in sys.argv:
    build_ipk()
else:
    print(__doc__)
