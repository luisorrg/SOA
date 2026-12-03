-- =============================================================================
-- 070_bd01_pedidos.sql
-- Módulo: S4 · Pedidos, partidas e historial de estados (PM-03, PM-04)
-- Dueño: BD-01 (Yamileth Bohórquez)
-- Depende de: 010 (usuarios), 050 (platillos).
-- Los pedidos no se borran: se CANCELAN. Las FK hacia pedidos son RESTRICT para
-- que cada pedido conserve siempre sus partidas e historial.
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `pedidos` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `folio`          VARCHAR(30)  NOT NULL COMMENT 'Formato P-YYYYMMDD-NNNN',
  `estado`         ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO')
                                NOT NULL DEFAULT 'PENDIENTE',
  `modalidad`      ENUM('COMER_AQUI','PARA_LLEVAR') NOT NULL DEFAULT 'PARA_LLEVAR',
  `canal`          ENUM('MOSTRADOR','TELEFONO','WHATSAPP') NOT NULL DEFAULT 'MOSTRADOR',
  `nombre_cliente` VARCHAR(120) NULL,
  `observaciones`  VARCHAR(255) NULL,
  `registrado_por` INT UNSIGNED NOT NULL COMMENT 'FK -> usuarios.id',
  `registrado_en`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pedidos_folio` (`folio`),
  KEY `idx_pedidos_estado` (`estado`),
  KEY `idx_pedidos_registrado_en` (`registrado_en`),
  KEY `idx_pedidos_registrado_por` (`registrado_por`),
  CONSTRAINT `fk_pedidos_registrado_por` FOREIGN KEY (`registrado_por`)
    REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Pedidos. Estado independiente del pago (RN-22); el cobro vive en ventas (BD-03).';

-- Cada partida congela precio_unitario al registrarse (RN-06).
CREATE TABLE IF NOT EXISTS `pedidos_partidas` (
  `id`              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `pedido_id`       INT UNSIGNED  NOT NULL COMMENT 'FK -> pedidos.id',
  `platillo_id`     INT UNSIGNED  NOT NULL COMMENT 'FK -> platillos.id',
  `cantidad`        INT UNSIGNED  NOT NULL,
  `precio_unitario` DECIMAL(10,2) NOT NULL COMMENT 'Precio congelado (RN-06)',
  `importe`         DECIMAL(10,2) NOT NULL COMMENT 'cantidad * precio_unitario',
  `observaciones`   VARCHAR(255)  NULL,
  PRIMARY KEY (`id`),
  KEY `idx_pp_pedido` (`pedido_id`),
  KEY `idx_pp_platillo` (`platillo_id`),
  CONSTRAINT `fk_pp_pedido`   FOREIGN KEY (`pedido_id`)   REFERENCES `pedidos` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_pp_platillo` FOREIGN KEY (`platillo_id`) REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_pp_cantidad` CHECK (`cantidad` >= 1),
  CONSTRAINT `chk_pp_precio`   CHECK (`precio_unitario` > 0),
  CONSTRAINT `chk_pp_importe`  CHECK (`importe` = `cantidad` * `precio_unitario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Partidas de cada pedido.';

-- Historial de creación, modificaciones y transiciones (RN-03, RN-08).
CREATE TABLE IF NOT EXISTS `pedidos_historial` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pedido_id`       INT UNSIGNED NOT NULL COMMENT 'FK -> pedidos.id',
  `tipo`            ENUM('CREACION','MODIFICACION','TRANSICION') NOT NULL,
  `estado_anterior` ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO') NULL,
  `estado_nuevo`    ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO') NOT NULL,
  `motivo`          VARCHAR(255) NULL COMMENT 'Obligatorio al CANCELAR',
  `usuario_id`      INT UNSIGNED NOT NULL COMMENT 'FK -> usuarios.id que hizo el cambio',
  `autorizado_por`  INT UNSIGNED NULL     COMMENT 'FK -> usuarios.id; cancelación después de preparar',
  `fecha`           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cambios`         JSON         NULL COMMENT '{campo: valorAnterior}',
  PRIMARY KEY (`id`),
  KEY `idx_ph_pedido_fecha` (`pedido_id`, `fecha`),
  KEY `idx_ph_usuario` (`usuario_id`),
  KEY `idx_ph_autorizado` (`autorizado_por`),
  CONSTRAINT `fk_ph_pedido`     FOREIGN KEY (`pedido_id`)      REFERENCES `pedidos` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `fk_ph_usuario`    FOREIGN KEY (`usuario_id`)     REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ph_autorizado` FOREIGN KEY (`autorizado_por`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_ph_creacion`  CHECK (`tipo` <> 'CREACION' OR `estado_anterior` IS NULL),
  CONSTRAINT `chk_ph_cancelar`  CHECK (`estado_nuevo` <> 'CANCELADO' OR `motivo` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Historial de estados y modificaciones de pedidos (RN-03, RN-08).';
