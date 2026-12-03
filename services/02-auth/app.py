import os
import sys
import webbrowser
from threading import Timer
from functools import wraps
from datetime import datetime, timedelta, timezone

# Garantizar resolución de módulos locales (db.py) sin importar la ruta de ejecución
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bcrypt
import jwt
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, g
from flask_cors import CORS

from db import obtener_conexion


# =========================================================
# CONFIGURACION DE FLASK
# =========================================================
load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET")

if not JWT_SECRET:
    raise RuntimeError(
        "Falta configurar JWT_SECRET en el archivo .env"
    )


app = Flask(__name__)
app.config['VERSION'] = '1.0.0'
__version__ = '1.0.0'
# En producción define CORS_ALLOWED_ORIGINS como lista separada por comas.
# Los orígenes locales se mantienen para desarrollo.
_ORIGENES_CORS = [
    origen.strip()
    for origen in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5000,http://127.0.0.1:5000,http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origen.strip()
]
CORS(app, resources={r"/*": {"origins": _ORIGENES_CORS}}, supports_credentials=False)

# Carpeta de interfaz web (frontend/usuario)
BASE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "usuario")
)

# Puerto del backend de inicio de sesion
PUERTO = 5000


# =========================================================
# PAGINAS HTML
# =========================================================

@app.route("/", methods=["GET"])
def inicio():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/<path:pagina>.html", methods=["GET"])
def servir_html(pagina):
    return send_from_directory(BASE_DIR, f"{pagina}.html")


# =========================================================
# ARCHIVOS CSS
# =========================================================

@app.route("/css/<path:archivo>", methods=["GET"])
def archivos_css(archivo):
    return send_from_directory(
        os.path.join(BASE_DIR, "css"),
        archivo
    )


# =========================================================
# ARCHIVOS JAVASCRIPT
# =========================================================

@app.route("/js/<path:archivo>", methods=["GET"])
def archivos_js(archivo):
    return send_from_directory(
        os.path.join(BASE_DIR, "js"),
        archivo
    )


# =========================================================
# PROBAR CONEXION CON MYSQL
# =========================================================

@app.route("/test-db", methods=["GET"])
def probar_base_datos():
    conexion = obtener_conexion()

    if conexion is None:
        return jsonify({
            "conectado": False,
            "mensaje": "No se pudo conectar con MySQL"
        }), 500

    cursor = None

    try:
        cursor = conexion.cursor()

        cursor.execute("SELECT DATABASE()")
        base_datos = cursor.fetchone()[0]

        cursor.execute("SHOW TABLES")
        tablas = [fila[0] for fila in cursor.fetchall()]

        return jsonify({
            "conectado": True,
            "mensaje": "Conexion exitosa con MySQL",
            "base_datos": base_datos,
            "tablas": tablas,
            "tabla_usuarios_existe": "usuarios" in tablas,
            "tabla_roles_existe": "roles" in tablas
        })

    except Exception:
        app.logger.exception(
            "Error al consultar la base de datos"
        )

        return jsonify({
            "conectado": False,
            "mensaje": "Fallo la consulta de MySQL"
        }), 500

    finally:
        if cursor is not None:
            cursor.close()

        conexion.close()


# =========================================================
# INICIO DE SESION
# =========================================================

