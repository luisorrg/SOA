-- =============================================================================
-- 010_bd03_roles_usuarios_clientes.sql
-- Módulo: S1 · Usuarios, roles y clientes
-- Dueño: BD-03 (Edvaldo Flores)
-- Depende de: nada. Es la PRIMERA migración del esquema unificado.
--
-- Convenciones comunes a TODAS las migraciones (BD-01, BD-02, BD-03):
--   * Llaves primarias y foráneas: INT UNSIGNED (mismo tipo en todos los módulos,
--     requisito de MySQL para que las FK se puedan crear).
--   * Fechas: DATETIME(3); columnas de auditoría `creado_en` / `actualizado_en`.
--   * Banderas: `activo` TINYINT(1).
--   * Estados: ENUM en MAYÚSCULAS.
--   * Nombres de tablas y columnas en snake_case.
--   * ENGINE=InnoDB, utf8mb4 / utf8mb4_0900_ai_ci.
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `roles` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`      VARCHAR(40)  NOT NULL COMMENT 'ADMIN, CAJERO, COCINA, ALMACEN, CONSULTA',
  `descripcion` VARCHAR(180) NULL,
  `activo`      TINYINT(1)   NOT NULL DEFAULT 1,
  `creado_en`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_roles_nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S1 · Roles del sistema. Dueño: BD-03.';

-- Catálogo fijo: se instala con la migración porque el backend depende de él.
INSERT IGNORE INTO `roles` (`id`, `nombre`, `descripcion`) VALUES
  (1, 'ADMIN',    'Propietaria / administración total del sistema'),
  (2, 'CAJERO',   'Captura de pedidos, ventas y pagos'),
  (3, 'COCINA',   'Preparación, recetas y consumos'),
  (4, 'ALMACEN',  'Compras, recepción, lotes y conteos'),
  (5, 'CONSULTA', 'Acceso de solo lectura');

-- -----------------------------------------------------------------------------
-- usuarios: cubre el contrato que usan los tres módulos.
--   BD-01 / BD-02 necesitan: id, nombre, usuario, activo.
--   BD-03 necesita además: rol_id, correo, telefono, password_hash, ultimo_acceso.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `rol_id`         INT UNSIGNED NOT NULL COMMENT 'FK -> roles.id',
  `nombre`         VARCHAR(120) NOT NULL,
  `usuario`        VARCHAR(60)  NOT NULL COMMENT 'Nombre de inicio de sesión',
  `correo`         VARCHAR(160) NOT NULL,
  `telefono`       VARCHAR(25)  NULL,
  `password_hash`  VARCHAR(255) NOT NULL COMMENT 'bcrypt; nunca la contraseña en claro',
  `activo`         TINYINT(1)   NOT NULL DEFAULT 1,
  `ultimo_acceso`  DATETIME(3)  NULL,
  `creado_en`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_usuarios_usuario` (`usuario`),
  UNIQUE KEY `uk_usuarios_correo` (`correo`),
  KEY `idx_usuarios_rol_activo` (`rol_id`, `activo`),
  CONSTRAINT `fk_usuarios_rol` FOREIGN KEY (`rol_id`) REFERENCES `roles` (`id`)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S1 · Usuarios que operan el sistema. Dueño: BD-03. Referenciada por los 3 módulos.';

CREATE TABLE IF NOT EXISTS `clientes` (
  `id`        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`    VARCHAR(120) NOT NULL,
  `correo`    VARCHAR(160) NULL,
  `telefono`  VARCHAR(25)  NULL,
  `rfc`       VARCHAR(13)  NULL,
  `activo`    TINYINT(1)   NOT NULL DEFAULT 1,
  `creado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_clientes_nombre` (`nombre`),
  KEY `idx_clientes_telefono` (`telefono`),
  KEY `idx_clientes_rfc` (`rfc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S1/S8 · Clientes (opcionales en ventas; obligatorios solo para facturar con RFC propio).';
