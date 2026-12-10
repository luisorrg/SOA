import { authFetch } from './api';
import { listarPlatillos } from './platillos.service';

// Servicios de cocina: PM-05 (recetas) e IV-01 (existencias).
export const API_PM05 = (import.meta.env.VITE_PM05_URL || 'http://localhost:3006/api').replace(/\/$/, '');
export const API_IV01 = (import.meta.env.VITE_IV01_URL || 'http://localhost:3000').replace(/\/$/, '');

export type PlatilloConReceta = {
  id: number;
  nombre: string;
  rendimiento: number;
};

export type InsumoRequerido = {
  ingredienteId: number;
  nombreIngrediente: string;
  cantidad: number;
  unidad: string;
};

async function leerJson<T>(res: Response, servicio: string): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const mensaje = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
    throw new Error(mensaje || `${servicio} respondió con estado HTTP ${res.status}`);
  }
  return data as T;
}

/** Platillos que tienen receta registrada en PM-05 (las bebidas no llevan receta, RN-15). */
export async function listarPlatillosConReceta(): Promise<PlatilloConReceta[]> {
  const res = await authFetch(`${API_PM05}/recetas`);
  const recetas = await leerJson<Array<Record<string, unknown>>>(res, 'PM-05');
  const porPlatillo = new Map<number, PlatilloConReceta>();
  for (const r of Array.isArray(recetas) ? recetas : []) {
    const id = Number(r.platilloId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const rendimiento = Number(r.rendimientoPorciones ?? 1);
    porPlatillo.set(id, {
      id,
      nombre: String(r.nombrePlatillo ?? `Platillo #${id}`),
      rendimiento,
    });
  }
  // PM-05 no siempre envía el nombre: se completa con el catálogo de PM-01.
  try {
    const catalogo = await listarPlatillos();
    const nombres = new Map(catalogo.map(pl => [Number(pl.id), pl.nombre] as const));
    for (const platillo of porPlatillo.values()) {
      const nombre = nombres.get(platillo.id);
      if (nombre) platillo.nombre = nombre;
    }
  } catch {
    // Sin PM-01 se muestran los nombres que haya enviado PM-05.
  }
  return Array.from(porPlatillo.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Insumos en unidad base que requiere preparar N porciones (PM-05, sin tocar inventario). */
export async function calcularInsumos(platilloId: number, porciones: number): Promise<InsumoRequerido[]> {
  const res = await authFetch(`${API_PM05}/recetas/platillo/${platilloId}/calcular?porciones=${porciones}`);
  const data = await leerJson<{ insumos?: InsumoRequerido[] }>(res, 'PM-05');
  return Array.isArray(data.insumos) ? data.insumos : [];
}

export type ExistenciaIngrediente = {
  ingredienteId: number;
  ingrediente: string;
  unidad: string;
  utilizable: number;
  vencido: number;
};

/** Saldo utilizable por ingrediente (IV-01). Los lotes vencidos no cuentan como disponibles. */
export async function obtenerExistenciasPorIngrediente(): Promise<Map<number, ExistenciaIngrediente>> {
  const res = await authFetch(`${API_IV01}/api/existencias`);
  const data = await leerJson<unknown>(res, 'IV-01');
  const lista = Array.isArray(data) ? data : ((data as { datos?: unknown[] })?.datos ?? []);
  const mapa = new Map<number, ExistenciaIngrediente>();
  for (const fila of lista as Array<Record<string, unknown>>) {
    const id = Number(fila.ingredienteId ?? fila.id);
    mapa.set(id, {
      ingredienteId: id,
      ingrediente: String(fila.ingrediente ?? fila.nombre ?? `Ingrediente #${id}`),
      unidad: String(fila.unidad ?? fila.unidadBase ?? ''),
      utilizable: Number(fila.utilizable ?? 0),
      vencido: Number(fila.vencido ?? 0),
    });
  }
  return mapa;
}

/** Fecha local YYYYMMDD para armar referencias únicas. */
export function hoyCompacto(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * PM-05 responde { rendimientoPorcionesBase, insumos: [{ cantidad, unidad }] }; las pantallas de
 * cocina usan { rendimientoBase, factorEscala, insumosRequeridos: [{ cantidadRequeridaBase, unidadBase }] }.
 * Se aceptan ambas formas para no depender del nombre exacto de los campos.
 */
export function normalizarCalculo(data: Record<string, any>) {
  const rendimientoBase = Number(data.rendimientoBase ?? data.rendimientoPorcionesBase ?? 1) || 1;
  const porcionesSolicitadas = Number(data.porcionesSolicitadas ?? 0);
  const lista: Array<Record<string, any>> = Array.isArray(data.insumosRequeridos)
    ? data.insumosRequeridos
    : Array.isArray(data.insumos)
      ? data.insumos
      : [];
  return {
    platilloId: Number(data.platilloId),
    nombrePlatillo: String(data.nombrePlatillo ?? `Platillo #${data.platilloId}`),
    rendimientoBase,
    porcionesSolicitadas,
    factorEscala: Number(data.factorEscala ?? (porcionesSolicitadas / rendimientoBase).toFixed(3)),
    insumosRequeridos: lista.map(i => ({
      ingredienteId: Number(i.ingredienteId),
      nombreIngrediente: String(i.nombreIngrediente ?? `Ingrediente #${i.ingredienteId}`),
      cantidadRequeridaBase: Number(i.cantidadRequeridaBase ?? i.cantidad ?? 0),
      unidadBase: String(i.unidadBase ?? i.unidad ?? '')
    }))
  };
}

/** PM-06 guarda estado DESCONTADA y creadaEn; las pantallas muestran DESCONTADO y fecha. */
export function normalizarPreparacion(p: Record<string, any>) {
  return {
    ...p,
    id: Number(p.id),
    referencia: String(p.referencia ?? ''),
    platilloId: Number(p.platilloId),
    nombrePlatillo: p.nombrePlatillo ? String(p.nombrePlatillo) : undefined,
    porciones: Number(p.porciones),
    momento: (p.momento === 'AL_ENTREGAR' ? 'AL_ENTREGAR' : 'INMEDIATO') as 'INMEDIATO' | 'AL_ENTREGAR',
    estado: (p.estado === 'DESCONTADA' || p.estado === 'DESCONTADO' ? 'DESCONTADO' : 'PENDIENTE') as
      | 'DESCONTADO'
      | 'PENDIENTE',
    fecha: p.fecha ?? (p.creadaEn ? new Date(p.creadaEn).toLocaleString('es-MX') : undefined)
  };
}
