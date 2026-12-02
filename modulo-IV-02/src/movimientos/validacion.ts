import { BadRequestException } from '@nestjs/common';
import {
  ORIGENES_CONSUMO,
  ORIGENES_ENTRADA,
  ORIGENES_MOVIMIENTO,
  TIPOS_MOVIMIENTO,
  cabeEnTresDecimales,
  esFechaISO,
} from './reglas.js';

// ---------------------------------------------------------------------------
// Tipos de entrada ya validados (lo que recibe el servicio)
// ---------------------------------------------------------------------------

export interface EntradaLineaInput {
  ingredienteId: number;
  cantidad: number;
  unidad: string | null;
  costoUnitario: number;
  fechaCaducidad: string | null;
  codigo: string | null;
}

export interface EntradasInput {
  usuarioId: number;
  origenTipo: (typeof ORIGENES_ENTRADA)[number];
  origenId: string;
  motivo: string | null;
  lineas: EntradaLineaInput[];
}

export interface InsumoInput {
  ingredienteId: number;
  cantidad: number;
  unidad: string | null;
}

export interface ConsumoInput {
  usuarioId: number;
  origenTipo: (typeof ORIGENES_CONSUMO)[number];
  origenId: string;
  insumos: InsumoInput[];
}

export interface MermaInput {
  usuarioId: number;
  autorizadoPor: number | null;
  loteId: number;
  cantidad: number;
  motivo: string;
  origenId: string | null;
}

export interface CaducidadInput {
  usuarioId: number;
  loteId: number | null;
  motivo: string | null;
}

export interface AjusteInput {
  usuarioId: number;
  autorizadoPor: number | null;
  loteId: number;
  saldoReal: number | null;
  diferencia: number | null;
  motivo: string;
}

export interface ConteoInput {
  usuarioId: number;
  observaciones: string | null;
  lineas: { loteId: number; cantidadContada: number }[];
}

export interface AjusteConteoInput {
  usuarioId: number;
  autorizadoPor: number | null;
  motivo: string | null;
}

export interface FiltrosMovimientos {
  ingredienteId?: number;
  loteId?: number;
  usuarioId?: number;
  tipo?: string;
  origenTipo?: string;
  origenId?: string;
  desde?: string;
  hasta?: string;
  orden: 'asc' | 'desc';
  limite: number;
  desplazamiento: number;
}

// ---------------------------------------------------------------------------
// Primitivas
// ---------------------------------------------------------------------------

const ES_VACIO = (v: unknown) => v === undefined || v === null || v === '';

export function exigirObjeto(body: unknown, campo = 'El cuerpo'): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException(`${campo} debe ser un objeto JSON`);
  }
  return body as Record<string, unknown>;
}

/** Encabezado Idempotency-Key: obligatorio en toda escritura. */
export function exigirLlave(valor: unknown): string {
  const llave = typeof valor === 'string' ? valor.trim() : '';
  if (!llave) {
    throw new BadRequestException(
      'El encabezado Idempotency-Key es obligatorio (ej. prep-60, venta-1-bebidas, recepcion-compra-3)',
    );
  }
  if (llave.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(llave)) {
    throw new BadRequestException(
      'Idempotency-Key solo admite letras, números, punto, guion, guion bajo y dos puntos (máximo 100 caracteres)',
    );
  }
  return llave;
}

function aNumero(valor: unknown): number {
  if (typeof valor === 'number') return valor;
  if (typeof valor === 'string' && valor.trim() !== '') return Number(valor);
  return Number.NaN;
}

export function exigirId(valor: unknown, campo: string): number {
  const n = aNumero(valor);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException(`${campo} debe ser un entero positivo`);
  return n;
}

export function idOpcional(valor: unknown, campo: string): number | null {
  return ES_VACIO(valor) ? null : exigirId(valor, campo);
}

