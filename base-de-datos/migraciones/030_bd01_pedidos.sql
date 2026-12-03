SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `pedidos` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `folio`            VARCHAR(30)   NOT NULL COMMENT 'Formato: P-{YYYYMMDD}-NNNN',
  `estado`           ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO')
                       NOT NULL DEFAULT 'PENDIENTE',
  `modalidad`        ENUM('COMER_AQUI','PARA_LLEVAR') NOT NULL DEFAULT 'PARA_LLEVAR',
  `canal`            ENUM('MOSTRADOR','TELEFONO','WHATSAPP') NOT NULL DEFAULT 'MOSTRADOR',
  `nombreCliente`    VARCHAR(120)    NULL,
  `observaciones`    VARCHAR(255)    NULL,
  `registrado_por`   INT UNSIGNED    NOT NULL COMMENT 'FK -> usuarios (BD-03)',
  `registrado_en`    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en`   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                       ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_pedidos_estado` (`estado`),
  KEY `idx_pedidos_folio` (`folio`),
  KEY `idx_pedidos_registrado_por` (`registrado_por`),
  CONSTRAINT `fk_pedidos_registrado_por` FOREIGN KEY (`registrado_por`)
    REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Pedidos. Estado independiente del pago (RN-22).';

-- -----------------------------------------------------------------------------
-- Partidas: detalle dentro de cada pedido. Cada partida referencia el platillo
-- y congela su precio_unitario al momento de registrarse (RN-06).
-- El campo `id` en partida es PK para permitir UPDATE individual en /pedidos/{id}/patch.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pedidos_partidas` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pedido_id`        INT UNSIGNED    NOT NULL COMMENT 'FK -> pedidos.id',
  `platillo_id`      INT UNSIGNED    NOT NULL COMMENT 'FK -> platillos.id',
  `cantidad`         INT UNSIGNED    NOT NULL COMMENT 'Cantidad entera > 0',
  `precio_unitario`  DECIMAL(10,2)   NOT NULL COMMENT 'Precio congelado RN-06',
  `importe`          DECIMAL(10,2)   NOT NULL COMMENT 'cantidad * precio_unitario',
  `observaciones`    VARCHAR(255)    NULL,
  PRIMARY KEY (`id`),
  KEY `idx_pp_pedido` (`pedido_id`),
  KEY `idx_pp_platillo` (`platillo_id`),
  CONSTRAINT `fk_pp_pedido` FOREIGN KEY (`pedido_id`)
    REFERENCES `pedidos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_platillo` FOREIGN KEY (`platillo_id`)
    REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_pp_cantidad` CHECK (`cantidad` >= 1),
  CONSTRAINT `chk_pp_precio` CHECK (`precio_unitario` > 0),
  CONSTRAINT `chk_pp_importe` CHECK (`importe` = `cantidad` * `precio_unitario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Partidas por pedido. Cada partida congela precio_unitario (RN-06).';

-- -----------------------------------------------------------------------------
-- Historial de cambios de estado (RN-03 auditoría, RN-08 transiciones).
-- Cada evento guarda: tipo (CREACION/MODIFICACION/TRANSICION), estados anteriores/
-- nuevos, motivo (obligatorio para CANCELACIÓN), usuario y fecha.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pedidos_historial` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pedido_id`      INT UNSIGNED    NOT NULL COMMENT 'FK -> pedidos.id',
  `tipo`           ENUM('CREACION','MODIFICACION','TRANSICION') NOT NULL,
  `estado_anterior` ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO') NULL,
  `estado_nuevo`   ENUM('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO') NOT NULL,
  `motivo`         VARCHAR(255)    NULL COMMENT 'Obligatorio para CANCELADO y transiciones sensibles',
  `usuario_id`     INT UNSIGNED    NOT NULL COMMENT 'FK -> usuarios.id quién hizo el cambio',
  `fecha`          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cambios`        JSON            NULL COMMENT 'Objeto libre: {campo: valorAnterior}',
  PRIMARY KEY (`id`),
  KEY `idx_ph_pedido` (`pedido_id`),
  KEY `idx_ph_usuario` (`usuario_id`),
  CONSTRAINT `fk_ph_pedido` FOREIGN KEY (`pedido_id`)
    REFERENCES `pedidos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ph_usuario` FOREIGN KEY (`usuario_id`)
    REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_ph_estado_nuevo` CHECK (`estado_nuevo` IN ('PENDIENTE','EN_PREPARACION','LISTO','ENTREGADO','CANCELADO')),
  CONSTRAINT `chk_ph_tipo` CHECK (`tipo` IN ('CREACION','MODIFICACION','TRANSICION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S4 · Historial de estados y modificaciones de pedidos (RN-03, RN-08).';
