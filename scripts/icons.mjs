// Draws the app icon: a magenta route arc over a globe. Run: node scripts/icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
const color = (x, y) => {
  if (Math.hypot(x - .27, y - .64) < .05 || Math.hypot(x - .73, y - .64) < .05) return [238, 242, 250];
  const d = Math.hypot(x - .5, y - .74);
  if (Math.abs(d - .25) < .022 && y < .64) return [255, 120, 190];
  return Math.hypot(x - .5, y - 1.02) < .62 ? [68, 92, 110] : [27, 37, 66];
};
for (const n of [180, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = [0, 0, 0];
    for (const a of [.17, .5, .83]) for (const b of [.17, .5, .83]) color((x + a) / n, (y + b) / n).forEach((v, i) => { s[i] += v / 9; });
    s.forEach((v, i) => { raw[y * (n * 3 + 1) + 1 + x * 3 + i] = Math.round(v); });
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  writeFileSync(new URL(`../public/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
