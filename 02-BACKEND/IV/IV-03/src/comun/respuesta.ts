import type { Response } from 'express';
import type { ResultadoIdempotente } from './idempotencia.js';

/**
 * Devuelve el cuerpo de la respuesta. Si salió de una Idempotency-Key ya usada
 * (reintento), lo avisa con el encabezado `Idempotency-Replayed: true`.
 * El código HTTP es 201 en ambos casos: el reintento recibe exactamente lo mismo que el original.
 */
export function responder<T>(res: Response, resultado: ResultadoIdempotente<T>): T {
  if (resultado.reutilizado) res.setHeader('Idempotency-Replayed', 'true');
  return resultado.body;
}
