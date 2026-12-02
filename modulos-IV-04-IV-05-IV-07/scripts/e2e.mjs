import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer as tcpServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { withTestDatabase } from './local-db.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// Aplica variables temporales y permite recuperar el entorno original.
function aplicarEntorno(valores) {
  const anteriores = new Map();

  for (const [nombre, valor] of Object.entries(valores)) {
    anteriores.set(nombre, process.env[nombre]);
    process.env[nombre] = valor;
  }

  return () => {
    for (const [nombre, valor] of anteriores) {
      if (valor === undefined) {
        delete process.env[nombre];
      } else {
        process.env[nombre] = valor;
      }
    }
  };
}

function tokenLocal(id, secreto) {
  return jwt.sign({}, secreto, {
    subject: String(id),
    issuer: 'cocina-local',
    audience: 'cocina-iv',
    expiresIn: 600,
  });
}

// Verifica autenticación, permisos, restricciones HTTP y documentación.
async function probarAcceso(api, cn, secreto) {
  const recurso = api + '/api/ventas';

  const leer = (token) =>
    fetch(recurso, {
      headers: { Authorization: 'Bearer ' + token },
    });

  const anonimo = await fetch(recurso, {
    headers: { 'X-Request-Id': 'prueba-sin-sesion' },
  });

  assert.equal(anonimo.status, 401);
  assert.equal(anonimo.headers.get('www-authenticate'), 'Bearer');
  assert.equal(anonimo.headers.get('x-request-id'), 'prueba-sin-sesion');
  assert.equal((await anonimo.json()).solicitudId, 'prueba-sin-sesion');
  assert.equal((await leer('token-invalido')).status, 401);
  assert.equal((await leer(tokenLocal(3, secreto))).status, 403);

  const caja = tokenLocal(2, secreto);
  assert.equal((await leer(caja)).status, 200);

  // Los permisos deben reevaluarse aunque el token siga siendo válido.
  for (const [apagar, restaurar] of [
    [
      'UPDATE usuarios SET activo=0 WHERE id=2',
      'UPDATE usuarios SET activo=1 WHERE id=2',
    ],
    [
      'UPDATE roles SET activo=0 WHERE id=2',
      'UPDATE roles SET activo=1 WHERE id=2',
    ],
  ]) {
    await cn.execute(apagar);

    try {
      assert.equal((await leer(caja)).status, 403);
    } finally {
      await cn.execute(restaurar);
    }
  }

  await cn.execute('UPDATE usuarios SET rol_id=5 WHERE id=2');

  try {
    assert.equal((await leer(caja)).status, 200);

    const soloLectura = await fetch(recurso, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + caja,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pedidoId: 1 }),
    });

    assert.equal(soloLectura.status, 403);
  } finally {
    await cn.execute('UPDATE usuarios SET rol_id=2 WHERE id=2');
  }

  const preflight = await fetch(recurso, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://127.0.0.1:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,idempotency-key',
    },
  });

  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
  assert.match(preflight.headers.get('access-control-allow-headers'), /idempotency-key/i);

  const respuesta = await fetch(recurso, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + caja,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      pedidoId: 1,
      detalle: 'X'.repeat(32768),
    }),
  });

  assert.equal(respuesta.status, 413);

  const health = await fetch(api + '/health');

  assert.equal(health.status, 200);
  assert.equal((await health.json()).estado, 'disponible');
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.match(await (await fetch(api + '/')).text(), /Ver documentación/);
  assert.match(await (await fetch(api + '/docs')).text(), /swagger-ui/i);

  const spec = await (await fetch(api + '/openapi.json')).json();

  for (const path of [
    'ventas',
    'ventas/{id}/pagos',
    'ventas/{id}/cancelacion',
    'facturas',
    'comprobantes',
    'reportes/compras',
  ]) {
    assert.ok(spec.paths['/api/' + path], 'Falta una ruta en OpenAPI: ' + path);
  }

  // Comprueba que OpenAPI documente las restricciones de cancelación.
  const cancelacion = spec.paths['/api/ventas/{id}/cancelacion'].post;

  assert.ok(cancelacion, 'Falta la operación POST de cancelación en OpenAPI.');

  for (const codigo of ['200', '404', '409']) {
    assert.ok(
      cancelacion.responses?.[codigo],
      'Falta la respuesta HTTP ' + codigo + ' en la cancelación.',
    );
  }

  assert.match(
    cancelacion.description ?? '',
    /cualquier pago registrado impide la cancelación/i,
    'OpenAPI debe documentar que cualquier pago impide cancelar la venta.',
  );

  assert.match(
    cancelacion.description ?? '',
    /independientemente de su estado/i,
    'OpenAPI debe incluir la restricción para todos los estados de pago.',
  );
}

