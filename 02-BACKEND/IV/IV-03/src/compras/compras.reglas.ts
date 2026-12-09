import { aCentavos, aMil, formatearCantidad, hoyLocal } from '../comun/validacion.js';
import { conflicto, noEncontrado, solicitudInvalida } from '../comun/errores.js';
import { validarUnidad, type UnidadCatalogo } from '../comun/unidades.js';
import type { EntradasIv02 } from '../iv02/iv02.client.js';
import type { CompraEstadoFila, IngredienteFila, PartidaFila, ProveedorFila, UsuarioFila } from './compras.tipos.js';
import type { LineaRecepcion, NuevaCompra, RecepcionCompra } from './compras.validacion.js';

export interface ContextoCreacion {
  proveedor: ProveedorFila | null;
  usuario: UsuarioFila | null;
  ingredientes: Map<number, IngredienteFila>;
  unidades: Map<string, UnidadCatalogo>;
}

/**
 * Reglas de una compra nueva: proveedor y usuario activos, ingredientes activos,
 * unidades compatibles, sin repetidos y con un total que quepa en DECIMAL(10,2).
 */
export function validarCreacion(compra: NuevaCompra, contexto: ContextoCreacion): void {
  if (!contexto.proveedor) {
    throw solicitudInvalida('PROVEEDOR_NO_EXISTE', `No existe el proveedor ${compra.proveedorId}.`);
  }
  if (!contexto.proveedor.activo) {
    throw solicitudInvalida('PROVEEDOR_INACTIVO', `El proveedor ${compra.proveedorId} está inactivo.`);
  }
  if (!contexto.usuario) {
    throw solicitudInvalida('USUARIO_NO_EXISTE', `No existe el usuario ${compra.usuarioId}.`);
  }
  if (!contexto.usuario.activo) {
    throw solicitudInvalida('USUARIO_INVALIDO', `El usuario ${compra.usuarioId} está inactivo.`);
  }

  const vistos = new Set<number>();
  let totalMilicentavos = 0n;

  for (const partida of compra.partidas) {
    if (vistos.has(partida.ingredienteId)) {
      throw solicitudInvalida('INGREDIENTE_DUPLICADO', `El ingrediente ${partida.ingredienteId} está repetido en la compra.`);
    }
    vistos.add(partida.ingredienteId);

    const ingrediente = contexto.ingredientes.get(partida.ingredienteId);
    if (!ingrediente) {
      throw solicitudInvalida('INGREDIENTE_NO_EXISTE', `No existe el ingrediente ${partida.ingredienteId}.`);
    }
    if (!ingrediente.activo) {
      throw solicitudInvalida('INGREDIENTE_INACTIVO', `El ingrediente ${partida.ingredienteId} está inactivo.`);
    }

    validarUnidad(partida.unidad, ingrediente.unidadBase, contexto.unidades);

    totalMilicentavos += BigInt(aMil(partida.cantidad)) * BigInt(aCentavos(partida.costoUnitario));
  }

  const totalCentavos = (totalMilicentavos + 500n) / 1000n;
  if (totalCentavos > 9_999_999_999n) {
    throw solicitudInvalida('MONTO_INVALIDO', 'El total de la compra excede el máximo permitido (99,999,999.99).');
  }
}

/**
 * Valida las líneas de una recepción contra las partidas reales de la compra.
 * Devuelve las líneas ya normalizadas para guardarlas.
 */
