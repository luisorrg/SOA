-- =============================================================================
-- 060_bd01_menu_fecha.sql
-- Módulo: S3 · Menú por fecha (PM-02)
-- Dueño: BD-01 (Yamileth Bohórquez)
-- Depende de: 050 (platillos).
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `menu_fecha` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `fecha`          DATE         NOT NULL COMMENT 'Un menú por fecha',
  `estado`         ENUM('BORRADOR','PUBLICADO') NOT NULL DEFAULT 'BORRADOR',
  `publicado_en`   DATETIME(3)  NULL COMMENT 'Nulo si es BORRADOR',
  `creado_en`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_menu_fecha` (`fecha`),
  KEY `idx_menu_estado` (`estado`),
  CONSTRAINT `chk_menu_publicacion` CHECK (
       (`estado` = 'BORRADOR'  AND `publicado_en` IS NULL)
    OR (`estado` = 'PUBLICADO' AND `publicado_en` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S3 · Menú por fecha, BORRADOR o PUBLICADO.';

-- Relación N:M menú ↔ platillos con orden de aparición.
-- platillo_id es NOT NULL: los platillos no se borran (RN-05), se desactivan.
CREATE TABLE IF NOT EXISTS `menu_platillos` (
  `id`          INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  `menu_id`     INT UNSIGNED     NOT NULL COMMENT 'FK -> menu_fecha.id',
  `platillo_id` INT UNSIGNED     NOT NULL COMMENT 'FK -> platillos.id',
  `orden`       TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `activo`      TINYINT(1)       NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_menu_platillo` (`menu_id`, `platillo_id`),
  KEY `idx_mp_platillo` (`platillo_id`),
  CONSTRAINT `fk_mp_menu`     FOREIGN KEY (`menu_id`)     REFERENCES `menu_fecha` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mp_platillo` FOREIGN KEY (`platillo_id`) REFERENCES `platillos` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_mp_orden`   CHECK (`orden` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S3 · Platillos de cada menú con orden de aparición.';

-- Sustituye a la antigua columna menu_fecha.platillos_ids (JSON duplicado que
-- podía quedar desalineado con menu_platillos). El frontend puede seguir
-- leyendo `platillos_ids` desde esta vista.
CREATE OR REPLACE VIEW `vw_menu_fecha` AS
SELECT m.`id`,
       m.`fecha`,
       m.`estado`,
       m.`publicado_en`,
       CAST(CONCAT('[', COALESCE(GROUP_CONCAT(mp.`platillo_id` ORDER BY mp.`orden` SEPARATOR ','), ''), ']')
            AS JSON) AS `platillos_ids`
  FROM `menu_fecha` m
  LEFT JOIN `menu_platillos` mp ON mp.`menu_id` = m.`id` AND mp.`activo` = 1
 GROUP BY m.`id`, m.`fecha`, m.`estado`, m.`publicado_en`;
