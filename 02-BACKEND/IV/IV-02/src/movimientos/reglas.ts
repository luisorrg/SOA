/**
 * Reglas de negocio de IV-02 que no dependen de Nest ni de la base de datos.
 * Están aquí para poder probarlas solas (ver reglas.spec.ts).
 *
 * Convención de cantidades: la BD guarda DECIMAL(12,3). Para no arrastrar errores
 * de coma flotante, todo el cálculo interno se hace en MILÉSIMAS enteras
 * ("mil"): 1.5 kg = 1500. Solo se convierte a número decimal al escribir en la BD.
 */

export const UNIDADES_BASE = ['kg', 'l', 'pza'] as const;
export type UnidadBase = (typeof UNIDADES_BASE)[number];

export const ESTADOS_LOTE = ['UTILIZABLE', 'POR_VENCER', 'VENCIDO', 'AGOTADO'] as const;
export type EstadoLote = (typeof ESTADOS_LOTE)[number];

export const TIPOS_MOVIMIENTO = ['ENTRADA', 'CONSUMO', 'MERMA', 'CADUCIDAD', 'AJUSTE'] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const ORIGENES_MOVIMIENTO = [
  'INVENTARIO_INICIAL',
  'RECEPCION',
  'PREPARACION_LOTE',
  'PREPARACION_PEDIDO',
  'VENTA',
  'MERMA',
  'CADUCIDAD',
  'AJUSTE',
  'CONTEO',
] as const;
export type OrigenMovimiento = (typeof ORIGENES_MOVIMIENTO)[number];

/** Orígenes que puede declarar quien pide un consumo (INT-01 e INT-06). */
export const ORIGENES_CONSUMO = ['PREPARACION_LOTE', 'PREPARACION_PEDIDO', 'VENTA'] as const;
/** Orígenes que puede declarar quien registra una entrada. */
export const ORIGENES_ENTRADA = ['RECEPCION', 'INVENTARIO_INICIAL'] as const;

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

/** Días antes de la caducidad en que un lote pasa a POR_VENCER (DA-02, pendiente del cliente). */
export function diasPorVencer(): number {
  const n = Number(process.env.DIAS_POR_VENCER ?? 3);
  return Number.isInteger(n) && n >= 0 ? n : 3;
}

/** Fecha de hoy (hora local del servidor) como YYYY-MM-DD. */
export function hoyLocal(ahora: Date = new Date()): string {
  const y = String(ahora.getFullYear());
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Suma días a una fecha YYYY-MM-DD sin depender de la zona horaria. */
export function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** true si el texto es una fecha real en formato YYYY-MM-DD (rechaza 2026-02-30). */
export function esFechaISO(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [y, m, d] = valor.split('-').map(Number);
  const f = new Date(Date.UTC(y, m - 1, d));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

// ---------------------------------------------------------------------------
// Estado del lote (regla de caducidad)
// ---------------------------------------------------------------------------

/**
 * Estado de un lote en una fecha dada. Misma definición que IV-01:
 *  - sin saldo                        -> AGOTADO
 *  - sin fecha de caducidad           -> UTILIZABLE (nunca vence)
 *  - fecha < hoy                      -> VENCIDO (el día de la fecha todavía sirve)
 *  - fecha <= hoy + DIAS_POR_VENCER   -> POR_VENCER
 *  - en otro caso                     -> UTILIZABLE
 */
export function estadoCalculado(
  fechaCaducidad: string | null,
  saldoMil: number,
  hoy: string,
  dias: number = diasPorVencer(),
): EstadoLote {
  if (saldoMil <= 0) return 'AGOTADO';
  if (!fechaCaducidad) return 'UTILIZABLE';
  if (fechaCaducidad < hoy) return 'VENCIDO';
  if (fechaCaducidad <= sumarDias(hoy, dias)) return 'POR_VENCER';
  return 'UTILIZABLE';
}

/** Un lote se puede consumir solo si es UTILIZABLE o POR_VENCER. Nunca VENCIDO. */
export function esUtilizable(estado: EstadoLote): boolean {
  return estado === 'UTILIZABLE' || estado === 'POR_VENCER';
}

// ---------------------------------------------------------------------------
// Cantidades
// ---------------------------------------------------------------------------

export const aMil = (n: number): number => Math.round(n * 1000);
export const deMil = (mil: number): number => mil / 1000;

/** true si el número cabe en DECIMAL(12,3): máximo 3 decimales. */
export function cabeEnTresDecimales(n: number): boolean {
  return Number.isFinite(n) && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6;
}

export interface UnidadCatalogo {
  clave: string;
  unidadBase: UnidadBase;
  factorABase: number;
}

export type Conversion = { cantidadMil: number; factor: number } | { error: string };

/**
 * Convierte una cantidad a la unidad base del ingrediente (g -> kg, ml -> l).
 * Si no se indica unidad, se asume que ya viene en la unidad base.
 */
export function convertirCantidad(
  cantidad: number,
  unidad: string | null,
  unidadBaseIngrediente: UnidadBase,
  catalogo: ReadonlyMap<string, UnidadCatalogo>,
): Conversion {
  let factor = 1;
  if (unidad !== null) {
    const u = catalogo.get(unidad);
    if (!u) return { error: `La unidad "${unidad}" no existe en el catálogo de unidades` };
    if (u.unidadBase !== unidadBaseIngrediente) {
      return {
        error: `La unidad "${unidad}" no es compatible con la unidad base del ingrediente (${unidadBaseIngrediente})`,
      };
    }
    factor = u.factorABase;
  }
  const base = cantidad * factor;
  if (!cabeEnTresDecimales(base)) {
    return {
      error: `La cantidad equivale a ${base} ${unidadBaseIngrediente}; el inventario solo admite 3 decimales en la unidad base`,
    };
  }
  const cantidadMil = aMil(base);
  if (cantidadMil <= 0) return { error: 'La cantidad es demasiado pequeña: equivale a 0 en la unidad base' };
  return { cantidadMil, factor };
}

// ---------------------------------------------------------------------------
// FEFO (first expired, first out)
// ---------------------------------------------------------------------------

export interface LoteDisponible {
  id: number;
  saldoMil: number;
}

export interface Asignacion {
  loteId: number;
  cantidadMil: number;
}

/**
 * Reparte una cantidad entre lotes que YA vienen ordenados en FEFO y ya excluyen
 * los vencidos. Toma de cada lote lo que tenga hasta cubrir lo pedido.
 * `faltanteMil` > 0 significa que no alcanza (no se asigna nada parcialmente
 * en la capa de servicio: si falta, el consumo completo se rechaza).
 */
export function asignarFefo(
  lotes: readonly LoteDisponible[],
  requeridoMil: number,
): { asignaciones: Asignacion[]; faltanteMil: number } {
  const asignaciones: Asignacion[] = [];
  let pendiente = requeridoMil;
  for (const lote of lotes) {
    if (pendiente <= 0) break;
    if (lote.saldoMil <= 0) continue;
    const toma = Math.min(lote.saldoMil, pendiente);
    asignaciones.push({ loteId: lote.id, cantidadMil: toma });
    pendiente -= toma;
  }
  return { asignaciones, faltanteMil: pendiente };
}

/** Folio de origen para movimientos sin documento propio: M-20261201-0001. */
export function folioOrigen(prefijo: string, hoy: string, consecutivo: number): string {
  return `${prefijo}-${hoy.replaceAll('-', '')}-${String(consecutivo).padStart(4, '0')}`;
}
