import { BadRequestException, Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPool, Pool, RowDataPacket } from 'mysql2/promise';
import { EstadoReporte, FiltroReporteVentasDto } from './dto/filtro-reporte-ventas.dto.js';

interface TotalesVentasRow extends RowDataPacket {
  ventasPagadas: number | string;
  ventasParciales: number | string;
  ventasCanceladas: number | string;
  ventasReembolsadas: number | string;
  subtotal: number | string | null;
  descuento: number | string | null;
  impuestos: number | string | null;
  total: number | string | null;
  montoCancelado: number | string | null;
  montoReembolsado: number | string | null;
}

interface VentaRow extends RowDataPacket {
  id: number;
  folio: string;
  pedido_id: number | null;
  cliente_id: number | null;
  usuario_id: number | null;
  subtotal: number | string;
  descuento: number | string;
  impuestos: number | string;
  total: number | string;
  estado: EstadoReporte;
  vendido_en: Date | string;
  metodos_pago: string | null;
  total_pagado: number | string | null;
}

interface PagoMetodoRow extends RowDataPacket {
  metodo: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'OTRO';
  totalCobrado: number | string;
}

function numeroSeguro(valor: number | string | null | undefined): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
}

@Injectable()
export class ReportesVentasService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(config: ConfigService) {
    this.pool = createPool({
      host: config.get<string>('DB_HOST', 'localhost'),
      port: Number(config.get<string>('DB_PORT') ?? 3306),
      user: config.get<string>('DB_USER', 'root'),
      password: config.get<string>('DB_PASSWORD', ''),
      database: config.get<string>('DB_NAME', 'cocina_economica'),
      // MySQL 8 (caching_sha2_password) sin TLS necesita pedir la llave pública del servidor.
      // Solo se permite en localhost (no hay red de por medio) o con DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true.
      ...({
        allowPublicKeyRetrieval:
          ['localhost', '127.0.0.1', '::1'].includes(String(config.get<string>('DB_HOST', 'localhost'))) ||
          process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
      } as {}),
      waitForConnections: true,
      connectionLimit: 10,
      decimalNumbers: true,
    });
  }

  async generarReporteVentas(filtros: FiltroReporteVentasDto) {
    if (filtros.fechaInicio > filtros.fechaFin) {
      throw new BadRequestException('fechaInicio no puede ser posterior a fechaFin');
    }

    const fechaInicio = `${filtros.fechaInicio} 00:00:00.000`;
    const fechaFin = `${filtros.fechaFin} 23:59:59.999`;
    const filtrosVenta = this.crearCondiciones(filtros);
    const parametros = [fechaInicio, fechaFin, ...filtrosVenta.parametros];

    const [totalesRows] = await this.pool.execute<TotalesVentasRow[]>(
      `SELECT
         COUNT(CASE WHEN v.estado IN ('PAGADA', 'PARCIAL') THEN 1 END) AS ventasPagadas,
         COUNT(CASE WHEN v.estado = 'PARCIAL' THEN 1 END) AS ventasParciales,
         COUNT(CASE WHEN v.estado = 'CANCELADA' THEN 1 END) AS ventasCanceladas,
         COUNT(CASE WHEN v.estado = 'REEMBOLSADA' THEN 1 END) AS ventasReembolsadas,
         COALESCE(SUM(CASE WHEN v.estado IN ('PAGADA', 'PARCIAL') THEN v.subtotal ELSE 0 END), 0) AS subtotal,
         COALESCE(SUM(CASE WHEN v.estado IN ('PAGADA', 'PARCIAL') THEN v.descuento ELSE 0 END), 0) AS descuento,
         COALESCE(SUM(CASE WHEN v.estado IN ('PAGADA', 'PARCIAL') THEN v.impuestos ELSE 0 END), 0) AS impuestos,
         COALESCE(SUM(CASE WHEN v.estado IN ('PAGADA', 'PARCIAL') THEN v.total ELSE 0 END), 0) AS total,
         COALESCE(SUM(CASE WHEN v.estado = 'CANCELADA' THEN v.total ELSE 0 END), 0) AS montoCancelado,
         COALESCE(SUM(CASE WHEN v.estado = 'REEMBOLSADA' THEN v.total ELSE 0 END), 0) AS montoReembolsado
       FROM ventas v
       WHERE v.vendido_en BETWEEN ? AND ?${filtrosVenta.sql}`,
      parametros,
    );

    const [pagosRows] = await this.pool.execute<PagoMetodoRow[]>(
      `SELECT p.metodo, COALESCE(SUM(p.monto), 0) AS totalCobrado
       FROM pagos p
       INNER JOIN ventas v ON v.id = p.venta_id
       WHERE v.vendido_en BETWEEN ? AND ?
         AND p.estado = 'APLICADO'${filtrosVenta.sql}
       GROUP BY p.metodo`,
      parametros,
    );

    const [ventasRows] = await this.pool.execute<VentaRow[]>(
      `SELECT
         v.id,
         v.folio,
         v.pedido_id,
         v.cliente_id,
         v.usuario_id,
         v.subtotal,
         v.descuento,
         v.impuestos,
         v.total,
         v.estado,
         v.vendido_en,
         COALESCE(p.metodos_pago, '') AS metodos_pago,
         COALESCE(p.total_pagado, 0) AS total_pagado
       FROM ventas v
       LEFT JOIN (
         SELECT
           venta_id,
           GROUP_CONCAT(DISTINCT metodo ORDER BY metodo SEPARATOR ', ') AS metodos_pago,
           SUM(monto) AS total_pagado
         FROM pagos
         WHERE estado = 'APLICADO'
         GROUP BY venta_id
       ) p ON p.venta_id = v.id
       WHERE v.vendido_en BETWEEN ? AND ?${filtrosVenta.sql}
       ORDER BY v.vendido_en DESC, v.id DESC`,
      parametros,
    );

    const totales = totalesRows[0];
    const ingresosPorMetodo = {
      EFECTIVO: 0,
      TARJETA: 0,
      TRANSFERENCIA: 0,
      OTRO: 0,
    };
    for (const pago of pagosRows) {
      ingresosPorMetodo[pago.metodo] = Number(pago.totalCobrado);
    }

    const montoCancelado = numeroSeguro(totales?.montoCancelado);
    const montoReembolsado = numeroSeguro(totales?.montoReembolsado);
    return {
      totales: {
        ventasValidas: numeroSeguro(totales?.ventasPagadas),
        ventasParciales: numeroSeguro(totales?.ventasParciales),
        ventasCanceladas: numeroSeguro(totales?.ventasCanceladas),
        ventasReembolsadas: numeroSeguro(totales?.ventasReembolsadas),
        subtotal: numeroSeguro(totales?.subtotal),
        descuento: numeroSeguro(totales?.descuento),
        impuestos: numeroSeguro(totales?.impuestos),
        total: numeroSeguro(totales?.total),
        totalCobrado: Object.values(ingresosPorMetodo).reduce(
          (suma, monto) => suma + monto,
          0,
        ),
        ingresosPorMetodo,
        montoCancelado,
        montoReembolsado,
        montoCanceladoReembolsado: montoCancelado + montoReembolsado,
      },
      ventas: ventasRows.map((venta) => ({
        id: venta.id,
        folio: venta.folio,
        pedido_id: venta.pedido_id,
        cliente_id: venta.cliente_id,
        usuario_id: venta.usuario_id,
        subtotal: numeroSeguro(venta.subtotal),
        descuento: numeroSeguro(venta.descuento),
        impuestos: numeroSeguro(venta.impuestos),
        total: numeroSeguro(venta.total),
        estado: venta.estado,
        vendido_en: venta.vendido_en,
        metodos_pago: venta.metodos_pago,
        total_pagado: numeroSeguro(venta.total_pagado),
      })),
    };
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  private crearCondiciones(filtros: FiltroReporteVentasDto) {
    const condiciones: string[] = [];
    const parametros: Array<string> = [];

    if (filtros.estado !== 'TODAS') {
      condiciones.push('AND v.estado = ?');
      parametros.push(filtros.estado);
    }

    if (filtros.metodo) {
      condiciones.push(
        `AND EXISTS (
          SELECT 1
          FROM pagos fp
          WHERE fp.venta_id = v.id
            AND fp.metodo = ?
            AND fp.estado = 'APLICADO'
        )`,
      );
      parametros.push(filtros.metodo);
    }

    return { sql: condiciones.length ? ` ${condiciones.join(' ')}` : '', parametros };
  }
}
