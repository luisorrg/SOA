
import { Module } from '@nestjs/common';
import { PedidosController } from './pedidos.controller.js';
import { PedidosService } from './pedidos.service.js';
import { DatabaseModule } from '../database/mysql.provider.js';

@Module({
  imports: [DatabaseModule],
  controllers: [PedidosController],
  providers: [PedidosService],
})
export class PedidosModule {}
