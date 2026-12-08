import http.client
import json
import os
import re
import socket
import struct
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import wraps
from urllib.parse import urlencode

import jwt
import requests
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)

JWT_SECRET = os.getenv("JWT_SECRET", "")
DOCKER_SOCK = os.getenv("DOCKER_SOCK", "/var/run/docker.sock")
PROBE_TIMEOUT = float(os.getenv("PROBE_TIMEOUT", "2.5"))

_ORIGENES_CORS = [
    origen.strip()
    for origen in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:8085,http://127.0.0.1:8085,http://localhost:5500,http://127.0.0.1:5500,http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origen.strip()
]
CORS(app, resources={r"/*": {"origins": _ORIGENES_CORS}}, supports_credentials=False)

ANSI_RE = re.compile(r"\x1B\[[0-?]*[ -/]*[@-~]")

# Catálogo oficial de servicios SOA, pseudoservicios B2B e infraestructura Docker
SERVICES_CATALOG = [
    # --- Microservicios Core ---
    {
        "id": "svc-registro",
        "container": "svc-registro",
        "name": "01-Registro",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Java Spring Boot",
        "port": 8080,
        "probe": {"method": "GET", "url": "http://svc-registro:8080/api/registro/estado"},
    },
    {
        "id": "svc-auth",
        "container": "svc-auth",
        "name": "02-Auth & CRUD Bridge",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Python Flask",
        "port": 5000,
        "probe": {"method": "GET", "url": "http://svc-auth:5000/test-db"},
    },
    {
        "id": "svc-propietarios",
        "container": "svc-propietarios",
        "name": "03-Propietarios",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "PHP 8.5 XML",
        "port": 8003,
        "probe": {
            "method": "POST",
            "url": "http://svc-propietarios:8000/propietarios/listar",
            "headers": {"Content-Type": "text/xml"},
            "body": "<listarPropietariosRequest/>",
        },
    },
    {
        "id": "svc-mascotas",
        "container": "svc-mascotas",
        "name": "04-Mascotas",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Java Spring Boot",
        "port": 8004,
        "probe": {"method": "GET", "url": "http://svc-mascotas:8081/api/mascotas/estado"},
    },
    {
        "id": "svc-personal",
        "container": "svc-personal",
        "name": "05-Personal",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Python Flask XML",
        "port": 8005,
        "probe": {
            "method": "POST",
            "url": "http://svc-personal:8005/veterinarios/especialidades",
            "headers": {"Content-Type": "text/xml"},
            "body": "<listarEspecialidadesRequest/>",
        },
    },
    {
        "id": "svc-venta",
        "container": "svc-venta",
        "name": "06-Ventas / Accesorios",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Node.js",
        "port": 3000,
        "probe": {"method": "GET", "url": "http://svc-venta:3000/api/salud"},
    },
    {
        "id": "svc-citas",
        "container": "svc-citas",
        "name": "07-Citas",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "PHP 8.5 XML",
        "port": 8007,
        "probe": {
            "method": "POST",
            "url": "http://svc-citas:8000/citas/listar",
            "headers": {"Content-Type": "text/xml"},
            "body": "<listarCitasRequest><id_propietario>1</id_propietario></listarCitasRequest>",
            "expectXml": True,
        },
    },
    {
        "id": "svc-farmacia",
        "container": "svc-farmacia",
        "name": "08-Farmacia",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Java Spring Boot",
        "port": 8008,
        "probe": {"method": "GET", "url": "http://svc-farmacia:8008/farmacia/productos"},
    },
    {
        "id": "svc-pagos",
        "container": "svc-pagos",
        "name": "09-Pagos",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "Java Spring Boot",
        "port": 8009,
        "probe": {"method": "GET", "url": "http://svc-pagos:8009/pagos/propietario/1"},
    },
    {
        "id": "svc-notificaciones",
        "container": "svc-notificaciones",
        "name": "10-Notificaciones",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "PHP 8.5 XML",
        "port": 8010,
        "probe": {
            "method": "GET",
            "url": "http://svc-notificaciones:8000/notificaciones/consultar/HEALTH",
            "accept404": True,
        },
    },
    {
        "id": "svc-notificaciones-worker",
        "container": "svc-notificaciones-worker",
        "name": "10-Worker STOMP",
        "category": "core",
        "categoryLabel": "Microservicios Core",
        "tech": "PHP ActiveMQ Consumer",
        "port": None,
        "probe": None,
    },
    # --- Bus ESB y Adaptador SOA ---
    {
        "id": "clinica-wso2mi",
        "container": "clinica-wso2mi",
        "name": "WSO2 Micro Integrator",
        "category": "esb",
        "categoryLabel": "Bus ESB & Adaptador SOA",
        "tech": "WSO2 MI 4.7.0",
        "port": 8290,
        "probe": {"method": "GET", "url": "http://clinica-wso2mi:8290/services/AuthProxy?wsdl"},
    },
    {
        "id": "soap-adapter",
        "container": "soap-adapter",
        "name": "11-SOAP Adapter",
        "category": "esb",
        "categoryLabel": "Bus ESB & Adaptador SOA",
        "tech": "Python Flask Bridge",
        "port": 8099,
        "probe": {"method": "GET", "url": "http://soap-adapter:8099/health"},
    },
    # --- Pseudoservicios B2B ---
    {
        "id": "pseudo-reniec",
        "container": "pseudo-reniec",
        "name": "12-PseudoRENIEC",
        "category": "pseudo",
        "categoryLabel": "Pseudoservicios B2B",
        "tech": "Node.js SOAP/REST",
        "port": 9001,
        "probe": {"method": "GET", "url": "http://pseudo-reniec:9001/health"},
    },
    {
        "id": "pseudo-sunat",
        "container": "pseudo-sunat",
        "name": "13-PseudoSUNAT",
        "category": "pseudo",
        "categoryLabel": "Pseudoservicios B2B",
        "tech": "Node.js SOAP/REST",
        "port": 9002,
        "probe": {"method": "GET", "url": "http://pseudo-sunat:9002/health"},
    },
    # --- Infraestructura ---
    {
        "id": "clinica-mysql",
        "container": "clinica-mysql",
        "name": "MySQL 8.0",
        "category": "infra",
        "categoryLabel": "Infraestructura",
        "tech": "MySQL Server",
        "port": 3307,
        "probe": None,
        "critical": True,
    },
    {
        "id": "clinica-activemq",
        "container": "clinica-activemq",
        "name": "ActiveMQ Broker",
        "category": "infra",
        "categoryLabel": "Infraestructura",
        "tech": "ActiveMQ STOMP/OpenWire",
        "port": 8161,
        "probe": {"method": "GET", "url": "http://clinica-activemq:8161", "accept401": True},
    },
    {
        "id": "clinica-adminer",
        "container": "clinica-adminer",
        "name": "Adminer BD",
        "category": "infra",
        "categoryLabel": "Infraestructura",
        "tech": "Web DB UI",
        "port": 8081,
        "probe": {"method": "GET", "url": "http://clinica-adminer:8080"},
    },
]

