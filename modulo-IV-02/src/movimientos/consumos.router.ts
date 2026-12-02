import { Body, Controller, Headers, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MovimientosService } from './movimientos.service.js';
import { responder } from './respuesta.js';
import { exigirLlave, parsearConsumo } from './validacion.js';

/**
 * Consumos de inventario por FEFO. Lo llaman:
 *  - BD-01 al confirmar una preparación (INT-01), con la llave prep-{id}.
 *  - BD-03 al quedar pagada una venta con bebida de reventa (INT-06), con la llave venta-{id}-bebidas.
 *
 * Se publica en /api/consumos y también en /consumos, que es como lo nombran los README de BD-01 y BD-03.
 */
@Controller(['api/consumos', 'consumos'])
export class ConsumosRouter {
  constructor(private readonly servicio: MovimientosService) {}

  // POST /api/consumos
  @Post()
  async consumir(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarConsumo(clave, parsearConsumo(body)));
  }
}
