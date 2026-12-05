export type EstadoPreparacion = 'PENDIENTE' | 'DESCONTADA';
export type MomentoDescuento = 'INMEDIATO' | 'AL_ENTREGAR';
/** Tipos de origen que acepta IV-02 para preparaciones. */
export type OrigenTipo = 'PREPARACION_LOTE' | 'PREPARACION_PEDIDO';

export interface InsumoConsumo {
  ingredienteId: number;
  nombreIngrediente: string;
  cantidad: number; // unidad base de inventario, máx. 3 decimales (regla de IV-02)
  unidad: string; // kg | l | pza
}

export interface Preparacion {
  id: number; // es el origenId que se manda a IV-02
  referencia: string; // llave de idempotencia de PM-06 (ej. "PED-120-PLT-1")
  platilloId: number;
  nombrePlatillo: string;
  porciones: number;
  momento: MomentoDescuento;
  origenTipo: OrigenTipo;
  estado: EstadoPreparacion;
  insumos: InsumoConsumo[];
  creadaEn: string;
  descontadaEn: string | null;
}
