import type { UnidadBase } from '../comun/unidades.js';

export const ESTADOS_COMPRA = ['REGISTRADA', 'RECIBIDA', 'RECIBIDA_PARCIAL', 'CANCELADA'] as const;
export type EstadoCompra = (typeof ESTADOS_COMPRA)[number];

export function esEstadoCompra(valor: string): valor is EstadoCompra {
  return (ESTADOS_COMPRA as readonly string[]).includes(valor);
}

export interface PartidaDetalle {
  id: number;
  ingredienteId: number;
  ingrediente: string;
  unidad: string;
  cantidad: string;
  costoUnitario: string;
  cantidadAceptada: string | null;
  cantidadRechazada: string | null;
  motivoRechazo: string | null;
  controlaCaducidad: boolean;
}

export interface LoteDetalle {
  id: number;
  codigo: string;
  fechaCaducidad: string | null;
  saldo: string;
  unidad: string;
  costoUnitarioBase: string;
  estado: string;
  recibidoEn: string;
}

export interface CompraDetalle {
  id: number;
  proveedorId: number;
  proveedor: string;
  fecha: string;
  notaFolio: string | null;
  estado: EstadoCompra;
  total: string;
  totalRecibido: string | null;
  recibidaEn: string | null;
  registradoPor: number;
  registradoPorNombre: string;
  recibidoPor: number | null;
  recibidoPorNombre: string | null;
  partidas: PartidaDetalle[];
  lotes: LoteDetalle[];
}

export interface CompraListado {
  id: number;
  proveedorId: number;
  proveedor: string;
  fecha: string;
  notaFolio: string | null;
  estado: EstadoCompra;
  total: string;
  totalRecibido: string | null;
  recibidaEn: string | null;
  totalPartidas: number;
}

export interface CompraEstadoFila {
  id: number;
  estado: EstadoCompra;
}

export interface ProveedorFila {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface UsuarioFila {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface IngredienteFila {
  id: number;
  nombre: string;
  unidadBase: UnidadBase;
  activo: boolean;
  controlaCaducidad: boolean;
}

/** Partida tal como se lee para validar una recepción. */
export interface PartidaFila {
  id: number;
  ingredienteId: number;
  ingrediente: string;
  unidad: string;
  cantidad: string;
  costoUnitario: string;
  controlaCaducidad: boolean;
}
