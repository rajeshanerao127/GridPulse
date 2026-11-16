/* Offline test of the Vercel weather function with a stubbed fetch. Run: node scripts/test-api.mjs */
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const handler = createRequire(import.meta.url)("../api/weather.js");
const mkRes = () => { const r = { code: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(b) { this.body = b; return this; } }; return r; };
let calls = [];
globalThis.fetch = async url => { calls.push(String(url)); return { ok: true, status: 200, text: async () => JSON.stringify([{ daily: { time: ["2026-01-01"] } }]) }; };

let r = mkRes(); await handler({ method: "GET", query: { latitude: "19.08,28.6", longitude: "72.88,77.2", forecast_days: "99" } }, r);
assert.equal(r.code, 200); assert.match(r.headers["Cache-Control"], /s-maxage=900/); assert.match(calls[0], /forecast_days=16/); assert.match(calls[0], /^https:\/\/api\.open-meteo\.com/);
r = mkRes(); await handler({ method: "GET", query: { latitude: "x", longitude: "1" } }, r); assert.equal(r.code, 400);
r = mkRes(); await handler({ method: "GET", query: { latitude: "95", longitude: "1" } }, r); assert.equal(r.code, 400);
r = mkRes(); await handler({ method: "POST", query: {} }, r); assert.equal(r.code, 405);
process.env.OPEN_METEO_API_KEY = "secret"; calls = []; r = mkRes(); await handler({ method: "GET", query: { latitude: "1", longitude: "2" } }, r);
assert.match(calls[0], /^https:\/\/customer-api\.open-meteo\.com.*apikey=secret/);
globalThis.fetch = async () => ({ ok: false, status: 429, text: async () => "" }); r = mkRes(); await handler({ method: "GET", query: { latitude: "1", longitude: "2" } }, r); assert.equal(r.code, 429);
globalThis.fetch = async () => { throw new Error("down"); }; r = mkRes(); await handler({ method: "GET", query: { latitude: "1", longitude: "2" } }, r); assert.equal(r.code, 504);
console.log("api/weather.js: all checks passed");
