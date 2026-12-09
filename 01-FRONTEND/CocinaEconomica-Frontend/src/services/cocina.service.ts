import { authFetch } from './api';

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
