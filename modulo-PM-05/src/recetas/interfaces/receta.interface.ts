export type UnidadBase = 'kg' | 'l' | 'pza';

export interface IngredienteReceta {
  ingredienteId: number;
  nombreIngrediente?: string;
  cantidad: number;
  unidad: string; // Ej. 'g', 'kg', 'ml', 'l', 'pza'
  unidadBase?: UnidadBase;
  orden: number;
}

export interface Receta {
  id: number;
  platilloId: number;
  nombrePlatillo?: string;
  version: number;
  rendimientoPorciones: number;
  ingredientes: IngredienteReceta[];
  creadoEn: Date;
  actualizadoEn: Date;
}

export interface InsumoCalculado {
  ingredienteId: number;
  nombreIngrediente: string;
  /** Cantidad en la unidad escrita en la receta (ej. g o ml) */
  cantidadRecetaTotal: number;
  unidadReceta: string;
  /** Cantidad convertida a unidad base de IV-01 (kg, l, pza), lista para POST /api/consumos */
  cantidad: number;
  unidad: UnidadBase;
}

export interface ResultadoCalculoInsumos {
  recetaId: number;
  platilloId: number;
  nombrePlatillo: string;
  version: number;
  rendimientoPorcionesBase: number;
  porcionesSolicitadas: number;
  insumos: InsumoCalculado[];
}