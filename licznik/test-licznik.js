// Testy licznika wyświetleń: node --test licznik/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SKRYPT = path.join(__dirname, 'licznik.js');
const PORT = 3198;
const URL = `http://127.0.0.1:${PORT}`;
const ORIGIN = 'https://fudaliautogaz.pl';
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';

test('miesiąc w strefie Europe/Warsaw na granicach (zima i lato)', () => {
  const { biezacyMiesiac } = require('./licznik.js');
  assert.equal(biezacyMiesiac(new Date('2026-12-31T22:59:59Z')), '2026-12'); // 31.12 23:59:59 w Polsce
  assert.equal(biezacyMiesiac(new Date('2026-12-31T23:00:00Z')), '2027-01'); // 1.01 00:00 w Polsce
  assert.equal(biezacyMiesiac(new Date('2026-03-31T21:59:59Z')), '2026-03'); // 31.03 23:59:59 (czas letni)
  assert.equal(biezacyMiesiac(new Date('2026-03-31T22:00:00Z')), '2026-04'); // 1.04 00:00
  assert.equal(biezacyMiesiac(new Date('2026-10-31T22:59:59Z')), '2026-10'); // po zmianie na czas zimowy
  assert.equal(biezacyMiesiac(new Date('2026-10-31T23:00:00Z')), '2026-11');
});

function uruchom(plik) {
  return new Promise((ok, zle) => {
    const p = spawn(process.execPath, [SKRYPT], { env: { ...process.env, LICZNIK_PORT: String(PORT), LICZNIK_PLIK: plik }, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', d => { if (String(d).includes('nasłuchuje')) ok(p); });
    p.on('error', zle);
    setTimeout(() => zle(new Error('licznik nie wystartował')), 5000).unref();
  });
}
const zatrzymaj = p => new Promise(ok => { p.on('exit', ok); p.kill('SIGTERM'); });
const hit = (h = {}) => fetch(`${URL}/licznik/hit`, { method: 'POST', headers: { Origin: ORIGIN, 'User-Agent': UA, 'Sec-Fetch-Site': 'same-origin', ...h } });

test('usługa: zliczanie, ochrona, zerowanie w nowym miesiącu', async () => {
  const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'fudali-licznik-'));
  const plik = path.join(katalog, 'licznik.json');
  const { biezacyMiesiac } = require('./licznik.js');
  const teraz = biezacyMiesiac();
  let p = await uruchom(plik);
  try {
    let r = await fetch(`${URL}/licznik`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { month: teraz, count: 0 });

    r = await hit();
    assert.deepEqual(await r.json(), { month: teraz, count: 1 });
    assert.equal(r.headers.get('set-cookie'), null, 'bez ciasteczek');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('access-control-allow-origin'), null, 'bez CORS');

    assert.equal((await hit({ Origin: 'https://zla-strona.example' })).status, 403);
    assert.equal((await hit({ 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await (await hit({ 'User-Agent': 'curl/8.5' })).json()).count, 1, 'automat nie jest liczony');
    assert.equal((await (await hit({ 'User-Agent': '' })).json()).count, 1, 'brak User-Agenta nie jest liczony');
    assert.equal((await fetch(`${URL}/licznik/hit`, { method: 'PUT' })).status, 405);
    assert.equal((await fetch(`${URL}/licznik`, { method: 'POST' })).status, 405);
    assert.equal((await fetch(`${URL}/licznik/hit`, { method: 'POST', headers: { Origin: ORIGIN, 'User-Agent': UA }, body: 'x'.repeat(2000) })).status, 413);
    assert.equal((await fetch(`${URL}/inne`)).status, 404);

    // limit 20 zliczeń na IP na godzinę (już jest 1)
    for (let i = 0; i < 25; i++) await hit();
    assert.equal((await (await fetch(`${URL}/licznik`)).json()).count, 20);

    // na dysku tylko miesiąc i liczba, bez IP i User-Agentów
    assert.deepEqual(JSON.parse(fs.readFileSync(plik, 'utf8')), { month: teraz, count: 20 });

    // zmiana miesiąca: stary wpis z poprzedniego miesiąca -> odczyt zwraca 0, kolejne wejście 1
    await zatrzymaj(p);
    fs.writeFileSync(plik, JSON.stringify({ month: '2026-01', count: 57 }));
    p = await uruchom(plik);
    assert.deepEqual(await (await fetch(`${URL}/licznik`)).json(), { month: teraz, count: 0 });
    assert.deepEqual(await (await hit()).json(), { month: teraz, count: 1 });

    // uszkodzony plik: kopia do wglądu i start od 0
    await zatrzymaj(p);
    fs.writeFileSync(plik, '{nie json');
    p = await uruchom(plik);
    assert.equal((await (await fetch(`${URL}/licznik`)).json()).count, 0);
    assert.ok(fs.existsSync(`${plik}.uszkodzony`));
  } finally {
    await zatrzymaj(p);
    fs.rmSync(katalog, { recursive: true, force: true });
  }
});
