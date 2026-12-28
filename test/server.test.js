import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.js';
const start = async opts => { const s = await createServer(opts); await new Promise(r => s.listen(0, r)); return { url: `http://localhost:${s.address().port}`, stop: () => { s.close(); s.closeAllConnections(); } }; };
test('every public file is saved for offline use', async () => {
  const { url, stop } = await start();
  const ctx = { self: {} }; vm.runInNewContext(await (await fetch(url + '/assets.js')).text(), ctx);
  const listed = [...ctx.self.ASSETS].filter(a => a !== './').map(a => a.slice(1)).sort();
  const files = readdirSync(new URL('../public', import.meta.url), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => '/' + (f.parentPath + '/' + f.name).replaceAll('\\', '/').split('/public/').pop()).filter(f => f !== '/sw.js' && f !== '/index.html').sort();
  assert.deepEqual(listed, files);
  for (const a of listed) assert.equal((await fetch(url + a)).status, 200, a);
  assert.ok(!(await (await fetch(url + '/sw.js')).text()).includes('__BUILD__'));
  stop();
});
test('no file outside public is served', async () => { const { url, stop } = await start(); for (const p of ['/.env', '/..%2fserver.js', '/server.js']) assert.equal((await fetch(url + p)).status, 404); stop(); });
test('stops paid lookups at the daily limit', async () => {
  let paid = 0; const { url, stop } = await start({ key: 'k', dailyLimit: 2, fetch: async u => { if (u.includes('aeroapi')) paid++; /* the rest is not found */ return { ok: false, status: 404 }; } });
  for (let i = 0; i < 4; i++) assert.equal((await fetch(url + '/api/flight?flight=BA117&to=JFK&date=2026-12-24')).status, 404);
  assert.equal(paid, 2); stop();
});
test('starting it twice gives a plain message, not a crash', async () => {
  const other = http.createServer(); await new Promise(r => other.listen(0, r));
  const port = other.address().port, run = spawnSync(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], { env: { ...process.env, PORT: port }, encoding: 'utf8', timeout: 10000 });
  other.close();
  assert.equal(run.status, 1); assert.match(run.stderr, new RegExp(`Port ${port} is already in use`)); assert.doesNotMatch(run.stderr, /at Server/);
});
test('live: finds a flight, lists military, and refuses codes that are not on the list', async () => {
  const ac = { hex: 'ae04d9', flight: 'CNV4888 ', t: 'C17', lat: 33, lon: -97, alt_baro: 20000, gs: 400, track: 58, seen_pos: 1 };
  const { url, stop } = await start({ gap: 0, fetch: async u => ({ ok: true, status: 200, json: async () => ({ ac: u.includes('BAW117') ? [{ ...ac, flight: 'BAW117', t: 'A35K' }] : [ac, { ...ac, hex: 'aaaaaa', alt_baro: 'ground' }, { ...ac, hex: 'bbbbbb', t: 'TWR' }] }) }) });
  const get = async p => { const r = await fetch(url + '/api/live/' + p); return [r.status, await r.json()]; };
  assert.equal((await get('flight?flight=BA117'))[1].aircraft.type, 'A35K');
  assert.equal((await get('aircraft?hex=ae04d9'))[0], 404);
  assert.deepEqual((await get('military'))[1].aircraft.map(a => a.hex), ['ae04d9']);
  assert.equal((await get('aircraft?hex=ae04d9'))[1].aircraft.callsign, 'CNV4888');
  assert.equal((await get('aircraft?hex=a12345'))[0], 404); assert.equal((await get('flight?flight=N123AB'))[0], 400);
  stop();
});
test('one visitor cannot use up everyone\'s searches', async () => {
  const { url, stop } = await start({ gap: 0, behindProxy: true, lookups: { each: 2, all: 3 }, fetch: async () => ({ ok: false, status: 404 }) });
  const ask = async who => (await fetch(url + '/api/flight?flight=XX', { headers: { 'x-forwarded-for': who } })).status;
  const got = [await ask('1.1.1.1'), await ask('1.1.1.1'), await ask('1.1.1.1'), await ask('2.2.2.2'), await ask('3.3.3.3')];
  assert.deepEqual(got.map(s => s === 429), [false, false, true, false, true]); stop();
});
test('strange requests do not stop the server', async () => {
  const net = await import('node:net'), { url, stop } = await start({}), port = new URL(url).port;
  for (const path of ['//', 'http://[', '/%', '*', '/../server.js', '/.env']) await new Promise(done => { const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); s.on('data', d => assert.doesNotMatch(String(d), /FLIGHTAWARE|200 OK/)); s.on('close', done); s.on('error', done); });
  assert.equal((await fetch(url + '/healthz')).status, 200); assert.equal((await fetch(url, { method: 'POST' })).status, 405); stop();
});
test('only the GitHub Pages copy may read live positions from another address', async () => {
  const { url, stop } = await start({ gap: 0, allowOrigin: 'https://me.github.io', fetch: async () => ({ ok: true, json: async () => ({ ac: [] }) }) });
  const allow = async origin => (await fetch(url + '/api/live/military', { headers: { origin } })).headers.get('access-control-allow-origin');
  assert.equal(await allow('https://me.github.io'), 'https://me.github.io'); assert.equal(await allow('https://other.example'), null); stop();
});
test('no file points at the top of the site, because GitHub Pages uses a subfolder', () => {
  for (const f of ['index.html', 'style.css', 'assets.js', 'sw.js', 'app.js', 'scene.js', 'models.js', 'manifest.webmanifest']) { const s = readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'); assert.doesNotMatch(s, /(href="|src="|url\(|from '|import\('|register\('|"src": "|"start_url": ")\//, f); }
});
