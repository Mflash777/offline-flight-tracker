// Builds a plane from its measurements in planes.js. The nose points to -z, and one unit is a metre until the last line.
import * as THREE from './vendor/three.module.min.js';
const both = THREE.DoubleSide, mat = o => new THREE.MeshStandardMaterial({ roughness: .42, metalness: .2, side: both, ...o });
const body = mat({ color: 0xe9edf6, roughness: .38 }), metal = mat({ color: 0xc3cad9 }), accent = mat({ color: 0xff7a35, metalness: 0, emissive: 0xa8380c }), dark = mat({ color: 0x1d2333, roughness: .6 }), grey = mat({ color: 0x929cab, roughness: .55 }), grey2 = mat({ color: 0x7f8998, roughness: .55 });
const blur = new THREE.MeshBasicMaterial({ color: 0xdfe6f5, transparent: true, opacity: .16, side: both, depthWrite: false }), window_ = new THREE.MeshBasicMaterial({ color: 0xffdba6 });

function wing(sections, material) {
  // Each section: [x, y, front z, chord, thickness]
  const ring = ([x, y, z, c, t]) => [[x, y, z], [x, y + t, z + c * .3], [x, y, z + c], [x, y - t * .6, z + c * .35]], v = [];
  const quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 1; i < sections.length; i++) { const a = ring(sections[i - 1]), b = ring(sections[i]); for (let k = 0; k < 4; k++) quad(a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4]); }
  const e = ring(sections.at(-1)); quad(e[0], e[3], e[2], e[1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}
const upright = (sections, material, x = 0, lean = 0) => { const m = wing(sections, material); m.rotation.z = Math.PI / 2 - lean; m.position.x = x; return m; };
const round = (points, material, n = 24) => new THREE.Mesh(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), n).rotateX(-Math.PI / 2), material);
const blob = (x, y, z, sx, sy, sz, material) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
function glow(color, size) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(.12, color); g.addColorStop(.4, color + '40'); g.addColorStop(1, color + '00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s;
}
function rotor(radius, blades, width) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CircleGeometry(radius, 40), blur));
  for (let i = 0; i < blades; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(width, radius).translate(0, radius / 2, 0), dark); b.rotation.z = i / blades * Math.PI * 2; g.add(b); }
  return g;
}
let trailMap;
function trailPicture() {
  if (trailMap) return trailMap;
  const c = document.createElement('canvas'); c.width = 32; c.height = 256; const x = c.getContext('2d'), im = x.createImageData(32, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 32; i++) { const a = Math.exp(-(((i - 15.5) / 6.5) ** 2)) * Math.min(1, j / 14) * (1 - j / 255) ** 1.4, k = (j * 32 + i) * 4; im.data[k] = 225; im.data[k + 1] = 232; im.data[k + 2] = 255; im.data[k + 3] = a * 150; }
  x.putImageData(im, 0, 0); return (trailMap = new THREE.CanvasTexture(c));
}

