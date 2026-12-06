'use strict';
// Diagnostic logs in the platform's log folder (shown to the user on failures).

const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 2_000_000;

function openLog(file) {
  try {
    if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, `${file}.1`);
  } catch {
    // no previous log
  }
  return fs.createWriteStream(file, { flags: 'a' });
}

function createLogger(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const shell = openLog(path.join(dir, 'desktop.log'));
  const server = openLog(path.join(dir, 'server-console.log'));
  const stamp = () => new Date().toISOString();
  const write = (stream, level, msg) => stream.write(`${stamp()} ${level} ${msg}\n`);
  return {
    dir,
    info: (msg) => write(shell, 'INFO', msg),
    error: (msg) => write(shell, 'ERROR', msg),
    server: (line) => server.write(`${stamp()} ${line}\n`),
  };
}

module.exports = { createLogger };
