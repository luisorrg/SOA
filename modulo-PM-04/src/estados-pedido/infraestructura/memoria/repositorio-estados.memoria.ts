import { Injectable } from '@nestjs/common';
import { EstadoPedido } from '../../dominio/estado-pedido.js';
import {
  NuevaTransicion,
  PedidoResumen,
  RegistroHistorial,
  RepositorioEstadosPedido,
} from '../../puertos/repositorio-estados.js';

/**
 * Implementación TEMPORAL en memoria, mientras PM-03 y BD-01 terminan pedidos y tablas.
 * Reproduce el comportamiento esperado de MySQL (actualización condicional + historial atómico).
 * Arranca con pedidos de ejemplo en distintos estados para probar desde Postman o FE-02.
 */
@Injectable()
export class RepositorioEstadosPedidoMemoria implements RepositorioEstadosPedido {
  private pedidos = new Map<number, PedidoResumen>();
  private historial: RegistroHistorial[] = [];
  private siguienteHistorialId = 1;

  constructor() {
    this.reiniciar();
  }

  /** Restablece los datos de ejemplo. Útil en pruebas. */
  reiniciar(pedidos: Array<{ id: number; estado: EstadoPedido }> = PEDIDOS_DE_EJEMPLO): void {
    this.pedidos.clear();
    this.historial = [];
    this.siguienteHistorialId = 1;
    for (const p of pedidos) {
      const ahora = new Date();
      this.pedidos.set(p.id, { id: p.id, estado: p.estado, actualizadoEn: ahora });
    }
  }

  async obtenerPedido(pedidoId: number): Promise<PedidoResumen | null> {
    const p = this.pedidos.get(pedidoId);
    return p ? { ...p } : null;
  }

  async registrarTransicion(t: NuevaTransicion): Promise<RegistroHistorial | null> {
    const pedido = this.pedidos.get(t.pedidoId);
    // Equivalente a UPDATE ... WHERE estado = :anterior con 0 filas afectadas
    if (!pedido || pedido.estado !== t.estadoAnterior) return null;

    const fecha = new Date();
    pedido.estado = t.estadoNuevo;
    pedido.actualizadoEn = fecha;

    const registro: RegistroHistorial = {
      id: this.siguienteHistorialId++,
      pedidoId: t.pedidoId,
      estadoAnterior: t.estadoAnterior,
      estadoNuevo: t.estadoNuevo,
      motivo: t.motivo,
      usuarioId: t.usuarioId,
      rolUsuario: t.rolUsuario,
      claveIdempotencia: t.claveIdempotencia,
      fecha,
    };
    this.historial.push(registro);
    return { ...registro };
  }

  async listarHistorial(pedidoId: number): Promise<RegistroHistorial[]> {
    return this.historial
      .filter((h) => h.pedidoId === pedidoId)
      .sort((a, b) => a.id - b.id)
      .map((h) => ({ ...h }));
  }

  async buscarPorClaveIdempotencia(pedidoId: number, clave: string): Promise<RegistroHistorial | null> {
    const h = this.historial.find((r) => r.pedidoId === pedidoId && r.claveIdempotencia === clave);
    return h ? { ...h } : null;
  }
}

export const PEDIDOS_DE_EJEMPLO: Array<{ id: number; estado: EstadoPedido }> = [
  { id: 1, estado: EstadoPedido.REGISTRADO },
  { id: 2, estado: EstadoPedido.REGISTRADO },
  { id: 3, estado: EstadoPedido.EN_PREPARACION },
  { id: 4, estado: EstadoPedido.LISTO },
  { id: 5, estado: EstadoPedido.ENTREGADO },
  { id: 6, estado: EstadoPedido.CANCELADO },
];
