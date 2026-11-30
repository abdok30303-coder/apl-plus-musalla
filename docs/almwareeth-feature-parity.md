# almwareeth.com feature parity audit

Source: https://almwareeth.com/ and https://almwareeth.com/new_masaala (read 2026-11-30). The goal is the same behavior and results, written independently (no site code or text copied).
Our scope: offline, Tizen TV, remote only, Arabic and English, Egyptian law as the default. Results that follow the site are "follows almwareeth, not independently verified". A scholar review is required before release.

Status: DONE, TODO (feasible), HARD (large or needs data; plan stated), NO (cannot or should not match, reason given).

## Estate and inputs
| Feature | Status |
|---|---|
| Deceased man / woman | DONE |
| Spouse, mother, father, grandfather, grandmothers, children, grandchildren, siblings, nephews, uncles (21 heir types) | DONE |
| The site lists 37 possible heirs (down to the father's cousin) and counts up to 99 per group: the remaining ~16 types (deeper descendants, great-grandfather and higher grandmothers, cousins, etc.) | TODO |
| Count up to 99 per group | DONE |
| Estate amount and per-heir amounts | DONE |
| Debts and funeral costs deducted before the shares (funeral, then debts, then will, then heirs) | DONE (order and rules written from the standard fiqh order, NOT yet compared with the site's own output: not independently verified) |
| Voluntary will: one will as an amount, capped at 1/3 of what is left unless the heirs approve | DONE (single will). Up to 3 wills with pro-rata: TODO |
| Will entered as a fraction like 1/3 or as an amount | TODO |

## Schools and laws
| Feature | Status |
|---|---|
| Egyptian law 77/1943 (default) | DONE (core cases tested against the site) |
| Jumhur, Hanafi, Maliki, Shafi'i, Hanbali | DONE within the implemented case scope; distant relatives still excluded; not independently verified |
| Saudi, Algerian, Moroccan, Jordanian, Emirati, Omani, Kuwaiti, Tunisian laws (site says 14 schools/laws in total) | DONE in the selector within implemented case scope, follows almwareeth; not independently verified |
| Switch school after solving without re-entering | TODO (after multiple schools exist) |

## Special cases
| Feature | Status |
|---|---|
| Hajb with reason shown | DONE (reason by heir; the Quran/Sunna evidence text is not shown: TODO) |
| Awl, radd (art. 30), Umariyya, Mushtaraka, Akdariyya, Minbariyya | DONE |
| Grandfather with siblings, Egyptian art. 22 | DONE for tested combinations |
| Mu'adda | PARTIAL: only grandfather + 1 full sister + 1 paternal brother (site result) |
| Other grandfather + full and paternal siblings mixes, Zayd vs Ali views | TODO, needs more site runs |
| Famous/named cases with an info box | PARTIAL (a few banners) |
| Dhawu al-arham and distant relatives when nothing else | TODO (needs the rule the Egyptian law applies) |
| Obligatory bequest (al-wasiyya al-wajiba, Egypt law 71/1946, grandchildren of a predeceased child) | DONE for one branch per child kind; multi-branch and ordinary-will interaction require review |
| Pregnancy (hamL) | DONE for one fetus; multiple fetuses excluded |
| Missing person (mafqud) | DONE for one missing person |
| Khuntha mushkil | TODO |
| Nasakh (successive deaths) with the shabbak table | TODO, big |
| 8 other obligatory bequest laws | TODO, needs data |

## Explanation, learning and extras
| Feature | Status |
|---|---|
| Short result table (fraction, percent, amount) | DONE |
| Detailed step-by-step solution (asl, tas-hih, awl, radd steps) | TODO |
| Evidence (Quran/Sunna/ijma) per share | TODO (needs reviewed Arabic text, scholar) |
| Random problem generator and by-heir problems | TODO (feasible offline) |
| "Test me" quiz with scoring and history | TODO (feasible offline, local storage) |
| Saved problems list, share link, comments | PARTIAL possible: local save only; links, comments, accounts, forum sharing: NO (needs the site's server) |
| Multi-language UI (the site has 7 languages) | Arabic and English only; others NO for now |
| Photo/image saving of the result | NO on TV remote; maybe later |
