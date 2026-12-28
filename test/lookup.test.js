import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookup, cleanFlight, airportIndex } from '../public/lookup.js';
const airports = airportIndex(JSON.parse(readFileSync(new URL('../public/data/airports.json', import.meta.url))));
const airlines = JSON.parse(readFileSync(new URL('../public/data/airlines.json', import.meta.url)));
const now = Date.parse('2026-12-23T12:00:00Z'), q = { flight: 'ba 0117', to: 'JFK', date: '2026-12-24' };
const fake = routes => { const calls = []; const fetch = async url => { calls.push(url); const k = Object.keys(routes).find(k => url.includes(k)); const v = k ? routes[k] : 404; return typeof v === 'number' ? { ok: false, status: v } : { ok: true, status: 200, json: async () => v }; }; return { airlines, fetch, calls }; };
const db = { response: { flightroute: { airline: { name: 'British Airways' }, origin: { iata_code: 'LHR' }, destination: { iata_code: 'JFK' } } } };
const fa = { flights: [{ fa_flight_id: 'X-1', origin: { code_iata: 'LHR', timezone: 'Europe/London' }, destination: { code_iata: 'JFK' }, scheduled_out: '2026-12-24T08:20:00Z', scheduled_off: '2026-12-24T08:40:00Z', scheduled_on: '2026-12-24T16:00:00Z', filed_ete: 25800, filed_altitude: 380 }] };
test('cleans flight numbers', () => { assert.equal(cleanFlight('ba 0117').id, 'BA117'); assert.equal(cleanFlight('U2 8001').id, 'U28001'); assert.throws(() => cleanFlight('hello')); });
test('free source gives the shortest path', async () => { const r = await lookup(q, { ...fake({ '/callsign/BA117': db }), airports, airlines, now }); assert.equal(r.source, 'adsbdb'); assert.equal(r.planned, false); assert.equal(r.from.iata, 'LHR'); });
test('FlightAware gives waypoints and times', async () => {
  const f = fake({ '/route': { fixes: [{ latitude: 53, longitude: -10 }, { latitude: null, longitude: null }, { latitude: 52, longitude: -40 }] }, '/flights/BA117': fa });
  const r = await lookup(q, { ...f, key: 'k', airports, airlines, now });
  assert.equal(r.planned, true); assert.equal(r.points.length, 4); assert.equal(r.minutes, 430); assert.equal(r.cruiseFt, 38000); assert.equal(r.departs, '2026-12-24T08:40:00Z');
});
test('a nonsense waypoint is not drawn', async () => { const r = await lookup(q, { ...fake({ '/route': { fixes: [{ latitude: -50, longitude: 100 }, { latitude: 52, longitude: -40 }] }, '/flights/BA117': fa }), key: 'k', airports, airlines, now }); assert.equal(r.planned, false); });
test('falls back when FlightAware refuses', async () => { const r = await lookup(q, { ...fake({ aeroapi: 401, '/callsign/BA117': db }), key: 'k', airports, airlines, now }); assert.equal(r.source, 'adsbdb'); });
test('adsb.lol picks the leg that ends at your destination', async () => {
  const r = await lookup({ ...q, to: 'SYD' }, { ...fake({ '/routes/BA/BAW117.json': { airport_codes: 'EGLL-WSSS-YSSY' } }), airports, airlines, now });
  assert.equal(r.from.iata, 'SIN'); assert.equal(r.source, 'adsb.lol');
});
test('says where the flight really goes', () => assert.rejects(lookup({ ...q, to: 'LAX' }, { ...fake({ '/callsign/BA117': db }), airports, airlines, now }), e => e.code === 'wrong-destination' && e.to === 'JFK'));
test('separates not found from unreachable', async () => {
  await assert.rejects(lookup(q, { ...fake({}), airports, airlines, now }), { code: 'not-found' });
  await assert.rejects(lookup(q, { fetch: async () => { throw new Error('down'); }, airports, airlines, now }), { code: 'unreachable' });
});
test('adsb.lol still works when adsbdb is completely down', async () => {
  const f = fake({ '/routes/BA/BAW117.json': { airport_codes: 'EGLL-KJFK' } });
  const r = await lookup(q, { fetch: async url => { if (url.includes('adsbdb')) throw new Error('down'); return f.fetch(url); }, airports, airlines, now });
  assert.equal(r.source, 'adsb.lol'); assert.equal(r.from.iata, 'LHR');
});
test('a slow source does not hold up a fast one', async () => {
  const f = fake({ '/routes/BA/BAW117.json': { airport_codes: 'EGLL-KJFK' } }), t = Date.now();
  await lookup(q, { fetch: async url => { if (url.includes('adsbdb')) await new Promise(r => setTimeout(r, 1500)); return f.fetch(url); }, airports, airlines, now });
  assert.ok(Date.now() - t < 1000);
});
test('tries again after one dropped connection', async () => {
  const f = fake({ '/callsign/BA117': db }), seen = new Set();
  const r = await lookup(q, { fetch: async url => { if (!seen.has(url)) { seen.add(url); throw new Error('dropped'); } return f.fetch(url); }, airports, airlines, now });
  assert.equal(r.from.iata, 'LHR');
});
test('works from the flight number alone', async () => { const r = await lookup({ ...q, to: '' }, { ...fake({ '/callsign/BA117': db }), airports, airlines, now }); assert.equal(r.to.iata, 'JFK'); });
test('asks where you get off when a flight makes stops', () => assert.rejects(lookup({ ...q, to: '' }, { ...fake({ '/routes/BA/BAW117.json': { airport_codes: 'EGLL-WSSS-YSSY' } }), airports, airlines, now }), { code: 'many-stops' }));
test('prefers the route that fits where the plane is', async () => { const env = { ...fake({ '/callsign/BA117': db, '/routes/BA/BAW117.json': { airport_codes: 'WSSS-YSSY' } }), airports, airlines, now }; const r = await lookup({ ...q, to: '' }, { ...env, seen: Promise.resolve({ pos: [125, -12] }) }); assert.equal(r.to.iata, 'SYD'); const odd = await lookup({ ...q, to: '' }, { ...env, seen: Promise.resolve({ pos: [-70, -50] }) }); assert.ok(odd.doubtful); });
test('asks when partner airlines use the same number', () => { assert.equal(airlines.QF[0][0], 'QFA'); return assert.rejects(lookup({ ...q, flight: 'QF1', to: '' }, { ...fake({ '/QFA1.json': { airport_codes: 'YSSY-WSSS-EGLL' }, [`/${airlines.QF[1][0]}1.json`]: { airport_codes: 'YSTW-YSSY' } }), airports, airlines, now }), e => e.code === 'many-stops' && /Tamworth/.test(e.message) && /London/.test(e.message)); });
