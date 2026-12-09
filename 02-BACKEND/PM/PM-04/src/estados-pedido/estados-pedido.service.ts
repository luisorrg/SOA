import { Inject, Injectable } from '@nestjs/common';
import { EstadoPedido, RolUsuario } from './dominio/estado-pedido.js';
import {
  ClaveIdempotenciaReutilizadaError,
  ConflictoConcurrenciaError,
  PedidoNoEncontradoError,
} from './dominio/errores.js';
import { MaquinaEstadosPedido } from './dominio/maquina-estados.js';
import { TRANSICIONES } from './dominio/transiciones.js';
import { PUBLICADOR_EVENTOS_PEDIDO, type PublicadorEventosPedido } from './puertos/publicador-eventos.js';
import {
  REPOSITORIO_ESTADOS_PEDIDO,
  type RegistroHistorial,
  type RepositorioEstadosPedido,
} from './puertos/repositorio-estados.js';
import type { UsuarioActual } from './auth/usuario-actual.js';

export interface ResultadoCambioEstado {
  pedidoId: number;
  estadoAnterior: EstadoPedido;
  estadoActual: EstadoPedido;
  registro: RegistroHistorial;
  /** true si la solicitud era un reintento y se devolvió el resultado original. */
  repetido: boolean;
}

@Injectable()
export class EstadosPedidoService {
  private readonly maquina = new MaquinaEstadosPedido();

  constructor(
    @Inject(REPOSITORIO_ESTADOS_PEDIDO) private readonly repo: RepositorioEstadosPedido,
    @Inject(PUBLICADOR_EVENTOS_PEDIDO) private readonly eventos: PublicadorEventosPedido,
  ) {}

  /** Catálogo de estados y transiciones, para que FE-02 pinte botones y etiquetas. */
  catalogo() {
    return {
      estados: Object.values(EstadoPedido).map((estado) => ({
        estado,
        final: this.maquina.esFinal(estado),
      })),
      transiciones: TRANSICIONES.map((t) => ({ ...t, afectaInventario: !!t.afectaInventario })),
    };
  }

  async consultarEstado(pedidoId: number, rol?: RolUsuario) {
    const pedido = await this.obtenerPedidoOFallar(pedidoId);
    return {
      pedidoId: pedido.id,
      estado: pedido.estado,
      final: this.maquina.esFinal(pedido.estado),
      actualizadoEn: pedido.actualizadoEn,
      /** Solo las acciones que este usuario puede ejecutar ahora mismo. */
      accionesDisponibles: this.maquina.siguientesEstados(pedido.estado, rol).map((r) => ({
        estado: r.hacia,
        requiereMotivo: r.requiereMotivo,
        descripcion: r.descripcion,
      })),
    };
  }

  async historial(pedidoId: number): Promise<RegistroHistorial[]> {
    await this.obtenerPedidoOFallar(pedidoId);
    return this.repo.listarHistorial(pedidoId);
  }

  async cambiarEstado(
    pedidoId: number,
    hacia: EstadoPedido,
    usuario: UsuarioActual,
    opciones: { motivo?: string; claveIdempotencia?: string } = {},
  ): Promise<ResultadoCambioEstado> {
    const motivo = opciones.motivo?.trim() || null;
    const clave = opciones.claveIdempotencia ?? null;

    // 1. Reintento de una solicitud ya aplicada -> mismo resultado, sin duplicar historial ni eventos
    if (clave) {
      const previo = await this.repo.buscarPorClaveIdempotencia(pedidoId, clave);
      if (previo && previo.estadoNuevo !== hacia) {
        throw new ClaveIdempotenciaReutilizadaError(pedidoId, clave, previo.estadoNuevo, hacia);
      }
      if (previo) {
        return {
          pedidoId,
          estadoAnterior: previo.estadoAnterior!,
          estadoActual: previo.estadoNuevo,
          registro: previo,
          repetido: true,
        };
      }
    }

    // 2. Validación de negocio
    const pedido = await this.obtenerPedidoOFallar(pedidoId);
    const regla = this.maquina.validar({ desde: pedido.estado, hacia, rol: usuario.rol, motivo });

    // 3. Escritura atómica condicionada al estado leído
    const registro = await this.repo.registrarTransicion({
      pedidoId,
      estadoAnterior: pedido.estado,
      estadoNuevo: hacia,
      motivo,
      usuarioId: usuario.id,
      rolUsuario: usuario.rol,
      claveIdempotencia: clave,
    });
    if (!registro) throw new ConflictoConcurrenciaError(pedidoId, pedido.estado);

    // 4. Aviso a otros servicios (PM-06, IV-04)
    await this.eventos.publicar({
      tipo: 'pedido.estado_cambiado',
      pedidoId,
      historialId: registro.id,
      estadoAnterior: pedido.estado,
      estadoNuevo: hacia,
      afectaInventario: !!regla.afectaInventario,
      motivo,
      usuarioId: usuario.id,
      fecha: registro.fecha.toISOString(),
    });

    return { pedidoId, estadoAnterior: pedido.estado, estadoActual: hacia, registro, repetido: false };
  }

  cancelar(pedidoId: number, usuario: UsuarioActual, motivo: string, claveIdempotencia?: string) {
    return this.cambiarEstado(pedidoId, EstadoPedido.CANCELADO, usuario, { motivo, claveIdempotencia });
  }

  private async obtenerPedidoOFallar(pedidoId: number) {
    const pedido = await this.repo.obtenerPedido(pedidoId);
    if (!pedido) throw new PedidoNoEncontradoError(pedidoId);
    return pedido;
  }
}
