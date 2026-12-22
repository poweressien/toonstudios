#!/usr/bin/env bash
# Runs every automated test. Needs: cd source && npm install && node build.mjs && cp ToonStudio.html ../site/ToonStudio.html ../site/index.html ; cd ../server && npm install ; cd ../tools/render-test && npm install
set -e; cd "$(dirname "$0")"; mkdir -p /tmp/out
for t in tests/*.test.mjs; do echo "=== $t"; node "$t"; done
echo "ALL TESTS PASSED"
