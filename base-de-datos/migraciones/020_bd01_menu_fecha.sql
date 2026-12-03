SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `menu_fecha` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `fecha`         DATE          NOT NULL COMMENT 'Fecha del menú en formato YYYY-MM-DD',
  `estado`        ENUM('BORRADOR','PUBLICADO')    NOT NULL DEFAULT 'BORRADOR',
  `publicado_en`  DATETIME(3)   NULL COMMENT 'Nulo si es BORRADOR; fecha/hora al PUBLICAR',
  `platillos_ids` JSON          NULL COMMENT 'JSON plano con [10, 11, 20, ...] (solo ids). El frontend/lista usa esto.',
  `created_at`    DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_fecha_men` (`fecha`),
  KEY `idx_menu_estado` (`estado`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S3 · Menú por fecha. Un menú por fecha, estado BORRADOR o PUBLICADO.';

-- -----------------------------------------------------------------------------
-- Relación N:M entre menú y platillos (tabla auxiliar con orden opcional).
-- Usamos una columna autoincremental id como PK principal, y UNIQUE en
-- (menu_id, platillo_id) para garantizar que un platillo no se repita en un menú.
-- platillo_id es NULLable para que la FK pueda hacer ON DELETE SET NULL:
-- si un platillo se desactiva, la relación se borra pero el menú se conserva.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `menu_platillos` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `menu_id`       INT UNSIGNED NOT NULL COMMENT 'FK -> menu_fecha.id',
  `platillo_id`   INT UNSIGNED NULL COMMENT 'FK -> platillos.id. ON DELETE SET NULL.',
  `orden`         TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `activo`        TINYINT(1)    NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_menu_platillo` (`menu_id`, `platillo_id`),
  KEY `idx_mp_menu` (`menu_id`),
  KEY `idx_mp_platillo` (`platillo_id`),
  CONSTRAINT `fk_mp_menu`  FOREIGN KEY (`menu_id`)  REFERENCES `menu_fecha` (`id`)
                               ON DELETE CASCADE,
  CONSTRAINT `fk_mp_platillo` FOREIGN KEY (`platillo_id`) REFERENCES `platillos` (`id`)
                               ON DELETE SET NULL,
  CONSTRAINT `chk_mp_orden` CHECK (`orden` >= 1),
  CONSTRAINT `chk_mp_activo` CHECK (`activo` = 1 OR `activo` = 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S3 · Relación N:M Menú ↔ Platillos con orden de aparición.';
