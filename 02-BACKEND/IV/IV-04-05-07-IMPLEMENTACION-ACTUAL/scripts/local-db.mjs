import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = path.join(root, '.local', 'mysql');
const data = path.join(work, 'data');
const stateFile = path.join(work, 'instance.json');
const demo = 'cocina_iv_demo';
const mysqlHost = '127.0.0.1';
const secret = () => randomBytes(32).toString('hex');

// Localiza el ejecutable de MySQL según el sistema operativo.
function daemon() {
  if (process.env.MYSQLD_PATH) {
    return process.env.MYSQLD_PATH;
  }

  if (process.platform === 'win32') {
    const folder = process.env.ProgramFiles ?? 'C:\\Program Files';

    for (const version of ['8.4', '8.0', '9.0']) {
      const exe = path.join(folder, 'MySQL', 'MySQL Server ' + version, 'bin', 'mysqld.exe');

      if (existsSync(exe)) {
        return exe;
      }
    }
  }

  return 'mysqld';
}

async function metadata() {
  return JSON.parse(await readFile(stateFile, 'utf8'));
}

async function admin(s) {
  const key = path.join(data, 'public_key.pem');
  const serverPublicKey = existsSync(key) ? await readFile(key, 'utf8') : undefined;

  return mysql.createConnection({
    host: mysqlHost,
    port: s.port,
    user: 'root',
    password: s.rootPassword,
    serverPublicKey,
    connectTimeout: 1000,
    multipleStatements: true,
    dateStrings: true,
    decimalNumbers: false,
  });
}

// Verifica la identidad y compatibilidad de la instancia local.
async function verifyInstance(cn) {
  const [[info]] = await cn.query('SELECT @@datadir AS dir, @@version AS version');

  if ((await realpath(info.dir)) !== (await realpath(data))) {
    throw new Error('El puerto corresponde a otra instancia');
  }

  const [major, minor, patch] = info.version.split('.').map(Number);

  if (/mariadb/i.test(info.version) || !(major > 8 || (major === 8 && (minor > 0 || patch >= 16)))) {
    throw new Error('Se requiere MySQL 8.0.16 o superior');
  }
}

function portAvailable(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();

    probe.once('error', () => reject(new Error('El puerto local ' + port + ' ya está ocupado')));
    probe.listen(port, mysqlHost, () => probe.close(resolve));
  });
}

async function running(s) {
  let cn;

  try {
    cn = await admin(s);
    await verifyInstance(cn);

    return true;
  } catch (e) {
    if (e.code === 'ECONNREFUSED') {
      return false;
    }

    throw e;
  } finally {
    await cn?.end();
  }
}

// Inicia MySQL con una configuración independiente de otras instalaciones.
async function start(s) {
  const bootstrap = path.join(work, 'bootstrap.sql');

  if (await running(s)) {
    if (existsSync(bootstrap)) {
      await unlink(bootstrap);
    }

    return;
  }

  await portAvailable(s.port);

  const args = [
    '--no-defaults',
    '--datadir=' + data,
    '--port=' + s.port,
    '--bind-address=' + mysqlHost,
    '--mysqlx=0',
    '--skip-log-bin',
    '--secure-file-priv=NULL',
    '--innodb-buffer-pool-size=64M',
    '--tmpdir=' + work,
    '--pid-file=' + path.join(work, 'server.pid'),
    '--log-error=' + path.join(work, 'mysql.log'),
  ];

  if (existsSync(bootstrap)) {
    args.push('--init-file=' + bootstrap);
  }

  if (process.getuid?.() === 0) {
    args.push('--user=root');
  }

  const child = spawn(daemon(), args, {
    cwd: work,
    stdio: 'ignore',
    windowsHide: true,
    detached: true,
  });

  let failure;

  child.once('error', (e) => {
    failure = e;
  });

  child.unref();

  // Espera hasta que la instancia acepte conexiones.
  for (let i = 0; i < 100; i++) {
    if (failure) {
      throw failure;
    }

    if (child.exitCode !== null && child.exitCode !== 0) {
      break;
    }

    try {
      if (await running(s)) {
        if (existsSync(bootstrap)) {
          await unlink(bootstrap);
        }

        return;
      }
    } catch (e) {
      if (!['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR'].includes(e.code)) {
        throw e;
      }
    }

    await delay(300);
  }

  throw new Error('MySQL no inició. Consulte .local/mysql/mysql.log');
}