/** Cantidad estrictamente positiva con máximo 3 decimales. */
export function exigirCantidad(valor: unknown, campo: string): number {
  const n = aNumero(valor);
  if (!Number.isFinite(n) || n <= 0) throw new BadRequestException(`${campo} debe ser un número mayor que 0`);
  if (!cabeEnTresDecimales(n)) throw new BadRequestException(`${campo} admite máximo 3 decimales`);
  return n;
}

/** Cantidad mayor o igual a 0 con máximo 3 decimales. */
export function exigirCantidadNoNegativa(valor: unknown, campo: string): number {
  const n = aNumero(valor);
  if (!Number.isFinite(n) || n < 0) throw new BadRequestException(`${campo} debe ser un número mayor o igual a 0`);
  if (!cabeEnTresDecimales(n)) throw new BadRequestException(`${campo} admite máximo 3 decimales`);
  return n;
}

export function textoObligatorio(valor: unknown, campo: string, max: number): string {
  const t = typeof valor === 'string' ? valor.trim() : '';
  if (!t) throw new BadRequestException(`${campo} es obligatorio`);
  if (t.length > max) throw new BadRequestException(`${campo} no puede exceder ${max} caracteres`);
  return t;
}

export function textoOpcional(valor: unknown, campo: string, max: number): string | null {
  if (ES_VACIO(valor)) return null;
  if (typeof valor !== 'string') throw new BadRequestException(`${campo} debe ser texto`);
  const t = valor.trim();
  if (t.length > max) throw new BadRequestException(`${campo} no puede exceder ${max} caracteres`);
  return t || null;
}

export function fechaOpcional(valor: unknown, campo: string): string | null {
  if (ES_VACIO(valor)) return null;
  if (typeof valor !== 'string' || !esFechaISO(valor)) {
    throw new BadRequestException(`${campo} debe ser una fecha válida con formato YYYY-MM-DD`);
  }
  return valor;
}

/** origenId puede llegar como número (id de preparación) o texto (folio). Siempre se guarda como texto. */
export function exigirOrigenId(valor: unknown, campo = 'origenId'): string {
  if (typeof valor === 'number' && Number.isInteger(valor) && valor > 0) return String(valor);
  if (typeof valor === 'string' && valor.trim() !== '') {
    const t = valor.trim();
    if (t.length > 60) throw new BadRequestException(`${campo} no puede exceder 60 caracteres`);
    return t;
  }
  throw new BadRequestException(`${campo} es obligatorio (id o folio del documento que origina el movimiento)`);
}

function exigirLista(valor: unknown, campo: string, max: number): unknown[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new BadRequestException(`${campo} debe ser una lista con al menos un elemento`);
  }
  if (valor.length > max) throw new BadRequestException(`${campo} no puede tener más de ${max} elementos`);
  return valor;
}

// ---------------------------------------------------------------------------
// Cuerpos de cada operación
// ---------------------------------------------------------------------------

