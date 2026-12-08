import { Module } from '@nestjs/common';
import { EstadosPedidoModule } from './estados-pedido/estados-pedido.module.js';

@Module({
  imports: [EstadosPedidoModule],
})
export class AppModule {}
