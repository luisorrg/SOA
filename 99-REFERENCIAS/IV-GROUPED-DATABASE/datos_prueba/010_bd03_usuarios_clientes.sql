-- =============================================================================
-- Datos de prueba 010 · BD-03 · usuarios y clientes
-- IDs 1..4 de usuarios son los que usan BD-01 y BD-02 en todos sus ejemplos.
-- Los hashes son de demostración y NO permiten iniciar sesión: crea usuarios
-- reales con POST /api/usuarios (genera el hash con bcrypt).
-- =============================================================================
SET NAMES utf8mb4;

INSERT IGNORE INTO `usuarios`
  (`id`, `rol_id`, `nombre`, `usuario`, `correo`, `telefono`, `password_hash`, `activo`) VALUES
  (1, 1, 'Propietaria', 'propietaria', 'propietaria@cocina.test', '6681000001', 'HASH_DEMO_NO_VALIDO', 1),
  (2, 2, 'Caja 1',      'caja1',       'caja1@cocina.test',       '6681000002', 'HASH_DEMO_NO_VALIDO', 1),
  (3, 3, 'Cocina 1',    'cocina1',     'cocina1@cocina.test',     '6681000003', 'HASH_DEMO_NO_VALIDO', 1),
  (4, 4, 'Almacén 1',   'almacen1',    'almacen1@cocina.test',    '6681000004', 'HASH_DEMO_NO_VALIDO', 0);

INSERT IGNORE INTO `clientes` (`id`, `nombre`, `correo`, `telefono`, `rfc`, `activo`) VALUES
  (1, 'Carlos Hernández', 'carlos.hdz@correo.test', '6682000001', 'HEMC900101ABC', 1),
  (2, 'Ana Martínez',     'ana.mtz@correo.test',    '6682000002', 'MARA920505XYZ', 1);