export function parsearEntradas(body: unknown): EntradasInput {
  const b = exigirObjeto(body);
  const usuarioId = exigirId(b.usuarioId, 'usuarioId');

  const origenTipo = b.origenTipo;
  if (!ORIGENES_ENTRADA.includes(origenTipo as (typeof ORIGENES_ENTRADA)[number])) {
    throw new BadRequestException(`origenTipo debe ser uno de: ${ORIGENES_ENTRADA.join(', ')}`);
  }
  const tipo = origenTipo as (typeof ORIGENES_ENTRADA)[number];

  let origenId: string;
  if (tipo === 'RECEPCION') {
    origenId = String(exigirId(b.origenId, 'origenId (id de la compra)'));
  } else {
    origenId = ES_VACIO(b.origenId) ? 'INICIAL' : exigirOrigenId(b.origenId);
  }

  const lineas = exigirLista(b.lineas, 'lineas', 100).map((raw, i): EntradaLineaInput => {
    const l = exigirObjeto(raw, `lineas[${i}]`);
    const costo = ES_VACIO(l.costoUnitario) ? 0 : aNumero(l.costoUnitario);
    if (!Number.isFinite(costo) || costo < 0) {
      throw new BadRequestException(`lineas[${i}].costoUnitario debe ser un número mayor o igual a 0`);
    }
    return {
      ingredienteId: exigirId(l.ingredienteId, `lineas[${i}].ingredienteId`),
      cantidad: exigirCantidad(l.cantidad, `lineas[${i}].cantidad`),
      unidad: textoOpcional(l.unidad, `lineas[${i}].unidad`, 10),
      costoUnitario: costo,
      fechaCaducidad: fechaOpcional(l.fechaCaducidad, `lineas[${i}].fechaCaducidad`),
      codigo: textoOpcional(l.codigo, `lineas[${i}].codigo`, 60),
    };
  });

  // En una recepción cada ingrediente aparece una sola vez (compra_partidas es único por compra+ingrediente).
  if (tipo === 'RECEPCION') {
    const vistos = new Set<number>();
    for (const l of lineas) {
      if (vistos.has(l.ingredienteId)) {
        throw new BadRequestException(`El ingrediente ${l.ingredienteId} aparece repetido en la recepción`);
      }
      vistos.add(l.ingredienteId);
    }
  }

  return { usuarioId, origenTipo: tipo, origenId, motivo: textoOpcional(b.motivo, 'motivo', 255), lineas };
}

export function parsearConsumo(body: unknown): ConsumoInput {
  const b = exigirObjeto(body);
  const origenTipo = b.origenTipo;
  if (!ORIGENES_CONSUMO.includes(origenTipo as (typeof ORIGENES_CONSUMO)[number])) {
    throw new BadRequestException(`origenTipo debe ser uno de: ${ORIGENES_CONSUMO.join(', ')}`);
  }
  const insumos = exigirLista(b.insumos, 'insumos', 100).map((raw, i): InsumoInput => {
    const l = exigirObjeto(raw, `insumos[${i}]`);
    return {
      ingredienteId: exigirId(l.ingredienteId, `insumos[${i}].ingredienteId`),
      cantidad: exigirCantidad(l.cantidad, `insumos[${i}].cantidad`),
      unidad: textoOpcional(l.unidad, `insumos[${i}].unidad`, 10),
    };
  });
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    origenTipo: origenTipo as (typeof ORIGENES_CONSUMO)[number],
    origenId: exigirOrigenId(b.origenId),
    insumos,
  };
}

export function parsearMerma(body: unknown): MermaInput {
  const b = exigirObjeto(body);
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    autorizadoPor: idOpcional(b.autorizadoPor, 'autorizadoPor'),
    loteId: exigirId(b.loteId, 'loteId'),
    cantidad: exigirCantidad(b.cantidad, 'cantidad'),
    motivo: textoObligatorio(b.motivo, 'motivo', 255),
    origenId: ES_VACIO(b.origenId) ? null : exigirOrigenId(b.origenId),
  };
}

export function parsearCaducidad(body: unknown): CaducidadInput {
  const b = exigirObjeto(body);
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    loteId: idOpcional(b.loteId, 'loteId'),
    motivo: textoOpcional(b.motivo, 'motivo', 255),
  };
}

export function parsearAjuste(body: unknown): AjusteInput {
  const b = exigirObjeto(body);
  const tieneReal = !ES_VACIO(b.saldoReal);
  const tieneDif = !ES_VACIO(b.diferencia);
  if (tieneReal === tieneDif) {
    throw new BadRequestException('Envía exactamente uno: saldoReal (lo que hay) o diferencia (lo que sube o baja)');
  }
  let diferencia: number | null = null;
  if (tieneDif) {
    diferencia = aNumero(b.diferencia);
    if (!Number.isFinite(diferencia) || diferencia === 0) {
      throw new BadRequestException('diferencia debe ser un número distinto de 0');
    }
    if (!cabeEnTresDecimales(diferencia)) throw new BadRequestException('diferencia admite máximo 3 decimales');
  }
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    autorizadoPor: idOpcional(b.autorizadoPor, 'autorizadoPor'),
    loteId: exigirId(b.loteId, 'loteId'),
    saldoReal: tieneReal ? exigirCantidadNoNegativa(b.saldoReal, 'saldoReal') : null,
    diferencia,
    motivo: textoObligatorio(b.motivo, 'motivo', 255),
  };
}

