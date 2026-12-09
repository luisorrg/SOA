import { createConnection } from 'mysql2/promise';
import bcrypt from 'bcrypt';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

function askHidden(question) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Ejecuta este script desde una terminal interactiva para capturar la contraseña de forma oculta.');
  }

  return new Promise((resolve, reject) => {
    stdout.write(question);
    let value = '';
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          reject(new Error('Operación cancelada.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        if (char >= ' ') value += char;
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
  });
}

let connection;
try {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const nombre = (await rl.question('Nombre de la administradora: ')).trim();
  const usuario = (await rl.question('Nombre de usuario para iniciar sesión: ')).trim().toLowerCase();
  const correo = (await rl.question('Correo electrónico: ')).trim().toLowerCase();
  rl.close();
  const password = await askHidden('Contraseña (mínimo 12 caracteres; no se mostrará): ');

  if (!nombre || !usuario || !correo || password.length < 12) {
    throw new Error('Nombre, usuario y correo son obligatorios; la contraseña debe tener al menos 12 caracteres.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    throw new Error('El correo no tiene un formato válido.');
  }

  connection = await createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'cocina_economica',
  });

  await connection.beginTransaction();
  const [roleRows] = await connection.execute(
    "SELECT id FROM roles WHERE nombre = 'ADMIN' AND activo = 1 LIMIT 1 FOR UPDATE",
  );
  if (!roleRows.length) throw new Error('No existe un rol ADMIN activo. Ejecuta primero las migraciones.');
  const adminRoleId = Number(roleRows[0].id);

  const [admins] = await connection.execute(
    "SELECT id, usuario, correo, password_hash FROM usuarios WHERE rol_id = ? AND activo = 1 FOR UPDATE",
    [adminRoleId],
  );

  let adminId;
  if (admins.length === 1 && admins[0].password_hash === 'HASH_DEMO_NO_VALIDO') {
    adminId = Number(admins[0].id);
  } else if (admins.length === 0) {
    adminId = null;
  } else {
    throw new Error('Ya existe una administradora activa con credenciales configuradas. No se modificó ninguna cuenta.');
  }

  const [duplicates] = await connection.execute(
    'SELECT id FROM usuarios WHERE (LOWER(usuario) = ? OR LOWER(correo) = ?) AND (? IS NULL OR id <> ?)',
    [usuario, correo, adminId, adminId],
  );
  if (duplicates.length) throw new Error('El usuario o correo ya está registrado en otra cuenta.');

  const passwordHash = await bcrypt.hash(password, 12);
  if (adminId !== null) {
    await connection.execute(
      'UPDATE usuarios SET nombre = ?, usuario = ?, correo = ?, password_hash = ?, activo = 1 WHERE id = ?',
      [nombre, usuario, correo, passwordHash, adminId],
    );
  } else {
    const [result] = await connection.execute(
      'INSERT INTO usuarios (rol_id, nombre, usuario, correo, password_hash, activo) VALUES (?, ?, ?, ?, ?, 1)',
      [adminRoleId, nombre, usuario, correo, passwordHash],
    );
    adminId = Number(result.insertId);
  }

  await connection.commit();
  console.log(`\nAdministradora inicial configurada correctamente. ID: ${adminId}`);
  console.log(`Usuario: ${usuario}`);
  console.log('Ya puedes iniciar sesión desde el frontend.');
} catch (error) {
  if (connection) await connection.rollback().catch(() => undefined);
  console.error(`\nNo se pudo crear la administradora: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (connection) await connection.end().catch(() => undefined);
}
