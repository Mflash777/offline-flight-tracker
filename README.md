# Offline flight tracker

Look up your flight at home, download it, and watch it on your phone with no wifi.

## Try it on this computer
`npm start`, then open http://localhost:8780. Needs Node 22.15 or newer. `npm test` runs the tests.

## Put it on your phone
Phones only allow offline apps and GPS on a secure (https) address, so the app needs a small web host.
Render hosts everything, including live positions, from a **private** GitHub repository. `render.yaml` has the settings.

1. Sign in at https://render.com with GitHub and give it access to this repository only.
2. Choose New, then Blueprint, pick the repository and approve it.
3. When it says Live, copy the address ending in `.onrender.com`. Each push to `main` updates it.

The free plan sleeps after 15 minutes without visitors, so the first search can take about a minute. Downloaded flights do not need the server.
GitHub Pages is also possible with a public repository or GitHub Pro: run the workflow in `.github/workflows/pages.yml` by hand and set the `FLIGHT_SERVER` variable to the Render address.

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
