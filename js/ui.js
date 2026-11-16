"use strict";
/* Shared state, formatters and small UI helpers. Pages and app.js read everything from window.GPApp. */
(function () {
  const M = window.GRIDPULSE, G = window.GP;
  if (!M || !M.states) return; // app.js shows a clear message when the model file is missing

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f0 = d3.format(",.0f"), f1 = d3.format(",.1f"), sgn = d3.format("+.1f");
  const pct1 = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%";
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dFmt = iso => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(G.parseISO(iso));
  const dLong = iso => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(G.parseISO(iso));
  const dShort = iso => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(G.parseISO(iso));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };

  const icon = (n, size = 18, cls = "ico") => `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(window.GP_ICONS || {})[n] || ""}</svg>`;

  /* ---------- model data ---------- */
  const names = Object.keys(M.states).sort();
  const WORDS = { log_mean: "size", cv_pct: "volatility", weekend_ratio: "weekend level", summer_winter: "summer rise", monsoon_ratio: "monsoon level", temp_sensitivity: "heat link", growth_pct_yr: "growth", renew_share: "renewables", coal_share: "coal share", hydro_share: "hydro share", gas_share: "gas share", solar_share: "solar share", wind_share: "wind share", nuclear_share: "nuclear share" };
  const pretty = a => String(a).replace(/[a-z_]+/g, w => WORDS[w] || w);
  names.forEach(s => { M.states[s].archetype = pretty(M.states[s].archetype); });
  const archs = [...new Set(names.map(s => M.states[s].archetype))].sort();
  const archColor = a => `var(--c${(Math.max(0, archs.indexOf(a)) % 5) + 1})`;
  const archHex = a => cssVar(`--c${(Math.max(0, archs.indexOf(a)) % 5) + 1}`);

  const TODAY = G.todayISO(), TOMORROW = G.addDays(TODAY, 1);
  const S = { sel: names.includes("Maharashtra") ? "Maharashtra" : names[0], weather: null, source: "pending", fc: {}, ins: {}, extend: false, fetched: null, err: "" };

  const computeForecasts = () => { S.fc = {}; names.forEach(s => { S.fc[s] = G.forecastState(M, s, S.weather[s].slice(0, 14), { extendTrend: S.extend }); }); };
  const dayOf = (st, iso) => (S.fc[st] || []).find(d => d.iso === iso);
  const tomOf = st => dayOf(st, TOMORROW) || (S.fc[st] || [])[1] || (S.fc[st] || [])[0];
  const totalFor = iso => names.reduce((a, s) => a + (dayOf(s, iso)?.pred || 0), 0);
  const insOf = st => (S.ins[st] ||= G.insights(M, st));
  const nextWeekday = (iso, dow) => { let d = iso; for (let i = 0; i < 8; i++) { if (G.dayInfo(M, d).dow === dow) return d; d = G.addDays(d, 1); } return iso; };

  /* ---------- tooltip ---------- */
  const tip = () => $("tip");
  const showTip = (ev, html) => {
    const t = tip(); t.innerHTML = html; t.style.opacity = 1; t.style.transform = "none";
    const r = t.getBoundingClientRect(); let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14; if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
    t.style.left = Math.max(8, x) + "px"; t.style.top = Math.max(8, y) + "px";
  };
  const hideTip = () => { const t = tip(); if (t) { t.style.opacity = 0; t.style.transform = "translateY(4px)"; } };

  /* ---------- charts ---------- */
  function mkSvg(el, h, m) {
    el.innerHTML = ""; const W = Math.max(280, el.clientWidth || 640);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${h}`).attr("role", "img");
    return { svg, W, H: h, w: W - m.l - m.r, h: h - m.t - m.b, g: svg.append("g").attr("transform", `translate(${m.l},${m.t})`) };
  }
  const heatScale = () => d3.scaleLinear().domain([12, 24, 32, 40]).range(isDark() ? ["#5f93c4", "#cfc9ad", "#e59a43", "#d8503a"] : ["#8db8de", "#e9e3c9", "#f0a24a", "#cf3f2b"]).clamp(true);
  const textOn = c => d3.hsl(c).l > 0.58 ? "#10202e" : "#ffffff";
  const EASE = d3.easeCubicOut;
  /* draw a line from left to right once, then clear the dash so hover and resize behave normally */
  function drawIn(path, dur = 700) {
    if (reduced()) return;
    const node = path.node(); if (!node || !node.getTotalLength) return; const L = node.getTotalLength();
    path.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L).transition().duration(dur).ease(EASE).attr("stroke-dashoffset", 0).on("end", () => path.attr("stroke-dasharray", null).attr("stroke-dashoffset", null));
  }
  function fadeIn(sel, dur = 500, delay = 0) { if (reduced()) return; sel.style("opacity", 0).transition().delay(delay).duration(dur).ease(EASE).style("opacity", null); }

  /* one rect per run of consecutive weekend days, so bands have no seams */
  function weekendBands(g, days, x, h) {
    let run = null; const runs = [];
    days.forEach(d => { if (d.info.weekend) { if (!run) runs.push(run = { a: d.iso, b: d.iso }); else run.b = d.iso; } else run = null; });
    runs.forEach(r => g.append("rect").attr("x", x(r.a) - 3).attr("width", x(r.b) - x(r.a) + x.bandwidth() + 6).attr("y", 0).attr("height", h).attr("rx", 6).style("fill", "var(--raised)"));
  }

  /* ---------- counters ---------- */
  function countUp(el, to, fmt = f0, dur = 700) {
    if (!el) return;
    const from = reduced() ? to : (el._v == null ? 0 : el._v); el._v = to;
    if (from === to || reduced()) { el.textContent = fmt(to); return; }
    const t0 = performance.now(); cancelAnimationFrame(el._raf);
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) el._raf = requestAnimationFrame(step); };
    el._raf = requestAnimationFrame(step);
  }

  /* ---------- skeleton and toast ---------- */
  const skeleton = kind => ({
    page: `<span class="sk t"></span><span class="sk s" style="margin-top:12px"></span><div class="grid-kpi" style="margin-top:24px">${'<span class="sk k"></span>'.repeat(4)}</div><span class="sk c"></span>`,
    map: `<span class="sk t"></span><span class="sk s" style="margin:12px 0 24px"></span><span class="sk r"></span>`,
    split: `<span class="sk t"></span><span class="sk s" style="margin:12px 0 24px"></span><div class="cols"><span class="sk r"></span><span class="sk r"></span></div>`
  }[kind] || "");
  function toast(msg, ms = 3200) {
    const box = $("toasts"), t = document.createElement("div"); t.className = "toast"; t.textContent = msg; box.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 240); }, ms);
  }

  const kpi = (id, label) => `<div class="card kpi"><span class="l">${label}</span><span class="v" id="${id}">–</span><span class="d" id="${id}d">&nbsp;</span></div>`;

  window.GPApp = { M, G, S, names, archs, archColor, archHex, pages: {}, $, esc, f0, f1, sgn, pct1, MONTHS, dFmt, dLong, dShort, reduced, cssVar, isDark, icon,
    TODAY, TOMORROW, computeForecasts, dayOf, tomOf, totalFor, insOf, nextWeekday, showTip, hideTip, mkSvg, heatScale, textOn, weekendBands, drawIn, fadeIn, countUp, skeleton, toast, kpi, select: null };
})();
