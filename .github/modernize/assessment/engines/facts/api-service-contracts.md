# API & Service Communication Contracts

The application exposes REST/JSON, XML-over-HTTP, and SOAP endpoints across its domain services, with WSO2 MI and a SOAP adapter bridging SOAP contracts to backend APIs. ActiveMQ topics carry payment, sales, and notification events asynchronously.

## Service Catalog

| Service | Port | Category | Purpose |
|---|---:|---|---|
| 01-registro (`svc-registro`) | 8080 | Business | Client account registration and RENIEC verification. Spring Boot MVC, Data JPA, MySQL. |
| 02-auth (`svc-auth`) | 5000 | Business | Login, JWT validation, and role-aware database bridge. Flask, MySQL. |
| 03-propietarios (`svc-propietarios`) | 8003 → 8000 | Business | Owner registration and maintenance; verifies identity through RENIEC. PHP, PDO/MySQL. |
| 04-mascotas (`svc-mascotas`) | 8004 → 8081 | Business | Pet, species, and breed APIs. Spring Boot MVC, Data JPA, MySQL. |
| 05-personal (`svc-personal`) | 8005 | Business | Veterinarian and availability management. Flask, MySQL. |
| 06-venta-node (`svc-venta`) | 3000 | Business | Accessory catalog and sales; coordinates owner/document checks and SUNAT receipts. Express, MySQL. |
| 07-citas (`svc-citas`) | 8007 → 8000 | Business | Appointment management and owner/veterinarian checks. PHP, PDO/MySQL. |
| 08-farmacia (`svc-farmacia`) | 8008 | Business | Pharmacy inventory and sales; coordinates SUNAT receipts and payment events. Spring Boot MVC, Data JPA, JMS. |
| 09-pagos (`svc-pagos`) | 8009 | Business | Payment creation, confirmation, and failure handling. Spring Boot MVC, Data JPA, JMS. |
| 10-notificaciones (`svc-notificaciones`) | 8010 → 8000 | Business | Notification API and asynchronous sales-event consumer. PHP, PDO/MySQL, STOMP. |
| Notification worker (`svc-notificaciones-worker`) | None | Business | Consumes ActiveMQ sales topics and creates notifications; shares the notification service code. |
| 11-soap-adapter (`soap-adapter`) | 8099 | API Layer | Bridges WSO2 SOAP requests to REST/JSON and XML backend services. Flask. |
| PseudoRENIEC (`pseudo-reniec`) | 9001 | External | Local identity lookup simulator with REST, SOAP, and a persisted citizen registry. Node.js, Express. |
| PseudoSUNAT (`pseudo-sunat`) | 9002 | External | Local taxpayer lookup and electronic receipt simulator. Node.js, Express. |
| Frontend (`clinica-frontend`) | 8085 → 80 | API Layer | Serves the user interface using Nginx; API calls go to backend services. |
| MySQL (`clinica-mysql`) | 3307 → 3306 | Infrastructure | Relational persistence for application services. |
| ActiveMQ (`clinica-activemq`) | 61616, 61613, 8161 | Infrastructure | JMS/STOMP message broker for application events. |
| WSO2 MI (`clinica-wso2mi`) | 8290 | API Layer | Existing, separately managed SOAP proxy/ESB instance; not defined as a Compose service. |

Compose uses Docker DNS names for service-to-service traffic. WSO2 MI must remain attached to the Compose network under the expected `clinica-wso2mi` name; it is reused rather than recreated by this Compose project.

## API Endpoints Inventory

Endpoint groups below aggregate CRUD operations where appropriate. JSON or XML indicates the wire format; detailed operation schemas are in the WSDL/XSD contracts under `docs/contratos/`.

