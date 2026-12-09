import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const candidates = [
  resolve('dist/main.js'),
  resolve('dist/src/main.js'),
];
const entry = candidates.find((candidate) => existsSync(candidate));

if (!entry) {
  console.error('No se encontró el punto de entrada compilado de PM-06.');
  console.error('Se buscaron estas rutas:');
  for (const candidate of candidates) console.error(` - ${candidate}`);
  console.error('Ejecuta primero: npm run build');
  process.exit(1);
}

const watch = process.argv.includes('--watch');
const args = [
  ...(watch ? ['--watch'] : []),
  '--env-file-if-exists=.env',
  entry,
];

console.log(`Iniciando PM-06 desde: ${entry}`);
const child = spawn(process.execPath, args, { stdio: 'inherit', windowsHide: false });
child.on('error', (error) => {
  console.error('No se pudo iniciar PM-06:', error.message);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
