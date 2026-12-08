# 🐾 Manual de Instalación, Configuración y Despliegue de Servicios
## Sistema de Gestión Veterinaria — Patitas Alegre (VetCare)

Este documento detalla el procedimiento paso a paso para configurar la base de datos MySQL, instalar dependencias, levantar cada uno de los microservicios y acceder a las interfaces de usuario.

---

## Inicio rápido

Desde la raíz del proyecto, el comando recomendado es:

```powershell
Set-Location C:\PatitasAlegres-B2B-auditado\PatitasAlegres-B2B-main
powershell -ExecutionPolicy Bypass -File .\INICIAR-SISTEMA.ps1
```

Este flujo inicia la infraestructura Docker disponible, los microservicios,
el adaptador SOAP, PseudoRENIEC en `9001` y PseudoSUNAT en `9002`. Si WSO2 MI
está activo en `8290`, también despliega sus proxies y al final ejecuta la
comprobación general. No detiene procesos que ya estén escuchando en los puertos.
Cuando MySQL esté disponible en `3307`, también crea las cuentas demo y los
datos básicos de propietario, mascota, veterinario y cita.

### Puertos publicados por Docker Compose

| Servicio | Puerto host | Puerto del contenedor |
|---|---:|---:|
| MySQL | `3307` | `3306` |
| Adminer | `8081` | `8080` |
| Mascotas API | `8004` | `8081` |
| Frontend | `8085` | `80` |

| Infraestructura | Puerto host | Puerto contenedor |
|---|---:|---:|
| ActiveMQ consola | `8161` | `8161` |
| ActiveMQ OpenWire | `61616` | `61616` |
| ActiveMQ STOMP | `61613` | `61613` |
| WSO2 MI HTTP | `8290` | `8290` |
| WSO2 MI HTTPS | `8253` | `8253` |

Adminer usa MySQL como servidor predeterminado. El servicio Mascotas mantiene
su puerto interno `8081`; su endpoint público es `http://localhost:8004`.
Apache ODE/BPM, si se ejecuta por separado, queda reservado en `8082`.

Opciones:

```powershell
# Omite los servicios Java para ahorrar memoria
powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1 -SkipJava

# Omite Docker y la prueba final
powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1 -SkipDocker -SkipSmoke

# Levanta la plataforma sin los simuladores externos
powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1 -SkipExternal
```

Para repetir únicamente la siembra demo:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\seed-demo.ps1
```

Los padrones externos contienen 50 registros:

- RENIEC: `http://127.0.0.1:9001/api/reniec/dni`
- SUNAT: `http://127.0.0.1:9002/api/sunat/ruc`

Cuentas demo disponibles en el formulario o en el acceso rápido:

| Rol | Usuario | Contraseña |
|---|---|---|
| ADMIN | `admin.demo@vetcare.com` | `Admin2026!` |
| MEDICO | `medico.demo@vetcare.com` | `Medico2026!` |
| RECEPCIONISTA | `recepcion.demo@vetcare.com` | `Recepcion2026!` |
| CLIENTE | `cliente.demo@vetcare.com` | `Cliente2026!` |

---

## 📋 1. Requisitos Previos

Asegúrate de contar con las siguientes herramientas instaladas en tu sistema:

| Herramienta | Versión Actual del Entorno | Verificación en Terminal |
| :--- | :--- | :--- |
| **MySQL Server** | 8.0 o superior | `mysql --version` |
| **Java JDK** | 25 (LTS) | `java -version` |
| **Maven** | 3.8+ (o usar `./mvnw`) | `mvn -version` |
| **Python** | 3.14 | `python --version` |
| **PHP** | 8.5 | `php -v` |
| **Composer** | 2.x | `composer -V` |
| **Node.js & npm** | Node 24.11 / npm 11+ | `node -v` y `npm -v` |

---

## 🗄️ 2. Configuración de la Base de Datos MySQL

