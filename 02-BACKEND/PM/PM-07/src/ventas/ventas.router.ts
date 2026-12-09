import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
  BadRequestException,
  ConflictException,
  Inject,
  NotFoundException,
} from '@nestjs/common';

import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { MYSQL_POOL } from '../database/mysql.provider.js';
import { siguienteFolio } from '../database/folio.js';
import { AuthGuard, type RequestConUsuario } from '../auth/auth.guard.js'; // PM-07
import { Roles } from '../auth/roles.decorator.js'; // PM-07
import { RolesGuard } from '../auth/roles.guard.js'; // PM-07

const METODOS = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'OTRO'];

const aCentavos = (n: number) => Math.round(Number(n) * 100);

@UseGuards(AuthGuard, RolesGuard) // PM-07
@Roles('ADMIN', 'CAJERO') // PM-07: DA-02 §3 (pedidos, cobros y ticket: Admin y Caja)
@Controller('api/ventas')
export class VentasRouter {
  constructor(
    @Inject(MYSQL_POOL)
    private readonly db: Pool,
  ) {}

  // ==========================================
  // POST /api/ventas — registrar venta desde un pedido (INT-04)
  // Los importes salen de pedidos_partidas (BD-01); el navegador solo manda
  // el pedido y, opcionalmente, cliente y descuento. Quién cobra sale del token (PM-07).
  // ==========================================
  @Post()
  async crear(
    @Body()
    body: {
      pedidoId: number;
      clienteId?: number | null;
      descuento?: number;
      observaciones?: string;
    },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    const usuarioId = req.usuario!.id; // PM-07: el cajero es la cuenta autenticada, no un dato del body
    if (!body.pedidoId) {
      throw new BadRequestException('pedidoId es obligatorio');
    }

    const descuentoCent = aCentavos(body.descuento ?? 0);
    if (!Number.isFinite(descuentoCent) || descuentoCent < 0) {
      throw new BadRequestException('El descuento debe ser un número positivo o cero');
    }

    const conn = await this.db.getConnection();

    try {
      await conn.beginTransaction();

      const [pedidos] = await conn.execute<RowDataPacket[]>(
        'SELECT id, estado FROM pedidos WHERE id = ? FOR UPDATE',
        [body.pedidoId],
      );
      if (!pedidos.length) {
        throw new NotFoundException('Pedido no encontrado');
      }
      if (pedidos[0].estado === 'CANCELADO') {
        throw new BadRequestException('No se puede cobrar un pedido cancelado');
      }

      const [partidas] = await conn.execute<RowDataPacket[]>(
        `SELECT id, platillo_id, cantidad, precio_unitario, importe
           FROM pedidos_partidas
          WHERE pedido_id = ?
          ORDER BY id`,
        [body.pedidoId],
      );
      if (!partidas.length) {
        throw new BadRequestException('El pedido no tiene partidas');
      }

      const subtotalCent = partidas.reduce((s, p) => s + aCentavos(p.importe), 0);
      if (descuentoCent > subtotalCent) {
        throw new BadRequestException('El descuento no puede superar el subtotal');
      }
      const impuestosCent = 0; // Precios con impuestos incluidos.
      const totalCent = subtotalCent - descuentoCent + impuestosCent;

      const folio = await siguienteFolio(conn, 'ventas', 'V');

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO ventas
           (folio, pedido_id, cliente_id, usuario_id, subtotal, descuento, impuestos, total, estado, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE', ?)`,
        [
          folio,
          body.pedidoId,
          body.clienteId ?? null,
          usuarioId,
          subtotalCent / 100,
          descuentoCent / 100,
          impuestosCent / 100,
          totalCent / 100,
          body.observaciones ?? null,
        ],
      );
      const ventaId = result.insertId;

      // Copia de partidas con precio congelado (RN-06).
      for (const p of partidas) {
        await conn.execute(
          `INSERT INTO venta_partidas
             (venta_id, pedido_partida_id, platillo_id, cantidad, precio_unitario, importe)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [ventaId, p.id, p.platillo_id, p.cantidad, p.precio_unitario, p.importe],
        );
      }

      await conn.commit();

      return {
        id: ventaId,
        folio,
        pedidoId: body.pedidoId,
        clienteId: body.clienteId ?? null,
        usuarioId,
        subtotal: subtotalCent / 100,
        descuento: descuentoCent / 100,
        impuestos: impuestosCent / 100,
        total: totalCent / 100,
        estado: 'PENDIENTE',
        mensaje: 'Venta registrada correctamente',
      };
    } catch (error: any) {
      await conn.rollback();

      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Este pedido ya tiene una venta registrada (o folio repetido, reintente)');
      }
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new BadRequestException('El cliente o usuario especificado no existe');
      }
      throw error;
    } finally {
      conn.release();
    }
  }

  // GET /api/ventas
  @Get()
  async listar() {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT
          v.id, v.folio, v.pedido_id, p.folio AS folio_pedido,
          v.cliente_id, v.usuario_id,
          v.subtotal, v.descuento, v.impuestos, v.total,
          v.estado, v.vendido_en, v.observaciones,
          c.nombre AS cliente,
          u.nombre AS cajero
       FROM ventas v
       INNER JOIN pedidos p  ON p.id = v.pedido_id
       LEFT  JOIN clientes c ON c.id = v.cliente_id
       INNER JOIN usuarios u ON u.id = v.usuario_id
       ORDER BY v.vendido_en DESC`,
    );
    return rows;
  }

  // GET /api/ventas/:id — venta con partidas, pagos y saldo
  @Get(':id')
  async obtener(@Param('id', ParseIntPipe) id: number) {
    const [ventas] = await this.db.execute<RowDataPacket[]>(
      `SELECT
          v.*,
          p.folio AS folio_pedido,
          c.nombre AS cliente,
          c.telefono AS telefono_cliente,
          u.nombre AS cajero
       FROM ventas v
       INNER JOIN pedidos p  ON p.id = v.pedido_id
       LEFT  JOIN clientes c ON c.id = v.cliente_id
       INNER JOIN usuarios u ON u.id = v.usuario_id
       WHERE v.id = ?`,
      [id],
    );
    if (!ventas.length) {
      throw new NotFoundException('Venta no encontrada');
    }

    const [partidas] = await this.db.execute<RowDataPacket[]>(
      `SELECT vp.id, vp.pedido_partida_id, vp.platillo_id, pl.nombre AS platillo,
              vp.cantidad, vp.precio_unitario, vp.importe
         FROM venta_partidas vp
         INNER JOIN platillos pl ON pl.id = vp.platillo_id
        WHERE vp.venta_id = ?
        ORDER BY vp.id`,
      [id],
    );

    const [pagos] = await this.db.execute<RowDataPacket[]>(
      `SELECT id, folio, metodo, monto, referencia, estado, pagado_en, observaciones
         FROM pagos
        WHERE venta_id = ?
        ORDER BY pagado_en ASC`,
      [id],
    );

    const total = Number(ventas[0].total);
    const pagado = pagos
      .filter((p) => p.estado === 'APLICADO')
      .reduce((s, p) => s + aCentavos(p.monto), 0) / 100;

    return {
      ...ventas[0],
      partidas,
      pagos,
      resumen: { total, pagado, saldoPendiente: Math.max(0, total - pagado) },
    };
  }

  // POST /api/ventas/:id/pagos
  @Post(':id/pagos')
  async registrarPago(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      metodo: string;
      monto: number;
      referencia?: string;
      observaciones?: string;
    },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    const usuarioId = req.usuario!.id; // PM-07
    const metodo = String(body.metodo ?? '').trim().toUpperCase();

    if (!METODOS.includes(metodo) || !Number.isFinite(body.monto) || body.monto <= 0) {
      throw new BadRequestException(
        `metodo (${METODOS.join(', ')}) y monto positivo son obligatorios`,
      );
    }

    const montoCent = aCentavos(body.monto);
    if (Math.abs(body.monto * 100 - montoCent) > 0.000001) {
      throw new BadRequestException('El monto no puede tener más de dos decimales');
    }

    const conn = await this.db.getConnection();

    try {
      await conn.beginTransaction();

      // Bloquear la venta para evitar pagos simultáneos.
      const [ventas] = await conn.execute<RowDataPacket[]>(
        'SELECT id, total, estado FROM ventas WHERE id = ? FOR UPDATE',
        [id],
      );
      if (!ventas.length) {
        throw new NotFoundException('Venta no encontrada');
      }
      const venta = ventas[0];

      if (['CANCELADA', 'REEMBOLSADA', 'PAGADA'].includes(venta.estado)) {
        throw new BadRequestException(`No se pueden registrar pagos en una venta ${venta.estado}`);
      }

      const [sumRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(monto), 0) AS pagado
           FROM pagos
          WHERE venta_id = ? AND estado = 'APLICADO'`,
        [id],
      );

      const totalCent = aCentavos(venta.total);
      const nuevoPagadoCent = aCentavos(sumRows[0].pagado) + montoCent;

      if (nuevoPagadoCent > totalCent) {
        throw new BadRequestException('El pago excede el saldo pendiente');
      }

      const folio = await siguienteFolio(conn, 'pagos', 'PAG');

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO pagos (folio, venta_id, usuario_id, metodo, monto, referencia, estado, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, 'APLICADO', ?)`,
        [folio, id, usuarioId, metodo, montoCent / 100, body.referencia ?? null, body.observaciones ?? null],
      );

      const estado = nuevoPagadoCent === totalCent ? 'PAGADA' : 'PARCIAL';
      await conn.execute('UPDATE ventas SET estado = ? WHERE id = ?', [estado, id]);

      await conn.commit();

      return {
        pagoId: result.insertId,
        folio,
        ventaId: id,
        total: totalCent / 100,
        pagado: nuevoPagadoCent / 100,
        saldoPendiente: (totalCent - nuevoPagadoCent) / 100,
        estado,
        mensaje: 'Pago registrado correctamente',
      };
    } catch (error: any) {
      await conn.rollback();
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new NotFoundException('Usuario no encontrado');
      }
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Folio de pago repetido, reintente');
      }
      throw error;
    } finally {
      conn.release();
    }
  }
}