export function validarRecepcion(partidas: PartidaFila[], recepcion: RecepcionCompra, hoy = hoyLocal()): LineaRecepcion[] {
  const porPartida = new Map(partidas.map((partida) => [partida.id, partida]));
  const porLinea = new Map<number, LineaRecepcion>();

  for (const linea of recepcion.lineas) {
    if (!porPartida.has(linea.partidaId)) {
      throw solicitudInvalida('PARTIDA_NO_PERTENECE', `La partida ${linea.partidaId} no pertenece a esta compra.`);
    }
    if (porLinea.has(linea.partidaId)) {
      throw solicitudInvalida('PARTIDA_DUPLICADA', `La partida ${linea.partidaId} está repetida en la recepción.`);
    }
    porLinea.set(linea.partidaId, linea);
  }

  if (porLinea.size !== partidas.length) {
    throw solicitudInvalida(
      'PARTIDAS_INCOMPLETAS',
      'Debes enviar exactamente una línea por cada partida de la compra, aunque la cantidad aceptada sea 0.',
    );
  }

  for (const partida of partidas) {
    const linea = porLinea.get(partida.id)!;
    const cantidad = Number(partida.cantidad);
    if (!Number.isFinite(cantidad)) {
      throw new Error(`La partida ${partida.id} tiene una cantidad inválida en la base de datos.`);
    }

    if (aMil(linea.cantidadAceptada) + aMil(linea.cantidadRechazada) !== aMil(cantidad)) {
      throw solicitudInvalida(
        'CANTIDAD_NO_CUADRA',
        `En la partida ${partida.id} se compraron ${partida.cantidad}; la suma de aceptada y rechazada debe dar exactamente esa cantidad.`,
      );
    }

    if (linea.cantidadRechazada > 0 && !linea.motivoRechazo) {
      throw solicitudInvalida('MOTIVO_RECHAZO_REQUERIDO', `La partida ${partida.id} tiene cantidad rechazada y necesita motivoRechazo.`);
    }
    if (linea.cantidadRechazada === 0 && linea.motivoRechazo) {
      throw solicitudInvalida('MOTIVO_SIN_RECHAZO', `La partida ${partida.id} no tiene cantidad rechazada; quita motivoRechazo.`);
    }

    if (linea.cantidadAceptada > 0 && partida.controlaCaducidad) {
      if (!linea.fechaCaducidad) {
        throw solicitudInvalida('FECHA_CADUCIDAD_REQUERIDA', `La partida ${partida.id} controla caducidad y necesita fechaCaducidad.`);
      }
      if (linea.fechaCaducidad < hoy) {
        throw solicitudInvalida('FECHA_CADUCIDAD_PASADA', `La fechaCaducidad de la partida ${partida.id} no puede estar en el pasado.`);
      }
    }

    if (!partida.controlaCaducidad && linea.fechaCaducidad) {
      throw solicitudInvalida(
        'FECHA_CADUCIDAD_NO_APLICA',
        `La partida ${partida.id} no controla caducidad; no envíes fechaCaducidad.`,
      );
    }
  }

  if (!recepcion.lineas.some((linea) => linea.cantidadAceptada > 0)) {
    throw solicitudInvalida('SIN_CANTIDAD_ACEPTADA', 'La recepción debe aceptar al menos una unidad en alguna partida.');
  }

  return recepcion.lineas;
}

export function estadoRecepcion(partidas: PartidaFila[], lineas: LineaRecepcion[]): 'RECIBIDA' | 'RECIBIDA_PARCIAL' {
  const porLinea = new Map(lineas.map((linea) => [linea.partidaId, linea]));
  const completa = partidas.every((partida) => {
    const linea = porLinea.get(partida.id);
    return linea !== undefined && aMil(linea.cantidadAceptada) === aMil(Number(partida.cantidad));
  });
  return completa ? 'RECIBIDA' : 'RECIBIDA_PARCIAL';
}

export function construirPayloadIv02(
  compraId: number,
  usuarioId: number,
  partidas: PartidaFila[],
  lineas: LineaRecepcion[],
): EntradasIv02 {
  const porLinea = new Map(lineas.map((linea) => [linea.partidaId, linea]));
  const payload: EntradasIv02 = {
    usuarioId,
    origenTipo: 'RECEPCION',
    origenId: String(compraId),
    lineas: [],
  };

  for (const partida of partidas) {
    const linea = porLinea.get(partida.id);
    if (!linea || linea.cantidadAceptada <= 0) continue;

    payload.lineas.push({
      ingredienteId: partida.ingredienteId,
      cantidad: formatearCantidad(linea.cantidadAceptada),
      unidad: partida.unidad,
      costoUnitario: partida.costoUnitario,
      fechaCaducidad: linea.fechaCaducidad,
      codigo: linea.codigoLote,
    });
  }

  return payload;
}

export function validarCancelacion(compra: CompraEstadoFila | null, usuario: UsuarioFila | null, lotes: number): void {
  if (!compra) throw noEncontrado('COMPRA_NO_ENCONTRADA', 'La compra no existe.');
  if (!usuario || !usuario.activo) throw solicitudInvalida('USUARIO_INVALIDO', 'El usuario que cancela no existe o está inactivo.');
  if (compra.estado === 'CANCELADA') throw conflicto('COMPRA_YA_CANCELADA', `La compra ${compra.id} ya está cancelada.`);
  if (compra.estado !== 'REGISTRADA') {
    throw conflicto('COMPRA_NO_CANCELABLE', `La compra ${compra.id} está en estado ${compra.estado} y no se puede cancelar.`);
  }
  if (lotes > 0) throw conflicto('COMPRA_CON_LOTES', `La compra ${compra.id} ya tiene lotes asociados y no se puede cancelar.`);
}
