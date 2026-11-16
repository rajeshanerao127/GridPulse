"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, $, f0, f1, pct1, MONTHS, TODAY, mkSvg, showTip, hideTip } = A;

  A.pages.outlook = {
    title: "Long-term Outlook", skeleton: "split",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow" id="olEye"></p><h1 id="olTitle">–</h1><p class="sub" id="olSub"></p></div></div>
      <section class="card"><div class="card-h"><h3>Average daily demand by month</h3>
        <div class="legend"><span><i class="sq" style="background:var(--accent)"></i>Projected, normal weather</span><span><i style="border-color:var(--ink);border-top-width:3px"></i>Last observed year</span></div>
        <label class="chk"><input type="checkbox" id="olTrend"> Continue the yearly growth trend</label></div>
        <div class="chart" id="olChart"></div>
        <div class="scroll"><table class="tbl num" id="olTable"></table></div></section>
      <p class="fine" id="olNote" style="margin-top:16px"></p>`,
    mount() { $("olTrend").onchange = e => { S.extend = e.target.checked; A.computeForecasts(); A.rerender({ animate: true }); }; },
    render(o = {}) {
      const st = S.sel, s = M.states[st], first = G.addDays(TODAY.slice(0, 8) + "01", 32).slice(0, 8) + "01", rows = G.outlook(M, st, first, 12, S.extend);
      $("olTrend").checked = S.extend; $("olEye").textContent = `${st} · next 12 months`;
      const yearTotal = d3.sum(rows, r => r.total);
      $("olTitle").textContent = `${st}: about ${f0(yearTotal)} MU over the next 12 months`;
      $("olSub").textContent = `Assumes normal weather each month (the average of ${st}'s history) and the ${S.extend ? "yearly growth trend continuing" : "demand level of the last training year"}. Peak month: ${MONTHS[rows.reduce((a, b) => b.avg > a.avg ? b : a).m - 1]}.`;
      const m = { l: 52, r: 8, t: 14, b: 30 }, { svg, w, h, g } = mkSvg($("olChart"), 300, m); svg.attr("aria-label", "Projected monthly demand");
      const x = d3.scaleBand().domain(rows.map((r, i) => i)).range([0, w]).padding(0.25), hi = d3.max(rows, r => Math.max(r.avg, r.lastObserved ? r.lastObserved.avg : 0));
      const y = d3.scaleLinear().domain([0, hi * 1.1]).nice().range([h, 0]);
      g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickSize(-w)).select(".domain").remove();
      g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).tickFormat(i => MONTHS[rows[i].m - 1].slice(0, 3) + (rows[i].m === 1 || i === 0 ? " " + String(rows[i].y).slice(2) : "")).tickSizeOuter(0)).select(".domain").remove();
      rows.forEach((r, i) => {
        const bar = g.append("rect").attr("x", x(i)).attr("width", x.bandwidth()).attr("rx", 4).style("fill", "var(--accent)");
        if (o.animate && !A.reduced()) bar.attr("y", h).attr("height", 0).transition().duration(600).delay(i * 30).ease(d3.easeCubicOut).attr("y", y(r.avg)).attr("height", h - y(r.avg)); else bar.attr("y", y(r.avg)).attr("height", h - y(r.avg));
        if (r.lastObserved) g.append("line").attr("x1", x(i) - 3).attr("x2", x(i) + x.bandwidth() + 3).attr("y1", y(r.lastObserved.avg)).attr("y2", y(r.lastObserved.avg)).style("stroke", "var(--ink)").style("stroke-width", 2.5);
        g.append("rect").attr("x", x(i) - 3).attr("width", x.bandwidth() + 6).attr("y", 0).attr("height", h).style("fill", "transparent")
          .on("pointermove", ev => showTip(ev, `<b>${MONTHS[r.m - 1]} ${r.y}</b><br>${f1(r.avg)} MU per day<br>${f0(r.total)} MU in the month${r.lastObserved ? `<br>Last observed (${r.lastObserved.year}): ${f1(r.lastObserved.avg)}` : ""}`)).on("pointerleave", hideTip); });
      $("olTable").innerHTML = `<thead><tr><th>Month</th><th>MU per day</th><th>Total MU</th><th>Last observed year (MU/day)</th><th>Change</th></tr></thead><tbody>${rows.map(r => { const l = r.lastObserved, p = l ? (r.avg / l.avg - 1) * 100 : null;
        return `<tr><td>${MONTHS[r.m - 1]} ${r.y}</td><td>${f1(r.avg)}</td><td>${f0(r.total)}</td><td>${l ? `${f1(l.avg)} (${l.year})` : "n/a"}</td><td class="${p > 0.5 ? "pos" : p < -0.5 ? "neg" : ""}">${p == null ? "n/a" : pct1(p)}</td></tr>`; }).join("")}</tbody>`;
      $("olNote").textContent = `Long-range figures are scenarios, not forecasts: they assume average weather, no festival-date shifts beyond the national calendar, and no lockdowns. Typical day-level error is ±${f1(s.rmse_B)} MU.`;
    }
  };
})();
