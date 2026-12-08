import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiltroReporteVentasDto } from './dto/filtro-reporte-ventas.dto.js';
import { ReportesVentasService } from './reportes-ventas.service.js';

const { mockPool } = vi.hoisted(() => ({
  mockPool: {
    execute: vi.fn(),
    end: vi.fn(),
  },
}));

vi.mock('mysql2/promise', () => ({
  createPool: vi.fn(() => mockPool),
}));

describe('ReportesVentasService', () => {
  let service: InstanceType<typeof ReportesVentasService>;

  const crearFiltros = (
    fechaInicio = '2026-12-01',
    fechaFin = '2026-12-01',
  ): FiltroReporteVentasDto =>
    Object.assign(new FiltroReporteVentasDto(), {
      fechaInicio,
      fechaFin,
      estado: 'TODAS',
    });

  beforeEach(() => {
    mockPool.execute.mockReset();
    service = new ReportesVentasService(new ConfigService());
  });

  it('lanza BadRequestException cuando fechaInicio es posterior a fechaFin', async () => {
    await expect(
      service.generarReporteVentas(crearFiltros('2026-12-02', '2026-12-01')),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPool.execute).not.toHaveBeenCalled();
  });

  it('devuelve totales en cero y ventas vacío cuando no hay ventas', async () => {
    mockPool.execute
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []]);

    const reporte = await service.generarReporteVentas(crearFiltros());

    expect(reporte).toEqual({
      totales: {
        ventasValidas: 0,
        ventasParciales: 0,
        ventasCanceladas: 0,
        ventasReembolsadas: 0,
        subtotal: 0,
        descuento: 0,
        impuestos: 0,
        total: 0,
        totalCobrado: 0,
        ingresosPorMetodo: {
          EFECTIVO: 0,
          TARJETA: 0,
          TRANSFERENCIA: 0,
          OTRO: 0,
        },
        montoCancelado: 0,
        montoReembolsado: 0,
        montoCanceladoReembolsado: 0,
      },
      ventas: [],
    });
  });

  it('formatea el resumen y el detalle de ventas pagadas, parciales y canceladas', async () => {
    mockPool.execute
      .mockResolvedValueOnce([
        [
          {
            ventasPagadas: '2',
            ventasParciales: '1',
            ventasCanceladas: '1',
            ventasReembolsadas: '0',
            subtotal: '350.00',
            descuento: '10.00',
            impuestos: '15.20',
            total: '375.20',
            montoCancelado: '50.00',
            montoReembolsado: '0.00',
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        [
          { metodo: 'EFECTIVO', totalCobrado: '100.00' },
          { metodo: 'TARJETA', totalCobrado: '75.00' },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            folio: 'V-20261201-0001',
            pedido_id: 101,
            cliente_id: 201,
            usuario_id: 301,
            subtotal: '100.00',
            descuento: '0.00',
            impuestos: '0.00',
            total: '100.00',
            estado: 'PAGADA',
            vendido_en: '2026-12-01 09:00:00.000',
            metodos_pago: 'EFECTIVO',
            total_pagado: '100.00',
          },
          {
            id: 2,
            folio: 'V-20261201-0002',
            pedido_id: 102,
            cliente_id: 202,
            usuario_id: 302,
            subtotal: '200.00',
            descuento: '10.00',
            impuestos: '15.20',
            total: '205.20',
            estado: 'PARCIAL',
            vendido_en: '2026-12-01 10:00:00.000',
            metodos_pago: 'TARJETA',
            total_pagado: '75.00',
          },
          {
            id: 3,
            folio: 'V-20261201-0003',
            pedido_id: 103,
            cliente_id: 203,
            usuario_id: 303,
            subtotal: '50.00',
            descuento: '0.00',
            impuestos: '0.00',
            total: '50.00',
            estado: 'CANCELADA',
            vendido_en: '2026-12-01 11:00:00.000',
            metodos_pago: '',
            total_pagado: '0.00',
          },
        ],
        [],
      ]);

    const reporte = await service.generarReporteVentas(crearFiltros());

    expect(reporte.totales).toEqual({
      ventasValidas: 2,
      ventasParciales: 1,
      ventasCanceladas: 1,
      ventasReembolsadas: 0,
      subtotal: 350,
      descuento: 10,
      impuestos: 15.2,
      total: 375.2,
      totalCobrado: 175,
      ingresosPorMetodo: {
        EFECTIVO: 100,
        TARJETA: 75,
        TRANSFERENCIA: 0,
        OTRO: 0,
      },
      montoCancelado: 50,
      montoReembolsado: 0,
      montoCanceladoReembolsado: 50,
    });
    expect(reporte.ventas).toEqual([
      {
        id: 1,
        folio: 'V-20261201-0001',
        pedido_id: 101,
        cliente_id: 201,
        usuario_id: 301,
        subtotal: 100,
        descuento: 0,
        impuestos: 0,
        total: 100,
        estado: 'PAGADA',
        vendido_en: '2026-12-01 09:00:00.000',
        metodos_pago: 'EFECTIVO',
        total_pagado: 100,
      },
      {
        id: 2,
        folio: 'V-20261201-0002',
        pedido_id: 102,
        cliente_id: 202,
        usuario_id: 302,
        subtotal: 200,
        descuento: 10,
        impuestos: 15.2,
        total: 205.2,
        estado: 'PARCIAL',
        vendido_en: '2026-12-01 10:00:00.000',
        metodos_pago: 'TARJETA',
        total_pagado: 75,
      },
      {
        id: 3,
        folio: 'V-20261201-0003',
        pedido_id: 103,
        cliente_id: 203,
        usuario_id: 303,
        subtotal: 50,
        descuento: 0,
        impuestos: 0,
        total: 50,
        estado: 'CANCELADA',
        vendido_en: '2026-12-01 11:00:00.000',
        metodos_pago: '',
        total_pagado: 0,
      },
    ]);
  });

  it('envía parámetros que cubren el inicio y final completos del día', async () => {
    mockPool.execute
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []]);

    await service.generarReporteVentas(crearFiltros());

    for (const [query, parametros] of mockPool.execute.mock.calls) {
      expect(query).toContain('v.vendido_en BETWEEN ? AND ?');
      expect(parametros).toEqual([
        '2026-12-01 00:00:00.000',
        '2026-12-01 23:59:59.999',
      ]);
    }
  });
});
