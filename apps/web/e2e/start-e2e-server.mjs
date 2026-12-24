import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const webDir = process.cwd();
const dataDir = path.resolve(webDir, '.data');
const e2eDbPath = path.join(dataDir, 'e2e-test-db.json');
const e2eUploadsDir = path.join(dataDir, 'e2e-uploads');

// Start from a clean, deterministic seeded state without touching local dev DB
fs.rmSync(e2eDbPath, { force: true });
fs.rmSync(e2eUploadsDir, { recursive: true, force: true });

const nextBin = path.resolve(webDir, 'node_modules', 'next', 'dist', 'bin', 'next');

const child = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', '3100'], {
  cwd: webDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    MYCHAMBER_DB_PATH: e2eDbPath,
    MYCHAMBER_UPLOADS_DIR: e2eUploadsDir,
  },
});

const shutdown = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
