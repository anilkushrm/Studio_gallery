#!/bin/bash
# Every test file at the same time, each on its own port and copy of the site:  tests/all.sh
cd "$(dirname "$0")"; p=3310
for t in security jobs mail plans pages studio website account dl; do p=$((p + 1)); (r=$(PORT=$p ./run.sh $t.mjs 2>&1 | grep 'passed\|FAIL\|Error' | head -12); echo "$t: $r") & done; wait
