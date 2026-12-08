import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createConnection } from 'mysql2/promise';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configurarApp } from '../dist/app.config.js';

test('PM-02 con MySQL real y las migraciones originales del equipo', { timeout: 120000 }, async () => {
  const host = process.env.PM02_TEST_DB_HOST;
  const user = process.env.PM02_TEST_DB_USER;
  assert.ok(host && user, 'Configure .env.test a partir de .env.test.example (servidor de pruebas)');
  const folder = resolve(process.env.PM02_MIGRATIONS_DIR ?? '../base-de-datos/migraciones');
  // Leer las migraciones antes de abrir la conexión. No se sustituyen por otro esquema.
  const sqls = await Promise.all(['020_bd02_unidades_ingredientes.sql',
    '050_bd01_platillos.sql', '060_bd01_menu_fecha.sql'].map(f => readFile(resolve(folder, f), 'utf8')));
  const port = Number(process.env.PM02_TEST_DB_PORT ?? 3306);
  const password = process.env.PM02_TEST_DB_PASSWORD ?? '';
  const ssl = process.env.PM02_TEST_DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined;
  const schema = 'cocina_pm02_test_' + randomBytes(8).toString('hex');
  const admin = await createConnection({ host, port, user, password, ssl, multipleStatements: true, connectTimeout: 10000 });
  let app, created = false;

  try {
    await admin.query('CREATE DATABASE \`' + schema + '\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
    created = true;
    await admin.query('USE \`' + schema + '\`');
    for (const sql of sqls) await admin.query(sql);
    // Datos mínimos propios de esta base temporal; no cambian los datos del equipo.
    await admin.query(`INSERT INTO platillos (id,nombre,tipo,precio,activo,disponible) VALUES
      (10,'Tacos al pastor','GUISO',85.00,1,1),
      (11,'Hamburguesa','INDIVIDUAL',65.00,1,0),
      (12,'Desactivado','INDIVIDUAL',45.00,0,0)`);

    Object.assign(process.env, {
      DB_HOST: host, DB_PORT: String(port), DB_USER: user, DB_PASSWORD: password,
      DB_NAME: schema, DB_SSL: String(Boolean(ssl)),
    });
    app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    configurarApp(app);
    await app.listen(0, '127.0.0.1');
    const base = (await app.getUrl()) + '/api/menus';
    async function request(method, path = '', body) {
      const response = await fetch(base + path, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, data: await response.json() };
    }
    const input = (fecha, platillos_ids) => ({ fecha, platillos_ids });

    const fechas = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
    const createdMenu = await request('POST', '', input(fechas[0], [11, 10]));
    assert.equal(createdMenu.status, 201, JSON.stringify(createdMenu));
    const id = createdMenu.data.id;
    assert.equal(createdMenu.data.fecha, fechas[0]);
    assert.equal(createdMenu.data.estado, 'BORRADOR');
    assert.deepEqual(createdMenu.data.platillos_ids, [11, 10]);
    assert.equal((await request('GET', '/fecha/' + fechas[0])).status, 404);
    assert.equal((await request('POST', '', input(fechas[0], [10]))).status, 409);

    assert.equal((await request('PUT', '/' + id, input(fechas[0], [10, 11]))).status, 200);
    const publications = await Promise.all([
      request('PATCH', '/' + id + '/publicar'),
      request('PATCH', '/' + id + '/publicar'),
    ]);
    assert.deepEqual(publications.map(p => p.status), [200, 200]);
    assert.equal(publications[0].data.publicado_en, publications[1].data.publicado_en);
    assert.equal(publications[0].data.estado, 'PUBLICADO');
    assert.ok(publications[0].data.publicado_en);
    assert.equal((await request('PUT', '/' + id, input(fechas[1], [10]))).status, 409);

    const published = await request('GET', '/fecha/' + fechas[0]);
    assert.equal(published.status, 200);
    assert.deepEqual(published.data.platillos_ids, [10, 11]);
    assert.deepEqual(published.data.platillos.map(p => p.disponible), [true, false]);
    // Simula la escritura legítima de PM-01 en el catálogo compartido.
    await admin.execute('UPDATE platillos SET disponible = 0 WHERE id = ?', [10]);
    await admin.execute('UPDATE platillos SET activo = 0, disponible = 0 WHERE id = ?', [11]);
    const current = await request('GET', '/fecha/' + fechas[0]);
    assert.deepEqual(current.data.platillos_ids, [10]);
    assert.equal(current.data.platillos[0].disponible, false);
    const [detailRows] = await admin.execute('SELECT platillo_id FROM menu_platillos WHERE menu_id = ? ORDER BY orden', [id]);
    assert.deepEqual(detailRows.map(p => p.platillo_id), [10, 11]);

    for (const platillos of [[999], [12]]) {
      assert.equal((await request('POST', '', input(fechas[1], platillos))).status, 400);
      const [rows] = await admin.execute('SELECT id FROM menu_fecha WHERE fecha = ?', [fechas[1]]);
      assert.equal(rows.length, 0, 'El rollback debe eliminar la cabecera insertada');
    }
    const empty = await request('POST', '', input(fechas[2], []));
    assert.equal(empty.status, 201);
    assert.equal((await request('PATCH', '/' + empty.data.id + '/publicar')).status, 409);

    // La clave UNIQUE debe soportar solicitudes simultáneas.
    const concurrent = await Promise.all([
      request('POST', '', input(fechas[3], [10])),
      request('POST', '', input(fechas[3], [10])),
    ]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [201, 409]);
    const [menus] = await admin.execute('SELECT id FROM menu_fecha WHERE fecha = ?', [fechas[3]]);
    assert.equal(menus.length, 1);
  } finally {
    try {
      await app?.close();
    } finally {
      try {
        if (created) await admin.query('DROP DATABASE \`' + schema + '\`');
      } finally {
        await admin.end();
      }
    }
  }
});
