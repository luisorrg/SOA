import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { Pagination } from '../shared/params';

// Identificación y tipos de documentos internos permitidos.
export const leyendaInterna = 'Comprobante interno sin validez fiscal';
export const tiposComprobante = ['TICKET', 'RECIBO', 'NOTA'] as const;
export type TipoComprobante = (typeof tiposComprobante)[number];

// Datos requeridos para emitir una factura interna.
export class NuevaFactura {
  @ApiProperty({ minimum: 1, example: 2 })
  @IsInt()
  @Min(1)
  @Max(4294967295)
  ventaId!: number;
}

export class CancelarFactura {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 255)
  motivo!: string;
}

// Solicitud de un comprobante asociado a una venta o a un pago aplicado.
export class NuevoComprobante extends NuevaFactura {
  @ApiProperty({ enum: tiposComprobante, example: 'RECIBO' })
  @IsIn(tiposComprobante)
  tipo!: TipoComprobante;

  @ApiPropertyOptional({
    minimum: 1,
    example: 2,
    description: 'Pago aplicado de esta venta. Si se omite, el comprobante ampara el total de la venta.',
  })
  @ValidateIf((_obj, valor: unknown) => valor !== undefined)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  pagoId?: number;
}

// Permite consultar documentos por venta utilizando paginación.
export class FiltroDocumentos extends Pagination {
  @ApiPropertyOptional({ minimum: 1, example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  ventaId?: number;
}

// Información general de las facturas y comprobantes internos.
export class Documento {
  @ApiProperty({ example: 1 })
  id!: number;
  @ApiProperty({ example: 'FAC-20261201-0001' })
  folio!: string;
  @ApiProperty({ example: 1 })
  ventaId!: number;
  @ApiProperty({ example: 'V-20261201-0001' })
  ventaFolio!: string;

  @ApiProperty({ enum: ['FACTURA', ...tiposComprobante] })
  tipo!: 'FACTURA' | TipoComprobante;
  @ApiProperty({ type: Number, nullable: true })
  pagoId!: number | null;
  @ApiProperty({ example: 'EMITIDA' })
  estado!: string;

  @ApiProperty({
    example: '2026-12-01 13:10:00.000',
    description: 'Fecha local de emisión, o de creación para borradores.',
  })
  fecha!: string;

  @ApiProperty({ example: '110.00', description: 'Importe en MXN que ampara el documento.' })
  monto!: string;
  @ApiProperty({ example: leyendaInterna })
  leyenda!: string;
}

// Partidas de la venta con sus cantidades, precios e importes.
export class PartidaDocumento {
  @ApiProperty({ example: 10 })
  platilloId!: number;
  @ApiProperty({ example: 'Tacos al pastor' })
  nombre!: string;
  @ApiProperty({ example: 1 })
  cantidad!: number;

  @ApiProperty({ example: '85.00' })
  precioUnitario!: string;
  @ApiProperty({ example: '85.00' })
  importe!: string;
}

// Extiende el documento con el desglose económico y las partidas de la venta.
export class CancelacionFactura {
  @ApiProperty()
  motivo!: string;

  @ApiProperty()
  usuarioId!: number;

  @ApiProperty()
  fecha!: string;
}

export class DocumentoDetallado extends Documento {
  @ApiProperty({ example: '110.00', description: 'Subtotal bruto de las partidas de la venta.' })
  subtotal!: string;
  @ApiProperty({ example: '0.00' })
  descuento!: string;
  @ApiProperty({ example: '0.00' })
  impuestos!: string;
  @ApiProperty({ example: '110.00' })
  totalVenta!: string;

  @ApiProperty({ type: [PartidaDocumento] })
  partidas!: PartidaDocumento[];

  @ApiPropertyOptional({ type: CancelacionFactura })
  cancelacion?: CancelacionFactura;
}

// Contrato de respuesta para el listado paginado de documentos.
export class ListaDocumentos {
  @ApiProperty({ type: [Documento] })
  datos!: Documento[];

  @ApiProperty({ example: 1 })
  pagina!: number;
  @ApiProperty({ example: 20 })
  limite!: number;
  @ApiProperty({ example: 1 })
  total!: number;
}
