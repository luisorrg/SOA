import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { MomentoDescuento, OrigenTipo } from '../interfaces/preparacion.interface';

export class CreatePreparacionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @Matches(/^[A-Za-z0-9._:-]+$/, { message: 'referencia solo admite letras, números y . _ - :' })
  referencia!: string;

  /** Quién opera. IV-02 valida que exista, esté activo y tenga rol ADMIN/COCINA/CAJERO/ALMACEN. */
  @IsInt()
  @Min(1)
  usuarioId!: number;

  @IsInt()
  @Min(1)
  platilloId!: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  porciones!: number;

  @IsOptional()
  @IsIn(['INMEDIATO', 'AL_ENTREGAR'])
  momento?: MomentoDescuento;

  @IsOptional()
  @IsIn(['PREPARACION_LOTE', 'PREPARACION_PEDIDO'])
  origenTipo?: OrigenTipo;
}
