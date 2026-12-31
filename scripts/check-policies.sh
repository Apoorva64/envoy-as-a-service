#!/usr/bin/env bash
# Compile every Kyverno ValidatingPolicy with the Kyverno CLI. Policies that
# use resource.Get/resource.List need a live cluster to evaluate lookups, so
# this is a compile check; tests/kyverno/smoke.sh exercises live admission.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KYVERNO="${KYVERNO:-kyverno}"
if ! command -v "$KYVERNO" >/dev/null 2>&1; then
  echo "kyverno CLI not found (set KYVERNO=/path/to/kyverno)" >&2
  exit 127
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cat >"$tmp/resource.yaml" <<'EOF'
apiVersion: v1
kind: ConfigMap
metadata:
  name: policy-compile-check
  namespace: default
data: {}
EOF

failed=0
for policy in "$ROOT"/foundation/paris/kyverno/*.yaml; do
  name="$(basename "$policy")"
  [[ "$name" == "kustomization.yaml" ]] && continue
  output="$("$KYVERNO" apply "$policy" --resource "$tmp/resource.yaml" 2>&1 || true)"
  if grep -q "failed to compile" <<<"$output"; then
    echo "FAIL $name"
    echo "$output" | sed -n '/failed to compile/,$p' | head -20
    failed=1
  else
    echo "ok   $name"
  fi
done
exit "$failed"
