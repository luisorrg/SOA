import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { validateSync } from 'class-validator';
import type { PoolConnection } from 'mysql2/promise';
import { DocumentosRepository } from '../src/facturacion/documentos.repository';
import { NuevaFactura, NuevoComprobante } from '../src/facturacion/facturacion.dto';
import { FacturacionService, huellaComprobante } from '../src/facturacion/facturacion.service';
import type { Database } from '../src/shared/database';

const solicitud: NuevoComprobante = {
  ventaId: 2,
  tipo: 'RECIBO',
  pagoId: 2,
};

// Prepara las dependencias simuladas para probar el servicio sin acceder a MySQL.
function preparar(estadoVenta = 'PARCIAL') {
  const conexion = {
    query: async () => [[{ dia: '20261201' }]],
    execute: async () => [[{ ultimo: null }]],
  } as unknown as PoolConnection;

  const base = {
    transaction: <T>(operacion: (cn: PoolConnection) => Promise<T>) => operacion(conexion),
  } as Database;

  const capturas: string[] = [];

  const repo = {
    ventaBloqueada: async () => ({
      id: 2,
      estado: estadoVenta,
      total: '110.00',
    }),
    partidasConciliadas: async () => true,
    facturaDeVenta: async (): Promise<{ id: number; estado: string } | undefined> => undefined,
    facturaBloqueada: async (): Promise<{ id: number; estado: string } | undefined> => undefined,
    emitirBorrador: async (_cn: PoolConnection, id: number, ventaId: number, usuarioId: number) => {
      capturas.push(`emitir:${id}:${ventaId}:${usuarioId}`);
    },
    cancelarFactura: async (_cn: PoolConnection, id: number, usuarioId: number, motivo: string) => {
      capturas.push(`cancelar:${id}:${usuarioId}:${motivo}`);
    },
    pagoBloqueado: async () => ({
      estado: 'APLICADO',
      ventaId: 2,
      monto: '50.00',
    }),
    comprobantePrevio: async (): Promise<{ id: number; tipo: string; pagoId: number | null } | undefined> => undefined,

    insertarFactura: async () => {
      capturas.push('factura');
      return 37;
    },
    insertarComprobante: async (
      _cn: PoolConnection,
      _folio: string,
      _datos: NuevoComprobante,
      _actor: number,
      monto: string,
    ) => {
      capturas.push(monto);
      return 29;
    },
    detalle: async (_cn: PoolConnection, _tipo: string, id: number) => ({ id }),
  };

  return {
    servicio: new FacturacionService(base, repo as unknown as DocumentosRepository),
    repo,
    capturas,
  };
}

// Valida las condiciones de emisión y recuperación de facturas internas.
describe('Facturación interna', () => {
  it('recupera una factura preexistente sin volver a insertarla', async () => {
    const { servicio, repo, capturas } = preparar('PAGADA');
    repo.facturaDeVenta = async () => ({ id: 18, estado: 'EMITIDA' });

    assert.equal((await servicio.emitirFactura(2, 1)).id, 18);
    assert.deepEqual(capturas, []);
  });

  it('emite una factura únicamente para una venta pagada y conciliada', async () => {
    const { servicio, capturas } = preparar('PAGADA');

    assert.equal((await servicio.emitirFactura(2, 1)).id, 37);
    assert.deepEqual(capturas, ['factura']);
  });

  it('emite el borrador existente con el usuario que confirma la emisión', async () => {
    const { servicio, repo, capturas } = preparar('PAGADA');
    repo.facturaDeVenta = async () => ({ id: 18, estado: 'BORRADOR' });

    assert.equal((await servicio.emitirFactura(2, 1)).id, 18);
    assert.deepEqual(capturas, ['emitir:18:2:1']);
  });

  it('cancela una factura emitida y conserva la cancelación en reintentos', async () => {
    const { servicio, repo, capturas } = preparar('PAGADA');
    repo.facturaBloqueada = async () => ({ id: 18, estado: 'EMITIDA' });
    assert.equal((await servicio.cancelarFactura(18, 1, 'Corrección')).id, 18);

    repo.facturaBloqueada = async () => ({ id: 18, estado: 'CANCELADA' });
    repo.facturaDeVenta = repo.facturaBloqueada;
    assert.equal((await servicio.cancelarFactura(18, 2, 'Reintento')).id, 18);
    await assert.rejects(servicio.emitirFactura(2, 1), ConflictException);
    assert.deepEqual(capturas, ['cancelar:18:1:Corrección']);
  });

  it('rechaza cancelar un borrador o una factura inexistente', async () => {
    const { servicio, repo, capturas } = preparar('PAGADA');
    await assert.rejects(servicio.cancelarFactura(18, 1, 'Corrección'), NotFoundException);

    repo.facturaBloqueada = async () => ({ id: 18, estado: 'BORRADOR' });
    await assert.rejects(servicio.cancelarFactura(18, 1, 'Corrección'), ConflictException);
    assert.deepEqual(capturas, []);
  });

  it('rechaza facturas de ventas pendientes, parciales, canceladas o reembolsadas', async () => {
    const estadosNoFacturables = ['PENDIENTE', 'PARCIAL', 'CANCELADA', 'REEMBOLSADA'];

    for (const estado of estadosNoFacturables) {
      const { servicio, capturas } = preparar(estado);

      await assert.rejects(servicio.emitirFactura(2, 1), ConflictException);
      assert.deepEqual(capturas, []);
    }
  });

  it('rechaza facturas cuando las partidas no están conciliadas', async () => {
    const { servicio, repo, capturas } = preparar('PAGADA');
    repo.partidasConciliadas = async () => false;

    await assert.rejects(servicio.emitirFactura(2, 1), ConflictException);
    assert.deepEqual(capturas, []);
  });

  it('no recupera una factura existente si la venta no está pagada', async () => {
    const { servicio, repo, capturas } = preparar('PARCIAL');
    repo.facturaDeVenta = async () => ({ id: 18, estado: 'EMITIDA' });

    await assert.rejects(servicio.emitirFactura(2, 1), ConflictException);
    assert.deepEqual(capturas, []);
  });
});

