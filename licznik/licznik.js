#!/usr/bin/env node
// Licznik wyświetleń strony fudaliautogaz.pl w bieżącym miesiącu (strefa Europe/Warsaw).
// Bez zależności, bez ciasteczek, bez zapisywania IP i User-Agentów: na dysku jest tylko
// {"month":"RRRR-MM","count":N}. Licznik zeruje się sam przy pierwszym żądaniu w nowym miesiącu.
//
//   POST /licznik/hit  -> zwiększa licznik, zwraca {"month","count"}
//   GET  /licznik      -> zwraca aktualną wartość bez zwiększania
//
// Ustawienia (zmienne środowiskowe):
//   LICZNIK_HOST    adres nasłuchu (domyślnie 127.0.0.1)
//   LICZNIK_PORT    port (domyślnie 3101)
//   LICZNIK_PLIK    plik z licznikiem (domyślnie ./licznik.json)
//   LICZNIK_ORIGINS dozwolone nagłówki Origin dla POST, po przecinku
//                   (domyślnie https://fudaliautogaz.pl,https://www.fudaliautogaz.pl)
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.LICZNIK_HOST || '127.0.0.1';
const PORT = Number(process.env.LICZNIK_PORT || 3101);
const PLIK = path.resolve(process.env.LICZNIK_PLIK || 'licznik.json');
const ORIGINS = new Set((process.env.LICZNIK_ORIGINS || 'https://fudaliautogaz.pl,https://www.fudaliautogaz.pl')
  .split(',').map(s => s.trim()).filter(Boolean));

const MAX_BODY = 1024;               // bajtów; POST /licznik/hit nie potrzebuje treści
const HIT_LIMIT = 20;                // zliczonych wejść na IP w oknie
const HIT_OKNO_MS = 60 * 60 * 1000;  // 1 godzina
const GET_LIMIT = 120;               // odczytów na IP w oknie
const GET_OKNO_MS = 60 * 1000;       // 1 minuta
const MAX_IP_W_PAMIECI = 50000;      // ochrona pamięci przy zalewie żądań

const BOT_UA = /bot|crawl|spider|slurp|scrap|fetch|preview|monitor|uptime|curl|wget|python|httpclient|okhttp|java\/|go-http|axios|node-fetch|undici|libwww|headless|phantom|lighthouse|pagespeed|facebookexternalhit|embedly|whatsapp|telegram|discord|skype/i;