function airliner(g, s, spins, jets) {
  const { L, S, r } = s, H = L / 2, paint = s.grey ? grey : body, wings = s.grey ? grey2 : metal, half = S / 2;
  const nose = r * 4.6, tail = Math.min(r * 5.6, L * .32);
  const hull = new THREE.LatheGeometry([[0, -H], [.17, -H + nose * .02], [.42, -H + nose * .12], [.7, -H + nose * .34], [.92, -H + nose * .66], [1, -H + nose], [1, H - tail], [.92, H - tail * .68], [.7, H - tail * .36], [.4, H - tail * .12], [.17, H - tail * .02], [0, H]].map(([a, b]) => new THREE.Vector2(a * r, b)), 28).rotateX(-Math.PI / 2);
  const p = hull.attributes.position, tall = s.deck2 ? 1.16 : 1; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), up = Math.max(0, (z - H + tail) / tail); p.setY(i, p.getY(i) * tall + up ** 2 * r * .62); } hull.computeVertexNormals(); g.add(new THREE.Mesh(hull, paint));
  if (s.hump) g.add(blob(0, r * .72, -H + L * .2, r * .74, r * .72, L * .17, paint));
  // Wings
  const wy = s.high ? r * .88 : -r * .42, rise = s.high ? (s.straight ? 0 : -.05) : .1, c0 = S * (s.straight ? .105 : s.sweep > .6 ? .23 : .19), c1 = s.straight ? c0 : c0 * .56, c2 = s.straight ? c0 * .62 : c0 * .19;
  const wz = s.rear ? L * .02 : -L * (s.straight ? .09 : .15), lead = x => wz + s.sweep * (x - r * .5) + (s.straight ? 0 : Math.min(x, half * .33) * .12), at = x => wy + rise * x;
  const tips = { curl: [[1.03, 1.6, .55], [1.05, 3.4, .3]], up: [[1.01, 1.2, .6], [1.03, 3.2, .3]], fence: [[1.005, 1.6, .5]], rake: [[1.07, .5, .35]], none: [] }[s.tip ?? 'none'], small = S / 62;
  for (const k of [-1, 1]) {
    g.add(wing([[k * r * .5, at(0), lead(r * .5), c0, c0 * .06], [k * half * .33, at(half * .33), lead(half * .33), c1, c1 * .07], [k * half * .95, at(half * .95), lead(half * .95), c2, c2 * .08], ...tips.map(([a, up, c]) => [k * half * a, at(half * .95) + up * small, lead(half * .95) + (a - .95) * half * .9 + up * small * .7, c2 * c + .2 * small, .1 * small])], wings));
    for (const f of s.eng) for (const off of s.pair ? [-.62, .62] : [0]) {
      const x = f * half + off * s.er * 2, e = s.er / 1.9, y = at(x) - s.er * (s.prop ? .1 : 1.12), z = lead(x) - (s.prop ? 1.6 : 1.4) * e;
      jets.push([k * x, y, z]);
      if (s.prop) { const m = round([[.05, 5.2], [.7, 4], [1, 1], [1, -2], [.5, -8], [0, -9]].map(([a, b]) => [a * s.er, -b * s.er * .75]), wings, 16); m.position.set(k * x, y, z); g.add(m); const q = rotor(s.prop, 6, s.prop * .11); q.position.set(k * x, y, z - s.er * 6.2); g.add(q); spins.push([q, 'z', 23]); }
      else nacelle(g, k * x, y, z, e, paint);
    }
    if (s.rear) { const e = s.er / 1.9; nacelle(g, k * (r + s.er * .95), r * .35, L * .25, e, paint); jets.push([k * (r + s.er), r * .35, L * .25]); }
  }
  if (s.nose) { const q = rotor(s.prop, 5, .2); q.position.set(0, 0, -H - .1); g.add(q); spins.push([q, 'z', 23]); }
  // Tail
  const fh = Math.min(L * .165, r * 4.2), top = r * .72 + fh, fin = s.grey ? grey2 : accent, ts = half * (s.straight ? .3 : .35), tc = c0 * (s.straight ? .7 : .44);
  g.add(upright([[r * .6, 0, H - L * .21, L * .175, r * .15], [top, 0, H - L * .06, L * .068, r * .06]], fin));
  const ty = s.T ? top : r * .62, tz = s.T ? H - L * .062 : H - L * .145;
  for (const k of [-1, 1]) g.add(wing([[k * r * (s.T ? 0 : .3), ty, tz, tc, tc * .06], [k * ts, ty + (s.T ? 0 : ts * .08), tz + ts * (s.straight ? .12 : .6), tc * .4, tc * .03]], wings));
  if (s.dish) { const d = blob(0, r + L * .09, L * .13, L * .1, L * .012, L * .1, dark); g.add(d); spins.push([d, 'y', 1]); g.add(blob(0, r + L * .045, L * .13, r * .16, L * .05, r * .5, wings)); }
  if (s.windows !== false) {
    const rows = s.deck2 ? [.12, .66] : [.27], n = Math.floor(L * .6 / .95), win = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .5, .42), window_, n * 2 * rows.length), m = new THREE.Matrix4(); let i = 0;
    for (const v of rows) for (const k of [-1, 1]) for (let j = 0; j < n; j++) win.setMatrixAt(i++, m.makeTranslation(k * r * Math.sqrt(1 - v * v) * .985, v * r * tall, -L * .31 + j * .95)); g.add(win);
  }
  return { tip: [half, at(half) + small, lead(half) + c2 * .5], tail: [0, r * .9, H] };
}
function nacelle(g, x, y, z, e, paint) {
  const m = round([[1.25, 3.9], [1.75, 3.4], [1.9, 1.5], [1.75, -1.5], [1.15, -3.8], [.4, -5]].map(([a, b]) => [a * e, -b * e]), paint, 20); m.position.set(x, y, z); g.add(m);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1.35 * e, 20).rotateY(Math.PI), dark); fan.position.set(x, y, z - 3.4 * e); g.add(fan);
}
function fighter(g, s, jets) {
  const { L, S } = s, H = L / 2, r = L * .052, half = S / 2;
  const hull = round([[0, -H], [r * .3, -H * .86], [r * .8, -H * .55], [r, -H * .1], [r * 1.05, H * .5], [r * .75, H * .94]], grey); hull.scale.x = s.fins === 2 ? 1.7 : 1.15; g.add(hull, blob(0, r * .8, -H * .48, r * .5, r * .55, L * .11, dark));
  const rows = s.fins === 2 ? [-.8, .8] : [0];
  for (const x of s.jets === 1 ? [0] : rows) { const q = new THREE.Mesh(new THREE.CircleGeometry(r * .62, 20), new THREE.MeshBasicMaterial({ color: 0xff9a4a })); q.position.set(x * r, 0, H * .945); g.add(q); jets.push([x * r, 0, H * .5]); }
  for (const x of rows) g.add(upright([[r * .7, 0, H * .3, L * .2, .14], [r + L * .15, 0, H * .72, L * .075, .06]], grey2, x * r * 1.4, x * .35));
  for (const k of [-1, 1]) { g.add(wing([[k * r, 0, -H * .28, L * .42, .3], [k * half, 0, H * .3, L * .1, .08]], grey2)); g.add(wing([[k * r, 0, H * .6, L * .16, .16], [k * half * .58, 0, H * .84, L * .08, .06]], grey2)); }
  return { tip: [half, 0, H * .35], tail: [0, r, H * .96] };
}
function helicopter(g, s, spins) {
  const { L, S } = s, two = s.twin;
  g.add(blob(0, 0, -L * .14, L * .075, L * .082, L * .24, grey), blob(0, L * .025, -L * .27, L * .06, L * .05, L * .1, dark), blob(0, L * .085, -L * .1, L * .05, L * .035, L * .13, grey2));
  const boom = round([[L * .042, 0], [L * .016, L * .47]], grey, 16); boom.position.set(0, L * .025, L * .03); g.add(boom, upright([[0, 0, L * .43, L * .09, .12], [L * .15, 0, L * .52, L * .05, .08]], grey2), wing([[-L * .1, L * .03, L * .45, L * .05, .06], [L * .1, L * .03, L * .45, L * .05, .06]], grey2));
  const main = rotor(S / 2, 4, S * .028); main.rotation.x = -Math.PI / 2; const hub = new THREE.Group(); hub.add(main); hub.position.set(0, L * .15, -L * .1); g.add(hub); spins.push([hub, 'y', 14]);
  const t = new THREE.Group(); t.add(rotor(L * .09, 4, .16)); t.rotation.y = Math.PI / 2; t.position.set(L * .025, L * .12, L * .53); g.add(t); spins.push([t.children[0], 'z', 25]);
  return { tip: [L * .08, 0, -L * .1], tail: [0, L * .1, L * .55] };
}

