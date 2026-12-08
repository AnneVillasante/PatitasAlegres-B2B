# RegistroService

Endpoint SOAP: `http://localhost:8290/services/RegistroProxy`

Operaciones: registrarUsuario

`registrarUsuario` requiere `username`, `email` y `password`. El DNI y los datos
personales se completan después del primer inicio de sesión.
El microservicio valida que el DNI esté ACTIVO consultando `ReniecProxy` antes
de guardar la cuenta; si RENIEC no responde, no crea el usuario.

El backend se alcanza mediante el adaptador local SOAP de puerto 8099.
