-- =============================================================================
-- 080_bd01_recetas_preparaciones.sql
-- Módulo: S5 · Recetas y preparación (PM-05, PM-06)
-- Dueño: BD-01 (Yamileth Bohórquez)
-- Depende de: 010 (usuarios), 020 (unidades, ingredientes), 050 (platillos),
--             070 (pedidos).
-- =============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- Una receta por platillo. Las bebidas no tienen receta (RN-15).
CREATE TABLE IF NOT EXISTS `recetas` (
  `id`                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platillo_id`           INT UNSIGNED NOT NULL COMMENT 'FK -> platillos.id (UNIQUE)',
  `version`               INT UNSIGNED NOT NULL DEFAULT 1,
  `rendimiento_porciones` INT UNSIGNED NOT NULL COMMENT 'Porciones que rinde la receta base',
  `actualizado_por`       INT UNSIGNED NULL COMMENT 'FK -> usuarios.id',
  `creado_en`             DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                       ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_receta_platillo` (`platillo_id`),
  KEY `idx_receta_actualizado_por` (`actualizado_por`),
  CONSTRAINT `fk_receta_platillo`        FOREIGN KEY (`platillo_id`)     REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_receta_actualizado_por` FOREIGN KEY (`actualizado_por`) REFERENCES `usuarios` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_receta_rendimiento`    CHECK (`rendimiento_porciones` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Recetas. Una por platillo; bebidas no tienen receta (RN-15).';

-- Cantidades por receta base (para rendimiento_porciones). La unidad es la del
-- catálogo de BD-02 (unidades.clave) y puede ser g/ml; el backend convierte a
-- unidad base con unidades.factor_a_base antes de pedir el consumo (INT-01).
CREATE TABLE IF NOT EXISTS `receta_ingredientes` (
  `id`             INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  `receta_id`      INT UNSIGNED     NOT NULL COMMENT 'FK -> recetas.id',
  `ingrediente_id` INT UNSIGNED     NOT NULL COMMENT 'FK -> ingredientes.id (BD-02)',
  `cantidad`       DECIMAL(10,3)    NOT NULL,
  `unidad`         VARCHAR(10)      NOT NULL COMMENT 'FK -> unidades.clave (BD-02)',
  `orden`          TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_receta_ingr` (`receta_id`, `ingrediente_id`),
  KEY `idx_ri_ingrediente` (`ingrediente_id`),
  KEY `idx_ri_unidad` (`unidad`),
  KEY `idx_ri_orden` (`receta_id`, `orden`),
  CONSTRAINT `fk_ri_receta`      FOREIGN KEY (`receta_id`)      REFERENCES `recetas` (`id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_ri_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ri_unidad`      FOREIGN KEY (`unidad`)         REFERENCES `unidades` (`clave`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_ri_cantidad`   CHECK (`cantidad` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Ingredientes por receta.';

-- Preparaciones: LOTE (guisos) o PEDIDO (individuales, una por partida).
-- Toda preparación referencia su receta (receta_id NOT NULL).
-- Un LOTE no tiene pedido; un PEDIDO siempre lo tiene (CHECK). Para poder usar
-- ese CHECK, las FK de pedido_id y receta_id son RESTRICT (MySQL error 3823).
CREATE TABLE IF NOT EXISTS `preparaciones` (
  `id`                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tipo`                  ENUM('LOTE','PEDIDO') NOT NULL,
  `platillo_id`           INT UNSIGNED NOT NULL COMMENT 'FK -> platillos.id',
  `receta_id`             INT UNSIGNED NOT NULL COMMENT 'FK -> recetas.id',
  `pedido_id`             INT UNSIGNED NULL     COMMENT 'FK -> pedidos.id. NULO en LOTE, obligatorio en PEDIDO',
  `porciones`             INT UNSIGNED NOT NULL COMMENT 'Porciones producidas',
  `porciones_disponibles` INT UNSIGNED NULL     COMMENT 'Solo LOTE: saldo tras asignaciones (RN-12)',
  `estado`                ENUM('CONSUMIDA','REQUIERE_DECISION','EN_ESPERA','DESCARTADA')
                                       NOT NULL DEFAULT 'CONSUMIDA',
  `decision`              ENUM('SUSTITUIR','PREPARAR_CON_DISPONIBLE','ESPERAR_COMPRA','DEJAR_DE_OFRECER')
                                       NULL COMMENT 'Decisión ante faltantes (RN-14)',
  `idempotency_key`       VARCHAR(100) NULL     COMMENT 'Llave enviada a POST /consumos (INT-01), ej. prep-60',
  `registrado_por`        INT UNSIGNED NOT NULL COMMENT 'FK -> usuarios.id',
  `registrado_en`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                                       ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_prep_idempotency` (`idempotency_key`),
  KEY `idx_prep_platillo` (`platillo_id`),
  KEY `idx_prep_receta` (`receta_id`),
  KEY `idx_prep_pedido` (`pedido_id`),
  KEY `idx_prep_tipo_estado` (`tipo`, `estado`),
  KEY `idx_prep_registrado_por` (`registrado_por`),
  CONSTRAINT `fk_prep_platillo`       FOREIGN KEY (`platillo_id`)    REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_prep_receta`         FOREIGN KEY (`receta_id`)      REFERENCES `recetas` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_prep_pedido`         FOREIGN KEY (`pedido_id`)      REFERENCES `pedidos` (`id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_prep_registrado_por` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_prep_tipo_pedido`   CHECK (
       (`tipo` = 'LOTE'   AND `pedido_id` IS NULL)
    OR (`tipo` = 'PEDIDO' AND `pedido_id` IS NOT NULL)),
  CONSTRAINT `chk_prep_porciones`     CHECK (`porciones` >= 1),
  CONSTRAINT `chk_prep_disponibles`   CHECK (
       (`tipo` = 'PEDIDO' AND `porciones_disponibles` IS NULL)
    OR (`tipo` = 'LOTE'   AND `porciones_disponibles` IS NOT NULL
                          AND `porciones_disponibles` <= `porciones`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Preparaciones. Cada una referencia su receta; el consumo queda en movimientos_inventario.';

-- Porciones de un LOTE asignadas a partidas de pedidos (RN-12).
-- Une cocina con pedidos: qué partida se sirvió de qué lote de guiso.
CREATE TABLE IF NOT EXISTS `preparacion_asignaciones` (
  `id`                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `preparacion_id`    INT UNSIGNED NOT NULL COMMENT 'FK -> preparaciones.id (tipo LOTE)',
  `pedido_partida_id` INT UNSIGNED NOT NULL COMMENT 'FK -> pedidos_partidas.id',
  `porciones`         INT UNSIGNED NOT NULL,
  `asignado_por`      INT UNSIGNED NOT NULL COMMENT 'FK -> usuarios.id',
  `asignado_en`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_asig_prep_partida` (`preparacion_id`, `pedido_partida_id`),
  KEY `idx_asig_partida` (`pedido_partida_id`),
  KEY `idx_asig_usuario` (`asignado_por`),
  CONSTRAINT `fk_asig_prep`    FOREIGN KEY (`preparacion_id`)    REFERENCES `preparaciones` (`id`)    ON DELETE RESTRICT,
  CONSTRAINT `fk_asig_partida` FOREIGN KEY (`pedido_partida_id`) REFERENCES `pedidos_partidas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_asig_usuario` FOREIGN KEY (`asignado_por`)      REFERENCES `usuarios` (`id`)         ON DELETE RESTRICT,
  CONSTRAINT `chk_asig_porciones` CHECK (`porciones` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Asignación de porciones de lotes de guiso a partidas de pedido (RN-12).';

-- Insumos calculados para una preparación (respuesta de GET /recetas/{id}/calculo).
-- Ya en unidad base, que es la que se envía a POST /consumos.
CREATE TABLE IF NOT EXISTS `insumos_calculados` (
  `id`             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `preparacion_id` INT UNSIGNED  NOT NULL COMMENT 'FK -> preparaciones.id',
  `ingrediente_id` INT UNSIGNED  NOT NULL COMMENT 'FK -> ingredientes.id',
  `cantidad`       DECIMAL(12,3) NOT NULL COMMENT 'Cantidad total para las porciones de la preparación',
  `unidad`         ENUM('kg','l','pza') NOT NULL COMMENT 'Unidad base del ingrediente',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ic_prep_ingrediente` (`preparacion_id`, `ingrediente_id`),
  KEY `idx_ic_ingrediente` (`ingrediente_id`),
  CONSTRAINT `fk_ic_prep`        FOREIGN KEY (`preparacion_id`) REFERENCES `preparaciones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ic_ingrediente` FOREIGN KEY (`ingrediente_id`) REFERENCES `ingredientes` (`id`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_ic_cantidad`   CHECK (`cantidad` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Insumos calculados por preparación (contrato de /calculo).';
