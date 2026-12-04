/* nisab-data.js - the bundled nisab figures (audit B17), next to the readable copy in app/nisab.json.
   A script load, not an XHR: the app runs from file:// on the TV, where an XHR to a local file is blocked and a
   <script> is not. openZakat() loads this before the engine; zakat.js applies it through APL.zakatEngine.setNisab(),
   and any figure that is missing or out of range keeps the engine's built-in value, so this file can never break a result. */
(function (g) {
    "use strict";
    g.APL_NISAB = { "goldGrams": 85, "goldKarat": 24, "silverGrams": 595, "cropKg": 612, "fitrKg": 2.04, "checkedAt": "2026-12-04" };
})(typeof window !== "undefined" ? window : this);
