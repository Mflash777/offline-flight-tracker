# Build plan

Zero-dependency Node server plus a static web app. d3-geo is vendored for the globe.

| Unit | File | Proven by |
|---|---|---|
| Map and airport data | `scripts/build-data.mjs` | files load, polygons wound correctly |
| Lookup across sources | `lib/lookup.js`: `lookup({flight,to,date}, {fetch,key,airports,now})` | `test/lookup.test.js` |
| Route geometry | `public/geo.js`: `buildPath`, `pointAt`, `project` | `test/geo.test.js` |
| Position estimate | `public/estimate.js`: `flightShape`, `positionAt`, `applyFix` | `test/estimate.test.js` |
| Server | `server.js` | `test/server.test.js` |
| Screens and map | `public/app.js`, `public/map.js` | browser check |
| Offline | `public/sw.js`, `public/assets.js` | server stopped, page reloaded |

**Review focus:** Pacific date line crossing; no route found; wrong destination for a flight number; GPS far from the route; GPS lost mid-flight.
