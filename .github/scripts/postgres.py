"""Bước 7 trong ci.yml. Chạy từng file migration trên PostgreSQL riêng của CI."""
import os
import re
import secrets
import subprocess
from pathlib import Path

SERVICES = ["identity", "hotel", "guest", "availability", "booking", "billing", "notification"]


def version(script):
    # V2, V2_1, V3, ... V10 phải được sắp xếp theo số.
    match = re.fullmatch(r"V([0-9._]+)__.+\.sql", script.name)
    if not match:
        raise ValueError(f"Tên migration chưa được hỗ trợ: {script}")
    return tuple(map(int, re.split(r"[._]", match[1])))


def compose(*args, sql=None):
    subprocess.run(["docker", "compose", *args], input=sql, check=True)


def check_database(service):
    folder = Path(f"{service}-service/src/main/resources/db/migration")
    scripts = sorted(folder.glob("*.sql"), key=version)
    if not scripts:
        raise RuntimeError(f"Không có migration cho {service}")
    for script in scripts:
        print(script, flush=True)
        compose("exec", "-T", "postgres", "psql", "-Xw", "-v", "ON_ERROR_STOP=1",
                "-1", "-f", "-", "-U", f"hms_{service}", "-d", f"{service}_db",
                sql=script.read_bytes())


if __name__ == "__main__":
    # Giới hạn thao tác với Docker ở máy ảo GitHub Actions.
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Script này chỉ dùng trong GitHub Actions.")
    os.environ["HOTEL_ADMIN_PASSWORD"] = secrets.token_hex(20)
    compose("config", "--quiet")
    try:
        compose("up", "-d", "--wait", "--wait-timeout", "150", "postgres")
        for service in SERVICES:
            check_database(service)
    finally:
        compose("stop", "postgres")
