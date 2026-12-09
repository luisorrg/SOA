import { apiRequest } from './api';

// PM-01 · Catálogo de platillos (02-BACKEND/PM/PM-01, puerto 3011).
export const API_PM01 = import.meta.env.VITE_PM01_URL || 'http://localhost:3011';

export type TipoPlatillo = 'GUISO' | 'INDIVIDUAL' | 'BEBIDA' | 'COMBO';

export const TIPOS_PLATILLO: TipoPlatillo[] = ['GUISO', 'INDIVIDUAL', 'BEBIDA', 'COMBO'];

export interface PlatilloApi {
  id: number;
  nombre: string;
  tipo: TipoPlatillo;
  precio: number;
  descripcion: string | null;
  ingrediente_id: number | null;
  activo: number | boolean;
  disponible: number | boolean;
  creado_en?: string;
  actualizado_en?: string;
}

export interface GuardarPlatilloPayload {
  nombre: string;
  tipo: TipoPlatillo;
  precio: number;
  descripcion?: string | null;
  ingrediente_id?: number | null;
  disponible?: boolean;
}

export interface FiltrosPlatillos {
  tipo?: TipoPlatillo;
  /** false = incluir solo desactivados (auditoría). Por defecto la API devuelve activos. */
  activo?: boolean;
  /** true = activos y disponibles: lo que se puede vender hoy. */
  soloVendibles?: boolean;
}

export function esVerdadero(valor: number | boolean | undefined | null): boolean {
  return Number(valor) === 1 || valor === true;
}

export function listarPlatillos(filtros: FiltrosPlatillos = {}): Promise<PlatilloApi[]> {
  const params = new URLSearchParams();
  if (filtros.tipo) params.set('tipo', filtros.tipo);
  if (filtros.activo !== undefined) params.set('activo', String(filtros.activo));
  if (filtros.soloVendibles) params.set('soloVendibles', 'true');
  const query = params.toString();
  return apiRequest<PlatilloApi[]>(API_PM01, `/api/platillos${query ? `?${query}` : ''}`);
}

export function obtenerPlatillo(id: number): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, `/api/platillos/${id}`);
}

export function crearPlatillo(payload: GuardarPlatilloPayload): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, '/api/platillos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function editarPlatillo(id: number, payload: GuardarPlatilloPayload): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, `/api/platillos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function cambiarDisponibilidad(id: number, disponible: boolean): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, `/api/platillos/${id}/disponibilidad`, {
    method: 'PATCH',
    body: JSON.stringify({ disponible }),
  });
}

export function desactivarPlatillo(id: number): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, `/api/platillos/${id}/desactivar`, { method: 'PATCH' });
}

export function reactivarPlatillo(id: number, disponible = true): Promise<PlatilloApi> {
  return apiRequest<PlatilloApi>(API_PM01, `/api/platillos/${id}/reactivar`, {
    method: 'PATCH',
    body: JSON.stringify({ disponible }),
  });
}
