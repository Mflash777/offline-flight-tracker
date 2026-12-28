import { buildPath, distance, project } from './geo.js';

export class LookupError extends Error {
  constructor(code, message, extra) { super(message); Object.assign(this, { code, ...extra }); }
}

export function cleanFlight(s) {
  const text = String(s ?? '').toUpperCase().replace(/[\s-]/g, '');
  const m = text.match(/^([A-Z]{3})0*(\d{1,4}[A-Z]{0,2})$/) ?? text.match(/^([A-Z][A-Z0-9]|[0-9][A-Z])0*(\d{1,4}[A-Z]?)$/);
  if (!m) throw new LookupError('bad-flight', 'Enter a flight number like BA117.');
  return { airline: m[1], number: m[2], id: m[1] + m[2] };
}

export function airportIndex(rows) {
  const map = new Map();
  for (const [iata, icao, name, city, country, lon, lat] of rows) {
    const a = { iata, icao, name, city: city || name, country, pos: [lon, lat] };
    map.set(iata, a);
    if (icao && !map.has(icao)) map.set(icao, a);
  }
  return map;
}

const DAY = 864e5;
const localDate = (iso, tz) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', dateStyle: 'short' }).format(new Date(iso)); } catch { return iso.slice(0, 10); } };

// Connections to the free services sometimes hang, so give up early and try once more.
async function getJson(fetch, url, headers) {
  const get = () => fetch(url, { headers, signal: AbortSignal.timeout(6000) });
  const res = await get().catch(get);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Uses planned waypoints only if they make a believable route.
function waypoints(fixes, from, to) {
  const mid = fixes.filter(f => f.latitude != null && f.longitude != null).map(f => [f.longitude, f.latitude])
    .filter(p => distance(p, from.pos) > 15 && distance(p, to.pos) > 15);
  const points = [from.pos, ...mid, to.pos];
  return mid.length >= 2 && buildPath(points).km < distance(from.pos, to.pos) * 1.5 + 200 ? points : null;
}

async function flightAware({ flight, to, date }, { fetch, key, airports, now }) {
  const base = 'https://aeroapi.flightaware.com/aeroapi', headers = { 'x-apikey': key };
  const day = Date.parse(date), iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const covered = day > now - 9 * DAY && day < now + 2 * DAY;
  const range = covered ? `&start=${iso(day - DAY / 2)}&end=${iso(Math.min(day + 1.6 * DAY, now + 2 * DAY - 60000))}` : '';
  const data = await getJson(fetch, `${base}/flights/${flight.id}?ident_type=designator&max_pages=1${range}`, headers);
  const legs = (data?.flights ?? []).map(f => ({ f, from: airports.get(f.origin?.code_iata) ?? airports.get(f.origin?.code_icao), to: airports.get(f.destination?.code_iata) ?? airports.get(f.destination?.code_icao) }))
    .filter(l => l.from && l.to && !l.f.cancelled);
  const right = to ? legs.filter(l => l.to.iata === to) : legs;
  const onDay = right.find(l => { const s = l.f.scheduled_out ?? l.f.scheduled_off; return s && localDate(s, l.f.origin.timezone) === date; });
  const leg = onDay ?? right[0];
  if (!leg) return legs.length ? { other: legs[0] } : null;
  const { f } = leg;
  let points = null;
  try { points = waypoints((await getJson(fetch, `${base}/flights/${encodeURIComponent(f.fa_flight_id)}/route`, headers))?.fixes ?? [], leg.from, leg.to); } catch { /* the times are still useful */ }
  const off = f.estimated_off ?? f.scheduled_off, on = f.estimated_on ?? f.scheduled_on;
  const minutes = f.filed_ete ? f.filed_ete / 60 : off && on ? (Date.parse(on) - Date.parse(off)) / 60000 : null;
  return { from: leg.from, to: leg.to, points, minutes: minutes > 10 ? Math.round(minutes) : null, departs: onDay ? off ?? null : null, cruiseFt: f.filed_altitude ? f.filed_altitude * 100 : null, aircraft: f.aircraft_type ?? null };
}

function pickLeg(stops, to) {
  if (stops.length < 2 || stops.some(s => !s)) return null;
  if (!to) return stops.length === 2 ? { from: stops[0], to: stops[1] } : { many: stops };
  const i = stops.findIndex((s, n) => n > 0 && s.iata === to);
  return i > 0 ? { from: stops[i - 1], to: stops[i] } : { other: { from: stops[0], to: stops.at(-1) } };
}

async function adsbdb({ flight, to }, { fetch, airports }) {
  const r = (await getJson(fetch, `https://api.adsbdb.com/v0/callsign/${flight.id}`))?.response?.flightroute;
  if (!r) return null;
  const leg = pickLeg([r.origin, r.midpoint, r.destination].filter(Boolean).map(a => airports.get(a.iata_code) ?? airports.get(a.icao_code)), to);
  return leg && { ...leg, airline: r.airline?.name };
}

async function adsbLol({ flight, to }, { fetch, airports, airlines }) {
  const found = flight.airline.length === 3 ? [[flight.airline, null]] : (airlines[flight.airline] ?? []).slice(0, 5);
  const legs = await Promise.all(found.map(async ([icao, airline]) => {
    const r = await getJson(fetch, `https://vrs-standing-data.adsb.lol/routes/${icao.slice(0, 2)}/${icao}${flight.number}.json`);
    const leg = r && pickLeg(r.airport_codes.split('-').map(x => airports.get(x)), to);
    return leg && { ...leg, airline };
  }));
  // Partner airlines can share a code and reuse numbers. With no destination to go by, ask instead of guessing.
  const say = l => (l.many ?? [l.from, l.to]).map(a => a.city).join(' to '), different = to ? [] : [...new Set(legs.filter(Boolean).map(say))];
  if (different.length > 1) return { several: different };
  return legs.find(l => l?.from) ?? legs.find(Boolean) ?? null;
}

export async function lookup({ flight, to, date }, env) {
  const q = { flight: cleanFlight(flight), to: String(to ?? '').trim().toUpperCase() || null, date };
  if (q.to && !env.airports.has(q.to)) throw new LookupError('bad-airport', 'Pick your destination airport from the list.');
  if (!/^\d{4}-\d\d-\d\d$/.test(date ?? '') || Number.isNaN(Date.parse(date))) throw new LookupError('bad-date', 'Enter the date you fly.');
  if (q.to) q.to = env.airports.get(q.to).iata;
  let other = null, many = null, several = null, odd = null, failed = 0, asked = 0;
  const ask = async (name, find) => {
    asked++;
    let r;
    try { r = await find(q, env); } catch (e) { failed++; console.warn(`${name}: ${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ''}`); }
    if (r?.other) other ??= r.other;
    if (r?.many) many ??= r.many;
    if (r?.several) several ??= r.several;
    if (!r?.from) throw new Error('no match');
    const plan = {
      flight: q.flight.id, date, from: r.from, to: r.to, airline: r.airline ?? null, aircraft: r.aircraft ?? null,
      points: r.points ?? [r.from.pos, r.to.pos], planned: !!r.points, minutes: r.minutes ?? null, departs: r.departs ?? null, cruiseFt: r.cruiseFt ?? null, source: name,
    };
    // Free route lists can be out of date. If the plane is in the air somewhere else, prefer a source that fits.
    const a = await env.seen;
    if (a && project(buildPath(plan.points), a.pos).off > 800) { odd ??= plan; throw new Error('does not fit'); }
    return plan;
  };
  // FlightAware goes first because it has times. The free sources run together and the first match wins.
  if (env.key) { try { return await ask('FlightAware', flightAware); } catch { /* use the free sources */ } }
  try { return await Promise.any([ask('adsbdb', adsbdb), ask('adsb.lol', adsbLol)]); } catch { /* none matched */ }
  if (odd) return { ...odd, doubtful: true };
  if (several) throw new LookupError('many-stops', `More than one airline uses ${q.flight.id}: ${several.join('; ')}. Enter where you are going.`);
  if (many) throw new LookupError('many-stops', `${q.flight.id} makes stops: ${many.map(a => a.city).join(', ')}. Enter where you get off.`);
  if (other) throw new LookupError('wrong-destination', `${q.flight.id} is listed as ${other.from.city} to ${other.to.city}, not ${env.airports.get(q.to).city}.`, { from: other.from.iata, to: other.to.iata });
  if (failed === asked) throw new LookupError('unreachable', 'Could not reach the flight data services. The internet may have dropped for a moment, so try again, or enter the airports yourself.');
  throw new LookupError('not-found', `No route found for ${q.flight.id}.`);
}
