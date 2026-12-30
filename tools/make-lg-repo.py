#!/usr/bin/env python3
"""Builds the webOS Homebrew repository for Salah Launcher (branch feat/lg-webos).

    python tools/make-lg-repo.py                      # the repository index alone (no package yet)
    python tools/make-lg-repo.py --ipk dist/salah-launcher-lg-v0.1.0.ipk
                                                      # index + manifest for that package

The Homebrew Channel reads one JSON file per repository: a list of packages, each with a manifest
(id, version, ipkUrl, sha256...). The file lives at docs/lg-repo/apps.json, served by GitHub Pages, so
the URL to add in the channel is:

    https://abdok30303-coder.github.io/apl-plus-musalla/lg-repo/apps.json

Nothing here touches the Samsung release line: the .ipk is an LG release asset, the tag is lg-vX.Y.Z,
and no file outside docs/lg-repo is written.

THE DIRECTORY IS UPDATED IN PLACE, NEVER REPLACED. apps.json, manifest.json and icons/ are the only
files this script writes; description.html and README.md are hand-written and belong to the repository,
so they must already be there and are left untouched. The script refuses to run when either is missing
(v8.9.379: replacing the whole directory with this script's output once dropped both of them, and
apps.json kept pointing fullDescriptionUrl at a description.html that no longer existed - a live 404).
"""
import argparse, hashlib, json, os, shutil, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
APPINFO = os.path.join(ROOT, "webos", "appinfo.json")
OUT = os.path.join(ROOT, "docs", "lg-repo")
REPO_URL = "https://abdok30303-coder.github.io/apl-plus-musalla/lg-repo"
SOURCE_URL = "https://github.com/abdok30303-coder/apl-plus-musalla"
RELEASES = "https://github.com/abdok30303-coder/apl-plus-musalla/releases/download"

TITLE = "Salah Launcher"
DESCRIPTION = ("Prayer times and the full Quran on your TV, Arabic-first and right-to-left: a Hafs Mushaf "
               "with tashkeel that works offline, the adhan, adhkar, qibla, Hijri calendar and a launcher "
               "for your apps. Free and open source, no account, no ads, no tracking.")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def icon(out_dir):
    """160x160 icon, from the app's own icon (the channel asks for a square PNG)."""
    src = os.path.join(ROOT, "app", "icon.png")
    dst = os.path.join(out_dir, "icons", "com.abdok.salahlauncher.png")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        from PIL import Image
        im = Image.open(src).convert("RGBA")
        s = min(im.size)
        im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
        im.resize((160, 160), Image.LANCZOS).save(dst, "PNG")
    except Exception as e:
        if not os.path.isfile(dst):
            shutil.copy2(src, dst)
        print("icon: %s (%s)" % (dst, e))
    return dst


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ipk", help="the packaged .ipk for this release")
    ap.add_argument("--version", help="defaults to webos/appinfo.json")
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--allow-empty-index", action="store_true",
                    help="write an empty channel index on purpose (no package yet)")
    a = ap.parse_args()

    # v8.9.379: the repository directory is updated in place. apps.json and manifest.json are ours;
    # description.html and README.md are hand-written files that apps.json points at, so a missing one
    # is a hard stop - running on anyway is how a live 404 gets published.
    kept = ["description.html", "README.md"]
    missing = [f for f in kept if not os.path.isfile(os.path.join(a.out, f))]
    if missing:
        sys.exit("refusing to run: %s has no %s. This script updates docs/lg-repo in place and never "
                 "replaces it - restore the missing file(s) from git and run again."
                 % (a.out, " and no ".join(missing)))

    # v8.9.379: emptying the channel index is a deliberate act. The channel is published; a run without
    # --ipk used to drop the package silently, so it now needs --allow-empty-index and says so.
    if not a.ipk and not a.allow_empty_index:
        sys.exit("refusing to empty the channel index without --allow-empty-index. "
                 "Pass it deliberately, or pass --ipk.")

    info = json.load(open(APPINFO, encoding="utf-8"))
    # v8.9.194: one number for both platforms - app/version.json is what the launcher and the updater read
    app_version = json.load(open(os.path.join(ROOT, "app", "version.json"), encoding="utf-8"))["version"]
    version = a.version or app_version
    os.makedirs(a.out, exist_ok=True)
    icon(a.out)

    packages = []
    if a.ipk:
        ipk = os.path.abspath(a.ipk)
        if not os.path.isfile(ipk):
            sys.exit("no such file: %s" % ipk)
        tag = "lg-v%s" % version
        asset = "salah-launcher-lg-v%s.ipk" % version
        manifest = {
            "id": info["id"],
            "version": version,
            "type": info.get("type", "web"),
            "title": TITLE,
            "appDescription": DESCRIPTION,
            "iconUri": "%s/icons/%s.png" % (REPO_URL, info["id"]),
            "sourceUrl": SOURCE_URL,
            "rootRequired": False,
            "ipkUrl": "%s/%s/%s" % (RELEASES, tag, asset),
            "ipkHash": {"sha256": sha256(ipk)},
            "ipkSize": os.path.getsize(ipk),
        }
        json.dump(manifest, open(os.path.join(a.out, "manifest.json"), "w", encoding="utf-8"),
                  ensure_ascii=False, indent=2)
        packages.append({
            "id": info["id"],
            "title": TITLE,
            "iconUri": manifest["iconUri"],
            "manifestUrl": "%s/manifest.json" % REPO_URL,
            "manifest": manifest,
            "pool": "main",
            "category": "launcher",
            "requirements": {"webosRelease": ">=6.0"},
            "shortDescription": "Prayer times, adhan and the full Quran on your TV - Arabic first, offline.",
            "fullDescriptionUrl": "%s/description.html" % REPO_URL,
        })
        print("package: %s %s, %s bytes, sha256 %s" % (asset, version, manifest["ipkSize"], manifest["ipkHash"]["sha256"]))
    else:
        # v8.9.379: an empty manifest.json, not a missing one. GitHub Pages serves a missing file as a
        # 404, and "there is no package" is better said by a file than by an absence.
        mf = os.path.join(a.out, "manifest.json")
        json.dump({"packages": []}, open(mf, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        print("no --ipk: an empty manifest.json and an empty index written (the channel lists nothing)")

    index = {
        "paging": {"page": 1, "count": len(packages), "maxPage": 1, "itemsTotal": len(packages),
                   "prevUrl": None, "nextUrl": None},
        "packages": packages,
    }
    json.dump(index, open(os.path.join(a.out, "apps.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.load(open(os.path.join(a.out, "apps.json"), encoding="utf-8"))     # must parse back
    print("index: %s (%d package(s))" % (os.path.join(a.out, "apps.json"), len(packages)))
    print("repository URL: %s/apps.json" % REPO_URL)


if __name__ == "__main__":
    main()
