#!/usr/bin/env python3
"""Dev-only: build releases/salah-launcher-v<version>.wgt from app/, plus its .sha256.

The package is the app/ tree zipped, with config.xml at the root, the same shape as
every previous release (tools/build-legacy.py zips its own variant the same way).
The version comes from app/config.xml, so the file name always matches the package.

Usage:
  python3 tools/build-wgt.py
"""
import hashlib
import json
import time, subprocess
import os
import re
import sys
import zlib
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")
RELEASES = os.environ.get("WGT_OUT_DIR") or os.path.join(ROOT, "releases")


SKIP_EXT = (".webp", ".jpg", ".jpeg", ".woff2", ".png", ".mp3", ".ogg")


def _deflate(raw, name):
    """Raw deflate stream. Zopfli (pip install zopfli) is 4-6% smaller than zlib and any unzip reads it;
    without the module, or for files that do not compress, plain zlib level 9 is used."""
    best = None
    try:
        co = zlib.compressobj(9, zlib.DEFLATED, -15)
        best = co.compress(raw) + co.flush()
        if not name.lower().endswith(SKIP_EXT) and len(raw) > 2048:
            import zopfli.zlib as zz
            cache = os.environ.get("ZOPFLI_CACHE")
            cf = os.path.join(cache, hashlib.sha1(raw).hexdigest()) if cache else None
            if cf and os.path.isfile(cf):
                z = open(cf, "rb").read()
            else:
                z = zz.compress(raw, numiterations=int(os.environ.get("ZOPFLI_ITER", "5")))[2:-4]
                if cf:
                    os.makedirs(cache, exist_ok=True)
                    open(cf, "wb").write(z)
            if len(z) < len(best):
                best = z
    except ImportError:
        pass
    return best


# Dev-only files kept in the repo but not shipped to a TV: the test checklist, the C# source and project of the native
# source hand-off (a change to them cannot reach a TV without a .NET Core 3.1 build, which this repo does not do), and
# apl-diag.sh (a dev tool too: ux-extras.js rootDiag() has a built-in fallback).
# v8.9.379: the compiled helper IS shipped, on purpose. bridge/service.js:862-880 runs it from res/wgt/native/ to send the
# source request in an EFL animator frame, so a package without it answers "native-helper-missing" (exit 127) for ever.
# It used to be listed below as excluded, and this check compared the whole path inside the package against bare file
# names, so the name never matched: the dll shipped in every .wgt while the comment and the changelog said the opposite.
# The list below now means what it says, _skip matches a name anywhere in the tree, and what ships ships by name here.
EXCLUDE_NAMES = {"TV-TEST.md", "apl-diag.sh"}
SHIP_ON_PURPOSE = {"native/APLSourceHandoff.dll", "native/APLSourceHandoff.runtimeconfig.json"}
EXCLUDE_EXT = {".cs", ".csproj", ".pyc", ".pyo"}
EXCLUDE_PREFIX = ("js/_p_",)   # local scratch files, never tracked
# v8.9.374: a compiled Python file that nothing shipped was in the package for a while - 8.9.372 carries
# background/__pycache__/ez-page-receiver.cpython-310.pyc - because a build ran while that folder was in the tree.
# A .pyc is never part of the app, and it made the package differ from the tree it claims to be.
EXCLUDE_DIRS = {"__pycache__"}


def _skip(rel):
    base = os.path.basename(rel)
    if rel in SHIP_ON_PURPOSE:
        return False
    if any(part in EXCLUDE_DIRS for part in rel.split("/")[:-1]):
        return True
    return (base in EXCLUDE_NAMES or os.path.splitext(base)[1].lower() in EXCLUDE_EXT
            or any(rel.startswith(pf) for pf in EXCLUDE_PREFIX))


