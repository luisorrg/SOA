import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { CompraDetallada, ReporteCompras } from '../src/compras/compras.dto';
import type { DocumentoDetallado, ListaDocumentos } from '../src/facturacion/facturacion.dto';

type Contexto = {
  baseUrl: string;
  token: string;
  cn: PoolConnection;
};

function cliente(ctx: Contexto) {
  const prefijo = new URL('/api/', ctx.baseUrl);

  return async function llamar<T>(
    ruta: string,
    estado = 200,
    body?: object,
    llave?: string,
  ): Promise<T> {
    const headers = new Headers({
      authorization: 'Bearer ' + ctx.token,
    });

    if (llave) {
      headers.set('Idempotency-Key', llave);
    }

    if (body) {
      headers.set('Content-Type', 'application/json');
    }

    const respuesta = await fetch(new URL(ruta, prefijo), {
      method: body ? 'POST' : 'GET',
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const texto = await respuesta.text();

    assert.equal(respuesta.status, estado, ruta + ' ' + texto);

    return JSON.parse(texto) as T;
  };
}

async function ventaConDescuento(cn: PoolConnection): Promise<number> {
  const folio = 'PRUEBA-' + randomUUID().slice(0, 16);
  const folioPago = 'PAG-PRUEBA-' + randomUUID().slice(0, 16);

  await cn.beginTransaction();

  try {
    const [pedido] = await cn.execute<ResultSetHeader>(
      'INSERT INTO pedidos (folio, registrado_por) VALUES (?, 1)',
      [folio],
    );

    const [partida] = await cn.execute<ResultSetHeader>(
      `INSERT INTO pedidos_partidas
      (pedido_id, platillo_id, cantidad, precio_unitario, importe)
      VALUES (?, 10, 3, 1.11, 3.33)`,
      [pedido.insertId],
    );

    const [venta] = await cn.execute<ResultSetHeader>(
      `INSERT INTO ventas
      (folio, pedido_id, usuario_id, subtotal, descuento, impuestos, total, estado)
      VALUES (?, ?, 1, 3.33, 0.12, 0.51, 3.72, 'PAGADA')`,
      [folio, pedido.insertId],
    );

    await cn.execute(
      `INSERT INTO venta_partidas
      (venta_id, pedido_partida_id, platillo_id, cantidad, precio_unitario, importe)
      VALUES (?, ?, 10, 3, 1.11, 3.33)`,
      [venta.insertId, partida.insertId],
    );

    // El pago aplicado mantiene coherente el estado PAGADA de la venta.
    await cn.execute(
      `INSERT INTO pagos
      (folio, venta_id, usuario_id, metodo, monto, estado)
      VALUES (?, ?, 1, 'EFECTIVO', ?, 'APLICADO')`,
      [folioPago, venta.insertId, '3.72'],
    );

    await cn.commit();

    return venta.insertId;
  } catch (error) {
    await cn.rollback();
    throw error;
  }
}

async function verificarCompras(ctx: Contexto): Promise<void> {
  const llamar = cliente(ctx);
  const ruta = 'reportes/compras';

  const global = await llamar<ReporteCompras>(
    ruta + '?orden=registrado&direccion=asc&limite=1',
  );

  assert.deepEqual(global.totales, {
    registrado: '2650.00',
    recibido: '2067.00',
  });

  assert.equal(global.total, 3);
  assert.equal(global.datos.length, 1);
  assert.equal(global.datos[0].id, 2);

  const vacia = await llamar<ReporteCompras>(
    ruta + '?pagina=4&limite=1',
  );

  assert.deepEqual(vacia.datos, []);
  assert.deepEqual(vacia.totales, global.totales);

  const parcial = await llamar<ReporteCompras>(
    ruta + '?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL',
  );

  assert.equal(parcial.total, 1);
  assert.equal(parcial.datos[0].notaFolio, 'NOT-882');

  assert.deepEqual(parcial.totales, {
    registrado: '430.00',
    recibido: '387.00',
  });

  const detalle = await llamar<CompraDetallada>(ruta + '/2');

  assert.deepEqual(
    detalle.partidas.map((partida) => [
      partida.ingrediente,
      partida.cantidad,
      partida.costoUnitario,
      partida.cantidadAceptada,
      partida.cantidadRechazada,
    ]),
    [
      ['Jitomate', '10.000', '25.00', '9.000', '1.000'],
      ['Papa', '10.000', '18.00', '9.000', '1.000'],
    ],
  );

  const registrada = await llamar<ReporteCompras>(
    ruta + '?estado=REGISTRADA',
  );

  assert.equal(registrada.datos[0].recibido, null);

  assert.deepEqual(registrada.totales, {
    registrado: '540.00',
    recibido: '0.00',
  });

  const ausente = await llamar<ReporteCompras>(
    ruta + '?estado=CANCELADA',
  );

  assert.deepEqual(ausente.totales, {
    registrado: '0.00',
    recibido: '0.00',
  });

  await llamar(ruta + '?desde=2026-11-30&hasta=2026-11-28', 400);
  await llamar(ruta + '?orden=desconocido', 400);
  await llamar(ruta + '/4294967295', 404);
}

async function verificarFacturas(ctx: Contexto): Promise<void> {
  const llamar = cliente(ctx);

  // La venta 2 de la semilla está PARCIAL y no debe admitir facturación.
  await llamar('facturas', 409, { ventaId: 2 });

  const ventaId = await ventaConDescuento(ctx.cn);

  const [factura, repetida] = await Promise.all([
    llamar<DocumentoDetallado>('facturas', 200, { ventaId }),
    llamar<DocumentoDetallado>('facturas', 200, { ventaId }),
  ]);

  assert.deepEqual(factura, repetida);
  assert.match(factura.folio, /^FAC-\d{8}-\d{4}$/);

  assert.deepEqual(
    [factura.tipo, factura.estado, factura.ventaId, factura.monto],
    ['FACTURA', 'EMITIDA', ventaId, '3.72'],
  );

  assert.deepEqual(
    [
      factura.subtotal,
      factura.descuento,
      factura.impuestos,
      factura.totalVenta,
    ],
    ['3.33', '0.12', '0.51', '3.72'],
  );

  assert.match(factura.leyenda, /sin validez fiscal/i);
  assert.equal(factura.partidas[0].precioUnitario, '1.11');

  const [guardadas] = await ctx.cn.execute<RowDataPacket[]>(
    `SELECT subtotal, impuestos, total, uuid_fiscal, rfc_receptor, razon_social
    FROM facturas WHERE venta_id = ?`,
    [ventaId],
  );

  assert.deepEqual(guardadas, [
    {
      subtotal: '3.21',
      impuestos: '0.51',
      total: '3.72',
      uuid_fiscal: null,
      rfc_receptor: 'XAXX010101000',
      razon_social: 'PUBLICO EN GENERAL',
    },
  ]);

  const leida = await llamar<DocumentoDetallado>(
    'facturas/' + factura.id,
  );

  assert.deepEqual(leida, factura);

  const lista = await llamar<ListaDocumentos>(
    'facturas?ventaId=' + ventaId,
  );

  assert.equal(lista.total, 1);
  assert.equal(lista.datos[0].folio, factura.folio);

  await llamar('facturas', 400, {
    ventaId,
    total: '3.00',
  });

  await llamar('facturas', 404, {
    ventaId: 4294967295,
  });
}

async function verificarComprobantes(ctx: Contexto): Promise<void> {
  const llamar = cliente(ctx);

  const solicitud = {
    ventaId: 2,
    tipo: 'RECIBO',
    pagoId: 2,
  };

  const llave = randomUUID();

  const [recibo, repetido] = await Promise.all([
    llamar<DocumentoDetallado>('comprobantes', 200, solicitud, llave),
    llamar<DocumentoDetallado>('comprobantes', 200, solicitud, llave),
  ]);

  assert.deepEqual(recibo, repetido);
  assert.match(recibo.folio, /^T-\d{8}-\d{4}$/);

  assert.deepEqual(
    [
      recibo.tipo,
      recibo.pagoId,
      recibo.monto,
      recibo.totalVenta,
    ],
    ['RECIBO', 2, '50.00', '110.00'],
  );

  assert.deepEqual(
    await llamar<DocumentoDetallado>('comprobantes/' + recibo.id),
    recibo,
  );

  await llamar(
    'comprobantes',
    409,
    { ...solicitud, tipo: 'NOTA' },
    llave,
  );

  await llamar(
    'comprobantes',
    409,
    { ...solicitud, pagoId: 1 },
    randomUUID(),
  );

  await llamar('comprobantes', 400, solicitud);

  await llamar(
    'comprobantes',
    400,
    { ...solicitud, monto: '1.00' },
    randomUUID(),
  );

  const ticket = await llamar<DocumentoDetallado>(
    'comprobantes',
    200,
    { ventaId: 2, tipo: 'TICKET' },
    randomUUID(),
  );

  assert.deepEqual(
    [ticket.pagoId, ticket.monto],
    [null, '110.00'],
  );
}

export async function probarDocumentosCompras(
  ctx: Contexto,
): Promise<void> {
  await verificarCompras(ctx);
  await verificarFacturas(ctx);
  await verificarComprobantes(ctx);
}