// Inicializa la instancia sin sobrescribir los datos existentes.
async function ensure() {
  if (!existsSync(stateFile)) {
    if (existsSync(data)) {
      throw new Error('Ya existe un directorio de datos sin identificación de esta demo');
    }

    const port = Number(process.env.LOCAL_MYSQL_PORT ?? 34307);

    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      throw new Error('Puerto local inválido');
    }

    await portAvailable(port);
    await mkdir(work, { recursive: true });

    await writeFile(
      stateFile,
      JSON.stringify({
        port,
        rootPassword: secret(),
        demoPassword: secret(),
        tokenSecret: secret(),
      }),
      { mode: 0o600, flag: 'wx' },
    );
  }

  const s = await metadata();
  const initMarker = path.join(work, 'initialized');

  if (!existsSync(initMarker)) {
    await writeFile(
      path.join(work, 'bootstrap.sql'),
      "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + s.rootPassword + "';\n",
      { mode: 0o600 },
    );

    const args = [
      '--no-defaults',
      '--initialize-insecure',
      '--datadir=' + data,
      '--log-error=' + path.join(work, 'initialize.log'),
      '--tmpdir=' + work,
    ];

    if (process.getuid?.() === 0) {
      args.push('--user=root');
    }

    const init = spawnSync(daemon(), args, {
      cwd: work,
      stdio: 'inherit',
      windowsHide: true,
    });

    if (init.error) {
      throw init.error;
    }

    if (init.status !== 0) {
      throw new Error('Falló la inicialización. Consulte .local/mysql/initialize.log');
    }

    await writeFile(initMarker, 'local\n', { flag: 'wx' });
  }

  await start(s);

  return s;
}

// Aplica las migraciones y los datos de prueba en orden numérico.
async function importOriginal(cn) {
  for (const dir of ['migraciones', 'datos_prueba']) {
    const folder = path.join(root, 'database', dir);
    const names = (await readdir(folder)).filter((n) => /^\d.*\.sql$/.test(n)).sort();

    for (const name of names) {
      await cn.query(await readFile(path.join(folder, name), 'utf8'));
    }
  }

  const [checks] = await cn.query(
    await readFile(path.join(root, 'database/datos_prueba/verificacion.sql'), 'utf8'),
  );

  for (const result of checks) {
    if (Array.isArray(result) && result.length) {
      throw new Error('Falló el control original ' + result[0].chequeo);
    }
  }
}

// Aprovisiona únicamente esquemas y usuarios de demostración o pruebas.
async function provision(cn, db, user, password) {
  if (
    !/^(cocina_iv_demo|cocina_iv_test_[a-f0-9]{16})$/.test(db) ||
    !/^iv_(demo|[a-f0-9]{16})$/.test(user)
  ) {
    throw new Error('Destino de prueba inválido');
  }

  await cn.query(
    'CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci',
    [db],
  );

  await cn.query('USE ??', [db]);
  await importOriginal(cn);

  await cn.query("CREATE USER IF NOT EXISTS ?@'localhost' IDENTIFIED BY ?", [user, password]);

  const privileges = {
    'SELECT (id, rol_id, activo)': ['usuarios'],
    'SELECT (id, nombre, activo)': ['roles'],
    SELECT: [
      'pedidos',
      'pedidos_partidas',
      'platillos',
      'proveedores',
      'compras',
      'compra_partidas',
      'ingredientes',
    ],
    'SELECT, INSERT': ['pagos', 'venta_partidas', 'facturas', 'comprobantes'],
    'SELECT, INSERT, UPDATE': ['ventas'],
  };

  for (const [grant, tables] of Object.entries(privileges)) {
    for (const table of tables) {
      await cn.query('GRANT ' + grant + " ON ??.?? TO ?@'localhost'", [db, table, user]);
    }
  }

  // FOR UPDATE exige LOCK TABLES o permisos de modificación sobre las tablas leídas.
  await cn.query("GRANT LOCK TABLES ON ??.* TO ?@'localhost'", [db, user]);
}

