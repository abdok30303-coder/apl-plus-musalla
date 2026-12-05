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

LISTINGS = [
    "https://www.dar-alifta.org/ar/articles",
    "https://www.dar-alifta.org/ar/articles/index",
    "https://www.dar-alifta.org/ar/search?searchQuery=%D8%BA%D8%B1%D8%A9",
    "https://www.dar-alifta.org/ar",
]
KEYWORDS = ("غرة", "هلال", "استطلاع", "رؤية")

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


def article_links(html):
    out, seen = [], set()
    for m in re.finditer(r'href="(/ar/[^"#?]+)"', html):
        href = m.group(1)
        if href in seen:
            continue
        seen.add(href)
        slug = norm(urllib.request.unquote(href.split("/")[-1]))
        if any(k in slug for k in KEYWORDS):
            out.append("https://www.dar-alifta.org" + href)
    return out


def dates_in(text):
    """Every Gregorian date the page mentions, in the order it appears."""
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
    return [d for _, d in sorted(found)]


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


def find_announcement(html, want_y, want_m, start, today):
    """The announced first day of month want_y-want_m, or None. Pure: no network, no files."""
    text = norm(strip_html(html))
    names = [norm(n) for n in MONTH_AR[want_m]]
    if not any(n in text for n in names):
        return None, "الصفحة مش بتذكر اسم الشهر المتوقع"
    hijri_years = set(re.findall(r"\b(1[34]\d{2})\b", text))
    if hijri_years and str(want_y) not in hijri_years:
        return None, "الصفحة بتتكلم عن سنة هجرية تانية: " + ",".join(sorted(hijri_years))
    for d in dates_in(text):
        delta = (d - start).days
        if EARLY_DAY <= delta <= LATE_DAY and d <= today + timedelta(days=1):
            return d, "ok"
    return None, "مالقيتش تاريخ ميلادي جوه المدى المتوقع (يوم %d-%d من الشهر)" % (EARLY_DAY, LATE_DAY)


def collect(args, start, want_y, want_m, today):
    """Return (date, url) or (None, reason)."""
    if args.html:
        with open(args.html, encoding="utf-8") as f:
            d, why = find_announcement(f.read(), want_y, want_m, start, today)
        return d, args.html if d else why
    reason = "مفيش صفحات اتقريت"
    seen = set()
    pages = []
    for url in LISTINGS:
        try:
            html = get(url, args.timeout)
        except Exception as e:                                   # noqa: BLE001 - any failure is just "not available"
            reason = "%s: %s" % (url, e.__class__.__name__)
            continue
        links = article_links(html)
        d, why = find_announcement(html, want_y, want_m, start, today)
        if d:
            return d, url
        reason = why
        pages.extend(l for l in links if l not in seen)
        seen.update(links)
    for url in pages[: args.max_articles]:
        try:
            html = get(url, args.timeout)
        except Exception as e:                                   # noqa: BLE001
            reason = "%s: %s" % (url, e.__class__.__name__)
            continue
        d, why = find_announcement(html, want_y, want_m, start, today)
        if d:
            return d, url
        reason = why
    return None, reason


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
    ap.add_argument("--timeout", type=int, default=25)
    ap.add_argument("--max-articles", type=int, default=4)
    args = ap.parse_args()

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

    found, where = collect(args, st["start"], want_y, want_m, today)
    if not found:
        print("hijri-feed: no clear announcement for %d-%d yet: %s" % (want_y, want_m, where))
        return 0
    print("hijri-feed: announcement for %d-%d found: %s (%s)" % (want_y, want_m, found.isoformat(), where))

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
