#!/usr/bin/env bash
# Optional platform/break-glass Namespace creation. Team Tenant owners normally
# create Namespaces directly through Capsule with only the tenant label:
#   kubectl apply -f - <<'YAML'
#   apiVersion: v1
#   kind: Namespace
#   metadata:
#     name: retail-p7f3b
#     labels: {capsule.clastix.io/tenant: retail}
#   YAML
#
# This script is for an administrator/automation that is not acting as a
# Capsule Tenant owner. It resolves the real local Tenant UID, sets the
# administrative ownerReference, and waits for the Namespace initializer to
# derive metadata and create baseline resources.
#
# Usage: scripts/provision-project.sh <tenant> <namespace>
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "usage: $0 <tenant> <namespace>" >&2
  exit 2
fi
tenant="$1"
namespace="$2"
kubectl="${KUBECTL:-kubectl}"

if [[ ! "$namespace" =~ ^[a-z0-9]([-a-z0-9]*[a-z0-9])?$ ]]; then
  echo "Namespace $namespace is not a valid DNS label" >&2
  exit 2
fi
tenant_uid="$("$kubectl" get tenant.capsule.clastix.io "$tenant" -o jsonpath='{.metadata.uid}')"
if [[ -z "$tenant_uid" ]]; then
  echo "Tenant $tenant has no local UID; refusing to create an unowned Tenant Namespace" >&2
  exit 1
fi
echo "Resolved Tenant $tenant UID $tenant_uid"

"$kubectl" apply -f - <<EOF
apiVersion: v1
kind: Namespace
metadata:
  name: $namespace
  labels:
    capsule.clastix.io/tenant: $tenant
  ownerReferences:
    - apiVersion: capsule.clastix.io/v1beta2
      kind: Tenant
      name: $tenant
      uid: $tenant_uid
      blockOwnerDeletion: true
EOF

echo "Waiting for edge.example.com/metadata-ready=true on Namespace $namespace"
"$kubectl" wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true "namespace/$namespace" --timeout=120s
echo "Namespace $namespace initialized for Tenant $tenant"
