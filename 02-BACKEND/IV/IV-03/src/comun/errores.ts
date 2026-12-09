import { HttpException } from '@nestjs/common';

/**
 * Errores de negocio con el mismo formato en toda la API: { codigo, message }.
 * El código HTTP se conserva para que el cliente pueda reaccionar.
 */
export function errorHttp(status: number, codigo: string, message: string): HttpException {
  return new HttpException({ codigo, message }, status);
}

export const solicitudInvalida = (codigo: string, message: string): HttpException => errorHttp(400, codigo, message);

export const noEncontrado = (codigo: string, message: string): HttpException => errorHttp(404, codigo, message);

export const conflicto = (codigo: string, message: string): HttpException => errorHttp(409, codigo, message);

export const errorRemoto = (codigo: string, message: string): HttpException => errorHttp(502, codigo, message);