// Localiza un navegador disponible y compatible con Playwright.
function localizarNavegador(chromium) {
  const ejecutables = [
    process.env.BROWSER_EXECUTABLE,
    chromium.executablePath(),
    join(process.env.PROGRAMFILES ?? 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    join(process.env['PROGRAMFILES(X86)'] ?? 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];

  const ruta = ejecutables.find((p) => p && existsSync(p));

  if (!ruta) {
    throw new Error(
      'Se requiere Chrome, Chromium o Edge. ' +
      'Configure BROWSER_EXECUTABLE con la ruta del ejecutable local.',
    );
  }

  return ruta;
}

// Ejecuta las pruebas de interfaz en un entorno temporal aislado.
async function probarNavegador(api, token) {
  const local = join(raiz, '.local');
  await mkdir(local, { recursive: true });

  const temporal = await mkdtemp(join(local, 'e2e-web-'));
  const restaurar = aplicarEntorno({
    TEMP: temporal,
    TMP: temporal,
    TMPDIR: temporal,
  });

  let vite;
  let navegador;

  try {
    const { createServer } = await import('vite');
    const { chromium } = await import('playwright-core');
    const web = join(raiz, 'web');

    const proxy = Object.fromEntries(
      ['/api', '/docs', '/health', '/openapi.json'].map((r) => [r, api]),
    );

    // Solicita un puerto disponible para evitar conflictos locales.
    const puerto = await new Promise((resolve, reject) => {
      const probe = tcpServer();
      probe.once('error', reject);

      probe.listen(0, '127.0.0.1', () => {
        const libre = probe.address().port;
        probe.close(() => resolve(libre));
      });
    });

    vite = await createServer({
      root: web,
      configFile: join(web, 'vite.config.ts'),
      cacheDir: join(temporal, 'vite'),
      server: {
        host: '127.0.0.1',
        port: puerto,
        strictPort: true,
        proxy,
      },
      logLevel: 'error',
    });

    await vite.listen();

    const origen = 'http://127.0.0.1:' + vite.httpServer.address().port;

    navegador = await chromium.launchPersistentContext(join(temporal, 'perfil'), {
      executablePath: localizarNavegador(chromium),
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: ['--disable-breakpad', '--disable-component-update'],
    });

    const pagina = await navegador.newPage();
    pagina.setDefaultTimeout(10000);

    await comprobarInterfaz(pagina, origen, token);
  } finally {
    try {
      if (navegador) {
        await navegador.close();
      }
    } finally {
      try {
        if (vite) {
          await vite.close();
        }
      } finally {
        restaurar();

        const destino = await realpath(temporal);

        // Limita la eliminación al directorio temporal creado para las pruebas.
        assert.equal(dirname(destino), await realpath(local));

        await rm(destino, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 250,
        });
      }
    }
  }
}

// Comprueba la navegación y las operaciones de los módulos.
async function comprobarInterfaz(pagina, origen, token) {
  await pagina.goto(origen);
  await conectar(pagina, token);

  const nav = pagina.getByRole('navigation', { name: 'Principal' });

  await nav.getByRole('link', { name: 'Ventas', exact: true }).click();
  await pagina.getByRole('button', { name: 'V-20261201-0002', exact: true }).click();
  await pagina.getByRole('heading', { name: 'Venta V-20261201-0002' }).waitFor();
  await nav.getByRole('link', { name: 'Pagos', exact: true }).click();
  await pagina.getByRole('button', { name: 'V-20261201-0002', exact: true }).click();
  await pagina.getByText('PAG-20261201-0002', { exact: true }).waitFor();
  await probarReintentoDesdeCaja(pagina);
  await nav.getByRole('link', { name: 'Reporte de compras', exact: true }).click();
  await pagina.getByText('NOT-882', { exact: true }).first().waitFor();
  await nav.getByRole('link', { name: 'Facturación interna' }).click();
  await probarRecuperacionComprobante(pagina, token);
}

async function conectar(pagina, token) {
  await pagina.getByRole('button', { name: 'Conectar' }).click();

  const sesion = pagina.getByRole('dialog');

  await sesion.getByLabel('Token de acceso').fill(token);
  await sesion.getByRole('button', { name: 'Guardar' }).click();
}

// Verifica la recuperación de comprobantes sin duplicar documentos.
async function probarRecuperacionComprobante(pagina, token) {
  await pagina.getByRole('combobox', { name: 'Documentos' }).selectOption('comprobantes');
  await pagina.getByRole('button', { name: 'Emitir comprobante' }).click();
  await pagina.getByLabel('Venta a documentar').fill('2');
  await pagina.getByRole('button', { name: 'Revisar emisión' }).click();

  let emitido;
  let clave;

  await pagina.route(
    '**/api/comprobantes',
    async (ruta) => {
      const respuesta = await ruta.fetch();

      emitido = await respuesta.json();
      clave = ruta.request().headers()['idempotency-key'];

      await respuesta.dispose();

      // Simula la pérdida de respuesta después de procesar la emisión.
      await ruta.abort();
    },
    { times: 1 },
  );

  await pagina.getByRole('button', { name: 'Confirmar emisión' }).click();
  await pagina.getByRole('button', { name: 'Reintentar emisión' }).waitFor();
  await pagina.reload();
  await conectar(pagina, token);

  const replay = pagina.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/comprobantes'),
  );

  await pagina.getByRole('button', { name: 'Reintentar emisión' }).click();

  const respuesta = await replay;

  assert.ok(clave);
  assert.equal(respuesta.request().headers()['idempotency-key'], clave);
  assert.equal((await respuesta.json()).id, emitido.id);

  await pagina.getByRole('heading', { name: new RegExp(emitido.folio) }).waitFor();

  // Comprueba la presentación del documento en modo impresión.
  await pagina.emulateMedia({ media: 'print' });

  assert.equal(
    await pagina.getByRole('navigation', { name: 'Principal' }).isVisible(),
    false,
  );

  assert.equal(
    await pagina.getByText('Comprobante interno sin validez fiscal', { exact: true }).isVisible(),
    true,
  );
}

