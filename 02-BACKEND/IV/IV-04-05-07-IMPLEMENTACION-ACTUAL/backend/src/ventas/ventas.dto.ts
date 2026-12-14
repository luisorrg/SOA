import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { Pagination } from '../shared/params';
import { EstadoVenta, estadosVenta, MetodoPago, metodosPago, patronImporte } from './ventas.domain';

const maxId = 4294967295;
const recortar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

// Solicitudes de creación, consulta y cancelación de ventas.
export class CrearVentaDto {
  @ApiProperty({
    example: 1,
    minimum: 1,
    maximum: maxId,
    description: 'Pedido existente que se va a cobrar.',
  })
  @IsInt()
  @Min(1)
  @Max(maxId)
  pedidoId!: number;

  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    maximum: maxId,
    description: 'Cliente registrado (opcional). Sin cliente la venta es a público en general.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(maxId)
  clienteId?: number;
}

export class ListaVentasDto extends Pagination {
  @ApiPropertyOptional({ enum: estadosVenta })
  @IsOptional()
  @IsIn(estadosVenta)
  estado?: EstadoVenta;
}

export class CrearPagoDto {
  @ApiProperty({ enum: metodosPago, example: 'EFECTIVO' })
  @IsIn(metodosPago)
  metodo!: MetodoPago;

  @ApiProperty({
    example: '25.50',
    description: 'Importe decimal positivo en MXN, con hasta dos decimales.',
    pattern: patronImporte.source,
  })
  @IsString()
  @Matches(patronImporte)
  @Matches(/[1-9]/, { message: 'El pago debe ser mayor que cero.' })
  monto!: string;

  @ApiPropertyOptional({ maxLength: 120, example: 'Caja-01' })
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @Length(1, 120)
  referencia?: string;
}

export class CancelarVentaDto {
  @ApiProperty({ minLength: 1, maxLength: 255, example: 'El cliente canceló antes de pagar.' })
  @Transform(recortar)
  @IsString()
  @Length(1, 255)
  motivo!: string;
}

// Información general de la venta y sus importes en MXN.
export class ResumenVenta {
  @ApiProperty({ example: 2 })
  id!: number;
  @ApiProperty({ example: 'V-20261201-0002' })
  folio!: string;
  @ApiProperty({ example: 2 })
  pedidoId!: number;
  @ApiProperty({ enum: estadosVenta, example: 'PARCIAL' })
  estado!: EstadoVenta;
  @ApiProperty({ type: Number, nullable: true, example: 1 })
  clienteId!: number | null;
  @ApiProperty({ type: String, nullable: true, example: 'Carlos Hernández', description: 'null = público en general.' })
  cliente!: string | null;
  @ApiProperty({ example: 2, description: 'Usuario (cajero) que registró la venta.' })
  usuarioId!: number;
  @ApiProperty({ type: String, nullable: true, example: 'Caja 1', description: 'Nombre del usuario que registró la venta.' })
  cajero!: string | null;

  @ApiProperty({ example: '110.00' })
  subtotal!: string;
  @ApiProperty({ example: '0.00' })
  descuento!: string;
  @ApiProperty({ example: '0.00' })
  impuestos!: string;
  @ApiProperty({ example: '110.00' })
  total!: string;
  @ApiProperty({ example: '50.00' })
  pagado!: string;
  @ApiProperty({
    example: '60.00',
    description: 'Saldo cobrable. Cero en ventas canceladas o reembolsadas.',
  })
  saldo!: string;

  @ApiProperty({ example: '2026-12-01 12:15:00.000' })
  vendidoEn!: string;
}

// Partidas de la venta con los precios registrados al momento del cobro.
export class PartidaVenta {
  @ApiProperty({ example: 3 })
  id!: number;
  @ApiProperty({ example: 3 })
  pedidoPartidaId!: number;
  @ApiProperty({ example: 11 })
  platilloId!: number;
  @ApiProperty({
    example: 'Hamburguesa',
    description: 'Nombre actual del catálogo. El precio se conserva en la partida.',
  })
  nombre!: string;

  @ApiProperty({ example: 1 })
  cantidad!: number;
  @ApiProperty({ example: '65.00' })
  precioUnitario!: string;
  @ApiProperty({ example: '65.00' })
  importe!: string;
}

export class DetalleVenta extends ResumenVenta {
  @ApiProperty({ type: [PartidaVenta] })
  partidas!: PartidaVenta[];
  @ApiProperty({ type: String, nullable: true, example: null })
  motivoCancelacion!: string | null;
}

export class PaginaVentas {
  @ApiProperty({ type: [ResumenVenta] })
  datos!: ResumenVenta[];

  @ApiProperty({ example: 1 })
  pagina!: number;
  @ApiProperty({ example: 20 })
  limite!: number;
  @ApiProperty({ example: 2, description: 'Número de ventas que coinciden con el filtro.' })
  total!: number;
}

// Información de los pagos registrados y su estado de aplicación.
export class Pago {
  @ApiProperty({ example: 2 })
  id!: number;
  @ApiProperty({ example: 'PAG-20261201-0002' })
  folio!: string;
  @ApiProperty({ example: 2 })
  ventaId!: number;

  @ApiProperty({ enum: metodosPago })
  metodo!: MetodoPago;
  @ApiProperty({ example: '50.00' })
  monto!: string;
  @ApiProperty({ type: String, nullable: true, example: 'AUT-552301' })
  referencia!: string | null;

  @ApiProperty({ enum: ['APLICADO', 'PENDIENTE', 'RECHAZADO', 'REEMBOLSADO'] })
  estado!: string;
  @ApiProperty({ example: '2026-12-01 12:15:00.000' })
  pagadoEn!: string;
}

export class HistorialPagos {
  @ApiProperty({ type: [Pago] })
  datos!: Pago[];
}