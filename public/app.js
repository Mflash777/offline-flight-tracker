import { buildPath, distance, project, ahead } from './geo.js';
import { newTrip, takeOff, applyFix, positionAt, typicalMinutes, isThisFlight } from './estimate.js';
import { createMap } from './map.js';
import { outsideC } from './sky.js';
import { lookup, airportIndex, cleanFlight } from './lookup.js';
import { TYPES, planeFor } from './planes.js';

const $ = id => document.getElementById(id), { d3 } = globalThis;
const getJson = f => fetch(`./data/${f}.json`).then(r => r.json());
const imperial = /-(US|GB|LR|MM)$/.test(navigator.language) || navigator.language === 'en';
const far = km => `${Math.round(imperial ? km / 1.609344 : km).toLocaleString()} ${imperial ? 'mi' : 'km'}`;
const span = m => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const clock = (ms, timeZone) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone });
const dayIn = (ms, timeZone) => new Date(ms).toLocaleDateString('en-CA', { timeZone });
const isoDay = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const [land, landLow, lakes, borders, places, cities, airportRows, airlines] = await Promise.all(['land', 'land-low', 'lakes', 'borders', 'places', 'cities', 'airports', 'airlines'].map(getJson));
const airports = airportRows.map(([iata, icao, name, city, country, lon, lat, zone]) => ({ iata, icao, name, city: city || name, country, zone, pos: [lon, lat], text: `${city} ${name}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() }));

const zoneOf = a => airports.find(x => x.iata === a.iata)?.zone;
let following = false, mapMode = false, showAll = false, screen = '', draft = null, current = null, path = null, gps = { state: 'off' }, watch = null, wake = null;
const map = createMap($('map'), { land, landLow, lakes, borders, cities }, { onMove() { setFollow(false); }, onPick(a) { openFree(a, true); } });
// The 3D view needs WebGL and a little time to load; the map covers for it if either is missing.
let view = null;
try { view = (await import('./scene.js')).createScene($('view'), land, $('ahead'), { onMood(m) { document.body.dataset.sky = m; } }); } catch (e) { console.warn('No 3D view:', e.message); $('mode').hidden = true; }
function showMode() {
  const flat = !view || screen === 'check' || screen === 'mil' || (screen === 'fly' && mapMode);
  $('map').hidden = !flat; $('view').hidden = flat; view?.run(!flat && !document.hidden);
  $('headline').hidden = flat; $('mapbtns').hidden = !(flat && screen === 'fly');
  $('mode').setAttribute('aria-label', mapMode ? 'Show the view from the plane' : 'Show the map'); $('mode').setAttribute('aria-pressed', mapMode);
}
function setFollow(on) { following = on; $('follow').setAttribute('aria-pressed', on); }

// Saved flights
const load = () => { try { return JSON.parse(localStorage.flights ?? '[]'); } catch { return []; } };
const store = list => { localStorage.flights = JSON.stringify(list); };
const saveCurrent = () => store(load().map(f => (f.id === current.id ? current : f)));

function show(id) {
  screen = id;
  for (const s of ['find', 'check', 'mil', 'fly']) $(s).hidden = s !== id;
  $(id).scrollTop = 0;
  showMode(); cover();
}
const cover = () => { const px = innerWidth < 800 ? ($(screen === 'fly' ? 'deck' : screen)?.offsetHeight ?? 0) - (screen === 'fly' ? $('gps-note').offsetHeight : 0) : 0; map.setCover(px); view?.setCover(px); };
const watchSize = new ResizeObserver(cover); for (const s of ['find', 'check', 'mil', 'deck']) watchSize.observe($(s)); addEventListener('resize', cover);

// Airport boxes
function airportBox(input, list) {
  let picked = null, hits = [], at = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', false); };
  const pick = a => { picked = a; input.value = a ? `${a.city} (${a.iata})` : ''; close(); };
  const find = () => {
    const q = input.value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (q.length < 2) return [];
    const score = a => (a.iata.toLowerCase() === q || a.icao.toLowerCase() === q ? 0 : a.text.startsWith(q) ? 1 : a.text.includes(' ' + q) ? 2 : 9);
    return airports.map(a => [score(a), a]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 5).map(x => x[1]);
  };
  const paint = () => {
    list.replaceChildren(...hits.map((a, i) => { const li = document.createElement('li'); li.role = 'option'; li.setAttribute('aria-selected', i === at); li.textContent = `${a.city} (${a.iata}), ${a.name}`; li.addEventListener('pointerdown', e => e.preventDefault()); li.addEventListener('click', e => { e.preventDefault(); pick(a); }); return li; }));
    list.hidden = !hits.length; input.setAttribute('aria-expanded', !!hits.length);
  };
  input.addEventListener('input', () => { picked = null; at = 0; hits = find(); paint(); });
  input.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; paint(); e.preventDefault(); }
    if (e.key === 'Enter') { pick(hits[at]); e.preventDefault(); }
    if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => { if (!picked && input.value.trim()) { hits = find(); if (hits[0]) pick(hits[0]); } close(); });
  return { get value() { return picked ?? find()[0] ?? null; }, set: pick };
}
const toBox = airportBox($('to'), $('to-list')), fromBox = airportBox($('from'), $('from-list'));

// Find a flight
// A free web host sleeps when nobody uses it, and answers with a waiting page while it wakes. This waits it out.
async function ask(url, onWait) {
  for (let i = 0; ; i++) {
    const res = await fetch(url), isJson = res.headers.get('content-type')?.includes('json');
    if (isJson) return [res, await res.json()];
    if (i >= 15) throw new Error('The server did not wake up.');
    onWait(); await new Promise(r => setTimeout(r, 5000));
  }
}
// '' is this same address, null means no server. On GitHub Pages the app looks routes up itself and uses the server only for live positions.
const server = self.FLIGHT_SERVER, routes = airportIndex(airportRows);
if (server != null) fetch(server + '/healthz').catch(() => {});
$('see-mil').hidden = server == null;
async function findFlight(query, onWait) {
  if (server === '') { const [res, body] = await ask('/api/flight?' + new URLSearchParams(query), onWait); return [res.ok, body]; }
  const seen = (async () => {
    if (server == null) return null;
    try { cleanFlight(query.flight); const r = await fetch(`${server}/api/live/flight?${new URLSearchParams({ flight: query.flight })}`, { signal: AbortSignal.timeout(5000) }); return r.ok ? (await r.json()).aircraft : null; } catch { return null; }
  })();
  try {
    const plan = await lookup(query, { fetch: (...a) => fetch(...a), key: '', airports: routes, airlines, now: Date.now(), seen });
    plan.live = await seen; if (!plan.doubtful) plan.aircraft ??= plan.live?.type ?? null;
    return [true, plan];
  } catch (e) {
    if (!e.code) throw e;
    const a = e.code === 'not-found' ? await seen : null;
    return a && !a.ground ? [true, { liveOnly: a }] : [false, e];
  }
}
function problem(id, text) { $(id).hidden = !text; $(id).textContent = text ?? ''; }
function byHand(on) { $('manual').hidden = !on; $('by-hand').textContent = on ? 'Look up the flight number instead' : 'Enter the airports myself'; $('search').textContent = on ? 'Use these airports' : 'Find flight'; }
$('by-hand').addEventListener('click', () => { problem('problem'); byHand($('manual').hidden); });

$('form').addEventListener('submit', async e => {
  e.preventDefault(); problem('problem');
  const to = toBox.value, from = fromBox.value, date = $('date').value, flight = $('flight').value.trim();
  if (!to && $('to').value.trim()) return problem('problem', 'Pick your destination airport from the list, or leave it empty.');
  if (!$('manual').hidden) {
    if (!to) return problem('problem', 'Pick your destination airport from the list.');
    if (!from) return problem('problem', 'Pick the airport you leave from.');
    if (from.iata === to.iata) return problem('problem', 'The two airports are the same.');
    return review({ flight: flight.toUpperCase().replace(/\s/g, '') || `${from.iata} to ${to.iata}`, date, from, to, points: [from.pos, to.pos], planned: false, minutes: null, source: 'you' });
  }
  $('search').disabled = true; $('search').textContent = 'Finding flight';
  try {
    const [ok, body] = await findFlight({ flight, to: to?.iata ?? '', date }, () => { $('search').textContent = 'Waking the server, up to a minute'; });
    if (ok) return body.liveOnly ? openFree(body.liveOnly, false) : review(body);
    if (body.code === 'unreachable' || body.code === 'many-stops' || body.code === 'busy' || body.code === 'server') problem('problem', body.message);
    else if (!body.code?.startsWith('bad')) {
      byHand(true);
      if (body.from) fromBox.set(airports.find(a => a.iata === body.from));
      problem('problem', `${body.message} Check the airports below, then use them.`);
    } else problem('problem', body.message);
  } catch { problem('problem', 'Could not look up the flight. Check your internet and try again, or enter the airports yourself.'); }
  finally { $('search').disabled = false; byHand(!$('manual').hidden); }
});

// Check and download
function review(plan) {
  const slim = ({ iata, city, name, pos }) => ({ iata, city, name, pos });
  const km = buildPath(plan.points).km;
  draft = { ...plan, from: slim(plan.from), to: slim(plan.to), id: `${plan.flight}-${plan.date}-${plan.from.iata}-${plan.to.iata}`, minutes: plan.minutes ?? typicalMinutes(km), trip: newTrip() }; delete draft.live;
  $('check-title').textContent = `${draft.from.city} to ${draft.to.city}`;
  const line = plan.planned ? `Planned route with ${plan.points.length - 2} waypoints, from ${plan.source}.` : `Shortest path between the airports${plan.source === 'you' ? '' : `, which came from ${plan.source}`}. The real route may curve differently.`;
  $('check-info').textContent = `${draft.flight}, ${far(km)}. ${line}${draft.aircraft ? ` Usual plane: ${planeFor(draft.aircraft).name}.` : ''}`;
  if (plan.doubtful) $('check-info').textContent = `${draft.flight}, ${far(km)}. This route may be out of date: the plane using this number right now is somewhere else. Check it against your ticket.`;
  seenNow = plan.live && !plan.live.ground ? plan.live : null;
  $('watch-live').hidden = !seenNow; $('download').className = seenNow ? 'quiet' : 'main';
  $('hours').value = Math.floor(draft.minutes / 60); $('mins').value = draft.minutes % 60;
  $('check-time').textContent = plan.minutes ? `From ${plan.source}.${plan.departs ? ` Takeoff is expected at ${clock(Date.parse(plan.departs))} by your phone's clock.` : ''}` : 'This is a typical time for the distance. If your ticket gives a time, enter about 30 minutes less to leave out taxiing.';
  problem('check-problem'); $('download').disabled = false; $('download').textContent = 'Download for offline';
  map.setFlight(draft); show('check'); map.showRoute();
}
$('check-back').addEventListener('click', home);
let seenNow = null;
// Watching live needs nothing saved. The plane in the air now may be another day's flight, so it is kept apart from your trips.
$('watch-live').addEventListener('click', () => {
  const a = seenNow; if (draft.doubtful) return openFree(a, false);
  const f = { ...draft, id: 'live', live: true, aircraft: a.type ?? draft.aircraft, seen: a };
  f.trip = applyFix(f, buildPath(f.points), newTrip(), fixFrom(a)); begin(f);
});

// Checks the real saved copy, so "works offline" is never just a guess.
async function savedOffline() {
  if (!('serviceWorker' in navigator)) throw new Error('This needs a secure (https) address to work offline.');
  const slow = new Promise((_, no) => setTimeout(() => no(new Error('The map did not finish downloading. Check your connection and try again.')), 60000));
  await Promise.race([navigator.serviceWorker.ready, slow]);
  for (const a of self.ASSETS) if (!await caches.match(a)) throw new Error('Part of the map is missing. Reload the page while online and try again.');
  await navigator.storage?.persist?.();
}
$('download').addEventListener('click', async () => {
  const minutes = Number($('hours').value) * 60 + Number($('mins').value);
  if (!(minutes >= 15 && minutes <= 1300)) return problem('check-problem', 'Enter a time in the air between 15 minutes and 21 hours.');
  problem('check-problem'); $('download').disabled = true; $('download').textContent = 'Downloading';
  try {
    await savedOffline();
    draft.minutes = Math.round(minutes);
    store([draft, ...load().filter(f => f.id !== draft.id)]);
    open(draft.id, true);
  } catch (e) { problem('check-problem', e.message); $('download').disabled = false; $('download').textContent = 'Download for offline'; }
});

// Watch the flight
function open(id, fresh) {
  const f = load().find(x => x.id === id); f ? begin(f, fresh) : home();
}
function begin(f, fresh) {
  current = f; $('fly').classList.remove('free'); $('whole').textContent = 'Whole route';
  path = buildPath(current.points);
  $('end-from').textContent = current.from.iata; $('end-to').textContent = current.to.iata;
  $('gps-note').hidden = true; $('status').setAttribute('aria-expanded', false); mapMode = false; isNew = fresh;
  map.setFlight(current); setFollow(false); show('fly'); tick(); map.showRoute(); if (!current.live) startGps(); startLive(); stayAwake();
}

// Live positions, whenever there is internet
const fixFrom = a => ({ pos: a.pos, at: a.at, accuracy: 100, speed: a.kmh == null ? null : a.kmh / 3.6, heading: a.heading, altitude: a.feet == null ? null : a.feet * 0.3048, live: true });
let poll = 0, feed = 'off';
function startLive() {
  clearTimeout(poll); const me = current; feed = 'off';
  if (server == null || (!me.free && !/\d/.test(me.flight))) return;
  const url = server + (me.military ? `/api/live/aircraft?hex=${me.seen.hex}` : `/api/live/flight?${new URLSearchParams({ flight: me.flight })}`);
  const go = async () => {
    if (document.hidden) return;
    let wait = 10000;
    try {
      const res = await fetch(url); if (current !== me) return;
      if (res.status === 400) return;
      if (!res.ok) throw new Error(res.status);
      const { aircraft: a } = await res.json(); if (current !== me) return;
      feed = a ? 'found' : 'none'; if (!a) wait = 30000;
      if (a) take(me, a);
    } catch { if (current !== me) return; feed = 'off'; wait = 30000; }
    tick(); poll = setTimeout(go, wait);
  };
  go();
}
function take(me, a) {
  if (me.free) { me.seen = a; me.type = a.type ?? me.type; return; }
  if (a.type && !me.picked) me.aircraft = a.type;
  const { fix } = me.trip, mine = fix && !fix.live && fix.speed > 70 && Date.now() - fix.at < 60000;
  if (!mine && isThisFlight(me, path, me.trip, a, ms => dayIn(ms, zoneOf(me.from)))) { me.seen = a; me.trip = applyFix(me, path, me.trip, fixFrom(a)); isNew = false; }
  saveCurrent();
}
// Follow a plane with no known route: military aircraft, charters and the like.
function openFree(a, military) {
  current = { id: 'live', free: true, military, flight: a.callsign || a.reg || a.hex, seen: a, type: a.type }; path = null;
  $('fly').classList.add('free'); $('whole').textContent = 'Whole world'; $('gps-note').hidden = true; $('status').setAttribute('aria-expanded', false); mapMode = false;
  map.setFlight(null); setFollow(false); show('fly'); tick(); map.showPlane(700); startLive(); stayAwake();
}
function tickFree() {
  const a = current.seen, age = (Date.now() - a.at) / 1000, fresh = age < 60, plane = planeFor(current.type, current.military);
  const pos = a.heading == null || a.kmh == null ? a.pos : ahead(a.pos, a.heading, a.kmh * Math.min(age, 300) / 3600), heading = a.heading ?? 0;
  $('lead').textContent = current.flight; bigTime(plane.short); $('over').textContent = whatIsBelow(pos);
  $('source').textContent = fresh ? 'Live' : 'Signal lost'; $('status').classList.toggle('gps', fresh);
  $('gps-note').textContent = fresh ? 'Live position from volunteer radio receivers. It updates every 10 seconds or so.' : `Last heard ${span(age / 60)} ago. Receivers miss planes over oceans, near the ground and in remote places.`;
  $('speed').textContent = a.kmh == null ? 'Not sent' : fastness(a.kmh); $('alt').textContent = a.feet == null ? 'Not sent' : tallness(a.feet); $('outside').textContent = a.feet == null ? 'Not known' : coldness(a.feet);
  $('stats').hidden = false; $('takeoff').hidden = true; $('plane-name').textContent = plane.short;
  $('view').setAttribute('aria-label', `View from behind ${current.flight}, ${plane.name}. ${$('over').textContent}`); $('map').setAttribute('aria-label', `Map showing ${current.flight}. ${$('over').textContent}`);
  view?.set({ pos, heading, flying: true, code: null, type: current.type, military: current.military, feet: a.feet }, null); map.setPlane({ pos, heading }, following);
}
const fastness = kmh => `${Math.round(imperial ? kmh / 1.609344 : kmh)} ${imperial ? 'mph' : 'km/h'}`;
const tallness = feet => (imperial ? `${(Math.round(feet / 100) * 100).toLocaleString()} ft` : `${(Math.round(feet * 0.3048 / 50) * 50).toLocaleString()} m`);
const coldness = feet => { const c = outsideC(Math.max(0, feet) * 0.3048); return `${Math.round(imperial ? c * 1.8 + 32 : c)}°${imperial ? 'F' : 'C'}`.replace('-', '\u2212'); };

// Military aircraft that broadcast their position
let milTimer = 0;
async function military() {
  stop(); current = null; map.setFlight(null); $('mil-list').replaceChildren(); $('mil-note').textContent = 'Looking for aircraft'; show('mil'); map.showWorld();
  const load = async () => {
    clearTimeout(milTimer); if (screen !== 'mil') return;
    try {
      const res = await fetch(server + '/api/live/military'), body = await res.json(); if (screen !== 'mil') return; if (!res.ok) throw new Error(body.message);
      const list = body.aircraft.map(a => ({ a, plane: planeFor(a.type, true), near: nearest(a.pos) })).sort((x, y) => y.plane.exact - x.plane.exact || x.plane.name.localeCompare(y.plane.name));
      map.setMany(list.map(x => x.a));
      $('mil-note').textContent = list.length ? `${list.length} sharing their position now. Tap one on the map or in the list. Many military flights do not share theirs.` : 'None are sharing their position right now.';
      $('mil-list').replaceChildren(...list.map(({ a, plane, near }) => {
        const row = document.createElement('div'), go = document.createElement('button'), b = document.createElement('b'), s = document.createElement('small');
        row.className = 'trip'; go.className = 'open'; b.textContent = plane.code ? plane.name : 'Type not shared'; s.textContent = [a.callsign, near].filter(Boolean).join(', ');
        go.append(b, s); go.addEventListener('click', () => openFree(a, true)); row.append(go); return row;
      }));
    } catch { if (screen === 'mil' && !$('mil-list').children.length) $('mil-note').textContent = 'Could not load live aircraft. This part needs internet, so check your connection. It will try again in 30 seconds.'; }
    if (screen === 'mil') milTimer = setTimeout(load, 30000);
  };
  load();
}
function nearest(pos) { let best = 600, name = ''; for (const [n, x, y] of cities) { if (Math.abs(y - pos[1]) > 5.5) continue; const d = distance([x, y], pos); if (d < best) { best = d; name = n; } } return name && `near ${name}`; }
$('see-mil').addEventListener('click', military); $('mil-back').addEventListener('click', home);

// Plane and flight details
for (const [label, mil] of [['Airliners and small planes', false], ['Military', true]]) { const g = document.createElement('optgroup'); g.label = label; for (const t of Object.values(TYPES).filter(t => t.mil === mil).sort((a, b) => a.name.localeCompare(b.name))) g.append(new Option(t.name, t.code)); $('pick').append(g); }
$('pick').prepend(new Option('Automatic', ''));
$('plane-tile').addEventListener('click', () => {
  const type = current.free ? current.type : current.aircraft, plane = planeFor(type, current.military), a = current.seen;
  $('info-title').textContent = type ? plane.name : 'Plane type not known yet';
  const rows = [['Flight', current.flight], ['Airline', current.airline], ['Registration', a?.reg], ['Heading', a?.heading == null ? null : `${Math.round(a.heading)}°`], ['Last heard', a && `${clock(a.at)}`], ['3D model', type && !plane.exact ? 'Similar plane' : null], ['Route from', current.source === 'you' ? null : current.source]].filter(r => r[1]);
  $('info-rows').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), x = document.createElement('dd'); t.textContent = k; x.textContent = v; d.append(t, x); return d; }));
  $('pick-row').hidden = !!current.free; $('pick').value = current.picked ?? '';
  $('google').hidden = !!current.military || !/\d/.test(current.flight); $('google').href = `https://www.google.com/search?${new URLSearchParams({ q: `${current.flight} flight status` })}`;
  $('info').showModal();
});
$('pick').addEventListener('change', () => { current.picked = $('pick').value || null; if (current.picked) current.aircraft = current.picked; else { current.aircraft = current.seen?.type ?? null; startLive(); } $('info-title').textContent = current.aircraft ? planeFor(current.aircraft).name : 'Plane type not known yet'; saveCurrent(); tick(); });
let isNew = false, line = {};

let below = { pos: [999, 0], text: '' };
function whatIsBelow(pos) {
  if (below.text && distance(below.pos, pos) < 8) return below.text;
  let near = null, best = 130;
  for (const [name, x, y] of cities) { if (Math.abs(y - pos[1]) > 1.3) continue; const d = distance([x, y], pos); if (d < best) { best = d; near = name; } }
  const inside = l => l.find(p => d3.geoContains(p.shape, pos))?.name, water = !d3.geoContains(land, pos);
  const area = water ? inside(places.seas) ?? 'open water' : inside(places.countries);
  below = { pos, text: near ? `${best < 15 ? 'Over' : 'Near'} ${near}${area && !water ? `, ${area}` : ''}` : area ? `Over ${water && area !== 'open water' ? 'the ' : ''}${area}` : '' };
  return below.text;
}

function tick() {
  if (screen !== 'fly') return;
  if (current.free) return tickFree();
  const now = Date.now(), p = positionAt(current, path, current.trip, now), isLive = p.gps && current.trip.fix.live, about = known => (p.gps && !known ? 'about ' : '');
  if (isLive && p.speedFromGps) p.pos = ahead(p.pos, p.heading, p.kmh * (now - current.trip.fix.at) / 3600000);
  const wait = current.departs ? `Expected takeoff ${clock(Date.parse(current.departs), zoneOf(current.from))}. ` : '';
  const [lead, minutes] = p.phase === 'waiting' ? [`${current.flight} to ${current.to.city}`, current.minutes] : p.phase === 'arrived' ? ['You should be in', null] : [`${current.to.city} in`, p.minutesLeft];
  $('lead').textContent = lead;
  bigTime(minutes == null ? current.to.iata : minutes);
  $('over').textContent = p.phase === 'waiting' ? (isNew ? 'Downloaded. This works in airplane mode.' : `${wait}Tap the button when the wheels leave the ground.`) : p.phase === 'arrived' ? current.to.city : `${whatIsBelow(p.pos)}, ${far(p.kmLeft)} to go`;
  $('source').textContent = isLive ? 'Live' : p.gps ? 'GPS' : p.phase === 'waiting' ? 'Not taken off' : p.phase === 'arrived' ? 'Arrived' : 'Estimated'; $('status').classList.toggle('gps', p.gps);
  $('speed').textContent = about(p.speedFromGps) + fastness(p.kmh);
  $('alt').textContent = about(p.altitudeFromGps) + tallness(p.feet);
  $('outside').textContent = coldness(p.feet);
  const zf = zoneOf(current.from), zt = zoneOf(current.to), left = current.trip.takeoff ?? (current.departs ? Date.parse(current.departs) : null), lands = p.arrival ?? (left && left + current.minutes * 60000);
  const later = lands && dayIn(lands, zt) > dayIn(left, zf) ? ' +1' : '';
  $('time-from').textContent = `${current.from.city.replace(/ \(.*/, '')} ${left ? clock(left, zf) : ''}`; $('time-to').textContent = `${current.to.city.replace(/ \(.*/, '')} ${lands ? clock(lands, zt) + later : ''}`;
  $('track').style.setProperty('--done', p.km / path.km);
  $('takeoff').hidden = p.phase !== 'waiting'; $('took-tile').hidden = p.phase === 'waiting';
  $('stats').hidden = p.phase !== 'flying';
  $('took-label').textContent = p.phase === 'arrived' ? 'Took off' : 'In the air'; $('plane-name').textContent = planeFor(current.aircraft).short;
  $('took-at').textContent = !current.trip.takeoff ? '' : p.phase === 'arrived' ? clock(current.trip.takeoff) : span((now - current.trip.takeoff) / 60000).replace(' h ', 'h ').replace(/(h \d+) min/, '$1m'); $('seat').textContent = current.seat || 'Add yours';
  const { fix } = current.trip, ago = fix ? Math.round((now - fix.at) / 60000) : 0;
  $('gps-note').textContent = isLive ? 'Live position from volunteer radio receivers. If the signal or your internet drops, the app carries on with an estimate.' : p.gps ? 'Your position is coming from GPS.' : current.live ? 'No live signal right now, so the position is estimated. Receivers miss planes over oceans.' : gps.state === 'denied' ? 'Location is off for this app, so the position is estimated. You can allow it in your phone settings.' : current.trip.farAway ? 'Your GPS position is far from this route, so it is not being used.' : gps.state === 'none' ? 'This device has no GPS here, so the position is estimated.' : fix ? `Last GPS fix ${ago} min ago. Hold your phone near the window to get another.` : 'Looking for GPS. Hold your phone near the window.';
  const said = `${lead} ${$('left').textContent}. ${$('over').textContent}`;
  $('map').setAttribute('aria-label', `Map: ${current.from.city} to ${current.to.city}. ${said}`); $('view').setAttribute('aria-label', `View from behind the plane. ${said}`);
  // Real planes stray from the shortest path, so the dotted line starts at the plane.
  if (p.gps && project(path, p.pos).off > 20 && line.at !== current.trip.fix.at) line = { at: current.trip.fix.at, path: buildPath([p.pos, current.to.pos]) };
  const own = p.gps && line.at === current.trip.fix.at;
  view?.set({ pos: p.pos, heading: p.heading, km: own ? 0 : p.km, flying: p.phase === 'flying', code: p.phase === 'arrived' ? null : current.to.iata, type: current.aircraft, feet: p.phase === 'flying' ? p.feet : null }, own ? line.path : path);
  map.setPlane(p, following);
}
// Numbers big, units small, so the time reads at a glance.
function bigTime(v) {
  const big = $('left'), text = typeof v === 'string' ? v : span(v); if (big.dataset.text === text) return;
  big.dataset.text = text;
  if (typeof v === 'string') return void (big.textContent = v);
  const m = Math.max(0, Math.round(v)), parts = m < 60 ? [[m, 'min']] : [[Math.floor(m / 60), 'h'], [m % 60, 'm']];
  big.replaceChildren(...parts.flatMap(([n, unit]) => { const u = document.createElement('span'); u.textContent = unit; return [String(n), u, ' ']; }));
}
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => { showMode(); if (!document.hidden && screen === 'fly') { tick(); if (!current.live && !current.free) startGps(); startLive(); stayAwake(); } });

