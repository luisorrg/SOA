import { Inject, Injectable } from '@nestjs/common';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { conflicto } from './errores.js';
import { ejecutarIdempotente, hashCuerpo, type ResultadoIdempotente } from './idempotencia.js';

@Injectable()
export class IdempotenciaService {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  ejecutar<T>(
    llave: string,
    operacion: string,
    cuerpo: unknown,
    trabajo: (conn: PoolConnection) => Promise<T>,
  ): Promise<ResultadoIdempotente<T>> {
    return ejecutarIdempotente(this.db, llave, operacion, cuerpo, trabajo);
  }

  /**
   * Consulta previa sin reservar la llave. En la recepción sirve para devolver un
   * reintento sin volver a llamar a IV-02. Si la llave existe con otro cuerpo, 409.
   */
  async buscar<T>(llave: string, operacion: string, cuerpo: unknown): Promise<ResultadoIdempotente<T> | null> {
    const hash = hashCuerpo(cuerpo);
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `SELECT request_hash AS hash, response_status AS status, response_body AS body
         FROM idempotency_keys
        WHERE llave = ? AND operacion = ?`,
      [llave, operacion],
    );

    if (!filas.length) return null;

    if (filas[0].hash !== hash) {
      throw conflicto(
        'IDEMPOTENCY_KEY_REUTILIZADA',
        `La Idempotency-Key "${llave}" ya se usó en ${operacion} con un cuerpo distinto. Usa una llave nueva.`,
      );
    }

    const status = Number(filas[0].status);
    if (status === 0) {
      throw conflicto('OPERACION_EN_CURSO', `La operación ${operacion} con la llave "${llave}" sigue en curso. Reintenta.`);
    }

    const body = typeof filas[0].body === 'string' ? (JSON.parse(filas[0].body) as T) : (filas[0].body as T);
    return { status, body, reutilizado: true };
  }
}
