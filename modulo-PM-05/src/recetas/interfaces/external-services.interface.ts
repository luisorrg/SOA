import type { Receta, UnidadBase } from './receta.interface';

export type TipoPlatilloExterno = 'GUISO' | 'INDIVIDUAL' | 'BEBIDA' | 'COMBO';

export interface PlatilloExterno {
  id: number;
  nombre: string;
  tipo?: TipoPlatilloExterno;
  precio: number;
  esBebida?: boolean; // Regla RN-15 de BD-01: las bebidas no tienen receta
  activo: boolean;
}

export interface IngredienteExterno {
  id: number;
  nombre: string;
  unidadBase: UnidadBase; // 'kg' | 'l' | 'pza' entregado por IV-01
  esBebida: boolean;
  activo: boolean;
}

export interface IPlatillosGateway {
  obtenerPlatilloPorId(platilloId: number): Promise<PlatilloExterno | null>;
}

export interface IInventarioGateway {
  obtenerIngredientePorId(ingredienteId: number): Promise<IngredienteExterno | null>;
}

export interface IRecetasRepository {
  guardar(receta: Omit<Receta, 'id' | 'version' | 'creadoEn' | 'actualizadoEn'>): Promise<Receta>;
  buscarPorId(recetaId: number): Promise<Receta | null>;
  buscarPorPlatilloId(platilloId: number): Promise<Receta | null>;
  listarTodas(): Promise<Receta[]>;
}

export const PLATILLOS_GATEWAY = 'PLATILLOS_GATEWAY';
export const INVENTARIO_GATEWAY = 'INVENTARIO_GATEWAY';
export const RECETAS_REPOSITORY = 'RECETAS_REPOSITORY';