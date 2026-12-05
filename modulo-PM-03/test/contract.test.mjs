import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const collection = JSON.parse(await readFile(new URL('../docs/PM-03.postman_collection.json', import.meta.url), 'utf8'));
test('la colección Postman de PM-03 es válida y contiene los escenarios principales', () => {
  assert.equal(collection.info.name, 'PM-03 - Registro de pedidos');
  assert.deepEqual(collection.item.map(x => x.name), ['Crear pedido válido', 'Rechazar cantidad cero', 'Consultar pedido', 'Listar pedidos']);
});

test('la colección usa el puerto independiente 3003', () => {
  assert.equal(collection.variable.find(v => v.key === 'baseUrl')?.value, 'http://127.0.0.1:3003');
});
