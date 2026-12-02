import { Module } from '@nestjs/common';
import { mysqlProvider } from '../database/mysql.provider.js';
import { UnidadesRouter } from './unidades.router.js';
import { IngredientesRouter } from './ingredientes.router.js';
import { ExistenciasRouter } from './existencias.router.js';
import { LotesRouter } from './lotes.router.js';

@Module({
  controllers: [UnidadesRouter, IngredientesRouter, ExistenciasRouter, LotesRouter],
  providers: [mysqlProvider],
})
export class InventarioModule {}