El proyecto cuenta con scripts en la carpeta [`database/`](file:///c:/PatitasAlegre/database) que deben ejecutarse en el siguiente orden estricto:

### Paso 2.1: Iniciar el servicio de MySQL
Verifica que el servicio esté corriendo en el puerto por defecto `3306`:
```powershell
Get-Service -Name MySQL* | Start-Service
```

### Paso 2.2: Ejecutar los scripts SQL
Abre una terminal en la carpeta raíz del proyecto (`C:\PatitasAlegre`) y ejecuta con tu usuario `root` de MySQL:

```powershell
cd database

# 1. Crear todas las bases de datos y tablas de la clínica
mysql -u root -p < database.sql

# 2. Crear los usuarios y permisos por servicio (svc_auth, svc_citas, etc.)
mysql -u root -p < DB_users.sql

# 3. Insertar datos semilla (especialidades, razas, catálogos iniciales)
mysql -u root -p < seed-data.sql
```

> **Nota de credenciales:** Cada microservicio tiene asignado un usuario MySQL con permisos únicamente sobre su schema (ejemplo: `svc_citas` con clave `Cit2026!` sobre `clinica_citas`).

### Registro y primer inicio de sesión

Crear una cuenta solo requiere nombre de usuario, correo y contraseña. Al iniciar
sesión por primera vez, cualquier cuenta que no sea `ADMIN` debe completar el
nombre completo, DNI y dirección; el sistema valida el DNI en el padrón simulado.
El registro de una mascota en esa pantalla es opcional. `ADMIN` no requiere DNI
ni completar el perfil.

En una instalación existente cuyo volumen MySQL ya fue inicializado, aplica la
migración de perfiles antes de iniciar sesión:

```powershell
Get-Content -Raw .\database\migrations\2026-07-14_perfiles-usuario.sql |
    docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'
```

En instalaciones nuevas, la tabla queda creada por `database/database.sql`.

---

## ⚙️ 3. Configuración de Variables de Entorno (`.env`)

Revisa o copia los archivos `.env.example` en cada carpeta de servicio donde existan:

1. **`services/02-auth/.env`**:
   ```env
   DB_HOST=localhost
   DB_USER=svc_auth
   DB_PASSWORD=Auth2026!
   DB_NAME=clinica_auth
   JWT_SECRET=super_secreto_vetcare_jwt_2026
   ```
2. **`services/03-propietarios/.env`**:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=svc_propietarios
   DB_PASS=Prop2026!
   DB_NAME=clinica_propietarios
   ```
3. **`services/05-personal/.env`**:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=svc_veterinarios
   DB_PASSWORD=Vet2026!
   DB_NAME=clinica_veterinarios
   APP_PORT=8005
   ```
4. **`services/06-venta-node/.env`**:
   ```env
   PORT=3000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=svc_accesorios
   DB_PASSWORD=Acc2026!
   DB_NAME=clinica_accesorios
   ```
5. **`services/07-citas/.env`**:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=svc_citas
   DB_PASS=Cit2026!
   DB_NAME=clinica_citas
   ESB_HABILITADO=false
   ```
6. **`services/10-notificaciones/.env`**:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=svc_notificaciones
   DB_PASS=Not2026!
   DB_NAME=clinica_notificaciones
   ```

---

## 🚀 4. Guía de Ejecución de los Microservicios

Para la **Fase 1 (Pruebas Individuales / Desarrollo)**, cada servicio se ejecuta en su propia ventana de terminal PowerShell.

### 🟢 Servicio 01: Registro de Usuarios (Spring Boot)
- **Puerto:** `8080`
- **Tecnología:** Java 17 + Spring Boot
```powershell
cd services\01-registro
.\mvnw.cmd spring-boot:run
```

---

### 🟢 Servicio 02: Autenticación & JWT (Flask)
- **Puerto:** `5000`
- **Tecnología:** Python 3 + Flask + PyJWT
```powershell
cd services\02-auth
# Si tienes entorno virtual:
.\.venv\Scripts\Activate.ps1
# Instalar dependencias si es la primera vez:
pip install flask flask-cors mysql-connector-python bcrypt pyjwt python-dotenv
# Ejecutar:
python app.py
```

---

### 🟢 Servicio 03: Propietarios (PHP)
- **Puerto:** `8003`
- **Tecnología:** PHP 8 + PDO
```powershell
cd services\03-propietarios
# Instalar dependencias si no está la carpeta vendor:
composer install
# Iniciar servidor embebido PHP:
php -S localhost:8003 -t public
```

---

### 🟢 Servicio 04: Mascotas (Spring Boot)
- **Puerto:** `8004`
- **Tecnología:** Java 17 + Spring Boot
```powershell
cd services\04-mascotas
.\mvnw.cmd spring-boot:run -Dspring-boot.run.arguments=--server.port=8004
```

---

### 🟢 Servicio 05: Personal Veterinario (Flask)
- **Puerto:** `8005`
- **Tecnología:** Python 3 + Flask + XML
```powershell
cd services\05-personal
pip install -r requirements.txt
python app.py
```

---

### 🟢 Servicio 06: Ventas & Pet Shop (Node.js)
- **Puerto:** `3000`
- **Tecnología:** Node.js + Express + MySQL2
```powershell
cd services\06-venta-node
npm install
node server.js
```

---

### 🟢 Servicio 07: Citas Médicas (PHP)
- **Puerto:** `8007`
- **Tecnología:** PHP 8 + PDO
```powershell
cd services\07-citas
composer install
php -S localhost:8007 -t public
```

---

### 🟢 Servicio 08: Farmacia (Spring Boot)
- **Puerto:** `8008`
- **Tecnología:** Java 17 + Spring Boot + Jackson XML
```powershell
cd services\08-farmacia
mvn clean spring-boot:run
```

---

### 🟢 Servicio 10: Notificaciones (PHP)
- **Puerto:** `8010`
- **Tecnología:** PHP 8 + PHPMailer
```powershell
cd services\10-notificaciones
composer install
php -S localhost:8010 -t public
```

---

## 🧪 5. Comprobación Automática de Servicios (Smoke Test)

Una vez que tengas los servicios levantados, ejecuta el script de verificación automatizada:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\phase1-smoke.ps1
```

El script validará la conectividad en los puertos y respuestas XML esperadas:
- `03-propietarios`: **OK (200)**
- `05-personal`: **OK (200)**
- `07-citas`: **OK (200)**
- `08-farmacia`: **OK (200)**
- `10-notificaciones`: **OK (200)**

---

## 💻 6. Acceso al Frontend y Dashboard

Las interfaces de usuario se encuentran en [`frontend/usuario/`](file:///c:/PatitasAlegre/frontend/usuario/):

| Módulo / Interfaz | Archivo | Descripción |
| :--- | :--- | :--- |
| **Inicio & Login** | `index.html` | Pantalla de bienvenida, inicio de sesión y registro |
| **Dashboard Central** | `dashboard.html` | Monitor en vivo de microservicios y accesos rápidos |
| **Propietarios** | `propietarios.html` | Búsqueda y gestión de dueños (puerto 8003) |
| **Mascotas** | `mascotas.html` | Expediente clínico, razas y especies (puerto 8004) |
| **Personal Médico** | `veterinarios.html` | Médicos, colegiaturas y disponibilidad (puerto 8005) |
| **Citas Médicas** | `citas.html` | Solicitud y agenda de consultas (puerto 8007) |
| **Farmacia** | `farmacia.html` | Despacho de recetas y medicamentos (puerto 8008) |
| **Tienda** | `tienda.html` | Catálogo de accesorios y carrito de compras (puerto 3000) |
| **Notificaciones** | `notificaciones.html` | Plantillas de aviso por email y rastreo (puerto 8010) |
| **Historia Clínica** | `historial.html` | Consulta de diagnósticos y vacunas |

### Para abrirlas en el navegador:
Simplemente haz doble clic en cualquier archivo `.html` o ejecuta desde PowerShell:
```powershell
Start-Process "frontend\usuario\dashboard.html"
```
