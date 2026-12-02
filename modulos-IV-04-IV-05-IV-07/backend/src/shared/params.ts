import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min, Max } from 'class-validator';

// Valida los identificadores recibidos como parámetros de ruta.
export class IdParams {
  @ApiProperty({ minimum: 1, maximum: 4294967295, example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  id!: number;
}

// Centraliza los parámetros y límites de paginación de la API.
export class Pagination {
  @ApiPropertyOptional({ minimum: 1, default: 1, maximum: 4294967295 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4294967295)
  pagina = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite = 20;
}