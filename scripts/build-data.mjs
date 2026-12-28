// Usage: node scripts/build-data.mjs <folder with Natural Earth .geojson files and airports.csv>
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const src = process.argv[2];
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const ctx = vm.createContext({}); ctx.globalThis = ctx; ctx.self = ctx;
for (const f of ['d3-array', 'd3-geo']) vm.runInContext(readFileSync(`${pub}/vendor/${f}.min.js`, 'utf8'), ctx);
const { geoArea } = ctx.d3;
const read = f => JSON.parse(readFileSync(path.join(src, f + '.geojson'), 'utf8')).features;
const out = (f, d) => { const s = JSON.stringify(d); writeFileSync(`${pub}/data/${f}.json`, s); console.log(f, Math.round(s.length / 1024) + ' KB'); };
const line = (pts, dp) => {
  const r = [];
  for (const [x, y] of pts) { const p = [+x.toFixed(dp), +y.toFixed(dp)], q = r.at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) r.push(p); }
  return r;
};
const big = ring => geoArea({ type: 'Polygon', coordinates: [ring] }) > 2 * Math.PI;
const polygons = (features, dp) => features.flatMap(f => {
  const g = f.geometry;
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(rings => rings.map(r => line(r, dp)).filter(r => r.length > 3)
    .map((r, i) => (big(r) === (i === 0) ? r.reverse() : r))).filter(p => p.length);
});
const multi = c => ({ type: 'MultiPolygon', coordinates: c });
out('land-low', multi(polygons(read('ne_110m_land'), 1)));
out('land', multi(polygons(read('ne_50m_land'), 2)));
out('lakes', multi(polygons(read('ne_50m_lakes').filter(f => f.properties.scalerank <= 3), 2)));
out('borders', { type: 'MultiLineString', coordinates: read('ne_50m_admin_0_boundary_lines_land').flatMap(f => f.geometry.type === 'LineString' ? [line(f.geometry.coordinates, 2)] : f.geometry.coordinates.map(l => line(l, 2))).filter(l => l.length > 1) });
const named = (fs, name) => fs.map(f => ({ name: name(f.properties), shape: multi(polygons([f], 1)) }));
const title = s => s.toLowerCase().replace(/(^|[\s-])\w/g, c => c.toUpperCase()).replace(/ Of /g, ' of ');
out('places', { countries: named(read('ne_110m_admin_0_countries'), p => p.NAME_LONG || p.NAME), seas: named(read('ne_110m_geography_marine_polys'), p => title(p.name || '')).filter(s => s.name) });
out('cities', read('ne_10m_populated_places_simple').filter(f => f.properties.scalerank <= 7).sort((a, b) => a.properties.scalerank - b.properties.scalerank || b.properties.pop_max - a.properties.pop_max)
  .map(({ properties: p, geometry: g }) => [p.name, +g.coordinates[0].toFixed(2), +g.coordinates[1].toFixed(2), p.scalerank]));
const csv = t => t.trim().split(/\r?\n/).map(l => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"')));
const [head, ...rows] = csv(readFileSync(path.join(src, 'airports.csv'), 'utf8'));
const c = Object.fromEntries(head.map((h, i) => [h, i]));
const rank = { large_airport: 0, medium_airport: 1, small_airport: 2 };
out('airports', rows.filter(r => r[c.scheduled_service] === 'yes' && /^[A-Z]{3}$/.test(r[c.iata_code]) && r[c.type] in rank).sort((a, b) => rank[a[c.type]] - rank[b[c.type]])
  .map(r => [r[c.iata_code], r[c.icao_code] || r[c.gps_code] || r[c.ident], r[c.name], r[c.municipality], r[c.iso_country], +(+r[c.longitude_deg]).toFixed(3), +(+r[c.latitude_deg]).toFixed(3)]));
// Airline codes from the vradarserver standing-data airlines.csv: two-letter code -> [three-letter code, name] list.
const airlines = {};
const [ah, ...ar] = csv(readFileSync(path.join(src, 'airlines.csv'), 'utf8').replace(/^\uFEFF/, ''));
for (const r of ar) { const icao = r[ah.indexOf('ICAO')], iata = r[ah.indexOf('IATA')]; if (/^[A-Z]{3}$/.test(icao) && /^[A-Z0-9]{2}$/.test(iata)) (airlines[iata] ??= []).push([icao, r[ah.indexOf('Name')]]); }
airlines.QF.sort((a, b) => (b[0] === 'QFA') - (a[0] === 'QFA')); // live tracking tries the first two
writeFileSync(path.join(pub, 'data/airlines.json'), JSON.stringify(airlines));