def zip_tree(stage, out_path):
    """Same shape as before (every folder entry, then files, config.xml reachable at the root), written by hand so the
    deflate streams can come from zopfli. Standard zip, no zip64 needed (the package is far below 4 GB)."""
    import struct
    if os.path.exists(out_path):
        os.remove(out_path)
    entries = []
    for base, dirs, files in os.walk(stage):
        dirs.sort()
        for name in sorted(dirs):
            full = os.path.join(base, name)
            entries.append((os.path.relpath(full, stage).replace(os.sep, "/") + "/", None))
        for name in sorted(files):
            full = os.path.join(base, name)
            rel = os.path.relpath(full, stage).replace(os.sep, "/")
            if _skip(rel):
                continue
            entries.append((rel, full))
    out = open(out_path, "wb")
    central = []
    dostime, dosdate = 0, (1 << 5) | 1 | ((2020 - 1980) << 9)
    for name, full in entries:
        nb = name.encode("utf-8")
        if full is None:
            data, comp, method = b"", b"", 0
            ext = 0x10 | (0o40755 << 16)
        else:
            data = open(full, "rb").read()
            comp = _deflate(data, name) if data else b""
            method = 8
            if not data or len(comp) >= len(data):
                comp, method = data, 0
            ext = 0o100644 << 16
        crc = zlib.crc32(data) & 0xffffffff
        off = out.tell()
        flag = 0x800
        out.write(struct.pack("<IHHHHHIIIHH", 0x04034b50, 20, flag, method, dostime, dosdate, crc, len(comp), len(data), len(nb), 0))
        out.write(nb); out.write(comp)
        central.append(struct.pack("<IHHHHHHIIIHHHHHII", 0x02014b50, 0x031e, 20, flag, method, dostime, dosdate, crc, len(comp), len(data), len(nb), 0, 0, 0, 0, ext, off) + nb)
    cd_off = out.tell()
    for r in central:
        out.write(r)
    cd_len = out.tell() - cd_off
    out.write(struct.pack("<IHHHHIIH", 0x06054b50, 0, 0, len(central), len(central), cd_len, cd_off, 0))
    out.close()


def _manifest_version():
    raw = open(os.path.join(APP, "js", "build.js"), "r", encoding="utf-8").read()
    m = re.search(r'"version":\s*"([^"]+)"', raw)
    return m.group(1) if m else None


def _css_structure_problem():
    """v8.9.99: refuse to build a package whose CSS is structurally broken. v8.9.98 shipped
    .saver__hadith-b { never closed (custom.css:5046): the browser dropped every rule after it,
    636 lines including the whole new adhkar grid, and the adhkar page fell back to one column.
    An unclosed /* does the same. Both are silent at runtime, so they are checked here."""
    import glob
    for f in sorted(glob.glob(os.path.join(APP, "css", "*.css"))):
        raw = open(f, encoding="utf-8", errors="replace").read()
        i = raw.find("/*")
        while i >= 0:
            j = raw.find("*/", i + 2)
            if j < 0:
                return "%s:%d: unclosed /* comment - every rule after it is dropped" % (os.path.relpath(f, ROOT), raw.count("\n", 0, i) + 1)
            i = raw.find("/*", j + 2)
        clean = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), raw, flags=re.S)
        depth = last_zero = 0
        for idx, line in enumerate(clean.split("\n"), 1):
            depth += line.count("{") - line.count("}")
            if depth < 0:
                return "%s:%d: extra } - the rules around it are dropped" % (os.path.relpath(f, ROOT), idx)
            if depth == 0:
                last_zero = idx
        if depth > 0:
            return "%s:%d: this rule is never closed (%d unclosed at end of file) - every rule after it is dropped" % (os.path.relpath(f, ROOT), last_zero + 1, depth)
    return None


