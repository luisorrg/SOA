import { Module } from '@nestjs/common';
import { MovimientosModule } from './movimientos/movimientos.module.js';

@Module({ imports: [MovimientosModule] })
export class AppModule {}
