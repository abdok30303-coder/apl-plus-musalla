/* node tests/no-internal-ids-app.test.js - the app/ half of the no-internal-ids guard (see tests/no-internal-ids-lib.js). */
"use strict";
require("./no-internal-ids-lib.js")(["app"], "no-internal-ids (app)", 100);
