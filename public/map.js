import { buildPath, pointAt, clamp } from './geo.js';
const { d3 } = globalThis;
const C = { space: '#05081a', sea: '#0c1531', land: '#293a63', lake: '#0c1531', border: '#53699b', grid: 'rgba(160,180,230,.08)', route: '#ffb066', text: '#ffffff', soft: '#b9c6e6' };

export function createMap(canvas, data, { onMove, onPick }) {
  const ctx = canvas.getContext('2d'), proj = d3.geoOrthographic().clipAngle(90).precision(0.4), draw = d3.geoPath(proj, ctx);
  const grid = d3.geoGraticule10();
  let w = 0, h = 0, cover = 0, view = { pos: [-30, 35], scale: 0 }, flight = null, plane = null, many = [], queued = false, busy = false, settle, anim = 0;

  const free = () => Math.max(140, h - cover);
  const minScale = () => Math.min(w, free()) * 0.42;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } };
  const touch = () => { busy = true; clearTimeout(settle); settle = setTimeout(() => { busy = false; queue(); }, 160); queue(); };

  function size() {
    const r = Math.min(devicePixelRatio || 1, 2.5);
    w = innerWidth; h = innerHeight; canvas.width = w * r; canvas.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    if (!view.scale) view.scale = minScale();
    queue();
  }
  const place = () => proj.rotate([-view.pos[0], -view.pos[1]]).scale(view.scale).translate([w / 2, free() / 2]).clipExtent([[-2, -2], [w + 2, h + 2]]);
  const visible = p => d3.geoDistance(p, view.pos) < 1.5;
  const fill = (shape, color) => { ctx.beginPath(); draw(shape); ctx.fillStyle = color; ctx.fill(); };
  const stroke = (shape, color, width, dash = []) => { ctx.beginPath(); draw(shape); ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]); };

  function render() {
    place();
    ctx.fillStyle = C.space; ctx.fillRect(0, 0, w, h);
    fill({ type: 'Sphere' }, C.sea);
    stroke(grid, C.grid, 1);
    const fine = !busy && view.scale > 260;
    fill(fine ? data.land : data.landLow, C.land);
    if (fine) { fill(data.lakes, C.lake); stroke(data.borders, C.border, 0.7); }
    const taken = [];
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const label = (p, name, font, color, dot) => {
      if (!visible(p)) return;
      const [x, y] = proj(p) ?? [];
      if (!(x > -20 && x < w && y > 0 && y < free() + 20)) return;
      ctx.font = font;
      const tw = ctx.measureText(name).width, lx = x + 9 + tw > w - 4 ? x - 9 - tw : x + 9, box = [lx - 3, y - 9, lx + tw + 3, y + 9];
      if (taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
      taken.push(box);
      if (dot) { ctx.beginPath(); ctx.arc(x, y, dot, 0, 7); ctx.fillStyle = color; ctx.fill(); }
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,26,.75)'; ctx.strokeText(name, lx, y); ctx.fillStyle = color; ctx.fillText(name, lx, y);
    };
    if (flight) {
      const line = pts => ({ type: 'LineString', coordinates: pts });
      stroke(line(flight.path.points), C.route, 3, plane?.km > 0 ? [2, 7] : []);
      if (plane?.km > 0) {
        const done = []; for (let k = 0; k < plane.km; k += 60) done.push(pointAt(flight.path, k));
        done.push(pointAt(flight.path, plane.km)); stroke(line(done), C.route, 3.5);
      }
      if (plane && visible(plane.pos)) { const [x, y] = proj(plane.pos); taken.push([x - 16, y - 16, x + 16, y + 16]); }
      label(flight.from.pos, flight.from.iata, '600 16px Geist, sans-serif', C.text, 4.5);
      label(flight.to.pos, flight.to.iata, '600 16px Geist, sans-serif', C.text, 4.5);
    }
    if (!busy && view.scale > 330) {
      const max = view.scale < 700 ? 0 : view.scale < 1500 ? 2 : view.scale < 3500 ? 4 : view.scale < 7000 ? 6 : 7;
      for (const [name, x, y, rank] of data.cities) { if (rank > max || taken.length > 34) break; label([x, y], name, '400 13px Geist, sans-serif', C.soft, 1.8); }
    }
    for (const m of many) marker(m, .6, '#ffb066');
    if (plane) marker(plane, 1, C.text);
  }
  function marker(plane, size, color) {
    if (visible(plane.pos)) {
      const [x, y] = proj(plane.pos), a = plane.heading * Math.PI / 180, r = Math.PI / 180;
      const ahead = proj([plane.pos[0] + Math.sin(a) * .2 / Math.max(.05, Math.cos(plane.pos[1] * r)), plane.pos[1] + Math.cos(a) * .2]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(ahead[1] - y, ahead[0] - x) + Math.PI / 2); ctx.scale(size, size);
      const p = new Path2D('M0-15C2-15 2.6-11 2.6-7L15 3V6L2.6 2.5 2 10 6 13V15L0 13.5-6 15V13L-2 10-2.6 2.5-15 6V3L-2.6-7C-2.6-11-2-15 0-15Z');
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = '#05081a'; ctx.stroke(p); ctx.fillStyle = color; ctx.fill(p); ctx.restore();
    }
  }

  function goTo(pos, scale) {
    cancelAnimationFrame(anim);
    const start = { ...view }, move = d3.geoInterpolate(start.pos, pos), t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { view = { pos, scale }; return queue(); }
    const step = now => {
      const f = clamp((now - t0) / 600, 0, 1), e = f * f * (3 - 2 * f);
      view = { pos: move(e), scale: start.scale * (scale / start.scale) ** e };
      f < 1 ? (anim = requestAnimationFrame(step), touch()) : queue();
    };
    anim = requestAnimationFrame(step);
  }
  function showRoute() {
    if (!flight) return;
    const mid = pointAt(flight.path, flight.path.km / 2);
    proj.rotate([-mid[0], -mid[1]]).scale(1).translate([0, 0]).clipExtent(null);
    let x = 0.01, y = 0.01;
    for (let i = 0; i <= 40; i++) { const p = pointAt(flight.path, flight.path.km * i / 40); if (d3.geoDistance(p, mid) < 1.56) { const q = proj(p); x = Math.max(x, Math.abs(q[0])); y = Math.max(y, Math.abs(q[1])); } }
    goTo(mid, clamp(Math.min((w / 2 - 44) / x, (free() / 2 - 56) / y), minScale(), 9000));
  }

  const pts = new Map(); let gap = 0, down = null;
  const zoom = f => { view.scale = clamp(view.scale * f, minScale(), 14000); };
  canvas.addEventListener('pointerdown', e => { cancelAnimationFrame(anim); canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; down = pts.size === 1 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointermove', e => {
    const old = pts.get(e.pointerId); if (!old) return;
    const now = [e.clientX, e.clientY]; pts.set(e.pointerId, now);
    if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(g / gap); gap = g; }
    const k = 57.3 / view.scale / pts.size, lat = clamp(view.pos[1] + (now[1] - old[1]) * k, -88, 88);
    view.pos = [((view.pos[0] - (now[0] - old[0]) * k / Math.max(.2, Math.cos(lat / 57.3)) + 540) % 360) - 180, lat];
    onMove(); touch();
  });
  canvas.addEventListener('pointerup', e => {
    if (!many.length || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    place(); let best = 28, hit = null;
    for (const m of many) if (visible(m.pos)) { const [x, y] = proj(m.pos), d = Math.hypot(x - e.clientX, y - e.clientY); if (d < best) { best = d; hit = m; } }
    if (hit) onPick(hit);
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { pts.delete(e.pointerId); gap = 0; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 500)); touch(); }, { passive: false });
  addEventListener('resize', size); size();
  document.fonts?.ready.then(queue);

  return {
    setFlight(f) { flight = f && { ...f, path: buildPath(f.points) }; plane = null; many = []; queue(); },
    setMany(list) { many = list.map(a => ({ ...a, heading: a.heading ?? 0 })); queue(); },
    setPlane(p, follow) { plane = p; if (follow) view.pos = [...p.pos]; queue(); },
    setCover(px) { cover = px; queue(); },
    showRoute, showPlane(scale = 1100) { if (plane) goTo([...plane.pos], Math.max(view.scale, scale)); },
    showWorld() { goTo([-30, 35], minScale()); },
  };
}
