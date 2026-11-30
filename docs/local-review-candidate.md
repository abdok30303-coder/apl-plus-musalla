# Review notes for 8.7.100 (released from the local review candidate)

## Scope
Salah Launcher local branch feat/qada-tracker, based on released v8.7.99. Released as 8.7.100 after several independent AI reviews and an audit; findings were checked against the code. All preview records are synthetic.

## New feature inventory
- Qada/kaffara: missed-prayer period and daily make-up plan, local remaining counters, fasting qada/fidya/kaffara scenarios, guides and About.
- Tracking: rolling 40 calendar days through today's local date, empty unrecorded prayers, date-keyed archive, no restart/reset menu entry. Six table pages (7+7+7+7+7+5 days).
- Tick and untick any displayed prayer. Each prayer can retain unknown/solo/congregation/mosque metadata. Single-prayer ticking retains its old mode; legacy records get unknown. All-five-today shortcut prompts for mode, fills only unticked prayers, preserves already-ticked prayer modes. Mosque is not proof of first takbir.
- Completion card at 200 ticks in current window, date range is the current rolling window. Snapshot metadata saved, but no past-certificate archive UI yet. Removing a tick removes current completion status, not the historical data.
- Poster button on the tracking menu and incomplete/complete certificate window. Reads the current same tracker store, displays local PNG rendered from supplied SVG v2. Arabic/English follow app language; both keep day positions ordered right-to-left. Dated cards, green check for recorded prayer. Latest TV view expands the 40-card grid to full screen width and omits side-note panels to prioritize legibility; no zoom/pan. Poster does not display prayer mode yet.
- Full-screen image: no zoom or pan per latest user steer; Back closes. No phone/USB export, no upload, no external transfer. PNG generated on device, not saved as a downloadable file.
- Hadith above image, source/grading disagreement and conditions in About only per user. Sources: https://dorar.net/hadith/sharh/149887 and https://sunnah.com/tirmidhi:241 . Dorar: al-Albani hasan through combined chains; Sunnah.com: Da'if (Darussalam). Tracker does not establish either promised reward.
- About buttons moved off inheritance/zakat/tracking menus to result/certificate. Qada keeps its About menu row. Shared glass style, no focus scaling. Remote scrolling fixes for long lists/results/About.

## Data safety
- track-store.js reads apl.track.v2 if present, otherwise migrates apl.track.state.
- Legacy JSON copied to apl.track.backup.v1 and read-back checked before v2 write; original legacy key untouched. Unknown legacy cells refuse migration, not silently dropped. Each positional day is mapped using original start date.
- v2 stores date -> prayer -> {done,mode}; never resets at forty days. Old records stay archived. False unticks stay false. Already erased historic data cannot be recovered.
- Read/write and migration failure paths need extra testing on real TV/storage-full situations. Error in migration aborts opening tracker rather than guessing.
- Calendar window recalculates on reads/open; active table checks date change every 30 seconds. Open poster is a snapshot until reopened.

## Calculation rules to audit, not independently certified
Inheritance: mawareeth-engine.js plus test fixtures and parity docs. Fraction arithmetic, blocking, fixed shares, residue, awl/radd, school-specific grandfather cases, pregnancy, missing heir and obligatory bequest. Settlement: funeral then debts then will, one-third cap absent heirs' approval. Unsupported cases must remain explicit. Test property sum=1 does not prove legal correctness.
Zakat: zakat-engine.js and zakat.js. Review 85g 24k vs Egyptian 85g 21k basis and user notes, silver 595g, 2.5%, hawl paths, worn jewellery, debts, shares/dividends, fitr cash/food, live-price failure fallback and currency handling. Do not treat price stubs as current real prices.
Qada: y*365 + m*30 + d, rounded days, 5 prayers/day. Estimated completion ceil(total/per), per=0 falls back to 5. Approximation is not exact calendar accounting. Counter per-prayer decrement and undo need audit.
Fasting: temporary excuse make-up; permanent inability one feeding/day; nursing/pregnancy and delay differences; intentional eating/intercourse major kaffara branches at n*60 feeding only when applicable; oath n*10 feeding. The code's wording around choice/order and repetitions is a priority for scholar review. No official current feeding price built in.
Tracking: 40 dates inclusive of today, 5 booleans/date = 200, no claim of congregation/first-takbir verification. Daylight-saving and local date boundary tests should be extended.

## Tests and reproduction
Run from repository root:
node tests/mawareeth.test.js
node tests/zakat.test.js
node tests/track-store.test.js
sh tests/zakat-ui.sh
sh tests/ch-skip.sh
sh tests/services-ui.sh
Open tests/tracker-ui.html using headless Chrome with file access and 1920x1080; read pre#out.
python3 tools/make-bundle.py
python3 tools/check-old-engines.py --bundle --target 76

Observed: 40 inheritance tests incl 20,000 randomized fraction cases, 18 zakat tests, CH skip, existing English zakat UI, bilingual services UI, track-store date/migration/certificate tests, tracker UI tick/untick/mode tests pass. Chromium 76 static JS check: 0 JS errors, existing CSS warnings remain.

## Mandatory review requests
1. Inspect each calculation and scholarly claim against reliable original references; report exact repro input, expected output, actual output, source, severity and suggested fix. Do not silently broaden supported rules.
2. Strict remote-only UI audit in Arabic and English. Keep every feature. Audit focus, scroll, six tracker pages, today shortcut, numeric keypad, back navigation, poster image loading/error/close, 200-tick card.
3. Migration must be lossless and idempotent. Verify future/old dates, corrupt JSON, existing backup mismatch, low/quota storage, restart of process, unticks, rollover and timezones.
4. Image rendering uses platform fonts; verify Arabic shaping and PNG rendering on actual Tizen 6.5/Chromium 76. Current Chrome screenshots are not TV hardware evidence.
5. Preserve user's requested no uploads/no publish/no AI panel private data. This package contains source, public references and synthetic screenshots only.

## Known limitations
No real TV test, scholar signoff, downloadable/shareable PNG transfer, certificate owner name, historic certificate browser, or review verdict yet. English labels are translated locally, not a separately designed Muse artifact. Current poster remains a snapshot while open. Old prototype track-poster.js is retained as unused source and should not be confused with active track-viewer.js + SVG assets.
