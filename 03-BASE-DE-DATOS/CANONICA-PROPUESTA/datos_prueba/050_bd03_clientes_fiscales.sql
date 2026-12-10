-- =============================================================================
-- Datos de prueba 050 · BD-03 · datos fiscales de clientes
-- Requiere la migración 100_bd03_clientes_datos_fiscales.sql.
-- RFC, razones sociales y domicilios son ficticios, solo para pruebas.
-- =============================================================================
SET NAMES utf8mb4;

UPDATE `clientes`
SET `razon_social` = 'CARLOS HERNANDEZ MENDEZ', `regimen_fiscal` = '612', `codigo_postal` = '81240', `uso_cfdi` = 'G03'
WHERE `id` = 1 AND `razon_social` IS NULL;

UPDATE `clientes`
SET `razon_social` = 'ANA MARTINEZ RAMOS', `regimen_fiscal` = '605', `codigo_postal` = '81220', `uso_cfdi` = 'S01'
WHERE `id` = 2 AND `razon_social` IS NULL;

-- Un cliente persona moral (RFC de 12 caracteres) para probar facturas a empresas.
INSERT IGNORE INTO `clientes`
  (`id`, `nombre`, `correo`, `telefono`, `rfc`, `razon_social`, `regimen_fiscal`, `codigo_postal`, `uso_cfdi`, `activo`) VALUES
  (3, 'Distribuidora del Valle', 'compras@delvalle.test', '6682000003', 'DVA150310QH1', 'DISTRIBUIDORA DEL VALLE', '601', '81200', 'G03', 1);
