import { apiRequest, downloadFile } from './api';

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
  clienteId: number | null;
  /** null = público en general. */
  cliente: string | null;
  /** Usuario que registró la venta. */
  usuarioId?: number;
  cajero?: string | null;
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

export const crearVenta = (pedidoId: number, clienteId?: number) =>
  apiRequest<DetalleVentaApi>(API_IV04, '/api/ventas', {
    method: 'POST',
    body: JSON.stringify({ pedidoId, ...(clienteId ? { clienteId } : {}) }),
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
  cliente?: string;
  clienteId?: number | null;
  rfcReceptor?: string;
  razonSocial?: string;
  regimenFiscal?: string | null;
  usoCfdi?: string | null;
  uuidFiscal?: string | null;
  [campo: string]: unknown;
}

export const listarFacturas = () => listarTodo<DocumentoApi>('/api/facturas');
export const listarComprobantes = () => listarTodo<DocumentoApi>('/api/comprobantes');
export const obtenerFactura = (id: number) => apiRequest<DocumentoApi>(API_IV04, `/api/facturas/${id}`);
export const obtenerComprobante = (id: number) => apiRequest<DocumentoApi>(API_IV04, `/api/comprobantes/${id}`);

/** Sin cliente se factura a público en general (RFC XAXX010101000, uso S01). */
export const emitirFactura = (ventaId: number, receptor: { clienteId?: number; usoCfdi?: string } = {}) =>
  apiRequest<DocumentoApi>(API_IV04, '/api/facturas', {
    method: 'POST',
    body: JSON.stringify({
      ventaId,
      ...(receptor.clienteId ? { clienteId: receptor.clienteId } : {}),
      ...(receptor.usoCfdi ? { usoCfdi: receptor.usoCfdi } : {}),
    }),
  });

// Descargas generadas por las plantillas de IV-05.
export const descargarFacturaPdf = (id: number, folio: string) => downloadFile(API_IV04, `/api/facturas/${id}/pdf`, `${folio}.pdf`);
export const descargarFacturaXml = (id: number, folio: string) => downloadFile(API_IV04, `/api/facturas/${id}/xml`, `${folio}.xml`);
export const descargarComprobantePdf = (id: number, folio: string) => downloadFile(API_IV04, `/api/comprobantes/${id}/pdf`, `${folio}.pdf`);

// ---- Clientes (datos fiscales para facturar) ----
export interface ClaveCatalogo {
  clave: string;
  descripcion: string;
  personas: Array<'F' | 'M'>;
}

export interface CatalogosFiscales {
  regimenesFiscales: ClaveCatalogo[];
  usosCfdi: ClaveCatalogo[];
}

export interface ClienteApi {
  id: number;
  nombre: string;
  rfc: string | null;
  razonSocial: string | null;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  datosFiscalesCompletos: boolean;
  ventas: number;
  creadoEn: string;
}

export type DatosCliente = Partial<Pick<ClienteApi,
  'nombre' | 'rfc' | 'razonSocial' | 'regimenFiscal' | 'codigoPostal' | 'usoCfdi' | 'correo' | 'telefono' | 'activo'>>;

export const listarClientes = () => listarTodo<ClienteApi>('/api/clientes');
export const obtenerCatalogosFiscales = () => apiRequest<CatalogosFiscales>(API_IV04, '/api/catalogos/fiscales');

export const crearCliente = (datos: DatosCliente) =>
  apiRequest<ClienteApi>(API_IV04, '/api/clientes', { method: 'POST', body: JSON.stringify(datos) });

export const actualizarCliente = (id: number, datos: DatosCliente) =>
  apiRequest<ClienteApi>(API_IV04, `/api/clientes/${id}`, { method: 'PATCH', body: JSON.stringify(datos) });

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

// ---- PM-03 · pedidos disponibles para cobrar ----
const API_PM03 = (import.meta.env.VITE_PM03_URL || 'http://127.0.0.1:3004').replace(/\/$/, '');

export interface PedidoCobrable {
  id: number;
  folio: string;
  estado: string;
  nombreCliente: string;
  total: number;
}

export interface PartidaPedido {
  nombre: string;
  cantidad: number;
  importe: number;
}

/** Pedidos de PM-03 que todavía no tienen venta y no están cancelados. */
export async function listarPedidosCobrables(pedidosConVenta: Set<number>): Promise<PedidoCobrable[]> {
  const filas = await apiRequest<Array<Record<string, unknown>>>(API_PM03, '/api/pedidos?limite=100');
  return (Array.isArray(filas) ? filas : [])
    .map(p => ({
      id: Number(p.id),
      folio: String(p.folio ?? `Pedido #${p.id}`),
      estado: String(p.estado ?? ''),
      nombreCliente: String(p.nombre_cliente ?? 'Cliente mostrador'),
      total: aNumero(p.total),
    }))
    .filter(p => p.estado !== 'CANCELADO' && !pedidosConVenta.has(p.id));
}

/** Platillos de un pedido (PM-03), con su precio congelado. */
export async function obtenerPartidasPedido(pedidoId: number): Promise<PartidaPedido[]> {
  const pedido = await apiRequest<{ partidas?: Array<Record<string, unknown>> }>(API_PM03, `/api/pedidos/${pedidoId}`);
  return (pedido.partidas ?? []).map(p => ({
    nombre: String(p.nombre ?? `Platillo #${p.platillo_id}`),
    cantidad: Number(p.cantidad ?? 0),
    importe: aNumero(p.importe),
  }));
}
