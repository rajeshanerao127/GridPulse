/* Vercel serverless function: GET /api/weather?latitude=..&longitude=..&forecast_days=16
   Proxies Open-Meteo, caches at the edge for 15 minutes, and keeps an optional API key on the server.
   Set OPEN_METEO_API_KEY in Vercel project settings to use the commercial endpoint. */
const DAILY = "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum";
const list = (v, max) => {
  const a = String(v || "").split(",").map(Number);
  return a.length && a.length <= max && a.every(n => Number.isFinite(n)) ? a : null;
};

module.exports = async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const lat = list(req.query.latitude, 60), lon = list(req.query.longitude, 60);
  if (!lat || !lon || lat.length !== lon.length) return res.status(400).json({ error: "latitude and longitude must be equal-length lists of numbers (max 60)" });
  if (lat.some(n => Math.abs(n) > 90) || lon.some(n => Math.abs(n) > 180)) return res.status(400).json({ error: "coordinates out of range" });
  const days = Math.min(16, Math.max(1, parseInt(req.query.forecast_days, 10) || 16));
  const key = process.env.OPEN_METEO_API_KEY;
  const base = key ? "https://customer-api.open-meteo.com/v1/forecast" : "https://api.open-meteo.com/v1/forecast";
  const url = `${base}?latitude=${lat.join(",")}&longitude=${lon.join(",")}&daily=${DAILY}&forecast_days=${days}&timezone=Asia%2FKolkata` + (key ? `&apikey=${encodeURIComponent(key)}` : "");
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { signal: ctl.signal }); clearTimeout(to);
    const body = await r.text();
    if (!r.ok) return res.status(r.status === 429 ? 429 : 502).json({ error: "Upstream weather service error", status: r.status });
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
    return res.status(200).send(body);
  } catch (e) {
    return res.status(504).json({ error: "Weather service unreachable" });
  }
};
