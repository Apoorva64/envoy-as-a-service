# Kyverno policy tests

- `../scripts/check-policies.sh` compiles every `ValidatingPolicy` with the
  Kyverno CLI (no cluster needed). Run with `KYVERNO=/path/to/kyverno make policies-compile`.
- `smoke.sh` runs live admission allow/deny checks against a disposable cluster
  with Gateway API v1.5.1+, Envoy Gateway Backend CRD, cert-manager CRDs,
  Capsule Tenant CRD, Kyverno v1.20+ and the platform policies installed. It resets no objects and
  must not be pointed at production.

```bash
KUBE_CONTEXT=kind-edge-test tests/kyverno/smoke.sh
```

For resource.Get/resource.List policies the CLI cannot evaluate live lookups
without a cluster, so the live smoke script is the authoritative admission
test. Add new deny cases to the script and to `docs/acceptance-tests.md` when
extending the policy set.
