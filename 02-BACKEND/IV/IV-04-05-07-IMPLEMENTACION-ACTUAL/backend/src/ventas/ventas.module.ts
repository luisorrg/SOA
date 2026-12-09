import { Module } from '@nestjs/common';
import { VentasController } from './ventas.controller';
import { VentasService } from './ventas.service';

// Registra los componentes del módulo de ventas y pagos.
@Module({
  controllers: [VentasController],
  providers: [VentasService],
})
export class VentasModule {}