# Auditoría técnica — PatitasAlegres-B2B

**Fecha:** 2026-12-07
**Alcance:** backend, frontend, autenticación, persistencia, configuración, Docker, WSO2/SOAP y pruebas.  
**Tipo:** revisión estática del ZIP y correcciones aplicadas. No equivale a certificación de seguridad ni a pruebas integrales en ejecución.

## Resumen ejecutivo

Se identificaron y corrigieron vulnerabilidades y errores concretos en el puente CRUD, configuración CORS, autorización de interfaz, credenciales de demostración y configuración del puerto ESB. Se preservó la arquitectura de microservicios existente.

## Correcciones aplicadas

| Archivo | Hallazgo | Corrección |
|---|---|---|
| `services/02-auth/app.py` | `/api/db/*` no exigía autenticación | Ahora exige `Authorization: Bearer <JWT>`, valida firma/expiración y limita escritura a rol `ADMIN`. Las tablas `usuarios`, `roles`, `permisos`, `roles_permisos` y `sesiones` quedan restringidas a `ADMIN`. |
| `services/02-auth/app.py` | CORS wildcard | Se sustituyó por lista `CORS_ALLOWED_ORIGINS`, con orígenes locales de desarrollo como valor predeterminado. |
| `services/02-auth/db_bridge.py` | INSERT/UPDATE podían construir SQL inválido con objetos vacíos o sin columnas permitidas | Se agregaron validaciones y errores controlados antes de ejecutar SQL. |
| `frontend/usuario/js/database-manager.js` | Las peticiones CRUD no enviaban JWT | Ahora envían el token almacenado y no convierten respuestas 401/403 en escrituras locales silenciosas. |
| `services/06-venta-node/server.js` | CORS abierto a cualquier origen | Se configuró una allowlist mediante `CORS_ALLOWED_ORIGINS`. |
| `services/07-citas/src/config/Rutas.php` | CORS permitía cualquier origen | Se agregó allowlist, respuesta `Vary: Origin` y rechazo de preflight de orígenes no autorizados. |
| `frontend/usuario/js/roles.js` | El rol por defecto era `ADMIN` y se podía cambiar desde un selector local | El rol predeterminado/fallback ahora es `CLIENTE`; se quitó el selector editable y el rol se muestra como dato de sesión. |
| `frontend/usuario/index.html` | Si fallaba el login, el frontend iniciaba sesión offline asignando un rol desde localStorage | Se eliminó el bypass offline: sin autenticación del backend no se abre el dashboard. |
| `database/seed-data.sql` | Los hashes BCrypt de las cuentas `admin@clinica.com` y `admin.demo@vetcare.com` no correspondían a las contraseñas declaradas/documentadas | Se reemplazaron por hashes BCrypt válidos para `admin123` y `Admin2026!`, respectivamente. |
| `config/puertos.json`, `config/servicios.json` | El ESB figuraba como 8280, mientras WSO2/contratos/manuales usan 8290 | Se unificó la configuración del ESB en 8290. |
| `docker-compose.yml` y scripts | El frontend, Adminer y Mascotas tenían puertos sin normalizar o inconsistentes | Se asignó Frontend `8085:80`, Adminer `8081:8080` y Mascotas `8004:8081`; el puerto interno de Mascotas permanece en 8081. |

## Mapa de puertos revalidado

| Capa | Servicio | Puerto host | Puerto contenedor |
|---|---|---:|---:|
| Interfaz | Frontend usuario | 8085 | 80 |
| Administración | Adminer | 8081 | 8080 |
| Datos | MySQL | 3307 | 3306 |
| Mensajería | ActiveMQ consola / OpenWire / STOMP | 8161 / 61616 / 61613 | 8161 / 61616 / 61613 |
| Microservicios | Registro / Auth / Propietarios / Mascotas / Personal / Ventas / Citas / Farmacia / Pagos / Notificaciones | 8080 / 5000 / 8003 / 8004 / 8005 / 3000 / 8007 / 8008 / 8009 / 8010 | Puertos internos respectivos |
| Integración | SOAP Adapter | 8099 | 8099 |
| Integración | WSO2 MI HTTP / HTTPS | 8290 / 8253 | 8290 / 8253 |
| Externos simulados | PseudoRENIEC / PseudoSUNAT | 9001 / 9002 | 9001 / 9002 |