CATALOG_BY_ID = {svc["id"]: svc for svc in SERVICES_CATALOG}


class UnixSocketHTTPConnection(http.client.HTTPConnection):
    def __init__(self, socket_path, timeout=10):
        super().__init__("localhost", timeout=timeout)
        self.socket_path = socket_path

    def connect(self):
        sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        sock.settimeout(self.timeout)
        sock.connect(self.socket_path)
        self.sock = sock


def docker_request(method, path, timeout=15):
    conn = UnixSocketHTTPConnection(DOCKER_SOCK, timeout=timeout)
    try:
        conn.request(method, path, headers={"Host": "docker"})
        resp = conn.getresponse()
        body = resp.read()
        return resp.status, body
    finally:
        conn.close()


def decode_docker_logs(raw_bytes):
    """Decodifica stream multiplexado de Docker (8-byte header) o texto plano (TTY)."""
    if not raw_bytes:
        return []

    output_chunks = []
    idx = 0
    total = len(raw_bytes)
    looks_multiplexed = False

    if total >= 8 and raw_bytes[0] in (0, 1, 2) and raw_bytes[1:4] == b"\x00\x00\x00":
        size = struct.unpack(">I", raw_bytes[4:8])[0]
        if 8 + size <= total:
            looks_multiplexed = True

    if looks_multiplexed:
        while idx + 8 <= total:
            stream_type = raw_bytes[idx]
            size = struct.unpack(">I", raw_bytes[idx + 4 : idx + 8])[0]
            idx += 8
            if idx + size > total:
                chunk = raw_bytes[idx:]
                output_chunks.append((stream_type, chunk.decode("utf-8", errors="replace")))
                break
            chunk = raw_bytes[idx : idx + size]
            idx += size
            output_chunks.append((stream_type, chunk.decode("utf-8", errors="replace")))
    else:
        output_chunks.append((1, raw_bytes.decode("utf-8", errors="replace")))

    lines = []
    for stream_type, text in output_chunks:
        stream = "stderr" if stream_type == 2 else "stdout"
        for line in text.splitlines():
            clean = ANSI_RE.sub("", line).rstrip()
            if clean:
                lines.append({"stream": stream, "text": clean})
    return lines


