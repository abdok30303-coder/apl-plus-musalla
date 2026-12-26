#!/usr/bin/env python3
"""Fails if the daemon text the launcher carries is not the daemon in app/background/daemon.sh.

The TV runs the embedded copy (js/bg-daemon.js, and the same text inside js/app.bundle.js), not
app/background/daemon.sh. That copy drifted unnoticed from 8.9.319 to 8.9.322, so daemon changes in
those builds never reached the TV. Run this before every release; tools/build-wgt.py also runs it and
refuses to package while it fails.

Three things must agree, and --fix checks all three every time (v8.9.324: it used to report success
and leave a stale bundle behind whenever bg-daemon.js already matched):
  1. js/bg-daemon.js holds exactly the current daemon.sh
  2. js/app.bundle.js holds that same text
  3. daemon.sh, js/background-engine.js and the bundle all state the same daemon version

With --fix it writes js/bg-daemon.js and puts the same text into js/app.bundle.js. If the bundle
cannot be brought up to date, it exits non-zero with what to run instead.

Usage:
  python3 tools/check-daemon-embed.py            check only
  python3 tools/check-daemon-embed.py --fix      repair, then check
  python3 tools/check-daemon-embed.py --app DIR  check another tree (used by the test)
"""
import json, os, re, subprocess, sys

PRE = "window.APL_BG_DAEMON = "


def app_dir(argv):
    for i, a in enumerate(argv):
        if a == "--app" and i + 1 < len(argv):
            return os.path.abspath(argv[i + 1])
        if a.startswith("--app="):
            return os.path.abspath(a.split("=", 1)[1])
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app")


def paths(app):
    return (os.path.join(app, "background", "daemon.sh"),
            os.path.join(app, "js", "bg-daemon.js"),
            os.path.join(app, "js", "app.bundle.js"),
            os.path.join(app, "js", "background-engine.js"))


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(s)


def version(pattern, text):
    m = re.search(pattern, text, re.M)
    return m.group(1) if m else None


def inspect(app):
    """Read the four files and report what disagrees. Never writes."""
    sh_p, emb_p, bun_p, eng_p = paths(app)
    d = read(sh_p)
    want = PRE + json.dumps(d, ensure_ascii=True) + ";\n"
    emb = read(emb_p) if os.path.isfile(emb_p) else ""
    bun = read(bun_p) if os.path.isfile(bun_p) else ""
    eng = read(eng_p) if os.path.isfile(eng_p) else ""
    v_sh = version(r'^DAEMON_VER="([^"]+)"', d)
    v_js = version(r'var DAEMON_VERSION = "([^"]+)"', eng)
    v_bun = version(r'var DAEMON_VERSION = "([^"]+)"', bun)
    problems = []
    if emb != want:
        problems.append("js/bg-daemon.js is not the current daemon.sh")
    if want not in bun:
        problems.append("app.bundle.js does not contain the current daemon.sh")
    if not (v_sh and v_sh == v_js == v_bun):
        problems.append("versions differ: daemon.sh %s, background-engine.js %s, bundle %s"
                        % (v_sh, v_js, v_bun))
    return {"sh": d, "want": want, "emb": emb, "bun": bun, "v_sh": v_sh,
            "problems": problems, "paths": (sh_p, emb_p, bun_p, eng_p)}


def fix(app):
    """Bring all three into line, then report what still disagrees (empty list means repaired)."""
    st = inspect(app)
    if not st["problems"]:
        return st
    sh_p, emb_p, bun_p, eng_p = st["paths"]
    want, emb, bun = st["want"], st["emb"], st["bun"]
    # 1) the embedded file itself
    if emb != want:
        write(emb_p, want)
    # 2) the same text inside the bundle, every time there is any difference. The literal in the
    #    bundle is found by its own marker, not by matching the copy in bg-daemon.js: when that copy
    #    is already current, the bundle's stale text is something else and matching it would miss.
    if want not in bun:
        i = bun.find(PRE)
        j = bun.find(";\n", i + len(PRE)) if i >= 0 else -1
        if i >= 0 and j >= 0:
            bun = bun[:i] + want + bun[j + 2:]
            write(bun_p, bun)
        else:
            # no daemon text at all in the bundle: rebuild it from the manifest, which lists
            # js/bg-daemon.js, but only when this is the real tree (make-bundle has its own root)
            mb = os.path.join(os.path.dirname(os.path.dirname(app)), "tools", "make-bundle.py")
            if os.path.isfile(mb) and os.path.abspath(app) == app_dir([]):
                r = subprocess.run([sys.executable, mb], stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, text=True)
                if r.returncode == 0:
                    write(bun_p, read(bun_p))
    # 3) report the state after the repair, not an assumption
    return inspect(app)


def main(argv):
    app = app_dir(argv)
    for p in paths(app):
        if not os.path.isfile(p):
            print("daemon embed: missing %s" % p)
            return 1
    st = inspect(app)
    if st["problems"] and "--fix" in argv:
        st = fix(app)
        if st["problems"]:
            print("\n".join(st["problems"]))
            print("--fix could not make the three agree. Run: python3 tools/make-bundle.py")
            return 1
        print("daemon embed repaired: js/bg-daemon.js and the text inside js/app.bundle.js "
              "now match app/background/daemon.sh")
    if st["problems"]:
        print("\n".join(st["problems"]))
        return 1
    print("daemon embed OK, version", st["v_sh"])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
