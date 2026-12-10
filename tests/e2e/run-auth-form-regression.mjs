// Offline harness for tests/e2e/auth-form-regression.mjs: builds the production
// bundle against a placeholder *.supabase.co project (every request to it is
// fulfilled by the script's own fixtures), serves it with `vite preview`, and
// runs the auth form regression against that local server.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';

const port = Number(process.env.AUTH_FORM_E2E_PORT ?? '5198');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid AUTH_FORM_E2E_PORT.');
const host = '127.0.0.1';
const outDir = 'dist-auth-form-e2e';
const mode = 'auth-form-e2e';

process.env.VITE_SUPABASE_URL = 'https://w6b1-auth-form.supabase.co';
// Public-shaped anon JWT fixture (role=anon); never a real or privileged key.
process.env.VITE_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.mock';

const { build, preview } = await import('vite');
let server = null;
try {
  await build({ mode, build: { outDir } });
  server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });
  const run = spawn(process.execPath, ['tests/e2e/auth-form-regression.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, E2E_APP_URL: `http://${host}:${port}` },
  });
  const [exit] = await once(run, 'exit');
  process.exitCode = exit ?? 1;
} finally {
  if (server) {
    server.httpServer.closeAllConnections?.();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
  await rm(outDir, { recursive: true, force: true });
}
