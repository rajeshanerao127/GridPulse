/* GridPulse runtime settings. Edit here, no other file needs to change. */
window.GP_CONFIG = {
  // Weather: the site tries the proxy first (a Vercel function that caches and hides your API key),
  // then falls back to Open-Meteo directly, then to normal-season weather.
  weatherProxy: "/api/weather",
  weatherDirect: "https://api.open-meteo.com/v1/forecast",
  refreshMinutes: 15,
  // Map: any XYZ raster tiles. Swap the URLs for MapTiler, Stadia or Mapbox if you add a key.
  tiles: {
    light: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    dark: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    subdomains: "abc",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }
};
