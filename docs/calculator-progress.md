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
