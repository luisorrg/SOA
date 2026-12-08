import { Injectable, Logger } from '@nestjs/common';
import { EventoCambioEstadoPedido, PublicadorEventosPedido } from '../../puertos/publicador-eventos.js';

/**
 * Publicador TEMPORAL: registra el evento en el log y lo guarda en memoria.
 * Se sustituirá por la integración que se acuerde en DA-03 (llamada HTTP a PM-06/IV-04,
 * cola de mensajes, etc.) sin tocar el servicio.
 */
@Injectable()
export class PublicadorEventosPedidoMemoria implements PublicadorEventosPedido {
  private readonly logger = new Logger('EventosPedido');
  readonly publicados: EventoCambioEstadoPedido[] = [];

  async publicar(evento: EventoCambioEstadoPedido): Promise<void> {
    this.publicados.push(evento);
    this.logger.log(
      `Pedido ${evento.pedidoId}: ${evento.estadoAnterior} -> ${evento.estadoNuevo}` +
        (evento.afectaInventario ? ' (afecta inventario)' : ''),
    );
  }
}
