'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { createServer } = require('../src/server');

const FAKE = path.join(__dirname, 'fake-server.js');
const quietLog = { info() {}, error() {}, server() {} };

function make(mode) {
  process.env.FAKE_MODE = mode;
  return createServer({ command: process.execPath, args: [FAKE], cwd: __dirname, token: 'tok', log: quietLog, parentPid: process.pid });
}

function get(origin, token) {
  return new Promise((resolve, reject) => {
    http.get(`${origin}/api/health`, { headers: token ? { 'x-ff-token': token } : {} }, (res) => resolve(res.statusCode)).on('error', reject);
  });
}

test('starts, reports the origin, passes the token, stops cleanly', async () => {
  const srv = make('ready');
  const { origin, port } = await srv.start();
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.ok(port > 0);
  assert.equal(await get(origin, 'tok'), 200);
  assert.equal(await get(origin, null), 403);
  let crashed = false;
  srv.on('exit', () => (crashed = true));
  await srv.stop();
  await assert.rejects(get(origin, 'tok'));
  assert.equal(crashed, false, 'a requested stop must not be reported as a crash');
});

test('passes loopback host, free port and parent pid to the server', async () => {
  const lines = [];
  const log = { ...quietLog, server: (l) => lines.push(l) };
  const s2 = createServer({ command: process.execPath, args: [FAKE], cwd: __dirname, token: 't', log, parentPid: 4242 });
  process.env.FAKE_MODE = 'ready';
  await s2.start();
  const ready = JSON.parse(lines.find((l) => l.startsWith('{')));
  assert.deepEqual(ready.args, ['--host', '127.0.0.1', '--port', '0', '--parent-pid', '4242']);
  await s2.stop();
});

test('reports an unexpected exit after start-up', async () => {
  const srv = make('crash-after-ready');
  await srv.start();
  const code = await new Promise((resolve) => srv.on('exit', resolve));
  assert.equal(code, 7);
});

test('rejects when the server dies during start-up', async () => {
  const srv = make('exit-early');
  await assert.rejects(srv.start(), /during start-up/);
});
