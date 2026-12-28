import { clamp, pointAt, headingAt, project } from './geo.js';

const MIN = 60000;
export const GPS_FRESH = 60000;

// How much of the distance is covered (0 to 1) once this share of the flight time (0 to 1) has passed.
export function flightShape(t) {
  // TODO(human): planes are slower while climbing and descending. This assumes one steady speed.
  return t;
}

// The reverse of flightShape: which share of the time matches this share of the distance.
export function timeShare(d) {
  let lo = 0, hi = 1;
  if (d <= 0) return 0;
  if (d >= 1) return 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; flightShape(m) < d ? lo = m : hi = m; }
  return (lo + hi) / 2;
}

// Typical minutes for a direct flight, for sources that give no times.
export const typicalMinutes = km => Math.round((km / 850 * 60 + 27) / 5) * 5;

const rampOf = minutes => Math.min(25, minutes * 0.3);

export function altitudeAt(plan, t) {
  const cruise = plan.cruiseFt ?? Math.min(36000, 8000 + plan.minutes * 300), ramp = rampOf(plan.minutes) / plan.minutes;
  const s = clamp(Math.min(t, 1 - t) / ramp, 0, 1);
  return cruise * Math.sin(s * Math.PI / 2);
}

export const newTrip = () => ({ takeoff: null, clock: null, fix: null, farAway: false });

export const takeOff = (trip, at) => ({ ...trip, takeoff: at, clock: at });

// A GPS fix sets trip.clock, the takeoff time that would put the estimate exactly here.
// When GPS drops, the estimate carries on from the same place.
export function applyFix(plan, path, trip, fix) {
  if (!(fix.accuracy <= 5000)) return trip;
  const { km, off } = project(path, fix.pos);
  if (off > 800) return { ...trip, farAway: true };
  const next = { ...trip, farAway: false, fix: { ...fix, km } };
  const flying = fix.speed > 70;
  if (!trip.takeoff && !flying) return next;
  next.clock = fix.at - timeShare(km / path.km) * plan.minutes * MIN;
  next.takeoff ??= next.clock;
  return next;
}

export function positionAt(plan, path, trip, now) {
  const { fix } = trip;
  const gps = !!fix && now - fix.at < GPS_FRESH;
  const t = trip.clock == null ? 0 : clamp((now - trip.clock) / (plan.minutes * MIN), 0, 1);
  const km = path.km * flightShape(t);
  const h = 1e-3, a = clamp(t, h, 1 - h);
  const kmh = trip.clock == null || t >= 1 ? 0 : (flightShape(a + h) - flightShape(a - h)) / (2 * h) * path.km / (plan.minutes / 60);
  return {
    gps, t, km,
    pos: gps ? fix.pos : pointAt(path, km),
    heading: gps && fix.heading != null && fix.speed > 20 ? fix.heading : headingAt(path, km),
    kmLeft: path.km - km,
    minutesLeft: (1 - t) * plan.minutes,
    arrival: trip.clock == null ? null : trip.clock + plan.minutes * MIN,
    kmh: gps && fix.speed != null ? fix.speed * 3.6 : kmh,
    speedFromGps: gps && fix.speed != null,
    feet: gps && fix.altitude != null ? fix.altitude * 3.28084 : trip.clock == null ? 0 : altitudeAt(plan, t),
    altitudeFromGps: gps && fix.altitude != null,
    phase: trip.takeoff == null ? 'waiting' : t >= 1 ? 'arrived' : 'flying',
  };
}

// Is a plane seen live really this flight, or the same flight number on another day?
// Works out when it must have taken off and compares that with the trip or the flight date.
export function isThisFlight(plan, path, trip, seen, dayOf) {
  if (seen.ground || !(seen.kmh > 250)) return false;
  const { km, off } = project(path, seen.pos);
  if (off > 800) return false;
  const left = seen.at - timeShare(km / path.km) * plan.minutes * MIN;
  return trip.takeoff ? Math.abs(left - trip.takeoff) < 3 * 60 * MIN : dayOf(left) === plan.date;
}
