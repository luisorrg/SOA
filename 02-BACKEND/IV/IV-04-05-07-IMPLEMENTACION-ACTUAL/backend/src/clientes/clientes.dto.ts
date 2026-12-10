import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';
import { Pagination } from '../shared/params';
import { PATRON_CODIGO_POSTAL, PATRON_RFC, REGIMENES_FISCALES, USOS_CFDI } from './catalogos-fiscales';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
// Recorta el texto; uno vacío se guarda como NULL (borra el dato opcional).
const opcional = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') {
    return value;
  }

  const limpio = value.trim();
  return limpio === '' ? null : limpio;
};
const opcionalMayusculas = (entrada: { value: unknown }) => {
  const valor = opcional(entrada);
  return typeof valor === 'string' ? valor.toUpperCase() : valor;
};
const presente = (_objeto: unknown, valor: unknown) => valor !== undefined && valor !== null;

const regimenes = REGIMENES_FISCALES.map((item) => item.clave);
const usos = USOS_CFDI.map((item) => item.clave);

// Datos que se capturan en el alta de un cliente.
export class CrearClienteDto {
  @ApiProperty({ example: 'Carlos Hernández', maxLength: 120 })
  @Transform(recortar)
  @IsString()
  @Length(2, 120)
  nombre!: string;

  @ApiPropertyOptional({ example: 'HEMC900101ABC', description: 'RFC de 12 (moral) o 13 (física) caracteres.' })
  @Transform(opcionalMayusculas)
  @ValidateIf(presente)
  @IsString()
  @Matches(PATRON_RFC, { message: 'El RFC no tiene un formato válido (ej. HEMC900101ABC).' })
  rfc?: string | null;

  @ApiPropertyOptional({ example: 'CARLOS HERNANDEZ MENDEZ', maxLength: 180 })
  @Transform(opcionalMayusculas)
  @ValidateIf(presente)
  @IsString()
  @Length(2, 180)
  razonSocial?: string | null;

  @ApiPropertyOptional({ enum: regimenes, example: '612' })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsIn(regimenes, { message: 'El régimen fiscal no está en el catálogo del SAT.' })
  regimenFiscal?: string | null;

  @ApiPropertyOptional({ example: '81240', description: 'C.P. del domicilio fiscal (5 dígitos).' })
  @Transform(opcional)
  @ValidateIf(presente)
  @Matches(PATRON_CODIGO_POSTAL, { message: 'El código postal debe tener 5 dígitos.' })
  codigoPostal?: string | null;

  @ApiPropertyOptional({ enum: usos, example: 'G03' })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsIn(usos, { message: 'El uso del CFDI no está en el catálogo del SAT.' })
  usoCfdi?: string | null;

  @ApiPropertyOptional({ example: 'carlos@correo.com', maxLength: 160 })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsEmail({}, { message: 'El correo no es válido.' })
  @Length(3, 160)
  correo?: string | null;

  @ApiPropertyOptional({ example: '6681234567', maxLength: 25 })
  @Transform(opcional)
  @ValidateIf(presente)
  @Matches(/^[0-9 +()-]{7,25}$/, { message: 'El teléfono solo admite dígitos, espacios y + ( ) -.' })
  telefono?: string | null;
}

// En la edición todos los campos son opcionales; además se puede activar o desactivar.
export class ActualizarClienteDto {
  @ApiPropertyOptional({ example: 'Carlos Hernández' })
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @Length(2, 120)
  nombre?: string;

  @ApiPropertyOptional({ example: 'HEMC900101ABC', nullable: true })
  @Transform(opcionalMayusculas)
  @ValidateIf(presente)
  @IsString()
  @Matches(PATRON_RFC, { message: 'El RFC no tiene un formato válido (ej. HEMC900101ABC).' })
  rfc?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(opcionalMayusculas)
  @ValidateIf(presente)
  @IsString()
  @Length(2, 180)
  razonSocial?: string | null;

  @ApiPropertyOptional({ enum: regimenes, nullable: true })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsIn(regimenes, { message: 'El régimen fiscal no está en el catálogo del SAT.' })
  regimenFiscal?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(opcional)
  @ValidateIf(presente)
  @Matches(PATRON_CODIGO_POSTAL, { message: 'El código postal debe tener 5 dígitos.' })
  codigoPostal?: string | null;

  @ApiPropertyOptional({ enum: usos, nullable: true })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsIn(usos, { message: 'El uso del CFDI no está en el catálogo del SAT.' })
  usoCfdi?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(opcional)
  @ValidateIf(presente)
  @IsEmail({}, { message: 'El correo no es válido.' })
  @Length(3, 160)
  correo?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Transform(opcional)
  @ValidateIf(presente)
  @Matches(/^[0-9 +()-]{7,25}$/, { message: 'El teléfono solo admite dígitos, espacios y + ( ) -.' })
  telefono?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class FiltroClientesDto extends Pagination {
  @ApiPropertyOptional({ description: 'Busca por nombre, razón social, RFC, correo o teléfono.' })
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @Length(0, 80)
  buscar?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @Type(() => String)
  @IsIn(['true', 'false'])
  activo?: 'true' | 'false';
}

export class Cliente {
  @ApiProperty({ example: 1 })
  id!: number;
  @ApiProperty({ example: 'Carlos Hernández' })
  nombre!: string;
  @ApiProperty({ type: String, nullable: true, example: 'HEMC900101ABC' })
  rfc!: string | null;
  @ApiProperty({ type: String, nullable: true })
  razonSocial!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '612' })
  regimenFiscal!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '81240' })
  codigoPostal!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'G03' })
  usoCfdi!: string | null;
  @ApiProperty({ type: String, nullable: true })
  correo!: string | null;
  @ApiProperty({ type: String, nullable: true })
  telefono!: string | null;
  @ApiProperty({ example: true })
  activo!: boolean;
  @ApiProperty({ example: true, description: 'Tiene RFC, razón social, régimen y C.P.: se le puede facturar.' })
  datosFiscalesCompletos!: boolean;
  @ApiProperty({ example: 2 })
  ventas!: number;
  @ApiProperty({ example: '2026-12-01 10:00:00.000' })
  creadoEn!: string;
}

export class ListaClientes {
  @ApiProperty({ type: [Cliente] })
  datos!: Cliente[];
  @ApiProperty({ example: 1 })
  pagina!: number;
  @ApiProperty({ example: 20 })
  limite!: number;
  @ApiProperty({ example: 2 })
  total!: number;
}
