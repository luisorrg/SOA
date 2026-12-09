import { Module } from '@nestjs/common';
import { mysqlProvider } from '../database/mysql.provider.js';
import { ConsumosRouter } from './consumos.router.js';
import { ConteosRouter } from './conteos.router.js';
import { MovimientosRouter } from './movimientos.router.js';
import { MovimientosService } from './movimientos.service.js';

/**
 * IV-02 · Movimientos, lotes y caducidad.
 * Se exporta MovimientosService para que BD-01 (preparaciones) y BD-03 (ventas) puedan
 * pedir consumos dentro del mismo proceso sin pasar por HTTP, si el equipo lo prefiere.
 */
@Module({
  controllers: [MovimientosRouter, ConsumosRouter, ConteosRouter],
  providers: [mysqlProvider, MovimientosService],
  exports: [MovimientosService],
})
export class MovimientosModule {}
