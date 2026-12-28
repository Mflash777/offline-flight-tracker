import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPath, pointAt, distance } from '../public/geo.js';
import { flightShape, timeShare, newTrip, takeOff, applyFix, positionAt, GPS_FRESH } from '../public/estimate.js';
const path = buildPath([[-0.462, 51.471], [-73.779, 40.64]]), plan = { minutes: 420 }, T = 1.8e12, MIN = 60000;
const fixAt = (km, at, extra) => ({ pos: pointAt(path, km), at, accuracy: 50, speed: 250, heading: 280, altitude: 11000, ...extra });
test('flightShape starts at 0, ends at 1 and never goes backwards', () => {
  assert.ok(Math.abs(flightShape(0)) < 1e-9 && Math.abs(flightShape(1) - 1) < 1e-9);
  for (let t = 0; t < 1; t += 0.01) assert.ok(flightShape(Math.min(1, t + 0.01)) > flightShape(t));
});
test('timeShare undoes flightShape', () => { for (const t of [0.05, 0.3, 0.5, 0.97]) assert.ok(Math.abs(timeShare(flightShape(t)) - t) < 1e-6); });
test('waits at the origin until takeoff', () => { const p = positionAt(plan, path, newTrip(), T); assert.equal(p.phase, 'waiting'); assert.equal(p.km, 0); });
test('runs from actual takeoff and stops at the destination', () => {
  const trip = takeOff(newTrip(), T);
  assert.ok(Math.abs(positionAt(plan, path, trip, T + 210 * MIN).minutesLeft - 210) < 1e-6);
  const end = positionAt(plan, path, trip, T + 900 * MIN);
  assert.equal(end.phase, 'arrived'); assert.equal(end.kmLeft, 0);
});
test('when GPS drops, the estimate carries on from the last fix', () => {
  const at = T + 100 * MIN, trip = applyFix(plan, path, takeOff(newTrip(), T), fixAt(2500, at));
  assert.equal(positionAt(plan, path, trip, at + 1000).gps, true);
  const p = positionAt(plan, path, trip, at + GPS_FRESH + 1);
  assert.equal(p.gps, false);
  assert.ok(p.km > 2500 && p.km < 2530, String(p.km));
});
test('GPS at flying speed starts the trip by itself; a parked phone does not', () => {
  assert.ok(applyFix(plan, path, newTrip(), fixAt(400, T)).takeoff < T);
  assert.equal(applyFix(plan, path, newTrip(), fixAt(0, T, { speed: 3 })).takeoff, null);
});
test('ignores GPS far from the route, and poor fixes', () => {
  const trip = takeOff(newTrip(), T);
  const far = applyFix(plan, path, trip, { ...fixAt(0, T), pos: [151, -33] });
  assert.equal(far.farAway, true); assert.equal(far.clock, T); assert.equal(far.fix, null);
  assert.equal(applyFix(plan, path, trip, fixAt(2000, T, { accuracy: 90000 })), trip);
});
test('estimated position stays on the route', () => { const p = positionAt(plan, path, takeOff(newTrip(), T), T + 60 * MIN); assert.ok(distance(p.pos, pointAt(path, p.km)) < 0.01); });
