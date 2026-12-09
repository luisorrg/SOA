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

const TIPOS_COMPROBANTE = ['TICKET', 'RECIBO', 'NOTA'];

@UseGuards(AuthGuard, RolesGuard) // PM-07
@Roles('ADMIN', 'CAJERO') // PM-07: propuesta; DA-02 no define facturación en la matriz (confirmar con IV-05)
@Controller('api')
export class FacturasRouter {
  constructor(
    @Inject(MYSQL_POOL)
    private readonly db: Pool,
  ) {}

  // ==========================================
  // POST /api/facturas — registrar factura de una venta PAGADA
  // Sin cliente ni RFC se factura a PUBLICO EN GENERAL (XAXX010101000).
  // ==========================================
  @Post('facturas')
  async crearFactura(
    @Body()
    body: {
      ventaId: number;
      rfcEmisor?: string;
      rfcReceptor?: string;
      razonSocial?: string;
      regimenFiscal?: string;
      usoCfdi?: string;
    },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    const usuarioId = req.usuario!.id; // PM-07: quién factura sale del token
    if (!body.ventaId) {
      throw new BadRequestException('ventaId es obligatorio');
    }

    const conn = await this.db.getConnection();

    try {
      await conn.beginTransaction();

      const [ventas] = await conn.execute<RowDataPacket[]>(
        `SELECT v.id, v.cliente_id, v.subtotal, v.descuento, v.impuestos, v.total, v.estado,
                c.rfc AS cliente_rfc, c.nombre AS cliente_nombre
           FROM ventas v
           LEFT JOIN clientes c ON c.id = v.cliente_id
          WHERE v.id = ?`,
        [body.ventaId],
      );
      if (!ventas.length) {
        throw new NotFoundException('Venta no encontrada');
      }
      const venta = ventas[0];

      if (venta.estado !== 'PAGADA') {
        throw new BadRequestException('Solo se puede facturar una venta pagada');
      }

      // Subtotal de la factura ya con descuento aplicado: total = subtotal + impuestos.
      const subtotal = (Math.round(venta.subtotal * 100) - Math.round(venta.descuento * 100)) / 100;
      const folio = await siguienteFolio(conn, 'facturas', 'FAC');

      const rfcReceptor = body.rfcReceptor ?? venta.cliente_rfc ?? 'XAXX010101000';
      const razonSocial = body.razonSocial ?? venta.cliente_nombre ?? 'PUBLICO EN GENERAL';

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO facturas (
           folio, venta_id, cliente_id, usuario_id,
           rfc_emisor, rfc_receptor, razon_social, regimen_fiscal, uso_cfdi,
           subtotal, impuestos, total, estado
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BORRADOR')`,
        [
          folio,
          body.ventaId,
          venta.cliente_id,
          usuarioId,
          body.rfcEmisor ?? null,
          rfcReceptor,
          razonSocial,
          body.regimenFiscal ?? null,
          body.usoCfdi ?? null,
          subtotal,
          venta.impuestos,
          venta.total,
        ],
      );

      await conn.commit();

      return {
        id: result.insertId,
        folio,
        ventaId: body.ventaId,
        clienteId: venta.cliente_id,
        rfcReceptor,
        razonSocial,
        subtotal,
        impuestos: venta.impuestos,
        total: venta.total,
        estado: 'BORRADOR',
        mensaje: 'Factura registrada correctamente',
      };
    } catch (error: any) {
      await conn.rollback();
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Esta venta ya tiene una factura registrada');
      }
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new BadRequestException('La venta o el usuario relacionado no existe');
      }
      throw error;
    } finally {
      conn.release();
    }
  }

  // GET /api/facturas
  @Get('facturas')
  async listarFacturas() {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT f.*, v.folio AS folio_venta, v.pedido_id,
              c.nombre AS cliente, u.nombre AS usuario
         FROM facturas f
         INNER JOIN ventas v   ON v.id = f.venta_id
         LEFT  JOIN clientes c ON c.id = f.cliente_id
         INNER JOIN usuarios u ON u.id = f.usuario_id
        ORDER BY f.creado_en DESC`,
    );
    return rows;
  }

  // GET /api/facturas/:id
  @Get('facturas/:id')
  async obtenerFactura(@Param('id', ParseIntPipe) id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT f.*, v.folio AS folio_venta, v.pedido_id,
              c.nombre AS cliente, c.telefono, u.nombre AS usuario
         FROM facturas f
         INNER JOIN ventas v   ON v.id = f.venta_id
         LEFT  JOIN clientes c ON c.id = f.cliente_id
         INNER JOIN usuarios u ON u.id = f.usuario_id
        WHERE f.id = ?`,
      [id],
    );
    if (!rows.length) {
      throw new NotFoundException('Factura no encontrada');
    }
    return rows[0];
  }

  // ==========================================
  // POST /api/ventas/:ventaId/comprobantes — ticket, recibo o nota
  // pagoId es opcional: si se manda, el comprobante ampara ese pago;
  // si no, ampara el total de la venta.
  // ==========================================
  @Post('ventas/:ventaId/comprobantes')
  async crearComprobante(
    @Param('ventaId', ParseIntPipe) ventaId: number,
    @Body()
    body: {
      pagoId?: number;
      tipo?: string;
      contenido?: unknown;
      archivoUrl?: string;
    },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    const usuarioId = req.usuario!.id; // PM-07
    const tipo = String(body.tipo ?? 'TICKET').toUpperCase();

    if (!TIPOS_COMPROBANTE.includes(tipo)) {
      throw new BadRequestException(`tipo (${TIPOS_COMPROBANTE.join(', ')}) no es válido`);
    }

    const conn = await this.db.getConnection();

    try {
      await conn.beginTransaction();

      const [ventas] = await conn.execute<RowDataPacket[]>('SELECT id, total FROM ventas WHERE id = ?', [ventaId]);
      if (!ventas.length) {
        throw new NotFoundException('Venta no encontrada');
      }

      let monto = Number(ventas[0].total);

      if (body.pagoId) {
        const [pagos] = await conn.execute<RowDataPacket[]>(
          'SELECT id, monto, estado FROM pagos WHERE id = ? AND venta_id = ?',
          [body.pagoId, ventaId],
        );
        if (!pagos.length) {
          throw new NotFoundException('El pago no existe o no pertenece a esta venta');
        }
        if (pagos[0].estado !== 'APLICADO') {
          throw new BadRequestException('Solo se pueden generar comprobantes de pagos aplicados');
        }
        monto = Number(pagos[0].monto);
      }

      const folio = await siguienteFolio(conn, 'comprobantes', 'T');

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO comprobantes
           (folio, venta_id, pago_id, usuario_id, tipo, monto, contenido_json, archivo_url, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'EMITIDO')`,
        [
          folio,
          ventaId,
          body.pagoId ?? null,
          usuarioId,
          tipo,
          monto,
          body.contenido === undefined ? null : JSON.stringify(body.contenido),
          body.archivoUrl ?? null,
        ],
      );

      await conn.commit();

      return {
        id: result.insertId,
        folio,
        ventaId,
        pagoId: body.pagoId ?? null,
        tipo,
        monto,
        estado: 'EMITIDO',
        mensaje: 'Comprobante generado correctamente',
      };
    } catch (error: any) {
      await conn.rollback();
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new BadRequestException('El usuario especificado no existe');
      }
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Folio de comprobante repetido, reintente');
      }
      throw error;
    } finally {
      conn.release();
    }
  }

  // GET /api/ventas/:ventaId/comprobantes
  @Get('ventas/:ventaId/comprobantes')
  async listarComprobantes(@Param('ventaId', ParseIntPipe) ventaId: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT c.*, p.folio AS folio_pago, p.metodo, p.referencia
         FROM comprobantes c
         LEFT JOIN pagos p ON p.id = c.pago_id
        WHERE c.venta_id = ?
        ORDER BY c.emitido_en DESC`,
      [ventaId],
    );
    return rows;
  }
}
