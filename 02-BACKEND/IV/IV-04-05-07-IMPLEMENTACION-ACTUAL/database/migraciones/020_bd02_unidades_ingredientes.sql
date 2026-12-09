-- =============================================================================
-- 020_bd02_unidades_ingredientes.sql
-- Módulo: S6 · Inventario y caducidad (IV-01)
-- Dueño: BD-02 (Miguel Ángel Lopez Armenta)
-- Depende de: 010 (no usa FK a usuarios, pero se instala después por orden).
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `unidades` (
  `clave`         VARCHAR(10)   NOT NULL COMMENT 'kg, g, l, ml, pza',
  `nombre`        VARCHAR(40)   NOT NULL,
  `magnitud`      ENUM('MASA','VOLUMEN','PIEZA') NOT NULL,
  `unidad_base`   ENUM('kg','l','pza') NOT NULL,
  `factor_a_base` DECIMAL(12,6) NOT NULL COMMENT 'Multiplicador hacia unidad_base (ej. g -> 0.001000)',
  PRIMARY KEY (`clave`),
  CONSTRAINT `chk_unidades_factor` CHECK (`factor_a_base` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Unidades y factores de conversión hacia unidad base (F-01). La usan BD-01 y BD-02.';

-- Catálogo fijo: se instala con la migración (recetas y compras lo referencian).
INSERT IGNORE INTO `unidades` (`clave`, `nombre`, `magnitud`, `unidad_base`, `factor_a_base`) VALUES
  ('kg',  'Kilogramo', 'MASA',    'kg',  1.000000),
  ('g',   'Gramo',     'MASA',    'kg',  0.001000),
  ('l',   'Litro',     'VOLUMEN', 'l',   1.000000),
  ('ml',  'Mililitro', 'VOLUMEN', 'l',   0.001000),
  ('pza', 'Pieza',     'PIEZA',   'pza', 1.000000);

CREATE TABLE IF NOT EXISTS `ingredientes` (
  `id`                 INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `nombre`             VARCHAR(120)  NOT NULL,
  `unidad_base`        ENUM('kg','l','pza') NOT NULL COMMENT 'Unidad en la que se guardan saldos y movimientos',
  `controla_caducidad` TINYINT(1)    NOT NULL DEFAULT 0 COMMENT '1 = exige fecha_caducidad en recepción (F-02)',
  `existencia_minima`  DECIMAL(12,3) NULL     COMMENT 'Umbral para bandera bajoMinimo en GET /existencias',
  `es_bebida`          TINYINT(1)    NOT NULL DEFAULT 0 COMMENT '1 = bebida de reventa sin receta (RN-15)',
  `activo`             TINYINT(1)    NOT NULL DEFAULT 1,
  `creado_en`          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                     ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ingredientes_nombre` (`nombre`),
  KEY `idx_ingredientes_activo` (`activo`),
  CONSTRAINT `chk_ing_minimo` CHECK (`existencia_minima` IS NULL OR `existencia_minima` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Catálogo de ingredientes. Dueño: BD-02. Lo referencian recetas (BD-01) y platillos BEBIDA.';
