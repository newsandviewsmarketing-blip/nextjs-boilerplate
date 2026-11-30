#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/.."
OUT=qa-results
mkdir -p "$OUT"
printf 'gate\tstatus\texit_code\n' > "$OUT/status.tsv"
failed=0
record(){ printf '%s\t%s\t%s\n' "$1" "$2" "$3" | tee -a "$OUT/status.tsv"; }
run(){ local name="$1" rc=0; shift; "$@" >"$OUT/$name.log" 2>&1 || rc=$?; if ((rc==0)); then record "$name" PASS 0; else record "$name" FAIL "$rc"; failed=1; fi; return "$rc"; }
run preflight node scripts/clinical-integration-preflight.mjs || exit 1
run clinical-unit node --experimental-strip-types --test scripts/practice-access.test.mjs scripts/clinical-addon.test.mjs || true
run structure npm run audit || true
if ! run install npm ci --no-audit --no-fund --fetch-retries=1 --fetch-timeout=30000; then
 for gate in lint typecheck tests clinical-rls build; do record "$gate" BLOCKED dependency-install; done
 exit 1
fi
run lint npm run lint || true
run typecheck npm run typecheck || true
run tests npm test || true
run clinical-rls node --test scripts/clinical-rls.test.mjs || true
run build npm run build || true
record staging-integration NOT_RUN separate-isolated-environment
record mobile-browser NOT_RUN authenticated-preview-required
exit "$failed"
