import { EstadoPedido } from './estado-pedido.js';

/**
 * Errores de negocio del módulo. Son independientes de HTTP;
 * el filtro de excepciones los traduce a códigos de respuesta.
 * Los códigos (`codigo`) forman parte del contrato con FE-02 y DA-03.
 */
export abstract class ErrorEstadosPedido extends Error {
  abstract readonly codigo: string;
  constructor(
    mensaje: string,
    readonly detalles?: Record<string, unknown>,
  ) {
    super(mensaje);
    this.name = new.target.name;
  }
}

export class PedidoNoEncontradoError extends ErrorEstadosPedido {
  readonly codigo = 'PEDIDO_NO_ENCONTRADO';
  constructor(pedidoId: number) {
    super(`No existe el pedido ${pedidoId}.`, { pedidoId });
  }
}

export class TransicionInvalidaError extends ErrorEstadosPedido {
  readonly codigo = 'TRANSICION_INVALIDA';
  constructor(desde: EstadoPedido, hacia: EstadoPedido, permitidos: EstadoPedido[]) {
    super(`No se puede pasar un pedido de ${desde} a ${hacia}.`, {
      estadoActual: desde,
      estadoSolicitado: hacia,
      estadosPermitidos: permitidos,
    });
  }
}

export class MotivoRequeridoError extends ErrorEstadosPedido {
  readonly codigo = 'MOTIVO_REQUERIDO';
  constructor(hacia: EstadoPedido) {
    super(`El cambio a ${hacia} requiere indicar un motivo.`, { estadoSolicitado: hacia });
  }
}

export class RolNoAutorizadoError extends ErrorEstadosPedido {
  readonly codigo = 'ROL_NO_AUTORIZADO';
  constructor(rol: string, desde: EstadoPedido, hacia: EstadoPedido, rolesPermitidos: readonly string[]) {
    super(`El rol ${rol} no puede cambiar un pedido de ${desde} a ${hacia}.`, {
      rol,
      rolesPermitidos,
    });
  }
}

/**
 * La clave de idempotencia ya se usó en este pedido para otra acción.
 * Sin esta validación se intentaría guardar la clave dos veces y MySQL
 * la rechazaría por el índice único (pedido_id, clave_idempotencia).
 */
export class ClaveIdempotenciaReutilizadaError extends ErrorEstadosPedido {
  readonly codigo = 'CLAVE_IDEMPOTENCIA_REUTILIZADA';
  constructor(pedidoId: number, clave: string, estadoOriginal: EstadoPedido, estadoSolicitado: EstadoPedido) {
    super(
      `La clave de idempotencia "${clave}" ya se usó en el pedido ${pedidoId} para pasar a ${estadoOriginal}. Genere una clave nueva para cada acción.`,
      { pedidoId, claveIdempotencia: clave, estadoOriginal, estadoSolicitado },
    );
  }
}

/** Otro usuario cambió el estado entre la lectura y la escritura. */
export class ConflictoConcurrenciaError extends ErrorEstadosPedido {
  readonly codigo = 'CONFLICTO_DE_ESTADO';
  constructor(pedidoId: number, estadoEsperado: EstadoPedido) {
    super(
      `El pedido ${pedidoId} cambió de estado mientras se procesaba la solicitud. Consulte el estado actual e intente de nuevo.`,
      { pedidoId, estadoEsperado },
    );
  }
}
