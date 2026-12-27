"""Local-only development with an isolated Kafka cluster and in-memory databases."""
import sys, os, secrets, signal, socket, subprocess, time, uuid, urllib.request
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
work = Path("build/dev")
work.mkdir(exist_ok=True, parents=True)
apps = ["eureka-service", "identity-service", "hotel-service", "guest-service",
        "availability-service", "booking-service", "billing-service",
        "notification-service", "api-gateway"]
ports = [8761, 8081, 8082, 8083, 8084, 8085, 8086, 8087, 8080]
for port in ports + [9092, 9093]:
    with socket.socket() as s:
        s.bind(("127.0.0.1", port))
for app in apps:
    if not list(Path(app, "build/libs").glob("*.jar")):
        raise SystemExit("Run gradlew prepareDev first")
os.environ["HOTEL_INTERNAL_KEY"] = secrets.token_hex(32)
if "--smoke" in sys.argv:
    os.environ.setdefault("HOTEL_ADMIN_PASSWORD", secrets.token_urlsafe(16))
java = ["java", "-XX:ActiveProcessorCount=2", "-XX:TieredStopAtLevel=1", "-Xmx256m"]
broker = java + ["-Dorg.slf4j.simpleLogger.defaultLogLevel=warn", "-cp", "build/broker/*"]
props = work / "server.properties"
props.write_text("""process.roles=broker,controller
node.id=1
controller.quorum.voters=1@127.0.0.1:9093
listeners=PLAINTEXT://127.0.0.1:9092,CONTROLLER://127.0.0.1:9093
advertised.listeners=PLAINTEXT://127.0.0.1:9092
controller.listener.names=CONTROLLER
listener.security.protocol.map=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT
offsets.topic.replication.factor=1
transaction.state.log.replication.factor=1
transaction.state.log.min.isr=1
group.initial.rebalance.delay.ms=0
log.dirs=build/dev/kafka-""" + uuid.uuid4().hex + "\n")
processes = {}
def start(name, cmd):
    with (work / (name + ".log")).open("w") as output:
        processes[name] = subprocess.Popen(cmd, stdout=output, stderr=subprocess.STDOUT)
def verify():
    for name, proc in processes.items():
        if proc.poll() is not None:
            raise SystemExit("Check build/dev/" + name + ".log")
def wait(port):
    for _ in range(150):
        verify()
        try:
            with socket.create_connection(("127.0.0.1", port), 1):
                return
        except OSError:
            time.sleep(1)
    raise SystemExit("Timeout on port " + str(port))
def stop(*args):
    raise SystemExit()
signal.signal(signal.SIGTERM, stop)
try:
    subprocess.run(broker + ["kafka.tools.StorageTool", "format", "-t",
                             secrets.token_urlsafe(16), "-c", str(props)], check=True)
    start("kafka", broker + ["kafka.Kafka", str(props)])
    start(apps[0], java + ["-jar", str(next(Path(apps[0], "build/libs").glob("*.jar")))])
    wait(9092)
    wait(8761)
    for app in apps[1:]:
        jar = next(Path(app, "build/libs").glob("*.jar"))
        profile = ["--spring.profiles.active=local"] if app == "identity-service" else []
        start(app, java + ["-jar", str(jar), "--eureka.client.registry-fetch-interval-seconds=5",
                           "--spring.cloud.loadbalancer.cache.ttl=5s"] + profile)
    for port in ports:
        wait(port)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(90):
        verify()
        try:
            req = urllib.request.Request("http://127.0.0.1:8761/eureka/apps", headers={"Accept":"application/json"})
            with opener.open(req, timeout=3) as reply:
                data = reply.read().decode()
            if all(app.upper() in data for app in apps[1:]):
                break
        except OSError:
            pass
        time.sleep(1)
    else:
        raise SystemExit("Eureka registration timeout. Check build/dev/*.log")
    time.sleep(12)
    verify()
    print("Gateway ready on http://127.0.0.1:8080. Ctrl+C to stop.", flush=True)
    if "--smoke" in sys.argv:
        raise SystemExit(subprocess.run([sys.executable, "-u", "smoke.py"]).returncode)
    while True:
        verify()
        time.sleep(2)
finally:
    # Give the application clients time to unregister before stopping Eureka.
    for group in [apps[:0:-1], [apps[0], "kafka"]]:
        active = [processes[name] for name in group if name in processes]
        for p in active:
            if p.poll() is None:
                p.terminate()
        for p in active:
            try:
                p.wait(8)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()
