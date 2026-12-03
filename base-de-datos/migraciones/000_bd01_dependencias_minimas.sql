SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- -----------------------------------------------------------------------------
-- 1) usuarios (dueño: BD-03, servicio S1)
--    Contrato mínimo con el que trabaja BD-01:
--    id (PK), nombre, usuario, activo. Si BD-03 agrega columnas NOT NULL sin
--    valor por defecto, omite este archivo y usa la migración de BD-03.
-- -----------------------------------------------------------------------------
SET @existe = (SELECT COUNT(*) FROM information_schema.TABLES
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios');

SET @ddl = IF(@existe = 0,
  'CREATE TABLE `usuarios` (
     `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
     `nombre`     VARCHAR(120)  NOT NULL,
     `usuario`    VARCHAR(60)   NOT NULL,
     `activo`     TINYINT(1)    NOT NULL DEFAULT 1,
     `creado_en`  DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
     PRIMARY KEY (`id`),
     UNIQUE KEY `uk_usuarios_usuario` (`usuario`)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci',
  'SELECT ''usuarios'' AS tabla, ''ya existe en la instancia: BD-01 no la modifica'' AS nota');

PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @seed = IF(@existe = 0,
  'INSERT INTO `usuarios` (`id`, `nombre`, `usuario`, `activo`) VALUES
     (1, ''Propietaria'',  ''propietaria'', 1),
     (2, ''Caja 1'',       ''caja1'',       1),
     (3, ''Cocina 1'',     ''cocina1'',     1),
     (4, ''Almacén 1'',    ''almacen1'',    0)',
  'SELECT ''usuarios'' AS tabla, ''filas de prueba omitidas: ya hay datos de BD-03'' AS nota');

PREPARE stmt FROM @seed; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 2) ingredientes (dueño: BD-02, servicio S6)
--    Contrato mínimo: id (PK), nombre, unidad_base ('kg' | 'l' | 'pza'), activo.
--    Los ids 4, 5 y 9 coinciden con los ejemplos del contrato DA-03 / YAML:
--      4 = Carne de cerdo, 5 = Carne molida, 9 = Chile guajillo.
-- -----------------------------------------------------------------------------
SET @existe = (SELECT COUNT(*) FROM information_schema.TABLES
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ingredientes');

SET @ddl = IF(@existe = 0,
  'CREATE TABLE `ingredientes` (
     `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
     `nombre`      VARCHAR(120)  NOT NULL,
     `unidad_base` ENUM(''kg'',''l'',''pza'') NOT NULL,
     `activo`      TINYINT(1)    NOT NULL DEFAULT 1,
     `creado_en`   DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
     PRIMARY KEY (`id`),
     KEY `idx_ingredientes_nombre` (`nombre`)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci',
  'SELECT ''ingredientes'' AS tabla, ''ya existe en la instancia: BD-01 no la modifica'' AS nota');

PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @seed = IF(@existe = 0,
  'INSERT INTO `ingredientes` (`id`, `nombre`, `unidad_base`, `activo`) VALUES
     (1,  ''Tortilla'',            ''pza'', 1),
     (2,  ''Pan de hamburguesa'',  ''pza'', 1),
     (3,  ''Papa'',                ''kg'',  1),
     (4,  ''Carne de cerdo'',      ''kg'',  1),
     (5,  ''Carne molida de res'',  ''kg'',  1),
     (6,  ''Maíz pozolero'',       ''kg'',  1),
     (7,  ''Jitomate'',            ''kg'',  1),
     (8,  ''Cebolla'',             ''kg'',  1),
     (9,  ''Chile guajillo'',      ''kg'',  1),
     (10, ''Aceite vegetal'',      ''l'',   1),
     (11, ''Sal'',                 ''kg'',  1),
     (12, ''Lechuga'',             ''kg'',  1),
     (13, ''Queso amarillo'',      ''kg'',  1),
     (14, ''Agua'',                ''l'',   1),
     (15, ''Nopales'',             ''kg'',  1),
     (16, ''Chicharrón de cerdo'', ''kg'',  1)',
  'SELECT ''ingredientes'' AS tabla, ''filas de prueba omitidas: ya hay datos de BD-02'' AS nota');

PREPARE stmt FROM @seed; EXECUTE stmt; DEALLOCATE PREPARE stmt;
