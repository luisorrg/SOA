import { Module } from '@nestjs/common';
import { LockService } from '../comun/locks.js';
import { Iv02Client } from '../iv02/iv02.client.js';
import { ComprasRepositorio } from './compras.repositorio.js';
import { ComprasRouter } from './compras.router.js';
import { ComprasService } from './compras.service.js';

@Module({
  controllers: [ComprasRouter],
  providers: [ComprasService, ComprasRepositorio, Iv02Client, LockService],
})
export class ComprasModule {}
