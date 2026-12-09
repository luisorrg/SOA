import { ArrayMinSize, ArrayMaxSize, IsArray, IsInt, IsIn, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class PartidaPedidoDto {
  @Type(() => Number) @IsInt() @Min(1)
  platillo_id!: number;

  @Type(() => Number) @IsInt() @Min(1) @Max(65535)
  cantidad!: number;

  @IsOptional() @IsString() @MaxLength(255)
  observaciones?: string;
}

export class CrearPedidoDto {
  @Type(() => Number) @IsInt() @Min(1)
  usuario_id!: number;

  @IsOptional() @IsString() @MaxLength(120)
  nombre_cliente?: string;

  @IsOptional() @IsString() @MaxLength(255)
  observaciones?: string;

  @IsOptional() @IsIn(['COMER_AQUI', 'PARA_LLEVAR'])
  modalidad?: 'COMER_AQUI' | 'PARA_LLEVAR';

  @IsOptional() @IsIn(['MOSTRADOR', 'TELEFONO', 'WHATSAPP'])
  canal?: 'MOSTRADOR' | 'TELEFONO' | 'WHATSAPP';

  // Fecha civil YYYY-MM-DD del menú contra el que se valida la disponibilidad.
  @IsOptional() @IsString() @MaxLength(10)
  fecha_menu?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => PartidaPedidoDto)
  partidas!: PartidaPedidoDto[];
}
