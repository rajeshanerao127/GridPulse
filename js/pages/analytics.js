"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, names, archs, archColor, $, esc, f0, f1, sgn, pct1, dFmt, TODAY, mkSvg, drawIn, fadeIn, showTip, hideTip, insOf, nextWeekday } = A;
  let metric = "heat";
  const METRICS = {
    heat: { label: "Heat", title: "Extra demand for each +1 °C on a hot weekday (% of demand)", v: i => i.heatPct, fmt: v => pct1(v) },
    weekend: { label: "Weekend", title: "Sunday compared with a weekday, same weather (%)", v: i => i.weekendPct, fmt: v => pct1(v) },
    festival: { label: "Festival", title: "Festival day compared with a normal day (%)", v: i => i.festivalPct, fmt: v => pct1(v) },
    growth: { label: "Growth", title: "Change in demand per year from the long-run trend (%)", v: i => i.growthPct, fmt: v => pct1(v) },
    accuracy: { label: "Accuracy", title: "How much of the day-to-day variation the weather and calendar model explains (R²)", v: i => i.r2 ?? 0, fmt: v => v.toFixed(2) }
  };

  A.pages.analytics = {
    title: "State Analytics", skeleton: "split",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow">${names.length} states</p><h1>What drives demand in each state</h1><p class="sub">Each effect is measured by changing one input of the state's model and holding the rest fixed. Select a bar to open that state.</p></div></div>
      <div class="seg metric-tabs" id="metricTabs" role="group" aria-label="Effect to compare"></div>
      <section class="card" aria-labelledby="rankTitle"><div class="card-h"><h3 id="rankTitle"></h3><div class="legend" id="archLegend"></div></div><div class="chart" id="rankChart"></div></section>
      <div class="sec-h"><h2 id="stTitle"></h2><span class="group-chip fine" id="stGroup"></span></div>
      <div class="drivers num" id="drivers"></div>
      <div class="two mt">
        <section class="card"><div class="card-h"><h3>Heat response</h3><span class="fine">A typical weekday</span></div><div class="chart" id="insHeat"></div></section>
        <section class="card"><div class="card-h"><h3>Back-test on unseen days</h3><div class="legend"><span><i style="border-color:var(--ink)"></i>Actual</span><span><i style="border-color:var(--accent);border-top-width:3px"></i>Model</span></div></div><div class="chart" id="insBack"></div><p class="fine" id="backNote" style="margin-top:12px"></p></section>
      </div>`,
    mount() { },
    render(o = {}) {
      $("metricTabs").innerHTML = Object.entries(METRICS).map(([k, m]) => `<button type="button" data-m="${k}" aria-pressed="${k === metric}">${m.label}</button>`).join("");
      $("metricTabs").querySelectorAll("button").forEach(b => b.onclick = () => { metric = b.dataset.m; A.rerender({ animate: true }); });
      const mt = METRICS[metric]; $("rankTitle").textContent = mt.title;
      $("archLegend").innerHTML = archs.map(a => `<span><i class="sq" style="background:${archColor(a)}"></i>${esc(a)}</span>`).join("");
      const rows = names.map(s => ({ s, v: mt.v(insOf(s)) })).sort((a, b) => b.v - a.v), rh = 24, m = { l: 160, r: 60, t: 4, b: 4 };
      const { svg, w, h, g } = mkSvg($("rankChart"), rows.length * rh + m.t + m.b, m); svg.attr("aria-label", mt.title);
      const x = d3.scaleLinear().domain([Math.min(0, d3.min(rows, d => d.v)), Math.max(0.0001, d3.max(rows, d => d.v))]).range([0, w]), y = d3.scaleBand().domain(rows.map(r => r.s)).range([0, h]).padding(0.25), x0 = x(0);
      rows.forEach(r => { const row = g.append("g").style("cursor", "pointer").on("click", () => A.select(r.s, true));
        const bar = row.append("rect").attr("x", Math.min(x0, x(r.v))).attr("width", Math.max(2, Math.abs(x(r.v) - x0))).attr("y", y(r.s)).attr("height", y.bandwidth()).attr("rx", 4).style("fill", archColor(M.states[r.s].archetype)).style("opacity", r.s === S.sel ? 1 : 0.62);
        if (o.animate && !A.reduced()) bar.attr("width", 0).transition().duration(600).delay(rows.indexOf(r) * 14).ease(d3.easeCubicOut).attr("width", Math.max(2, Math.abs(x(r.v) - x0)));
        row.append("text").attr("x", -8).attr("y", y(r.s) + y.bandwidth() / 2 + 4).attr("text-anchor", "end").style("font", `${r.s === S.sel ? 500 : 400} 13px var(--font)`).style("fill", r.s === S.sel ? "var(--ink)" : "var(--ink2)").text(r.s.length > 22 ? r.s.slice(0, 20) + "…" : r.s);
        row.append("text").attr("x", Math.max(x0, x(r.v)) + 6).attr("y", y(r.s) + y.bandwidth() / 2 + 4).style("font", "12px var(--mono)").style("fill", "var(--ink2)").text(mt.fmt(r.v));
        row.append("rect").attr("x", -m.l).attr("width", w + m.l + m.r).attr("y", y(r.s) - 1).attr("height", y.bandwidth() + 2).style("fill", "transparent")
          .on("pointermove", ev => showTip(ev, `<b>${esc(r.s)}</b><br>${esc(M.states[r.s].archetype)}<br>${mt.fmt(r.v)}`)).on("pointerleave", hideTip); });
      drawState(o.animate);
    }
  };

  function drawState(animate) {
    const st = S.sel, I = insOf(st), s = M.states[st]; $("stTitle").textContent = st;
    $("stGroup").innerHTML = `<i style="background:${archColor(s.archetype)}"></i>${esc(s.archetype)}`;
    const drv = [
      ["Heat", pct1(I.heatPct), `${sgn(I.heatMU)} MU for each extra °C on a 30 °C day`],
      ["Sundays", pct1(I.weekendPct), "compared with a weekday in the same weather"],
      ["Festival days", pct1(I.festivalPct), "compared with a normal day"],
      ["Yearly trend", pct1(I.growthPct), "per year, from the training years"],
      ["Rainy day (20 mm)", pct1(I.rainPct), "compared with a dry day"],
      ["Model accuracy", s.r2_B != null ? `R² ${s.r2_B.toFixed(2)}` : "n/a", `typical error ±${f1(s.rmse_B)} MU; “same as yesterday” misses by ±${s.rmse_lag1 != null ? f1(s.rmse_lag1) : "n/a"} MU`]];
    $("drivers").innerHTML = drv.map(([t, v, d]) => `<div class="drv"><div class="t">${t}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join("");
    const base = { iso: G.addDays(TODAY, 1), precip: 0, festival: 0, holiday: 0, lockdown: 0, range: 6, extendTrend: S.extend };
    const curve = G.heatCurve(M, st, { ...base, iso: nextWeekday(TODAY, 2) }, 10, 45, 1), m = { l: 52, r: 14, t: 10, b: 30 }, { svg, w, h, g } = mkSvg($("insHeat"), 260, m);
    svg.attr("aria-label", "Heat response");
    const x = d3.scaleLinear().domain([10, 45]).range([0, w]), y = d3.scaleLinear().domain(d3.extent(curve, d => d.mu)).nice().range([h, 0]);
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickSize(-w)).select(".domain").remove();
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(8).tickFormat(d => d + "°")).select(".domain").remove();
    const cl = s.clim.tmean, c0 = d3.min(cl), c1 = d3.max(cl);
    g.append("rect").attr("x", x(c0)).attr("width", x(c1) - x(c0)).attr("y", 0).attr("height", h).attr("rx", 4).style("fill", "var(--amber)").style("opacity", 0.1);
    g.append("text").attr("x", (x(c0) + x(c1)) / 2).attr("y", 14).attr("text-anchor", "middle").style("font", "12px var(--font)").style("fill", "var(--ink2)").text("Usual range through the year");
    const hl = g.append("path").datum(curve).attr("d", d3.line().x(d => x(d.t)).y(d => y(d.mu))).style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 2.5);
    if (animate) A.drawIn(hl);
    const bt = s.backtest, el = $("insBack");
    if (!bt) { el.innerHTML = '<p class="fine">No back-test saved for this state.</p>'; $("backNote").textContent = ""; return; }
    const b = bt.dates.map((d, i) => ({ d: G.parseISO(d), a: bt.actual[i], p: bt.pred[i] })), mm = { l: 52, r: 8, t: 10, b: 28 }, o = mkSvg(el, 260, mm);
    o.svg.attr("aria-label", "Actual versus model on test days");
    const bx = d3.scaleTime().domain(d3.extent(b, d => d.d)).range([0, o.w]), by = d3.scaleLinear().domain([d3.min(b, d => Math.min(d.a, d.p)) * 0.97, d3.max(b, d => Math.max(d.a, d.p)) * 1.03]).nice().range([o.h, 0]);
    o.g.append("g").attr("class", "axis").call(d3.axisLeft(by).ticks(5).tickSize(-o.w)).select(".domain").remove();
    o.g.append("g").attr("class", "axis").attr("transform", `translate(0,${o.h})`).call(d3.axisBottom(bx).ticks(Math.max(3, o.w / 110)).tickSizeOuter(0)).select(".domain").remove();
    [["a", "var(--ink)", 1.5], ["p", "var(--accent)", 2]].forEach(([k, c, sw]) => { const p = o.g.append("path").datum(b).attr("d", d3.line().x(d => bx(d.d)).y(d => by(d[k]))).style("fill", "none").style("stroke", c).style("stroke-width", sw); if (animate) A.drawIn(p, 900); });
    const cr = o.g.append("line").attr("y1", 0).attr("y2", o.h).style("stroke", "var(--line2)").style("opacity", 0), bi = d3.bisector(d => d.d).center;
    o.g.append("rect").attr("width", o.w).attr("height", o.h).style("fill", "transparent").on("pointermove", ev => { const d = b[bi(b, bx.invert(d3.pointer(ev)[0]))]; cr.attr("x1", bx(d.d)).attr("x2", bx(d.d)).style("opacity", 1); showTip(ev, `${dFmt(G.fmtISO(d.d))}<br>Actual <b>${f1(d.a)}</b><br>Model <b>${f1(d.p)}</b>`); }).on("pointerleave", () => { hideTip(); cr.style("opacity", 0); });
    $("backNote").textContent = `Last ${b.length} days the model never saw during training. It used only weather and calendar inputs, the same ones the live forecast uses.`;
  }
})();