## Importante para bases de datos ya creadas

`database/seed-data.sql` usa `INSERT IGNORE`; por eso, corregir el archivo no actualiza usuarios que ya existen en MySQL. Para reparar únicamente las dos cuentas administrativas en una base ya inicializada, ejecutar manualmente en `clinica_auth`:

```sql
USE clinica_auth;
UPDATE usuarios
SET password_hash = '$2y$12$5KTUAR.DbMIAIWQAT4J/9.PclmGQYIJUSTT1QFqCNbUOVcdK2UBLS'
WHERE email = 'admin@clinica.com';

UPDATE usuarios
SET password_hash = '$2y$12$myPDFYNOYKmTt4eDRLdY2OH6oO6.pVul9ANetgprOH5k8S9DAVAB.'
WHERE email = 'admin.demo@vetcare.com';
```

Las contraseñas demo son conocidas y solo deben usarse en desarrollo. Cambiarlas antes de cualquier despliegue real.

## Hallazgos pendientes de corrección

1. **Autorización en microservicios:** la revisión de código no encontró validación JWT común en varios endpoints directos de propietarios, citas, ventas, farmacia y notificaciones. El puente CRUD ya está protegido, pero eso no protege automáticamente las rutas directas de cada servicio. Se requiere diseñar autenticación servicio-a-servicio y autorización por operación sin bloquear las llamadas legítimas del adaptador SOAP/WSO2.
2. **Credenciales estáticas:** `database/DB_users.sql` contiene contraseñas de cuentas de servicio; `docker-compose.yml` tiene fallback de root MySQL `root` y ActiveMQ `admin/admin`; `application.properties` y el listener PHP también contienen fallback `admin`. Deben sustituirse por secretos únicos suministrados desde entorno/secret manager antes de producción.
3. **JWT logout:** `/logout` solo cierra la sesión en el cliente; el token sigue válido hasta expirar (30 minutos). Falta revocación persistente usando la tabla `sesiones` o una estrategia equivalente.
4. **Intentos fallidos:** `intentos_fallidos` se reinicia al iniciar sesión correctamente, pero el flujo no incrementa el contador ante credenciales incorrectas ni aplica bloqueo/rate limit.
5. **CORS en despliegue:** establecer `CORS_ALLOWED_ORIGINS` con el dominio real del frontend. No usar los orígenes localhost en producción.
6. **Clave primaria compuesta:** `roles_permisos` tiene clave primaria compuesta (`id_rol`, `id_permiso`), pero el catálogo del puente CRUD la modela como si tuviera una única PK (`id_rol`). Las operaciones de escritura sobre esa tabla requieren tratamiento específico.
7. **Pruebas automatizadas:** `services/06-venta-node/package.json` declara un test que solo imprime que no hay pruebas. Hace falta crear pruebas reales de rutas, validaciones, acceso y persistencia.
8. **Cuentas demo expuestas:** las credenciales de demostración aparecen en `README.md`, `MANUAL_INICIO.md` y la página de login. No publicar esas cuentas ni reutilizarlas en producción.

## Verificaciones ejecutadas

| Verificación | Resultado |
|---|---:|
| Compilación sintáctica Python (`ast`) | 20 archivos, 0 errores |
| Parseo JSON | 15 archivos, 0 errores |
| Parseo XML/WSDL/XSD/BPMN/BPEL | 103 archivos, 0 errores |
| PHP Lint | Todos los archivos PHP revisados sin errores de sintaxis |
| `node --check` | Archivos JavaScript revisados sin errores de sintaxis |
| Verificación BCrypt de cuentas semilla | 5/5 hashes verificados después de la corrección |

## Limitaciones del entorno de auditoría

No fue posible ejecutar pruebas integrales porque el entorno de revisión no dispone de Docker ni Maven; Node instalado es 22.16.0 mientras el microservicio de ventas declara Node >=24.11.0; y las dependencias Python de Flask no están instaladas. Por tanto, no se afirma que los servicios arranquen ni que las integraciones MySQL/WSO2/ActiveMQ funcionen en runtime.

## Recomendación de despliegue

No publicar todavía en producción. Primero cerrar los hallazgos pendientes 1–4, rotar todas las credenciales demo/servicio, definir secretos y dominios permitidos, y ejecutar pruebas de integración con Docker, MySQL, WSO2 MI y todos los microservicios.
