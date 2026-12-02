import assert from 'node:assert/strict';
import test from 'node:test';
import { anotarCancelacion, centavos, decimal, estadoTrasPago, huellaDePago, importePedido, leerCancelacion, maximoCentavos, patronLlavePago, ReglaVentaError, saldoCobrable } from '../src/ventas/ventas.domain';

// Verifica la precisión monetaria y los límites establecidos por MySQL.
test('los importes usan centavos exactos y respetan DECIMAL(12,2)', () => {
  assert.equal(decimal(centavos('0.1') + centavos('0.2')), '0.30');
  assert.equal(centavos('9999999999.99'), maximoCentavos);

  for (const invalido of ['10000000000.00', '-1', '0.001', '1e1', '.90', ' 10']) {
    assert.throws(() => centavos(invalido), ReglaVentaError);
  }

  assert.throws(() => decimal(maximoCentavos + 1n), ReglaVentaError);
});

test('el total del pedido se obtiene por cantidad y precio de cada partida', () => {
  assert.equal(
    importePedido([
      { cantidad: 3, precioUnitario: '0.10' },
      { cantidad: 2, precioUnitario: '75.45' },
    ]),
    '151.20',
  );

  for (const partidas of [
    [],
    [{ cantidad: 0, precioUnitario: '1.00' }],
    [{ cantidad: 2, precioUnitario: '0.00' }],
    [{ cantidad: 10000, precioUnitario: '10000000.00' }],
  ]) {
    assert.throws(() => importePedido(partidas), ReglaVentaError);
  }
});

test('un pago parcial mantiene el saldo y el pago exacto liquida la venta', () => {
  assert.equal(estadoTrasPago('PENDIENTE', '110.00', '0.00', '50.00'), 'PARCIAL');
  assert.equal(saldoCobrable('PARCIAL', '110.00', '50.00'), '60.00');
  assert.equal(estadoTrasPago('PARCIAL', '110.00', '50.00', '60.00'), 'PAGADA');
});

test('sobregiros, cero y estados no cobrables rechazan pagos', () => {
  assert.throws(() => estadoTrasPago('PENDIENTE', '0.50', '0.00', '0'), ReglaVentaError);
  assert.throws(() => estadoTrasPago('PARCIAL', '2.00', '1.99', '0.02'), ReglaVentaError);

  for (const estado of ['PAGADA', 'CANCELADA', 'REEMBOLSADA'] as const) {
    assert.throws(() => estadoTrasPago(estado, '10.00', '0.00', '1.00'), ReglaVentaError);
  }

  assert.equal(saldoCobrable('CANCELADA', '75.00', '0.00'), '0.00');
});

// Comprueba la estabilidad de la huella utilizada para la idempotencia.
test('la identidad persistida del pago distingue claves y mayúsculas', () => {
  assert.equal(huellaDePago('clave-caja'), huellaDePago('clave-caja'));
  assert.notEqual(huellaDePago('CLAVE-CAJA'), huellaDePago('clave-caja'));

  assert.ok(patronLlavePago.test('IV04:Pago-0001'));
  assert.equal(patronLlavePago.test('primera segunda'), false);
});

test('la cancelación conserva observaciones y recupera su motivo sin truncarlo', () => {
  const registro = {
    usuarioId: 2,
    motivo: 'Cliente cambió\nde opinión',
    fecha: '2026-11-30T12:00:00.000Z',
  };

  const nota = anotarCancelacion('Observaciones anteriores', registro);

  assert.ok(nota.startsWith('Observaciones anteriores\n'));
  assert.deepEqual(leerCancelacion(nota), registro);
  assert.equal(leerCancelacion('Texto histórico'), undefined);
  assert.throws(() => anotarCancelacion('a'.repeat(490), registro), ReglaVentaError);
});