| Service | Method | Path | Request Type | Response Type |
|---|---|---|---|---|
| 01-registro | POST | `/api/registro` | JSON `RegistroRequest` | JSON user result; 201, 400, or 502 |
| 01-registro | GET | `/api/registro`, `/api/registro/estado` | None | JSON service information |
| 02-auth | POST | `/login` | JSON credentials | JSON JWT/session claims; 200, 400, 401, 403, or 500 |
| 02-auth | POST | `/validar-token`, `/logout` | JSON token | JSON token status / local logout result |
| 02-auth | GET | `/test-db` | None | JSON database connectivity information |
| 02-auth | GET, POST | `/api/db/{tabla}` | Bearer JWT; JSON body for POST | JSON records or insert result |
| 02-auth | PUT, DELETE | `/api/db/{tabla}/{id_registro}` | Bearer JWT; JSON body for PUT | JSON update/delete result |
| 03-propietarios | POST | `/propietarios/registrar` | XML owner request | XML owner result; 400, 502, or 500 on error |
| 03-propietarios | POST | `/propietarios/consultar`, `/propietarios/listar`, `/propietarios/actualizar`, `/propietarios/eliminar` | XML request (list accepts empty body) | XML owner/list/status result |
| 04-mascotas | GET | `/api/mascotas`, `/api/mascotas/{id}`, `/api/mascotas/propietario/{idPropietario}`, `/api/mascotas/estado/{estado}` | Path parameters | JSON `Mascota` or list |
| 04-mascotas | POST, PUT, DELETE | `/api/mascotas`, `/api/mascotas/{id}` | JSON `Mascota` body for POST/PUT | JSON `Mascota`; 201 on create, 204 on delete |
| 04-mascotas | GET | `/api/mascotas/estado` | None | Plain-text service status |
| 04-mascotas | GET | `/api/mascotas/especies`, `/api/mascotas/razas`, `/api/mascotas/razas/especie/{idEspecie}` | Optional path parameter | JSON `Especie` or `Raza` list |
| 05-personal | POST | `/veterinarios/registrar`, `/veterinarios/consultar`, `/veterinarios/listar` | XML request | XML veterinarian result/list |
| 05-personal | POST | `/veterinarios/disponibles`, `/veterinarios/especialidades`, `/veterinarios/disponibilidad` | XML request | XML availability/specialty result |
| 06-venta-node | GET | `/`, `/api/salud` | None | JSON service / database status |
| 06-venta-node | GET, POST | `/api/productos`, `/api/productos/categorias` | JSON product body for POST | JSON product/category list or created product |
| 06-venta-node | GET, POST | `/api/ventas`, `/api/ventas/{id}` | JSON sale body for POST | JSON sale, list, or error |
| 06-venta-node | PATCH, POST | `/api/ventas/{id}/pagar`, `/api/ventas/{id}/cancelar`, `/api/ventas/{id}/comprobante` | Path ID; cancellation may include JSON | JSON payment/sale/receipt status |
| 07-citas | POST | `/citas/crear`, `/citas/consultar`, `/citas/listar`, `/citas/cancelar` | XML request | XML appointment result/list; 400, 409, or 500 on error |
| 08-farmacia | GET | `/farmacia/productos`, `/farmacia/ventas/propietario/{idPropietario}`, `/farmacia/ventas/{codigoVenta}` | Path parameter where applicable | XML product/sale result |
| 08-farmacia | POST | `/farmacia/ventas/iniciar` | XML `VentaDTO` | XML sale result; 409 or 500 on error |
| 09-pagos | POST, GET | `/pagos`, `/pagos/{codigo}` | JSON `PagoRequest` for POST | JSON `PagoResponse`; create returns 201 |
| 09-pagos | GET | `/pagos/propietario/{idPropietario}` | Path parameter | JSON `PagoResponse` list |
| 09-pagos | POST | `/pagos/{codigo}/confirmar`, `/pagos/{codigo}/fallar` | Path code; JSON failure reason for fallar | JSON `PagoResponse` |
| 10-notificaciones | POST | `/notificaciones/enviar` | XML notification request | XML notification result |
| 10-notificaciones | GET | `/notificaciones/consultar/{codigo}` | Path code | XML notification result; 404 if missing |
| 11-soap-adapter | GET | `/health` | None | JSON adapter status and backend names |
| 11-soap-adapter | POST | `/soap/{service}` | SOAP/XML operation envelope | SOAP/XML response; JSON 404 for unknown service |
| PseudoRENIEC | GET | `/health`, `/api/reniec/dni`, `/api/reniec/dni/{dni}`, `/api/reniec/ciudadanos`, `/api/reniec/personas` | Optional DNI path | JSON health, directory, or lookup; lookup returns 400/404 when invalid/missing |
| PseudoRENIEC | POST | `/api/reniec/consultar`, `/api/reniec/ciudadanos`, `/api/reniec/personas` | JSON DNI/query or citizen body | JSON identity/creation result; 201 on creation |
| PseudoRENIEC | POST | `/ws/reniec` | SOAP/XML RENIEC request | SOAP/XML identity or fault |
| PseudoSUNAT | GET | `/health`, `/api/sunat/ruc`, `/api/sunat/ruc/{ruc}`, `/api/sunat/datos` | Optional RUC path | JSON health, taxpayer list/lookup, or portal data |
| PseudoSUNAT | POST | `/api/sunat/ruc`, `/api/sunat/comprobante`, `/api/sunat/comprobantes` | JSON taxpayer or receipt request | JSON taxpayer/receipt result; 201 on creation |
| PseudoSUNAT | GET | `/api/sunat/comprobantes`, `/api/sunat/comprobantes/{serie}/{numero}` | Optional query or path parameters | JSON receipt list/lookup; 400/404 on invalid/missing receipt |
| PseudoSUNAT | POST | `/ws/sunat` | SOAP/XML RUC, receipt issue, or receipt lookup request | SOAP/XML response or fault |
| WSO2 MI | POST | `/services/{Auth,Registro,Propietarios,Mascotas,Veterinarios,Venta,Citas,Farmacia,Notificaciones,Reniec,Sunat}Proxy` | SOAP/XML defined by each WSDL | SOAP/XML; proxy fault sequence reports backend failures |

