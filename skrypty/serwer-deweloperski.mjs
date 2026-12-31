#!/usr/bin/env node
// Odizolowane środowisko agentów: web 5183 i Hub 3101 z własnym folderem kopii.
// Nie dotyka aplikacji użytkownika (5173, 3001) ani jej kopii. Inny origin to też osobna baza przeglądarki.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const korzen = resolve(import.meta.dirname, '..');
const kopie = process.env.CENTRUM_KATALOG_KOPII || join(tmpdir(), 'centrum-dev-kopie');
mkdirSync(kopie, { recursive: true });
const wspolne = { cwd: korzen, stdio: ['ignore', 'inherit', 'inherit'] };
const procesy = [
  spawn(process.execPath, ['--experimental-strip-types', 'apps/hub/src/start.ts'], { ...wspolne, env: { ...process.env, PORT: '3101', CENTRUM_ORIGIN: 'http://127.0.0.1:5183', CENTRUM_KATALOG_KOPII: kopie } }),
  spawn(process.execPath, [join(korzen, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5183', '--strictPort'], { ...wspolne, cwd: join(korzen, 'apps/web'), env: { ...process.env, VITE_ADRES_HUBA: 'http://127.0.0.1:3101' } }),
];
console.info(`Kopie testowe: ${kopie}`);
const zakoncz = (kod) => { for (const proces of procesy) proces.kill(); process.exit(kod); };
for (const proces of procesy) proces.on('exit', (kod) => zakoncz(kod ?? 1));
for (const sygnal of ['SIGINT', 'SIGTERM']) process.on(sygnal, () => zakoncz(0));
