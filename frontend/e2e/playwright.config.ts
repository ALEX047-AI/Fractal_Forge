/**
 * End-to-end tests against the production build served by the FastAPI backend.
 *
 * The backend is started from the repository root on port 8053 with a fresh temporary
 * FRACTALFORGE_DATA directory, so every run starts with an empty project store.
 * Python is taken from FF_PYTHON, otherwise from the repository virtualenv.
 */
import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 8053;
const FRONTEND = path.resolve(import.meta.dirname, '..');
const ROOT = path.resolve(FRONTEND, '..');
const DIST = path.join(FRONTEND, 'dist', 'index.html');

if (!fs.existsSync(DIST)) {
  throw new Error(`Production build not found (${DIST}); run "npm run build" first (npm run e2e does it).`);
}

function pythonPath(): string {
  if (process.env.FF_PYTHON) return process.env.FF_PYTHON;
  return process.platform === 'win32'
    ? path.join(ROOT, '.venv', 'Scripts', 'python.exe')
    : path.join(ROOT, '.venv', 'bin', 'python');
}

// Created once per run in the main process; workers inherit it through the environment.
const dataDir = process.env.FF_E2E_DATA ?? fs.mkdtempSync(path.join(os.tmpdir(), 'ff-e2e-'));
process.env.FF_E2E_DATA = dataDir;

const quote = (s: string) => (/\s/.test(s) ? `"${s}"` : s);

export default defineConfig({
  testDir: '.',
  outputDir: path.join(import.meta.dirname, '.results'),
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: `${quote(pythonPath())} -m uvicorn backend.main:app --host 127.0.0.1 --port ${PORT}`,
    cwd: ROOT,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { FRACTALFORGE_DATA: dataDir, PYTHONUTF8: '1' },
    stdout: 'ignore',
    stderr: 'pipe'
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /no-webgl\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
    },
    {
      name: 'chromium-no-webgl',
      testMatch: /no-webgl\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--disable-gpu', '--disable-webgl', '--disable-webgl2'] }
      }
    }
  ]
});
