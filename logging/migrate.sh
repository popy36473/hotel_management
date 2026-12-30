#!/usr/bin/env bash
# VPS hiện hữu. Không thay Elasticsearch, Kibana, các khóa hay volume cũ.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
here=$PWD
app=$HOME/hotel-stack
base=$HOME/logging
override=$app/docker-compose.override.yml
services=(eureka-service identity-service hotel-service guest-service availability-service booking-service billing-service notification-service api-gateway)
reader=hms-log-reader.service
forward() { docker compose -p hotel-efk -f "$here/docker-compose.yml" "$@"; }
stack() { docker compose --project-directory "$app" -p hotel-stack --env-file "$app/.env" -f "$app/docker-compose.yml" "$@"; }
die() { echo "$*" >&2; exit 1; }
exec 9>"$app/.deploy.lock"
flock -w 5 9 || die "CD đang chạy. Thử lại sau."
[[ $(id -u) == 1000 && -s $app/.env && -s $app/docker-compose.yml ]] || die "Kiểm tra tài khoản và thư mục hotel-stack."
[[ ! -L $override ]] || die "Không thay liên kết cấu hình."
if [[ -e $override ]] && ! cmp -s forward.yml "$override"; then
  die "Có file override khác. Giữ nguyên."
fi
for f in compose.override.yaml compose.override.yml docker-compose.override.yaml; do
  [[ ! -e $app/$f ]] || die "Đã có $f, cần kiểm tra trước."
done
probe() {
  local key image
  key="probe-$(date +%s)-$$"
  image=$(docker inspect -f '{{.Image}}' hms-hotel-service)
  docker run --rm --network none --name hms-forward-probe --log-driver fluentd \
    --log-opt fluentd-address=127.0.0.1:24224 --log-opt 'tag=hotel.{{.Name}}' \
    --entrypoint /bin/sh "$image" -c 'echo "INFO correlationId=$1"' sh "$key"
  for i in {1..15}; do
    if echo "{\"query\":{\"term\":{\"correlation_id\":\"$key\"}}}" |
       bash es.sh POST hotel-logs-v1/_count | python3 -c 'import json,sys;sys.exit(json.load(sys.stdin)["count"] < 1)'; then
      echo "OK. Docker → Fluent Bit → Elasticsearch qua HTTPS."
      return
    fi
    sleep 2
  done
  die "Chưa thấy log thử. Kiểm tra docker logs --tail 30 hms-forward."
}
verify() {
  for svc in "${services[@]}"; do
    [[ $(docker inspect -f '{{.HostConfig.LogConfig.Type}} {{.State.Health.Status}}' "hms-$svc") == 'fluentd healthy' ]] || return 1
  done
  local since=$1
  echo "{\"size\":0,\"query\":{\"bool\":{\"filter\":[{\"term\":{\"source\":\"docker-forward\"}},{\"range\":{\"@timestamp\":{\"gte\":\"$since\"}}}]}},\"aggs\":{\"services\":{\"terms\":{\"field\":\"service\",\"size\":20}}}}" |
    bash es.sh POST hotel-logs-v1/_search | python3 -c '
import sys,json
seen={b["key"] for b in json.load(sys.stdin)["aggregations"]["services"]["buckets"]}
missing=set(sys.argv[1:])-seen
print("Còn thiếu", sorted(missing) if missing else "0/9")
sys.exit(bool(missing))' "${services[@]}"
}
restart_apps() {
  # Đợi Eureka và Identity sẵn sàng trước nhóm nghiệp vụ.
  local -a opts=(up -d --pull never --no-build --no-deps --wait --wait-timeout 600)
  stack "$@" "${opts[@]}" eureka-service || return 1
  stack "$@" "${opts[@]}" identity-service || return 1
  stack "$@" "${opts[@]}" hotel-service guest-service availability-service || return 1
  stack "$@" "${opts[@]}" booking-service billing-service notification-service api-gateway || return 1
}
restore() {
  echo "Khôi phục json-file và bộ đọc cũ."
  if [[ -e $override ]]; then
    cmp -s forward.yml "$override" || die "Override đã thay đổi."
    rm "$override"
  fi
  docker start hms-fluent-bit >/dev/null || return 1
  systemctl --user enable --now "$reader" || return 1
  restart_apps || return 1
  forward stop fluent-bit || return 1
  echo "Đã trở lại cách thu log cũ."
}
case "${1:-}" in
  prepare)
    [[ -s $base/secrets/fluent-bit.env && -s $base/fluent-bit/http_ca.crt ]] || die "Thiếu khóa hoặc CA."
    grep -q '^ES_API_KEY=.' "$base/secrets/fluent-bit.env" || die "Thiếu API key."
    stack -f "$here/forward.yml" config --quiet
    bash es.sh GET hotel-logs-v1/_count </dev/null >/dev/null
    mkdir -p "$base/forward-state"
    forward up -d --no-deps --force-recreate fluent-bit
    sleep 4
    probe
    echo "Đã kiểm tra đường truyền. Chưa chuyển 9 ứng dụng."
    ;;
  switch)
    [[ ! -e $override ]] || die "Đã có override. Dùng status hoặc rollback."
    systemctl --user is-active --quiet "$reader" || die "Bộ đọc cũ chưa chạy."
    [[ $(docker inspect -f '{{.State.Running}}' hms-fluent-bit) == true ]] || die "Fluent Bit cũ chưa chạy."
    [[ $(docker inspect -f '{{.State.Running}}' hms-forward) == true ]] || die "Chạy prepare trước."
    probe
    stack -f "$here/forward.yml" config --quiet
    since=$(date -u +%FT%TZ)
    trap 'trap - EXIT; restore || echo "Cần chạy lại rollback" >&2' EXIT
    trap 'exit 1' INT TERM HUP
    install -m 600 forward.yml "$override"
    restart_apps -f "$override"
    ok=no
    for i in {1..10}; do
      if verify "$since"; then ok=yes; break; fi
      sleep 3
    done
    [[ $ok == yes ]] || die "Chưa xác nhận đủ log mới."
    systemctl --user disable --now "$reader"
    sleep 5
    docker stop hms-fluent-bit
    trap - EXIT INT TERM HUP
    echo "Đủ 9/9 dịch vụ healthy và có log mới. Đã dừng bộ đọc cũ."
    ;;
  status)
    probe
    verify now-24h
    ;;
  rollback)
    docker inspect hms-fluent-bit >/dev/null
    systemctl --user cat "$reader" >/dev/null
    restore
    ;;
  *) die "Dùng prepare | switch | status | rollback" ;;
esac