def main():
    cfg = open(os.path.join(APP, "config.xml"), encoding="utf-8").read()
    m = re.search(r'version="(\d+\.\d+\.\d+)"', cfg)
    if not m:
        sys.exit("build-wgt: no version in app/config.xml")
    version = m.group(1)
    bad = _css_structure_problem()
    if bad:
        sys.exit("build-wgt: CSS is structurally broken, fix it before packaging - %s" % bad)
    mv = _manifest_version()
    if mv != version:
        sys.exit("build-wgt: js/build.js version %r does not match config.xml %r - the TV installer would refuse the package (wrong-version-in-package)" % (mv, version))
    # v8.9.324: the daemon text the TV actually runs is the copy embedded in the launcher, not
    # app/background/daemon.sh. That copy drifted unnoticed from 8.9.319 to 8.9.322, so every
    # daemon change in those builds never reached the TV. The build now refuses to package a
    # launcher whose embedded daemon is not the current daemon.sh (tools/check-daemon-embed.py --fix
    # rewrites it, then rebuild the bundle with tools/make-bundle.py).
    emb = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "check-daemon-embed.py")],
                         cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if emb.returncode != 0:
        sys.exit("build-wgt: the embedded daemon does not match app/background/daemon.sh, "
                 "so the TV would run an old daemon - run\n"
                 "  python3 tools/check-daemon-embed.py --fix && python3 tools/make-bundle.py\n"
                 "and build again.\n%s" % (emb.stdout or "").strip())
    if not os.path.isfile(os.path.join(APP, "config.xml")):
        sys.exit("build-wgt: app/config.xml is missing")
    # v8.9.374: the bundle is committed by hand, so nothing in a local build said whether it still matched the js
    # sources. The workflow checks it (make-bundle.py --check); the build checks it now too, so a stale bundle cannot
    # be packaged by anyone running this script.
    bun = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "make-bundle.py"), "--check"],
                         cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if bun.returncode != 0:
        sys.exit("build-wgt: app/js/app.bundle.js does not match the js sources, so the TV would run an old bundle - run\n"
                 "  python3 tools/make-bundle.py && python3 tools/check-daemon-embed.py --fix\n"
                 "and build again.\n%s" % (bun.stdout or "").strip())
    os.makedirs(RELEASES, exist_ok=True)
    out = os.path.join(RELEASES, "salah-launcher-v%s.wgt" % version)
    zip_tree(APP, out)
    digest = hashlib.sha256(open(out, "rb").read()).hexdigest()
    with open(out + ".sha256", "w", encoding="utf-8", newline="\n") as f:
        f.write("%s  %s\n" % (digest, os.path.basename(out)))
    # v8.9.374: which commit this package was built from. Without it a .wgt can be published that does not correspond to
    # the tree being released, and nobody can tell by eye - the release workflow checks the hash beside the file, which
    # only proves the file has not changed since it was hashed. The workflow refuses a package whose commit is not the
    # commit being published, and whose own version.json does not match the tag.
    commit = ""
    dirty = ""
    try:
        commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, text=True).stdout.strip()
        # the package and its sidecars are this script's own outputs: they are never a "dirty tree", or the flag could
        # never be false
        dirty = "\n".join(ln for ln in subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, stdout=subprocess.PIPE,
                                                       stderr=subprocess.DEVNULL, text=True).stdout.splitlines()
                           if "releases/salah-launcher-" not in ln).strip()
    except Exception:
        commit = ""
    prov = {
        "version": version,
        "commit": commit,
        "tree_dirty": bool(dirty),
        "sha256": digest,
        "size": os.path.getsize(out),
        "built_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    with open(out + ".build.json", "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(prov, indent=2, sort_keys=True) + "\n")
    if dirty:
        print("NOTE: the working tree has uncommitted changes; the package cannot be traced to its commit until they")
        print("  are committed. The release workflow refuses a package whose build.json commit is not the commit")
        print("  being published, so commit before tagging.")
    print("wgt: %s" % out)
    print("  version %s, size %.1f MB, sha256 %s" % (version, os.path.getsize(out) / 1e6, digest))
    tracked = subprocess.run(["git", "ls-files", "--error-unmatch", os.path.relpath(out, ROOT)],
                             cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    if not tracked:
        print("WARNING: %s is not committed to git. The TV updater reads the package and its .sha256" % os.path.basename(out))
        print("  from releases/ on main over raw.githubusercontent - commit BOTH files before announcing")
        print("  the update, or the TV stops at 'could not verify the file'. (v8.8.6 missed this step.)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
