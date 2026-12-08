USE clinica_auth;

CREATE TABLE IF NOT EXISTS perfiles_usuario (
  id_usuario INT PRIMARY KEY,
  nombre_completo VARCHAR(200) NOT NULL,
  dni CHAR(8) NOT NULL UNIQUE,
  direccion VARCHAR(200) NOT NULL,
  fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE CASCADE
);
