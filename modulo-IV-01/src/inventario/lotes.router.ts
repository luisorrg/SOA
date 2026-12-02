import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { ESTADOS_LOTE, ORDEN_FEFO, aLote, selectLote } from './lotes.sql.js';
import type { EstadoLote } from './lotes.sql.js';

@Controller('api/lotes')
export class LotesRouter {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // GET /api/lotes?ingredienteId=4&estado=VENCIDO&incluirAgotados=true
  // Orden FEFO (primero lo que caduca antes). Por defecto no devuelve lotes AGOTADOS.
  @Get()
  async listar(
    @Query('ingredienteId') ingredienteId?: string,
    @Query('estado') estado?: string,
    @Query('incluirAgotados') incluirAgotados?: string,
  ) {
    const where: string[] = [];
    const params: (string | number)[] = [];

    if (ingredienteId !== undefined) {
      const id = Number(ingredienteId);
      if (!Number.isInteger(id) || id <= 0) throw new BadRequestException('ingredienteId debe ser un entero positivo');
      where.push('e.ingrediente_id = ?');
      params.push(id);
    }

    if (estado !== undefined) {
      const valor = estado.toUpperCase() as EstadoLote;
      if (!ESTADOS_LOTE.includes(valor)) {
        throw new BadRequestException(`estado debe ser uno de: ${ESTADOS_LOTE.join(', ')}`);
      }
      where.push('e.estado_calculado = ?');
      params.push(valor);
    } else if (incluirAgotados !== 'true') {
      where.push(`e.estado_calculado <> 'AGOTADO'`);
    }

    const [rows] = await this.db.execute<RowDataPacket[]>(
      `${selectLote()}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${ORDEN_FEFO}`,
      params,
    );
    return rows.map(aLote);
  }

  // GET /api/lotes/:id
  @Get(':id')
  async obtener(@Param('id', ParseIntPipe) id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(`${selectLote()} WHERE e.id = ?`, [id]);
    if (!rows.length) throw new NotFoundException('Lote no encontrado');
    return aLote(rows[0]);
  }
}