function startGps() {
  stopGps();
  if (!navigator.geolocation || !isSecureContext) { gps.state = 'none'; return; }
  gps.state = 'looking';
  watch = navigator.geolocation.watchPosition(({ coords: c, timestamp }) => {
    gps.state = 'on';
    // Watching from the ground: your own position must not replace the plane's.
    const { fix } = current.trip; if (fix?.live && Date.now() - fix.at < 60000 && !(c.speed > 70)) return;
    current.trip = applyFix(current, path, current.trip, { pos: [c.longitude, c.latitude], at: Math.min(timestamp, Date.now()), accuracy: c.accuracy, speed: c.speed, heading: Number.isFinite(c.heading) ? c.heading : null, altitude: c.altitude });
    saveCurrent(); tick();
  }, e => { gps.state = e.code === 1 ? 'denied' : 'looking'; tick(); }, { enableHighAccuracy: true, maximumAge: 5000 });
}
function stopGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; }
async function stayAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* low battery: let the screen sleep */ } }

$('takeoff').addEventListener('click', () => { isNew = false; current.trip = takeOff(newTrip(), Date.now()); saveCurrent(); tick(); });
$('status').addEventListener('click', () => { const on = $('gps-note').hidden; $('gps-note').hidden = !on; $('status').setAttribute('aria-expanded', on); });
$('mode').addEventListener('click', () => { mapMode = !mapMode; showMode(); if (mapMode) current.free ? map.showPlane(700) : map.showRoute(); });
$('took-tile').addEventListener('click', () => { $('took').value = new Date(current.trip.takeoff).toTimeString().slice(0, 5); $('fix').showModal(); });
$('seat-tile').addEventListener('click', () => { $('seat-in').value = current.seat ?? ''; $('seat-box').showModal(); });
$('seat-box').addEventListener('submit', () => { current.seat = $('seat-in').value.trim().toUpperCase(); saveCurrent(); tick(); });
for (const d of [$('fix'), $('seat-box'), $('info')]) d.addEventListener('click', e => { if (e.target === d) d.close(); });
$('took').addEventListener('change', () => {
  if (!$('took').value) return;
  const [h, m] = $('took').value.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0);
  if (d > Date.now()) d.setDate(d.getDate() - 1);
  current.trip = takeOff(newTrip(), d.getTime()); saveCurrent(); tick();
});
$('reset').addEventListener('click', () => { current.trip = newTrip(); $('fix').close(); saveCurrent(); tick(); });
$('fly-back').addEventListener('click', () => (current.military ? military() : home()));
$('whole').addEventListener('click', () => { setFollow(false); current.free ? map.showWorld() : map.showRoute(); });
$('follow').addEventListener('click', () => { map.showPlane(); setTimeout(() => setFollow(true), 650); });

