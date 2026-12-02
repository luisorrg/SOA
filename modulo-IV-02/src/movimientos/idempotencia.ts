import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

/**
 * Control de duplicados (tabla idempotency_keys, migración 040).
 *
 * Cada escritura exige un encabezado `Idempotency-Key`. Dentro de UNA transacción:
 *   1. Si la llave ya tiene respuesta guardada con el mismo cuerpo -> se devuelve esa
 *      respuesta y NO se vuelve a tocar el inventario (reintento seguro).
 *   2. Si la llave existe pero con otro cuerpo -> 409 (la llave se reutilizó mal).
 *   3. Si no existe, se reserva la llave, se hace el trabajo y se guarda la respuesta.
 *      Todo se confirma junto: si algo falla, no queda ni la llave ni los movimientos.
 *
 * Dos peticiones simultáneas con la misma llave: la segunda espera en el INSERT de la
 * llave; cuando la primera confirma, la segunda recibe ER_DUP_ENTRY, reintenta y
 * encuentra la respuesta guardada. Las respuestas de error (400/404/409) no se guardan:
 * se puede reintentar con la misma llave cuando se corrija la causa.
 */

export const ESTADO_CREADO = 201;
const MAX_INTENTOS = 5;

export interface ResultadoIdempotente<T> {
  status: number;
  body: T;
  /** true si la respuesta salió de la llave guardada (no se ejecutó nada nuevo). */
  reutilizado: boolean;
}

/** Ordena las llaves de los objetos para que el mismo cuerpo siempre dé el mismo hash. */
function canonico(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(canonico);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonico(v)]),
    );
  }
  return valor;
}

export function hashCuerpo(cuerpo: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonico(cuerpo ?? null)))
    .digest('hex');
}

function aObjeto(valor: unknown): unknown {
  return typeof valor === 'string' ? JSON.parse(valor) : valor;
}

export async function ejecutarIdempotente<T>(
  db: Pool,
  llave: string,
  operacion: string,
  cuerpo: unknown,
  trabajo: (conn: PoolConnection) => Promise<T>,
): Promise<ResultadoIdempotente<T>> {
  const hash = hashCuerpo(cuerpo);

  for (let intento = 1; ; intento++) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [previas] = await conn.execute<RowDataPacket[]>(
        `SELECT request_hash AS hash, response_status AS status, response_body AS body
           FROM idempotency_keys
          WHERE llave = ? AND operacion = ?`,
        [llave, operacion],
      );
      if (previas.length) {
        if (previas[0].hash !== hash) {
          throw new ConflictException({
            codigo: 'IDEMPOTENCY_KEY_REUTILIZADA',
            message: `La Idempotency-Key "${llave}" ya se usó en ${operacion} con un cuerpo distinto. Usa una llave nueva para una operación nueva.`,
          });
        }
        await conn.rollback();
        return { status: Number(previas[0].status), body: aObjeto(previas[0].body) as T, reutilizado: true };
      }

      // Reserva la llave. Si otra petición igual va en curso, este INSERT espera a que
      // termine y falla con ER_DUP_ENTRY; entonces se reintenta y se reutiliza su respuesta.
      try {
        await conn.execute(
          `INSERT INTO idempotency_keys (llave, operacion, request_hash, response_status, response_body)
           VALUES (?, ?, ?, 0, JSON_OBJECT())`,
          [llave, operacion, hash],
        );
      } catch (error: any) {
        if (error?.code === 'ER_DUP_ENTRY' && intento < MAX_INTENTOS) {
          await conn.rollback();
          continue;
        }
        throw error;
      }

      const body = await trabajo(conn);

      await conn.execute(
        `UPDATE idempotency_keys
            SET response_status = ?, response_body = ?
          WHERE llave = ? AND operacion = ?`,
        [ESTADO_CREADO, JSON.stringify(body), llave, operacion],
      );
      await conn.commit();
      return { status: ESTADO_CREADO, body, reutilizado: false };
    } catch (error: any) {
      await conn.rollback().catch(() => undefined);

      // Interbloqueo entre dos transacciones: MySQL cancela una; se reintenta.
      if (error?.code === 'ER_LOCK_DEADLOCK' && intento < MAX_INTENTOS) continue;

      if (error?.code === 'ER_DUP_ENTRY') {
        const detalle = String(error?.sqlMessage ?? '');
        if (detalle.includes('uk_mov_idempotency_lote')) {
          throw new ConflictException({
            codigo: 'IDEMPOTENCY_KEY_REUTILIZADA',
            message: `La Idempotency-Key "${llave}" ya registró un movimiento sobre uno de estos lotes en otra operación. Usa una llave distinta.`,
          });
        }
        throw new ConflictException({ codigo: 'DUPLICADO', message: `Registro duplicado: ${detalle}` });
      }
      throw error;
    } finally {
      conn.release();
    }
  }
}
