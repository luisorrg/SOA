import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Pagination } from '../shared/params';

// Estados de compra y criterios de ordenamiento admitidos.
export const estadosCompra = ['REGISTRADA', 'RECIBIDA', 'RECIBIDA_PARCIAL', 'CANCELADA'] as const;
export type EstadoCompra = (typeof estadosCompra)[number];

const ordenes = ['fecha', 'registrado', 'recibido'] as const;

// Filtros de consulta y validación de los parámetros del reporte.
export class FiltroCompras extends Pagination {
  @ApiPropertyOptional({ example: '2026-11-28', description: 'Fecha inicial inclusiva.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  desde?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Fecha final inclusiva.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  hasta?: string;

  @ApiPropertyOptional({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4294967295)
  proveedorId?: number;

  @ApiPropertyOptional({ enum: estadosCompra })
  @IsOptional()
  @IsIn(estadosCompra)
  estado?: EstadoCompra;

  @ApiPropertyOptional({ enum: ordenes, default: 'fecha' })
  @IsIn(ordenes)
  orden: (typeof ordenes)[number] = 'fecha';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsIn(['asc', 'desc'])
  direccion: 'asc' | 'desc' = 'desc';
}

// Información general de la compra e importes registrados en MXN.
export class Compra {
  @ApiProperty({ example: 2 })
  id!: number;
  @ApiProperty({ example: 2 })
  proveedorId!: number;
  @ApiProperty({ example: 'Frutas y Verduras La Huerta' })
  proveedor!: string;

  @ApiProperty({ example: '2026-11-29', format: 'date' })
  fecha!: string;
  @ApiProperty({ type: String, nullable: true, example: 'NOT-882' })
  notaFolio!: string | null;
  @ApiProperty({ enum: estadosCompra })
  estado!: EstadoCompra;

  @ApiProperty({ example: '430.00' })
  registrado!: string;
  @ApiProperty({
    type: String, nullable: true, example: '387.00',
    description: 'Nulo hasta la recepción.',
  })
  recibido!: string | null;
}

// Ingredientes, cantidades y condiciones de recepción de cada partida.
export class PartidaCompra {
  @ApiProperty({ example: 3 })
  id!: number;
  @ApiProperty({ example: 7 })
  ingredienteId!: number;
  @ApiProperty({ example: 'Jitomate' })
  ingrediente!: string;
  @ApiProperty({ example: 'kg' })
  unidad!: string;

  @ApiProperty({ example: '10.000' })
  cantidad!: string;
  @ApiProperty({ example: '25.00' })
  costoUnitario!: string;

  @ApiProperty({ type: String, nullable: true, example: '9.000' })
  cantidadAceptada!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '1.000' })
  cantidadRechazada!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '1 kg de jitomate magullado' })
  motivoRechazo!: string | null;
}

// Información completa de una compra con sus partidas.
export class CompraDetallada extends Compra {
  @ApiProperty({ type: [PartidaCompra] })
  partidas!: PartidaCompra[];
}

// Importes acumulados de todas las compras que cumplen los filtros.
export class TotalesCompra {
  @ApiProperty({ example: '2650.00' })
  registrado!: string;
  @ApiProperty({ example: '2067.00', description: 'Suma de recepciones confirmadas del filtro.' })
  recibido!: string;
}

// Contrato de respuesta del reporte paginado.
export class ReporteCompras {
  @ApiProperty({ type: [Compra] })
  datos!: Compra[];
  @ApiProperty({ example: 1 })
  pagina!: number;
  @ApiProperty({ example: 20 })
  limite!: number;
  @ApiProperty({ example: 3 })
  total!: number;

  @ApiProperty({ type: TotalesCompra })
  totales!: TotalesCompra;
}