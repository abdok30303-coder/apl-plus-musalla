#!/usr/bin/env python3
"""Dev-only: write app/data/riyad/riyad.json in its shipped (compact, deflate-packed) form, plus the Home widget's
short-hadith file.

riyad.json is read by js/riyad.js through APL.packData.riyad(), which inflates it and turns each row back into an
object. Shipped shape:

  {"v":3,"enc":"dfl","d":"<base64 of a raw DEFLATE stream of the JSON below>"}

and the JSON inside it is:

  {"v":2, "source":..., "doors":[...], "f":[field names], "bab":[...], "msrc":[...],
   "hadiths":[[id, door, babIdx, text, gloss, meaning_full, msrcIdx, meaningUrl, meaning, meaningCut, meaningShort, en], ...]}

"bab" (the باب line) and "meaningSrc" (the commentary's book) repeat across hundreds of hadiths, so each is stored
once in its table and pointed at by index. Everything else is per hadith.

The English ("en") is the Riyad as-Salihin translation published on sunnah.com, matched to each hadith by its Arabic
text - see merge_english() below. Nothing is translated here: a hadith with no verified match ships with en = "".

Usage:
  python3 tools/pack-riyad.py --en /tmp/sunnah_en.json   # merge the translations, then pack
  python3 tools/pack-riyad.py                            # repack in place, keeping the en values already in the file
"""
import base64, json, os, re, sys, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "app", "data", "riyad", "riyad.json")
WIDGET = os.path.join(ROOT, "app", "data", "riyad", "widget.json")
FIELDS = ["id", "door", "bab", "text", "gloss", "meaning_full", "meaningSrc", "meaningUrl", "meaning", "meaningCut", "meaningShort", "en"]
HONORIFICS = ["صلى الله عليه وسلم", "رضي الله عنهما", "رضي الله عنهم", "رضي الله عنها", "رضي الله عنه",
              "عليه السلام", "متفق عليه", "عز وجل", "تبارك وتعالى", "سبحانه وتعالى", "ﷺ"]


def load():
    with open(PATH, encoding="utf-8") as f:
        d = json.load(f)
    if isinstance(d.get("d"), str):                      # deflate-packed: unpack first
        d = json.loads(zlib.decompress(base64.b64decode(d["d"]), -15).decode("utf-8"))
    rows = d.get("hadiths") or []
    if rows and isinstance(rows[0], list):               # compact rows: expand back to objects
        f = d.get("f") or FIELDS
        bab, msrc = d.get("bab") or [], d.get("msrc") or []
        out = []
        for r in rows:
            o = {}
            for k, v in zip(f, r):
                if k == "bab":
                    v = bab[v] if isinstance(v, int) and v < len(bab) else ""
                elif k == "meaningSrc":
                    v = msrc[v] if isinstance(v, int) and v < len(msrc) else ""
                if v not in (None, "", []):
                    o[k] = v
            out.append(o)
        d["hadiths"] = out
    return d


def words(s):
    s = s or ""
    for h in HONORIFICS:
        s = s.replace(h, " ")
    s = re.sub(r"[\u064B-\u0652\u0670\u0640\u06D6-\u06ED\u200f\u200e]", "", s)
    s = re.sub(r"[^\u0621-\u064A\s]", " ", s)
    return set(t for t in re.sub(r"\s+", " ", s).strip().split(" ") if t)


def dice(a, b):
    return 2.0 * len(a & b) / max(1, len(a) + len(b))


def cont(a, b):
    return len(a & b) / max(1, min(len(a), len(b)))


