import test from 'node:test';
import assert from 'node:assert/strict';
import { createLive } from '../lib/live.js';
const ac = { hex: 'abc123', flight: 'BAW117', t: 'A35K', lat: 50, lon: -20, alt_baro: 38000, gs: 480, track: 280, seen_pos: 0 }, ok = list => ({ ok: true, json: async () => ({ ac: list }) }), BA = { airline: 'BA', number: '117' };
test('many people watching one flight cost one request', async () => { let n = 0; const l = createLive({ gap: 0, fetch: async () => { n++; return ok([ac]); } }); const r = await Promise.all(Array.from({ length: 20 }, () => l.flight(BA))); assert.equal(n, 1); assert.equal(r[19].kmh, 889); });
test('uses the second feed when the first refuses', async () => { const l = createLive({ gap: 0, fetch: async u => (u.includes('adsb.lol') ? { ok: false, status: 429 } : ok([ac])) }); assert.equal((await l.flight(BA)).type, 'A35K'); });
test('keeps the last answer if the feeds go down', async () => { let t = 1e12, up = true; const l = createLive({ gap: 0, now: () => t, fetch: async () => { if (!up) throw new Error('down'); return ok([ac]); } }); await l.flight(BA); up = false; t += 20000; await assert.rejects(l.flight(BA)); assert.equal((await l.flight(BA)).type, 'A35K'); });
test('spaces requests out', async () => { const at = []; const l = createLive({ gap: 60, fetch: async () => { at.push(Date.now()); return ok([]); } }); await Promise.all([l.flight({ airline: 'BAW', number: '1' }), l.flight({ airline: 'BAW', number: '2' })]); assert.ok(at[1] - at[0] >= 55); });
