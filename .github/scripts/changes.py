"""Bước 2 trong ci.yml. Chọn việc cần chạy dựa trên các file thay đổi."""
import json
import os
import subprocess
from pathlib import Path

# Các module dùng shared. Eureka độc lập.
CLIENTS = {
    "api-gateway", "identity-service", "hotel-service", "guest-service",
    "availability-service", "booking-service", "billing-service", "notification-service",
}
BACKEND = CLIENTS | {"eureka-service"}
BOOKING_TEST_INPUTS = {"hotel-service", "availability-service", "billing-service"}


def changed_files():
    """Trả về None khi cần chạy đầy đủ, ví dụ khi bấm Run workflow."""
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    kind = os.environ["GITHUB_EVENT_NAME"]
    if kind == "pull_request":
        pr = event["pull_request"]
        # Tất cả thay đổi trong PR, kể từ điểm chung giữa hai nhánh.
        span = pr["base"]["sha"] + "..." + pr["head"]["sha"]
    elif kind == "push" and event["before"] != "0" * 40:
        # Tất cả commit trong lần push, kể cả khi merge nhiều commit.
        span = event["before"] + ".." + event["after"]
    else:
        return None

    # Đổi tên file sẽ được tính là xóa tên cũ và tạo tên mới.
    result = subprocess.run(
        ["git", "diff", "--name-only", "--no-renames", "-z", span, "--"],
        stdout=subprocess.PIPE,
    )
    if result.returncode:
        print("::warning::Không đủ lịch sử Git. Chạy toàn bộ để tránh bỏ sót.")
        return None
    return [os.fsdecode(p) for p in result.stdout.split(b"\0") if p]


def select(paths):
    tasks, images = set(), set()
    frontend = compose = False
    observability = paths is None

    def build(modules):
        tasks.update(f":{m}:build" for m in modules)
        images.update(modules - {"shared"})

    for path in paths or []:
        module, _, file = path.partition("/")
        if module in {"monitoring", "logging"} or path.startswith("docs/monitoring/") or path in {
            "docker-compose.yml", ".github/scripts/check-observability.sh", ".github/scripts/changes.py",
            ".github/workflows/ci.yml", ".github/workflows/cd.yml",
        }:
            observability = True
        if module in {"monitoring", "logging"}:
            continue
        # Các file vận hành và tài liệu không được đóng gói vào image.
        if path == ".github/scripts/postgres.py":
            compose = True
            continue
        if module in {"docs", ".run", ".github"} or path in {
            "README.md", "AGENTS.md", "demo.http", ".gitignore", "dev.py", "smoke.py",
            "tools/payos-webhook-proxy.cjs", "frontend/.env.example",
        }:
            continue

        if path in {"docker-compose.yml", ".env.example"}:
            compose = True
        elif path == ".dockerignore":
            images.update(BACKEND)
        elif path in {"build.gradle", "settings.gradle", "gradle.properties",
                      "gradlew", "gradlew.bat"} or module in {"gradle", "buildSrc", "build-logic"}:
            build(BACKEND | {"shared"})
        elif module == "frontend":
            if file in {"README.md", "IMAGES.md"}:
                continue
            if file not in {"nginx.conf", "Dockerfile", ".dockerignore"}:
                frontend = True
            if not file.startswith("tests/") and file not in {
                "eslint.config.js", "vitest.config.ts", "playwright.config.ts"
            }:
                images.add("frontend")
        elif module in BACKEND or module == "shared":
            if file == "README.md":
                continue
            if file.startswith("src/test/"):
                tasks.add(f":{module}:test")
            elif path.startswith("booking-service/src/integrationTest/"):
                tasks.add(":booking-service:integrationTest")
            elif module == "shared":
                build(CLIENTS | {"shared"})
            elif file in {"Dockerfile", "Dockerfile.dockerignore"}:
                images.add(module)
            else:
                build({module})
                # Kiểm tra thêm luồng Booking nhưng không tạo image Booking chỉ vì test này.
                if module in BOOKING_TEST_INPUTS:
                    tasks.add(":booking-service:integrationTest")
                if file.startswith("src/main/resources/db/migration/"):
                    tasks.add(":shared:test")
        else:
            # File mới ngoài các quy tắc có thể ảnh hưởng nhiều module.
            paths = None
            break

    if paths is None:
        build(BACKEND | {"shared"})
        images.add("frontend")
        frontend = compose = True

    # :build đã chạy :test và cả :integrationTest của Booking.
    for module in BACKEND | {"shared"}:
        if f":{module}:build" in tasks:
            tasks.discard(f":{module}:test")
            tasks.discard(f":{module}:integrationTest")

    database_services = CLIENTS - {"api-gateway"}
    return {
        "gradle": " ".join(sorted(tasks)),
        "frontend": frontend,
        "compose": compose or bool(images & database_services),
        "images": sorted(images),
        "observability": observability or paths is None,
    }


if __name__ == "__main__":
    plan = select(changed_files())
    print("Gradle:", plan["gradle"] or "Bỏ qua")
    print("Docker:", ", ".join(plan["images"]) or "Bỏ qua")
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        for key, value in plan.items():
            text = value if isinstance(value, str) else json.dumps(value)
            print(f"{key}={text}", file=output)

    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print("### Công việc đã chọn", file=summary)
        print("- Gradle:", plan["gradle"] or "Bỏ qua", file=summary)
        print("- Frontend:", "Chạy" if plan["frontend"] else "Bỏ qua", file=summary)
        print("- PostgreSQL:", "Chạy" if plan["compose"] else "Bỏ qua", file=summary)
        print("- Docker:", ", ".join(plan["images"]) or "Bỏ qua", file=summary)