export function makePlane({ spec, grey: g2 }) {
  const s = { ...spec, ...(g2 && { grey: true }) }, g = new THREE.Group(), spins = [], jets = [];
  const ends = s.kind === 'fighter' ? fighter(g, s, jets) : s.kind === 'heli' ? helicopter(g, s, spins) : airliner(g, s, spins, jets);
  const size = s.S, red = glow('#ff3a3a', size * .08), green = glow('#3dff8f', size * .08), flash = glow('#ffffff', size * .145);
  red.position.set(-ends.tip[0], ends.tip[1], ends.tip[2]); green.position.set(...ends.tip); flash.position.set(...ends.tail); g.add(red, green, flash);
  const trail = new THREE.MeshBasicMaterial({ map: trailPicture(), transparent: true, depthWrite: false, side: both }), trails = new THREE.Group();
  const show = .95 * (s.S / 62) ** .35 / s.S, k = .95 / 62 / show;  // small planes are drawn a little larger than life so they stay visible
  if (!s.prop && s.kind !== 'heli') for (const [x, y, z] of s.pair ? jets.filter((_, i) => i % 2) : jets) { const q = new THREE.Mesh(new THREE.PlaneGeometry(5 * k, 150 * k).rotateX(-Math.PI / 2), trail); q.position.set(x, y, z + 80 * k); trails.add(q); }
  g.add(trails); g.scale.setScalar(show);
  return { g, flash, trails, trail, spins };
}
