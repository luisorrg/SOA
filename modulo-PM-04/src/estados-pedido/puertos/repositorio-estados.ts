import { EstadoPedido, RolUsuario } from '../dominio/estado-pedido.js';

/** Vista mínima del pedido que necesita este módulo. El resto lo administra PM-03. */
export interface PedidoResumen {
  id: number;
  estado: EstadoPedido;
  actualizadoEn: Date;
}

/** Un registro del historial de estados (tabla `pedido_historial_estado`, ver database/). */
export interface RegistroHistorial {
  id: number;
  pedidoId: number;
  estadoAnterior: EstadoPedido | null;
  estadoNuevo: EstadoPedido;
  motivo: string | null;
  usuarioId: number;
  rolUsuario: RolUsuario | null;
  claveIdempotencia: string | null;
  fecha: Date;
}

export interface NuevaTransicion {
  pedidoId: number;
  estadoAnterior: EstadoPedido;
  estadoNuevo: EstadoPedido;
  motivo: string | null;
  usuarioId: number;
  rolUsuario: RolUsuario;
  claveIdempotencia: string | null;
}

/**
 * Acceso a datos del módulo. Hoy se usa la implementación en memoria;
 * cuando BD-01 publique las migraciones se agrega la de MySQL con este mismo contrato.
 */
export interface RepositorioEstadosPedido {
  obtenerPedido(pedidoId: number): Promise<PedidoResumen | null>;

  /**
   * Debe ser ATÓMICA (una transacción):
   *  1. `UPDATE pedido SET estado = :nuevo WHERE id = :id AND estado = :anterior`
   *  2. `INSERT` en el historial.
   * Si el UPDATE no afecta filas (otro usuario se adelantó) devuelve `null` y no inserta nada.
   */
  registrarTransicion(t: NuevaTransicion): Promise<RegistroHistorial | null>;

  listarHistorial(pedidoId: number): Promise<RegistroHistorial[]>;

  /** Para reintentos: si la clave ya se usó en este pedido, devuelve el registro original. */
  buscarPorClaveIdempotencia(pedidoId: number, clave: string): Promise<RegistroHistorial | null>;
}

export const REPOSITORIO_ESTADOS_PEDIDO = Symbol('REPOSITORIO_ESTADOS_PEDIDO');
