import { IsEnum, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { EstadoPedido } from '../dominio/estado-pedido.js';

export class CambiarEstadoDto {
  @IsEnum(EstadoPedido, { message: `estado debe ser uno de: ${Object.values(EstadoPedido).join(', ')}` })
  estado!: EstadoPedido;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  motivo?: string;

  /**
   * Opcional. Si el frontend reintenta la misma acción (doble clic, red lenta)
   * con la misma clave, se devuelve el resultado original en vez de un error.
   */
  @IsOptional()
  @IsString()
  @Length(8, 64)
  claveIdempotencia?: string;
}

export class CancelarPedidoDto {
  @IsString()
  @Length(3, 255, { message: 'motivo debe tener entre 3 y 255 caracteres' })
  motivo!: string;

  @IsOptional()
  @IsString()
  @Length(8, 64)
  claveIdempotencia?: string;
}