export function parsearConteo(body: unknown): ConteoInput {
  const b = exigirObjeto(body);
  const vistos = new Set<number>();
  const lineas = exigirLista(b.lineas, 'lineas', 200).map((raw, i) => {
    const l = exigirObjeto(raw, `lineas[${i}]`);
    const loteId = exigirId(l.loteId, `lineas[${i}].loteId`);
    if (vistos.has(loteId)) throw new BadRequestException(`El lote ${loteId} aparece repetido en el conteo`);
    vistos.add(loteId);
    return { loteId, cantidadContada: exigirCantidadNoNegativa(l.cantidadContada, `lineas[${i}].cantidadContada`) };
  });
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    observaciones: textoOpcional(b.observaciones, 'observaciones', 255),
    lineas,
  };
}

export function parsearAjusteConteo(body: unknown): AjusteConteoInput {
  const b = exigirObjeto(body);
  return {
    usuarioId: exigirId(b.usuarioId, 'usuarioId'),
    autorizadoPor: idOpcional(b.autorizadoPor, 'autorizadoPor'),
    motivo: textoOpcional(b.motivo, 'motivo', 255),
  };
}

// ---------------------------------------------------------------------------
// Filtros del historial (query string)
// ---------------------------------------------------------------------------

function enteroQuery(valor: string | undefined, campo: string): number | undefined {
  if (valor === undefined || valor === '') return undefined;
  return exigirId(valor, campo);
}

function enteroEnRango(valor: string | undefined, campo: string, defecto: number, min: number, max: number): number {
  if (valor === undefined || valor === '') return defecto;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new BadRequestException(`${campo} debe ser un entero entre ${min} y ${max}`);
  }
  return n;
}

export function parsearFiltros(query: Record<string, string | undefined>): FiltrosMovimientos {
  const tipo = query.tipo || undefined;
  if (tipo !== undefined && !TIPOS_MOVIMIENTO.includes(tipo as (typeof TIPOS_MOVIMIENTO)[number])) {
    throw new BadRequestException(`tipo debe ser uno de: ${TIPOS_MOVIMIENTO.join(', ')}`);
  }
  const origenTipo = query.origenTipo || undefined;
  if (origenTipo !== undefined && !ORIGENES_MOVIMIENTO.includes(origenTipo as (typeof ORIGENES_MOVIMIENTO)[number])) {
    throw new BadRequestException(`origenTipo debe ser uno de: ${ORIGENES_MOVIMIENTO.join(', ')}`);
  }
  const orden = query.orden ?? 'desc';
  if (orden !== 'asc' && orden !== 'desc') throw new BadRequestException('orden debe ser asc o desc');

  const desde = query.desde || undefined;
  const hasta = query.hasta || undefined;
  if (desde !== undefined && !esFechaISO(desde)) throw new BadRequestException('desde debe tener formato YYYY-MM-DD');
  if (hasta !== undefined && !esFechaISO(hasta)) throw new BadRequestException('hasta debe tener formato YYYY-MM-DD');
  if (desde && hasta && desde > hasta) throw new BadRequestException('desde no puede ser posterior a hasta');

  return {
    ingredienteId: enteroQuery(query.ingredienteId, 'ingredienteId'),
    loteId: enteroQuery(query.loteId, 'loteId'),
    usuarioId: enteroQuery(query.usuarioId, 'usuarioId'),
    tipo,
    origenTipo,
    origenId: query.origenId || undefined,
    desde,
    hasta,
    orden,
    limite: enteroEnRango(query.limite, 'limite', 50, 1, 200),
    desplazamiento: enteroEnRango(query.desplazamiento, 'desplazamiento', 0, 0, 1_000_000),
  };
}
