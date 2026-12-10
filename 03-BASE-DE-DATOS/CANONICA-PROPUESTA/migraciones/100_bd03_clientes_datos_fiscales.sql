-- =============================================================================
-- 100_bd03_clientes_datos_fiscales.sql
-- Módulo: S1/S8 · Datos fiscales de clientes y receptor de facturas
-- Depende de: 010 (clientes), 090 (facturas).
--
-- Agrega lo que pide una factura CFDI 4.0 para el receptor: razón social,
-- régimen fiscal, código postal del domicilio fiscal y uso del CFDI.
-- Es idempotente: se puede ejecutar varias veces. La API agrupada (IV-04/05/07)
-- también agrega estas columnas al iniciar si la base se instaló antes.
-- =============================================================================
SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS agregar_columna_si_falta;
DELIMITER $$
CREATE PROCEDURE agregar_columna_si_falta(IN tabla VARCHAR(64), IN columna VARCHAR(64), IN definicion VARCHAR(255))
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tabla AND COLUMN_NAME = columna
  ) THEN
    SET @sentencia = CONCAT('ALTER TABLE `', tabla, '` ADD COLUMN `', columna, '` ', definicion);
    PREPARE paso FROM @sentencia;
    EXECUTE paso;
    DEALLOCATE PREPARE paso;
  END IF;
END$$
DELIMITER ;

CALL agregar_columna_si_falta('clientes', 'razon_social',   'VARCHAR(180) NULL COMMENT ''Nombre fiscal tal como aparece en la constancia''');
CALL agregar_columna_si_falta('clientes', 'regimen_fiscal', 'VARCHAR(3) NULL COMMENT ''c_RegimenFiscal del SAT''');
CALL agregar_columna_si_falta('clientes', 'codigo_postal',  'CHAR(5) NULL COMMENT ''C.P. del domicilio fiscal''');
CALL agregar_columna_si_falta('clientes', 'uso_cfdi',       'VARCHAR(4) NULL COMMENT ''Uso del CFDI habitual (c_UsoCFDI)''');
CALL agregar_columna_si_falta('clientes', 'actualizado_en', 'DATETIME(3) NULL ON UPDATE CURRENT_TIMESTAMP(3)');
CALL agregar_columna_si_falta('facturas', 'codigo_postal_receptor', 'CHAR(5) NULL COMMENT ''DomicilioFiscalReceptor''');

DROP PROCEDURE IF EXISTS agregar_columna_si_falta;
