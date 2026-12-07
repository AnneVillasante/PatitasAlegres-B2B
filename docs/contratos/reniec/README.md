# ReniecService

Endpoint SOAP: `http://localhost:8290/services/ReniecProxy`

Operaciones: consultarDni

`consultarDni` recibe un DNI de 8 dígitos y devuelve `codigoRespuesta`,
`encontrado`, nombres, apellidos, dirección, ubigeo, estado civil y estado
registral. Las respuestas y el padrón son simulados, no provienen de RENIEC
oficial.

El backend se alcanza mediante el adaptador local SOAP de puerto 8099.

El proveedor REST también permite consultar con `POST /api/reniec/consultar`
y administrar el padrón con `GET`/`POST /api/reniec/ciudadanos`. Los registros
agregados desde el portal se guardan en `external/PseudoReniec/data/ciudadanos.json`,
un archivo local ignorado por Git.