def merge_english(hadiths, src):
    """Attach sunnah.com's English to each hadith, matched by Arabic text.

    The two collections number their hadiths the same way in all but a handful of places, so the same number is the
    default. It is kept only when the Arabic agrees (word overlap); where it does not, the nearest number whose Arabic
    does agree wins, provided it is clearly better than any other. Everything else stays empty rather than risk a
    translation that belongs to another hadith."""
    S = {x["n"]: words(x["ar"]) for x in src}
    EN = {x["n"]: re.sub(r"\s+", " ", x["en"]).strip() for x in src}
    W = {h["id"]: words(h.get("text")) for h in hadiths}
    asg, taken = {}, set()
    for h in hadiths:                                    # pass 1: the same number
        n = h["id"]
        if n in S and (dice(W[n], S[n]) >= 0.40 or cont(W[n], S[n]) >= 0.60) and n not in taken:
            asg[n] = n
            taken.add(n)
    for h in hadiths:                                    # pass 2: a near number, only when unmistakable
        n = h["id"]
        if n in asg:
            continue
        cand = sorted(((dice(W[n], S[m]), m) for m in range(max(1, n - 10), min(max(S), n + 10) + 1) if m not in taken), reverse=True)
        if cand and cand[0][0] >= 0.60 and (len(cand) < 2 or cand[0][0] - cand[1][0] >= 0.10):
            asg[n] = cand[0][1]
            taken.add(cand[0][1])
    matched = 0
    for h in hadiths:
        m = asg.get(h["id"])
        h["en"] = EN[m] if m else ""
        if m:
            matched += 1
    return matched, [h["id"] for h in hadiths if not h["en"]]


def pack(d):
    rows, bab, msrc = [], [], []
    bi, mi = {}, {}
    for h in d["hadiths"]:
        b = h.get("bab") or ""
        if b not in bi:
            bi[b] = len(bab); bab.append(b)
        s = h.get("meaningSrc") or ""
        if s not in mi:
            mi[s] = len(msrc); msrc.append(s)
        rows.append([
            h.get("id"), h.get("door"), bi[b], h.get("text") or "",
            h.get("gloss") or [], h.get("meaning_full") or "",
            mi[s], h.get("meaningUrl") or "", h.get("meaning") or "",
            1 if h.get("meaningCut") else 0, h.get("meaningShort") or "", h.get("en") or "",
        ])
    return {"v": 2, "source": d.get("source"), "doors": d.get("doors"), "f": FIELDS,
            "bab": bab, "msrc": msrc, "hadiths": rows}


def main():
    before = os.path.getsize(PATH)
    d = load()
    if "--en" in sys.argv:
        src = json.load(open(sys.argv[sys.argv.index("--en") + 1], encoding="utf-8"))
        matched, empty = merge_english(d["hadiths"], src)
        print(f"english: {matched} matched, {len(empty)} empty {empty}")
    packed = pack(d)
    plain = json.dumps(packed, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    co = zlib.compressobj(9, zlib.DEFLATED, -15)
    blob = co.compress(plain) + co.flush()
    with open(PATH, "w", encoding="utf-8") as f:
        json.dump({"v": 3, "enc": "dfl", "d": base64.b64encode(blob).decode("ascii")}, f, separators=(",", ":"))
    after = os.path.getsize(PATH)
    # the Home widget needs only the short hadiths (the ones its card can hold), so it gets its own small file
    # v8.9.134: [id, Arabic, English]. The English is the translation the book already ships (sunnah.com), so an
    # English screen shows an English hadith under the same source line instead of Arabic inside an English launcher.
    short = [[h["id"], h["text"], h.get("en") or ""] for h in d["hadiths"] if 20 < len(h.get("text") or "") <= 220]
    with open(WIDGET, "w", encoding="utf-8") as f:
        json.dump({"v": 3, "w": short}, f, ensure_ascii=False, separators=(",", ":"))
    wb = os.path.getsize(WIDGET)
    print(f"riyad.json: {before:,} -> {after:,} bytes ({100 - after * 100.0 / before:.1f}% smaller)")
    print(f"  plain json {len(plain):,} -> deflate {len(blob):,}; hadiths={len(packed['hadiths'])} bab-strings={len(packed['bab'])} sources={len(packed['msrc'])}")
    print(f"widget.json: {wb:,} bytes, {len(short)} short hadiths")


if __name__ == "__main__":
    main()
