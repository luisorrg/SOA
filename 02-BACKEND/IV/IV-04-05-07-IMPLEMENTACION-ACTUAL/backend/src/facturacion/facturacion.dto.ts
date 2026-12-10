import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { USOS_CFDI } from '../clientes/catalogos-fiscales';
import { Pagination } from '../shared/params';

// Identificación y tipos de documentos internos permitidos.
export const leyendaInterna = 'Comprobante interno sin validez fiscal';
export const tiposComprobante = ['TICKET', 'RECIBO', 'NOTA'] as const;
export type TipoComprobante = (typeof tiposComprobante)[number];

// Venta a la que se emite el documento.
export class DocumentoDeVenta {
  @ApiProperty({ minimum: 1, example: 2 })
  @IsInt()
  @Min(1)
  @Max(4294967295)
  ventaId!: number;
}

// Datos requeridos para emitir una factura. Sin cliente se factura a público en general.
export class NuevaFactura extends DocumentoDeVenta {
  @ApiPropertyOptional({
    minimum: 1,
    example: 1,
    description: 'Cliente receptor con datos fiscales completos. Si se omite se usa el cliente de la venta o, si no tiene, público en general.',
  })
  @ValidateIf((_obj, valor: unknown) => valor !== undefined)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  clienteId?: number;

  @ApiPropertyOptional({ enum: USOS_CFDI.map((uso) => uso.clave), example: 'G03', description: 'Por omisión, el uso habitual del cliente.' })
  @ValidateIf((_obj, valor: unknown) => valor !== undefined)
  @IsIn(USOS_CFDI.map((uso) => uso.clave), { message: 'El uso del CFDI no está en el catálogo del SAT.' })
  usoCfdi?: string;
}

// Solicitud de un comprobante asociado a una venta o a un pago aplicado.
export class NuevoComprobante extends DocumentoDeVenta {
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

  @ApiProperty({ example: 'Carlos Hernández', description: 'Receptor de la factura o cliente de la venta.' })
  cliente!: string;
  @ApiProperty({ type: Number, nullable: true, example: 1 })
  clienteId!: number | null;

  // Solo en facturas.
  @ApiPropertyOptional({ example: 'HEMC900101ABC' })
  rfcReceptor?: string;
  @ApiPropertyOptional({ example: 'CARLOS HERNANDEZ MENDEZ' })
  razonSocial?: string;
  @ApiPropertyOptional({ type: String, nullable: true, example: '612' })
  regimenFiscal?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'G03' })
  usoCfdi?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'UUID del timbrado; null mientras no se timbre.' })
  uuidFiscal?: string | null;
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