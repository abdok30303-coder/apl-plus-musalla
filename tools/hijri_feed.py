#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""hijri_feed.py - add the Hijri month Egypt's Dar al-Ifta has announced to feed/hijri-announced.json.

Run by .github/workflows/hijri-feed.yml once a day. Every date decision is made in Africa/Cairo,
never in UTC and never in the runner's own zone:

  * "today" is the Cairo date;
  * the run only looks for an announcement after GATE_HOUR Cairo (the sighting is announced after
    Maghrib/Isha on the 29th), so a cron that lands earlier because of summer time does nothing
    and the next day's run picks it up (the month-end window is three days wide);
  * the month length and the sanity window are counted in whole Cairo days.

The file it writes is the one the launcher fetches (js/islamic.js FEED_URL). Two rules from the
owner are kept here: the script only ever ADDS a month that is missing, and it never rewrites or
removes an entry that is already there, so a date corrected by hand on the TV is never touched by
an online update.

Exit codes: 0 = nothing to do, or the feed was updated; 1 = a real error (unreadable feed, bad
JSON after writing, git failure). "No announcement found" is 0: the page may simply not have it yet.
"""

import argparse
import io
import json
import os
import re
import subprocess
import sys
import unicodedata
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Africa/Cairo")
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEED = os.path.join(REPO, "feed", "hijri-announced.json")
COUNTRY = "EG"
UA = "SalahLauncher-hijri-feed/1.0 (+https://github.com/abdok30303-coder/apl-plus-musalla)"
GATE_HOUR = 20          # Cairo; the announcement comes after Maghrib/Isha on the 29th
EARLY_DAY = 28          # day of the month from which the month may be ending (29 or 30 days long)
LATE_DAY = 31           # past this the month has certainly ended and the file is missing it

# The sources, in the order they are tried. Dar al-Ifta is the announcement itself; maspero.eg (the
# state broadcaster's news site) is the fallback, and only a page that states the Gregorian date of the
# first day is used, so a relative headline ("بعد غد أول أيام شهر ...") changes nothing.
SOURCES = [
    {
        "name": "دار الإفتاء (dar-alifta.org)",
        "listings": [
            "https://www.dar-alifta.org/ar/articles",
            "https://www.dar-alifta.org/ar/articles/index",
            "https://www.dar-alifta.org/ar/search?searchQuery=%D8%BA%D8%B1%D8%A9",
            "https://www.dar-alifta.org/ar",
        ],
        "link": re.compile(r'href="(/ar/[^"#?]+)"'),
        "base": "https://www.dar-alifta.org",
    },
    {
        "name": "ماسبيرو (maspero.eg)",
        "listings": [
            "https://www.maspero.eg/search?q=%D8%BA%D8%B1%D8%A9%20%D8%B4%D9%87%D8%B1",
            "https://www.maspero.eg/search?q=%D8%A3%D9%88%D9%84%20%D8%A3%D9%8A%D8%A7%D9%85%20%D8%B4%D9%87%D8%B1",
        ],
        "link": re.compile(r'href="(https://www\.maspero\.eg/[a-z\-]+/\d{4}/\d{2}/\d{2}/\d+/[^"]+)"'),
        "base": "",
    },
    {
        "name": "اليوم السابع (youm7.com)",
        "listings": ["https://www.youm7.com/"],
        "link": re.compile(r'href="(/story/\d{4}/\d{1,2}/\d{1,2}/[^"]+)"'),
        "base": "https://www.youm7.com",
    },
]

KEYWORDS = ("غره", "هلال", "استطلاع", "رويه", "اول ايام", "بدايه شهر")   # normalized forms, matched against a normalized slug

MONTH_AR = {
    1: ["محرم"], 2: ["صفر"],
    3: ["ربيع الأول", "ربيع الاول", "ربيع أول", "ربيع اول"],
    4: ["ربيع الآخر", "ربيع الاخر", "ربيع الثاني", "ربيع ثاني"],
    5: ["جمادى الأولى", "جمادى الاولى", "جمادى أولى", "جمادى اولى"],
    6: ["جمادى الآخرة", "جمادى الاخرة", "جمادى الثانية", "جمادى ثانية"],
    7: ["رجب"], 8: ["شعبان"], 9: ["رمضان"], 10: ["شوال"],
    11: ["ذو القعدة", "ذي القعدة", "ذو القعده", "ذي القعده"],
    12: ["ذو الحجة", "ذي الحجة", "ذو الحجه", "ذي الحجه"],
}
GREG_AR = {
    1: ["يناير", "كانون الثاني"], 2: ["فبراير", "شباط"], 3: ["مارس", "آذار", "اذار"],
    4: ["أبريل", "ابريل", "نيسان"], 5: ["مايو", "أيار", "ايار"], 6: ["يونيو", "حزيران"],
    7: ["يوليو", "تموز"], 8: ["أغسطس", "اغسطس", "آب", "اب"], 9: ["سبتمبر", "أيلول", "ايلول"],
    10: ["أكتوبر", "اكتوبر", "تشرين الأول", "تشرين الاول"], 11: ["نوفمبر", "تشرين الثاني"],
    12: ["ديسمبر", "كانون الأول", "كانون الاول"],
}

_DIGITS = {ord(c): str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}
_DIGITS.update({ord(c): str(i) for i, c in enumerate("۰۱۲۳۴۵۶۷۸۹")})
STRIP = ".,;:()[]«»" + chr(34) + chr(39)   # what a number word may carry around it
_TASHKEEL = re.compile(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")


def norm(s):
    """Arabic text reduced to what a regex can match: no tashkeel, unified letters, ASCII digits."""
    s = unicodedata.normalize("NFKC", s).translate(_DIGITS)
    s = _TASHKEEL.sub("", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    s = s.replace("\u00a0", " ").replace("\u200f", "").replace("\u200e", "")
    return re.sub(r"[ \t\r\f\v]+", " ", s)


def greg_pattern():
    names = []
    for m in range(1, 13):
        for n in GREG_AR[m]:
            names.append((norm(n), m))
    names.sort(key=lambda x: -len(x[0]))
    alt = "|".join(re.escape(n) for n, _ in names)
    lookup = dict(names)
    return re.compile(r"(\d{1,2})\s*(?:من\s+)?(" + alt + r")\s*,?\s*(\d{4})"), lookup


DATE_AR, GREG_LOOKUP = greg_pattern()
_GREG_ALT = "|".join(sorted((re.escape(norm(n)) for n in sum(GREG_AR.values(), [])), key=len, reverse=True))
GREG_NAME_POS = re.compile(r"(" + _GREG_ALT + r")")
for _n in sum(GREG_AR.values(), []):
    GREG_LOOKUP.setdefault(norm(_n), None)
GREG_LOOKUP = {norm(n): m for m in range(1, 13) for n in GREG_AR[m]}
DATE_ISO = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
DATE_NUM = re.compile(r"\b(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})\b")


def strip_html(html):
    html = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", html)
    html = re.sub(r"(?s)<[^>]+>", " ", html)
    for a, b in (("&nbsp;", " "), ("&amp;", "&"), ("&quot;", '"'), ("&lt;", "<"), ("&gt;", ">"), ("&#39;", "'")):
        html = html.replace(a, b)
    return html


def get(url, timeout):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ar,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        charset = r.headers.get_content_charset() or "utf-8"
    return raw.decode(charset, "replace")


def article_links(html, source):
    out, seen = [], set()
    for m in source["link"].finditer(html):
        href = m.group(1)
        if href in seen:
            continue
        seen.add(href)
        slug = norm(urllib.request.unquote(href)).replace("-", " ")   # the whole path: the id can come last
        if any(k in slug for k in KEYWORDS):
            out.append(href if href.startswith("http") else source["base"] + href)
    return out


# The bulletin spells its dates out in words ("الحادي عشر من شهر نوفمبر لعام ألفين وستة وعشرين"),
# so a digits-only parser reads nothing from the real page. Each word below is a value that is summed
# with its neighbours ("ألفين وستة وعشرين" = 2000+6+20 = 2026, "ألف وأربعمائة وثمانية وأربعين" = 1448).
NUM_WORDS = {
    "واحد": 1, "واحده": 1, "اول": 1, "اولا": 1, "حادي": 1, "الحادي": 1,
    "اثنان": 2, "اثنين": 2, "ثاني": 2, "الثاني": 2, "اثنتين": 2,
    "ثلاثه": 3, "ثلاث": 3, "ثالث": 3, "الثالث": 3,
    "اربعه": 4, "اربع": 4, "رابع": 4, "الرابع": 4,
    "خمسه": 5, "خمس": 5, "خامس": 5, "الخامس": 5,
    "سته": 6, "ست": 6, "سادس": 6, "السادس": 6,
    "سبعه": 7, "سبع": 7, "سابع": 7, "السابع": 7,
    "ثمانيه": 8, "ثمان": 8, "ثامن": 8, "الثامن": 8,
    "تسعه": 9, "تسع": 9, "تاسع": 9, "التاسع": 9,
    "عشره": 10, "عشر": 10, "عاشر": 10, "العاشر": 10,
    "عشرون": 20, "عشرين": 20, "العشرون": 20, "العشرين": 20,
    "ثلاثون": 30, "ثلاثين": 30, "الثلاثون": 30, "الثلاثين": 30,
    "اربعون": 40, "اربعين": 40, "الاربعون": 40, "الاربعين": 40,
    "خمسون": 50, "خمسين": 50, "الخمسون": 50, "الخمسين": 50,
    "ستون": 60, "ستين": 60, "الستون": 60, "الستين": 60,
    "سبعون": 70, "سبعين": 70, "السبعون": 70, "السبعين": 70,
    "ثمانون": 80, "ثمانين": 80, "الثمانون": 80, "الثمانين": 80,
    "تسعون": 90, "تسعين": 90, "التسعون": 90, "التسعين": 90,
    "مائه": 100, "مايه": 100, "مئه": 100, "مئتان": 200, "مائتان": 200, "مائتين": 200, "مئتين": 200,
    "ثلاثمائه": 300, "اربعمائه": 400, "خمسمائه": 500, "ستمائه": 600,
    "سبعمائه": 700, "ثمانمائه": 800, "تسعمائه": 900,
    "الف": 1000, "الفين": 2000, "الاف": 1000,
}
LEAD_FILLER = ("لعام", "عام", "لسنه", "سنه", "من", "شهر", "الموافق", "يوما", "يوم")
TRAIL_STOP = ("ميلاديا", "هجريا", "هجري", "ميلادي", "م", "هـ", "هـ.")


def word_value(w):
    """The value of one token: Arabic glues the conjunction to the next word ("وستة" = and six)."""
    w = w.strip(STRIP)
    if not w or w in ("و", "ثم"):
        return None
    for cand in (w, w[1:] if w.startswith("و") else None, w[1:] if w.startswith("ال") else None,
                 w[2:] if w.startswith("وال") else None):
        if cand and cand in NUM_WORDS:
            return NUM_WORDS[cand]
    return None


def is_num_token(w):
    w = w.strip(STRIP)
    return w.isdigit() or w == "و" or word_value(w) is not None


def num_run(words):
    """Sum the number words in a run of tokens, or None when there is no number."""
    total, seen = 0, False
    for w in words:
        w = w.strip(STRIP)
        if not w:
            continue
        if w == "و":
            continue
        v = word_value(w)
        if v is None:
            return total if seen else None
        total += v
        seen = True
    return total if seen else None


def day_from(window):
    """The last number said in the text before a month name ("الموافق الحادي عشر من شهر ...")."""
    words = window.split()
    while words and words[-1].strip(".,;:()[]«»") in LEAD_FILLER:
        words.pop()
    tail = []
    while words:
        w = words[-1].strip(".,;:()[]«»")
        if is_num_token(w):
            tail.insert(0, w)
            words.pop()
            continue
        break
    if not tail:
        return None
    if tail[-1].isdigit():
        return int(tail[-1]) if len(tail) == 1 else None
    return num_run(tail)


def year_from(window):
    """The year said after a month name ("نوفمبر لعام ألفين وستة وعشرين ميلاديا")."""
    words = window.split()
    while words and words[0].strip(".,;:()[]«»") in LEAD_FILLER:
        words.pop(0)
    run = []
    while words:
        w = words[0].strip(".,;:()[]«»")
        if w in TRAIL_STOP:
            break
        if is_num_token(w):
            run.append(w)
            words.pop(0)
            continue
        break
    if not run:
        return None
    if run[-1].isdigit() and len(run) == 1:
        return int(run[-1])
    v = num_run(run)
    return v if v and 1900 <= v <= 2200 else None


def dates_in(text):
    """Every Gregorian date the page states, with where it was said: [(pos, date)]."""
    found = []
    for m in DATE_AR.finditer(text):
        try:
            found.append((m.start(), date(int(m.group(3)), GREG_LOOKUP[m.group(2)], int(m.group(1)))))
        except ValueError:
            pass
    for m in DATE_ISO.finditer(text):
        try:
            found.append((m.start(), date(int(m.group(1)), int(m.group(2)), int(m.group(3)))))
        except ValueError:
            pass
    for m in DATE_NUM.finditer(text):
        try:
            found.append((m.start(), date(int(m.group(3)), int(m.group(2)), int(m.group(1)))))
        except ValueError:
            pass
    # dates written in words: "<day words> من شهر <month> لعام <year words>"
    for m in GREG_NAME_POS.finditer(text):
        mon = GREG_LOOKUP[m.group(1)]
        day = day_from(text[max(0, m.start() - 90):m.start()])
        year = year_from(text[m.end():m.end() + 110])
        if day and year and 1 <= day <= 31:
            try:
                found.append((m.start(), date(year, mon, day)))
            except ValueError:
                pass
    found.sort()
    return found


ANCHORS = [
    "اول ايام شهر", "اول يوم من شهر", "غره شهر", "غره يوم", "بدايه شهر", "اول ايام",
    "يكون اول ايام", "تكون اول ايام", "هو اول ايام", "تبدا", "يبدا",
]
COMPLETE = "المتمم لشهر"


SEGMENT = re.compile(r"[.،!?؟؛\n]+")


def segments(text):
    out, pos = [], 0
    for m in SEGMENT.finditer(text):
        out.append((pos, text[pos:m.start()]))
        pos = m.end()
    out.append((pos, text[pos:]))
    return out


def in_window(d, start, today):
    return EARLY_DAY <= (d - start).days <= LATE_DAY and d <= today + timedelta(days=1)


def find_announcement(html, want_y, want_m, start, today):
    """The announced first day of month want_y-want_m, or (None, why). Pure: no network, no files.

    Only a sentence that both names the month and says "أول أيام / غرة الشهر" can give the date, and
    the date taken is the one closest to that phrase. A page that only says "بعد غد" gives nothing,
    which is the safe answer: the publication date in a page header is never mistaken for the
    announced day."""
    text = norm(strip_html(html))
    names = [norm(n) for n in MONTH_AR[want_m]]
    if not any(n in text for n in names):
        return None, "الصفحة مش بتذكر اسم الشهر المتوقع"
    hijri_years = set(re.findall(r"\b(1[34]\d{2})\b", text))
    if hijri_years and str(want_y) not in hijri_years:
        return None, "الصفحة بتتكلم عن سنة هجرية تانية: " + ",".join(sorted(hijri_years))

    hits = []
    for pos0, seg in segments(text):
        if not any(n in seg for n in names):
            continue
        anchors = [m.start() for a in ANCHORS for m in re.finditer(re.escape(a), seg)]
        if not anchors:
            continue
        ds = dates_in(seg)
        for a in anchors:
            for p, d in sorted(ds, key=lambda pd: (abs(pd[0] - a), pd[0] > a)):
                if in_window(d, start, today):
                    hits.append((abs(p - a), p > a, d))
                    break
    if hits:
        return min(hits)[2], "ok"

    # "المتمم لشهر <the month before>" is the last day of the month before: the new month starts after it
    for pos0, seg in segments(text):
        if COMPLETE not in seg:
            continue
        for p, d in dates_in(seg):
            if (d + timedelta(days=1)) in [x for _, x in dates_in(seg)] or in_window(d + timedelta(days=1), start, today):
                if in_window(d + timedelta(days=1), start, today):
                    return d + timedelta(days=1), "ok (المتمم)"
    return None, "مالقيتش جملة فيها اسم الشهر وتاريخ ميلادي جوه المدى (يوم %d-%d من الشهر)" % (EARLY_DAY, LATE_DAY)


def read_feed(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    countries = data.get("countries")
    if not isinstance(countries, dict):
        raise ValueError("feed has no countries object")
    return data


def month_keys(countries):
    keys = []
    for k in countries.get(COUNTRY, {}):
        m = re.fullmatch(r"(\d{4})-(\d{1,2})", k)
        if m:
            keys.append((int(m.group(1)), int(m.group(2))))
    return sorted(keys)


def next_month(y, m):
    return (y + 1, 1) if m == 12 else (y, m + 1)


def state(feed, today):
    """Where the file stands for Egypt today: the last month it knows, and the day of the month."""
    keys = month_keys(feed["countries"])
    if not keys:
        return None
    idx = len(keys) - 1
    y, m = keys[idx]
    start = date.fromisoformat(feed["countries"][COUNTRY][f"{y}-{m}"])
    while idx > 0 and start > today:                       # the file may hold a month that has not begun
        idx -= 1
        y, m = keys[idx]
        start = date.fromisoformat(feed["countries"][COUNTRY][f"{y}-{m}"])
    return {"y": y, "m": m, "start": start, "day": (today - start).days + 1, "has_next": len(keys) - 1 > idx}


def collect(args, start, want_y, want_m, today):
    """Return (date, where, source name) or (None, reason, tried names)."""
    if args.html:
        with open(args.html, encoding="utf-8", errors="replace") as f:
            d, why = find_announcement(f.read(), want_y, want_m, start, today)
        return d, args.html if d else why, "ملف محلي"
    tried, reason = [], "مفيش صفحات اتقريت"
    for source in SOURCES:
        pages, seen = [], set()
        for url in source["listings"]:
            try:
                html = get(url, args.timeout)
            except Exception as e:                               # noqa: BLE001 - any failure is just "not available"
                reason = "%s: %s" % (url, e.__class__.__name__)
                continue
            tried.append(url)
            d, why = find_announcement(html, want_y, want_m, start, today)
            if d:
                return d, url, source["name"]
            reason = why
            for l in article_links(html, source):
                if l not in seen:
                    seen.add(l)
                    pages.append(l)
        for url in pages[: args.max_articles]:
            try:
                html = get(url, args.timeout)
            except Exception as e:                               # noqa: BLE001
                reason = "%s: %s" % (url, e.__class__.__name__)
                continue
            tried.append(url)
            d, why = find_announcement(html, want_y, want_m, start, today)
            if d:
                return d, url, source["name"]
            reason = why
        print("hijri-feed: %s: %s" % (source["name"], reason))
    return None, reason, "، ".join(tried[:3]) + ("…" if len(tried) > 3 else "")


def write_feed(path, feed, y, m, iso, today):
    eg = feed["countries"].setdefault(COUNTRY, {})
    eg[f"{y}-{m}"] = iso
    feed["countries"][COUNTRY] = {k: eg[k] for k in sorted(eg, key=lambda s: (int(s.split("-")[0]), int(s.split("-")[1])))}
    feed["updated"] = today.isoformat()
    body = json.dumps(feed, ensure_ascii=False, indent=2) + "\n"
    json.loads(body)                                            # never write something that does not parse
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(body)
    os.replace(tmp, path)
    check = read_feed(path)
    if check["countries"][COUNTRY].get(f"{y}-{m}") != iso:
        raise ValueError("الملف اللي اتكتب مش فيه الشهر الجديد")


WORKFLOW = os.path.join(REPO, ".github", "workflows", "hijri-feed.yml")


def check(feed_path, workflow_path):
    """The self-test the workflow runs before it updates anything: the feed is where the launcher looks
    for it, it parses, its months are real dates 29 or 30 days apart, and this workflow still has its
    schedule, its manual run, its write permission and its script step. Returns a list of problems."""
    problems, notes = [], []
    try:
        data = read_feed(feed_path)
    except Exception as e:                                       # noqa: BLE001
        problems.append("feed: %s" % e)
        data = None
    if data:
        eg = data.get("countries", {}).get(COUNTRY)
        if not isinstance(eg, dict) or not eg:
            problems.append("feed: no %s months" % COUNTRY)
        else:
            keys = month_keys(data["countries"])
            dated = []
            for y, m in keys:
                try:
                    dated.append(((y, m), date.fromisoformat(eg["%d-%d" % (y, m)])))
                except Exception:                                # noqa: BLE001
                    problems.append("feed: %d-%d is not a real date" % (y, m))
            for (k1, d1), (k2, d2) in zip(dated, dated[1:]):
                gap = (d2 - d1).days
                if not 29 <= gap <= 30:
                    problems.append("feed: %d-%d starts %d days after %d-%d (a Hijri month is 29 or 30)"
                                    % (k2[0], k2[1], gap, k1[0], k1[1]))
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(data.get("updated", ""))):
                problems.append("feed: updated is not a YYYY-MM-DD date")
            else:
                try:
                    date.fromisoformat(data["updated"])
                except Exception:                                # noqa: BLE001
                    problems.append("feed: updated is not a real date")
            if dated:
                notes.append("%d months, last %d-%d starting %s, updated %s"
                             % (len(dated), dated[-1][0][0], dated[-1][0][1], dated[-1][1], data.get("updated")))
    try:
        wf = io.open(workflow_path, encoding="utf-8").read()
    except Exception as e:                                       # noqa: BLE001
        problems.append("workflow: %s" % e)
    else:
        for needle, why in (('cron: "30 18 * * *"', "the daily schedule"), ("workflow_dispatch", "the manual run"),
                            ("contents: write", "the push permission"), ("tools/hijri_feed.py", "the script step"),
                            ("--check", "this self-test step")):
            if needle not in wf:
                problems.append("workflow: %r is missing (%s)" % (needle, why))
        if "permissions:" not in wf:
            problems.append("workflow: no permissions block")
        notes.append("workflow %s" % os.path.basename(workflow_path))
    return problems, notes


def commit(path, y, m, iso):
    msg = "feed: add %d-%d (%s)" % (y, m, iso)
    subprocess.run(["git", "add", os.path.relpath(path, REPO)], cwd=REPO, check=True)
    subprocess.run(["git", "commit", "-m", msg], cwd=REPO, check=True)
    return msg


def main():
    ap = argparse.ArgumentParser(description="Add Egypt's announced Hijri month to feed/hijri-announced.json")
    ap.add_argument("--file", default=FEED, help="the feed file (default: feed/hijri-announced.json)")
    ap.add_argument("--dry-run", action="store_true", help="read and decide, write and commit nothing")
    ap.add_argument("--today", help="use this Cairo date (YYYY-MM-DD) instead of the clock")
    ap.add_argument("--html", help="parse this saved page instead of fetching (offline test)")
    ap.add_argument("--force", action="store_true", help="ignore the Cairo hour gate")
    ap.add_argument("--no-commit", action="store_true", help="write the file but do not commit")
    ap.add_argument("--check", action="store_true", help="self-test the feed and this workflow, then exit")
    ap.add_argument("--workflow", default=WORKFLOW, help="the workflow file the self-test reads")
    ap.add_argument("--timeout", type=int, default=25)
    ap.add_argument("--max-articles", type=int, default=4)
    args = ap.parse_args()

    if args.check:
        problems, notes = check(args.file, args.workflow)
        for n in notes:
            print("hijri-feed check: ok   " + n)
        for pr in problems:
            print("hijri-feed check: FAIL " + pr)
        print("hijri-feed check: %s" % ("PASS" if not problems else "FAILED (%d)" % len(problems)))
        return 0 if not problems else 1

    now = datetime.now(TZ)
    today = date.fromisoformat(args.today) if args.today else now.date()
    print("hijri-feed: Cairo now %s, working date %s" % (now.strftime("%Y-%m-%d %H:%M %Z"), today))

    try:
        feed = read_feed(args.file)
    except Exception as e:                                       # noqa: BLE001
        print("hijri-feed: ERROR cannot read %s: %s" % (args.file, e))
        return 1

    st = state(feed, today)
    if not st:
        print("hijri-feed: ERROR %s has no %s months" % (args.file, COUNTRY))
        return 1
    want_y, want_m = next_month(st["y"], st["m"])
    print("hijri-feed: last month in the file %d-%d starting %s, today is day %d of it"
          % (st["y"], st["m"], st["start"], st["day"]))

    if st["has_next"]:
        print("hijri-feed: %d-%d is already in the file, nothing to add" % (want_y, want_m))
        return 0
    if st["day"] < EARLY_DAY:
        print("hijri-feed: day %d, the month is not ending yet (from day %d); nothing to do" % (st["day"], EARLY_DAY))
        return 0

    late = st["day"] >= LATE_DAY
    if late:
        print("hijri-feed: WARNING day %d of %d-%d, the month has ended and the file still has no %d-%d"
              % (st["day"], st["y"], st["m"], want_y, want_m))
    if not args.force and not late and not args.today and now.hour < GATE_HOUR:
        print("hijri-feed: %02d:%02d Cairo is before the %02d:00 announcement window; skipping (the next run covers it)"
              % (now.hour, now.minute, GATE_HOUR))
        return 0

    found, where, src = collect(args, st["start"], want_y, want_m, today)
    if not found:
        print("hijri-feed: no clear announcement for %d-%d yet: %s (%s)" % (want_y, want_m, where, src))
        return 0
    print("hijri-feed: announcement for %d-%d found: %s (%s, %s)"
          % (want_y, want_m, found.isoformat(), src, where))

    if args.dry_run:
        print("hijri-feed: dry run, would add \"%d-%d\": \"%s\" and set updated to %s"
              % (want_y, want_m, found.isoformat(), today.isoformat()))
        return 0
    try:
        write_feed(args.file, feed, want_y, want_m, found.isoformat(), today)
    except Exception as e:                                       # noqa: BLE001
        print("hijri-feed: ERROR writing %s: %s" % (args.file, e))
        return 1
    print("hijri-feed: wrote \"%d-%d\": \"%s\" to %s" % (want_y, want_m, found.isoformat(), args.file))
    if args.no_commit:
        return 0
    try:
        print("hijri-feed: committed: " + commit(args.file, want_y, want_m, found.isoformat()))
    except subprocess.CalledProcessError as e:
        print("hijri-feed: ERROR git commit failed: %s" % e)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
