import { IsDateString, IsIn, IsOptional, Matches } from 'class-validator';

export const ESTADOS_REPORTE = [
  'PENDIENTE',
  'PARCIAL',
  'PAGADA',
  'CANCELADA',
  'REEMBOLSADA',
  'TODAS',
] as const;

export const METODOS_PAGO = [
  'EFECTIVO',
  'TARJETA',
  'TRANSFERENCIA',
  'OTRO',
] as const;

export type EstadoReporte = (typeof ESTADOS_REPORTE)[number];
export type MetodoPago = (typeof METODOS_PAGO)[number];

export class FiltroReporteVentasDto {
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaInicio!: string;

  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaFin!: string;

  @IsOptional()
  @IsIn(METODOS_PAGO)
  metodo?: MetodoPago;

  @IsOptional()
  @IsIn(ESTADOS_REPORTE)
  estado: EstadoReporte = 'PAGADA';
}
