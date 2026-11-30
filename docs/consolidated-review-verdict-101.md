# Consolidated review verdict, local v8.7.101

Not pushed, tagged or published. This is a code and desktop-browser review, not a scholar's approval or a real-Tizen test.

## Fixed or already fixed in this candidate

### ChatGPT final review
- First list 1.1 / second list 1.1 missing-person group arithmetic: fixed before this pass; regression test passes. Remaining members use the smaller per-person share, with the missing person's potential share held.
- First 1.2 / second 1.2 pregnancy plus missing heir: UI already prevents the combined choice; added a defensive partial-result warning if both flags nevertheless occur.
- First 1.3 / second 1.3 missing asset prices: fixed. Any unpriced entered metal makes the total verdict unknown. Payable `zakat` is null, and the UI labels the priced-assets amount a conditional estimate.
- Second 1.4 duplicate business assets: added explicit no-double-entry hints to cash, business assets and receivables.
- First 1.5, 1.6 / second 1.9, 1.10, 1.12 tracking recovery: full v2 day/cell/mode/certificate shape validation, raw quarantine, verified writes, actual backup recovery, backup refresh after an archived mismatch, and skipped-cell notice.
- First 1.7 / second 1.8 qada counter shape: rem, hist, tot and per checked; malformed records copied without deleting the original.
- Second 1.7 counter start: main write verified; failure keeps the user out of a falsely started counter, with separate previous-copy warning.
- First 1.8 / second 1.11 stored certificates: legacy completion now migrates to certificates; saved certificate uses its start and end dates. The page already explains that it persists after the window moves.
- First 1.9 / second 1.13 viewer: final PNG error handler, explicit missing-context check, Back hint on errors, OK also closes, late-error guard.
- First 1.10 storage errors: settings/history writes now return verified success and display a warning on failure.
- Second 1.6 engine fields: below-nisab trade zakat is zero; unknown money/total payable fields are null; unknown stock total is null.
- UI 3.1: calculator flex gaps replaced by child margins for Chromium 76.
- UI 3.4: zero-day start produces a clear message.
- Wording 4.2: search repetition, Volume, and alerts-on wording corrected. Inheritance kinship English, qada days/default-5/poor-people/EGP wording corrected.

### Muse final review, section 1 new items
1. Service cut state: remembered only after the root command succeeds.
2. Restore success: every Vetro result checked; failed restore keeps saved state and reports failure.
3-4. Huge qada completion dates: safe date cap in result and counter; no NaN or dangling date phrase.
5. Recovery notice: no false backup assertion; distinguishes copy failure, migration and skipped cells.
6. Empty week ENTER: guarded.
7. Counter start storage: checked, see above.
8. Quarantine storage failure: tracked as unkept; opening has a safe error path. No silent deletion.
9. Backup mismatch: archived raw copy verified, then current backup updated.
10. Backup list wrong type: guarded and raw value copied.
11. Certificate cap: last-100 cap disclosed in About.
12. Finished prayer counter: clear message rather than silent no-op.
13. Zakat stored types: object/array guards and history entry filtering.
14. Service toggle failures: partial-failure warning instead of success.
15. Alexa flags: failed flag action aborts the continuation.
16. Invalid school: separate message, not a grandfather-case message.
17. New inheritance calculation resets school.
18. Blocked pregnancy/missing rows: blocked metadata carried through and rendered with reason.
19. Blocked bequest rows: rendered with reason instead of omitted.
20-21,24. Confirmed unused variables/assignments and empty branch removed.
22. Local image decode: fallback timer added.
23. Tracking cell validation: covered by full v2 validation.

### Muse section 2 calculation and documentation items
- #2 engine payable fields, #6 short-plan zero months, #7 bayt al-mal amount, #8 huge date, #9-10 stale docs: fixed.
- #4 built-in fitr age: warning added when fallback is used. Food-quantity policy is unchanged.
- #1 long-term shares and #5 jewelry: kept per user's decision, not silently changed.
- #3 debt deduction in the standalone stocks flow: product/fiqh choice, unchanged.

### Muse section 3 UI items
- #1 all-five arrow reachability: fixed. Up from today's Fajr reaches the button in the opening week.
- #2-3 certificate scroll/null target: guarded, actual scroll container sized, stale text target reset.
- #4 daily-mode cancel: original cell saved before the choice screen, restored by both Back paths.
- #5 viewer error Back hints: fixed.
- #6 inheritance start screen: made reachable, About returns to its actual origin.
- #7 footer enlarged to 20 px. Weekly date remains 17 px, see limits below.
- #10 global focus style leak: scoped to calculator roots.
- #11 alleged wrong week/cell after all-five: refuted. Today is day 39 of the rolling window, hence week 5/cell 20 was correct. Replaced magic values with computed landing anyway.
- #12 clear history: two-step confirmation plus save-failure feedback.
- #13 held keys: modal repeat gate added; numeric entry and deliberate repeated presses remain usable. Actual M8 synthetic key-pair timing still needs hardware testing.
- #14 review footer: scroll hint added.
- #15 clear-glass plus performance: lightweight dark text shadow added when expensive filter is off.

