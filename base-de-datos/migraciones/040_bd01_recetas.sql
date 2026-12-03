SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `recetas` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `platillo_id`     INT UNSIGNED    NOT NULL COMMENT 'FK -> platillos.id. UNIQUE.',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 1,
  `rendimiento_porciones` INT UNSIGNED NOT NULL COMMENT 'Porciones que rinde la receta base',
  `actualizado_por` INT UNSIGNED    NULL COMMENT 'FK -> usuarios.id (BD-03)',
  `actualizado_en`  DATETIME(3)     NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `creado_en`       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_receta_platillo` (`platillo_id`),
  KEY `idx_receta_platillo` (`platillo_id`),
  CONSTRAINT `fk_receta_platillo` FOREIGN KEY (`platillo_id`)
    REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_receta_actualizado_por` FOREIGN KEY (`actualizado_por`)
    REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_receta_rendimiento` CHECK (`rendimiento_porciones` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Recetas. Una por platillo; bebidas no tienen receta (RN-15).';

-- -----------------------------------------------------------------------------
-- Ingredientes de cada receta. El orden es el que la receta define; el campo
-- `id` es PK para permitir UPDATE individual; `cantidad` y `unidad` son las
-- cantidades necesarias POR LOTE (para rendimiento_porciones).
-- Nota: bebidas (tipo BEBIDA) NO tendrán filas en esta tabla (RN-15).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `receta_ingredientes` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `receta_id`       INT UNSIGNED    NOT NULL COMMENT 'FK -> recetas.id',
  `ingrediente_id`  INT UNSIGNED    NOT NULL COMMENT 'FK -> ingredientes.id (BD-02)',
  `cantidad`        DECIMAL(10,3)   NOT NULL COMMENT 'Cantidad necesaria por lote',
  `unidad`          ENUM('kg','g','l','ml','pza') NOT NULL,
  `orden`           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_receta_ingr` (`receta_id`, `ingrediente_id`),
  KEY `idx_ri_ingrediente` (`ingrediente_id`),
  KEY `idx_ri_orden` (`receta_id`, `orden`),
  CONSTRAINT `fk_ri_receta` FOREIGN KEY (`receta_id`)
    REFERENCES `recetas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ri_ingrediente` FOREIGN KEY (`ingrediente_id`)
    REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_ri_cantidad` CHECK (`cantidad` > 0),
  CONSTRAINT `chk_ri_unidad` CHECK (`unidad` IN ('kg','g','l','ml','pza'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Ingredientes por receta. Cantidades por lote (para rendimiento_porciones).';

-- -----------------------------------------------------------------------------
-- Preparaciones: lotes de guiso o preparación individual por pedido.
-- Cada preparación tiene tipo (LOTE o PEDIDO), porciones producidas, estado
-- (CONSUMIDA, REQUIERE_DECISION, EN_ESPERA, DESCARTADA) y referencia a receta.
-- Las preparaciones LOTE descuentan inventario vía POST /consumos (INT-01).
-- Las preparaciones PEDIDO son creadas automáticamente al pasar un pedido a
-- EN_PREPARACION (por cada partida individual tipo INDIVIDUAL).
-- El CHECK complejo fue removido porque MySQL no permite referencias de FK en
-- CHECK constraints. La validación se hará en el backend (NestJS) por tipo.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `preparaciones` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tipo`           ENUM('LOTE','PEDIDO') NOT NULL,
  `platillo_id`    INT UNSIGNED      NOT NULL COMMENT 'FK -> platillos.id',
  `pedido_id`      INT UNSIGNED      NULL COMMENT 'FK -> pedidos.id. NULO para LOTE; llenado para PEDIDO.',
  `receta_id`      INT UNSIGNED      NULL COMMENT 'FK -> recetas.id. NULO si tipo=PEDIDO o bebida.',
  `porciones`      INT UNSIGNED      NOT NULL DEFAULT 0 COMMENT 'Total producido; para GUISO inicial y saldo tras asignaciones.',
  `porciones_disponibles` INT UNSIGNED NULL DEFAULT NULL COMMENT 'Saldo actual de porciones tras asignaciones a pedidos (RN-12). Solo GUISO.',
  `estado`         ENUM('CONSUMIDA','REQUIERE_DECISION','EN_ESPERA','DESCARTADA') NOT NULL DEFAULT 'CONSUMIDA',
  `registrado_por` INT UNSIGNED      NOT NULL COMMENT 'FK -> usuarios.id (BD-03)',
  `registrado_en`  DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `actualizado_en` DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_prep_platillo` (`platillo_id`),
  KEY `idx_prep_pedido` (`pedido_id`),
  KEY `idx_prep_tipo` (`tipo`),
  KEY `idx_prep_estado` (`estado`),
  CONSTRAINT `fk_prep_platillo` FOREIGN KEY (`platillo_id`)
    REFERENCES `platillos` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_prep_pedido` FOREIGN KEY (`pedido_id`)
    REFERENCES `pedidos` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_prep_receta` FOREIGN KEY (`receta_id`)
    REFERENCES `recetas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_prep_registrado_por` FOREIGN KEY (`registrado_por`)
    REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Preparaciones. Lotes de guiso (PM-06) o individuales por pedido.';

-- -----------------------------------------------------------------------------
-- Insumos calculados para una preparación (respuesta de GET /recetas/{id}/calculo).
-- Este es un registro temporal que devuelve el backend al cliente; no es una tabla
-- de persistencia obligatoria, pero la definimos para documentar la firma del
-- contrato y que QA pueda validar el tipo/estructura en los casos de prueba.
-- Si eliges no persistirlo, omite el bloque o coméntalo.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `insumos_calculados` (
  `id`             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `preparacion_id` INT UNSIGNED NOT NULL COMMENT 'FK -> preparaciones.id',
  `ingrediente_id` INT UNSIGNED NOT NULL COMMENT 'FK -> ingredientes.id',
  `nombre`         VARCHAR(120) NOT NULL,
  `cantidad`       DECIMAL(10,3) NOT NULL COMMENT 'Cantidad total necesaria para N porciones',
  `unidad`         ENUM('kg','g','l','ml','pza') NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ic_prep` (`preparacion_id`),
  KEY `idx_ic_ingrediente` (`ingrediente_id`),
  CONSTRAINT `fk_ic_prep` FOREIGN KEY (`preparacion_id`)
    REFERENCES `preparaciones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ic_ingrediente` FOREIGN KEY (`ingrediente_id`)
    REFERENCES `ingredientes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='S5 · Insumos calculados (para /calculo endpoint). Documenta firma de contrato.';