function appEnv(s, db, user, password) {
  return {
    NODE_ENV: 'development',
    API_HOST: '127.0.0.1',
    PORT: '3000',
    AUTH_MODE: 'local',
    LOCAL_TOKEN_SECRET: s.tokenSecret,
    MYSQL_DATABASE: db,
    MYSQL_HOST: mysqlHost,
    MYSQL_PORT: String(s.port),
    MYSQL_USER: user,
    MYSQL_PASSWORD: password,
    MYSQL_SERVER_PUBLIC_KEY: path.join(data, 'public_key.pem'),
    CORS_ORIGINS: 'http://127.0.0.1:5173,http://localhost:5173',
  };
}

// Prepara la demostración y conserva la configuración existente.
async function setup() {
  const s = await ensure();
  const cn = await admin(s);

  try {
    await verifyInstance(cn);

    const ready = path.join(work, 'demo-ready');

    if (!existsSync(ready)) {
      await provision(cn, demo, 'iv_demo', s.demoPassword);
      await writeFile(ready, 'local\n', { flag: 'wx' });
    }

    const envPath = path.join(root, '.env');

    if (!existsSync(envPath)) {
      await writeFile(
        envPath,
        Object.entries(appEnv(s, demo, 'iv_demo', s.demoPassword))
          .map(([k, v]) => k + '=' + v)
          .join('\n') + '\n',
        { mode: 0o600, flag: 'wx' },
      );
    } else {
      console.log(
        'Se conservó el archivo .env existente. Compruebe que selecciona la instancia de demo.',
      );
    }

    console.log('MySQL de demostración disponible en 127.0.0.1:' + s.port);
  } finally {
    await cn.end();
  }
}

// Ejecuta las pruebas sobre un esquema temporal con credenciales independientes.
export async function withTestDatabase(workFn) {
  const existed = existsSync(stateFile) && existsSync(path.join(work, 'initialized'));
  const wasRunning = existed && (await running(await metadata()));
  const s = await ensure();
  const suffix = randomBytes(8).toString('hex');
  const db = 'cocina_iv_test_' + suffix;
  const user = 'iv_' + suffix;
  const password = secret();
  const cn = await admin(s);

  try {
    await verifyInstance(cn);
    await provision(cn, db, user, password);

    await workFn({
      cn,
      env: {
        ...appEnv(s, db, user, password),
        NODE_ENV: 'test',
      },
    });
  } finally {
    try {
      await verifyInstance(cn);
      await cn.query('DROP DATABASE IF EXISTS ??', [db]);
      await cn.query("DROP USER IF EXISTS ?@'localhost'", [user]);

      // Detiene MySQL únicamente si las pruebas iniciaron la instancia.
      if (!wasRunning) {
        await cn.query('SHUTDOWN');
      }
    } finally {
      await cn.end();
    }
  }
}

async function cli(command) {
  if (command === 'setup') {
    return setup();
  }

  const s = await metadata();

  if (command === 'start') {
    return start(s);
  }

  if (command === 'stop') {
    if (!(await running(s))) {
      return;
    }

    const cn = await admin(s);

    try {
      await verifyInstance(cn);
      await cn.query('SHUTDOWN');
    } finally {
      await cn.end();
    }

    return;
  }

  throw new Error('Use setup, start o stop');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  cli(process.argv[2]).catch((e) => {
    console.error(e.code ?? e.message);
    process.exitCode = 1;
  });
}