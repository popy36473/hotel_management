"""Thêm metrics cho ~/monitoring. Chạy bằng python3 sau khi CD đã xong."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import urlopen

SRC = Path(__file__).resolve().parent
ROOT = Path.home() / "monitoring"
COMPOSE = Path("docker-compose.yml")
CONFIG = Path("prometheus/prometheus.yml")
RULE = Path("prometheus/hotel-75.yml")
TARGET = "/etc/prometheus/hotel-75.yml"
MOUNT = f"./{RULE}:{TARGET}:ro"
BEGIN, END = "  # BEGIN hotel-spring", "  # END hotel-spring"


def run(*args, capture=False):
    return subprocess.run(args, check=True, text=True, cwd=ROOT,
                          stdout=subprocess.PIPE if capture else None).stdout


def insert(text, header, extra):
    pattern = rf"^{re.escape(header)}[ \t]*(?:#.*)?$"
    if len(re.findall(pattern, text, re.M)) != 1:
        raise SystemExit(f"Không nhận ra mục {header!r}. Chưa ghi thay đổi.")
    return re.sub(pattern, lambda m: m[0] + "\n" + extra, text, flags=re.M)


def prepare(compose, config, snippet):
    # Chỉ chỉnh hai danh sách trong service prometheus. Giữ mọi service khác.
    match = re.search(r"^  prometheus:[ \t]*\n.*?(?=^[^ \n#]|^  [\w.-]+:|\Z)",
                      compose, re.M | re.S)
    if not match:
        raise SystemExit("Không tìm thấy service prometheus trong Compose.")
    block = match[0]
    if TARGET not in block:
        block = insert(block, "    volumes:", "      - " + MOUNT)
    elif MOUNT not in block:
        raise SystemExit("Đã có mount khác cho hotel-75.yml.")
    if not re.search(r"^      - backend[ \t]*$", block, re.M):
        block = insert(block, "    networks:", "      - backend")
    compose = compose[:match.start()] + block + compose[match.end():]
    if TARGET not in config:
        if re.search(r"^rule_files:", config, re.M):
            config = insert(config, "rule_files:", "  - " + TARGET)
        else:
            config = f"rule_files:\n  - {TARGET}\n\n" + config
    if BEGIN in config or END in config:
        if config.count(BEGIN) != 1 or config.count(END) != 1:
            raise SystemExit("Khối hotel-spring chưa hoàn chỉnh.")
        config = re.sub(r"^  # BEGIN hotel-spring\n.*?^  # END hotel-spring\n",
                        "", config, flags=re.S | re.M)
    if re.search(r"""job_name:\s*['"]?hotel-spring\b""", config):
        raise SystemExit("Đã có job hotel-spring cấu hình thủ công.")
    config = insert(config, "scrape_configs:", BEGIN + "\n" + snippet.strip("\n") + "\n" + END)
    return compose, config


def get(path):
    with urlopen("http://127.0.0.1:9090" + path, timeout=4) as response:
        return response.read()


def restart():
    run("docker", "compose", "up", "-d", "--no-deps", "--force-recreate", "prometheus")
    for _ in range(30):
        try:
            get("/-/ready")
            return
        except OSError:
            time.sleep(2)
    raise RuntimeError("Prometheus chưa sẵn sàng sau khi khởi động.")


def install():
    run("docker", "compose", "config", "--quiet")
    run("docker", "network", "inspect", "hotel-stack_backend", capture=True)
    snippet = (SRC / "spring.yml").read_text()
    compose, config = prepare((ROOT / COMPOSE).read_text(), (ROOT / CONFIG).read_text(), snippet)
    if not all(job in config for job in ("hotel-services", "node-exporter")):
        raise SystemExit("Hãy kiểm tra lại hai job hotel-services và node-exporter.")
    targets = re.findall(r"^          - ([\w.-]+:\d+)$", snippet, re.M)
    if len(set(targets)) != 9:
        raise SystemExit("Cần đủ 9 địa chỉ trong spring.yml.")
    for host in targets:
        print("Kiểm tra", host, flush=True)
        metrics = run("docker", "exec", "hms-api-gateway", "curl", "-fsS", "--max-time", "8",
                      f"http://{host}/actuator/prometheus", capture=True)
        if "jvm_memory_used_bytes{" not in metrics:
            raise SystemExit(f"{host} chưa trả về số liệu JVM. Hãy kiểm tra CD.")
    image = run("docker", "inspect", "-f", "{{.Image}}", "hms-prometheus", capture=True).strip()
    files = {COMPOSE: compose, CONFIG: config, RULE: (SRC / RULE.name).read_text()}
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        stage = Path(temp)
        checks = stage / "prometheus"
        checks.mkdir()
        for name, content in files.items():
            (stage / name).write_text(content)
        shutil.copyfile(SRC / "alerts-test.yml", checks / "alerts-test.yml")
        for path in checks.iterdir():
            path.chmod(0o644)
        checks.chmod(0o755)
        run("docker", "compose", "--project-directory", str(ROOT), "-f",
            str(stage / COMPOSE), "config", "--quiet")
        tool = ["docker", "run", "--rm", "--network", "none", "--entrypoint",
                "/bin/promtool", "-v", f"{checks}:/etc/prometheus:ro",
                "-w", "/etc/prometheus", image]
        run(*tool, "check", "config", "/etc/prometheus/prometheus.yml")
        run(*tool, "test", "rules", "alerts-test.yml")
        if all((ROOT / name).exists() and (ROOT / name).read_text() == value
               for name, value in files.items()):
            print("Cấu hình đã có. Giữ nguyên Prometheus.")
            return
        backup = Path(tempfile.mkdtemp(prefix=".backup-75-", dir=ROOT))
        (backup / "prometheus").mkdir()
        for name in files:
            if (ROOT / name).exists():
                shutil.copy2(ROOT / name, backup / name)
                shutil.copymode(ROOT / name, stage / name)
        print("Bản sao lưu", backup, flush=True)
        try:
            for name in files:
                os.replace(stage / name, ROOT / name)
            restart()
        except (Exception, KeyboardInterrupt):
            print("Khôi phục cấu hình cũ.", flush=True)
            for name in files:
                if (backup / name).exists():
                    shutil.copy2(backup / name, ROOT / name)
                else:
                    (ROOT / name).unlink(missing_ok=True)
            restart()
            raise


def verify():
    query = 'count(count by(service) (jvm_memory_used_bytes{job="hotel-spring"}) and on(service) (up{job="hotel-spring"} == 1))'
    for _ in range(15):
        result = json.loads(get("/api/v1/query?" + urlencode({"query": query})))["data"]["result"]
        count = int(result[0]["value"][1]) if result else 0
        if count == 9:
            print("Đã thu được metrics JVM của đủ 9/9 dịch vụ.")
            return
        time.sleep(4)
    raise SystemExit(f"Mới có {count}/9 dịch vụ. Xem trang /targets của Prometheus.")


if __name__ == "__main__":
    install()
    verify()
