import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configurarApp } from '../dist/app.config.js';

// Usa la configuración y los providers reales: no abre una conexión MySQL
// porque esta petición es rechazada por la validación antes de consultar el pool.
test('arranca AppModule real y aplica validación HTTP sin consultar MySQL', async () => {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  try {
    configurarApp(app);
    await app.listen(0, '127.0.0.1');
    const res = await fetch((await app.getUrl()) + '/api/menus/fecha/2026-02-30');
    assert.equal(res.status, 400);
  } finally {
    await app.close();
  }
});
