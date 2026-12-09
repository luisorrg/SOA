-- =============================================================================
-- 090_bd03_ventas_pagos_facturacion.sql
-- Módulo: S8 · Ventas, pagos, comprobantes y facturas
-- Dueño: BD-03 (Edvaldo Flores)
-- Depende de: 010 (usuarios, clientes), 050 (platillos), 070 (pedidos).
-- Reemplaza a 02_integracion_bd01.sql: la FK ventas.pedido_id -> pedidos.id
-- ya se crea aquí porque ambas columnas son INT UNSIGNED.
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- Una venta cobra exactamente un pedido (INT-04). Los importes se calculan en
-- el backend a partir de pedidos_partidas, nunca se toman del navegador.
CREATE TABLE IF NOT EXISTS `ventas` (
  `id`            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `folio`         VARCHAR(30)   NOT NULL COMMENT 'Formato V-YYYYMMDD-NNNN',
  `pedido_id`     INT UNSIGNED  NOT NULL COMMENT 'FK -> pedidos.id (BD-01)',
  `cliente_id`    INT UNSIGNED  NULL     COMMENT 'FK -> clientes.id (opcional)',
  `usuario_id`    INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id (cajero)',
  `subtotal`      DECIMAL(12,2) NOT NULL,
  `descuento`     DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `impuestos`     DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total`         DECIMAL(12,2) NOT NULL,
  `estado`        ENUM('PENDIENTE','PARCIAL','PAGADA','CANCELADA','REEMBOLSADA') NOT NULL DEFAULT 'PENDIENTE',
  `observaciones` VARCHAR(500)  NULL,
  `vendido_en`    DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `creado_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ventas_folio` (`folio`),
  UNIQUE KEY `uk_ventas_pedido` (`pedido_id`),
  KEY `idx_ventas_fecha_estado` (`vendido_en`, `estado`),
  KEY `idx_ventas_cliente` (`cliente_id`),
  KEY `idx_ventas_usuario` (`usuario_id`),
  CONSTRAINT `fk_ventas_pedido`  FOREIGN KEY (`pedido_id`)  REFERENCES `pedidos` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `fk_ventas_cliente` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ventas_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_ventas_montos` CHECK (`subtotal` >= 0 AND `descuento` >= 0 AND `impuestos` >= 0 AND `total` >= 0),
  CONSTRAINT `chk_ventas_descuento` CHECK (`descuento` <= `subtotal`),
  CONSTRAINT `chk_ventas_total`  CHECK (`total` = `subtotal` - `descuento` + `impuestos`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S8 · Ventas. Una por pedido. Dueño: BD-03.';

-- Copia de las partidas del pedido al momento de cobrar (INT-04, RN-06).
CREATE TABLE IF NOT EXISTS `venta_partidas` (
  `id`                INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `venta_id`          INT UNSIGNED  NOT NULL COMMENT 'FK -> ventas.id',
  `pedido_partida_id` INT UNSIGNED  NOT NULL COMMENT 'FK -> pedidos_partidas.id (BD-01)',
  `platillo_id`       INT UNSIGNED  NOT NULL COMMENT 'FK -> platillos.id (BD-01)',
  `cantidad`          INT UNSIGNED  NOT NULL,
  `precio_unitario`   DECIMAL(10,2) NOT NULL,
  `importe`           DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_vp_venta_partida` (`venta_id`, `pedido_partida_id`),
  KEY `idx_vp_partida` (`pedido_partida_id`),
  KEY `idx_vp_platillo` (`platillo_id`),
  CONSTRAINT `fk_vp_venta`    FOREIGN KEY (`venta_id`)          REFERENCES `ventas` (`id`)           ON DELETE RESTRICT,
  CONSTRAINT `fk_vp_partida`  FOREIGN KEY (`pedido_partida_id`) REFERENCES `pedidos_partidas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_vp_platillo` FOREIGN KEY (`platillo_id`)       REFERENCES `platillos` (`id`)        ON DELETE RESTRICT,
  CONSTRAINT `chk_vp_cantidad` CHECK (`cantidad` >= 1),
  CONSTRAINT `chk_vp_importe`  CHECK (`importe` = `cantidad` * `precio_unitario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S8 · Detalle de la venta copiado del pedido (precios congelados).';

CREATE TABLE IF NOT EXISTS `pagos` (
  `id`            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `folio`         VARCHAR(30)   NOT NULL COMMENT 'Formato PAG-YYYYMMDD-NNNN',
  `venta_id`      INT UNSIGNED  NOT NULL COMMENT 'FK -> ventas.id',
  `usuario_id`    INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id',
  `metodo`        ENUM('EFECTIVO','TARJETA','TRANSFERENCIA','OTRO') NOT NULL,
  `monto`         DECIMAL(12,2) NOT NULL,
  `referencia`    VARCHAR(120)  NULL COMMENT 'Autorización de tarjeta, clave de rastreo, caja, etc.',
  `estado`        ENUM('APLICADO','PENDIENTE','RECHAZADO','REEMBOLSADO') NOT NULL DEFAULT 'APLICADO',
  `observaciones` VARCHAR(255)  NULL,
  `pagado_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `creado_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pagos_folio` (`folio`),
  KEY `idx_pagos_venta_estado` (`venta_id`, `estado`),
  KEY `idx_pagos_usuario` (`usuario_id`),
  KEY `idx_pagos_fecha` (`pagado_en`),
  CONSTRAINT `fk_pagos_venta`   FOREIGN KEY (`venta_id`)   REFERENCES `ventas` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_pagos_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_pagos_monto`  CHECK (`monto` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S8 · Pagos de una venta (puede haber varios: pago parcial).';

-- Comprobante operativo (ticket, recibo o nota). Puede amparar un pago concreto.
CREATE TABLE IF NOT EXISTS `comprobantes` (
  `id`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `folio`          VARCHAR(30)   NOT NULL COMMENT 'Formato T-YYYYMMDD-NNNN',
  `venta_id`       INT UNSIGNED  NOT NULL COMMENT 'FK -> ventas.id',
  `pago_id`        INT UNSIGNED  NULL     COMMENT 'FK -> pagos.id (opcional)',
  `usuario_id`     INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id',
  `tipo`           ENUM('TICKET','RECIBO','NOTA') NOT NULL DEFAULT 'TICKET',
  `monto`          DECIMAL(12,2) NOT NULL,
  `contenido_json` JSON          NULL,
  `archivo_url`    VARCHAR(500)  NULL,
  `estado`         ENUM('EMITIDO','CANCELADO') NOT NULL DEFAULT 'EMITIDO',
  `emitido_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comprobantes_folio` (`folio`),
  KEY `idx_comprobantes_venta` (`venta_id`),
  KEY `idx_comprobantes_pago` (`pago_id`),
  KEY `idx_comprobantes_usuario` (`usuario_id`),
  CONSTRAINT `fk_comprobantes_venta`   FOREIGN KEY (`venta_id`)   REFERENCES `ventas` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_comprobantes_pago`    FOREIGN KEY (`pago_id`)    REFERENCES `pagos` (`id`)    ON DELETE RESTRICT,
  CONSTRAINT `fk_comprobantes_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_comprobantes_monto`  CHECK (`monto` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S8 · Comprobantes operativos de venta/pago.';

-- Registro de facturación (0..1 por venta). No equivale al timbrado CFDI ante el SAT.
CREATE TABLE IF NOT EXISTS `facturas` (
  `id`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `folio`          VARCHAR(30)   NOT NULL COMMENT 'Formato FAC-YYYYMMDD-NNNN',
  `venta_id`       INT UNSIGNED  NOT NULL COMMENT 'FK -> ventas.id (UNIQUE)',
  `cliente_id`     INT UNSIGNED  NULL     COMMENT 'FK -> clientes.id; NULL = público en general',
  `usuario_id`     INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id',
  `uuid_fiscal`    CHAR(36)      NULL     COMMENT 'UUID del CFDI timbrado',
  `rfc_emisor`     VARCHAR(13)   NULL,
  `rfc_receptor`   VARCHAR(13)   NOT NULL DEFAULT 'XAXX010101000',
  `razon_social`   VARCHAR(180)  NOT NULL DEFAULT 'PUBLICO EN GENERAL',
  `regimen_fiscal` VARCHAR(10)   NULL,
  `uso_cfdi`       VARCHAR(10)   NULL,
  `subtotal`       DECIMAL(12,2) NOT NULL,
  `impuestos`      DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total`          DECIMAL(12,2) NOT NULL,
  `estado`         ENUM('BORRADOR','EMITIDA','CANCELADA') NOT NULL DEFAULT 'BORRADOR',
  `xml_url`        VARCHAR(500)  NULL,
  `pdf_url`        VARCHAR(500)  NULL,
  `emitida_en`     DATETIME(3)   NULL,
  `creado_en`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_facturas_folio` (`folio`),
  UNIQUE KEY `uk_facturas_venta` (`venta_id`),
  UNIQUE KEY `uk_facturas_uuid` (`uuid_fiscal`),
  KEY `idx_facturas_cliente` (`cliente_id`),
  KEY `idx_facturas_usuario` (`usuario_id`),
  KEY `idx_facturas_estado_fecha` (`estado`, `creado_en`),
  CONSTRAINT `fk_facturas_venta`   FOREIGN KEY (`venta_id`)   REFERENCES `ventas` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_facturas_cliente` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_facturas_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_facturas_total`  CHECK (`total` = `subtotal` + `impuestos` AND `total` >= 0),
  CONSTRAINT `chk_facturas_emision` CHECK (`estado` = 'BORRADOR' OR `emitida_en` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S8 · Facturas (0..1 por venta).';
