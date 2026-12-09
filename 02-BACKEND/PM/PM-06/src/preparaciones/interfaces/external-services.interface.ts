import { OrigenTipo, Preparacion } from './preparacion.interface';

/** Respuesta de PM-05: GET /api/recetas/platillo/:id/calcular?porciones=N */
export interface CalculoReceta {
  platilloId: number;
  nombrePlatillo: string;
  rendimientoBase: number;
  porcionesSolicitadas: number;
  factorEscala: number;
  insumosRequeridos: {
    ingredienteId: number;
    nombreIngrediente: string;
    cantidadRequeridaBase: number;
    unidadBase: string;
  }[];
}

export interface ItemDescuento {
  ingredienteId: number;
  cantidad: number;
  unidad: string;
}

/** Detalle de un faltante, con el mismo formato que devuelve IV-02. */
export interface Faltante {
  ingredienteId: number;
  ingrediente?: string;
  unidad?: string;
  requerido?: number;
  disponible?: number;
  faltante?: number;
  vencidoNoUtilizable?: number;
}

/** Lo que PM-06 le manda a IV-02: POST /api/consumos (header Idempotency-Key). */
export interface SolicitudDescuento {
  idempotencyKey: string; // prep-{id}
  usuarioId: number;
  origenTipo: OrigenTipo;
  origenId: number;
  items: ItemDescuento[];
}

export interface IRecetasGateway {
  calcular(platilloId: number, porciones: number): Promise<CalculoReceta>;
}

/** Todo o nada. Un mismo origen no se descuenta dos veces (si ya se descontó, no falla). */
export interface IInventarioGateway {
  descontar(solicitud: SolicitudDescuento): Promise<void>;
}

export interface IPreparacionesRepository {
  buscarPorReferencia(referencia: string): Promise<Preparacion | null>;
  buscarPorId(id: number): Promise<Preparacion | null>;
  listar(): Promise<Preparacion[]>;
  guardar(data: Omit<Preparacion, 'id'>): Promise<Preparacion>;
  marcarDescontada(id: number): Promise<Preparacion>;
  eliminar(id: number): Promise<void>;
}

export const RECETAS_GATEWAY = 'RECETAS_GATEWAY';
export const INVENTARIO_GATEWAY = 'INVENTARIO_GATEWAY';
export const PREPARACIONES_REPOSITORY = 'PREPARACIONES_REPOSITORY';
