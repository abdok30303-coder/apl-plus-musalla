# Zakat calculator (draft, not released)
Card next to the inheritance calculator on the Prayer and Quran page. Lazy-loaded (`js/zakat-engine.js`, `js/zakat.js`), same modal style: one question per screen, every number optional (Skip keeps 0, Channel Up/Down = Skip).
Flow: currency (default EGP) -> type (total zakat, money, gold, silver, stocks, fitr) -> numeric questions -> result with notes.
Prices: gold and silver (api.gold-api.com) and exchange rates (open.er-api.com) are fetched online when a price question opens; a typed price overrides, and if the fetch fails the user types it. Zakat al-Fitr: Egypt Dar al-Ifta value (35 EGP minimum, 1447/2026, 2.04 kg of wheat) is built in and refreshed from fitr-values.json in the repo (needs yearly updating after Dar al-Ifta announces; the file is only reachable online after it is on main); other currencies get a converted, approximate figure; typed amount overrides.
Rules used (commonly published, not reviewed by a scholar): nisab 85 g of 24k gold (default; 85 g of 21k gold = 74.375 g pure, as Dar al-Ifta states, and 595 g silver are choices in Assumptions) / 595 g silver, 2.5%, one lunar year; money nisab = value of the chosen gold or silver basis; fitr about 2.04 kg of staple food per person.
NOT included: lunar-year reminders, zakat on livestock, crops, and rental income as a separate flow. Recoverable receivables, gold21 nisab, a hawl question, and a dated built-in fitr value are included.
Tests: `node tests/zakat.test.js`, `sh tests/zakat-ui.sh` (also `#fail`, `#ar`).
Total zakat: cash, gold by karat, silver, shares (full market value at 2.5%), crypto, property for resale, business goods, debts owed to you, debts due within the year; gold nisab (85 g) decides; silver nisab shown for information; the 30% rule for long-term shares is not applied (noted).


Also in the draft: jewellery worn for adornment can be left out (Dar al-Ifta view; default counts it), long-term shares can count dividends only, "recoverable" wording for debts owed to you, a stale-price warning, and a next-zakat-date note (354 days). Not included: reminders, livestock, crops, rented property.
