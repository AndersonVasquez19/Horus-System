/**
 * Lanzador local unificado para Horus System (Monolito Laravel 13 + Inertia v2 + Vue 3).
 * Levanta backend (127.0.0.1:8000), Vite HMR (127.0.0.1:5173) y worker de cola opcional.
 * Sin dependencias externas. Apaga todos los procesos hijos al presionar Ctrl+C.
 *
 * Uso:
 *   node scripts/dev.mjs
 *   node scripts/dev.mjs --with-queue
 *   node scripts/dev.mjs --port=8080 --vite-port=5174
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const withQueue = args.includes('--with-queue');
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const appHost = '127.0.0.1';
const appPort = getArg('port', process.env.APP_PORT || '8000');
const vitePort = getArg('vite-port', process.env.VITE_PORT || '5173');
const isWin = process.platform === 'win32';

const root = process.cwd();
const checks = [
  { path: resolve(root, '.env'), msg: 'Falta el archivo .env en la raíz del proyecto.' },
  { path: resolve(root, 'vendor/autoload.php'), msg: 'Falta vendor/. Ejecuta: php composer.phar install' },
  { path: resolve(root, 'node_modules'), msg: 'Falta node_modules/. Ejecuta: pnpm install' },
];

for (const check of checks) {
  if (!existsSync(check.path)) {
    console.error(`[horus] Error: ${check.msg}`);
    process.exit(1);
  }
}

const colors = {
  reset: '\x1b[0m',
  api: '\x1b[36m',
  vite: '\x1b[35m',
  queue: '\x1b[33m',
  horus: '\x1b[32m',
  err: '\x1b[31m',
};

const children = [];
let shuttingDown = false;

function prefixStream(stream, tag, color) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim() !== '') {
        console.log(`${color}[${tag}]${colors.reset} ${line}`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.trim() !== '') {
      console.log(`${color}[${tag}]${colors.reset} ${buffer}`);
    }
  });
}

function start(name, cmd, cmdArgs, color, envExtra = {}) {
  const child = spawn(cmd, cmdArgs, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWin,
    env: { ...process.env, ...envExtra },
  });

  children.push({ name, child });
  prefixStream(child.stdout, name, color);
  prefixStream(child.stderr, name, color);

  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`${colors.err}[horus] El proceso "${name}" terminó con código ${code}.${colors.reset}`);
      shutdown(code ?? 1);
    }
  });

  return child;
}

function killChild(child) {
  if (!child || child.killed || child.pid === undefined) return;
  if (isWin) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // proceso ya terminado
    }
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${colors.horus}[horus] Deteniendo servicios locales...${colors.reset}`);
  for (const { child } of children) {
    killChild(child);
  }
  setTimeout(() => process.exit(exitCode), 350);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log(`${colors.horus}[horus] Iniciando Horus System en http://${appHost}:${appPort}${colors.reset}`);
console.log(`${colors.horus}[horus] Panel administrativo: http://${appHost}:${appPort}/admin${colors.reset}`);
console.log(`${colors.horus}[horus] Vite HMR:             http://${appHost}:${vitePort}${colors.reset}`);
if (withQueue) {
  console.log(`${colors.horus}[horus] Queue worker:         activo${colors.reset}`);
}
console.log(`${colors.horus}[horus] Presiona Ctrl+C para detener todo.${colors.reset}\n`);

start(
  'api',
  'php',
  ['artisan', 'serve', `--host=${appHost}`, `--port=${appPort}`],
  colors.api,
  { APP_URL: `http://${appHost}:${appPort}` }
);

start(
  'vite',
  isWin ? 'pnpm.cmd' : 'pnpm',
  ['exec', 'vite', '--host', appHost, '--port', vitePort, '--strictPort'],
  colors.vite
);

if (withQueue) {
  start('queue', 'php', ['artisan', 'queue:listen', '--tries=1', '--timeout=60'], colors.queue);
}
