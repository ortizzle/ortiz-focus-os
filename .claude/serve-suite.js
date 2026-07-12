// serve-suite.js — one-origin preview of the whole Ortiz OS suite (dev only).
// Mimics ortizzle.github.io by mounting each app's checkout at its Pages path:
//
//   http://localhost:8123/deep-learning-os/
//   http://localhost:8123/ortiz-focus-os/
//   http://localhost:8123/ortiz-home-os/
//
// One origin is what makes cross-app IndexedDB reads (the Home OS suite hub)
// work locally — the per-app serve.js scripts each run on their own port and
// therefore their own origin, where the apps can't see each other's data.
//
// Apps are expected as sibling checkouts of this repo's parent folder;
// override any location with DLOS_DIR / OFOS_DIR / OHOS_DIR.
const http = require('http');
const fs = require('fs');
const path = require('path');

const parent = path.resolve(__dirname, '..', '..');
const APPS = {
  'deep-learning-os': process.env.DLOS_DIR || path.join(parent, 'deep-learning-os'),
  'ortiz-focus-os': process.env.OFOS_DIR || path.resolve(__dirname, '..'),
  'ortiz-home-os': process.env.OHOS_DIR || path.join(parent, 'ortiz-home-os'),
};
const port = process.env.PORT || 8123;

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);

  // Bare origin: a tiny launcher page listing the mounted apps.
  if (urlPath === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(
      '<h1>Ortiz OS suite (local)</h1><ul>' +
      Object.keys(APPS).map((a) => `<li><a href="/${a}/">${a}</a></li>`).join('') +
      '</ul>'
    );
  }

  const [, app, ...rest] = urlPath.split('/');
  const root = APPS[app];
  if (!root || !fs.existsSync(root)) { res.writeHead(404); return res.end(`Unknown app or missing checkout: ${app}`); }

  let filePath = path.join(root, rest.join('/') || 'index.html');
  if (!filePath.startsWith(root)) { res.writeHead(403); return res.end('Forbidden'); }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(port, () => {
  console.log(`Ortiz OS suite on http://localhost:${port}`);
  for (const [app, dir] of Object.entries(APPS)) {
    console.log(`  /${app}/ → ${dir}${fs.existsSync(dir) ? '' : '  (MISSING — clone it or set the env override)'}`);
  }
});
