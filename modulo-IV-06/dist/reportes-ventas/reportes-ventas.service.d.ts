import { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FiltroReporteVentasDto } from './dto/filtro-reporte-ventas.dto.js';
export declare class ReportesVentasService implements OnModuleDestroy {
    private readonly pool;
    constructor(config: ConfigService);
    generarReporteVentas(filtros: FiltroReporteVentasDto): Promise<{
        totales: {
            ventasValidas: number;
            ventasParciales: number;
            ventasCanceladas: number;
            ventasReembolsadas: number;
            subtotal: number;
            descuento: number;
            impuestos: number;
            total: number;
            totalCobrado: number;
            ingresosPorMetodo: {
                EFECTIVO: number;
                TARJETA: number;
                TRANSFERENCIA: number;
                OTRO: number;
            };
            montoCancelado: number;
            montoReembolsado: number;
            montoCanceladoReembolsado: number;
        };
        ventas: {
            id: number;
            folio: string;
            pedido_id: number | null;
            cliente_id: number | null;
            usuario_id: number | null;
            subtotal: number;
            descuento: number;
            impuestos: number;
            total: number;
            estado: "PENDIENTE" | "PARCIAL" | "PAGADA" | "CANCELADA" | "REEMBOLSADA" | "TODAS";
            vendido_en: string | Date;
            metodos_pago: string | null;
            total_pagado: number;
        }[];
    }>;
    onModuleDestroy(): Promise<void>;
    private crearCondiciones;
}
