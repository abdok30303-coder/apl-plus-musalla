#!/bin/sh
# ChannelUp/Down (427/428) = Skip on optional questions. Needs google-chrome. Exit 1 on any FAIL/MISSING/NOT.
cd "$(dirname "$0")/.." || exit 1
out=$(google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --virtual-time-budget=3000 --dump-dom "file://$PWD/tests/ch-skip.html" 2>/dev/null | sed -n '/<pre id="o">/,/<\/pre>/p' | sed 's/<[^>]*>//g')
echo "$out"
echo "$out" | grep -q -E "FAIL|MISSING|NOT" && { echo "CH-SKIP TEST FAILED"; exit 1; }
echo "CH-SKIP TEST PASSED"
