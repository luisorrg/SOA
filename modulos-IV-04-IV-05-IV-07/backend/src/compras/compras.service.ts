import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Database } from '../shared/database';
import type { CompraDetallada, FiltroCompras, ReporteCompras } from './compras.dto';
import { construirCriteriosCompras, consultarCompras, consultarDetalleCompra } from './compras.repository';

/**
 * Valida el intervalo de fechas antes de construir los criterios de consulta.
 */
export function criteriosCompras(filtro: FiltroCompras) {
  if (filtro.desde && filtro.hasta && filtro.desde > filtro.hasta) {
    throw new BadRequestException('La fecha inicial debe ser anterior o igual a la final.');
  }

  return construirCriteriosCompras(filtro);
}

/**
 * Coordina las consultas del módulo de compras y delega
 * el acceso a datos al repositorio.
 */
@Injectable()
export class ComprasService {
  constructor(private readonly db: Database) {}

  async consultar(filtro: FiltroCompras): Promise<ReporteCompras> {
    const criterios = criteriosCompras(filtro);

    return consultarCompras(this.db, filtro, criterios);
  }

  async detalle(id: number): Promise<CompraDetallada> {
    const compra = await consultarDetalleCompra(this.db, id);

    if (!compra) {
      throw new NotFoundException('La compra no existe.');
    }

    return compra;
  }
}