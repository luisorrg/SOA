-- =============================================================================
-- 040_bd02_lotes_movimientos.sql
-- Módulo: S6 · Lotes, caducidad, movimientos, conteos e idempotencia (IV-01, IV-02)
-- Dueño: BD-02 (Miguel Ángel Lopez Armenta)
-- Depende de: 010 (usuarios), 020 (ingredientes), 030 (compras).
--
-- Acuerdo con backend sobre consistencia de saldos:
--   * Todos los saldos y cantidades se guardan en la unidad base del ingrediente.
--   * Cada cambio de saldo de un lote se registra en movimientos_inventario
--     en la MISMA transacción (SELECT ... FOR UPDATE sobre el lote).
--   * saldo_nuevo = saldo_anterior + cantidad (lo valida un CHECK).
--   * lotes.saldo = SUM(movimientos_inventario.cantidad) del lote
--     (se verifica con datos_prueba/verificacion.sql).
--   * Llave contra duplicados: (idempotency_key, lote_id) es UNIQUE, así un
--     reintento de la misma petición no puede descontar dos veces del mismo lote.
--     La respuesta guardada para el reintento vive en idempotency_keys.
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `lotes` (
  `id`              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `ingrediente_id`  INT UNSIGNED  NOT NULL,
  `compra_id`       INT UNSIGNED  NULL     COMMENT 'FK -> compras.id si proviene de recepción',
  `codigo`          VARCHAR(60)   NULL     COMMENT 'Código o referencia de lote del empaque',
  `fecha_caducidad` DATE          NULL     COMMENT 'Nulo si el ingrediente no controla caducidad',
  `saldo`           DECIMAL(12,3) NOT NULL COMMENT 'Existencia actual del lote en unidad base',
  `unidad`          ENUM('kg','l','pza') NOT NULL COMMENT 'Igual a ingredientes.unidad_base',
  `costo_unitario`  DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT 'Costo por unidad base (G-04)',
  `estado`          ENUM('UTILIZABLE','POR_VENCER','VENCIDO','AGOTADO')
                                  NOT NULL DEFAULT 'UTILIZABLE',
  `recibido_en`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en`  DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                  ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_lotes_ingrediente_codigo` (`ingrediente_id`, `codigo`),
  KEY `idx_lotes_fefo` (`ingrediente_id`, `estado`, `fecha_caducidad`),
  KEY `idx_lotes_caducidad` (`fecha_caducidad`, `estado`),
  KEY `idx_lotes_compra` (`compra_id`),
  CONSTRAINT `fk_lotes_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_lotes_compra`      FOREIGN KEY (`compra_id`)      REFERENCES `compras` (`id`)      ON DELETE SET NULL,
  CONSTRAINT `chk_lotes_saldo`      CHECK (`saldo` >= 0),
  CONSTRAINT `chk_lotes_costo`      CHECK (`costo_unitario` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Existencias por lote con control de caducidad y orden FEFO (RN-16 a RN-18).';

CREATE TABLE IF NOT EXISTS `movimientos_inventario` (
  `id`              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `tipo`            ENUM('ENTRADA','CONSUMO','MERMA','CADUCIDAD','AJUSTE') NOT NULL,
  `lote_id`         INT UNSIGNED  NOT NULL,
  `ingrediente_id`  INT UNSIGNED  NOT NULL,
  `cantidad`        DECIMAL(12,3) NOT NULL COMMENT 'Positiva en entradas, negativa en salidas (unidad base)',
  `unidad`          ENUM('kg','l','pza') NOT NULL,
  `saldo_anterior`  DECIMAL(12,3) NOT NULL,
  `saldo_nuevo`     DECIMAL(12,3) NOT NULL,
  `origen_tipo`     ENUM('INVENTARIO_INICIAL','RECEPCION','PREPARACION_LOTE','PREPARACION_PEDIDO',
                         'VENTA','MERMA','CADUCIDAD','AJUSTE','CONTEO') NOT NULL,
  `origen_id`       VARCHAR(60)   NOT NULL COMMENT 'ID de compra, preparación, venta, conteo, etc.',
  `motivo`          VARCHAR(255)  NULL     COMMENT 'Obligatorio en AJUSTE, MERMA y CADUCIDAD',
  `usuario_id`      INT UNSIGNED  NOT NULL COMMENT 'FK -> usuarios.id quien ejecutó la operación',
  `autorizado_por`  INT UNSIGNED  NULL     COMMENT 'FK -> usuarios.id que autorizó (RN-19)',
  `idempotency_key` VARCHAR(100)  NULL     COMMENT 'Llave Idempotency-Key de la petición origen',
  `fecha`           DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mov_idempotency_lote` (`idempotency_key`, `lote_id`),
  KEY `idx_mov_lote` (`lote_id`),
  KEY `idx_mov_ingrediente` (`ingrediente_id`),
  KEY `idx_mov_tipo_fecha` (`tipo`, `fecha`),
  KEY `idx_mov_origen` (`origen_tipo`, `origen_id`),
  KEY `idx_mov_usuario` (`usuario_id`),
  KEY `idx_mov_autorizado` (`autorizado_por`),
  CONSTRAINT `fk_mov_lote`        FOREIGN KEY (`lote_id`)        REFERENCES `lotes` (`id`)        ON DELETE RESTRICT,
  CONSTRAINT `fk_mov_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_mov_usuario`     FOREIGN KEY (`usuario_id`)     REFERENCES `usuarios` (`id`)     ON DELETE RESTRICT,
  CONSTRAINT `fk_mov_autorizado`  FOREIGN KEY (`autorizado_por`) REFERENCES `usuarios` (`id`)     ON DELETE RESTRICT,
  CONSTRAINT `chk_mov_saldos`     CHECK (`saldo_anterior` >= 0 AND `saldo_nuevo` >= 0),
  CONSTRAINT `chk_mov_cuadre`     CHECK (`saldo_nuevo` = `saldo_anterior` + `cantidad`),
  CONSTRAINT `chk_mov_signo`      CHECK (
       (`tipo` = 'ENTRADA' AND `cantidad` > 0)
    OR (`tipo` IN ('CONSUMO','MERMA','CADUCIDAD') AND `cantidad` < 0)
    OR (`tipo` = 'AJUSTE' AND `cantidad` <> 0)),
  CONSTRAINT `chk_mov_motivo`     CHECK (`tipo` NOT IN ('AJUSTE','MERMA','CADUCIDAD') OR `motivo` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Kardex inmutable de movimientos con lote y origen (IV-02).';

CREATE TABLE IF NOT EXISTS `conteos` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `registrado_por` INT UNSIGNED NOT NULL COMMENT 'FK -> usuarios.id (ADMIN o ALMACEN)',
  `fecha`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `observaciones`  VARCHAR(255) NULL,
  `estado`         ENUM('REGISTRADO','AJUSTADO','DESCARTADO') NOT NULL DEFAULT 'REGISTRADO',
  PRIMARY KEY (`id`),
  KEY `idx_conteos_estado` (`estado`),
  KEY `idx_conteos_fecha` (`fecha`),
  KEY `idx_conteos_usuario` (`registrado_por`),
  CONSTRAINT `fk_conteos_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Conteos físicos; no modifican saldos oficiales hasta un AJUSTE autorizado (RN-19).';

CREATE TABLE IF NOT EXISTS `conteo_lineas` (
  `id`               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `conteo_id`        INT UNSIGNED  NOT NULL,
  `lote_id`          INT UNSIGNED  NOT NULL,
  `saldo_sistema`    DECIMAL(12,3) NOT NULL COMMENT 'Saldo del lote al momento del conteo',
  `cantidad_contada` DECIMAL(12,3) NOT NULL,
  `diferencia`       DECIMAL(12,3) NOT NULL COMMENT 'cantidad_contada - saldo_sistema',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_conteo_lote` (`conteo_id`, `lote_id`),
  KEY `idx_cl_lote` (`lote_id`),
  CONSTRAINT `fk_cl_conteo` FOREIGN KEY (`conteo_id`) REFERENCES `conteos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cl_lote`   FOREIGN KEY (`lote_id`)   REFERENCES `lotes` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `chk_cl_contada`    CHECK (`cantidad_contada` >= 0),
  CONSTRAINT `chk_cl_diferencia` CHECK (`diferencia` = `cantidad_contada` - `saldo_sistema`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Detalle por lote de cada conteo físico.';

CREATE TABLE IF NOT EXISTS `idempotency_keys` (
  `llave`           VARCHAR(100)      NOT NULL COMMENT 'Header Idempotency-Key (ej. prep-60, venta-1-bebidas)',
  `operacion`       VARCHAR(60)       NOT NULL COMMENT 'CONSUMO, RECEPCION, MERMA, BAJA_CADUCIDAD, AJUSTE',
  `request_hash`    CHAR(64)          NOT NULL COMMENT 'SHA-256 del cuerpo JSON; distinto hash + misma llave = 409',
  `response_status` SMALLINT UNSIGNED NOT NULL,
  `response_body`   JSON              NOT NULL,
  `creado_en`       DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`llave`, `operacion`),
  KEY `idx_idem_creado` (`creado_en`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S6 · Respuestas guardadas para reintentos con la misma Idempotency-Key.';
