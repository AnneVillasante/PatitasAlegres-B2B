# SunatService

Endpoint SOAP: `http://localhost:8290/services/SunatProxy`

Operaciones SOAP (namespace `http://clinica.com/sunat`):

- `consultarRuc`: request `ruc`; conserva su respuesta documentada en el XSD.
- `EmitirComprobante`: request `tipo`, `total`, `dni?`, `clienteNombre?`,
  `codigoVenta?`. `codigoVenta` admite de 1 a 128 caracteres y es clave
  idempotente opcional. Al repetirla con los mismos datos, se devuelve el CDR
  persistido sin asignar un nuevo correlativo; con datos distintos retorna
  HTTP 409 y SOAP Fault.
- `consultarComprobante`: request `serie` y `numero`; returns `encontrado` y,
  si existe, los datos del comprobante y su CDR. Admite correlativos antiguos
  de seis dígitos y los nuevos de ocho.

La emisión requiere DNI de 8 dígitos para BOLETA, o RUC de 11 dígitos para
FACTURA. El RUC debe estar registrado, ACTIVO y HABIDO en el padrón simulado.
Los comprobantes nuevos usan correlativo de ocho dígitos.

La respuesta satisfactoria de `EmitirComprobante` contiene, en orden,
`aceptado`, `comprobante`, `subtotal`, `igv`, `total`, `hashCdr`,
`codigoVenta?`, `mensaje`. El elemento `codigoVenta` solo aparece si se envió
la clave en la solicitud. El comprobante se considera aceptado únicamente
después de persistir su CDR.

El backend se alcanza mediante el adaptador local SOAP de puerto 8099.
