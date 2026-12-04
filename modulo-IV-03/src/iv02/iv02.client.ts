import { HttpException, Injectable } from '@nestjs/common';
import { errorHttp } from '../comun/errores.js';

export interface EntradaIv02 {
  ingredienteId: number;
  cantidad: string;
  unidad: string;
  costoUnitario: string;
  fechaCaducidad: string | null;
  codigo: string | null;
}

export interface EntradasIv02 {
  usuarioId: number;
  origenTipo: 'RECEPCION';
  origenId: string;
  lineas: EntradaIv02[];
}

/**
 * Cliente HTTP mínimo de IV-02. IV-02 es quien crea los lotes y los movimientos
 * ENTRADA; IV-03 solo le manda las cantidades aceptadas.
 */
@Injectable()
export class Iv02Client {
  private readonly url: string;
  private readonly timeoutMs: number;

  constructor() {
    this.url = (process.env.IV02_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
    this.timeoutMs = Number(process.env.IV02_TIMEOUT_MS ?? 5000);
  }

  async registrarEntradas(payload: EntradasIv02, llave: string): Promise<void> {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), this.timeoutMs);

    try {
      const respuesta = await fetch(`${this.url}/api/movimientos/entradas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': llave,
        },
        body: JSON.stringify(payload),
        signal: controlador.signal,
      });

      if (!respuesta.ok) {
        let datos: any = null;
        try {
          datos = await respuesta.json();
        } catch {
          datos = null;
        }

        const codigo = typeof datos?.codigo === 'string' ? datos.codigo : 'IV02_ERROR';
        const message =
          typeof datos?.message === 'string' ? datos.message : `IV-02 respondió con estado ${respuesta.status}.`;

        // Un 5xx de IV-02 se reporta como 502: el fallo no es de la petición de IV-03.
        throw errorHttp(respuesta.status >= 500 ? 502 : respuesta.status, codigo, message);
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw errorHttp(502, 'IV02_NO_DISPONIBLE', `No se pudo contactar a IV-02 en ${this.url}.`);
    } finally {
      clearTimeout(temporizador);
    }
  }
}
