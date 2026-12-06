'use strict';
// FractalForge desktop shell.
//
// The shell owns the lifetime of the local Python server: it starts it on a
// free loopback port with a fresh session token, waits for its "ready" line,
// opens the UI served by that server, and stops the whole process tree on exit.
// The UI itself is the same production build that the web version serves, so
// both editions behave identically.

const { app, BrowserWindow, dialog, Menu, shell } = require('electron');
const path = require('node:path');
const crypto = require('node:crypto');
const { createServer } = require('./server');
const { createLogger } = require('./log');
const { t } = require('./i18n');

const SMOKE = process.argv.includes('--smoke-test');

let mainWindow = null;
let server = null;
let log = null;
let quitting = false;

function serverCommand() {
  if (app.isPackaged) {
    const exe = process.platform === 'win32' ? 'fractalforge-server.exe' : 'fractalforge-server';
    return { command: path.join(process.resourcesPath, 'server', exe), args: [], cwd: process.resourcesPath };
  }
  // Development: run the server from the source checkout next to this folder.
  const repo = path.resolve(__dirname, '..', '..');
  const python =
    process.env.FF_PYTHON ||
    (process.platform === 'win32'
      ? path.join(repo, '.venv', 'Scripts', 'python.exe')
      : path.join(repo, '.venv', 'bin', 'python'));
  return { command: python, args: ['-m', 'backend.server'], cwd: repo };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 680,
    show: !SMOKE,
    backgroundColor: '#0b0d12',
    title: 'FractalForge',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'splash.html'), { query: { lang: app.getLocale() } });

  // The UI must never navigate away from the local server; external links open
  // in the user's browser instead.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(server?.origin ?? '\0')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (server && url.startsWith(server.origin)) return;
    if (url.startsWith('file:')) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function startServer() {
  const token = crypto.randomBytes(24).toString('hex');
  server = createServer({ ...serverCommand(), token, log, parentPid: process.pid });
  server.on('exit', (code) => {
    if (quitting) return;
    log.error(`server exited unexpectedly with code ${code}`);
    if (SMOKE) {
      console.log(JSON.stringify({ smoke: 'fail', reason: `server exited (${code})` }));
      app.exit(1);
      return;
    }
    const choice = dialog.showMessageBoxSync(mainWindow ?? undefined, {
      type: 'error',
      title: 'FractalForge',
      message: t('serverCrashed'),
      detail: t('logsAt', { path: log.dir }),
      buttons: [t('restart'), t('quit')],
      defaultId: 0,
    });
    if (choice === 0) startServer().catch(fatal);
    else app.quit();
  });
  const { origin } = await server.start();
  log.info(`server ready at ${origin}`);
  if (mainWindow) await mainWindow.loadURL(`${origin}/?ff_token=${token}`);
}

function fatal(err) {
  log?.error(`startup failed: ${err && err.stack ? err.stack : err}`);
  if (SMOKE) {
    console.log(JSON.stringify({ smoke: 'fail', reason: String(err && err.message ? err.message : err) }));
    app.exit(1);
    return;
  }
  dialog.showErrorBox('FractalForge', `${t('startFailed')}\n\n${err && err.message ? err.message : err}\n\n${t('logsAt', { path: log?.dir ?? '' })}`);
  app.exit(1);
}

// Smoke test: prove that the packaged app starts the server, renders the UI
// and that the page can reach the API with its session cookie.
async function runSmokeTest() {
  const wc = mainWindow.webContents;
  const deadline = Date.now() + 60_000;
  let result = null;
  while (Date.now() < deadline) {
    result = await wc
      .executeJavaScript(
        `(async () => {
          const root = document.getElementById('root');
          const health = await fetch('/api/health').then(r => r.ok ? r.json() : null).catch(() => null);
          const gl = !!document.createElement('canvas').getContext('webgl2');
          return { ui: !!root && root.childElementCount > 0, nav: document.querySelectorAll('nav a').length,
                   health, webgl2: gl, url: location.href };
        })()`,
      )
      .catch(() => null);
    if (result && result.ui && result.health && result.nav > 0) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const ok = !!(result && result.ui && result.health && result.nav > 0);
  console.log(JSON.stringify({ smoke: ok ? 'pass' : 'fail', ...result, dataDir: app.getPath('userData') }));
  quitting = true;
  await server?.stop();
  app.exit(ok ? 0 : 1);
}

if (!app.requestSingleInstanceLock() && !SMOKE) {
  // A second launch only focuses the running instance; two servers would fight over the same data folder.
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    log = createLogger(app.getPath('logs'));
    log.info(`FractalForge ${app.getVersion()} (${process.platform} ${process.arch}, Electron ${process.versions.electron})`);
    if (app.isPackaged) Menu.setApplicationMenu(null);
    createWindow();
    try {
      await startServer();
      if (SMOKE) await runSmokeTest();
    } catch (err) {
      fatal(err);
    }
  });

  app.on('before-quit', (event) => {
    if (quitting || !server) return;
    quitting = true;
    event.preventDefault();
    server.stop().finally(() => app.quit());
  });

  app.on('window-all-closed', () => app.quit());
}
