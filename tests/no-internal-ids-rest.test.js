/* node tests/no-internal-ids-rest.test.js - tools/, the workflows and the root files: the rest of the no-internal-ids guard (docs/ has its own test). */
"use strict";
require("./no-internal-ids-lib.js")(["tools", ".github", "README.md", "webos"], "no-internal-ids (rest)", 15);
