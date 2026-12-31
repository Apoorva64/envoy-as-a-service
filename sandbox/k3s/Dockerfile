# syntax=docker/dockerfile:1
# Official k3s image + sandbox entrypoint that makes the mount points Cilium
# needs (bpffs, cgroup2, /run and /var/run/netns) shared before k3s starts.
# This is required only because k3s runs inside a Docker container here.
FROM rancher/k3s:v1.35.5-k3s1
COPY entrypoint.sh /usr/local/bin/edge-k3s-entrypoint.sh
RUN chmod +x /usr/local/bin/edge-k3s-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/edge-k3s-entrypoint.sh"]
