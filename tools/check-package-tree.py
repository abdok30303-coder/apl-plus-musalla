#!/usr/bin/env python3
"""Fails if the .wgt does not carry exactly the app/ tree it is being published with.

The .sha256 beside a package only proves the file has not changed since it was hashed. It says nothing about which tree
built it, so a package that does not correspond to the commit being published could go out and nobody could tell by
eye - which is exactly the case when a branch carrying a series of fixes is published.

This compares every entry in the package with the same path under app/: the same set of files, and the same bytes.

Usage:
  python3 tools/check-package-tree.py releases/salah-launcher-v8.9.374.wgt app
"""
import hashlib
import os
import sys
import zipfile


# The same exclusions tools/build-wgt.py applies: dev-only files that live in the repo and are never shipped, and the
# compiled helper that ships on purpose (v8.9.379: the bridge runs it from res/wgt/native/, so the package must carry it).
EXCLUDE_NAMES = {"TV-TEST.md", "apl-diag.sh"}
SHIP_ON_PURPOSE = {"native/APLSourceHandoff.dll", "native/APLSourceHandoff.runtimeconfig.json"}
EXCLUDE_EXT = {".cs", ".csproj", ".pyc", ".pyo"}
EXCLUDE_PREFIX = ("js/_p_",)
EXCLUDE_DIRS = {"__pycache__"}


def skipped(rel):
    base = os.path.basename(rel)
    if rel in SHIP_ON_PURPOSE:
        return False
    if any(part in EXCLUDE_DIRS for part in rel.split("/")[:-1]):
        return True
    return (base in EXCLUDE_NAMES or os.path.splitext(base)[1].lower() in EXCLUDE_EXT
            or any(rel.startswith(pf) for pf in EXCLUDE_PREFIX))


def tree(root):
    out = {}
    for dirpath, _dirnames, filenames in os.walk(root):
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if skipped(rel):
                continue
            with open(full, "rb") as f:
                out[rel] = hashlib.sha256(f.read()).hexdigest()
    return out


def main(argv):
    if len(argv) < 3:
        sys.exit("usage: check-package-tree.py <package.wgt> <app-dir>")
    pkg, app = argv[1], argv[2]
    if not os.path.isfile(pkg):
        sys.exit("check-package-tree: %s does not exist" % pkg)
    if not os.path.isdir(app):
        sys.exit("check-package-tree: %s is not a directory" % app)
    with zipfile.ZipFile(pkg) as z:
        inside = {}
        for n in z.namelist():
            if n.endswith("/"):
                continue
            inside[n] = hashlib.sha256(z.read(n)).hexdigest()
    want = tree(app)
    problems = []
    for n, h in sorted(inside.items()):
        if n not in want:
            problems.append("%s is in the package and not in the tree" % n)
        elif want[n] != h:
            problems.append("%s differs from the tree" % n)
    for n in sorted(want):
        if n not in inside:
            problems.append("%s is in the tree and not in the package" % n)
    if problems:
        print("check-package-tree: the package does not match %s:" % app)
        for p in problems[:20]:
            print("  " + p)
        if len(problems) > 20:
            print("  ... and %d more" % (len(problems) - 20))
        return 1
    print("check-package-tree: OK, %d files match the tree byte for byte" % len(inside))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
