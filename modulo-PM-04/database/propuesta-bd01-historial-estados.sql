-- ============================================================================
-- PM-04 · Estados de pedidos — PROPUESTA PARA REVISIÓN CON BD-01 (Yamileth)
-- MySQL 8.0+
--
-- No es la migración oficial: BD-01 es dueña del esquema. Este archivo describe
-- lo que necesita el servicio de estados para que se integre en sus migraciones.
-- Supone que ya existen `pedido` (BD-01) y `usuario` (BD-03); ajustar nombres si difieren.
-- ============================================================================

-- 1) Estado actual en la tabla de pedidos (si BD-01 no lo tiene ya)
ALTER TABLE pedido
  ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO',
  ADD COLUMN estado_actualizado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD CONSTRAINT chk_pedido_estado
    CHECK (estado IN ('REGISTRADO', 'EN_PREPARACION', 'LISTO', 'ENTREGADO', 'CANCELADO')),
  ADD INDEX idx_pedido_estado (estado);

-- 2) Historial de cambios de estado (solo inserciones; nunca se actualiza ni se borra)
CREATE TABLE pedido_historial_estado (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pedido_id           INT UNSIGNED NOT NULL,            -- mismo tipo que pedido.id
  estado_anterior     VARCHAR(20)  NULL,                -- NULL solo para el registro de creación, si se decide guardarlo
  estado_nuevo        VARCHAR(20)  NOT NULL,
  motivo              VARCHAR(255) NULL,                -- obligatorio en cancelaciones (lo valida el servicio)
  usuario_id          INT UNSIGNED NOT NULL,            -- mismo tipo que usuario.id
  rol_usuario         VARCHAR(30)  NULL,                -- rol con el que actuó, por auditoría
  clave_idempotencia  VARCHAR(64)  NULL,                -- evita duplicar ante reintentos
  fecha               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  CONSTRAINT fk_hist_pedido  FOREIGN KEY (pedido_id)  REFERENCES pedido(id),
  CONSTRAINT fk_hist_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id),
  CONSTRAINT chk_hist_estado_nuevo
    CHECK (estado_nuevo IN ('REGISTRADO', 'EN_PREPARACION', 'LISTO', 'ENTREGADO', 'CANCELADO')),
  CONSTRAINT uq_hist_idempotencia UNIQUE (pedido_id, clave_idempotencia), -- MySQL admite varios NULL
  INDEX idx_hist_pedido_fecha (pedido_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 3) Cómo lo usará el servicio (dentro de UNA transacción):
--
--   START TRANSACTION;
--   UPDATE pedido
--      SET estado = :nuevo, estado_actualizado_en = CURRENT_TIMESTAMP(3)
--    WHERE id = :pedido_id AND estado = :anterior;      -- 0 filas => otro usuario se adelantó -> 409
--   INSERT INTO pedido_historial_estado
--          (pedido_id, estado_anterior, estado_nuevo, motivo, usuario_id, rol_usuario, clave_idempotencia)
--   VALUES (:pedido_id, :anterior, :nuevo, :motivo, :usuario_id, :rol, :clave);
--   COMMIT;

-- 4) Datos de prueba sugeridos: pedidos en cada estado (como los del repositorio en memoria)
--    para que QA-01 pueda probar todas las transiciones.
