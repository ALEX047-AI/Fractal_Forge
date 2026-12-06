// Stand-in for the Python server used by the lifecycle tests.
// Modes (FAKE_MODE): ready | crash-after-ready | never-ready | exit-early
const http = require('node:http');
const mode = process.env.FAKE_MODE || 'ready';
if (mode === 'exit-early') process.exit(3);
if (mode === 'never-ready') setInterval(() => {}, 1000);
else {
  const srv = http.createServer((req, res) => {
    const ok = req.headers['x-ff-token'] === process.env.FF_API_TOKEN;
    res.writeHead(ok ? 200 : 403).end(JSON.stringify({ status: ok ? 'ok' : 'forbidden' }));
  });
  srv.listen(0, '127.0.0.1', () => {
    console.log('starting up');
    console.log(JSON.stringify({ event: 'ready', port: srv.address().port, args: process.argv.slice(2) }));
    if (mode === 'crash-after-ready') setTimeout(() => process.exit(7), 300);
  });
}
