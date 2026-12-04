#!/bin/sh
# v8.9.108: run every test in tests/*.test.js, print one block per failure, and end with the count.
# Usage: sh tools/run-tests.sh   (exit 0 only when every test passed)
cd "$(dirname "$0")/.." || exit 1
fail=0
total=0
out="/tmp/apl-test-$$.log"
for t in tests/*.test.js; do
    total=$((total + 1))
    if ! node "$t" > "$out" 2>&1; then
        fail=$((fail + 1))
        echo "FAIL $t"
        tail -6 "$out"
    fi
done
rm -f "$out"
echo "$((total - fail))/$total tests passed"
[ "$fail" -eq 0 ]
