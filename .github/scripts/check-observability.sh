#!/usr/bin/env bash
set -euo pipefail
export GRAFANA_ADMIN_PASSWORD=ci-validation-only HOTEL_ADMIN_PASSWORD=ci-validation-only
docker compose -f monitoring/docker-compose.yml config --quiet
docker compose -f logging/docker-compose.yml config --quiet
for f in logging/*.sh; do bash -n "$f"; done
for f in monitoring/grafana/*.json docs/monitoring/*.json logging/elasticsearch/*.json; do
  python3 -m json.tool "$f" >/dev/null
done
python3 - <<'PY'
import json
import subprocess

def compose(*extra):
    return json.loads(subprocess.check_output([
        "docker", "compose", "-f", "docker-compose.yml", *extra, "config", "--format", "json"
    ]))

base = compose()
overlay = compose("-f", "logging/forward.yml")
overlay.pop("x-forward", None)  # Khối YAML dùng chung, không phải service.
services = {s for s in base["services"] if s.endswith("-service") or s == "api-gateway"}
assert len(services) == 9
for service in services:
    log = overlay["services"][service]["logging"]
    assert log["driver"] == "fluentd" and log["options"]["fluentd-async"] == "true"
    assert log["options"]["fluentd-address"] == "127.0.0.1:24224"
    assert "max-size" not in log["options"] and "max-file" not in log["options"]
    base["services"][service]["logging"] = log
assert base == overlay, "Forward chỉ được thay logging của 9 service"
PY
