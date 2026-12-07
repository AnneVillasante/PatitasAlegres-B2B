-- Apply once to databases initialized before the SUNAT CDR fields were added
-- to database/database.sql. Do not run after recreating the databases from
-- the updated schema because these columns will already exist.
ALTER TABLE clinica_accesorios.ventas_accesorios
  ADD COLUMN documento_comprobante VARCHAR(11),
  ADD COLUMN nombre_comprobante VARCHAR(150),
  ADD COLUMN tipo_comprobante ENUM('BOLETA','FACTURA'),
  ADD COLUMN comprobante_sunat VARCHAR(30),
  ADD COLUMN hash_cdr VARCHAR(128),
  ADD COLUMN subtotal DECIMAL(10,2),
  ADD COLUMN igv DECIMAL(10,2),
  ADD COLUMN estado_comprobante VARCHAR(20) DEFAULT 'NO_EMITIDO',
  ADD COLUMN mensaje_comprobante VARCHAR(500);

ALTER TABLE clinica_farmacia.ventas_farmacia
  ADD COLUMN documento_comprobante VARCHAR(11),
  ADD COLUMN nombre_comprobante VARCHAR(150),
  ADD COLUMN tipo_comprobante ENUM('BOLETA','FACTURA'),
  ADD COLUMN comprobante_sunat VARCHAR(30),
  ADD COLUMN hash_cdr VARCHAR(128),
  ADD COLUMN subtotal DECIMAL(10,2),
  ADD COLUMN igv DECIMAL(10,2),
  ADD COLUMN estado_comprobante VARCHAR(20) DEFAULT 'NO_EMITIDO',
  ADD COLUMN mensaje_comprobante VARCHAR(500);
