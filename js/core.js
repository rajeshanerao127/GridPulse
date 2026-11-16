/* GridPulse core: turns the exported linear models into predictions, insights and outlooks.
   Pure functions, no DOM, so they can be unit-tested in Node and reused in the page. */
(function (root) {
  "use strict";
  const SEASONS = ["winter", "summer", "monsoon", "post_monsoon"];
  const seasonOf = m => (m === 12 || m <= 2) ? "winter" : m <= 5 ? "summer" : m <= 9 ? "monsoon" : "post_monsoon";
  const parseISO = s => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmtISO = dt => dt.toISOString().slice(0, 10);
  const addDays = (iso, n) => fmtISO(new Date(parseISO(iso).getTime() + n * 864e5));
  const todayISO = () => { const n = new Date(); return fmtISO(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); };

  function dayInfo(M, iso) {
    const dt = parseISO(iso), dow = (dt.getUTCDay() + 6) % 7, month = dt.getUTCMonth() + 1, cal = M.calendar[iso] || {};
    return { iso, dt, dow, month, weekend: dow >= 5 ? 1 : 0, holiday: cal.h ? 1 : 0, festival: cal.f ? 1 : 0,
             holidayName: cal.n || "", season: seasonOf(month) };
  }

  // Build the exact feature row the notebook used (same names, same encoding).
  function makeFeatures(M, spec) {
    const t0 = parseISO(M.meta.t0);
    let t = spec.t != null ? spec.t : (spec.dt - t0) / 864e5 / 365.25;
    if (!spec.extendTrend) t = Math.min(t, M.meta.t_max);
    const cdd = spec.cdd != null ? spec.cdd : Math.max(spec.tmean - 24, 0);
    const f = { tmean: spec.tmean, tmax: spec.tmax, cdd, precip: spec.precip, is_weekend: spec.dow >= 5 ? 1 : 0,
      is_holiday: spec.holiday ? 1 : 0, is_festival: spec.festival ? 1 : 0, lockdown: spec.lockdown ? 1 : 0, t_years: t };
    SEASONS.slice(1).forEach(s => { f["season_" + s] = spec.season === s ? 1 : 0; });
    for (let d = 1; d <= 6; d++) f["dow_" + d] = spec.dow === d ? 1 : 0;
    return f;
  }

  function predictRow(M, state, f) {
    const s = M.states[state]; let y = s.intercept;
    for (let i = 0; i < M.meta.feats.length; i++) y += s.coef[i] * (f[M.meta.feats[i]] - s.mean[i]) / s.scale[i];
    return Math.max(0, y);
  }

  const clim = (M, state, month) => { const c = M.states[state].clim, i = month - 1; return { tmean: c.tmean[i], tmax: c.tmax[i], precip: c.precip[i], cdd: c.cdd[i] }; };

  // Forecast for one state given weather days [{iso,tmean,tmax,tmin,precip}]
  function forecastState(M, state, days, opts = {}) {
    const rmse = M.states[state].rmse_B;
    return days.map(w => {
      const info = dayInfo(M, w.iso), base = { dt: info.dt, dow: info.dow, season: info.season, holiday: info.holiday, festival: info.festival, lockdown: 0, extendTrend: !!opts.extendTrend };
      const pred = predictRow(M, state, makeFeatures(M, { ...base, tmean: w.tmean, tmax: w.tmax, precip: w.precip }));
      const c = clim(M, state, info.month);
      const normal = predictRow(M, state, makeFeatures(M, { ...base, tmean: c.tmean, tmax: c.tmax, precip: c.precip, cdd: c.cdd }));
      return { ...w, info, pred, normal, lo: Math.max(0, pred - rmse), hi: pred + rmse, weatherEffect: pred - normal };
    });
  }

  // What-if: one day, free inputs.
  function whatIf(M, state, o) {
    const info = dayInfo(M, o.iso);
    const spec = { dt: info.dt, dow: o.weekend == null ? info.dow : (o.weekend ? 6 : Math.min(info.dow, 4)), season: info.season,
      holiday: o.holiday, festival: o.festival, lockdown: o.lockdown, tmean: o.tmean, tmax: o.tmax, precip: o.precip, extendTrend: !!o.extendTrend };
    return predictRow(M, state, makeFeatures(M, spec));
  }

  // Heat-response curve: demand across temperatures, everything else fixed.
  function heatCurve(M, state, o, lo = 10, hi = 45, step = 1) {
    const out = [];
    for (let t = lo; t <= hi; t += step) out.push({ t, mu: whatIf(M, state, { ...o, tmean: t, tmax: t + (o.range || 6) }) });
    return out;
  }

  // Plain-language effects, measured by changing one input of the model at a time.
  function insights(M, state) {
    const s = M.states[state], yr = M.meta.t_max;
    const ref = { dt: parseISO("2023-04-12"), dow: 2, season: "summer", holiday: 0, festival: 0, lockdown: 0, tmean: 30, tmax: 36, precip: 0, t: yr };
    const P = o => predictRow(M, state, makeFeatures(M, { ...ref, ...o })), base = P({});
    const heat = P({ tmean: 31, tmax: 37 }) - base;
    const sunday = P({ dow: 6 }) - base;
    const festival = P({ festival: 1, holiday: 1 }) - base;
    const lock = P({ lockdown: 1 }) - base;
    const growth = P({ t: yr + 1, extendTrend: true }) - base;
    const rain = P({ precip: 20 }) - base;
    const pct = v => base > 0 ? v / base * 100 : 0;
    return { base, heatMU: heat, heatPct: pct(heat), weekendPct: pct(sunday), festivalPct: pct(festival), lockdownPct: pct(lock),
             growthPct: pct(growth), rainPct: pct(rain), r2: s.r2_B, rmse: s.rmse_B, rmseLag1: s.rmse_lag1, r2A: s.r2_A, rmseA: s.rmse_A };
  }

  // Twelve-month outlook under normal (climatological) weather.
  function outlook(M, state, startISO, months = 12, extendTrend = false) {
    const s = M.states[state], out = [];
    let y = parseISO(startISO).getUTCFullYear(), m = parseISO(startISO).getUTCMonth() + 1;
    for (let k = 0; k < months; k++) {
      const n = new Date(Date.UTC(y, m, 0)).getUTCDate(); let sum = 0;
      for (let d = 1; d <= n; d++) {
        const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, info = dayInfo(M, iso), c = clim(M, state, m);
        sum += predictRow(M, state, makeFeatures(M, { dt: info.dt, dow: info.dow, season: info.season, holiday: info.holiday, festival: info.festival, lockdown: 0,
          tmean: c.tmean, tmax: c.tmax, precip: c.precip, cdd: c.cdd, extendTrend }));
      }
      const ly = lastYearMonth(s, m);
      out.push({ y, m, avg: sum / n, total: sum, days: n, lastObserved: ly });
      m++; if (m > 12) { m = 1; y++; }
    }
    return out;
  }
  function lastYearMonth(s, m) { // average MU/day in that month during the latest year that has it
    for (let i = s.monthly.years.length - 1; i >= 0; i--) { const v = s.monthly.vals[i][m - 1]; if (v != null) return { year: s.monthly.years[i], avg: v }; }
    return null;
  }

  const api = { SEASONS, seasonOf, parseISO, fmtISO, addDays, todayISO, dayInfo, makeFeatures, predictRow, clim, forecastState, whatIf, heatCurve, insights, outlook, lastYearMonth };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GP = api;
})(typeof window !== "undefined" ? window : globalThis);
