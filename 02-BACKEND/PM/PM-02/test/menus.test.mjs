import 'reflect-metadata';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MenusController } from '../dist/menus/menus.controller.js';
import { MenusService } from '../dist/menus/menus.service.js';
import { MYSQL_POOL } from '../dist/database/mysql.provider.js';
import { configurarApp } from '../dist/app.config.js';
import { FakeMysql } from './helpers/fake-mysql.mjs';

let app, db, base;
beforeEach(async () => {
  db = new FakeMysql();
  class TestModule {}
  Module({
    controllers: [MenusController],
    providers: [MenusService, { provide: MYSQL_POOL, useValue: db }],
  })(TestModule);
  app = await NestFactory.create(TestModule, { logger: false });
  configurarApp(app);
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/api/menus';
});
afterEach(async () => { await app?.close(); });

async function request(method, path = '', body) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const input = (ids = [10, 11], fecha = '2026-12-04') => ({ fecha, platillos_ids: ids });
async function crear(ids, fecha) {
  const res = await request('POST', '', input(ids, fecha));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

test('programa menú BORRADOR con orden y disponibilidad del catálogo', async () => {
  const m = await crear([11, 10]);
  assert.equal(m.estado, 'BORRADOR');
  assert.equal(m.publicado_en, null);
  assert.deepEqual(m.platillos_ids, [11, 10]);
  assert.deepEqual(m.platillos.map(p => [p.orden, p.disponible]), [[1, false], [2, true]]);
  assert.equal(m.platillos[1].precio, 85);
  assert.equal(db.commits, 1);
  assert.equal(db.releases, 1);
});

test('publica, conserva timestamp al reintentar y consulta por fecha', async () => {
  const m = await crear();
  assert.equal((await request('GET', '/fecha/2026-12-04')).status, 404);
  const pub = await request('PATCH', '/' + m.id + '/publicar');
  assert.equal(pub.status, 200);
  assert.equal(pub.body.estado, 'PUBLICADO');
  assert.ok(pub.body.publicado_en);
  const retry = await request('PATCH', '/' + m.id + '/publicar');
  assert.equal(retry.body.publicado_en, pub.body.publicado_en);
  const fecha = await request('GET', '/fecha/2026-12-04');
  assert.deepEqual(fecha.body, pub.body);
});

test('refleja cambios de PM-01 sin borrar vínculos históricos', async () => {
  const m = await crear();
  await request('PATCH', '/' + m.id + '/publicar');
  db.catalogo.get(10).disponible = 0;
  db.catalogo.get(11).disponible = 1;
  let res = await request('GET', '/fecha/2026-12-04');
  assert.deepEqual(res.body.platillos.map(p => p.disponible), [false, true]);
  db.catalogo.get(11).activo = 0;
  res = await request('GET', '/fecha/2026-12-04');
  assert.deepEqual(res.body.platillos_ids, [10]);
  const admin = await request('GET', '/' + m.id);
  assert.deepEqual(admin.body.platillos_ids, [10, 11]);
  assert.equal(admin.body.platillos[1].disponible, false);
  assert.equal(db.detalles.get(m.id).length, 2);
});

test('respeta el activo de la asociación del menú', async () => {
  const m = await crear();
  await request('PATCH', '/' + m.id + '/publicar');
  db.detalles.get(m.id)[0].activo = 0;
  const res = await request('GET', '/fecha/2026-12-04');
  assert.deepEqual(res.body.platillos_ids, [11]);
});

test('edita fecha, selección y orden de un borrador', async () => {
  const m = await crear();
  const res = await request('PUT', '/' + m.id, input([11], '2026-12-05'));
  assert.equal(res.status, 200);
  assert.equal(res.body.fecha, '2026-12-05');
  assert.deepEqual(res.body.platillos_ids, [11]);
  assert.equal(res.body.platillos[0].orden, 1);
});

test('impide editar un menú publicado', async () => {
  const m = await crear();
  await request('PATCH', '/' + m.id + '/publicar');
  assert.equal((await request('PUT', '/' + m.id, input([11]))).status, 409);
  assert.deepEqual((await request('GET', '/' + m.id)).body.platillos_ids, [10, 11]);
});

test('rechaza fecha duplicada en programación y edición', async () => {
  const a = await crear();
  const b = await crear([11], '2026-12-05');
  assert.equal((await request('POST', '', input())).status, 409);
  assert.equal((await request('PUT', '/' + b.id, input())).status, 409);
  assert.equal((await request('GET', '/' + a.id)).body.fecha, '2026-12-04');
  assert.equal((await request('GET', '/' + b.id)).body.fecha, '2026-12-05');
  assert.equal(db.menus.size, 2);
});

test('rechaza platillos inexistentes o desactivados y revierte la creación', async () => {
  for (const ids of [[999], [12]]) {
    const res = await request('POST', '', input(ids));
    assert.equal(res.status, 400);
    assert.equal(db.menus.size, 0);
  }
  assert.equal(db.rollbacks, 2);
  assert.equal(db.releases, 2);
});

test('permite borrador vacío pero no publicarlo', async () => {
  const m = await crear([]);
  assert.deepEqual(m.platillos, []);
  assert.equal((await request('PATCH', '/' + m.id + '/publicar')).status, 409);
  assert.equal((await request('GET', '/' + m.id)).body.estado, 'BORRADOR');
});

test('valida de nuevo el catálogo al publicar', async () => {
  const m = await crear([10]);
  db.catalogo.get(10).activo = 0;
  assert.equal((await request('PATCH', '/' + m.id + '/publicar')).status, 400);
  assert.equal((await request('GET', '/' + m.id)).body.estado, 'BORRADOR');
});

test('deshace todas las escrituras cuando falla un detalle', async () => {
  db.failNextDetail = true;
  assert.equal((await request('POST', '', input())).status, 409);
  assert.equal(db.menus.size, 0);
  assert.equal(db.detalles.size, 0);
  const m = await crear();
  db.failNextDetail = true;
  assert.equal((await request('PUT', '/' + m.id, input([11], '2026-12-05'))).status, 409);
  const original = await request('GET', '/' + m.id);
  assert.equal(original.body.fecha, '2026-12-04');
  assert.deepEqual(original.body.platillos_ids, [10, 11]);
});

test('valida fechas, datos obligatorios, tipos, duplicados y campos desconocidos', async () => {
  const invalidos = [
    {}, { fecha: '2026-12-04' }, { platillos_ids: [10] },
    input([10], '2026-02-30'), input([10], '2026-2-01'),
    input([10], '2026-12-04T00:00:00Z'), input([10, 10]),
    input([0]), input([-1]), input([1.5]), input(['10']), input([4294967296]),
    input(null), input('10'), input(Array.from({length: 256}, (_, i) => i + 1)),
    { ...input(), estado: 'PUBLICADO' }, []
  ];
  for (const payload of invalidos) {
    assert.equal((await request('POST', '', payload)).status, 400, JSON.stringify(payload));
  }
  assert.equal(db.menus.size, 0);
});

test('rechaza parámetros inválidos y devuelve 404 para búsquedas inexistentes', async () => {
  for (const p of ['/abc', '/0', '/-1', '/4294967296', '/1.2', '/fecha/2026-02-30']) {
    assert.equal((await request('GET', p)).status, 400, p);
  }
  assert.equal((await request('GET', '/999')).status, 404);
  assert.equal((await request('GET', '/fecha/2026-12-04')).status, 404);
  assert.equal((await request('PATCH', '/999/publicar')).status, 404);
  assert.equal((await request('PUT', '/999', input())).status, 404);
});

test('lista menús y filtra por estado', async () => {
  const a = await crear();
  const b = await crear([11], '2026-12-05');
  await request('PATCH', '/' + a.id + '/publicar');
  const todo = await request('GET');
  assert.deepEqual(todo.body.map(m => m.id), [b.id, a.id]);
  const pub = await request('GET', '?estado=PUBLICADO');
  assert.deepEqual(pub.body.map(m => m.id), [a.id]);
  assert.equal((await request('GET', '?estado=invalido')).status, 400);
});
