#!/usr/bin/env python3
"""translation-coverage.py - which APL.t("...") strings have no Arabic entry (audit A16).

Reads the Arabic table (app/js/lang-ar.js) and every APL.t("literal") call in app/js/*.js
(app.bundle.js excluded: it is generated). Prints the missing keys, one per line, with the
first file that uses each, and a summary. Exit code 1 when something is missing, so CI or a
pre-release check can gate on it. Read-only: it never edits a file.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")
TABLE = os.path.join(APP, "js", "lang-ar.js")

KEY_RE = re.compile(r'^\s*"((?:[^"\\]|\\.)*)"\s*:\s*"', re.M)
CALL_RE = re.compile(r'APL\.t\(\s*"((?:[^"\\]|\\.)*)"')


def table_keys():
    src = open(TABLE, encoding="utf-8").read()
    keys = set()
    for m in KEY_RE.finditer(src):
        try:
            keys.add(json.loads('"%s"' % m.group(1)))
        except Exception:
            keys.add(m.group(1))
    return keys


def used_keys():
    used = {}
    for path in sorted(glob.glob(os.path.join(APP, "js", "*.js"))):
        if path.endswith("app.bundle.js"):
            continue
        src = open(path, encoding="utf-8", errors="replace").read()
        for m in CALL_RE.finditer(src):
            raw = m.group(1)
            try:
                text = json.loads('"%s"' % raw)
            except Exception:
                text = raw
            if text not in used:
                used[text] = os.path.basename(path)
    return used


def main():
    keys = table_keys()
    used = used_keys()
    missing = sorted((k, f) for k, f in used.items() if k not in keys and k.strip())
    for k, f in missing:
        print("%s\t%s" % (f, k.replace("\n", "\\n")))
    print("---")
    print("strings used: %d | in the Arabic table: %d | missing: %d" % (len(used), len(keys), len(missing)))
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
