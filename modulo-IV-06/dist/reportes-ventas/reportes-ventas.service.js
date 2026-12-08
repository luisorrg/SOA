var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPool } from 'mysql2/promise';
function numeroSeguro(valor) {
    const numero = Number(valor ?? 0);
    return Number.isFinite(numero) ? numero : 0;
}
let ReportesVentasService = class ReportesVentasService {
    pool;
    constructor(config) {
        this.pool = createPool({
            host: config.get('DB_HOST', 'localhost'),
            port: Number(config.get('DB_PORT') ?? 3306),
            user: config.get('DB_USER', 'root'),
            password: config.get('DB_PASSWORD', ''),
            database: config.get('DB_NAME', 'cocina_economica'),
            waitForConnections: true,
            connectionLimit: 10,
            decimalNumbers: true,
        });
    }
    async generarReporteVentas(filtros) {
        if (filtros.fechaInicio > filtros.fechaFin) {
            throw new BadRequestException('fechaInicio no puede ser posterior a fechaFin');
        }
        const fechaInicio = `${filtros.fechaInicio} 00:00:00.000`;
        const fechaFin = `${filtros.fechaFin} 23:59:59.999`;
        const filtrosVenta = this.crearCondiciones(filtros);
        const parametros = [fechaInicio, fechaFin, ...filtrosVenta.parametros];
        const [totalesRows] = await this.pool.execute(`SELECT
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
       WHERE v.vendido_en BETWEEN ? AND ?${filtrosVenta.sql}`, parametros);
        const [pagosRows] = await this.pool.execute(`SELECT p.metodo, COALESCE(SUM(p.monto), 0) AS totalCobrado
       FROM pagos p
       INNER JOIN ventas v ON v.id = p.venta_id
       WHERE v.vendido_en BETWEEN ? AND ?
         AND p.estado = 'APLICADO'${filtrosVenta.sql}
       GROUP BY p.metodo`, parametros);
        const [ventasRows] = await this.pool.execute(`SELECT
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
       ORDER BY v.vendido_en DESC, v.id DESC`, parametros);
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
                totalCobrado: Object.values(ingresosPorMetodo).reduce((suma, monto) => suma + monto, 0),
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
    crearCondiciones(filtros) {
        const condiciones = [];
        const parametros = [];
        if (filtros.estado !== 'TODAS') {
            condiciones.push('AND v.estado = ?');
            parametros.push(filtros.estado);
        }
        if (filtros.metodo) {
            condiciones.push(`AND EXISTS (
          SELECT 1
          FROM pagos fp
          WHERE fp.venta_id = v.id
            AND fp.metodo = ?
            AND fp.estado = 'APLICADO'
        )`);
            parametros.push(filtros.metodo);
        }
        return { sql: condiciones.length ? ` ${condiciones.join(' ')}` : '', parametros };
    }
};
ReportesVentasService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [ConfigService])
], ReportesVentasService);
export { ReportesVentasService };
//# sourceMappingURL=reportes-ventas.service.js.map