@app.route("/login", methods=["POST"])
def iniciar_sesion():
    datos = request.get_json(silent=True) or {}

    email = datos.get("email", "")
    password = datos.get("password", "")
    rol_seleccionado = datos.get("rol", "")

    if not isinstance(email, str):
        email = ""

    if not isinstance(password, str):
        password = ""

    if not isinstance(rol_seleccionado, str):
        rol_seleccionado = ""

    email = email.strip().lower()
    rol_seleccionado = rol_seleccionado.strip().upper()
    alias_roles = {
        "VETERINARIO": "MEDICO",
        "RECEPCION": "RECEPCIONISTA"
    }
    rol_seleccionado = alias_roles.get(rol_seleccionado, rol_seleccionado)

    if not email or not password or not rol_seleccionado:
        return jsonify({
            "ok": False,
            "mensaje": (
                "Completa el correo, la contrasena y el rol."
            )
        }), 400

    conexion = obtener_conexion()

    if conexion is None:
        return jsonify({
            "ok": False,
            "mensaje": "No se pudo conectar con la base de datos."
        }), 500

    cursor = None

    try:
        cursor = conexion.cursor()

        cursor.execute(
            """
            SELECT
                u.id_usuario,
                u.username,
                u.email,
                u.password_hash,
                u.estado,
                u.id_rol,
                r.nombre AS nombre_rol
            FROM usuarios u
            INNER JOIN roles r ON r.id_rol = u.id_rol
            WHERE u.email = %s
            LIMIT 1
            """,
            (email,)
        )

        usuario = cursor.fetchone()

        if usuario is None:
            return jsonify({
                "ok": False,
                "mensaje": "Credenciales incorrectas."
            }), 401

        (
            id_usuario,
            username,
            correo,
            password_hash,
            estado,
            id_rol,
            nombre_rol
        ) = usuario

        if estado != "ACTIVO":
            return jsonify({
                "ok": False,
                "mensaje": "La cuenta no esta activa."
            }), 403

        # Comprobar la contrasena con BCrypt
        try:
            hash_bytes = (
                password_hash.encode("utf-8")
                if isinstance(password_hash, str)
                else password_hash
            )

            contrasena_correcta = bcrypt.checkpw(
                password.encode("utf-8"),
                hash_bytes
            )

        except (ValueError, TypeError, AttributeError):
            contrasena_correcta = False

        if not contrasena_correcta:
            return jsonify({
                "ok": False,
                "mensaje": "Credenciales incorrectas."
            }), 401

        # Verificar el rol guardado en MySQL
        if nombre_rol.upper() != rol_seleccionado:
            return jsonify({
                "ok": False,
                "mensaje": (
                    "El rol seleccionado no corresponde "
                    "a tu cuenta."
                )
            }), 403

        cursor.execute(
            """
            UPDATE usuarios
            SET ultimo_acceso = CURRENT_TIMESTAMP,
                intentos_fallidos = 0
            WHERE id_usuario = %s
            """,
            (id_usuario,)
        )

        conexion.commit()

        ahora = datetime.now(timezone.utc)

        payload = {
            "sub": str(id_usuario),
            "nombre": username,
            "email": correo,
            "rol": nombre_rol,
            "iat": ahora,
            "exp": ahora + timedelta(minutes=30)
        }

        token = jwt.encode(
            payload,
            JWT_SECRET,
            algorithm="HS256"
        )

        return jsonify({
            "ok": True,
            "mensaje": "Inicio de sesion correcto.",
            "token": token,
            "tipo_token": "Bearer",
            "expira_en_segundos": 1800,
            "usuario": {
                "id": id_usuario,
                "nombre": username,
                "email": correo,
                "rol": nombre_rol
            }
        }), 200
    except Exception:
        conexion.rollback()

        app.logger.exception(
            "Error durante el inicio de sesion"
        )

        return jsonify({
            "ok": False,
            "mensaje": (
                "Ocurrio un error interno al iniciar sesion."
            )
        }), 500

    finally:
        if cursor is not None:
            cursor.close()

        conexion.close()


# =========================================================
# VALIDACION JWT Y CIERRE DE SESION (JWT ESTATALMENTE SIN REVOCACION)
# =========================================================
@app.route("/validar-token", methods=["POST"])
def validar_token():
    datos = request.get_json(silent=True) or {}
    token = datos.get("token", "")
    if not isinstance(token, str) or not token.strip():
        return jsonify({"ok": False, "valido": False, "mensaje": "Token requerido"}), 400
    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return jsonify({"ok": True, "valido": True, "usuario": {
            "id": claims.get("sub"), "nombre": claims.get("nombre"),
            "email": claims.get("email"), "rol": claims.get("rol")
        }}), 200
    except jwt.ExpiredSignatureError:
        return jsonify({"ok": False, "valido": False, "mensaje": "Token expirado"}), 401
    except jwt.InvalidTokenError:
        return jsonify({"ok": False, "valido": False, "mensaje": "Token inválido"}), 401

@app.route("/logout", methods=["POST"])
def cerrar_sesion():
    # JWT HS256 sin lista de revocación: el cliente debe descartar el token.
    # El token deja de ser válido por expiración (30 minutos) o rotación de JWT_SECRET.
    return jsonify({"ok": True, "estado": "CIERRE_LOCAL", "mensaje":
                    "Sesión cerrada en el cliente. El JWT permanece válido hasta expirar."}), 200


