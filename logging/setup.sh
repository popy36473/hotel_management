#!/usr/bin/env bash
# Khởi tạo trên Ubuntu mới, chỉ chạy một lần. Không cập nhật cụm cũ.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
base="$HOME/logging"
sec="$base/secrets"
ca="$base/fluent-bit/http_ca.crt"
[[ $(id -u) == 1000 ]] || { echo "Cần user triển khai UID 1000."; exit 1; }
docker info >/dev/null
if [[ -e $sec || -e $ca ]] || docker inspect hms-elasticsearch >/dev/null 2>&1 ||
   docker volume inspect hotel-efk_es_data >/dev/null 2>&1; then
  echo "Đã có dữ liệu hoặc cấu hình. Dừng để giữ nguyên cụm cũ."
  exit 1
fi
for tool in openssl python3; do command -v "$tool" >/dev/null; done
docker compose -p hotel-efk -f docker-compose.yml config --quiet
mkdir -p "$base/fluent-bit" "$base/forward-state"
mkdir -m 700 "$sec"
openssl rand -hex 24 > "$sec/elastic_password"
chmod 400 "$sec/elastic_password"
openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -subj '/CN=Hotel log CA' \
  -addext 'basicConstraints=critical,CA:TRUE' -keyout "$sec/ca.key" -out "$ca"
openssl req -new -newkey rsa:2048 -nodes -subj '/CN=hms-elasticsearch' \
  -keyout "$sec/http.key" -out "$sec/http.csr"
openssl x509 -req -in "$sec/http.csr" -CA "$ca" -CAkey "$sec/ca.key" -CAcreateserial \
  -days 365 -out "$sec/http.crt" -extfile <(echo 'subjectAltName=DNS:localhost,DNS:elasticsearch,DNS:hms-elasticsearch,IP:127.0.0.1')
chmod 644 "$ca"
docker network inspect hotel-logging_logging >/dev/null 2>&1 || docker network create hotel-logging_logging
docker compose -p hotel-efk -f docker-compose.yml up -d elasticsearch
for i in {1..90}; do
  if bash es.sh GET _cluster/health </dev/null >/dev/null 2>&1; then break; fi
  sleep 3
done
bash es.sh PUT hotel-logs-v1 < elasticsearch/index.json
bash es.sh POST _security/api_key <<'JSON' | python3 -c 'import json,sys; print("ES_API_KEY="+json.load(sys.stdin)["encoded"])' > "$sec/fluent-bit.env"
{"name":"hotel-forward","role_descriptors":{"writer":{"indices":[{"names":["hotel-logs-v1"],"privileges":["create_doc"]}]}}}
JSON
bash es.sh POST _security/service/elastic/kibana/credential/token/hotel-kibana </dev/null |
  python3 -c 'import json,sys; print("HMS_KIBANA_TOKEN="+json.load(sys.stdin)["token"]["value"])' > "$sec/kibana.env"
for name in HMS_SESSION_KEY HMS_OBJECTS_KEY HMS_REPORT_KEY; do
  printf '%s=%s\n' "$name" "$(openssl rand -hex 32)" >> "$sec/kibana.env"
done
docker compose -p hotel-efk -f docker-compose.yml up -d fluent-bit
echo "Đã khởi tạo Elasticsearch và Fluent Bit. Kibana bật riêng theo README."
