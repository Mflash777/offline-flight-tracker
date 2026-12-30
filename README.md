# Offline flight tracker

Look up your flight at home, download it, and watch it on your phone with no wifi.

## Try it on this computer
`npm start`, then open http://localhost:8780. Needs Node 22.15 or newer. `npm test` runs the tests.

## Put it on your phone
Phones only allow offline apps and GPS on a secure (https) address, so the app needs a small web host.
GitHub Pages hosts the app. Every push to `main` runs the tests and publishes it (`.github/workflows/pages.yml`).

1. In the repository on GitHub: Settings, Pages, and set Source to **GitHub Actions**. Free accounts need the repository to be public for this.
2. The address is https://mflash777.github.io/offline-flight-tracker/

There it can look up routes, download flights and work offline. Live positions and military aircraft need the small server in `server.js`, because the live services do not let web pages read them directly:

1. Sign in at https://render.com with GitHub, choose New, then Blueprint, and pick this repository. `render.yaml` has the settings.
2. Copy the address ending in `.onrender.com`.
3. In the repository on GitHub: Settings, Secrets and variables, Actions, Variables. Add `FLIGHT_SERVER` with that address, then run the publish workflow again from the Actions tab.

Render's free plan sleeps after 15 minutes without visitors, so live positions can take about a minute to start.

Then, on your phone:

1. Open the address on your phone.
2. iPhone: Share, then Add to Home Screen. Android: browser menu, then Install or Add to Home screen.
3. Open it from the home screen **before** you download a flight. On iPhone the home screen app keeps its own storage.
4. Download the flight, turn on airplane mode, and open it once at home to check.

## Planned routes from FlightAware (optional)
Without a key you get the airports from free sources and the shortest path between them.
With a FlightAware AeroAPI key you also get times and, when available, the planned waypoints.
Copy `.env.example` to `.env` and add the key, or set `FLIGHTAWARE_KEY` on your host. Keep the key out of any public repository.
Anyone with your app's address can use up lookups, so `FLIGHTAWARE_DAILY_LIMIT` caps them.

## Data
Map: Natural Earth. Airports: OurAirports. Routes: FlightAware, adsbdb, adsb.lol. City lights and ground colour: NASA Earth Observatory. Time zones: tz-lookup (CC0). Font: Geist (Open Font License). Globe: d3-geo (ISC). 3D view: three.js (MIT).
The view from the plane uses the real sun position and real city lights. The clouds are decoration, and the camera sits much higher than a real one.
Not for navigation.

## Live tracking

When there is internet, the app follows the real plane using public receiver networks (adsb.lol, then adsb.fi), about every 10 seconds. The server sends at most one request a second and shares answers between viewers. Coverage is missing over oceans and near the ground. When the signal or internet drops, the estimate carries on from the last position. Check each network's terms before running this for many people.

Military aircraft come from adsb.lol's public list, so only those that broadcast a position appear.

`public/planes.js` holds the plane types and their measurements. To add one, add a row there.
