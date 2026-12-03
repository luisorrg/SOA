
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `platillos` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`         VARCHAR(120)  NOT NULL,
  `tipo`           ENUM('GUISO','INDIVIDUAL','BEBIDA','COMBO') NOT NULL,
  `precio`         DECIMAL(10,2) NOT NULL COMMENT 'Precio vigente en MXN',
  `descripcion`    VARCHAR(300)  NULL,
  `activo`         TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '0 = desactivado, sigue en histórico',
  `disponible`     TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '0 = agotado para pedidos nuevos',
  `creado_en`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                             ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_platillos_tipo_activo` (`tipo`, `activo`),
  KEY `idx_platillos_disponible` (`disponible`),
  CONSTRAINT `chk_platillos_precio`     CHECK (`precio` > 0),
  CONSTRAINT `chk_platillos_actividad`  CHECK (`activo` = 1 OR `disponible` = 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S2 · Catálogo. Dueño: BD-01. Un platillo desactivado se conserva (RN-05).';

-- -----------------------------------------------------------------------------
-- Combos: un COMBO agrupa platillos con su cantidad (PlatilloEntrada.componentes).
-- No se permite que un combo contenga a sí mismo y el platillo integrante no se
-- borra: solo se desactiva, para no romper pedidos históricos (RESTRICT).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `combo_componentes` (
  `combo_id`      INT UNSIGNED NOT NULL,
  `platillo_id`   INT UNSIGNED NOT NULL COMMENT 'Platillo integrante del combo',
  `cantidad`      INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (`combo_id`, `platillo_id`),
  KEY `idx_cc_platillo` (`platillo_id`),
  CONSTRAINT `fk_cc_combo`    FOREIGN KEY (`combo_id`)    REFERENCES `platillos` (`id`)
                              ON DELETE CASCADE,
  CONSTRAINT `fk_cc_platillo` FOREIGN KEY (`platillo_id`) REFERENCES `platillos` (`id`)
                              ON DELETE RESTRICT,
  CONSTRAINT `chk_cc_no_self` CHECK (`combo_id` <> `platillo_id`),
  CONSTRAINT `chk_cc_cantidad` CHECK (`cantidad` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S2 · Componentes de los combos';
