import assert from 'node:assert/strict';
import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from 'mysql2/promise';

import { centavos, decimal } from '../src/ventas/ventas.domain';
import type { DetalleVenta, HistorialPagos, Pago } from '../src/ventas/ventas.dto';

interface Contexto {
  baseUrl: string;
  token: string;
  cn: PoolConnection;
}

/**
 * Centraliza las solicitudes HTTP autenticadas de las pruebas
 * y permite incluir llaves de idempotencia.
 */
function cliente({ baseUrl, token }: Contexto) {
  return async <T = unknown>(
    ruta: string,
    body?: unknown,
    llave?: string,
  ) => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };

    if (llave) {
      headers['Idempotency-Key'] = llave;
    }

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const respuesta = await fetch(baseUrl + ruta, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers,
    });

    const datos = (await respuesta.json()) as T;

    return {
      estado: respuesta.status,
      datos,
    };
  };
}

type Cliente = ReturnType<typeof cliente>;

/**
 * Genera pedidos independientes para evitar interferencias
 * entre los escenarios de integración.
 */
async function pedidoPrueba(
  cn: PoolConnection,
  serie: number,
  estado = 'PENDIENTE',
) {
  const [pedido] = await cn.execute<ResultSetHeader>(
    `INSERT INTO pedidos (
      folio,
      estado,
      registrado_por
    ) VALUES (?, ?, 1)`,
    [`P-19900101-${serie}`, estado],
  );

  return pedido.insertId;
}

async function agregarPartida(cn: PoolConnection, id: number) {
  const [partida] = await cn.execute<ResultSetHeader>(
    `INSERT INTO pedidos_partidas (
      pedido_id,
      platillo_id,
      cantidad,
      precio_unitario,
      importe
    ) VALUES (?, 10, 2, 45.87, 91.74)`,
    [id],
  );

  return partida.insertId;
}

/**
 * Comprueba la creación concurrente de ventas, la integridad
 * de las partidas y el rechazo de pedidos incompatibles.
 */
async function probarCreacion(api: Cliente, cn: PoolConnection) {
  const [[origen]] = await cn.query<RowDataPacket[]>(
    `SELECT
      CAST(SUM(cantidad * precio_unitario) AS CHAR) AS total
    FROM pedidos_partidas
    WHERE pedido_id = 1`,
  );

  const [lineas] = await cn.query<RowDataPacket[]>(
    `SELECT
      id AS pedidoPartidaId,
      platillo_id AS platilloId,
      cantidad,
      precio_unitario AS precioUnitario,
      importe
    FROM pedidos_partidas
    WHERE pedido_id = 1
    ORDER BY id`,
  );

  // Las solicitudes concurrentes deben recuperar una única venta.
  const respuestas = await Promise.all(
    [1, 2].map(() => api<DetalleVenta>('/ventas', { pedidoId: 1 })),
  );

  assert.deepEqual(
    respuestas.map((r) => r.estado).sort(),
    [200, 201],
  );

  const venta = respuestas[0].datos;

  assert.equal(respuestas[1].datos.id, venta.id);
  assert.match(venta.folio, /^V-\d{8}-\d{4}$/);
  assert.equal(venta.total, origen.total);
  assert.equal(venta.pagado, '0.00');
  assert.equal(venta.saldo, venta.total);
  assert.equal(venta.estado, 'PENDIENTE');

  // Las partidas de la venta deben conservar los datos originales.
  assert.deepEqual(
    venta.partidas.map((p) => ({
      pedidoPartidaId: p.pedidoPartidaId,
      platilloId: p.platilloId,
      cantidad: p.cantidad,
      precioUnitario: p.precioUnitario,
      importe: p.importe,
    })),
    lineas.map((p) => ({ ...p })),
  );

  assert.equal(
    (await api('/ventas', { pedidoId: 4294967295 })).estado,
    404,
  );

  assert.equal(
    (await api('/ventas', { pedidoId: 1, total: '0.01' })).estado,
    400,
  );

  const cancelado = await pedidoPrueba(cn, 9001, 'CANCELADO');

  assert.equal(
    (await api('/ventas', { pedidoId: cancelado })).estado,
    409,
  );

  const vacio = await pedidoPrueba(cn, 9002);

  assert.equal(
    (await api('/ventas', { pedidoId: vacio })).estado,
    409,
  );

  return venta;
}

/**
 * Verifica la validación de importes, la idempotencia,
 * los pagos parciales y la liquidación concurrente.
 */
