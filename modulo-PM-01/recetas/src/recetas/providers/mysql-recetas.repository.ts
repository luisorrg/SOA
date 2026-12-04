import { Inject, Injectable } from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../../database/mysql.provider';
import type { IRecetasRepository } from '../interfaces/external-services.interface';
import type { IngredienteReceta, Receta } from '../interfaces/receta.interface';

@Injectable()
export class MysqlRecetasRepository implements IRecetasRepository {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async guardar(
    datos: Omit<Receta, 'id' | 'version' | 'creadoEn' | 'actualizadoEn'>,
  ): Promise<Receta> {
    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();

      const [existentes] = await conn.execute<RowDataPacket[]>(
        `SELECT id, version FROM recetas WHERE platillo_id = ? FOR UPDATE`,
        [datos.platilloId],
      );

      let recetaId: number;

      if (existentes.length > 0) {
        recetaId = Number(existentes[0].id);
        const nuevaVersion = Number(existentes[0].version) + 1;

        await conn.execute(
          `UPDATE recetas
              SET rendimiento_porciones = ?, version = ?
            WHERE id = ?`,
          [datos.rendimientoPorciones, nuevaVersion, recetaId],
        );

        await conn.execute(`DELETE FROM receta_ingredientes WHERE receta_id = ?`, [recetaId]);
      } else {
        const [insertReceta] = await conn.execute<ResultSetHeader>(
          `INSERT INTO recetas (platillo_id, version, rendimiento_porciones)
           VALUES (?, 1, ?)`,
          [datos.platilloId, datos.rendimientoPorciones],
        );
        recetaId = insertReceta.insertId;
      }

      for (let i = 0; i < datos.ingredientes.length; i++) {
        const ing = datos.ingredientes[i];
        await conn.execute(
          `INSERT INTO receta_ingredientes (receta_id, ingrediente_id, cantidad, unidad, orden)
           VALUES (?, ?, ?, ?, ?)`,
          [recetaId, ing.ingredienteId, ing.cantidad, ing.unidad, ing.orden ?? i + 1],
        );
      }

      await conn.commit();

      const guardada = await this.buscarPorId(recetaId);
      return guardada!;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }

  async buscarPorId(recetaId: number): Promise<Receta | null> {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT id,
              platillo_id           AS platilloId,
              version,
              rendimiento_porciones AS rendimientoPorciones,
              creado_en             AS creadoEn,
              actualizado_en        AS actualizadoEn
         FROM recetas
        WHERE id = ?`,
      [recetaId],
    );
    if (!rows.length) return null;
    return this.hidratarReceta(rows[0]);
  }

  async buscarPorPlatilloId(platilloId: number): Promise<Receta | null> {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT id,
              platillo_id           AS platilloId,
              version,
              rendimiento_porciones AS rendimientoPorciones,
              creado_en             AS creadoEn,
              actualizado_en        AS actualizadoEn
         FROM recetas
        WHERE platillo_id = ?`,
      [platilloId],
    );
    if (!rows.length) return null;
    return this.hidratarReceta(rows[0]);
  }

  async listarTodas(): Promise<Receta[]> {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT id,
              platillo_id           AS platilloId,
              version,
              rendimiento_porciones AS rendimientoPorciones,
              creado_en             AS creadoEn,
              actualizado_en        AS actualizadoEn
         FROM recetas
        ORDER BY id`,
    );
    return Promise.all(rows.map((r) => this.hidratarReceta(r)));
  }

  private async hidratarReceta(row: RowDataPacket): Promise<Receta> {
    const [ingRows] = await this.db.execute<RowDataPacket[]>(
      `SELECT ri.ingrediente_id AS ingredienteId,
              i.nombre          AS nombreIngrediente,
              i.unidad_base     AS unidadBase,
              ri.cantidad,
              ri.unidad,
              ri.orden
         FROM receta_ingredientes ri
         LEFT JOIN ingredientes i ON i.id = ri.ingrediente_id
        WHERE ri.receta_id = ?
        ORDER BY ri.orden ASC`,
      [row.id],
    );

    const ingredientes: IngredienteReceta[] = ingRows.map((item) => ({
      ingredienteId: Number(item.ingredienteId),
      nombreIngrediente: item.nombreIngrediente ?? undefined,
      cantidad: Number(item.cantidad),
      unidad: item.unidad,
      unidadBase: item.unidadBase ?? undefined,
      orden: Number(item.orden),
    }));

    return {
      id: Number(row.id),
      platilloId: Number(row.platilloId),
      version: Number(row.version),
      rendimientoPorciones: Number(row.rendimientoPorciones),
      ingredientes,
      creadoEn: row.creadoEn,
      actualizadoEn: row.actualizadoEn,
    };
  }
}