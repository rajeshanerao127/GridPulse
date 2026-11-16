"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, names, $, esc, f0, f1, pct1, MONTHS, dFmt, dLong, TODAY, TOMORROW, dayOf, mkSvg, heatScale, textOn, drawIn, fadeIn, showTip, hideTip, countUp } = A;
  let nDays = 7, search = "";

  A.pages.forecast = {
    title: "Demand Forecast", skeleton: "split",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow" id="fcEye"></p><h1 id="fcTitle">–</h1><p class="sub" id="fcSub"></p><p class="fine" id="fcStale"></p></div></div>
      <div class="grid-main fc">
        <div class="stack">
          <section class="card" aria-labelledby="fcCh"><div class="card-h"><h3 id="fcCh">Daily demand forecast</h3>
            <div class="seg" role="group" aria-label="Forecast length"><button type="button" data-d="7" aria-pressed="true">7 days</button><button type="button" data-d="14" aria-pressed="false">14 days</button></div></div>
            <div class="legend" id="fcLegend" style="margin-bottom:12px"></div>
            <div class="chart" id="fcChart"></div>
          </section>
          <section class="card" aria-labelledby="fcTb"><div class="card-h"><h3 id="fcTb">Day by day</h3><p class="fine" id="fcErr"></p></div><div class="scroll" style="margin-top:0"><table class="tbl num" id="fcTable"></table></div></section>
        </div>
        <aside class="card" aria-label="All states ranked by tomorrow's demand"><div class="card-h"><h3>Tomorrow, all states</h3></div>
          <input type="search" id="fcSearch" placeholder="Search" aria-label="Search states" autocomplete="off"><div class="rank-total" id="fcTotal"></div><div class="rank" id="fcRank"></div></aside>
      </div>`,
    mount() {
      $("fcSearch").value = search; $("fcSearch").oninput = e => { search = e.target.value; A.rank($("fcRank"), $("fcTotal"), search, false); };
      document.querySelectorAll(".seg [data-d]").forEach(b => { b.setAttribute("aria-pressed", +b.dataset.d === nDays); b.onclick = () => { nDays = +b.dataset.d; document.querySelectorAll(".seg [data-d]").forEach(x => x.setAttribute("aria-pressed", x === b)); A.rerender({ animate: true }); }; });
    },
    render(o = {}) {
      const st = S.sel, days = S.fc[st].slice(0, nDays + 1), tom = dayOf(st, TOMORROW) || days[1] || days[0], s = M.states[st];
      const effPct = tom.normal > 0 ? tom.weatherEffect / tom.normal * 100 : 0, mon = MONTHS[tom.info.month - 1];
      $("fcEye").textContent = `Group ${s.archetype}`;
      $("fcTitle").textContent = `${st} needs about ${f0(tom.pred)} MU ${tom.iso === TOMORROW ? "tomorrow" : "on " + dFmt(tom.iso)}`;
      let sub = `${dLong(tom.iso)}: around ${Math.round(tom.tmean)} °C on average${tom.precip >= 2.5 ? ` with ${Math.round(tom.precip)} mm of rain` : ""}. `;
      sub += Math.abs(effPct) < 1.5 ? `That is close to what a normal ${mon} day would need.` : `Weather alone puts demand ${Math.abs(effPct).toFixed(1)}% ${effPct > 0 ? "above" : "below"} a normal ${mon} day (usual mean ${Math.round(G.clim(M, st, tom.info.month).tmean)} °C).`;
      if (tom.info.holidayName) sub += ` ${tom.info.holidayName} falls on this day.`;
      $("fcSub").textContent = sub;
      const behind = (G.parseISO(TODAY) - G.parseISO(M.meta.trained_until)) / 864e5;
      $("fcStale").textContent = `Typical error ±${f1(s.rmse_B)} MU (R² ${s.r2_B != null ? s.r2_B.toFixed(2) : "n/a"} on unseen days). Model trained on data up to ${dLong(M.meta.trained_until)}${behind > 60 ? ", so growth since then is not included." : "."}`;
      $("fcErr").textContent = S.source === "live" ? `Weather: Open-Meteo forecast for ${st}'s capital region, fetched ${S.fetched.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.` : "Weather: normal-season estimate (live forecast unavailable).";
      $("fcLegend").innerHTML = `<span><i style="border-color:var(--accent);border-top-width:3px"></i>Forecast</span><span><i class="sq" style="background:var(--accent-soft)"></i>Typical error</span><span><i class="dash" style="border-color:var(--muted)"></i>Normal weather</span><span><i class="tri"></i>Festival</span>`;
      draw(days, st, o.animate); A.rank($("fcRank"), $("fcTotal"), search, o.animate);
      $("fcTable").innerHTML = `<thead><tr><th>Day</th><th>Weather</th><th>Forecast (MU)</th><th>Vs normal weather</th><th class="l">Calendar</th></tr></thead><tbody>${days.map(d => {
        const p = d.normal > 0 ? d.weatherEffect / d.normal * 100 : 0, cal = [d.info.holidayName, d.info.weekend ? "Weekend" : ""].filter(Boolean).join(", ");
        return `<tr class="${d.iso === TOMORROW ? "tom" : ""}"><td>${dFmt(d.iso)}</td><td>${Math.round(d.tmean)} °C${d.precip >= 1 ? `, ${Math.round(d.precip)} mm` : ""}</td><td>${f1(d.pred)}</td><td class="${p > 0.5 ? "pos" : p < -0.5 ? "neg" : ""}">${pct1(p)}</td><td class="note">${esc(cal) || "&nbsp;"}</td></tr>`; }).join("")}</tbody>`;
    }
  };

  function draw(days, st, animate) {
    const el = $("fcChart"), m = { l: 52, r: 8, t: 14, b: 86 }, { svg, w, h, g } = mkSvg(el, 400, m);
    svg.attr("aria-label", `Forecast of daily demand for ${st}`);
    const x = d3.scaleBand().domain(days.map(d => d.iso)).range([0, w]).padding(0.08), cx = d => x(d.iso) + x.bandwidth() / 2, hs = heatScale();
    const lo = d3.min(days, d => Math.min(d.lo, d.normal)), hi = d3.max(days, d => Math.max(d.hi, d.normal));
    const y = d3.scaleLinear().domain([Math.max(0, lo - (hi - lo) * 0.25), hi + (hi - lo) * 0.12]).nice().range([h, 0]);
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickSize(-w)).select(".domain").remove();
    A.weekendBands(g, days, x, h);
    const band = g.append("path").datum(days).attr("d", d3.area().x(cx).y0(d => y(d.lo)).y1(d => y(d.hi)).curve(d3.curveMonotoneX)).style("fill", "var(--accent-soft)");
    g.append("path").datum(days).attr("d", d3.line().x(cx).y(d => y(d.normal)).curve(d3.curveMonotoneX)).style("fill", "none").style("stroke", "var(--muted)").style("stroke-width", 1.5).style("stroke-dasharray", "5 4");
    const line = g.append("path").datum(days).attr("d", d3.line().x(cx).y(d => y(d.pred)).curve(d3.curveMonotoneX)).style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 2.5).style("stroke-linecap", "round");
    const dots = g.selectAll("circle").data(days).join("circle").attr("cx", cx).attr("cy", d => y(d.pred)).attr("r", d => d.iso === TOMORROW ? 5 : 3.5).style("fill", "var(--accent)").style("stroke", "var(--card)").style("stroke-width", 2);
    g.selectAll("path.fest").data(days.filter(d => d.info.festival)).join("path").attr("class", "fest").attr("d", d3.symbol(d3.symbolTriangle, 60)()).attr("transform", d => `translate(${cx(d)},8) rotate(180)`).style("fill", "var(--amber)");
    if (animate) { drawIn(line); fadeIn(band, 600, 200); fadeIn(dots, 500, 350); }
    const sy = h + 10, narrow = x.bandwidth() < 40;
    const strip = g.append("g");
    days.forEach(d => { const c = hs(d.tmean), cell = strip.append("g").attr("transform", `translate(${x(d.iso)},${sy})`);
      cell.append("rect").attr("width", x.bandwidth()).attr("height", 30).attr("rx", 6).style("fill", c);
      cell.append("text").attr("x", x.bandwidth() / 2).attr("y", 20).attr("text-anchor", "middle").style("font", "500 12px var(--font)").style("fill", textOn(c)).text(Math.round(d.tmean) + (narrow ? "" : "°"));
      cell.append("text").attr("x", x.bandwidth() / 2).attr("y", 46).attr("text-anchor", "middle").style("font", "12px var(--font)").style("fill", "var(--ink2)").text(narrow ? new Date(G.parseISO(d.iso)).getUTCDate() : new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(G.parseISO(d.iso)));
      cell.append("text").attr("x", x.bandwidth() / 2).attr("y", 61).attr("text-anchor", "middle").style("font", "12px var(--font)").style("fill", "var(--muted)").text(narrow ? "" : new Date(G.parseISO(d.iso)).getUTCDate());
      if (d.precip >= 1) cell.append("text").attr("x", x.bandwidth() / 2).attr("y", 76).attr("text-anchor", "middle").style("font", "11px var(--font)").style("fill", "var(--accent)").text(Math.round(d.precip) + " mm"); });
    if (animate) fadeIn(strip, 500, 250);
    if (!narrow) g.append("text").attr("x", -m.l + 2).attr("y", sy + 20).style("font", "12px var(--font)").style("fill", "var(--muted)").text("Mean °C");
    const cross = g.append("line").attr("y1", 0).attr("y2", h).style("stroke", "var(--line2)").style("opacity", 0);
    g.append("rect").attr("width", w).attr("height", h + 40).style("fill", "transparent").on("pointermove", ev => {
      const i = Math.min(days.length - 1, Math.max(0, Math.floor(d3.pointer(ev)[0] / (w / days.length)))), d = days[i];
      cross.attr("x1", cx(d)).attr("x2", cx(d)).style("opacity", 1);
      showTip(ev, `<b>${dFmt(d.iso)}</b><br>${f1(d.pred)} MU (±${f1(M.states[st].rmse_B)})<br>Normal weather: ${f1(d.normal)} MU<br>${Math.round(d.tmean)} °C, ${Math.round(d.precip)} mm rain${d.info.holidayName ? `<br>${esc(d.info.holidayName)}` : ""}`);
    }).on("pointerleave", () => { hideTip(); cross.style("opacity", 0); });
  }
})();
