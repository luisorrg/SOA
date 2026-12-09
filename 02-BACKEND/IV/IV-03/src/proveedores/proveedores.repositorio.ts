import { Inject, Injectable } from '@nestjs/common';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { solicitudInvalida } from '../comun/errores.js';
import type { CambiosProveedor, FiltrosProveedores, NuevoProveedor } from './proveedores.validacion.js';

export interface Proveedor {
  id: number;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

function aProveedor(fila: any): Proveedor {
  return {
    id: Number(fila.id),
    nombre: String(fila.nombre),
    telefono: fila.telefono ?? null,
    direccion: fila.direccion ?? null,
    activo: Boolean(fila.activo),
  };
}

@Injectable()
export class ProveedoresRepositorio {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async crear(conn: PoolConnection, datos: NuevoProveedor): Promise<Proveedor> {
    const [resultado] = await conn.execute<ResultSetHeader>(
      'INSERT INTO proveedores (nombre, telefono, direccion) VALUES (?, ?, ?)',
      [datos.nombre, datos.telefono, datos.direccion],
    );
    const creado = await this.obtenerCon(conn, resultado.insertId);
    if (!creado) throw new Error('No se pudo releer el proveedor recién creado.');
    return creado;
  }

  async obtener(id: number): Promise<Proveedor | null> {
    return this.obtenerCon(this.db, id);
  }

  async obtenerCon(fuente: Pool | PoolConnection, id: number): Promise<Proveedor | null> {
    const [filas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      'SELECT id, nombre, telefono, direccion, activo FROM proveedores WHERE id = ? LIMIT 1',
      [id],
    );
    return filas.length ? aProveedor(filas[0]) : null;
  }

  async listar(filtros: FiltrosProveedores): Promise<{ datos: Proveedor[]; total: number }> {
    const condiciones: string[] = [];
    const valores: (string | number | null)[] = [];

    if (filtros.activo !== undefined) {
      condiciones.push('activo = ?');
      valores.push(filtros.activo ? 1 : 0);
    }
    if (filtros.q) {
      condiciones.push('nombre LIKE ?');
      valores.push(`%${filtros.q}%`);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

    const [conteo] = await this.db.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM proveedores ${donde}`,
      valores,
    );

    const [filas] = await this.db.execute<RowDataPacket[]>(
      `SELECT id, nombre, telefono, direccion, activo
         FROM proveedores ${donde}
        ORDER BY nombre ASC
        LIMIT ? OFFSET ?`,
      // mysql2 + MySQL 8.0.22+: LIMIT/OFFSET en sentencias preparadas deben ir como texto.
      [...valores, String(filtros.limite), String(filtros.desplazamiento)],
    );

    return { datos: filas.map(aProveedor), total: Number(conteo[0]?.total ?? 0) };
  }

  async actualizar(id: number, cambios: CambiosProveedor): Promise<Proveedor | null> {
    const campos: string[] = [];
    const valores: (string | number | null)[] = [];

    if (cambios.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(cambios.nombre);
    }
    if (cambios.telefono !== undefined) {
      campos.push('telefono = ?');
      valores.push(cambios.telefono);
    }
    if (cambios.direccion !== undefined) {
      campos.push('direccion = ?');
      valores.push(cambios.direccion);
    }

    if (!campos.length) throw solicitudInvalida('SIN_CAMBIOS', 'No hay campos para actualizar.');

    await this.db.execute(`UPDATE proveedores SET ${campos.join(', ')} WHERE id = ?`, [...valores, id]);
    return this.obtenerCon(this.db, id);
  }

  async cambiarActivo(id: number, activo: boolean): Promise<Proveedor | null> {
    await this.db.execute('UPDATE proveedores SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
    return this.obtenerCon(this.db, id);
  }
}