const formatMiesiaca = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit' });
function biezacyMiesiac(data = new Date()) {
  const p = Object.fromEntries(formatMiesiaca.formatToParts(data).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}`;
}

const MIESIAC_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function poprawnyStan(s) {
  return s && typeof s === 'object' && typeof s.month === 'string' && MIESIAC_RE.test(s.month)
    && Number.isSafeInteger(s.count) && s.count >= 0;
}

// --- stan i zapis -----------------------------------------------------------
let stan = wczytaj();

function wczytaj() {
  let tekst;
  try {
    tekst = fs.readFileSync(PLIK, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`licznik: nie mogę odczytać ${PLIK}: ${e.code || e.message}; zaczynam od 0`);
    return { month: biezacyMiesiac(), count: 0 };
  }
  try {
    const s = JSON.parse(tekst);
    if (poprawnyStan(s)) return { month: s.month, count: s.count };
  } catch { /* niżej */ }
  // Uszkodzony plik: zachowaj kopię do wglądu i zacznij od 0 (nadpisze go pierwszy zapis).
  const kopia = `${PLIK}.uszkodzony`;
  try { fs.copyFileSync(PLIK, kopia); } catch { /* trudno */ }
  console.error(`licznik: plik ${PLIK} jest nieprawidłowy (kopia: ${kopia}); zaczynam od 0`);
  return { month: biezacyMiesiac(), count: 0 };
}

// Zapis atomowy: plik tymczasowy w tym samym katalogu, fsync, rename. Po awarii zostaje
// albo stara, albo nowa wersja, nigdy pół pliku.
function zapisz() {
  const tmp = `${PLIK}.${process.pid}.tmp`;
  const dane = JSON.stringify({ month: stan.month, count: stan.count }) + '\n';
  let fd;
  try {
    fd = fs.openSync(tmp, 'w', 0o640);
    fs.writeSync(fd, dane);
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(tmp, PLIK);
  } catch (e) {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* */ }
    try { fs.unlinkSync(tmp); } catch { /* */ }
    console.error(`licznik: zapis nieudany: ${e.code || e.message}`);
  }
}

// Zerowanie przy zmianie miesiąca (bez crona: sprawdzane przy każdym żądaniu).
function aktualny() {
  const m = biezacyMiesiac();
  if (stan.month !== m) {
    stan = { month: m, count: 0 };
    zapisz();
  }
  return stan;
}

// --- limit żądań (tylko w pamięci, nic nie trafia na dysk ani do logów) ------
const limity = { hit: new Map(), get: new Map() };
function wLimicie(rodzaj, ip, limit, okno) {
  const mapa = limity[rodzaj];
  const teraz = Date.now();
  let w = mapa.get(ip);
  if (!w || teraz - w.start >= okno) {
    if (!w && mapa.size >= MAX_IP_W_PAMIECI) return false;
    w = { start: teraz, n: 0 };
    mapa.set(ip, w);
  }
  w.n += 1;
  return w.n <= limit;
}
setInterval(() => {
  const teraz = Date.now();
  for (const [ip, w] of limity.hit) if (teraz - w.start >= HIT_OKNO_MS) limity.hit.delete(ip);
  for (const [ip, w] of limity.get) if (teraz - w.start >= GET_OKNO_MS) limity.get.delete(ip);
}, 5 * 60 * 1000).unref();

// Usługa słucha tylko na localhost za Caddy, który ustawia X-Forwarded-For na adres klienta
// (bez zaufanych proxy Caddy nie przepuszcza wartości od klienta). Ostatni wpis = klient.
function ipKlienta(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff) return xff.split(',').pop().trim();
  return req.socket.remoteAddress || '?';
}

// --- HTTP --------------------------------------------------------------------
function odpowiedz(res, kod, obiekt, extra) {
  const tresc = JSON.stringify(obiekt);
  res.writeHead(kod, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(tresc),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
  res.end(tresc);
}
const wynik = () => { const s = aktualny(); return { month: s.month, count: s.count }; };

const serwer = http.createServer((req, res) => {
  const url = (req.url || '').split('?')[0];
  const ip = ipKlienta(req);

  // Treść żądania nie jest potrzebna: odrzuć duże, resztę zignoruj.
  const dlugosc = Number(req.headers['content-length'] || 0);
  if (dlugosc > MAX_BODY || req.headers['transfer-encoding']) {
    odpowiedz(res, 413, { error: 'za duże żądanie' }, { Connection: 'close' });
    req.destroy();
    return;
  }
  req.resume();

  if (url === '/licznik' || url === '/licznik/') {
    if (req.method !== 'GET' && req.method !== 'HEAD') return odpowiedz(res, 405, { error: 'metoda' }, { Allow: 'GET, HEAD' });
    if (!wLimicie('get', ip, GET_LIMIT, GET_OKNO_MS)) return odpowiedz(res, 429, { error: 'za dużo żądań' }, { 'Retry-After': '60' });
    return odpowiedz(res, 200, wynik());
  }

  if (url === '/licznik/hit') {
    if (req.method !== 'POST') return odpowiedz(res, 405, { error: 'metoda' }, { Allow: 'POST' });
    // Bez CORS: POST tylko z własnej strony. Obce domeny dostają 403 i żadnych nagłówków CORS.
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    if ((origin && !ORIGINS.has(origin)) || (site && site !== 'same-origin')) {
      return odpowiedz(res, 403, { error: 'obca domena' });
    }
    // Boty i nadmiar wejść z jednego IP: nie zliczaj, ale pokaż aktualną liczbę.
    const ua = req.headers['user-agent'] || '';
    if (!ua || BOT_UA.test(ua)) return odpowiedz(res, 200, wynik());
    if (!wLimicie('hit', ip, HIT_LIMIT, HIT_OKNO_MS)) return odpowiedz(res, 200, wynik());
    const s = aktualny();
    s.count += 1;
    zapisz();
    return odpowiedz(res, 200, { month: s.month, count: s.count });
  }

  odpowiedz(res, 404, { error: 'nie ma' });
});

serwer.requestTimeout = 10_000;
serwer.headersTimeout = 5_000;
serwer.keepAliveTimeout = 5_000;
serwer.maxHeadersCount = 50;

module.exports = { serwer, biezacyMiesiac, BOT_UA };
if (require.main === module) serwer.listen(PORT, HOST, () => {
  console.log(`licznik: nasłuchuje na ${HOST}:${PORT}, plik ${PLIK}, ${stan.month}: ${stan.count}`);
});

for (const sygnal of ['SIGTERM', 'SIGINT']) {
  process.on(sygnal, () => {
    serwer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
