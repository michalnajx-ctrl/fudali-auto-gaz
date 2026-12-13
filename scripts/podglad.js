#!/usr/bin/env node
// Podgląd lokalny strony Fudali Auto Gaz: pliki strony + licznik wyświetleń w jednym procesie.
//   node scripts/podglad.js            -> http://localhost:3200
// Licznik zapisuje się do pliku tymczasowego (PODGLAD_LICZNIK lub %TEMP%/fudali-podglad-licznik.json),
// nie do repozytorium. Na serwerze licznik działa jako osobna usługa (licznik/README.md).
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const PORT = Number(process.env.PODGLAD_PORT || 3200);
const ROOT = path.resolve(__dirname, '..');
process.env.LICZNIK_PLIK ||= process.env.PODGLAD_LICZNIK || path.join(os.tmpdir(), 'fudali-podglad-licznik.json');
process.env.LICZNIK_ORIGINS ||= `http://localhost:${PORT},http://127.0.0.1:${PORT}`;
const { serwer: licznik } = require('../licznik/licznik.js');

// Tylko pliki, które trafiają na serwer (jak w scripts/wdroz.ps1).
const PLIKI = new Set(['index.html', 'polityka-prywatnosci.html', 'favicon.svg', 'og.png', 'robots.txt', 'sitemap.xml']);
const TYPY = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/licznik' || url.startsWith('/licznik/')) return licznik.emit('request', req, res);
  let plik = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  if (!PLIKI.has(plik) && PLIKI.has(plik + '.html')) plik += '.html';
  if (!PLIKI.has(plik) || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Nie ma takiej strony.');
  }
  fs.readFile(path.join(ROOT, plik), (err, dane) => {
    if (err) { res.writeHead(500); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPY[path.extname(plik)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : dane);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Podgląd: http://localhost:${PORT}  (licznik: ${process.env.LICZNIK_PLIK})`);
});
