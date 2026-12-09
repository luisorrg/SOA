import { Global, Module } from '@nestjs/common';
import { IdempotenciaService } from '../comun/idempotencia.service.js';
import { mysqlProvider } from './mysql.provider.js';

/**
 * El pool y el control de idempotencia son compartidos por todos los módulos:
 * proveedores, compras y recepción deben hablar con la misma base.
 */
@Global()
@Module({
  providers: [mysqlProvider, IdempotenciaService],
  exports: [mysqlProvider, IdempotenciaService],
})
export class DatabaseModule {}
