'use strict';
// Lifecycle of the local Python server process.

const { spawn, execFile } = require('node:child_process');
const { EventEmitter } = require('node:events');
const readline = require('node:readline');

const READY_TIMEOUT_MS = 180_000; // first start of a packaged build loads NumPy/SciPy/Numba from disk
const STOP_GRACE_MS = 5_000;

/**
 * Create a controller for the server.
 * @param {{command: string, args: string[], cwd: string, token: string, log: object, parentPid: number}} opts
 * @returns {EventEmitter & {start(): Promise<{origin: string, port: number}>, stop(): Promise<void>, origin: string|null}}
 */
function createServer(opts) {
  const emitter = new EventEmitter();
  let child = null;
  emitter.origin = null;

  emitter.start = () =>
    new Promise((resolve, reject) => {
      const env = {
        ...process.env,
        FF_API_TOKEN: opts.token,
        FF_USER_DIRS: '1', // store projects in the platform's user data folders, never next to the program
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
      };
      const args = [...opts.args, '--host', '127.0.0.1', '--port', '0', '--parent-pid', String(opts.parentPid)];
      opts.log.info(`starting server: ${opts.command} ${args.join(' ')}`);
      child = spawn(opts.command, args, { cwd: opts.cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

      const timer = setTimeout(() => {
        reject(new Error(`the server did not start within ${READY_TIMEOUT_MS / 1000} s`));
        emitter.stop();
      }, READY_TIMEOUT_MS);

      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        opts.log.server(line);
        if (!line.startsWith('{')) return;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          return;
        }
        if (msg.event === 'ready') {
          clearTimeout(timer);
          emitter.origin = `http://127.0.0.1:${msg.port}`;
          resolve({ origin: emitter.origin, port: msg.port });
        }
      });
      readline.createInterface({ input: child.stderr }).on('line', (line) => opts.log.server(line));

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on('exit', (code, signal) => {
        clearTimeout(timer);
        opts.log.info(`server process exited (code ${code}, signal ${signal})`);
        const wasRunning = emitter.origin !== null;
        child = null;
        emitter.origin = null;
        if (wasRunning) emitter.emit('exit', code ?? signal);
        else reject(new Error(`the server exited during start-up (code ${code})`));
      });
    });

  emitter.stop = () =>
    new Promise((resolve) => {
      if (!child) return resolve();
      const proc = child;
      emitter.origin = null; // an exit from now on is expected, not a crash
      emitter.removeAllListeners('exit');
      const done = () => resolve();
      proc.once('exit', done);
      if (process.platform === 'win32') {
        // taskkill /T also ends helper processes the server may have started.
        execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true }, () => {});
      } else {
        proc.kill('SIGTERM');
        setTimeout(() => {
          if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
        }, STOP_GRACE_MS).unref();
      }
      setTimeout(done, STOP_GRACE_MS + 1_000).unref();
    });

  return emitter;
}

module.exports = { createServer, READY_TIMEOUT_MS };