The SOAP adapter maps operations to backend routes, including auth, registration, pets, sales, pharmacy, owners, veterinarians, appointments, notifications, and RENIEC/SUNAT. The canonical service contracts are the WSDL/XSD files in `docs/contratos/`; proxy services publish their WSDLs through WSO2.

## Management & Observability Endpoints

| Service | Endpoint | Custom Metrics |
|---|---|---|
| 01-registro | `GET /api/registro/estado` | None found |
| 02-auth | `GET /test-db` (database diagnostic) | None found |
| 04-mascotas | `GET /api/mascotas/estado` | None found |
| 06-venta-node | `GET /api/salud` (checks MySQL) | None found |
| 11-soap-adapter | `GET /health` | None found |
| PseudoRENIEC | `GET /health` | Returns simulated registry record count, not a metrics endpoint |
| PseudoSUNAT | `GET /health` | Returns simulated registry record count, not a metrics endpoint |
| Other services | No dedicated health, actuator, or metrics endpoint identified | None found |

No Spring Actuator, Prometheus exporter, or custom metric registrations were found.

## DTOs & Contracts

- Gateway/adapter-level mapping is operation-oriented: the SOAP adapter parses envelopes, maps them to REST/JSON or XML backend calls, and wraps backend results in the corresponding SOAP response. No separate shared aggregation DTO layer was identified.
- Java request/response types include immutable records `RegistroController.RegistroRequest`, `PagoRequest`, `PagoFalloRequest`, and `PagoResponse`. `VentaDTO` and its nested `ItemDTO` are mutable XML request models.
- Java service-level response models include `Mascota`, `Especie`, `Raza`, pharmacy `Venta`/`Producto`, and payment `PagoResponse`. PHP services use `Propietario`, `Cita`, and `Notificacion` models and XML builders/parsers for wire contracts.
- The accessory sales service composes an owner lookup with identity/taxpayer verification before it stores a sale. This is service-level orchestration rather than a separately typed gateway DTO.
- JSON APIs use framework JSON serializers (Flask/Express/Spring Jackson). SOAP and PHP/Flask XML APIs use XML builders/parsers; pharmacy additionally uses Jackson XML.
- WSDL/XSD contracts are present under `docs/contratos/{auth,registro,propietarios,mascotas,personal,venta,citas,farmacia,pagos,notificaciones,reniec,sunat}`. No OpenAPI, GraphQL, or protobuf schema was identified.

## Communication Patterns

- **Synchronous REST/XML/SOAP:** Browser-facing service APIs use HTTP. WSO2 exposes SOAP proxies and routes to the SOAP adapter; the adapter translates backend calls to JSON or XML. Registration and owner creation call the RENIEC proxy. Appointments synchronously verify owner and veterinarian information through ESB proxies. Accessory sales synchronously consult the owner service and RENIEC/SUNAT as applicable.
- **Receipt and sales flow:** Pharmacy publishes sales events and, after payment confirmation, calls `SunatProxy` synchronously to issue a receipt. The accessory sales service calls `SunatProxy` after payment and stores the accepted receipt details. If SUNAT fails, the sale remains recorded with its receipt status pending rather than fabricating acceptance.
- **Asynchronous messaging:** ActiveMQ carries pharmacy sale events (`VentaIniciada`, `VentaCompletada`, `VentaCancelada`) and payment outcomes. Pharmacy listens to `PagoConfirmado` and `PagoFallido`; the notification worker subscribes to completed/cancelled sales and creates notifications. Notification API also supports synchronous send and lookup.
- **Gateway composition:** WSO2 provides SOAP routing; the adapter maps operations but does not implement a general REST aggregation gateway. The sales service performs limited composition (owner lookup plus identity/tax checks); it returns errors when required downstream services fail. Appointment notification is best-effort and logged if the ESB call fails.
- **Resilience:** No circuit-breaker or retry framework/configuration was found. Explicit timeouts include adapter backend calls (20 seconds), Node sales owner lookup (5 seconds) and ESB calls (10 seconds), Java RENIEC connect/request (4/8 seconds), and PHP ESB clients (typically 30 seconds; configurable for appointments). Failures generally become HTTP/XML errors or leave receipt state pending.
- **Discovery and startup:** Compose service names provide Docker DNS; backend URLs are configured to those names. MySQL-dependent services wait for MySQL health, and messaging services wait for ActiveMQ to start. WSO2 is externally managed and must be available on the shared Docker network.
- **Security posture:** The auth service issues 30-minute HS256 JWTs and requires Bearer tokens for `/api/db/*`; sensitive tables and write operations are restricted to `ADMIN`. No API-level authentication/authorization middleware was identified on the other listed services. Compose service traffic and configured ESB calls use HTTP; TLS is not configured for those application calls. CORS restrictions are present on several services but are not authentication.

