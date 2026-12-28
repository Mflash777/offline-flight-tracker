const rad = Math.PI / 180;

// Direction of the sun as a unit vector fixed to the Earth: x through 0°N 0°E, z through the north pole.
export function sunVector(ms) {
  const d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * rad;
  const lon = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, tilt = 23.439 * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon)), dec = Math.asin(Math.sin(tilt) * Math.sin(lon));
  const east = ra - (280.46062 + 360.98564737 * d) * rad;
  return [Math.cos(dec) * Math.cos(east), Math.cos(dec) * Math.sin(east), Math.sin(dec)];
}

// Up, east and north at a [lon, lat] position, in the same frame.
export function axes([lon, lat]) {
  const a = lon * rad, b = lat * rad, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return { up: [cb * ca, cb * sa, sb], east: [-sa, ca, 0], north: [-sb * ca, -sb * sa, cb] };
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sunHeight = (pos, ms) => Math.asin(dot(axes(pos).up, sunVector(ms))) / rad;

// Standard atmosphere: how cold it typically is at a height in metres.
export const outsideC = m => 15 - 6.5 * Math.min(11, Math.max(0, m) / 1000);
