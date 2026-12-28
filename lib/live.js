import { readFileSync } from 'node:fs';
const airlines = JSON.parse(readFileSync(new URL('../public/data/airlines.json', import.meta.url), 'utf8'));
const FEEDS = ['https://api.adsb.lol/v2', 'https://opendata.adsb.fi/api/v2'];

// Turns a feed record into what the app needs. Heights in feet, speeds in km/h.
export function tidy(a, now) {
  if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return null;
  const ground = a.alt_baro === 'ground', feet = ground ? 0 : a.alt_baro ?? a.alt_geom ?? null;
  return { hex: a.hex, callsign: (a.flight ?? '').trim(), reg: a.r ?? null, type: a.t ?? null, pos: [a.lon, a.lat], feet, kmh: a.gs == null ? null : Math.round(a.gs * 1.852), heading: a.track ?? a.true_heading ?? null, ground, at: Math.round(now - (a.seen_pos ?? 0) * 1000) };
}

export function createLive({ fetch, now = Date.now, gap = 1100 }) {
  const cache = new Map(), military = new Set();
  let line = Promise.resolve(), waiting = 0;
  // One request at a time, spaced out: the free feeds block callers that ask too quickly.
  function ask(path, keep) {
    const hit = cache.get(path);
    if (hit && (hit.busy || now() - hit.at < keep)) return hit.value;
    if (waiting >= 6) return hit ? hit.value : Promise.reject(new Error('busy'));
    waiting++;
    const value = line.then(async () => {
      let last;
      for (const feed of path === '/mil' ? FEEDS.slice(0, 1) : FEEDS) {
        try {
          const res = await fetch(feed + path, { signal: AbortSignal.timeout(6000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return ((await res.json()).ac ?? []).map(a => tidy(a, now())).filter(Boolean);
        } catch (e) { last = e; }
      }
      throw last;
    });
    const entry = { value, at: now(), busy: true };
    cache.set(path, entry); if (cache.size > 300) cache.delete(cache.keys().next().value);
    value.then(() => { entry.busy = false; }, () => { hit ? cache.set(path, { ...hit, at: now() }) : cache.delete(path); }).finally(() => { waiting--; });
    line = value.catch(() => {}).then(() => new Promise(r => setTimeout(r, gap)));
    return value;
  }
  return {
    // flight: { airline, number } from cleanFlight. Returns the plane flying it now, or null.
    async flight({ airline, number }) {
      const codes = airline.length === 3 ? [airline] : (airlines[airline] ?? []).slice(0, 2).map(a => a[0]);
      for (const c of codes) { const found = (await ask(`/callsign/${c}${number}`, 9000)).find(a => a.callsign === c + number); if (found) return found; }
      return null;
    },
    async military() {
      const list = (await ask('/mil', 25000)).filter(a => !a.ground && a.feet > 0 && a.type !== 'TWR' && !/^N\d/.test(a.callsign) && now() - a.at < 120000);
      for (const a of list) military.add(a.hex);
      return list;
    },
    // Only planes from the military list can be followed by their code, so this cannot be used to follow private people.
    async aircraft(hex) { return military.has(hex) ? (await ask(`/hex/${hex}`, 9000))[0] ?? null : undefined; },
  };
}
