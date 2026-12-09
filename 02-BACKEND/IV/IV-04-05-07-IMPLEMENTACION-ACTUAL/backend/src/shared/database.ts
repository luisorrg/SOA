import { Inject, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { createPool, Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { CONFIG, Config } from './config';

const folios = { V: 'ventas', PAG: 'pagos', FAC: 'facturas', T: 'comprobantes' } as const;

type Prefix = keyof typeof folios;
type Work<T> = (connection: PoolConnection) => Promise<T>;

// Genera folios consecutivos por serie y fecha de la base de datos.
export async function nextFolio(cn: PoolConnection, prefix: Prefix): Promise<string> {
  const [clock] = await cn.query<RowDataPacket[]>(
    "SELECT DATE_FORMAT(CURRENT_DATE, '%Y%m%d') AS dia",
  );

  const base = prefix + '-' + clock[0].dia + '-';

  const [last] = await cn.execute<RowDataPacket[]>(
    `SELECT MAX(folio) AS ultimo FROM ${folios[prefix]}
    WHERE folio LIKE ? AND folio REGEXP ?`,
    [base + '%', '^' + base + '[0-9]{4}$'],
  );

  const sequence = last[0].ultimo ? Number(String(last[0].ultimo).slice(-4)) + 1 : 1;

  if (sequence > 9999) {
    throw new ServiceUnavailableException('Serie diaria de folios agotada');
  }

  return base + String(sequence).padStart(4, '0');
}

@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(@Inject(CONFIG) config: Config) {
    this.pool = createPool(config.mysql);
  }

  async read<T>(work: Work<T>): Promise<T> {
    const cn = await this.pool.getConnection();

    try {
      return await work(cn);
    } finally {
      cn.release();
    }
  }

  async transaction<T>(work: Work<T>, prefix?: Prefix): Promise<T> {
    const cn = await this.pool.getConnection();
    let lock: string | undefined;
    let discard = false;

    try {
      // Serializa la generación de folios por base de datos y serie.
      if (prefix) {
        const [rows] = await cn.execute<RowDataPacket[]>(
          "SELECT CONCAT('iv:', LEFT(SHA2(DATABASE(),256),32), ':', ?) AS nombre",
          [prefix],
        );

        lock = String(rows[0].nombre);

        const [result] = await cn.execute<RowDataPacket[]>(
          'SELECT GET_LOCK(?, 5) AS adquirido',
          [lock],
        );

        if (result[0].adquirido !== 1) {
          throw new ServiceUnavailableException('Serie de folios ocupada. Reintente la misma operación');
        }
      }

      await cn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      await cn.beginTransaction();

      const result = await work(cn);

      await cn.commit();
      return result;
    } catch (error) {
      try {
        await cn.rollback();
      } catch {
        discard = true;
      }

      throw error;
    } finally {
      // Libera el bloqueo y descarta la conexión si no puede recuperarse.
      if (lock && !discard) {
        try {
          await cn.execute('SELECT RELEASE_LOCK(?)', [lock]);
        } catch {
          discard = true;
        }
      }

      if (discard) {
        cn.destroy();
      } else {
        cn.release();
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}