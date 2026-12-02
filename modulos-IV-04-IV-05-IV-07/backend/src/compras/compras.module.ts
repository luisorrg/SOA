import { Module } from '@nestjs/common';
import { ComprasController } from './compras.controller';
import { ComprasService } from './compras.service';

// Registra el controlador y el servicio del módulo de compras.
@Module({
  controllers: [ComprasController],
  providers: [ComprasService],
})
export class ComprasModule {}