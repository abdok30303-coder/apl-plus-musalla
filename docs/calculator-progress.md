# Inheritance calculator progress (branch feat/inheritance-calculator)

Base: draft/perf-and-radio-ui-patches. Not main. No release, tag or .wgt.

Rules: Egyptian Law 77/1943. Disputed cases follow almwareeth.com (Egypt option) and are marked
"follows almwareeth, not independently verified". Scholar review is required before release.

## Done
- Engine `app/js/mawareeth-engine.js`: integer fractions, hajb, furud, asaba, awl, radd (not to spouse unless sole, art. 30), Umariyya, Mushtaraka, Akdariyya, grandfather with siblings.
- Tests `tests/mawareeth.test.js` (node tests/mawareeth.test.js): 32 pass. 28 almwareeth cases plus 20000 random property cases (sum is exactly 1, no negative share).
- UI `app/js/mawareeth.js`: wizard (deceased, heirs with counters, review, result), Arabic/English, remote keys, disclaimer.
- Button "المواريث / Inheritance" on the Prayer and Quran page. Both files are lazy-loaded via APL.lazyLoad, not in the eager `scripts`. Bundle regenerated (+~700 bytes).
- `tools/check-old-engines.py --target 76`: 0 JS errors.

- Estate amount step (optional, on-screen digit pad plus remote number keys, up to 10 digits, whole units). The result shows each person's amount (rounded to 0.01, integer arithmetic, E.cents) next to fraction and percent, with the note that shares apply after funeral costs, debts and the will.

## Not done / known gaps
- Mu'adda: ONLY grandfather + 1 full sister + 1 paternal brother is supported (site result: sister 1/2, grandfather 1/4, paternal brother 1/4; follows almwareeth, not independently verified, adopted by the user at 12:02). Any other mix of grandfather with full and paternal siblings still returns "unsupported".
- Cases not checked against the site: nephews, uncles, many blocking combinations, mother's third with a wife and a grandfather.

- Real TV test (Tizen) not done. Screenshots are from desktop Chrome with a stub harness.
- Scholar review before release.

## Phase 1 (done): settlement and counts
- Estate wizard step now has four fields: estate, funeral, debts, will (amount) plus an approve toggle for a will above 1/3. Skip on the estate field skips all.
- Engine: netEstate (funeral, debts, will cap 1/3, net) and centsOf (integer cents). Tests: 35 pass.
- Heir counts up to 99 in the UI.
- Not compared with the site's outputs for wills and debts yet (parity doc says so).
- Next: phase 2 (obligatory bequest, pregnancy, missing, khuntha), phase 3 (schools), phase 4 (step-by-step), phase 5 (quiz, random, saving), phase 6 (nasakh), phase 7 (other countries). See docs/almwareeth-feature-parity.md.

## Phase 2a (done): site results by school
- docs/almwareeth-site-results-by-school.md: 6 cases x 13 schools/laws run on the site (follows almwareeth, not independently verified).
- Findings: jumhur, Maliki, Shafi'i, Hanbali, Algeria, Morocco, UAE, Tunisia use Zayd for the grandfather (grandfather + full sister 2/3 : 1/3, mu'adda 40/50/10, Akdariyya 9:6:8:4 of 27). Hanafi, Saudi, Oman: grandfather takes everything (Abu Hanifa). Egypt, Jordan, Kuwait: grandfather and sister 1/2 each, Akdariyya 3:2:3:1 of 9 (Ali-style). Wife only: radd to the wife in jumhur, Hanafi, Hanbali and most laws, but Maliki and Shafi'i give 3/4 to the public treasury (bayt al-mal). Hanafi/Saudi/Oman/Hanbali give husband + mother + 2 maternal sisters + full brother no Mushtaraka (full brother is excluded); the others use Mushtaraka.
- Next: school selector in the engine (rule flags per school), more battery runs (blocking, radd, nephews/uncles, dhawu al-arham), the question-by-question modal UI, pregnancy/missing/khuntha, obligatory bequest.