### Muse section 4 Arabic/English
- #1-12: qada units, zero default, localized honest recovery notice, inheritance scope/kinship/Mu'adda, all-five action and relative wording fixed.
- #14: removed all 45 duplicate EXTRA keys while preserving their previously effective translation values.
- #15-20: search phrase, tint label, obsolete auto-install claim, widget percentage wording, GitHub issue wording and 12-effect count corrected.
- #21: several diagnostic strings localized; the long developer HDMI instruction paragraph is still English.
- #22: song list uses the same title as the player.
- #23-24: removed user-specific picture attribution and added EGP to cost/question.
- #13 poster tanwin/wording and #25 short hadith quote: held, see decisions.

### Perplexity A-F
- Three 'certain' bugs refuted against actual execution: exported objects exist before load/open are called; for-in over undefined is a no-op. No first-run export-order crash and no lost viewer active flag.
- Tomorrow acceptance fixed: record rejects dates after today.
- Unknown zakat payable fields corrected, including unused helper functions.
- Future-version refusal retained intentionally: an older build must not rewrite a newer-format record. It reports an error without deletion.
- OK close, Arabic footer numerals, centered status, explicit Back hint fixed.
- Dead zoom/pan allegation is stale: those variables are absent.
- SVG intrinsic dimensions verified: both assets have 1920 x 1080 roots.
- E/F supplied no additional confirmed defect. Storage-full callers and migration notice checked and improved as above.

### Gemini
- DST parsing already changed to local noon.
- Money below-nisab field and stock unknown total fixed.
- Gold21 double-purity claim refuted: 85 * 21/24 * 24k gram price is the documented conversion.
- XML injection claim refuted: dates are assigned through textContent, not XML concatenation; stored dates are validated.
- Claimed poster overlap is unsupported by the stated coordinate ranges, which do not overlap; no layout change made on that claim.
- No dead zoom state remains; fullscreen/no pan matches the requested design.
- Fetch failure is retried on a new opening, not permanently cached as failure. Offline UI test passes.
- Orphan bequest-name claim refuted: the pair input screen uses those keys.
- Placeholder notes are intentional and do not add a blank section.
- General contrast, font and real-TV performance concerns remain hardware checks, not reproduced code crashes.

## Decisions kept open, no ruling changed
- Obligatory bequest with several deceased-child branches, top-up cases, and its ordering/interaction with an ordinary will. Current one-group-per-kind model does not cover every legal case.
- Worn jewelry split and long-term-share profits/nisab model: unchanged under the user's prior keep decision.
- Receivables policy, stock debt deductions, fitr quantity/value and repeated-breaking kaffara wording: scholar review.
- Short hadith wording in islamic.js: source/scholar review, unchanged.
- Certificate/poster wording suggestions: held under the user's keep-wording decision.
- No per-profile split, font embedding, added daily-mode hadith, clear-tracking row or changed fitr label.

## Remaining non-blocking limits
- Result rows remain focusable without an action on OK. They are used to scroll/read individual amounts; no silent destructive action occurs.
- Wide poster grid remains stretched as requested for full-width TV viewing. No pan/zoom added.
- Weekly date helper is 17 px; needs actual TV distance testing.
- Full-history day records are retained. I removed the proposed automatic 60-day pruning because deleting saved days was not authorized and contradicted the existing retention promise. Storage growth remains a design tradeoff, not silently settled.
- Fixed hardware helper text in the long HDMI diagnostic paragraph is still English.
- Real Tizen Arabic shaping, remote duplicate-key behavior, memory use, actual localStorage quota and live price/fitr endpoints are not certified by desktop tests.

## Verification
- Inheritance arithmetic: 43 tests pass.
- Zakat arithmetic: 23 tests pass, including five new unknown-value/below-nisab cases.
- Track-store recovery/migration/certificate tests pass, including future-day rejection.
- Qada full-day/undo tests pass.
- Service state success/failure test passes.
- AR/EN services and navigation walkthrough: 44 assertions pass.
- Zakat online-stub walkthrough: 35 assertions pass.
- Zakat offline fallback walkthrough: 35 assertions pass.
- Tracker UI: 13 assertions pass, including Up reachability and cancel-cell preservation.
- Chromium 76 syntax check: 0 JS errors. It still reports 182 pre-existing CSS compatibility notes across the wider app; this is not a zero-CSS-warning claim.
- Bundle regenerated. WGT rebuilt locally. No push or tag.
- Pixel inspection at 1920 x 1080: tracker opening week, completed certificate, inheritance start and full poster. Adjusted the centered viewer hint after the first screenshot showed it covering the footer. Final footer and hint are separate.