function stop() { stopGps(); clearTimeout(poll); clearTimeout(milTimer); wake?.release?.(); wake = null; }
function home() {
  stop(); current = null; draft = null;
  const list = load();
  $('all').hidden = list.length < 4; $('all').textContent = showAll ? 'Show fewer' : `Show all ${list.length} flights`;
  $('saved').replaceChildren(...list.slice(0, showAll ? undefined : 3).map(f => {
    const row = document.createElement('div'), go = document.createElement('button'), del = document.createElement('button'), b = document.createElement('b'), s = document.createElement('small');
    row.className = 'trip'; go.className = 'open'; del.className = 'quiet';
    b.textContent = `${f.from.city} to ${f.to.city}`;
    s.textContent = [f.flight, f.date && new Date(f.date + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'short' })].filter(Boolean).join(', ');
    del.textContent = 'Remove'; del.setAttribute('aria-label', `Remove ${b.textContent}`);
    go.append(b, s); go.addEventListener('click', () => open(f.id));
    del.addEventListener('click', () => { if (confirm(`Remove ${b.textContent} from this phone?`)) { store(load().filter(x => x.id !== f.id)); home(); } });
    row.append(go, del); return row;
  }));
  map.setFlight(null);
  // Behind this screen, the view follows your first saved flight.
  const f = list[0], line = f && buildPath(f.points), p = f && positionAt(f, line, f.trip, Date.now());
  view?.set({ pos: p?.pos ?? [-0.5, 51.5], heading: p?.heading ?? 288, flying: true, code: null, type: f?.aircraft }, null);
  show('find'); map.showWorld();
}
$('all').addEventListener('click', () => { showAll = !showAll; home(); });

$('date').value = isoDay(new Date());
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (!installed && matchMedia('(pointer: coarse)').matches) {
  $('install').hidden = false;
  $('install').textContent = /iPhone|iPad/.test(navigator.userAgent) ? 'First add this to your home screen: tap Share, then Add to Home Screen. Open it from there before you download a flight.' : 'Add this to your home screen from the browser menu so it is easy to find on the plane.';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Offline copy failed:', e.message));
home();
