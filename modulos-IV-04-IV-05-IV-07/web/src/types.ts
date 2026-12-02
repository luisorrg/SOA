// Estructura común de las respuestas paginadas.
export interface Lista<T> {
  datos: T[];
  pagina: number;
  limite: number;
  total: number;
}

// IV-04: Ventas y pagos.
export interface Venta {
  id: number;
  folio: string;
  pedidoId: number;
  estado: string;
  subtotal: string;
  descuento: string;
  impuestos: string;
  total: string;
  pagado: string;
  saldo: string;
  vendidoEn: string;
}

export interface DetalleVenta extends Venta {
  partidas: {
    id: number;
    pedidoPartidaId: number;
    platilloId: number;
    nombre: string;
    cantidad: number;
    precioUnitario: string;
    importe: string;
  }[];

  motivoCancelacion: string | null;
}

export interface Pago {
  id: number;
  folio: string;
  ventaId: number;
  metodo: string;
  monto: string;
  referencia: string | null;
  estado: string;
  pagadoEn: string;
}

// IV-05: Facturación interna no fiscal y comprobantes.
export interface Documento {
  id: number;
  folio: string;
  ventaId: number;
  ventaFolio: string;
  tipo: string;
  pagoId: number | null;
  estado: string;
  fecha: string;
  monto: string;
  leyenda: string;
}

export interface DetalleDocumento extends Documento {
  subtotal: string;
  descuento: string;
  impuestos: string;
  totalVenta: string;

  partidas: {
    platilloId: number;
    nombre: string;
    cantidad: number;
    precioUnitario: string;
    importe: string;
  }[];
}

// IV-07: Reporte de compras.
export interface Compra {
  id: number;
  proveedorId: number;
  proveedor: string;
  fecha: string;
  notaFolio: string | null;
  estado: string;
  registrado: string;
  recibido: string | null;
}

export interface DetalleCompra extends Compra {
  partidas: {
    id: number;
    ingredienteId: number;
    ingrediente: string;
    unidad: string;
    cantidad: string;
    costoUnitario: string;
    cantidadAceptada: string | null;
    cantidadRechazada: string | null;
    motivoRechazo: string | null;
  }[];
}

export interface ReporteCompras extends Lista<Compra> {
  totales: {
    registrado: string;
    recibido: string;
  };
}