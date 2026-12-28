// Makes dist/ for GitHub Pages. FLIGHT_SERVER is the address of the live helper, if there is one.
import { cpSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist');
const given = (process.env.FLIGHT_SERVER ?? '').trim().replace(/\/+$/, '');
if (given && !/^https:\/\/[^/\s'"]+$/.test(given)) throw new Error('FLIGHT_SERVER must look like https://your-app.onrender.com');
rmSync(dist, { recursive: true, force: true }); cpSync(path.join(root, 'public'), dist, { recursive: true });
writeFileSync(path.join(dist, 'config.js'), `self.FLIGHT_SERVER = ${JSON.stringify(given || null)};\n`);
const hash = createHash('sha256');
for (const d of readdirSync(dist, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => path.join(d.parentPath, d.name)).sort()) hash.update(readFileSync(d));
const sw = path.join(dist, 'sw.js'); writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD__', hash.digest('hex').slice(0, 12)));
console.log(`dist/ is ready. Live helper: ${given || 'none'}`);