# =========================================================
# AUTORIZACIÓN DEL PUENTE CRUD
# =========================================================
TABLAS_SENSIBLES_AUTH = {"usuarios", "roles", "permisos", "roles_permisos", "sesiones"}

@app.before_request
def proteger_api_db():
    """Exige JWT para el puente CRUD y limita operaciones administrativas."""
    if not request.path.startswith("/api/db/"):
        return None

    cabecera = request.headers.get("Authorization", "")
    esquema, _, token = cabecera.partition(" ")
    if esquema.lower() != "bearer" or not token.strip():
        return jsonify({"ok": False, "mensaje": "Autenticación requerida."}), 401

    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        return jsonify({"ok": False, "mensaje": "Token expirado."}), 401
    except jwt.InvalidTokenError:
        return jsonify({"ok": False, "mensaje": "Token inválido."}), 401

    rol = str(claims.get("rol", "")).upper()
    tabla = request.view_args.get("tabla") if request.view_args else None
    es_admin = rol == "ADMIN"

    if tabla in TABLAS_SENSIBLES_AUTH and not es_admin:
        return jsonify({"ok": False, "mensaje": "No tienes permisos para consultar esta tabla."}), 403

    if request.method in {"POST", "PUT", "DELETE"} and not es_admin:
        return jsonify({"ok": False, "mensaje": "Solo ADMIN puede modificar datos mediante el puente CRUD."}), 403

    g.usuario_jwt = claims
    return None


# =========================================================
# API PUENTE UNIVERSAL DE BASE DE DATOS (CRUD & LOGS)
# Conexión directa a MySQL con los usuarios de DB_users.sql
# =========================================================
import db_bridge

@app.route("/api/db/<tabla>", methods=["GET"])
def api_db_listar(tabla):
    try:
        registros = db_bridge.listar_registros(tabla)
        return jsonify({"ok": True, "origen": "mysql", "tabla": tabla, "datos": registros}), 200
    except ValueError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 404
    except Exception as e:
        app.logger.exception(f"Error al consultar tabla {tabla}")
        return jsonify({"ok": False, "mensaje": "Error interno al procesar la operación."}), 500

@app.route("/api/db/<tabla>", methods=["POST"])
def api_db_insertar(tabla):
    datos = request.get_json(silent=True) or {}
    try:
        resultado = db_bridge.insertar_registro(tabla, datos)
        return jsonify({"ok": True, "mensaje": "Registro creado en MySQL.", "registro": resultado}), 201
    except PermissionError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 403
    except ValueError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 404
    except Exception as e:
        app.logger.exception(f"Error al insertar en tabla {tabla}")
        return jsonify({"ok": False, "mensaje": "Error interno al procesar la operación."}), 500

@app.route("/api/db/<tabla>/<id_registro>", methods=["PUT"])
def api_db_actualizar(tabla, id_registro):
    datos = request.get_json(silent=True) or {}
    try:
        resultado = db_bridge.actualizar_registro(tabla, id_registro, datos)
        return jsonify({"ok": True, "mensaje": "Registro actualizado en MySQL.", "registro": resultado}), 200
    except PermissionError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 403
    except ValueError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 404
    except Exception as e:
        app.logger.exception(f"Error al actualizar en tabla {tabla}")
        return jsonify({"ok": False, "mensaje": "Error interno al procesar la operación."}), 500

@app.route("/api/db/<tabla>/<id_registro>", methods=["DELETE"])
def api_db_eliminar(tabla, id_registro):
    try:
        db_bridge.eliminar_registro(tabla, id_registro)
        return jsonify({"ok": True, "mensaje": f"Registro #{id_registro} eliminado de MySQL."}), 200
    except PermissionError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 403
    except ValueError as e:
        return jsonify({"ok": False, "mensaje": str(e)}), 404
    except Exception as e:
        app.logger.exception(f"Error al eliminar en tabla {tabla}")
        return jsonify({"ok": False, "mensaje": "Error interno al procesar la operación."}), 500


# =========================================================
# EJECUTAR FLASK Y ABRIR VETCARE AUTOMATICAMENTE
# =========================================================

if __name__ == "__main__":
    if os.getenv("NO_BROWSER", "1") != "1":
        Timer(
            1.5,
            lambda: webbrowser.open(
                f"http://127.0.0.1:{PUERTO}/"
            )
        ).start()

    app.run(
        host=os.getenv("APP_HOST", "0.0.0.0"),
        port=PUERTO,
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true",
        use_reloader=False
    )
