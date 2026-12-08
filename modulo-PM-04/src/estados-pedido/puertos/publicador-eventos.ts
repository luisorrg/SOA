import { EstadoPedido } from '../dominio/estado-pedido.js';

/**
 * Evento que se emite después de cada cambio de estado confirmado.
 * Posibles consumidores (a acordar en DA-03):
 *  - PM-06 Preparación: al entrar a EN_PREPARACION (descuento de insumos) o al cancelar con `afectaInventario`.
 *  - IV-04 Ventas: al llegar a ENTREGADO (generar la venta).
 */
export interface EventoCambioEstadoPedido {
  tipo: 'pedido.estado_cambiado';
  pedidoId: number;
  historialId: number;
  estadoAnterior: EstadoPedido;
  estadoNuevo: EstadoPedido;
  afectaInventario: boolean;
  motivo: string | null;
  usuarioId: number;
  fecha: string; // ISO-8601
}

export interface PublicadorEventosPedido {
  publicar(evento: EventoCambioEstadoPedido): Promise<void>;
}

export const PUBLICADOR_EVENTOS_PEDIDO = Symbol('PUBLICADOR_EVENTOS_PEDIDO');
