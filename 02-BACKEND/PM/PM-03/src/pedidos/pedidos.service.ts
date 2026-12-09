import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { Pool, RowDataPacket, ResultSetHeader, PoolConnection } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import type { CrearPedidoDto } from './dto/crear-pedido.dto.js';

export interface PlatilloRow extends RowDataPacket {
  id: number;
  nombre: string;
  precio: string | number;
  activo: number;
  disponible: number;
  menu_id: number;
}

export interface PedidoRow extends RowDataPacket {
  id: number;
  folio: string;
  estado: string;
  modalidad: string;
  canal: string;
  nombre_cliente: string | null;
  observaciones: string | null;
  registrado_por: number;
  registrado_en: string;
}

export interface PartidaRow extends RowDataPacket {
  id: number;
  platillo_id: number;
  nombre: string;
  cantidad: number;
  precio_unitario: string | number;
  importe: string | number;
  observaciones: string | null;
}
@Injectable()
export class PedidosService {
  constructor(@Inject(MYSQL_POOL) private readonly pool: Pool) {}

  async crear(dto: CrearPedidoDto) {
    this.validarPartidas(dto);
    const fecha = dto.fecha_menu ?? this.fechaLocalHoy();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))) throw new BadRequestException('fecha_menu debe tener formato YYYY-MM-DD y ser válida');
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      // El menú publicado y sus relaciones son la fuente de disponibilidad de PM-02.
      const [menuRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM menu_fecha WHERE fecha = ? AND estado = 'PUBLICADO' FOR UPDATE`, [fecha]);
      if (!menuRows.length) throw new NotFoundException(`No existe un menú publicado para ${fecha}`);
      const menuId = Number(menuRows[0].id);
      const ids = dto.partidas.map(p => p.platillo_id);
      const placeholders = ids.map(() => '?').join(',');
      const [platillos] = await conn.execute<PlatilloRow[]>(
        `SELECT p.id, p.nombre, p.precio, p.activo, p.disponible, mp.menu_id
           FROM platillos p
           INNER JOIN menu_platillos mp ON mp.platillo_id = p.id AND mp.menu_id = ? AND mp.activo = 1
          WHERE p.id IN (${placeholders}) FOR UPDATE`, [menuId, ...ids]);
      const porId = new Map(platillos.map(p => [Number(p.id), p]));
      for (const partida of dto.partidas) {
        const p = porId.get(partida.platillo_id);
        if (!p) throw new BadRequestException(`El platillo ${partida.platillo_id} no pertenece al menú publicado o no está activo en él`);
        if (Number(p.activo) !== 1 || Number(p.disponible) !== 1) throw new ConflictException(`El platillo "${p.nombre}" no está disponible`);
        if (!Number.isFinite(Number(p.precio)) || Number(p.precio) <= 0) throw new ConflictException(`El platillo "${p.nombre}" tiene un precio inválido`);
      }

      const folio = await this.generarFolio(conn);
      const [insertPedido] = await conn.execute<ResultSetHeader>(
        `INSERT INTO pedidos (folio, estado, modalidad, canal, nombre_cliente, observaciones, registrado_por)
         VALUES (?, 'PENDIENTE', ?, ?, ?, ?, ?)`,
        [folio, dto.modalidad ?? 'PARA_LLEVAR', dto.canal ?? 'MOSTRADOR', dto.nombre_cliente ?? null, dto.observaciones ?? null, dto.usuario_id]);
      const pedidoId = insertPedido.insertId;
      let total = 0;
      for (const partida of dto.partidas) {
        const p = porId.get(partida.platillo_id)!;
        const precio = Number(p.precio);
        const importe = Number((precio * partida.cantidad).toFixed(2));
        total = Number((total + importe).toFixed(2));
        await conn.execute(
          `INSERT INTO pedidos_partidas (pedido_id, platillo_id, cantidad, precio_unitario, importe, observaciones)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [pedidoId, partida.platillo_id, partida.cantidad, precio.toFixed(2), importe.toFixed(2), partida.observaciones ?? null]);
      }
      await conn.execute(
        `INSERT INTO pedidos_historial (pedido_id, tipo, estado_anterior, estado_nuevo, usuario_id)
         VALUES (?, 'CREACION', NULL, 'PENDIENTE', ?)`, [pedidoId, dto.usuario_id]);
      await conn.commit();
      return { id: pedidoId, folio, estado: 'PENDIENTE', fecha_menu: fecha, modalidad: dto.modalidad ?? 'PARA_LLEVAR', canal: dto.canal ?? 'MOSTRADOR', partidas: dto.partidas.map(item => {
        const p = porId.get(item.platillo_id)!; const precio = Number(p.precio);
        return { platillo_id: item.platillo_id, nombre: p.nombre, cantidad: item.cantidad, precio_unitario: Number(precio.toFixed(2)), importe: Number((precio * item.cantidad).toFixed(2)), observaciones: item.observaciones ?? null };
      }), total: Number(total.toFixed(2)), moneda: 'MXN' };
    } catch (error) {
      await conn.rollback();
      if (this.esErrorMysql(error, 'ER_DUP_ENTRY')) throw new ConflictException('Conflicto al generar el folio del pedido; intenta nuevamente');
      if (this.esErrorMysql(error, 'ER_NO_REFERENCED_ROW_2')) throw new BadRequestException('El usuario indicado no existe');
      throw error;
    } finally { conn.release(); }
  }

  async obtener(id: number) {
    const [rows] = await this.pool.execute<PedidoRow[]>('SELECT * FROM pedidos WHERE id = ?', [id]);
    if (!rows.length) throw new NotFoundException('Pedido no encontrado');
    const [partidas] = await this.pool.execute<PartidaRow[]>(
      `SELECT pp.id, pp.platillo_id, p.nombre, pp.cantidad, pp.precio_unitario, pp.importe, pp.observaciones
         FROM pedidos_partidas pp INNER JOIN platillos p ON p.id = pp.platillo_id WHERE pp.pedido_id = ? ORDER BY pp.id`, [id]);
    return { ...rows[0], partidas, total: Number(partidas.reduce((s, p) => s + Number(p.importe), 0).toFixed(2)), moneda: 'MXN' };
  }

  async listar(limite = 50) {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT p.id, p.folio, p.estado, p.modalidad, p.canal, p.nombre_cliente, p.registrado_por, p.registrado_en,
              COALESCE(SUM(pp.importe), 0) AS total
         FROM pedidos p LEFT JOIN pedidos_partidas pp ON pp.pedido_id = p.id
        GROUP BY p.id ORDER BY p.registrado_en DESC LIMIT ?`, [String(limite)]);
    return rows;
  }

  private validarPartidas(dto: CrearPedidoDto): void {
    if (!Array.isArray(dto.partidas) || dto.partidas.length < 1) throw new BadRequestException('El pedido debe incluir al menos una partida');
    const vistos = new Set<number>();
    for (const p of dto.partidas) {
      if (!Number.isSafeInteger(p.platillo_id) || p.platillo_id <= 0) throw new BadRequestException('platillo_id debe ser un entero positivo');
      if (!Number.isSafeInteger(p.cantidad) || p.cantidad <= 0 || p.cantidad > 65535) throw new BadRequestException('cantidad debe ser un entero entre 1 y 65535');
      if (vistos.has(p.platillo_id)) throw new BadRequestException(`El platillo ${p.platillo_id} está duplicado; envía una sola partida con la cantidad total`);
      vistos.add(p.platillo_id);
    }
  }

  private async generarFolio(conn: PoolConnection): Promise<string> {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT COALESCE(MAX(CAST(RIGHT(folio, 4) AS UNSIGNED)), 0) AS ultimo FROM pedidos WHERE folio LIKE ?`, [`P-${this.fechaCompacta()}-%`]);
    const siguiente = Number(rows[0].ultimo) + 1;
    if (siguiente > 9999) throw new ConflictException('Se alcanzó el máximo de pedidos diarios');
    // Evita generar folios predecibles iguales en solicitudes concurrentes; UNIQUE es la última barrera.
    return `P-${this.fechaCompacta()}-${String(siguiente).padStart(4, '0')}`;
  }
  private fechaCompacta(): string { return this.fechaLocalHoy().replaceAll('-', ''); }
  private fechaLocalHoy(): string { return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIME_ZONE ?? 'America/Mazatlan', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  private esErrorMysql(error: unknown, code: string): boolean { return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === code; }
}
