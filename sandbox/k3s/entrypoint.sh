#!/bin/sh
# Prepare mount propagation for Cilium inside Docker, then run k3s normally.
set -e
# On first start of a fresh k3s node, clear any stale files left in the shared
# /output kubeconfig volume by a previous k3s container so bootstrap never
# reads an old CA/kubeconfig. Container restarts keep /var/lib/rancher/k3s.
if [ "${1:-}" = "server" ] && [ ! -d /var/lib/rancher/k3s/server/db ]; then
  rm -f /output/kubeconfig.yaml /output/config /output/ca.crt /output/headlamp-config /output/.bootstrap-complete 2>/dev/null || true
fi
mount --make-rshared / 2>/dev/null || true

mkdir -p /sys/fs/bpf /run/cilium/cgroupv2 /run/netns /var/run/netns
mount bpffs -t bpf /sys/fs/bpf 2>/dev/null || true
mount --make-shared /sys/fs/bpf 2>/dev/null || true

mount --make-rshared /run 2>/dev/null || true
mount --make-rshared /var/run 2>/dev/null || true

mount -t cgroup2 none /run/cilium/cgroupv2 2>/dev/null || true
mount --make-shared /run/cilium/cgroupv2 2>/dev/null || true

exec /bin/k3s "$@"
