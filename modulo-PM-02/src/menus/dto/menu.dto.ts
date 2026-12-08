import { ArrayMaxSize, ArrayUnique, IsArray, IsDateString, IsInt, Matches, Max, Min } from 'class-validator';

export const MAX_ID = 4294967295; // INT UNSIGNED del esquema unificado.
export const MAX_PLATILLOS = 255; // TINYINT UNSIGNED de menu_platillos.orden.
export const FORMATO_FECHA = /^[1-9]\d{3}-\d{2}-\d{2}$/;

export class MenuDto {
  @Matches(FORMATO_FECHA, { message: 'fecha debe tener el formato YYYY-MM-DD' })
  @IsDateString({ strict: true }, { message: 'fecha debe ser una fecha de calendario válida' })
  fecha!: string;

  @IsArray({ message: 'platillos_ids debe ser un arreglo' })
  @ArrayMaxSize(MAX_PLATILLOS, { message: 'El menú admite hasta 255 platillos' })
  @ArrayUnique({ message: 'No se permiten platillos repetidos' })
  @IsInt({ each: true, message: 'Cada identificador debe ser un número entero' })
  @Min(1, { each: true, message: 'Cada identificador debe ser mayor que cero' })
  @Max(MAX_ID, { each: true, message: 'Identificador fuera de rango' })
  platillos_ids!: number[];
}