async function probarPagos(api: Cliente, venta: DetalleVenta) {
  const ruta = `/ventas/${venta.id}`;
  const pagos = ruta + '/pagos';

  const abono = {
    metodo: 'TARJETA',
    referencia: 'Caja de prueba',
    monto: '10.50',
  };

  // Rechaza importes inválidos antes de registrar movimientos.
  for (const monto of ['0', '-1.50', '0.001', '1e2', 10.5]) {
    assert.equal(
      (await api(pagos, { ...abono, monto }, 'solicitud-invalida')).estado,
      400,
    );
  }

  assert.equal((await api(pagos, abono)).estado, 400);

  assert.equal(
    (await api(
      pagos,
      { ...abono, monto: '9999999999.99' },
      'importe-mayor',
    )).estado,
    409,
  );

  // Los importes equivalentes deben identificar la misma operación.
  const duplicado = await Promise.all(
    ['10.5', '10.50'].map((monto) =>
      api<Pago>(
        pagos,
        { ...abono, monto },
        'pago-parcial-01',
      ),
    ),
  );

  assert.deepEqual(
    duplicado.map((r) => r.estado).sort(),
    [200, 201],
  );

  assert.equal(duplicado[0].datos.id, duplicado[1].datos.id);
  assert.match(duplicado[0].datos.folio, /^PAG-\d{8}-\d{4}$/);

  assert.equal(
    (await api(
      pagos,
      { ...abono, monto: '10.51' },
      'pago-parcial-01',
    )).estado,
    409,
  );

  const parcial = (await api<DetalleVenta>(ruta)).datos;

  assert.equal(parcial.estado, 'PARCIAL');
  assert.equal(parcial.pagado, '10.50');
  assert.equal(parcial.saldo, decimal(centavos(venta.total) - 1050n));

  assert.equal(
    (await api(ruta + '/cancelacion', {
      motivo: 'Ya tiene un anticipo',
    })).estado,
    409,
  );

  const liquidar = {
    metodo: 'EFECTIVO',
    monto: parcial.saldo,
  };

  // Solo una solicitud puede liquidar el saldo disponible.
  const cobros = await Promise.all(
    ['intento-total-01', 'intento-total-02'].map((k) =>
      api<Pago>(pagos, liquidar, k),
    ),
  );

  assert.deepEqual(
    cobros.map((r) => r.estado).sort(),
    [201, 409],
  );

  const liquidada = (await api<DetalleVenta>(ruta)).datos;

  assert.equal(liquidada.estado, 'PAGADA');
  assert.equal(liquidada.saldo, '0.00');
  assert.equal(liquidada.pagado, venta.total);

  assert.equal(
    (await api(pagos, abono, 'pago-parcial-01')).estado,
    200,
  );

  const historial = await api<HistorialPagos>(pagos);

  assert.equal(historial.datos.datos.length, 2);

  // La suma de los pagos debe coincidir exactamente con el total.
  assert.equal(
    historial.datos.datos.reduce(
      (suma, p) => suma + centavos(p.monto),
      0n,
    ),
    centavos(venta.total),
  );
}

/**
 * Comprueba la cancelación de ventas sin pagos registrados
 * y la conservación del pedido original.
 */
async function probarCancelacion(api: Cliente, cn: PoolConnection) {
  const pedidoId = await pedidoPrueba(cn, 9003);

  await agregarPartida(cn, pedidoId);

  const { datos: venta, estado } = await api<DetalleVenta>(
    '/ventas',
    { pedidoId },
  );

  assert.equal(estado, 201);

  const ruta = `/ventas/${venta.id}`;
  const motivo = 'El cliente retiró el pedido antes de pagar';

  assert.equal(
    (await api(ruta + '/cancelacion', { motivo: ' ' })).estado,
    400,
  );

  const cancelada = await api<DetalleVenta>(
    ruta + '/cancelacion',
    { motivo },
  );

  assert.equal(cancelada.estado, 200);
  assert.equal(cancelada.datos.motivoCancelacion, motivo);
  assert.equal(cancelada.datos.estado, 'CANCELADA');
  assert.equal(cancelada.datos.saldo, '0.00');

  // El mismo motivo permite recuperar la cancelación previa.
  assert.equal(
    (await api(ruta + '/cancelacion', { motivo })).estado,
    200,
  );

  assert.equal(
    (await api(ruta + '/cancelacion', { motivo: 'Distinto' })).estado,
    409,
  );

  assert.equal(
    (await api(
      ruta + '/pagos',
      { metodo: 'OTRO', monto: '1.00' },
      'posterior-cancelacion',
    )).estado,
    409,
  );

  const [[origen]] = await cn.execute<RowDataPacket[]>(
    `SELECT estado
    FROM pedidos
    WHERE id = ?`,
    [pedidoId],
  );

  assert.equal(origen.estado, 'PENDIENTE');
}

/**
 * Comprueba que cualquier pago registrado impida cancelar
 * una venta, incluso cuando todavía no se haya aplicado.
 */
