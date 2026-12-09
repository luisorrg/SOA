import { Inject, Injectable } from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../../../database/mysql.provider.js';
import { EstadoPedido, RolUsuario } from '../../dominio/estado-pedido.js';
import type {
  NuevaTransicion,
  PedidoResumen,
  RegistroHistorial,
  RepositorioEstadosPedido,
} from '../../puertos/repositorio-estados.js';

/**
 * Repositorio real sobre el esquema compartido (migración 070_bd01_pedidos.sql).
 *
 * - `pedidos.estado` usa PENDIENTE donde el dominio de PM-04 dice REGISTRADO; el
 *   resto de los estados coincide. La traducción vive solo aquí.
 * - El historial se escribe en `pedidos_historial` con tipo TRANSICION. El rol y la
 *   clave de idempotencia se guardan en la columna JSON `cambios`.
 */
const A_BD: Record<EstadoPedido, string> = {
  [EstadoPedido.REGISTRADO]: 'PENDIENTE',
  [EstadoPedido.EN_PREPARACION]: 'EN_PREPARACION',
  [EstadoPedido.LISTO]: 'LISTO',
  [EstadoPedido.ENTREGADO]: 'ENTREGADO',
  [EstadoPedido.CANCELADO]: 'CANCELADO',
};

export function estadoDesdeBd(valor: unknown): EstadoPedido {
  if (valor === 'PENDIENTE') return EstadoPedido.REGISTRADO;
  return valor as EstadoPedido;
}

export function estadoHaciaBd(estado: EstadoPedido): string {
  return A_BD[estado];
}

function leerCambios(valor: unknown): { rolUsuario?: string; claveIdempotencia?: string } {
  if (!valor) return {};
  if (typeof valor === 'object') return valor as Record<string, string>;
  try {
    return JSON.parse(String(valor)) as Record<string, string>;
  } catch {
    return {};
  }
}

function aRegistro(fila: RowDataPacket): RegistroHistorial {
  const cambios = leerCambios(fila.cambios);
  const rol = cambios.rolUsuario;
  return {
    id: Number(fila.id),
    pedidoId: Number(fila.pedido_id),
    estadoAnterior: fila.estado_anterior == null ? null : estadoDesdeBd(fila.estado_anterior),
    estadoNuevo: estadoDesdeBd(fila.estado_nuevo),
    motivo: fila.motivo ?? null,
    usuarioId: Number(fila.usuario_id),
    rolUsuario: rol && (Object.values(RolUsuario) as string[]).includes(rol) ? (rol as RolUsuario) : null,
    claveIdempotencia: cambios.claveIdempotencia ?? null,
    fecha: fila.fecha instanceof Date ? fila.fecha : new Date(fila.fecha),
  };
}

const SELECT_HISTORIAL = `
  SELECT id, pedido_id, estado_anterior, estado_nuevo, motivo, usuario_id, fecha, cambios
    FROM pedidos_historial`;

@Injectable()
export class RepositorioEstadosPedidoMysql implements RepositorioEstadosPedido {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async obtenerPedido(pedidoId: number): Promise<PedidoResumen | null> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, estado, actualizado_en FROM pedidos WHERE id = ?',
      [pedidoId],
    );
    if (!filas.length) return null;
    return {
      id: Number(filas[0].id),
      estado: estadoDesdeBd(filas[0].estado),
      actualizadoEn: new Date(filas[0].actualizado_en),
    };
  }

  async registrarTransicion(t: NuevaTransicion): Promise<RegistroHistorial | null> {
    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();
      const [actualizacion] = await conn.execute<ResultSetHeader>(
        'UPDATE pedidos SET estado = ? WHERE id = ? AND estado = ?',
        [estadoHaciaBd(t.estadoNuevo), t.pedidoId, estadoHaciaBd(t.estadoAnterior)],
      );
      if (!actualizacion.affectedRows) {
        await conn.rollback();
        return null;
      }
      const cambios = JSON.stringify({
        rolUsuario: t.rolUsuario,
        ...(t.claveIdempotencia ? { claveIdempotencia: t.claveIdempotencia } : {}),
      });
      const [insercion] = await conn.execute<ResultSetHeader>(
        `INSERT INTO pedidos_historial
           (pedido_id, tipo, estado_anterior, estado_nuevo, motivo, usuario_id, cambios)
         VALUES (?, 'TRANSICION', ?, ?, ?, ?, ?)`,
        [
          t.pedidoId,
          estadoHaciaBd(t.estadoAnterior),
          estadoHaciaBd(t.estadoNuevo),
          t.motivo,
          t.usuarioId,
          cambios,
        ],
      );
      const [filas] = await conn.execute<RowDataPacket[]>(`${SELECT_HISTORIAL} WHERE id = ?`, [
        insercion.insertId,
      ]);
      await conn.commit();
      return aRegistro(filas[0]);
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }

  async listarHistorial(pedidoId: number): Promise<RegistroHistorial[]> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_HISTORIAL} WHERE pedido_id = ? ORDER BY fecha ASC, id ASC`,
      [pedidoId],
    );
    return filas.map(aRegistro);
  }

  async buscarPorClaveIdempotencia(pedidoId: number, clave: string): Promise<RegistroHistorial | null> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_HISTORIAL}
        WHERE pedido_id = ?
          AND JSON_UNQUOTE(JSON_EXTRACT(cambios, '$.claveIdempotencia')) = ?
        ORDER BY id ASC
        LIMIT 1`,
      [pedidoId, clave],
    );
    return filas.length ? aRegistro(filas[0]) : null;
  }
}
