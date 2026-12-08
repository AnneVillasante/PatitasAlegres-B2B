    # Clinica Veterinaria Patitas Alegre

    Plataforma SOA de gestion veterinaria compuesta por servicios Java, Python,
    PHP y Node.js, schemas MySQL independientes, contratos XML y proxies WSO2.

    ## Arquitectura

    El frontend consume los servicios mediante el ESB cuando este esta disponible.
    Cada servicio mantiene su propio schema MySQL y usuario de base de datos.
    Los contratos WSDL/XSD se encuentran en [docs/contratos](docs/contratos).

    ## Servicios locales

    | Servicio | Tecnologia | Puerto | Base de datos |
    |---|---|---:|---|
    | Registro | Spring Boot | 8080 | `clinica_auth` |
    | Auth | Flask | 5000 | `clinica_auth` |
    | Propietarios | PHP | 8003 | `clinica_propietarios` |
    | Mascotas | Spring Boot | 8004 | `clinica_mascotas` |
    | Personal | Flask | 8005 | `clinica_veterinarios` |
    | Venta | Node.js | 3000 | `clinica_accesorios` |
    | Citas | PHP | 8007 | `clinica_citas` |
    | Farmacia | Spring Boot | 8008 | `clinica_farmacia` |
    | Notificaciones | PHP | 8010 | `clinica_notificaciones` |
    | PseudoRENIEC | Node.js | 9001 | padrón simulado |
    | PseudoSUNAT | Node.js | 9002 | comprobantes simulados |

    El ESB usa `http://localhost:8290/services`. PseudoRENIEC y PseudoSUNAT son
    proveedores externos simulados independientes en los puertos 9001 y 9002.

    ### Cuentas demo

    | Rol | Usuario | Contraseña |
    |---|---|---|
    | ADMIN | `admin.demo@vetcare.com` | `Admin2026!` |
    | MEDICO | `medico.demo@vetcare.com` | `Medico2026!` |
    | RECEPCIONISTA | `recepcion.demo@vetcare.com` | `Recepcion2026!` |
    | CLIENTE | `cliente.demo@vetcare.com` | `Cliente2026!` |

    ## Inicio rapido

    Desde la raíz del proyecto:

    ```powershell
    Set-Location C:\PatitasAlegres-B2B-auditado\PatitasAlegres-B2B-main
    powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1
    ```

    El inicio rápido levanta MySQL/ActiveMQ si están disponibles, los microservicios,
    el adaptador SOAP y PseudoRENIEC/PseudoSUNAT, despliega los proxies si WSO2 MI
    ya está activo y ejecuta el diagnóstico final. No termina procesos existentes.
    Opciones útiles:

    ```powershell
    .\scripts\start-all.ps1 -SkipJava
    .\scripts\start-all.ps1 -SkipDocker -SkipSmoke
    .\scripts\start-all.ps1 -SkipExternal
    ```

    El inicio rápido también ejecuta la siembra demo si MySQL está disponible en
    `3307`. Puedes repetirla manualmente con:

    ```powershell
    powershell -ExecutionPolicy Bypass -File .\scripts\seed-demo.ps1
    ```

    Configuración manual alternativa:

    1. Copia `config/.env example` a `.env` y reemplaza los valores de secreto.
    2. Con MySQL local, ejecuta en orden:

    ```powershell
    mysql -u root -p < database/database.sql
    mysql -u root -p < database/DB_users.sql
    mysql -u root -p < database/seed-data.sql
    ```

    3. Para levantar el ecosistema en Docker, copia el `.env.example` de cada
    microservicio que lo incluya a `.env` y configura las credenciales requeridas
    (las de base de datos deben coincidir con `database/DB_users.sql`). Compose
    inicializa las bases de datos solo cuando el volumen MySQL está vacío; no
    ejecutes antes los SQL manuales de la alternativa local.

    El contenedor WSO2 MI existente debe seguir conectado a la red Compose
    `patitasalegres-b2b-main_clinica-net`. Levanta los servicios y el frontend:

    ```powershell
    docker compose up --build -d
    docker compose ps
    ```

    La interfaz queda disponible en `http://localhost:8085`; Adminer en
    `http://localhost:8081` y Mascotas en `http://localhost:8004` (puerto interno
    8081). No uses `docker compose down -v` si deseas
    conservar los datos de MySQL.

    El registro inicial solo solicita nombre de usuario, correo y contraseña.
    En el primer inicio de sesión, las cuentas no administrativas deben completar
    nombre completo, DNI y dirección; la verificación del DNI se realiza entonces.
    ADMIN omite este paso. El alta de una mascota durante el proceso es opcional.
    En volúmenes MySQL existentes, aplica una vez la migración
    `database/migrations/2026-07-14_perfiles-usuario.sql` antes de iniciar sesión.

    Para la alternativa local, levanta los microservicios siguiendo
    [MANUAL_INICIO.md](MANUAL_INICIO.md). Ejecuta la verificacion:

    ```powershell
    powershell -ExecutionPolicy Bypass -File .\scripts\check-status.ps1
    powershell -ExecutionPolicy Bypass -File .\scripts\phase1-smoke.ps1
    ```

    ## Contratos

    Cada carpeta de [docs/contratos](docs/contratos) contiene un XSD y un WSDL:
    registro, auth, propietarios, mascotas, personal, venta, citas, farmacia,
    pagos y notificaciones. Los WSDL apuntan a los proxies del ESB en
    `localhost:8290/services`.


    ## Instalación SOA / SOAP

    Consulta [MANUAL_INSTALACION_SOAP.md](MANUAL_INSTALACION_SOAP.md) para preparar los .env, instalar dependencias, arrancar servicios, desplegar WSDL/proxies en WSO2 MI 4.7.0 y probar SOAP.