async function probarCancelacionConPagosNoAplicados(
  api: Cliente,
  cn: PoolConnection,
) {
  const escenarios = [
    { serie: 9005, estadoPago: 'PENDIENTE' },
    { serie: 9006, estadoPago: 'RECHAZADO' },
  ] as const;

  for (const { serie, estadoPago } of escenarios) {
    const pedidoId = await pedidoPrueba(cn, serie);

    await agregarPartida(cn, pedidoId);

    const creacion = await api<DetalleVenta>(
      '/ventas',
      { pedidoId },
    );

    assert.equal(creacion.estado, 201);

    const venta = creacion.datos;
    const ruta = `/ventas/${venta.id}`;

    // Prepara un pago no aplicado directamente en la base de pruebas.
    await cn.execute<ResultSetHeader>(
      `INSERT INTO pagos (
        folio,
        venta_id,
        usuario_id,
        metodo,
        monto,
        referencia,
        observaciones,
        estado
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `PAG-19900101-${serie}`,
        venta.id,
        1,
        'TARJETA',
        '10.50',
        'Pago de prueba',
        'Escenario de cancelación con pago no aplicado',
        estadoPago,
      ],
    );

    const anterior = await api<DetalleVenta>(ruta);

    assert.equal(anterior.estado, 200);
    assert.equal(anterior.datos.estado, 'PENDIENTE');
    assert.equal(anterior.datos.pagado, '0.00');
    assert.equal(anterior.datos.saldo, venta.total);

    const [pagosAntes] = await cn.execute<RowDataPacket[]>(
      `SELECT id, estado, monto
      FROM pagos
      WHERE venta_id = ?
      ORDER BY id`,
      [venta.id],
    );

    assert.equal(pagosAntes.length, 1);
    assert.equal(pagosAntes[0].estado, estadoPago);

    const cancelacion = await api(
      ruta + '/cancelacion',
      { motivo: 'Cancelación con pago registrado' },
    );

    assert.equal(
      cancelacion.estado,
      409,
      `No debe permitirse cancelar una venta con un pago ${estadoPago}.`,
    );

    // El rechazo no debe modificar el estado ni los importes de la venta.
    const posterior = await api<DetalleVenta>(ruta);

    assert.equal(posterior.estado, 200);
    assert.equal(posterior.datos.estado, anterior.datos.estado);
    assert.equal(posterior.datos.pagado, anterior.datos.pagado);
    assert.equal(posterior.datos.saldo, anterior.datos.saldo);
    assert.equal(
      posterior.datos.motivoCancelacion,
      anterior.datos.motivoCancelacion,
    );

    const [pagosDespues] = await cn.execute<RowDataPacket[]>(
      `SELECT id, estado, monto
      FROM pagos
      WHERE venta_id = ?
      ORDER BY id`,
      [venta.id],
    );

    assert.deepEqual(pagosDespues, pagosAntes);
  }
}

/**
 * Comprueba que un fallo durante la creación revierta
 * completamente la transacción y permita un nuevo intento.
 */
async function probarRollback(api: Cliente, cn: PoolConnection) {
  const pedidoId = await pedidoPrueba(cn, 9004);
  const partidaId = await agregarPartida(cn, pedidoId);

  assert.ok(Number.isSafeInteger(partidaId));

  // Provoca un fallo controlado después de guardar la cabecera.
  await cn.query(
    `CREATE TRIGGER iv04_test_rollback
    BEFORE INSERT ON venta_partidas
    FOR EACH ROW
    BEGIN
      IF NEW.pedido_partida_id = ${partidaId} THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Fallo controlado de la prueba';
      END IF;
    END`,
  );

  try {
    const fallo = await api('/ventas', { pedidoId });

    assert.ok(
      fallo.estado >= 500,
      `Se esperaba un fallo transaccional, se obtuvo ${fallo.estado}`,
    );

    const [[cuenta]] = await cn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS n
      FROM ventas
      WHERE pedido_id = ?`,
      [pedidoId],
    );

    assert.equal(Number(cuenta.n), 0);
  } finally {
    // Elimina el trigger temporal aunque falle alguna comprobación.
    await cn.query('DROP TRIGGER iv04_test_rollback');
  }

  const repetida = await api<DetalleVenta>(
    '/ventas',
    { pedidoId },
  );

  assert.equal(repetida.estado, 201);
  assert.equal(repetida.datos.total, '91.74');
  assert.equal(repetida.datos.partidas.length, 1);
}

/**
 * Ejecuta las pruebas de integración del módulo IV-04
 * exclusivamente sobre una base de datos desechable.
 */
export async function probarVentas(ctx: Contexto): Promise<void> {
  const [[entorno]] = await ctx.cn.query<RowDataPacket[]>(
    'SELECT DATABASE() AS nombre',
  );

  // Impide ejecutar las pruebas sobre la base de datos principal.
  assert.match(
    entorno.nombre,
    /^cocina_iv_test_[a-f0-9]{16}$/,
    'Se requiere un esquema desechable de pruebas.',
  );

  const api = cliente(ctx);
  const venta = await probarCreacion(api, ctx.cn);

  await probarPagos(api, venta);
  await probarCancelacion(api, ctx.cn);
  await probarRollback(api, ctx.cn);
  await probarCancelacionConPagosNoAplicados(api, ctx.cn);
}
