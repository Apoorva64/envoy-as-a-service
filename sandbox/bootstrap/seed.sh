#!/usr/bin/env bash
# One-shot Compose job: waits for the in-cluster Namespace initializer to mark
# the demo Namespaces ready, then applies the team demo resources through real
# Kyverno admission and waits for them to be accepted.
set -euo pipefail

export KUBECONFIG=/kubeconfig/config
log() { printf '[sandbox-seed] %s\n' "$*"; }

log "waiting for Namespace initialization (metadata-ready, CA copies, baseline quota/egress)"
for ns in retail-prod finance-prod; do
  for i in $(seq 1 180); do
    if [ "$(kubectl get namespace "${ns}" -o jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}' 2>/dev/null || true)" = "true" ]; then
      break
    fi
    if [ "${i}" = "180" ]; then
      log "Namespace ${ns} did not become metadata-ready"
      kubectl get namespace "${ns}" -o yaml || true
      kubectl -n edge-system logs deployment/edge-platform-controller --tail=80 || true
      exit 1
    fi
    sleep 1
  done
  log "Namespace ${ns} is initialized"
done

log "applying demo resources through Kyverno admission"
for i in $(seq 1 30); do
  if kubectl apply --server-side --field-manager=edge-portal -f /sandbox/manifests/09-demo-resources.yaml >/tmp/seed-apply.log 2>&1; then
    break
  fi
  if [ "${i}" = "30" ]; then
    log "demo resources were not admitted"
    cat /tmp/seed-apply.log >&2
    exit 1
  fi
  sleep 2
done
log "demo resources applied; seeding complete"
