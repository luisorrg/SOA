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
import { ORDEN_FEFO, aLote, lotesCalculadosSql, selectLote } from './lotes.sql.js';

/** Resumen de existencias de un ingrediente a partir de la fila agregada. */
function aExistencia(row: RowDataPacket) {
  const utilizable = Number(row.utilizable);
  const minimo = row.existenciaMinima === null ? null : Number(row.existenciaMinima);
  return {
    ingredienteId: row.ingredienteId,
    ingrediente: row.ingrediente,
    unidad: row.unidad,
    activo: Boolean(row.activo),
    controlaCaducidad: Boolean(row.controlaCaducidad),
    esBebida: Boolean(row.esBebida),
    existenciaMinima: minimo,
    // Solo cuenta lo que se puede usar hoy: los lotes vencidos no suman.
    utilizable,
    porVencer: Number(row.porVencer),
    vencido: Number(row.vencido),
    totalFisico: utilizable + Number(row.vencido),
    lotesUtilizables: Number(row.lotesUtilizables),
    lotesVencidos: Number(row.lotesVencidos),
    proximaCaducidad: row.proximaCaducidad ?? null,
    bajoMinimo: minimo !== null && utilizable < minimo,
  };
}

function consultaResumen(soloUno: boolean): string {
  return `
  SELECT i.id                 AS ingredienteId,
         i.nombre             AS ingrediente,
         i.unidad_base        AS unidad,
         i.activo,
         i.controla_caducidad AS controlaCaducidad,
         i.es_bebida          AS esBebida,
         i.existencia_minima  AS existenciaMinima,
         COALESCE(SUM(CASE WHEN e.estado_calculado IN ('UTILIZABLE','POR_VENCER') THEN e.saldo END), 0) AS utilizable,
         COALESCE(SUM(CASE WHEN e.estado_calculado = 'POR_VENCER' THEN e.saldo END), 0)                 AS porVencer,
         COALESCE(SUM(CASE WHEN e.estado_calculado = 'VENCIDO' THEN e.saldo END), 0)                    AS vencido,
         COUNT(CASE WHEN e.estado_calculado IN ('UTILIZABLE','POR_VENCER') THEN 1 END)                  AS lotesUtilizables,
         COUNT(CASE WHEN e.estado_calculado = 'VENCIDO' THEN 1 END)                                     AS lotesVencidos,
         DATE_FORMAT(MIN(CASE WHEN e.estado_calculado IN ('UTILIZABLE','POR_VENCER') THEN e.fecha_caducidad END),
                     '%Y-%m-%d')                                                                        AS proximaCaducidad
    FROM ingredientes i
    LEFT JOIN ${lotesCalculadosSql()} e ON e.ingrediente_id = i.id
   ${soloUno ? 'WHERE i.id = ?' : '{{WHERE}}'}
   GROUP BY i.id, i.nombre, i.unidad_base, i.activo, i.controla_caducidad, i.es_bebida, i.existencia_minima`;
}

@Controller('api/existencias')
export class ExistenciasRouter {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // GET /api/existencias?soloActivos=true&bajoMinimo=true&conVencidos=true&q=texto
  // Saldo por ingrediente. Los lotes vencidos se separan del saldo utilizable.
  @Get()
  async listar(
    @Query('soloActivos') soloActivos?: string,
    @Query('bajoMinimo') bajoMinimo?: string,
    @Query('conVencidos') conVencidos?: string,
    @Query('q') q?: string,
  ) {
    for (const [nombre, valor] of Object.entries({ soloActivos, bajoMinimo, conVencidos })) {
      if (valor !== undefined && valor !== 'true' && valor !== 'false') {
        throw new BadRequestException(`${nombre} debe ser true o false`);
      }
    }

    const where: string[] = [];
    const params: string[] = [];
    // Por defecto se muestran solo ingredientes activos.
    if (soloActivos !== 'false') where.push('i.activo = 1');
    if (q?.trim()) {
      where.push('i.nombre LIKE ?');
      params.push(`%${q.trim()}%`);
    }

    const sql =
      consultaResumen(false).replace('{{WHERE}}', where.length ? `WHERE ${where.join(' AND ')}` : '') +
      ' ORDER BY i.nombre';
    const [rows] = await this.db.execute<RowDataPacket[]>(sql, params);

    let resultado = rows.map(aExistencia);
    if (bajoMinimo === 'true') resultado = resultado.filter((e) => e.bajoMinimo);
    if (conVencidos === 'true') resultado = resultado.filter((e) => e.lotesVencidos > 0);
    return resultado;
  }

  // GET /api/existencias/:ingredienteId?incluirAgotados=true
  // Saldo del ingrediente y detalle por lote en orden FEFO.
  @Get(':ingredienteId')
  async porIngrediente(
    @Param('ingredienteId', ParseIntPipe) ingredienteId: number,
    @Query('incluirAgotados') incluirAgotados?: string,
  ) {
    const [resumen] = await this.db.execute<RowDataPacket[]>(consultaResumen(true), [ingredienteId]);
    if (!resumen.length) throw new NotFoundException('Ingrediente no encontrado');

    const [lotes] = await this.db.execute<RowDataPacket[]>(
      `${selectLote()}
        WHERE e.ingrediente_id = ?${incluirAgotados === 'true' ? '' : ` AND e.estado_calculado <> 'AGOTADO'`}
        ORDER BY ${ORDEN_FEFO}`,
      [ingredienteId],
    );

    return { ...aExistencia(resumen[0]), lotes: lotes.map(aLote) };
  }
}
