import { Module } from '@nestjs/common';
import { EstadosPedidoController } from './estados-pedido.controller.js';
import { EstadosPedidoService } from './estados-pedido.service.js';
import { PublicadorEventosPedidoMemoria } from './infraestructura/memoria/publicador-eventos.memoria.js';
import { RepositorioEstadosPedidoMemoria } from './infraestructura/memoria/repositorio-estados.memoria.js';
import { PUBLICADOR_EVENTOS_PEDIDO } from './puertos/publicador-eventos.js';
import { REPOSITORIO_ESTADOS_PEDIDO } from './puertos/repositorio-estados.js';

@Module({
  controllers: [EstadosPedidoController],
  providers: [
    EstadosPedidoService,

    // Implementaciones temporales. Al tener las tablas de BD-01 se cambia `useClass`
    // por el repositorio MySQL; el resto del módulo no se modifica.
    { provide: REPOSITORIO_ESTADOS_PEDIDO, useClass: RepositorioEstadosPedidoMemoria },
    { provide: PUBLICADOR_EVENTOS_PEDIDO, useClass: PublicadorEventosPedidoMemoria },
  ],
  exports: [EstadosPedidoService],
})
export class EstadosPedidoModule {}
