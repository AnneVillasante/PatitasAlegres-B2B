-- ============================================================
-- PROYECTO: Clínica Veterinaria Patitas Alegres
-- ARCHIVO: DB_users.sql
-- DESCRIPCIÓN: Crea usuarios MySQL, uno por servicio
-- ORDEN DE EJECUCIÓN: 2
-- PREREQUISITO: databases.sql
-- ============================================================

-- Servicio 1: Auth
CREATE USER IF NOT EXISTS 'svc_auth'@'%' IDENTIFIED BY 'Auth2026!';
GRANT ALL PRIVILEGES ON clinica_auth.* TO 'svc_auth'@'%';

-- Servicio 2: Dashboard
CREATE USER IF NOT EXISTS 'svc_dashboard'@'%' IDENTIFIED BY 'Dash2026!';
GRANT ALL PRIVILEGES ON clinica_dashboard.* TO 'svc_dashboard'@'%';

-- Servicio 3: Propietarios
CREATE USER IF NOT EXISTS 'svc_propietarios'@'%' IDENTIFIED BY 'Prop2026!';
GRANT ALL PRIVILEGES ON clinica_propietarios.* TO 'svc_propietarios'@'%';

-- Servicio 4: Mascotas
CREATE USER IF NOT EXISTS 'svc_mascotas'@'%' IDENTIFIED BY 'Masc2026!';
GRANT ALL PRIVILEGES ON clinica_mascotas.* TO 'svc_mascotas'@'%';

-- Servicio 5: Veterinarios
CREATE USER IF NOT EXISTS 'svc_veterinarios'@'%' IDENTIFIED BY 'Vet2026!';
GRANT ALL PRIVILEGES ON clinica_veterinarios.* TO 'svc_veterinarios'@'%';

-- Servicio 6: Accesorios
CREATE USER IF NOT EXISTS 'svc_accesorios'@'%' IDENTIFIED BY 'Acc2026!';
GRANT ALL PRIVILEGES ON clinica_accesorios.* TO 'svc_accesorios'@'%';

-- Servicio 7: Citas
CREATE USER IF NOT EXISTS 'svc_citas'@'%' IDENTIFIED BY 'Cit2026!';
GRANT ALL PRIVILEGES ON clinica_citas.* TO 'svc_citas'@'%';

-- Servicio 8: Farmacia
CREATE USER IF NOT EXISTS 'svc_farmacia'@'%' IDENTIFIED BY 'Far2026!';
GRANT ALL PRIVILEGES ON clinica_farmacia.* TO 'svc_farmacia'@'%';

-- Servicio 9: Pagos
CREATE USER IF NOT EXISTS 'svc_pagos'@'%' IDENTIFIED BY 'Pag2026!';
GRANT ALL PRIVILEGES ON clinica_pagos.* TO 'svc_pagos'@'%';

-- Servicio 10: Notificaciones
CREATE USER IF NOT EXISTS 'svc_notificaciones'@'%' IDENTIFIED BY 'Not2026!';
GRANT ALL PRIVILEGES ON clinica_notificaciones.* TO 'svc_notificaciones'@'%';

FLUSH PRIVILEGES;

-- Verificación
SELECT user, host FROM mysql.user WHERE user LIKE 'svc_%';