// Verifica importes, estados permitidos e idempotencia de los comprobantes.
describe('Comprobantes internos', () => {
  it('vincula el recibo al monto aplicado aunque sea inferior al total', async () => {
    const { servicio, capturas } = preparar('PARCIAL');

    await servicio.emitirComprobante(solicitud, 1, 'recibo-2');
    assert.deepEqual(capturas, ['50.00']);
  });

  it('permite generar un ticket por el total de la venta', async () => {
    const { servicio, capturas } = preparar('PARCIAL');

    await servicio.emitirComprobante({ ventaId: 2, tipo: 'TICKET' }, 1, 'ticket-2');
    assert.deepEqual(capturas, ['110.00']);
  });

  it('devuelve el mismo comprobante al reintentar y detecta cambios de contenido', async () => {
    const { servicio, repo, capturas } = preparar();

    repo.comprobantePrevio = async () => ({
      id: 8,
      tipo: 'RECIBO',
      pagoId: 2,
    });

    assert.equal((await servicio.emitirComprobante(solicitud, 1, 'recibo-2')).id, 8);

    await assert.rejects(
      servicio.emitirComprobante({ ...solicitud, tipo: 'NOTA' }, 1, 'recibo-2'),
      ConflictException,
    );

    assert.deepEqual(capturas, []);
  });

  it('rechaza pagos ajenos y pagos que no estén aplicados', async () => {
    const { servicio, repo, capturas } = preparar();

    repo.pagoBloqueado = async () => ({
      ventaId: 3,
      estado: 'APLICADO',
      monto: '52.00',
    });

    await assert.rejects(servicio.emitirComprobante(solicitud, 1, 'ajeno'), ConflictException);

    repo.pagoBloqueado = async () => ({
      ventaId: 2,
      estado: 'RECHAZADO',
      monto: '52.00',
    });

    await assert.rejects(servicio.emitirComprobante(solicitud, 1, 'rechazado'), ConflictException);
    assert.deepEqual(capturas, []);
  });

  it('rechaza comprobantes de ventas canceladas o reembolsadas', async () => {
    for (const estado of ['CANCELADA', 'REEMBOLSADA']) {
      const { servicio, capturas } = preparar(estado);

      await assert.rejects(
        servicio.emitirComprobante(solicitud, 1, 'rechazo-' + estado),
        ConflictException,
      );

      assert.deepEqual(capturas, []);
    }
  });

  it('rechaza comprobantes cuando las partidas no están conciliadas', async () => {
    const { servicio, repo, capturas } = preparar('PARCIAL');
    repo.partidasConciliadas = async () => false;

    await assert.rejects(servicio.emitirComprobante(solicitud, 1, 'sin-conciliar'), ConflictException);
    assert.deepEqual(capturas, []);
  });

  it('exige clave de intención y rechaza campos fiscales o importes enviados por el cliente', () => {
    for (const clave of [undefined, '', 'con espacio', 'a'.repeat(101)]) {
      assert.throws(() => huellaComprobante(clave), BadRequestException);
    }

    const factura = Object.assign(new NuevaFactura(), {
      ventaId: 2,
      total: '200.00',
      uuidFiscal: 'prueba',
    });

    const errores = validateSync(factura, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    assert.deepEqual(errores.map((error) => error.property).sort(), ['total', 'uuidFiscal']);
  });
});
