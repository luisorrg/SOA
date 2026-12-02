import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { IdentityProvider } from '../src/shared/auth';
import { configuration } from '../src/shared/config';

// Genera una configuración de autenticación exclusiva para pruebas.
function entornoLocal() {
  return {
    NODE_ENV: 'test',
    AUTH_MODE: 'local',
    API_HOST: '127.0.0.1',
    LOCAL_TOKEN_SECRET: randomBytes(32).toString('hex'),
  };
}

test('la identidad local requiere entorno de desarrollo o pruebas, loopback y un secreto suficiente', () => {
  const local = entornoLocal();

  assert.equal(configuration(local).local, true);
  assert.equal(configuration({ NODE_ENV: 'production' }).local, false);

  for (const cambio of [
    { NODE_ENV: 'production' },
    { API_HOST: '0.0.0.0' },
    { LOCAL_TOKEN_SECRET: 'corta' },
  ]) {
    assert.throws(() => configuration({ ...local, ...cambio }));
  }
});

test('el adaptador local comprueba firma, emisor, audiencia, expiración e identidad', async () => {
  const env = entornoLocal();
  const proveedor = new IdentityProvider(configuration(env));
  const opciones = {
    audience: 'cocina-iv',
    issuer: 'cocina-local',
    subject: '2',
    expiresIn: 60,
  };

  assert.equal(await proveedor.identify(jwt.sign({}, env.LOCAL_TOKEN_SECRET, opciones)), 2);

  for (const cambio of [
    { issuer: 'otro' },
    { audience: 'otro' },
    { expiresIn: -1 },
    { subject: '0' },
  ]) {
    await assert.rejects(
      proveedor.identify(jwt.sign({}, env.LOCAL_TOKEN_SECRET, { ...opciones, ...cambio })),
      UnauthorizedException,
    );
  }

  const otroSecreto = randomBytes(32).toString('hex');

  await assert.rejects(
    proveedor.identify(jwt.sign({}, otroSecreto, opciones)),
    UnauthorizedException,
  );
});

test('PM-07 requiere HTTPS y una credencial de servicio para la introspección', async () => {
  const base = {
    AUTH_MODE: 'pm07',
    PM07_INTROSPECTION_URL: 'https://identidad.invalid/introspect',
  };

  assert.throws(() => configuration(base));
  assert.throws(() =>
    configuration({
      ...base,
      PM07_INTROSPECTION_URL: 'http://identidad.invalid',
      PM07_SERVICE_TOKEN: 'prueba',
    }),
  );

  const proveedor = new IdentityProvider(configuration({ AUTH_MODE: 'pm07' }));

  await assert.rejects(proveedor.identify('prueba'), ServiceUnavailableException);
});

test('el contrato de introspección acepta un usuario activo y rechaza la inactividad o caída del proveedor', async (t) => {
  const url = 'https://identidad.invalid/introspect';
  const proveedor = new IdentityProvider(
    configuration({
      AUTH_MODE: 'pm07',
      PM07_INTROSPECTION_URL: url,
      PM07_SERVICE_TOKEN: 'prueba-local',
    }),
  );

  // Simula el proveedor de identidad sin realizar solicitudes externas.
  const fetchPrueba = t.mock.method(
    globalThis,
    'fetch',
    async (destino: URL | string, opciones: RequestInit) => {
      assert.equal(destino, url);
      assert.equal(opciones.method, 'POST');
      assert.equal(new Headers(opciones.headers).get('Authorization'), 'Bearer prueba-local');
      assert.equal(new URLSearchParams(String(opciones.body)).get('token'), 'token-local');

      return Response.json({ active: true, sub: '2' });
    },
  );

  assert.equal(await proveedor.identify('token-local'), 2);

  fetchPrueba.mock.mockImplementation(async () => Response.json({ active: false, sub: '2' }));
  await assert.rejects(proveedor.identify('token-local'), UnauthorizedException);

  fetchPrueba.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(proveedor.identify('token-local'), ServiceUnavailableException);
});