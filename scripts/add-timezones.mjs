// Adds each airport's time zone (from its position) to public/data/airports.json. Run after build-data.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import tz from './tz.cjs';
const f = new URL('../public/data/airports.json', import.meta.url);
writeFileSync(f, JSON.stringify(JSON.parse(readFileSync(f, 'utf8')).map(a => [...a.slice(0, 7), tz(a[6], a[5])])));
