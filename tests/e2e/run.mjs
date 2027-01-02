import { spawn } from 'node:child_process';
import { once } from 'node:events';

const port = Number(process.env.E2E_PORT ?? '5199');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid E2E_PORT.');
process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_ANON_KEY = '';
const { build, preview } = await import('vite');
const host = '127.0.0.1';
const outDir = 'dist-e2e';
const mode = 'e2e-offline';
await build({ mode, build: { outDir } });
const server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });
try {
  for (const script of ['tests/e2e/product-tour.mjs', 'tests/e2e/journey.mjs', 'tests/e2e/computer-literacy.mjs', 'tests/e2e/physics-education.mjs', 'tests/e2e/cosmic-runner.mjs', 'tests/e2e/wave11-benchmark-ux.mjs']) {
    const run = spawn(process.execPath, [script], {
      stdio: 'inherit',
      env: { ...process.env, BASE_URL: 'http://' + host + ':' + port },
    });
    const [exit] = await once(run, 'exit');
    process.exitCode = exit ?? 1;
    if (process.exitCode !== 0) break;
  }
} finally {
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
if (!process.exitCode) {
  for (const standalone of ['tests/e2e/pilot-knowledge-map.mjs', 'tests/e2e/auth-phone-google.mjs', 'tests/e2e/wave5-prod-demo-smoke.mjs']) {
    const child = spawn(process.execPath, [standalone], {
      stdio: 'inherit',
      env: process.env,
    });
    const [childExit] = await once(child, 'exit');
    process.exitCode = childExit ?? 1;
    if (process.exitCode !== 0) break;
  }
}
