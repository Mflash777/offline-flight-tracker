import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, buildPath, pointAt, project, headingAt } from '../public/geo.js';
const LHR = [-0.462, 51.471], JFK = [-73.779, 40.64], NRT = [140.386, 35.765], LAX = [-118.408, 33.943];
test('London to New York is about 5,540 km', () => assert.ok(Math.abs(distance(LHR, JFK) - 5540) < 15));
test('a Pacific route crosses the date line instead of going round the world', () => {
  const p = buildPath([NRT, LAX]);
  assert.ok(p.km < 8900);
  for (let k = 0; k < p.km; k += 100) assert.ok(distance(pointAt(p, k), pointAt(p, k + 100)) < 101);
  assert.ok(Math.abs(pointAt(p, p.km / 2)[0]) > 150);
});
test('project finds how far along a point is', () => {
  const p = buildPath([LHR, [-30, 55], JFK]), { km, off } = project(p, pointAt(p, 3000));
  assert.ok(Math.abs(km - 3000) < 1 && off < 1);
});
test('heading leaves London to the north-west', () => { const h = headingAt(buildPath([LHR, JFK]), 0); assert.ok(h > 280 && h < 295); });
