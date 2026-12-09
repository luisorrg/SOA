import { Inject, Injectable } from '@nestjs/common';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { conflicto } from './errores.js';

/**
 * Serializa recepción y cancelación de una misma compra con un lock de asesoría
 * de MySQL (GET_LOCK), no con un lock de fila InnoDB.
 *
 * ¿Por qué? Si IV-03 mantuviera `SELECT ... FOR UPDATE` sobre compras mientras
 * llama por HTTP a IV-02, el INSERT de IV-02 en `lotes` (FK compra_id) tendría
 * que esperar un lock compartido sobre esa misma fila y se produciría un
 * deadlock/timeout entre los dos servicios. GET_LOCK no participa del
 * chequeo de llaves foráneas y evita ese problema.
 */
@Injectable()
export class LockService {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async conLockDeRecepcion<T>(compraId: number, fn: () => Promise<T>): Promise<T> {
    const nombre = `iv03:recepcion:${compraId}`;
    const conn = await this.db.getConnection();
    try {
      const [filas] = await conn.execute<RowDataPacket[]>('SELECT GET_LOCK(?, 10) AS ok', [nombre]);
      if (Number(filas[0]?.ok) !== 1) {
        throw conflicto(
          'RECEPCION_EN_CURSO',
          `Otra operación está recibiendo o cancelando la compra ${compraId}. Reintenta en unos segundos.`,
        );
      }
      try {
        return await fn();
      } finally {
        await conn.execute('SELECT RELEASE_LOCK(?)', [nombre]).catch(() => undefined);
      }
    } finally {
      conn.release();
    }
  }
}
