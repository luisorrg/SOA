import { apiRequest } from './api';

// IV-04 (ventas y pagos), IV-05 (facturación interna) e IV-07 (reporte de compras)
// viven en la misma API agrupada (puerto 3010). Autentica con el token de PM-07.
export const API_IV04 = (import.meta.env.VITE_IV04_URL || 'http://127.0.0.1:3010').replace(/\/$/, '');
// IV-06 · Reporte de ventas (puerto 3009).
export const API_IV06 = (import.meta.env.VITE_IV06_URL || 'http://localhost:3009').replace(/\/$/, '');

export type EstadoVenta = 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'CANCELADA' | 'REEMBOLSADA';
export type MetodoPago = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'OTRO';

export interface VentaApi {
  id: number;
  folio: string;
  pedidoId: number;
  estado: EstadoVenta;
  subtotal: string;
  descuento: string;
  impuestos: string;
  total: string;
  pagado: string;
  saldo: string;
  vendidoEn: string;
}

export interface PartidaVentaApi {
  id: number;
  platilloId: number;
  nombre: string;
  cantidad: number;
  precioUnitario: string;
  importe: string;
}

export interface DetalleVentaApi extends VentaApi {
  partidas: PartidaVentaApi[];
  motivoCancelacion: string | null;
}

export interface PagoApi {
  id: number;
  folio: string;
  ventaId: number;
  metodo: MetodoPago;
  monto: string;
  referencia: string | null;
  estado: string;
  pagadoEn: string;
}

export interface Pagina<T> {
  datos: T[];
  pagina: number;
  limite: number;
  total: number;
}

export const aNumero = (valor: unknown) => Number(valor ?? 0) || 0;

/** Llave de idempotencia: 8–100 caracteres [A-Za-z0-9._:-]. */
export function nuevaLlave(prefijo: string): string {
  const aleatorio = Math.random().toString(36).slice(2, 10);
  return `${prefijo}-${Date.now()}-${aleatorio}`;
}

/** Recorre todas las páginas (máximo 100 registros por página). */
export async function listarTodo<T>(ruta: string, maxPaginas = 10): Promise<T[]> {
  const separador = ruta.includes('?') ? '&' : '?';
  const resultado: T[] = [];
  for (let pagina = 1; pagina <= maxPaginas; pagina += 1) {
    const respuesta = await apiRequest<Pagina<T>>(API_IV04, `${ruta}${separador}pagina=${pagina}&limite=100`);
    resultado.push(...(respuesta.datos ?? []));
    if (resultado.length >= respuesta.total || !respuesta.datos?.length) break;
  }
  return resultado;
}

export const listarVentas = () => listarTodo<VentaApi>('/api/ventas');

export const obtenerVenta = (id: number) => apiRequest<DetalleVentaApi>(API_IV04, `/api/ventas/${id}`);

export const crearVenta = (pedidoId: number) =>
  apiRequest<DetalleVentaApi>(API_IV04, '/api/ventas', {
    method: 'POST',
    body: JSON.stringify({ pedidoId }),
  });

export const listarPagos = (ventaId: number) =>
  apiRequest<{ datos: PagoApi[] }>(API_IV04, `/api/ventas/${ventaId}/pagos`).then(r => r.datos ?? []);

export const registrarPago = (
  ventaId: number,
  pago: { metodo: MetodoPago; monto: string; referencia?: string },
  llave: string,
) =>
  apiRequest<PagoApi>(API_IV04, `/api/ventas/${ventaId}/pagos`, {
    method: 'POST',
    headers: { 'Idempotency-Key': llave },
    body: JSON.stringify(pago),
  });

export const cancelarVenta = (ventaId: number, motivo: string) =>
  apiRequest<DetalleVentaApi>(API_IV04, `/api/ventas/${ventaId}/cancelacion`, {
    method: 'POST',
    body: JSON.stringify({ motivo }),
  });

// ---- IV-05 · documentos internos ----
export type TipoComprobante = 'TICKET' | 'RECIBO' | 'NOTA';

export interface DocumentoApi {
  id: number;
  folio: string;
  ventaId: number;
  tipo?: string;
  estado?: string;
  [campo: string]: unknown;
}

export const listarFacturas = () => listarTodo<DocumentoApi>('/api/facturas');
export const listarComprobantes = () => listarTodo<DocumentoApi>('/api/comprobantes');
export const obtenerFactura = (id: number) => apiRequest<DocumentoApi>(API_IV04, `/api/facturas/${id}`);
export const obtenerComprobante = (id: number) => apiRequest<DocumentoApi>(API_IV04, `/api/comprobantes/${id}`);

export const emitirFactura = (ventaId: number) =>
  apiRequest<DocumentoApi>(API_IV04, '/api/facturas', {
    method: 'POST',
    body: JSON.stringify({ ventaId }),
  });

export const emitirComprobante = (ventaId: number, tipo: TipoComprobante, pagoId?: number) =>
  apiRequest<DocumentoApi>(API_IV04, '/api/comprobantes', {
    method: 'POST',
    headers: { 'Idempotency-Key': nuevaLlave(`comp-${ventaId}`) },
    body: JSON.stringify({ ventaId, tipo, ...(pagoId ? { pagoId } : {}) }),
  });

// ---- IV-07 · reporte de compras ----
export interface CompraReporteApi {
  id: number;
  proveedorId: number;
  proveedor: string;
  fecha: string;
  notaFolio: string | null;
  estado: 'REGISTRADA' | 'RECIBIDA' | 'RECIBIDA_PARCIAL' | 'CANCELADA';
  registrado: string;
  recibido: string | null;
  partidas?: Array<{
    ingrediente: string;
    unidad: string;
    cantidad: string;
    costoUnitario: string;
  }>;
}

export function listarReporteCompras(desde: string, hasta: string) {
  const filtros = new URLSearchParams({ desde, hasta, orden: 'fecha', direccion: 'desc' });
  return listarTodo<CompraReporteApi>(`/api/reportes/compras?${filtros.toString()}`);
}

export const obtenerCompraReporte = (id: number) =>
  apiRequest<CompraReporteApi>(API_IV04, `/api/reportes/compras/${id}`);
