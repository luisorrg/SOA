CREATE DATABASE IF NOT EXISTS cocina_economica
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

-- Cambia la contraseña antes de ejecutar. Ejecuta con una cuenta administradora de MySQL.
CREATE USER IF NOT EXISTS 'cocina_api'@'localhost' IDENTIFIED BY 'Remoto2026';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, EXECUTE
  ON cocina_economica.* TO 'cocina_api'@'localhost';
FLUSH PRIVILEGES;