// Verifica la idempotencia de los pagos realizados desde caja.
async function probarReintentoDesdeCaja(pagina) {
  const pagos = '**/api/ventas/2/pagos';

  let primero;

  await pagina.route(
    pagos,
    async (ruta) => {
      const servidor = await ruta.fetch();

      primero = {
        estado: servidor.status(),
        pago: await servidor.json(),
        llave: ruta.request().headers()['idempotency-key'],
      };

      await servidor.dispose();

      // Simula la pérdida de respuesta después de registrar el pago.
      await ruta.abort();
    },
    { times: 1 },
  );

  await pagina.getByLabel('Importe (MXN)').fill('1.25');
  pagina.once('dialog', (dialogo) => dialogo.accept());

  await pagina.getByRole('button', { name: 'Registrar pago', exact: true }).click();

  const reintento = pagina.waitForResponse(
    (resp) => resp.request().method() === 'POST' && resp.url().endsWith('/ventas/2/pagos'),
  );

  await pagina.getByRole('button', { name: 'Reintentar pago', exact: true }).click();

  const respuesta = await reintento;

  assert.equal(primero.estado, 201);
  assert.equal(respuesta.status(), 200);
  assert.equal(respuesta.request().headers()['idempotency-key'], primero.llave);
  assert.equal((await respuesta.json()).id, primero.pago.id);

  await pagina.getByRole('cell', { name: primero.pago.folio, exact: true }).waitFor();
}

// Compila el backend y las pruebas antes de cargar los módulos.
execFileSync(
  process.execPath,
  [
    require.resolve('typescript/bin/tsc'),
    '-p',
    join(raiz, 'backend', 'tsconfig.json'),
  ],
  { cwd: raiz, stdio: 'inherit' },
);

const { createApp } = require('../backend/dist/src/main.js');
const { probarVentas } = require('../backend/dist/test/ventas.mysql.js');
const { probarDocumentosCompras } = require('../backend/dist/test/documentos.mysql.js');

// Coordina las pruebas HTTP y de navegador sobre una base temporal.
await withTestDatabase(async ({ cn, env }) => {
  const restaurar = aplicarEntorno(env);

  let app;

  try {
    app = await createApp();
    await app.listen(0, '127.0.0.1');

    const api = await app.getUrl();
    const token = tokenLocal(1, env.LOCAL_TOKEN_SECRET);

    const contexto = {
      baseUrl: api + '/api',
      token,
      cn,
    };

    await probarAcceso(api, cn, env.LOCAL_TOKEN_SECRET);
    console.log('OK · Sesiones, permisos, límites HTTP, portal y OpenAPI');

    await probarVentas(contexto);
    console.log('OK · Ventas, pagos, concurrencia, cancelación y rollback');

    await probarDocumentosCompras(contexto);
    console.log('OK · Facturación interna, comprobantes y conciliación de compras');

    await probarNavegador(api, token);
    console.log('OK · Navegación React con Vite, API Nest y datos reales en MySQL');
  } finally {
    try {
      if (app) {
        await app.close();
      }
    } finally {
      restaurar();
    }
  }
});