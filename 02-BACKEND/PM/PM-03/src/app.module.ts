import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/mysql.provider.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
@Module({ imports: [DatabaseModule, PedidosModule] })
export class AppModule {}
