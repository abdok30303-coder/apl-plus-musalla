#!/usr/bin/env python3
"""Read-only check: which lines of a candidate adhkar .txt are already in app/js/adhkar.js.
Usage: python3 tools/adhkar-dedupe.py candidates.txt   (one dhikr per line, or blocks split by blank lines)
Arabic is normalised first (diacritics, tatweel, alef/hamza/ya/ta-marbuta forms, punctuation, narrator tail, repeat counts)."""
import re, sys, difflib, unicodedata, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def norm(t):
    t = unicodedata.normalize("NFKD", t)
    t = re.sub(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]", "", t)      # tashkeel, small marks, tatweel
    t = re.sub(r"رواه[^.]*\.?\s*$", "", t)                                           # narrator tail
    t = re.sub(r"\([^)]*(مرات|مرة|مرّات)[^)]*\)", "", t)                              # repeat count
    t = re.sub(r"[إأآٱ]", "ا", t).replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي").replace("ء", "")
    t = re.sub(r"[{}()\[\]«»\"'.,،؛:;!؟?\-–—]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t
def existing():
    src = open(os.path.join(ROOT, "app/js/adhkar.js"), encoding="utf-8").read()
    out = []
    tab = None
    for line in src.splitlines():
        m = re.match(r"\s*var (MORNING|EVENING|AFTERPRAYER|SLEEP|DUAS) = \[", line)
        if m: tab = m.group(1).lower(); continue
        m = re.match(r'\s*\{ text: "((?:[^"\\]|\\.)*)"', line)
        if m and tab: out.append((tab, sum(1 for o in out if o[0] == tab), m.group(1).replace('\\"', '"')))
    return out
def candidates(path):
    raw = open(path, encoding="utf-8").read().replace("\r", "")
    blocks = [b.strip() for b in re.split(r"\n\s*\n", raw) if b.strip()]
    if len(blocks) <= 1: blocks = [l.strip() for l in raw.split("\n") if l.strip()]
    return blocks
def main():
    ex = [(t, i, x, norm(x)) for t, i, x in existing()]
    if len(sys.argv) < 2:
        print("existing entries: %d" % len(ex)); seen = {}
        for t, i, x, n in ex: seen.setdefault(n, []).append(t)
        print("distinct after normalising: %d" % len(seen)); return
    cands = candidates(sys.argv[1]); dup = 0; seen = {}
    for c in cands:
        n = norm(c)
        if not n: continue
        best = (0, None, False)
        for t, i, x, nx in ex:
            r = difflib.SequenceMatcher(None, n, nx).ratio()
            part = (n in nx or nx in n) and min(len(n), len(nx)) > 12 and r < 0.9
            if part: r = 0.95
            if r > best[0]: best = (r, (t, i), part)
        status = ("CONTAINED-IN/CONTAINS-EXISTING" if len(best) > 2 and best[2] else "DUP-EXISTING") if best[0] >= 0.9 else ("SIMILAR" if best[0] >= 0.75 else "new")
        if n in seen: status = "DUP-IN-FILE"
        seen[n] = 1
        if status != "new": dup += 1
        print("[%s] %.2f %s%s | %s" % (status, best[0], best[1][0] if best[1] else "", ("#%d" % best[1][1]) if best[1] else "", c[:70]))
    print("\n%d candidates, %d flagged, %d new" % (len(cands), dup, len(cands) - dup))
main()
