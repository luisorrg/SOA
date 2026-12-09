import { HttpException, HttpStatus } from '@nestjs/common';
import { Faltante } from '../interfaces/external-services.interface';

/** Error visible cuando falta inventario: 409 con `codigo` y el detalle de lo que falta. */
export class InsumosInsuficientesException extends HttpException {
  constructor(
    faltantes: Faltante[],
    message = 'Stock insuficiente: no se descontó nada. Los lotes vencidos no cuentan como disponibles.',
  ) {
    super(
      {
        statusCode: HttpStatus.CONFLICT,
        codigo: 'STOCK_INSUFICIENTE',
        error: 'Inventario insuficiente',
        message,
        faltantes,
      },
      HttpStatus.CONFLICT,
    );
  }
}
