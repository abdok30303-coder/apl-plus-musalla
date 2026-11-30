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

## Not done / known gaps
- Mu'adda (grandfather + full sister + paternal brother): engine returns "unsupported" (site result differs).
- Cases not checked against the site: nephews, uncles, many blocking combinations, mother's third with a wife and a grandfather.
- No estate amount screen in v1.
- Real TV test (Tizen) not done. Screenshots are from desktop Chrome with a stub harness.
- Scholar review before release.
