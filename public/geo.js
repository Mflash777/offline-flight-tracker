// Points are [lon, lat] in degrees. Distances are kilometres.
const R = 6371, rad = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function distance([x1, y1], [x2, y2]) {
  const a = Math.sin((y2 - y1) * rad / 2) ** 2 + Math.cos(y1 * rad) * Math.cos(y2 * rad) * Math.sin((x2 - x1) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

const vec = ([x, y]) => [Math.cos(y * rad) * Math.cos(x * rad), Math.cos(y * rad) * Math.sin(x * rad), Math.sin(y * rad)];

// Moves along the shortest path over the globe, so the date line and poles need no special case.
export function between(a, b, f) {
  const d = distance(a, b) / R;
  if (d < 1e-9) return [...a];
  const p = Math.sin((1 - f) * d) / Math.sin(d), q = Math.sin(f * d) / Math.sin(d), u = vec(a), v = vec(b);
  const [x, y, z] = u.map((n, i) => p * n + q * v[i]);
  return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}

export function bearing([x1, y1], [x2, y2]) {
  const d = (x2 - x1) * rad;
  const y = Math.sin(d) * Math.cos(y2 * rad), x = Math.cos(y1 * rad) * Math.sin(y2 * rad) - Math.sin(y1 * rad) * Math.cos(y2 * rad) * Math.cos(d);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

export function buildPath(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + distance(points[i - 1], points[i]));
  return { points, at, km: at.at(-1) };
}

export function pointAt(path, km) {
  km = clamp(km, 0, path.km);
  let i = 1;
  while (i < path.at.length - 1 && path.at[i] < km) i++;
  const len = path.at[i] - path.at[i - 1] || 1;
  return between(path.points[i - 1], path.points[i], (km - path.at[i - 1]) / len);
}

export function headingAt(path, km) {
  const a = clamp(km, 0, Math.max(0, path.km - 2));
  return bearing(pointAt(path, a), pointAt(path, a + 2));
}

// Nearest place on the route to a point: how far along it is, and how far off to the side.
export function project(path, pos) {
  let best = 0, off = Infinity, step = Math.max(path.km / 200, 1), lo = 0, hi = path.km;
  while (step > 0.2) {
    for (let k = lo; k <= hi + step / 2; k += step) {
      const kk = Math.min(k, path.km), d = distance(pointAt(path, kk), pos);
      if (d < off) { off = d; best = kk; }
    }
    lo = Math.max(0, best - step); hi = Math.min(path.km, best + step); step /= 10;
  }
  return { km: best, off };
}

// Where you are after flying this many km from pos on this heading.
export function ahead([lon, lat], heading, km) {
  const r = Math.PI / 180, d = km / 6371, a = heading * r, y = lat * r, y2 = Math.asin(Math.sin(y) * Math.cos(d) + Math.cos(y) * Math.sin(d) * Math.cos(a));
  const x2 = lon * r + Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(y), Math.cos(d) - Math.sin(y) * Math.sin(y2));
  return [((x2 / r + 540) % 360) - 180, y2 / r];
}
