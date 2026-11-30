#!/bin/sh
# Zakat modal walk-through in headless Chrome. Usage: sh tests/zakat-ui.sh [#fail|#ar]
cd "$(dirname "$0")/.." || exit 1
google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --virtual-time-budget=3000 --dump-dom "file://$PWD/tests/zakat-ui.html$1" 2>/dev/null | sed -n '/<pre id="o">/,/<\/pre>/p' | sed 's/<[^>]*>//g'
