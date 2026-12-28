# Offline flight tracker: design (approved 2026-12-23, "Build it for phone")

**Why:** watch your own flight's progress on your phone with no wifi.

**What:** a phone web app, installed to the home screen.
- Before: enter flight number, destination and date; check the match; download. The app confirms it works offline.
- On board: tap "We took off". Globe map, time left, distance, speed, altitude, what is below. Always labelled GPS or Estimated.
- The estimate runs from actual takeoff. GPS fixes correct it; when GPS drops, it continues from the last fix.

**Sources, in order:** FlightAware AeroAPI (own key), adsbdb, adsb.lol route files, airports typed in by hand.
With no planned route, draw the shortest path and say so.

**Approaches:** phone web app (picked: GPS, no app store); laptop app (mostly estimates); native app (store accounts, more work).

**Not included:** accounts, alerts, tracking other people's flights.

**Constraints:** installing and GPS need HTTPS. The FlightAware key stays on the server, with a daily call cap.
FlightAware often cannot decode planned routes that are not entirely in US airspace.
