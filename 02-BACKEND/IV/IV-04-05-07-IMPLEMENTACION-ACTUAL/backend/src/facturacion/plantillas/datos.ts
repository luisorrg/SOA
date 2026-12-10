// Datos que necesitan las plantillas de factura y comprobante.
// Se arman en DocumentosRepository a partir de la venta, sus partidas y sus pagos.

export interface Emisor {
  rfc: string;
  nombre: string;
  regimenFiscal: string;
  lugarExpedicion: string;
  domicilio: string;
  telefono: string;
}

// Datos del negocio configurables en el .env de la API (valores de prueba por omisión).
// EKU9003173C9 es el RFC de pruebas que publica el SAT para ambientes de desarrollo.
export function emisorDesdeEntorno(env: NodeJS.ProcessEnv = process.env): Emisor {
  return {
    rfc: (env.FACTURACION_EMISOR_RFC || 'EKU9003173C9').toUpperCase(),
    nombre: env.FACTURACION_EMISOR_NOMBRE || 'COCINA ECONOMICA',
    regimenFiscal: env.FACTURACION_EMISOR_REGIMEN || '626',
    lugarExpedicion: env.FACTURACION_LUGAR_EXPEDICION || '81200',
    domicilio: env.FACTURACION_EMISOR_DOMICILIO || 'Los Mochis, Sinaloa, México',
    telefono: env.FACTURACION_EMISOR_TELEFONO || '',
  };
}

export interface PartidaPlantilla {
  platilloId: number;
  nombre: string;
  cantidad: number;
  precioUnitario: string;
  importe: string;
}

export interface PagoPlantilla {
  folio: string;
  metodo: string;
  monto: string;
  referencia: string | null;
  pagadoEn: string;
}

export interface VentaPlantilla {
  folio: string;
  subtotal: string;
  descuento: string;
  impuestos: string;
  total: string;
  pagado: string;
  vendidoEn: string;
  cliente: string | null;
}

export interface ReceptorPlantilla {
  rfc: string;
  nombre: string;
  regimenFiscal: string;
  usoCfdi: string;
  codigoPostal: string;
}

export interface DatosFactura {
  folio: string;
  estado: string;
  fecha: string;
  uuidFiscal: string | null;
  subtotal: string;
  impuestos: string;
  total: string;
  receptor: ReceptorPlantilla;
  venta: VentaPlantilla;
  partidas: PartidaPlantilla[];
  pagos: PagoPlantilla[];
  emitidoPor: string | null;
}

export interface DatosComprobante {
  folio: string;
  tipo: 'TICKET' | 'RECIBO' | 'NOTA';
  estado: string;
  fecha: string;
  monto: string;
  venta: VentaPlantilla;
  partidas: PartidaPlantilla[];
  pago: PagoPlantilla | null;
  emitidoPor: string | null;
}

// Clave SAT de forma de pago según el método registrado en la venta.
export const FORMAS_PAGO: Record<string, { clave: string; descripcion: string }> = {
  EFECTIVO: { clave: '01', descripcion: 'Efectivo' },
  TRANSFERENCIA: { clave: '03', descripcion: 'Transferencia electrónica de fondos' },
  TARJETA: { clave: '04', descripcion: 'Tarjeta de crédito' },
  OTRO: { clave: '99', descripcion: 'Por definir' },
};

// La forma de pago de la factura es la del pago de mayor importe.
export function formaPagoPrincipal(pagos: PagoPlantilla[]) {
  const principal = [...pagos].sort((a, b) => Number(b.monto) - Number(a.monto))[0];
  return FORMAS_PAGO[principal?.metodo ?? 'OTRO'] ?? FORMAS_PAGO.OTRO;
}

export const dinero = (valor: string | number) =>
  '$' + Number(valor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "2026-12-01 13:10:00.000" -> "01/12/2026 13:10"
export function fechaLegible(valor: string): string {
  const [dia, hora = ''] = String(valor).split(/[ T]/);
  const [anio, mes, d] = dia.split('-');
  return d ? `${d}/${mes}/${anio} ${hora.slice(0, 5)}`.trim() : String(valor);
}

// "2026-12-01 13:10:00.000" -> "2026-12-01T13:10:00" (formato de fecha del CFDI)
export function fechaCfdi(valor: string): string {
  const [dia, hora = '00:00:00'] = String(valor).split(/[ T]/);
  return `${dia}T${hora.slice(0, 8).padEnd(8, ':00')}`;
}

// Reparte un importe entre las partidas en proporción a su importe; el ajuste por redondeo va en la última.
export function repartir(total: string, importes: string[]): string[] {
  const totalCentavos = Math.round(Number(total) * 100);
  const base = importes.reduce((suma, importe) => suma + Math.round(Number(importe) * 100), 0);

  if (!totalCentavos || !base) {
    return importes.map(() => '0.00');
  }

  let asignado = 0;

  return importes.map((importe, indice) => {
    const parte = indice === importes.length - 1
      ? totalCentavos - asignado
      : Math.round((Math.round(Number(importe) * 100) * totalCentavos) / base);

    asignado += parte;
    return (parte / 100).toFixed(2);
  });
}
