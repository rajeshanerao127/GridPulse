# GridPulse

State-level electricity demand forecasts for India. Your trained Linear Regression models run in the browser,
fed by a live Open-Meteo weather forecast. Static site plus one optional serverless function. Built for Vercel.

## Pages

| Page | URL | Was | What it does |
|---|---|---|---|
| Overview | `/` | new | National demand tomorrow, 14-day national chart, states ranked, K-means state groups |
| Live Map | `/map/` | new | Leaflet map: circles sized by demand, coloured by demand, weather effect or temperature. Hover, click, zoom, pan, play through 14 days, auto-refresh |
| Demand Forecast | `/forecast/` | Forecast | 7 or 14 day forecast for one state, error band, normal-weather line, festival markers, temperature strip, daily table, all-state ranking |
| Scenario Planner | `/scenarios/` | What if | Set date, temperature, rain, festival, holiday, lockdown. Step-by-step contribution and demand-vs-temperature curve |
| Long-term Outlook | `/outlook/` | Outlook | 12-month outlook under normal weather, optional growth trend, month table |
| State Analytics | `/analytics/` | Insights | Rank states by heat, weekend, festival, growth or accuracy. Per-state drivers, heat response, back-test |
| Model & Data | `/model/` | Method | How the model works, data sources, limits, accuracy by state |

All previous features are kept. The state selector in the top bar applies to every page and is saved in the URL (`?state=Kerala`).

## 1. Use your own model first
`data/model.js` is a **demo model from synthetic data** (a banner says so). Replace it:
1. Run the notebook up to cell **13c "Export the model for the GridPulse website"**.
2. Download the `model.js` it creates (also saved in Drive under `GridPulse/web/`).
3. Put it in `data/`, replacing the demo file. The file must be named exactly `model.js`.

## 2. Run locally
```
npm run dev          # serves http://localhost:3000 (uses npx serve, no install needed)
```
Or double-click `index.html`; it also works from `file://` (pages then load as normal links).
Without Vercel there is no `/api/weather`, so the site calls Open-Meteo directly. That is expected.

## 3. Deploy to Vercel
1. Push this folder to a GitHub repo (or run `npx vercel` inside it).
2. Import the repo in Vercel. Framework preset: **Other**. No build command, no output directory.
3. Done. `vercel.json` sets clean URLs, security headers (CSP, nosniff, frame-deny) and caching.
4. Optional: add `OPEN_METEO_API_KEY` in Project Settings, Environment Variables, if you buy the commercial Open-Meteo plan. The key stays on the server.

`api/weather.js` proxies Open-Meteo and caches for 15 minutes at the edge, so many visitors share one upstream call
and you avoid rate limits. If it is unavailable the browser falls back to Open-Meteo directly, then to normal-season weather.

## Settings
`js/config.js`: weather endpoints, refresh interval (default 15 minutes), map tile URLs.
If you change tile or weather hosts, also update `connect-src` / `img-src` in `vercel.json`.

## Changing pages
Pages are generated from one template: edit `scripts/build-pages.mjs`, then `npm run pages`.

## Libraries (all bundled in the repo, no CDN at runtime)
| Library | Version | Licence | Install command used |
|---|---|---|---|
| D3 | 7.8.5 | ISC | `vendor/d3.min.js` |
| Leaflet | 1.9.4 | BSD-2 | `npm i leaflet@1.9.4` |
| Geist and Geist Mono (fonts) | variable | OFL | `npm i @fontsource-variable/geist @fontsource-variable/geist-mono` |
| Lucide icons | inlined in `js/icons.js` | ISC | `npm i lucide-static` |
| India outline (`data/geo.js`) | Natural Earth via world-atlas | Public domain | `npm i world-atlas topojson-client` |

## Tests
`npm run test:api` checks the Vercel function offline.

## Limits to know before you go live
- **Map tiles.** Default tiles are CARTO basemaps on OpenStreetMap data (free with attribution, not for heavy or commercial use). Swap in a keyed provider in `js/config.js` for production traffic.
- **Weather licence.** Open-Meteo's free API is for non-commercial use (CC BY 4.0). Fine for a course project; buy a plan before commercial use.
- **Borders.** The outline and tiles are indicative. India requires official boundaries for some publications; use a licensed boundary source if that applies to you.
- **Model.** Weather and calendar only, trained to a fixed date, one city's weather per state, national holidays only.
