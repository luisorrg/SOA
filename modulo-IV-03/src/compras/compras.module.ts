import { Module } from '@nestjs/common';
import { ComprasRepositorio } from './compras.repositorio.js';
import { ComprasRouter } from './compras.router.js';
import { ComprasService } from './compras.service.js';

@Module({
  controllers: [ComprasRouter],
  providers: [ComprasService, ComprasRepositorio],
})
export class ComprasModule {}
