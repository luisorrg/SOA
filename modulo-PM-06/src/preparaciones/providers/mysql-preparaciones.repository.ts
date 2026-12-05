import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { IPreparacionesRepository } from '../interfaces/external-services.interface';
import { InsumoConsumo, Preparacion } from '../interfaces/preparacion.interface';

const ahora = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const aSql = (iso: string | null) => (iso ? iso.slice(0, 19).replace('T', ' ') : null);

/**
 * OJO: BD-01 ya define una tabla `preparaciones` en base-de-datos/. Estas tablas usan prefijo pm06_
 * para NO chocar con ella. Cuando BD-01 confirme su esquema, este repositorio se cambia para usarlo.
 */
@Injectable()
export class MysqlPreparacionesRepository implements IPreparacionesRepository {
  constructor(private readonly pool: Pool) {}

  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS pm06_preparaciones (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      referencia VARCHAR(80) NOT NULL UNIQUE,
      platillo_id INT UNSIGNED NOT NULL,
      nombre_platillo VARCHAR(120) NOT NULL,
      porciones INT UNSIGNED NOT NULL,
      momento ENUM('INMEDIATO','AL_ENTREGAR') NOT NULL,
      origen_tipo ENUM('PREPARACION_LOTE','PREPARACION_PEDIDO') NOT NULL,
      estado ENUM('PENDIENTE','DESCONTADA') NOT NULL,
      creada_en DATETIME NOT NULL,
      descontada_en DATETIME NULL
    )`);
    await this.pool.query(`CREATE TABLE IF NOT EXISTS pm06_preparacion_insumos (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      preparacion_id INT UNSIGNED NOT NULL,
      ingrediente_id INT UNSIGNED NOT NULL,
      nombre_ingrediente VARCHAR(120) NOT NULL,
      cantidad DECIMAL(12,3) NOT NULL,
      unidad VARCHAR(10) NOT NULL,
      FOREIGN KEY (preparacion_id) REFERENCES pm06_preparaciones(id) ON DELETE CASCADE
    )`);
  }

  private async hidratar(rows: RowDataPacket[]): Promise<Preparacion[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [ins] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM pm06_preparacion_insumos WHERE preparacion_id IN (?) ORDER BY id',
      [ids],
    );
    return rows.map((r) => ({
      id: r.id,
      referencia: r.referencia,
      platilloId: r.platillo_id,
      nombrePlatillo: r.nombre_platillo,
      porciones: r.porciones,
      momento: r.momento,
      origenTipo: r.origen_tipo,
      estado: r.estado,
      creadaEn: r.creada_en,
      descontadaEn: r.descontada_en,
      insumos: ins
        .filter((i) => i.preparacion_id === r.id)
        .map<InsumoConsumo>((i) => ({
          ingredienteId: i.ingrediente_id,
          nombreIngrediente: i.nombre_ingrediente,
          cantidad: i.cantidad,
          unidad: i.unidad,
        })),
    }));
  }

  async buscarPorReferencia(referencia: string) {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM pm06_preparaciones WHERE referencia = ?',
      [referencia],
    );
    return (await this.hidratar(rows))[0] ?? null;
  }
  async buscarPorId(id: number) {
    const [rows] = await this.pool.query<RowDataPacket[]>('SELECT * FROM pm06_preparaciones WHERE id = ?', [id]);
    return (await this.hidratar(rows))[0] ?? null;
  }
  async listar() {
    const [rows] = await this.pool.query<RowDataPacket[]>('SELECT * FROM pm06_preparaciones ORDER BY id DESC');
    return this.hidratar(rows);
  }

  async guardar(d: Omit<Preparacion, 'id'>) {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO pm06_preparaciones
         (referencia, platillo_id, nombre_platillo, porciones, momento, origen_tipo, estado, creada_en, descontada_en)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [d.referencia, d.platilloId, d.nombrePlatillo, d.porciones, d.momento, d.origenTipo, d.estado,
         aSql(d.creadaEn) ?? ahora(), aSql(d.descontadaEn)],
      );
      for (const i of d.insumos) {
        await conn.query(
          `INSERT INTO pm06_preparacion_insumos
           (preparacion_id, ingrediente_id, nombre_ingrediente, cantidad, unidad) VALUES (?,?,?,?,?)`,
          [res.insertId, i.ingredienteId, i.nombreIngrediente, i.cantidad, i.unidad],
        );
      }
      await conn.commit();
      return (await this.buscarPorId(res.insertId))!;
    } catch (e: any) {
      await conn.rollback();
      if (e?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException(`Ya existe una preparación con la referencia ${d.referencia}`);
      }
      throw e;
    } finally {
      conn.release();
    }
  }

  async marcarDescontada(id: number) {
    await this.pool.query(
      "UPDATE pm06_preparaciones SET estado='DESCONTADA', descontada_en=? WHERE id=?",
      [ahora(), id],
    );
    const p = await this.buscarPorId(id);
    if (!p) throw new NotFoundException(`Preparación ${id} no existe`);
    return p;
  }

  async eliminar(id: number) {
    await this.pool.query('DELETE FROM pm06_preparaciones WHERE id = ?', [id]);
  }
}
