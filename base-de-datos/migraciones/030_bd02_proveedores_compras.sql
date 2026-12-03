-- =============================================================================
-- 030_bd02_proveedores_compras.sql
-- Módulo: S6 · Compras y recepción (IV-03)
-- Dueño: BD-02 (Miguel Ángel Lopez Armenta)
-- Depende de: 010 (usuarios), 020 (unidades, ingredientes).
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `proveedores` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`         VARCHAR(150) NOT NULL,
  `telefono`       VARCHAR(30)  NULL,
  `direccion`      VARCHAR(255) NULL,
  `activo`         TINYINT(1)   NOT NULL DEFAULT 1,
  `creado_en`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_proveedores_nombre` (`nombre`),
  KEY `idx_proveedores_activo` (`activo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Catálogo de proveedores (G-02). Dueño: BD-02.';

CREATE TABLE IF NOT EXISTS `proveedor_ingredientes` (
  `proveedor_id`   INT UNSIGNED NOT NULL,
  `ingrediente_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`proveedor_id`, `ingrediente_id`),
  KEY `idx_pi_ingrediente` (`ingrediente_id`),
  CONSTRAINT `fk_pi_proveedor`   FOREIGN KEY (`proveedor_id`)   REFERENCES `proveedores` (`id`)  ON DELETE CASCADE,
  CONSTRAINT `fk_pi_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Relación N:M de ingredientes surtidos por cada proveedor.';

CREATE TABLE IF NOT EXISTS `compras` (
  `id`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `proveedor_id`   INT UNSIGNED  NOT NULL,
  `fecha`          DATE          NOT NULL COMMENT 'Fecha de la compra YYYY-MM-DD',
  `nota_folio`     VARCHAR(60)   NULL     COMMENT 'Folio de nota o recibo del proveedor',
  `estado`         ENUM('REGISTRADA','RECIBIDA','RECIBIDA_PARCIAL','CANCELADA')
                                 NOT NULL DEFAULT 'REGISTRADA',
  `total`          DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT 'Suma de cantidad * costo_unitario',
  `total_recibido` DECIMAL(10,2) NULL     COMMENT 'Suma de cantidad_aceptada * costo_unitario al recibir',
  `recibida_en`    DATETIME(3)   NULL     COMMENT 'Fecha/hora de confirmación de recepción',
  `registrado_por` INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id',
  `recibido_por`   INT UNSIGNED  NULL     COMMENT 'FK -> usuarios.id quien confirmó recepción',
  `creado_en`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                 ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  -- Evita capturar dos veces la misma nota del mismo proveedor (NULL se permite repetido).
  UNIQUE KEY `uk_compras_proveedor_nota` (`proveedor_id`, `nota_folio`),
  KEY `idx_compras_fecha` (`fecha`),
  KEY `idx_compras_estado` (`estado`),
  KEY `idx_compras_registrado_por` (`registrado_por`),
  KEY `idx_compras_recibido_por` (`recibido_por`),
  CONSTRAINT `fk_compras_proveedor`      FOREIGN KEY (`proveedor_id`)   REFERENCES `proveedores` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_compras_registrado_por` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)    ON DELETE RESTRICT,
  CONSTRAINT `fk_compras_recibido_por`   FOREIGN KEY (`recibido_por`)   REFERENCES `usuarios` (`id`)    ON DELETE RESTRICT,
  CONSTRAINT `chk_compras_total`          CHECK (`total` >= 0),
  CONSTRAINT `chk_compras_total_recibido` CHECK (`total_recibido` IS NULL OR `total_recibido` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Compras a proveedores. Afecta existencias solo al confirmar recepción (RN-20).';

CREATE TABLE IF NOT EXISTS `compra_partidas` (
  `id`                 INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `compra_id`          INT UNSIGNED  NOT NULL,
  `ingrediente_id`     INT UNSIGNED  NOT NULL,
  `cantidad`           DECIMAL(12,3) NOT NULL COMMENT 'Cantidad comprada en la unidad indicada',
  `unidad`             VARCHAR(10)   NOT NULL COMMENT 'FK -> unidades.clave',
  `costo_unitario`     DECIMAL(10,2) NOT NULL COMMENT 'Costo por unidad comprada en MXN',
  `cantidad_aceptada`  DECIMAL(12,3) NULL     COMMENT 'Cantidad recibida en buen estado (entra a lote)',
  `cantidad_rechazada` DECIMAL(12,3) NULL     COMMENT 'Cantidad faltante o dañada rechazada',
  `motivo_rechazo`     VARCHAR(255)  NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cp_compra_ingrediente` (`compra_id`, `ingrediente_id`),
  KEY `idx_cp_ingrediente` (`ingrediente_id`),
  KEY `idx_cp_unidad` (`unidad`),
  CONSTRAINT `fk_cp_compra`      FOREIGN KEY (`compra_id`)      REFERENCES `compras` (`id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_cp_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_cp_unidad`      FOREIGN KEY (`unidad`)         REFERENCES `unidades` (`clave`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_cp_cantidad`   CHECK (`cantidad` > 0),
  CONSTRAINT `chk_cp_costo`      CHECK (`costo_unitario` >= 0),
  CONSTRAINT `chk_cp_aceptada`   CHECK (`cantidad_aceptada` IS NULL OR `cantidad_aceptada` >= 0),
  CONSTRAINT `chk_cp_rechazada`  CHECK (`cantidad_rechazada` IS NULL OR `cantidad_rechazada` >= 0),
  CONSTRAINT `chk_cp_recepcion`  CHECK (`cantidad_aceptada` IS NULL
                                        OR `cantidad_aceptada` + COALESCE(`cantidad_rechazada`, 0) = `cantidad`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Partidas de compra con cantidades aceptadas/rechazadas (RN-20).';
