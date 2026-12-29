/* node tests/no-internal-ids-rest.test.js - tools/, docs/, workflows and the root files: the rest of the no-internal-ids guard. */
"use strict";
require("./no-internal-ids-lib.js")(["tools", "docs", ".github", "README.md", "webos"], "no-internal-ids (rest)", 50);
