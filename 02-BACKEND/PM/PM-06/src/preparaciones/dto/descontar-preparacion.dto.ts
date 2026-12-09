import { IsInt, Min } from 'class-validator';

export class DescontarPreparacionDto {
  @IsInt()
  @Min(1)
  usuarioId!: number;
}
