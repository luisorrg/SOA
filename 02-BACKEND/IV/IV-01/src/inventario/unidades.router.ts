import { Controller, Get, Inject } from '@nestjs/common';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';

@Controller('api/unidades')
export class UnidadesRouter {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // GET /api/unidades  -> catálogo fijo (kg, g, l, ml, pza) con su factor a unidad base
  @Get()
  async listar() {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT clave, nombre, magnitud,
              unidad_base   AS unidadBase,
              factor_a_base AS factorABase
         FROM unidades
        ORDER BY magnitud, factor_a_base DESC`,
    );
    return rows;
  }
}
