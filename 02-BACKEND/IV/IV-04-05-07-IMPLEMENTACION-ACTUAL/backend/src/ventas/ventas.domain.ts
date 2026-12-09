import { createHash } from 'node:crypto';

export const estadosVenta = ['PENDIENTE', 'PARCIAL', 'PAGADA', 'CANCELADA', 'REEMBOLSADA'] as const;
export const metodosPago = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'OTRO'] as const;
export type EstadoVenta = (typeof estadosVenta)[number];
export type MetodoPago = (typeof metodosPago)[number];

// DECIMAL(12,2) admite diez dígitos enteros y dos decimales.
export const patronImporte = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;
export const patronLlavePago = /^[A-Za-z0-9._:-]{8,100}$/;
export const maximoCentavos = 999999999999n;

export class ReglaVentaError extends Error {}

// Convierte importes a centavos enteros para evitar errores de precisión.
export function centavos(importe: string): bigint {
  if (!patronImporte.test(importe)) {
    throw new ReglaVentaError('El importe excede la precisión admitida.');
  }

  const [entero, fraccion = ''] = importe.split('.');
  return BigInt(entero) * 100n + BigInt(fraccion.padEnd(2, '0'));
}

export function decimal(importe: bigint): string {
  if (importe < 0n || importe > maximoCentavos) {
    throw new ReglaVentaError('El importe está fuera de rango.');
  }

  return `${importe / 100n}.${String(importe % 100n).padStart(2, '0')}`;
}

// Calcula el importe del pedido a partir de sus cantidades y precios unitarios.
export function importePedido(partidas: ReadonlyArray<{ cantidad: number; precioUnitario: string }>): string {
  if (!partidas.length) {
    throw new ReglaVentaError('El pedido no tiene partidas.');
  }

  let suma = 0n;

  for (const partida of partidas) {
    const precio = centavos(partida.precioUnitario);

    if (!Number.isSafeInteger(partida.cantidad) || partida.cantidad < 1 || precio === 0n) {
      throw new ReglaVentaError('El pedido tiene una cantidad o precio inválido.');
    }

    suma += BigInt(partida.cantidad) * precio;
  }

  return decimal(suma);
}

export function saldoCobrable(estado: EstadoVenta, total: string, pagado: string): string {
  if (estado === 'CANCELADA' || estado === 'REEMBOLSADA') {
    return '0.00';
  }

  return decimal(centavos(total) - centavos(pagado));
}

// Determina el estado de la venta después de aplicar un pago válido.
export function estadoTrasPago(estado: EstadoVenta, total: string, pagado: string, monto: string): EstadoVenta {
  if (estado !== 'PENDIENTE' && estado !== 'PARCIAL') {
    throw new ReglaVentaError('La venta no admite pagos.');
  }

  const abono = centavos(monto);

  if (abono === 0n) {
    throw new ReglaVentaError('El pago debe ser mayor que cero.');
  }

  const pendiente = centavos(total) - centavos(pagado) - abono;

  if (pendiente < 0n) {
    throw new ReglaVentaError('El pago excede el saldo pendiente.');
  }

  return pendiente === 0n ? 'PAGADA' : 'PARCIAL';
}

export function huellaDePago(llave: string): string {
  return 'IV04:pago:v1:' + createHash('sha256').update(llave).digest('hex');
}

const prefijoCancelacion = 'IV04:cancelacion:v1:';
type RegistroCancelacion = { usuarioId: number; motivo: string; fecha: string };

// Conserva las observaciones anteriores y registra los datos de cancelación.
export function anotarCancelacion(anterior: string | null, registro: RegistroCancelacion): string {
  const nota = [anterior, prefijoCancelacion + JSON.stringify(registro)].filter(Boolean).join('\n');

  if ([...nota].length > 500) {
    throw new ReglaVentaError('Las observaciones existentes dejan poco espacio. Acorte el motivo de cancelación.');
  }

  return nota;
}

export function leerCancelacion(nota: string | null): RegistroCancelacion | undefined {
  const ultimaLinea = nota?.split('\n').at(-1);

  if (!ultimaLinea?.startsWith(prefijoCancelacion)) {
    return undefined;
  }

  try {
    const valor: unknown = JSON.parse(ultimaLinea.slice(prefijoCancelacion.length));

    if (
      typeof valor === 'object' &&
      valor !== null &&
      'usuarioId' in valor &&
      typeof valor.usuarioId === 'number' &&
      'motivo' in valor &&
      typeof valor.motivo === 'string' &&
      'fecha' in valor &&
      typeof valor.fecha === 'string'
    ) {
      return { usuarioId: valor.usuarioId, motivo: valor.motivo, fecha: valor.fecha };
    }
  } catch {
    // Las ventas históricas pueden contener observaciones de texto libre.
  }

  return undefined;
}