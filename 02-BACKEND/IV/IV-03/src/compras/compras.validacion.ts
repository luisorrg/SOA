import {
  enteroEnRango,
  exigirCantidad,
  exigirCantidadNoNegativa,
  exigirId,
  exigirLista,
  exigirMonto,
  exigirObjeto,
  fechaObligatoria,
  fechaOpcional,
  idOpcional,
  textoObligatorio,
  textoOpcional,
} from '../comun/validacion.js';
import { solicitudInvalida } from '../comun/errores.js';
import { esEstadoCompra, type EstadoCompra } from './compras.tipos.js';

export interface PartidaNueva {
  ingredienteId: number;
  cantidad: number;
  unidad: string;
  costoUnitario: number;
}

export interface NuevaCompra {
  proveedorId: number;
  fecha: string;
  notaFolio: string | null;
  usuarioId: number;
  partidas: PartidaNueva[];
}

export interface LineaRecepcion {
  partidaId: number;
  cantidadAceptada: number;
  cantidadRechazada: number;
  motivoRechazo: string | null;
  fechaCaducidad: string | null;
  codigoLote: string | null;
}

export interface RecepcionCompra {
  usuarioId: number;
  lineas: LineaRecepcion[];
}

export interface FiltrosCompras {
  desde?: string;
  hasta?: string;
  proveedorId?: number;
  estado?: EstadoCompra;
  pagina: number;
  limite: number;
  desplazamiento: number;
  orden: 'fecha' | 'registrado' | 'recibido';
  direccion: 'asc' | 'desc';
}

export interface CancelarCompra {
  usuarioId: number;
}

export function parsearCrearCompra(body: unknown): NuevaCompra {
  const datos = exigirObjeto(body);

  const proveedorId = exigirId(datos.proveedorId, 'proveedorId');
  const usuarioId = exigirId(datos.usuarioId, 'usuarioId');
  const fecha = fechaObligatoria(datos.fecha, 'fecha');
  const notaFolio = textoOpcional(datos.notaFolio, 'notaFolio', 60);

  const lista = exigirLista(datos.partidas, 'partidas', 1, 100);
  const vistos = new Set<number>();

  const partidas: PartidaNueva[] = lista.map((elemento, indice) => {
    const partida = exigirObjeto(elemento, `partidas[${indice}]`);
    const ingredienteId = exigirId(partida.ingredienteId, `partidas[${indice}].ingredienteId`);

    if (vistos.has(ingredienteId)) {
      throw solicitudInvalida('INGREDIENTE_DUPLICADO', `El ingrediente ${ingredienteId} está repetido en la compra.`);
    }
    vistos.add(ingredienteId);

    return {
      ingredienteId,
      cantidad: exigirCantidad(partida.cantidad, `partidas[${indice}].cantidad`),
      unidad: textoObligatorio(partida.unidad, `partidas[${indice}].unidad`, 10).toLowerCase(),
      costoUnitario: exigirMonto(partida.costoUnitario, `partidas[${indice}].costoUnitario`),
    };
  });

  return { proveedorId, fecha, notaFolio, usuarioId, partidas };
}

export function parsearRecepcion(body: unknown): RecepcionCompra {
  const datos = exigirObjeto(body);
  const usuarioId = exigirId(datos.usuarioId, 'usuarioId');
  const lista = exigirLista(datos.lineas, 'lineas', 1, 100);
  const vistos = new Set<number>();

  const lineas: LineaRecepcion[] = lista.map((elemento, indice) => {
    const linea = exigirObjeto(elemento, `lineas[${indice}]`);
    const partidaId = exigirId(linea.partidaId, `lineas[${indice}].partidaId`);

    if (vistos.has(partidaId)) {
      throw solicitudInvalida('PARTIDA_DUPLICADA', `La partida ${partidaId} está repetida en la recepción.`);
    }
    vistos.add(partidaId);

    const rechazada = linea.cantidadRechazada;
    return {
      partidaId,
      cantidadAceptada: exigirCantidadNoNegativa(linea.cantidadAceptada, `lineas[${indice}].cantidadAceptada`),
      cantidadRechazada:
        rechazada === undefined || rechazada === null
          ? 0
          : exigirCantidadNoNegativa(rechazada, `lineas[${indice}].cantidadRechazada`),
      motivoRechazo: textoOpcional(linea.motivoRechazo, `lineas[${indice}].motivoRechazo`, 255),
      fechaCaducidad: fechaOpcional(linea.fechaCaducidad, `lineas[${indice}].fechaCaducidad`),
      codigoLote: textoOpcional(linea.codigoLote, `lineas[${indice}].codigoLote`, 60),
    };
  });

  return { usuarioId, lineas };
}

export function parsearFiltrosCompras(query: Record<string, string | undefined>): FiltrosCompras {
  const desde = fechaOpcional(query.desde, 'desde') ?? undefined;
  const hasta = fechaOpcional(query.hasta, 'hasta') ?? undefined;

  if (desde && hasta && desde > hasta) {
    throw solicitudInvalida('RANGO_FECHAS_INVALIDO', 'desde no puede ser posterior a hasta.');
  }

  let estado: EstadoCompra | undefined;
  if (query.estado) {
    if (!esEstadoCompra(query.estado)) {
      throw solicitudInvalida('ESTADO_INVALIDO', 'estado debe ser REGISTRADA, RECIBIDA, RECIBIDA_PARCIAL o CANCELADA.');
    }
    estado = query.estado;
  }

  const orden = query.orden ?? 'fecha';
  if (orden !== 'fecha' && orden !== 'registrado' && orden !== 'recibido') {
    throw solicitudInvalida('ORDEN_INVALIDO', 'orden debe ser fecha, registrado o recibido.');
  }

  const direccion = query.direccion ?? 'desc';
  if (direccion !== 'asc' && direccion !== 'desc') {
    throw solicitudInvalida('DIRECCION_INVALIDA', 'direccion debe ser asc o desc.');
  }

  const pagina = enteroEnRango(query.pagina, 'pagina', 1, 1, 100000);
  const limite = enteroEnRango(query.limite, 'limite', 20, 1, 100);

  return {
    desde,
    hasta,
    proveedorId: idOpcional(query.proveedorId, 'proveedorId'),
    estado,
    pagina,
    limite,
    desplazamiento: (pagina - 1) * limite,
    orden,
    direccion,
  };
}

export function parsearCancelar(body: unknown): CancelarCompra {
  const datos = exigirObjeto(body);
  return { usuarioId: exigirId(datos.usuarioId, 'usuarioId') };
}
