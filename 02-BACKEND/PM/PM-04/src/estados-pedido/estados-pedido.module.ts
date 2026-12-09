import { Module } from '@nestjs/common';
import { mysqlProvider } from '../database/mysql.provider.js';
import { EstadosPedidoController } from './estados-pedido.controller.js';
import { EstadosPedidoService } from './estados-pedido.service.js';
import { PublicadorEventosPedidoMemoria } from './infraestructura/memoria/publicador-eventos.memoria.js';
import { RepositorioEstadosPedidoMemoria } from './infraestructura/memoria/repositorio-estados.memoria.js';
import { RepositorioEstadosPedidoMysql } from './infraestructura/mysql/repositorio-estados.mysql.js';
import { PUBLICADOR_EVENTOS_PEDIDO } from './puertos/publicador-eventos.js';
import { REPOSITORIO_ESTADOS_PEDIDO } from './puertos/repositorio-estados.js';

// USE_REAL_DB=false conserva los pedidos de ejemplo en memoria (solo para pruebas aisladas).
// Por defecto se usan las tablas reales `pedidos` y `pedidos_historial` de MySQL.
const usarMemoria = process.env.USE_REAL_DB === 'false';

@Module({
  controllers: [EstadosPedidoController],
  providers: [
    EstadosPedidoService,
    ...(usarMemoria ? [] : [mysqlProvider]),
    {
      provide: REPOSITORIO_ESTADOS_PEDIDO,
      useClass: usarMemoria ? RepositorioEstadosPedidoMemoria : RepositorioEstadosPedidoMysql,
    },
    { provide: PUBLICADOR_EVENTOS_PEDIDO, useClass: PublicadorEventosPedidoMemoria },
  ],
  exports: [EstadosPedidoService],
})
export class EstadosPedidoModule {}
