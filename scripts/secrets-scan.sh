#!/bin/bash
# secrets-scan.sh
# Checks that no password, key or token was ever committed (criterion 4), in the files
# as they are now AND in every past commit (a secret deleted later is still in history).
# Uses Yelp's detect-secrets:  pip install detect-secrets
#
#   bash scripts/secrets-scan.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "== detect-secrets $(detect-secrets --version) =="
echo "Repository: $(git remote get-url origin 2>/dev/null || echo local)  at $(git rev-parse --short HEAD)"
echo

echo "== 1. Files tracked by Git right now =="
git ls-files -z | grep -zv -E '^(package-lock\.json|public/.*\.(png|jpg|svg|ico))$' \
  | xargs -0 detect-secrets scan > "$tmp/now.json"
now=$(python3 -c "import json,sys;r=json.load(open(sys.argv[1]))['results'];print(sum(len(v) for v in r.values()))" "$tmp/now.json")
echo "Findings: $now"
python3 -c "
import json,sys
for f,items in json.load(open(sys.argv[1]))['results'].items():
    for i in items: print('  ', f, 'line', i['line_number'], '-', i['type'])
" "$tmp/now.json"
echo

echo "== 2. Every line ever added in any commit ($(git rev-list --all --count) commits) =="
git log --all -p --no-color --format='commit %H' | grep -E '^(\+[^+]|commit )' > "$tmp/history.txt" || true
detect-secrets scan "$tmp/history.txt" > "$tmp/history.json"
hist=$(python3 -c "import json,sys;r=json.load(open(sys.argv[1]))['results'];print(sum(len(v) for v in r.values()))" "$tmp/history.json")
echo "Findings: $hist"
python3 -c "
import json,sys
lines=open(sys.argv[2]).read().split('\n')
for f,items in json.load(open(sys.argv[1]))['results'].items():
    for i in items:
        n=i['line_number']; c=next((l for l in reversed(lines[:n]) if l.startswith('commit ')),'')
        print('  ', c[:14], '-', i['type'])
" "$tmp/history.json" "$tmp/history.txt"
echo

echo "== 3. Files that must never be committed =="
bad=$(git log --all --name-only --format= | sort -u | grep -E '(^|/)\.env$|db/certs/|\.key$|db/backups/' || true)
if [ -z "$bad" ]; then echo "None ever committed: .env, db/certs/, *.key, db/backups/"; else echo "FOUND:"; echo "$bad"; fi
echo
[ "$now" = 0 ] && [ "$hist" = 0 ] && [ -z "$bad" ] && echo "RESULT: PASS, no secrets in the repository or its history" || { echo "RESULT: REVIEW the findings above"; exit 1; }
