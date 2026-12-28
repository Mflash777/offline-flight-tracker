import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { lookup, airportIndex, cleanFlight, LookupError } from './public/lookup.js';
import { createLive } from './lib/live.js';
import { createLimit } from './lib/limit.js';

const root = path.dirname(fileURLToPath(import.meta.url)), pub = path.join(root, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

async function loadFiles() {
  const files = new Map(), hash = createHash('sha256');
  const names = (await readdir(pub, { recursive: true, withFileTypes: true })).filter(d => d.isFile()).map(d => path.relative(pub, path.join(d.parentPath, d.name)).replaceAll('\\', '/')).sort();
  for (const n of names) { const body = await readFile(path.join(pub, n)); hash.update(n).update(body); files.set('/' + n, body); }
  // A new build name makes phones fetch the new version whenever any file changes.
  files.set('/sw.js', Buffer.from(files.get('/sw.js').toString().replace('__BUILD__', hash.digest('hex').slice(0, 12))));
  const served = new Map();
  for (const [n, body] of files) { const type = types[path.extname(n)] ?? 'application/octet-stream'; served.set(n, { type, body, gz: /text|json/.test(type) ? gzipSync(body) : null }); }
  served.set('/', served.get('/index.html'));
  return served;
}

export async function createServer({ fetch = globalThis.fetch, key = '', dailyLimit = 20, now = Date.now, gap, behindProxy = false, allowOrigin = '', lookups = { each: 15, all: 120 }, polls = { each: 60, all: 1200 } } = {}) {
  const files = await loadFiles();
  const airports = airportIndex(JSON.parse(readFileSync(path.join(pub, 'data/airports.json'), 'utf8')));
  const airlines = JSON.parse(readFileSync(path.join(pub, 'data/airlines.json'), 'utf8'));
  const live = createLive({ fetch, now, gap });
  const mayLookUp = createLimit({ ...lookups, now }), mayPoll = createLimit({ ...polls, now });
  let day = '', used = 0;
  const json = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  const secure = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN' };
  return http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(secure)) res.setHeader(k, v);
    const url = req.url.startsWith('/') && URL.canParse('http://x' + req.url) ? new URL('http://x' + req.url) : null;
    if (!url) return res.writeHead(400, { 'content-type': 'text/plain' }).end('Bad address');
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { allow: 'GET, HEAD' }).end();
    // Lets the copy of the app on GitHub Pages read live positions from here.
    if (allowOrigin && req.headers.origin === allowOrigin) { res.setHeader('access-control-allow-origin', allowOrigin); res.setHeader('vary', 'origin'); }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/')) {
      // Only a web host's own proxy can be trusted to say who the visitor is.
      const who = (behindProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;
      if (!(url.pathname === '/api/flight' ? mayLookUp : mayPoll)(who)) { res.setHeader('retry-after', '60'); return json(res, 429, { code: 'busy', message: 'Too many searches at once. Wait a minute and try again.' }); }
    }
    if (url.pathname.startsWith('/api/live/')) {
      const what = url.pathname.slice(10), hex = url.searchParams.get('hex') ?? '';
      try {
        if (what === 'military') return json(res, 200, { aircraft: await live.military() });
        if (what === 'flight') return json(res, 200, { aircraft: await live.flight(cleanFlight(url.searchParams.get('flight'))) });
        if (what === 'aircraft' && /^[0-9a-f]{6}$/.test(hex)) { const a = await live.aircraft(hex); if (a !== undefined) return json(res, 200, { aircraft: a }); }
        return json(res, 404, { code: 'not-found', message: 'That aircraft is not on the list.' });
      } catch (e) {
        if (e instanceof LookupError) return json(res, 400, { code: e.code, message: e.message });
        console.warn(`live: ${e.message}`); return json(res, 502, { code: 'unreachable', message: 'Live positions are not available right now.' });
      }
    }
    if (url.pathname === '/api/flight') {
      const today = new Date(now()).toISOString().slice(0, 10);
      if (today !== day) { day = today; used = 0; }
      const useKey = key && used < dailyLimit;
      if (useKey) used++;
      try {
        const seen = async () => Promise.race([live.flight(cleanFlight(url.searchParams.get('flight'))).catch(() => null), new Promise(r => setTimeout(r, 4000, null))]);
        const now_ = seen(); now_.catch(() => {});
        let plan;
        try { plan = await lookup(Object.fromEntries(url.searchParams), { seen: now_, fetch, key: useKey ? key : '', airports, airlines, now: now() }); } catch (e) {
          // No known route, but it may be in the air: then it can still be followed live.
          const a = e.code === 'not-found' ? await now_ : null; if (!a || a.ground) throw e;
          return json(res, 200, { liveOnly: a });
        }
        plan.live = await now_; if (!plan.doubtful) plan.aircraft ??= plan.live?.type ?? null;
        json(res, 200, plan);
      } catch (e) {
        if (!(e instanceof LookupError)) { console.error(e); return json(res, 500, { code: 'server', message: 'Something went wrong while looking up the flight.' }); }
        const { code, message, from, to } = e;
        json(res, code.startsWith('bad') ? 400 : code === 'unreachable' ? 502 : 404, { code, message, from, to });
      }
      return;
    }
    const f = files.get(url.pathname);
    if (!f) return res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-cache', vary: 'accept-encoding', ...(gz && { 'content-encoding': 'gzip' }) }).end(gz ? f.gz : f.body);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(path.join(root, '.env')); } catch { /* .env is optional */ }
  const port = process.env.PORT || 8780, key = process.env.FLIGHTAWARE_KEY || '';
  const server = await createServer({ key, behindProxy: !!process.env.RENDER, allowOrigin: process.env.ALLOW_ORIGIN || '', dailyLimit: Number(process.env.FLIGHTAWARE_DAILY_LIMIT || 20) });
  server.on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. The app may already be running: open http://localhost:${port}` : e);
    process.exitCode = 1;
  });
  server.listen(port, () => console.log(`Flight tracker on http://localhost:${port} (FlightAware ${key ? 'on' : 'off'})`));
}