## Phase 2b (done): modal question flow
- The calculator is a modal window (gold frame over a dimmed page). Step 1 is now one question per screen: wives 0-4 circles (man) or husband alive/dead (woman); children and son's children with +/- rows and Next; father, mother, grandfather, maternal grandmother, paternal grandmother alive/dead with two big icon choices (own SVG icons); full, paternal and maternal siblings; brothers' sons; uncles.
- Skip rules (from the heirs' exclusion rules, not copied from the site): son's children skipped if a son exists; grandfather skipped if the father is alive; maternal grandmother skipped if the mother is alive; paternal grandmother skipped if father or mother is alive; siblings skipped if the father or a son exists; brothers' sons and uncles skipped when a closer male relative was entered. The site's own skip logic was not compared.
- Remote: arrows, OK, Back goes to the previous question.
- Known: in Arabic the alive/dead pair keeps a left-to-right order (alive on the left); the site's phone flow shows alive on the right.
- Stop point: school selector in the engine (rules in docs/almwareeth-site-results-by-school.md) is NOT started. Then pregnancy/missing/khuntha, obligatory bequest, more heir types, step-by-step, quiz, nasakh.

## Phase 2c (done): placement and flow fixes
- The calculator is now a card in the 4th slot of the occasions strip on the Prayer and Quran page (user request 12:17). The strip shows the 3 nearest occasions + the calculator card; the 4th occasion (currently the last ten nights) stays in the full occasions list (OK on a card) and on the home widget (home-status.js still shows 4 occasions). The old button in the button rows was removed. Future new buttons go in this slot.
- Estate amount is the first question (optional, Skip). Funeral/debts/will are asked after the review only when an estate was entered.
- Arabic alive/dead and 0-4 choices now run right-to-left (alive on the right).

## Standing UI rule from the user (12:19)
Every new detail (school/law, pregnancy, missing person, khuntha, obligatory bequest, wills, extra heir types) is asked as its own question in the modal flow, after the heir questions and before the review/result, only when relevant, optional with a visible default (school default: Egypt). The school question is NOT added to the UI until the engine really implements the rules (no selector that changes nothing).

## Optional questions rule (user, 12:20)
Pregnancy, missing person, khuntha, obligatory bequest, wills, school and every extra question beyond the screenshot questions: visible default, an "optional / skip" hint on the screen, and Skip keeps the default.

## Hint rule (user, 12:20)
Every optional question shows the "optional - you can skip" hint line, like the estate question.

## School engine (in progress)
Done: `calc(input, male, school)`; Mushtaraka off for nf/bl/sa (matches site). Todo: Zayd muqasama + Akdariyya 9:6:8:4, Abu Hanifa grandfather, bayt al-mal (mk/sh wife-only), then the school question in the modal (default Egypt, with hint).

## Phase 3: schools (done, follows almwareeth, not independently verified)
Engine `calc(input, male, school)`: Zayd muqasama (best of muqasama, 1/3 remainder, 1/6), Akdariyya 9:6:8:4 of 27 (Zayd schools), Abu Hanifa grandfather blocks siblings (nf/sa/om), Mu'adda 40/50/10 (Zayd), no Mushtaraka (nf/bl/sa), bayt al-mal 3/4 for wife-only (mk/sh; husband-only assumed the same, tagged). Modal: school question after the heir questions, default Egypt, optional hint, Skip keeps default; chosen law shown on review. Tests: 37 pass.
Hint wording fixed: funeral/debts/will say "optional, default 0".

## Remote keys (user, 12:24)
ChannelUp/ChannelDown (427/428) act as Skip on every optional question (estate/funeral/debts/will screens and the school screen); the footer shows "CH: Skip" / "CH: تخطي". Back and all other keys are unchanged. Test: tests/ch-skip.sh (headless Chrome).
Site facts for next phase: form checkboxes grouphalat = haml (pregnancy), khontha (khuntha, then asks "will it be revealed?" yes/no), mafkood (missing); monaskha and wasyawagba are separate.

## Phase 4: pregnancy (done for fetus = child etc., follows almwareeth, not independently verified)
Site format decoded from 4 runs: paid now = each existing heir's smallest share over {fetus not born, one boy, one girl}; "still held" = most the heir could get minus paid; held for the fetus = 1 - sum(paid). Engine `calcPregnancy`; tests (4 site cases). Modal: pregnancy question (default No, hint, CH skip) then fetus relation (default son or daughter, 9 relations; deeper relations not covered). Missing person and khuntha: not done yet (site: khuntha asks whether the status will be revealed).
Not matched: relations beyond the 9 (great-grandchildren, deeper cousins), multiple fetuses; pregnancy with Zayd/other schools only through the same engine.

## Phase 5: missing person (done, follows almwareeth, not independently verified)
Same paid-now / still-held / held rule over two outcomes (missing heir alive or dead). Engine `calcMissing`; 3 site cases (wife+mother+father, each missing) in tests. Modal: after the pregnancy question (only if No), "Is one of the heirs missing?" (default No, hint, CH skip), then "Who?" (default first heir). One special case at a time, as on the site.
Not done: khuntha (site asks a classification and has its own heir type), will be handled with the extra heir types. Not matched: several missing people, a missing person among a group of the same type beyond one.

## Phase 6: obligatory bequest (Egypt, done, follows almwareeth, not independently verified)
Engine `calcBequest` (due = what the dead parent would inherit, at most 1/3, minus what the grandchildren already inherit; son's children inherit as heirs when nothing blocks them, daughter's children get the bequest; split 2:1). 4 site cases in tests. Modal: optional question (default No) then dead son's boys/girls and dead daughter's boys/girls (default 0, hint, CH skip).

## NOT INCLUDED in the first release (stated plainly)
- Khuntha (site has its own heir type and classification), and the 37 extra heir types.
- Several separate wills (up to 3, `eradyya1-3`): one will amount only; funeral/debts/will settlement order not compared with the site.
- Step-by-step solution, quiz, random problems, local saving, nasakh (successive deaths) table, other countries' obligatory-bequest laws (only Egypt).
- Pregnancy: only 9 fetus relations, one fetus; missing: one person; no combining special cases.
- Obligatory bequest top-up case (grandchildren inheriting less than the bequest) returns "ask a specialist".
- Arabic screenshots of pregnancy, missing and bequest screens were not captured (English only); layout is shared with the checked screens.
