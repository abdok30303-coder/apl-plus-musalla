"""Build app/data/majlis.json from the Majlis al-Qurra API (minshawihighcouncil.com).

The site does not send CORS headers, so the catalogue is read at build time and shipped
inside the package: no request is made at run time and nothing is signed or expiring.
The source is credited on the About page, as its owners ask.
"""
import json, os, re, sys, urllib.request

UA = ("Mozilla/5.0 (Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/76 Safari/537.36")
BASE = "https://minshawihighcouncil.com/api/web/reciters"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "data", "majlis.json")   # legacy single file, not written any more

# every reciter the source lists: nothing is left out, and the package carries them all
WANT = None


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://minshawihighcouncil.com/",
                                              "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def norm(x):
    x = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", x or "")
    return (x.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي")
             .replace("ة", "ه").replace("عبد", "عبد ").strip())


def main():
    try:
        listed = get(BASE)
    except Exception as e:
        sys.exit("make-majlis: cannot read the reciter list: %s" % e)
    by_slug = {r["slug"]: r for r in listed}
    slugs = WANT or [r["slug"] for r in listed]
    out = {"source": "مجلس القرّاء", "url": "https://minshawihighcouncil.com", "reciters": []}
    for slug in slugs:
        if slug not in by_slug:
            print("  skip (not listed):", slug)
            continue
        try:
            d = get("%s/%s" % (BASE, slug))
        except Exception as e:
            print("  skip (read failed):", slug, e)
            continue
        sections = []
        for s in d.get("sections") or []:
            sections.append({"id": s.get("id") or "", "name": (s.get("name") or "").strip()})
        tracks = []
        for t in d.get("tracks") or []:
            u = (t.get("url") or "").strip()
            if not u:
                continue
            if u.startswith("/"):
                u = "https://media.minshawihighcouncil.com" + u     # some tracks come as a path
            tracks.append({"s": t.get("sectionId") or t.get("section") or "",
                           "n": t.get("surahId") or 0,
                           "t": (t.get("title") or "").strip(),
                           "u": u,
                           "d": t.get("duration") or 0})
        # the source repeats itself: the same file listed twice, or the same recording under the same name
        # inside one section. One link once, and one recording once inside its own section - never twice.
        seen_u, keep, seen_t = set(), [], {}
        for t in tracks:
            if t["u"] in seen_u:
                continue
            k = (t["s"], t["t"], t["n"])
            if t["t"] and k in seen_t.get(t["s"], set()):
                continue
            seen_u.add(t["u"])
            seen_t.setdefault(t["s"], set()).add(k)
            keep.append(t)
        if len(keep) != len(tracks):
            print("  %-34s dropped %d repeated track(s)" % (slug, len(tracks) - len(keep)))
        tracks = keep
        # the counts are counted here, never taken from sections[].count (it goes stale)
        ids = set(s["id"] for s in sections)
        orphans = [t for t in tracks if t["s"] not in ids]
        if orphans:
            for t in orphans:
                t["s"] = "__other"
            sections.append({"id": "__other", "name": "تسجيلات أخرى"})
        for s in sections:
            s["n"] = sum(1 for t in tracks if t["s"] == s["id"])
        out["reciters"].append({"slug": slug, "name": by_slug[slug].get("name") or d.get("name") or slug,
                                "sections": [s for s in sections if s["n"]], "tracks": tracks})
        print("  %-34s %3d sections %5d tracks" % (slug, len([s for s in sections if s["n"]]), len(tracks)))
    raw = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(raw)
    # the page reads an index and one file per reciter: opening a reciter costs about 20 KB, not 3.3 MB
    d = os.path.join(os.path.dirname(OUT), "majlis")
    if not os.path.isdir(d):
        os.makedirs(d)
    idx = {"source": out["source"], "url": out["url"], "reciters": []}
    for r in out["reciters"]:
        idx["reciters"].append({"slug": r["slug"], "name": r["name"],
                                "sections": [{"id": x["id"], "name": x["name"], "n": x["n"]} for x in r["sections"]],
                                "n": len(r["tracks"])})
        with open(os.path.join(d, r["slug"] + ".json"), "w", encoding="utf-8") as f:
            json.dump({"slug": r["slug"], "name": r["name"],
                       "sections": [{"id": x["id"], "name": x["name"], "n": x["n"]} for x in r["sections"]],
                       "tracks": r["tracks"]}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(d, "index.json"), "w", encoding="utf-8") as f:
        json.dump(idx, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote %s: %d reciters, %d files" % (os.path.normpath(d), len(out["reciters"]), len(out["reciters"]) + 1))


if __name__ == "__main__":
    main()
