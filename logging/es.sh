#!/usr/bin/env bash
# Gọi API nội bộ, mật khẩu chỉ đọc trong container. Không bật set -x.
set -eu
docker exec -i hms-elasticsearch sh -ec '
  payload=$(cat)
  printf "user = \"elastic:%s\"\n" "$(cat /run/secrets/elastic_password)" |
  curl -fsS --max-time 12 --config - \
    --cacert /usr/share/elasticsearch/config/certs/http_ca.crt \
    -H "Content-Type: application/json" -X "$1" "https://localhost:9200/$2" -d "$payload"
' sh "$1" "$2"