def inspect_containers_map():
    status, body = docker_request("GET", "/containers/json?all=1", timeout=8)
    if status != 200:
        raise RuntimeError(f"Docker API devolvió HTTP {status}")
    containers = json.loads(body.decode("utf-8", errors="replace"))
    by_name = {}
    for item in containers:
        for raw_name in item.get("Names", []):
            name = raw_name.lstrip("/")
            by_name[name] = item
    return by_name


def probe_http(probe_cfg):
    if not probe_cfg:
        return None
    start = time.perf_counter()
    try:
        resp = requests.request(
            probe_cfg["method"],
            probe_cfg["url"],
            headers=probe_cfg.get("headers"),
            data=probe_cfg.get("body"),
            timeout=PROBE_TIMEOUT,
        )
        ms = round((time.perf_counter() - start) * 1000)
        code = resp.status_code
        ok = 200 <= code < 400
        if probe_cfg.get("accept404") and code == 404:
            ok = True
        if probe_cfg.get("accept401") and code == 401:
            ok = True
        detail = f"HTTP {code}"
        if ok and probe_cfg.get("expectXml"):
            txt = resp.text.lstrip()
            if "Fatal error" in txt or "Uncaught Error" in txt or not txt.startswith("<"):
                ok = False
                detail = "Error PHP/XML en respuesta"
        return {"ok": ok, "httpStatus": code, "ms": ms, "detail": detail}
    except requests.RequestException as exc:
        ms = round((time.perf_counter() - start) * 1000)
        return {"ok": False, "httpStatus": None, "ms": ms, "detail": type(exc).__name__}


def evaluate_service(svc, containers_map):
    c = containers_map.get(svc["container"])
    if not c:
        return {
            **{k: v for k, v in svc.items() if k != "probe"},
            "dockerState": "not_found",
            "statusText": "Contenedor no encontrado",
            "health": "none",
            "uiState": "stopped",
            "stateLabel": "No desplegado",
            "running": False,
            "httpStatus": None,
            "ms": None,
            "probeDetail": "Contenedor inexistente",
        }

    docker_state = str(c.get("State", "unknown")).lower()
    status_text = c.get("Status", docker_state)
    running = docker_state == "running"

    health = "none"
    if "(healthy)" in status_text:
        health = "healthy"
    elif "(unhealthy)" in status_text:
        health = "unhealthy"
    elif "(health: starting)" in status_text:
        health = "starting"

    probe_result = probe_http(svc.get("probe")) if running else None

    if docker_state == "restarting":
        ui_state = "degraded"
        state_label = "Reiniciando"
    elif not running:
        ui_state = "stopped"
        state_label = "Apagado"
    elif health == "unhealthy":
        ui_state = "degraded"
        state_label = "No saludable"
    elif health == "starting":
        ui_state = "starting"
        state_label = "Iniciando..."
    elif probe_result is None:
        ui_state = "online"
        state_label = "Activo"
    elif probe_result["ok"]:
        ui_state = "online"
        state_label = "Activo"
    else:
        ui_state = "degraded"
        state_label = "Degradado"

    return {
        **{k: v for k, v in svc.items() if k != "probe"},
        "dockerState": docker_state,
        "statusText": status_text,
        "health": health,
        "uiState": ui_state,
        "stateLabel": state_label,
        "running": running,
        "httpStatus": probe_result["httpStatus"] if probe_result else None,
        "ms": probe_result["ms"] if probe_result else None,
        "probeDetail": probe_result["detail"] if probe_result else status_text,
    }


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not JWT_SECRET:
            return jsonify({"ok": False, "mensaje": "JWT_SECRET no configurado en soa-monitor."}), 500
        auth_header = request.headers.get("Authorization", "")
        scheme, _, token = auth_header.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            return jsonify({"ok": False, "mensaje": "Autenticación Bearer requerida."}), 401
        try:
            claims = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        except jwt.ExpiredSignatureError:
            return jsonify({"ok": False, "mensaje": "Sesión expirada. Inicia sesión nuevamente."}), 401
        except jwt.InvalidTokenError:
            return jsonify({"ok": False, "mensaje": "Token JWT inválido."}), 401

        if str(claims.get("rol", "")).upper() != "ADMIN":
            return jsonify({"ok": False, "mensaje": "Solo el rol ADMIN puede controlar servicios SOA."}), 403
        return fn(*args, **kwargs)

    return wrapper