## Service Technology Matrix

| Service | Web | Data Access | Discovery | Gateway | Health | Cache | Metrics |
|---|---|---|---|---|---|---|---|
| 01-registro | Spring MVC | Spring Data JPA / MySQL | Docker DNS | No | Custom status route | No | No |
| 02-auth | Flask | MySQL connector | Docker DNS | No | DB diagnostic route | No | No |
| 03-propietarios | PHP custom router | PDO / MySQL | Docker DNS | No | No dedicated endpoint found | No | No |
| 04-mascotas | Spring MVC | Spring Data JPA / MySQL | Docker DNS | No | Custom status route | No | No |
| 05-personal | Flask | MySQL connector | Docker DNS | No | No dedicated endpoint found | No | No |
| 06-venta-node | Express | mysql2 / MySQL | Docker DNS | No | Custom DB status route | No | No |
| 07-citas | PHP custom router | PDO / MySQL | Docker DNS | No | No dedicated endpoint found | No | No |
| 08-farmacia | Spring MVC | Spring Data JPA / MySQL | Docker DNS | No | No dedicated endpoint found | No | No |
| 09-pagos | Spring MVC | Spring Data JPA / MySQL | Docker DNS | No | No dedicated endpoint found | No | No |
| 10-notificaciones | PHP custom router | PDO / MySQL | Docker DNS | No | No dedicated endpoint found | No | No |
| Notification worker | CLI consumer | Notification service / MySQL | Docker DNS | No | Process status only | No | No |
| 11-soap-adapter | Flask | None | Docker DNS | SOAP-to-backend bridge | `/health` | No | No |
| PseudoRENIEC | Express | JSON file + memory | Docker DNS | No | `/health` | In-memory directory | No |
| PseudoSUNAT | Express | JSON file + memory | Docker DNS | No | `/health` | In-memory directory | No |
| Frontend | Nginx static | None | Browser-configured endpoints | No | Nginx default behavior | Browser cache only | No |
| MySQL | Database server | MySQL | Docker DNS | No | Compose health check | Database buffer pool | No |
| ActiveMQ | Message broker | Broker storage | Docker DNS | No | No app endpoint identified | Broker-managed | No |
| WSO2 MI | SOAP proxy | Registry/configuration | Docker network name | SOAP gateway/ESB | WSDL/proxy availability | No application cache found | No |

## Service Communication Sequence

<!-- mermaid-checked: every participant uses `participant Id as "Label"`, no \n in aliases/messages/notes, every alt/opt/loop closed by end, no `:` inside any alias -->
```mermaid
sequenceDiagram
    participant Client as "Client"
    participant Frontend as "Frontend"
    participant RegistroAPI as "Registration Service"
    participant WSO2 as "WSO2 MI"
    participant SOAPBridge as "SOAP Adapter"
    participant PseudoReniec as "PseudoRENIEC"
    participant MySQL as "MySQL"

    Client->>Frontend: Submit registration form
    Frontend->>RegistroAPI: POST /api/registro with RegistroRequest
    RegistroAPI->>WSO2: SOAP consultarDniRequest
    WSO2->>SOAPBridge: POST /soap/reniec
    SOAPBridge->>PseudoReniec: POST /ws/reniec with SOAP envelope
    alt DNI found
        PseudoReniec-->>SOAPBridge: SOAP identity response
        SOAPBridge-->>WSO2: SOAP consultarDniResponse
        WSO2-->>RegistroAPI: Identity verified
        RegistroAPI->>MySQL: Persist registered user
        MySQL-->>RegistroAPI: User created
        RegistroAPI-->>Frontend: 201 registration response
        Frontend-->>Client: Show registration success
    else DNI missing or backend unavailable
        PseudoReniec-->>SOAPBridge: Not found response or SOAP fault
        SOAPBridge-->>WSO2: Error status and SOAP fault
        WSO2-->>RegistroAPI: Proxy error response
        RegistroAPI-->>Frontend: 400 or 502 error
        Frontend-->>Client: Show registration error
    end
```
