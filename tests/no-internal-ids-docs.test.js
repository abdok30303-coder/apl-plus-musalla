/* node tests/no-internal-ids-docs.test.js - the docs/ slice of the no-internal-ids guard (see tests/no-internal-ids-lib.js).
   docs/ is the biggest tree in the repo (the generated lg-preview copy included), so it gets its own run. */
"use strict";
require("./no-internal-ids-lib.js")(["docs"], "no-internal-ids (docs)", 100);
