import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class IngredienteRecetaDto {
  @IsInt({ message: 'ingredienteId debe ser un número entero positivo.' })
  @IsPositive({ message: 'ingredienteId debe ser mayor a 0.' })
  ingredienteId: number;

  @IsNumber({}, { message: 'cantidad debe ser un número.' })
  @IsPositive({ message: 'cantidad debe ser mayor a 0.' })
  cantidad: number;

  @IsString({ message: 'unidad debe ser texto (g, kg, ml, l, pza).' })
  @IsIn(['g', 'kg', 'ml', 'l', 'pza'], {
    message: 'unidad debe ser una de: g, kg, ml, l, pza',
  })
  unidad: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  orden?: number;
}

export class CreateRecetaDto {
  @IsInt({ message: 'platilloId debe ser un número entero positivo.' })
  @IsPositive({ message: 'platilloId debe ser mayor a 0.' })
  platilloId: number;

  @IsInt({ message: 'rendimientoPorciones debe ser un entero positivo.' })
  @IsPositive({ message: 'rendimientoPorciones debe ser al menos 1.' })
  rendimientoPorciones: number;

  @IsArray({ message: 'ingredientes debe ser un arreglo.' })
  @ArrayMinSize(1, { message: 'La receta debe incluir al menos 1 ingrediente.' })
  @ValidateNested({ each: true })
  @Type(() => IngredienteRecetaDto)
  ingredientes: IngredienteRecetaDto[];
}