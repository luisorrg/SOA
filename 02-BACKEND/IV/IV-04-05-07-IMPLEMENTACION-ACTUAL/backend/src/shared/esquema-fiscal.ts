import { Injectable, OnModuleInit } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { Database } from './database';

// Columnas fiscales que agrega la migración 100_bd03_clientes_datos_fiscales.sql.
// Si la base se instaló antes de esa migración, la API las agrega al iniciar
// (el usuario cocina_api tiene permiso ALTER sobre cocina_economica).
const COLUMNAS: ReadonlyArray<{ tabla: string; columna: string; definicion: string }> = [
  { tabla: 'clientes', columna: 'razon_social', definicion: "VARCHAR(180) NULL COMMENT 'Nombre fiscal tal como aparece en la constancia'" },
  { tabla: 'clientes', columna: 'regimen_fiscal', definicion: "VARCHAR(3) NULL COMMENT 'c_RegimenFiscal del SAT'" },
  { tabla: 'clientes', columna: 'codigo_postal', definicion: "CHAR(5) NULL COMMENT 'C.P. del domicilio fiscal'" },
  { tabla: 'clientes', columna: 'uso_cfdi', definicion: "VARCHAR(4) NULL COMMENT 'Uso del CFDI habitual (c_UsoCFDI)'" },
  { tabla: 'clientes', columna: 'actualizado_en', definicion: 'DATETIME(3) NULL ON UPDATE CURRENT_TIMESTAMP(3)' },
  { tabla: 'facturas', columna: 'codigo_postal_receptor', definicion: "CHAR(5) NULL COMMENT 'DomicilioFiscalReceptor'" },
];

@Injectable()
export class EsquemaFiscal implements OnModuleInit {
  private listo?: Promise<void>;

  constructor(private readonly db: Database) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.asegurar();
    } catch {
      // Si MySQL aún no responde, se reintenta en la primera solicitud.
    }
  }

  // Comprueba (una sola vez por proceso) que existan las columnas fiscales.
  asegurar(): Promise<void> {
    this.listo ??= this.revisar().catch((error: unknown) => {
      this.listo = undefined;
      throw error;
    });

    return this.listo;
  }

  private async revisar(): Promise<void> {
    await this.db.read(async (cn) => {
      const [filas] = await cn.query<(RowDataPacket & { tabla: string; columna: string })[]>(
        `SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('clientes', 'facturas')`,
      );

      const existentes = new Set(filas.map((fila) => `${fila.tabla}.${fila.columna}`));

      for (const { tabla, columna, definicion } of COLUMNAS) {
        if (existentes.has(`${tabla}.${columna}`)) {
          continue;
        }

        try {
          await cn.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`);
          console.warn(JSON.stringify({ servicio: 'cocina-economica', esquema: `${tabla}.${columna}`, estado: 'columna agregada' }));
        } catch (error) {
          // Otra instancia pudo agregarla al mismo tiempo.
          if ((error as { code?: string }).code !== 'ER_DUP_FIELDNAME') {
            throw error;
          }
        }
      }
    });
  }
}
