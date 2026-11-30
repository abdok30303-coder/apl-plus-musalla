#!/bin/sh
cd "$(dirname "$0")/.." || exit 1
out=$(google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --window-size=1920,1080 --virtual-time-budget=4000 --dump-dom "file://$PWD/tests/services-ui.html" 2>/tmp/services-ui-chrome.log | sed -n '/<pre id="o">/,/<\/pre>/p' | sed 's/<[^>]*>//g')
printf '%s\n' "$out"
echo "$out" | grep -q FAIL && exit 1
echo "$out" | grep -q 'ar inheritance About reachable' || exit 1
