'use strict';
// Messages shown by the desktop shell itself (before the UI is available).

const { app } = require('electron');

const MESSAGES = {
  serverCrashed: ['Вычислительный сервер FractalForge неожиданно остановился.', 'The FractalForge computation server stopped unexpectedly.'],
  restart: ['Перезапустить', 'Restart'],
  quit: ['Выйти', 'Quit'],
  startFailed: ['Не удалось запустить вычислительный сервер.', 'Could not start the computation server.'],
  logsAt: ['Журналы: {path}', 'Logs: {path}'],
};

function lang() {
  return (app.getLocale() || 'en').toLowerCase().startsWith('ru') ? 0 : 1;
}

function t(key, params = {}) {
  const text = (MESSAGES[key] || [key, key])[lang()];
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

module.exports = { t, MESSAGES };
