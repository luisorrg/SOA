import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import {
  ClaveIdempotenciaReutilizadaError,
  ConflictoConcurrenciaError,
  ErrorEstadosPedido,
  MotivoRequeridoError,
  PedidoNoEncontradoError,
  RolNoAutorizadoError,
  TransicionInvalidaError,
} from './dominio/errores.js';

const ESTATUS_HTTP = new Map<Function, number>([
  [PedidoNoEncontradoError, HttpStatus.NOT_FOUND], // 404
  [TransicionInvalidaError, HttpStatus.UNPROCESSABLE_ENTITY], // 422
  [ClaveIdempotenciaReutilizadaError, HttpStatus.UNPROCESSABLE_ENTITY], // 422
  [MotivoRequeridoError, HttpStatus.BAD_REQUEST], // 400
  [RolNoAutorizadoError, HttpStatus.FORBIDDEN], // 403
  [ConflictoConcurrenciaError, HttpStatus.CONFLICT], // 409
]);

/** Código para las excepciones de Nest (validación, ParseIntPipe, guard) que no traen uno propio. */
const CODIGO_POR_ESTATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'SOLICITUD_INVALIDA',
  [HttpStatus.UNAUTHORIZED]: 'NO_AUTENTICADO',
  [HttpStatus.FORBIDDEN]: 'ACCESO_DENEGADO',
  [HttpStatus.NOT_FOUND]: 'NO_ENCONTRADO',
};

/**
 * Traduce los errores a respuestas con formato uniforme:
 *   { codigo, mensaje, detalles }
 * Formato propuesto para el inventario de contratos de DA-03.
 *
 * Se aplica solo al controlador de estados (no es global) para no cambiar
 * las respuestas de los módulos de otros equipos al integrarse en el AppModule común.
 */
@Catch(ErrorEstadosPedido, HttpException)
export class FiltroErroresEstadosPedido implements ExceptionFilter {
  catch(error: ErrorEstadosPedido | HttpException, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const { estatus, cuerpo } = error instanceof ErrorEstadosPedido ? deNegocio(error) : deHttp(error);
    res.status(estatus).json(cuerpo);
  }
}

function deNegocio(error: ErrorEstadosPedido) {
  return {
    estatus: ESTATUS_HTTP.get(error.constructor) ?? HttpStatus.BAD_REQUEST,
    cuerpo: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles ?? null },
  };
}

function deHttp(error: HttpException) {
  const estatus = error.getStatus();
  const respuesta = error.getResponse();
  const r: Record<string, unknown> =
    typeof respuesta === 'object' && respuesta !== null ? { ...respuesta } : { message: respuesta };

  // El guard de identidad ya manda su propio { codigo, mensaje }.
  if (typeof r.codigo === 'string') {
    return {
      estatus,
      cuerpo: { codigo: r.codigo, mensaje: texto(r.mensaje, error.message), detalles: r.detalles ?? null },
    };
  }

  // ValidationPipe entrega la lista de errores en `message`.
  const errores = Array.isArray(r.message) ? r.message.map(String) : null;
  return {
    estatus,
    cuerpo: {
      codigo: CODIGO_POR_ESTATUS[estatus] ?? 'ERROR_HTTP',
      mensaje: errores ? 'La solicitud tiene datos inválidos.' : texto(r.message, error.message),
      detalles: errores ? { errores } : null,
    },
  };
}

function texto(valor: unknown, porDefecto: string): string {
  return typeof valor === 'string' ? valor : porDefecto;
}
