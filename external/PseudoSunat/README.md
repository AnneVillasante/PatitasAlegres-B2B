# PseudoSUNAT

Proveedor local de simulación SUNAT. Escucha en `PORT` (por defecto `9002`).
Los comprobantes se guardan en JSON de forma atómica en
`RECEIPTS_FILE` (por defecto `external/PseudoSunat/data/comprobantes.json`).
El directorio `data` es runtime local; no es una base compartida con servicios
de negocio.

## Contratos existentes

- `POST /ws/sunat`: XML/SOAP usado por `SunatProxy` a través del adaptador
  `services/11-soap-adapter` en `8099`. Acepta el SOAP Envelope del WSDL
  `http://clinica.com/sunat`, con body `EmitirComprobanteRequest` y los campos
  `tipo` (`BOLETA` o `FACTURA`), `total` decimal; `dni` y `clienteNombre` son
  opcionales según el XSD existente. `codigoVenta` es opcional, de 1 a 128
  caracteres, y sirve como clave idempotente persistida. Un reintento con la
  misma clave y datos devuelve el mismo CDR; reutilizarla con datos distintos
  responde HTTP 409 + SOAP Fault. La consulta de padrón conserva
  `consultarRucRequest/ruc`. Los errores de validación son HTTP 400 + SOAP
  Fault; un error de persistencia es HTTP 500 + SOAP Fault. Nunca devuelve
  `aceptado=true` antes de persistir.
- `POST /api/sunat/comprobante`: contrato JSON ya usado por la consola:
  `{ tipo, documentoCliente, cliente, total }`.
- `POST /api/sunat/comprobantes`: forma JSON ya existente:
  `{ tipoComprobante, items: [{ precio, cantidad }], clienteDoc, clienteNombre }`.
- `GET /api/sunat/comprobantes`: lista los comprobantes persistidos. Para
  consultar uno en particular, usa el mismo recurso con
  `?comprobante=B001-000001`; responde `404` si no existe.
- Se mantienen `/api/sunat/ruc`, `/api/sunat/ruc/:ruc`, `/api/sunat/datos`
  y `/health`.

Los dos formatos REST son interfaces ya presentes en el simulador; los
servicios de negocio no deben conectarse directamente al simulador. La ruta de
integración SOAP es la existente `SunatProxy` → adaptador SOAP → PseudoSUNAT.
Si el proveedor no está disponible, el adaptador devuelve error 502 y no emite
una aceptación local ficticia.

## Verificación

```powershell
npm test
node --check server.js
```
