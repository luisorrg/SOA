-- =============================================================================
-- 050_bd01_platillos.sql
-- Módulo: S2 · Catálogo de platillos (PM-01)
-- Dueño: BD-01 (Yamileth Bohórquez)
-- Depende de: 020 (ingredientes, para bebidas de reventa).
-- Los platillos NO se borran: se desactivan (RN-05). Por eso todas las FK que
-- apuntan a platillos son RESTRICT.
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `platillos` (
  `id`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `nombre`         VARCHAR(120)  NOT NULL,
  `tipo`           ENUM('GUISO','INDIVIDUAL','BEBIDA','COMBO') NOT NULL,
  `precio`         DECIMAL(10,2) NOT NULL COMMENT 'Precio vigente en MXN',
  `descripcion`    VARCHAR(300)  NULL,
  `ingrediente_id` INT UNSIGNED  NULL COMMENT 'Solo BEBIDA de reventa: ingrediente que descuenta INT-06 (RN-15)',
  `activo`         TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '0 = desactivado, se conserva en histórico',
  `disponible`     TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '0 = agotado para pedidos nuevos',
  `creado_en`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                 ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_platillos_nombre` (`nombre`),
  KEY `idx_platillos_tipo_activo` (`tipo`, `activo`),
  KEY `idx_platillos_disponible` (`disponible`),
  KEY `idx_platillos_ingrediente` (`ingrediente_id`),
  CONSTRAINT `fk_platillos_ingrediente` FOREIGN KEY (`ingrediente_id`)
    REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_platillos_precio`      CHECK (`precio` > 0),
  CONSTRAINT `chk_platillos_actividad`   CHECK (`activo` = 1 OR `disponible` = 0),
  CONSTRAINT `chk_platillos_bebida_ing`  CHECK (`ingrediente_id` IS NULL OR `tipo` = 'BEBIDA')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S2 · Catálogo de platillos. Dueño: BD-01.';

-- Un COMBO agrupa platillos con su cantidad. Ambas FK son RESTRICT porque MySQL
-- no permite CHECK sobre columnas con acción CASCADE/SET NULL (error 3823).
CREATE TABLE IF NOT EXISTS `combo_componentes` (
  `combo_id`    INT UNSIGNED NOT NULL,
  `platillo_id` INT UNSIGNED NOT NULL COMMENT 'Platillo integrante del combo',
  `cantidad`    INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (`combo_id`, `platillo_id`),
  KEY `idx_cc_platillo` (`platillo_id`),
  CONSTRAINT `fk_cc_combo`     FOREIGN KEY (`combo_id`)    REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_cc_platillo`  FOREIGN KEY (`platillo_id`) REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_cc_no_self`  CHECK (`combo_id` <> `platillo_id`),
  CONSTRAINT `chk_cc_cantidad` CHECK (`cantidad` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S2 · Componentes de los combos.';