@app.route("/health", methods=["GET"])
def health():
    docker_ok = os.path.exists(DOCKER_SOCK)
    return jsonify({
        "service": "soa-monitor",
        "status": "UP" if docker_ok else "DEGRADED",
        "dockerSocket": docker_ok,
        "servicesCount": len(SERVICES_CATALOG),
    }), 200


@app.route("/api/soa/services", methods=["GET"])
@require_admin
def list_services():
    try:
        containers_map = inspect_containers_map()
    except Exception as exc:
        return jsonify({"ok": False, "mensaje": f"No se pudo consultar Docker: {exc}"}), 502

    with ThreadPoolExecutor(max_workers=10) as pool:
        results = list(pool.map(lambda s: evaluate_service(s, containers_map), SERVICES_CATALOG))

    summary = {
        "total": len(results),
        "online": sum(1 for r in results if r["uiState"] == "online"),
        "degraded": sum(1 for r in results if r["uiState"] in ("degraded", "starting")),
        "stopped": sum(1 for r in results if r["uiState"] == "stopped"),
    }
    return jsonify({
        "ok": True,
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "summary": summary,
        "services": results,
    }), 200


@app.route("/api/soa/services/<service_id>/<action>", methods=["POST"])
@require_admin
def control_service(service_id, action):
    svc = CATALOG_BY_ID.get(service_id)
    if not svc:
        return jsonify({"ok": False, "mensaje": f"Servicio '{service_id}' no autorizado."}), 404

    if action not in ("start", "stop", "restart"):
        return jsonify({"ok": False, "mensaje": "Acción no válida. Usa start, stop o restart."}), 400

    container = svc["container"]
    qs = "?t=5" if action in ("stop", "restart") else ""
    try:
        status, body = docker_request("POST", f"/containers/{container}/{action}{qs}", timeout=25)
    except Exception as exc:
        return jsonify({"ok": False, "mensaje": f"Error al invocar Docker API: {exc}"}), 502

    # Docker devuelve 204 (ok) o 304 (ya estaba iniciado/detenido)
    if status not in (204, 304):
        err_msg = body.decode("utf-8", errors="replace").strip()
        return jsonify({
            "ok": False,
            "mensaje": f"Docker respondió HTTP {status} al ejecutar '{action}' en {svc['name']}: {err_msg}",
        }), 502 if status >= 500 else status

    # Consultar estado actualizado tras la acción
    try:
        containers_map = inspect_containers_map()
        updated = evaluate_service(svc, containers_map)
    except Exception:
        updated = None

    action_label = {"start": "encendido", "stop": "apagado", "restart": "reiniciado"}[action]
    return jsonify({
        "ok": True,
        "action": action,
        "mensaje": f"{svc['name']} {action_label} correctamente.",
        "service": updated,
    }), 200


@app.route("/api/soa/services/<service_id>/logs", methods=["GET"])
@require_admin
def service_logs(service_id):
    svc = CATALOG_BY_ID.get(service_id)
    if not svc:
        return jsonify({"ok": False, "mensaje": f"Servicio '{service_id}' no encontrado."}), 404

    try:
        tail = int(request.args.get("tail", "150"))
    except ValueError:
        tail = 150
    tail = max(10, min(tail, 1000))
    timestamps = "1" if request.args.get("timestamps", "1") != "0" else "0"

    query = urlencode({"stdout": "1", "stderr": "1", "tail": str(tail), "timestamps": timestamps})
    container = svc["container"]

    try:
        status, body = docker_request("GET", f"/containers/{container}/logs?{query}", timeout=10)
    except Exception as exc:
        return jsonify({"ok": False, "mensaje": f"Error leyendo logs de Docker: {exc}"}), 502

    if status == 404:
        return jsonify({"ok": False, "mensaje": f"Contenedor '{container}' no existe."}), 404
    if status != 200:
        return jsonify({"ok": False, "mensaje": f"Docker devolvió HTTP {status} al obtener logs."}), 502

    lines = decode_docker_logs(body)
    try:
        containers_map = inspect_containers_map()
        info = evaluate_service(svc, containers_map)
    except Exception:
        info = None

    return jsonify({
        "ok": True,
        "serviceId": svc["id"],
        "serviceName": svc["name"],
        "container": container,
        "tail": tail,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "service": info,
        "lines": lines,
    }), 200


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("APP_PORT", "8098")),
        debug=False,
        use_reloader=False,
    )
