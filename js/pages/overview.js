"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, names, archs, archColor, $, esc, f0, f1, pct1, MONTHS, dFmt, dLong, TODAY, TOMORROW, dayOf, tomOf, mkSvg, drawIn, fadeIn, countUp, kpi, showTip, hideTip, icon } = A;

  /* ranked state list, shared by Overview, Demand Forecast and Live Map */
  A.rank = function (listEl, totalEl, query, animate) {
    const rows = names.map(s => ({ s, v: tomOf(s)?.pred || 0 })).sort((a, b) => b.v - a.v), mx = rows[0]?.v || 1, total = rows.reduce((a, r) => a + r.v, 0), q = (query || "").trim().toLowerCase();
    if (totalEl) totalEl.innerHTML = `<span>All ${names.length} states</span><span class="num">${f0(total)} MU</span>`;
    listEl.innerHTML = rows.filter(r => !q || r.s.toLowerCase().includes(q)).map(r => `<button class="rrow" type="button" data-s="${esc(r.s)}" aria-pressed="${r.s === S.sel}"><span class="n">${esc(r.s)}</span><span class="v num">${f0(r.v)}</span><span class="b"><i data-w="${(r.v / mx * 100).toFixed(1)}" style="width:${animate ? 0 : (r.v / mx * 100).toFixed(1)}%"></i></span></button>`).join("") || `<p class="fine" style="padding:8px">No state matches “${esc(query)}”.</p>`;
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => listEl.querySelectorAll("i[data-w]").forEach(i => { i.style.width = i.dataset.w + "%"; })));
    listEl.querySelectorAll(".rrow[data-s]").forEach(b => b.onclick = () => A.select(b.dataset.s, { fly: true }));
  };

  let search = "";
  A.pages.overview = {
    title: "Overview", skeleton: "page",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow" id="ovEye"></p><h1 id="ovTitle">–</h1><p class="sub" id="ovSub"></p></div></div>
      <div class="grid-kpi">${kpi("ovK1", "National demand tomorrow")}${kpi("ovK2", "Weather effect on demand")}${kpi("ovK3", "Highest-demand state")}${kpi("ovK4", "Hottest state")}</div>
      <div class="grid-main">
        <section class="card" aria-labelledby="ovCh"><div class="card-h"><h3 id="ovCh">National demand, next 14 days</h3><div class="legend"><span><i style="border-color:var(--accent);border-top-width:3px"></i>Forecast</span><span><i class="dash" style="border-color:var(--muted)"></i>Normal weather</span><span><i class="sq" style="background:var(--raised);box-shadow:inset 0 0 0 1px var(--line2)"></i>Weekend</span><span><i class="tri"></i>Festival</span></div></div>
          <div class="chart" id="ovChart"></div><p class="fine" id="ovNote" style="margin-top:12px"></p></section>
        <aside class="card" aria-label="States ranked by tomorrow's demand"><div class="card-h"><h3>States ranked by tomorrow's demand</h3></div>
          <input type="search" id="ovSearch" placeholder="Search" aria-label="Search states" autocomplete="off"><div class="rank-total" id="ovTotal"></div><div class="rank" id="ovRank" style="max-height:372px"></div></aside>
      </div>
      <div class="sec-h"><h2>State groups</h2><p class="fine">Found by K-means from how each state's demand behaves. Select a state to open it across the dashboard.</p></div>
      <div class="groups" id="ovGroups"></div>`,
    mount() { const s = $("ovSearch"); s.value = search; s.oninput = e => { search = e.target.value; A.rank($("ovRank"), $("ovTotal"), search, false); }; },
    render(o = {}) {
      const rows = (S.fc[names[0]] || []).slice(0, 14).map((d, k) => ({ iso: d.iso, info: d.info, pred: names.reduce((a, s) => a + S.fc[s][k].pred, 0), normal: names.reduce((a, s) => a + S.fc[s][k].normal, 0), tmean: d3.mean(names, s => S.fc[s][k].tmean) }));
      const tom = rows.find(r => r.iso === TOMORROW) || rows[1] || rows[0], eff = tom.normal > 0 ? (tom.pred - tom.normal) / tom.normal * 100 : 0, mon = MONTHS[tom.info.month - 1];
      $("ovEye").textContent = `${names.length} states · ${dLong(tom.iso)}`;
      $("ovTitle").textContent = `India needs about ${f0(tom.pred)} MU ${tom.iso === TOMORROW ? "tomorrow" : "on " + dFmt(tom.iso)}`;
      $("ovSub").textContent = Math.abs(eff) < 1 ? `Weather is close to normal for ${mon}, so demand sits at its seasonal level.` : `Weather alone puts national demand ${Math.abs(eff).toFixed(1)}% ${eff > 0 ? "above" : "below"} a normal ${mon} day.`;
      const per = names.map(s => ({ s, d: tomOf(s) })), top = per.reduce((a, b) => b.d.pred > a.d.pred ? b : a), hot = per.reduce((a, b) => b.d.tmean > a.d.tmean ? b : a);
      countUp($("ovK1"), tom.pred, f0); $("ovK1d").textContent = `MU, sum of ${names.length} states`;
      countUp($("ovK2"), eff, v => pct1(v)); $("ovK2d").textContent = `vs a normal ${mon} day`; $("ovK2d").className = "d " + (eff > 0.5 ? "up" : eff < -0.5 ? "down" : "");
      countUp($("ovK3"), top.d.pred, f0); $("ovK3d").textContent = `MU in ${top.s}`;
      countUp($("ovK4"), hot.d.tmean, v => Math.round(v) + " °C"); $("ovK4d").textContent = `mean temperature in ${hot.s}`;
      A.rank($("ovRank"), $("ovTotal"), search, o.animate);
      draw(rows, o.animate);
      $("ovNote").textContent = `The line is the sum of the state forecasts. ${S.source === "live" ? "Weather comes from the live Open-Meteo forecast." : "Live weather is unavailable, so this assumes normal-season weather."}`;
      $("ovGroups").innerHTML = archs.map(a => { const m = names.filter(s => M.states[s].archetype === a); return `<div class="grp"><h3><i style="background:${archColor(a)}"></i>${esc(a)}</h3><p class="m">${m.length} ${m.length === 1 ? "state" : "states"} · ${f0(d3.mean(m, s => M.states[s].avg_mu))} MU per day on average</p><div class="tags">${m.map(s => `<button class="tag" type="button" data-s="${esc(s)}" aria-pressed="${s === S.sel}">${esc(s)}</button>`).join("")}</div></div>`; }).join("");
      $("ovGroups").querySelectorAll(".tag").forEach(b => b.onclick = () => A.select(b.dataset.s));
    }
  };

  function draw(days, animate) {
    const el = $("ovChart"), m = { l: 56, r: 8, t: 16, b: 28 }, { svg, w, h, g } = mkSvg(el, 340, m); svg.attr("aria-label", "National demand forecast for the next 14 days");
    const x = d3.scaleBand().domain(days.map(d => d.iso)).range([0, w]).padding(0.08), cx = d => x(d.iso) + x.bandwidth() / 2;
    const lo = d3.min(days, d => Math.min(d.pred, d.normal)), hi = d3.max(days, d => Math.max(d.pred, d.normal)), y = d3.scaleLinear().domain([Math.max(0, lo - (hi - lo) * 0.3), hi + (hi - lo) * 0.15]).nice().range([h, 0]);
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickSize(-w)).select(".domain").remove();
    const narrow = x.bandwidth() < 40;
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h + 4})`).call(d3.axisBottom(x).tickFormat(i => narrow ? new Date(G.parseISO(i)).getUTCDate() : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(G.parseISO(i))).tickSize(0)).select(".domain").remove();
    A.weekendBands(g, days, x, h);
    g.append("path").datum(days).attr("d", d3.line().x(cx).y(d => y(d.normal)).curve(d3.curveMonotoneX)).style("fill", "none").style("stroke", "var(--muted)").style("stroke-width", 1.5).style("stroke-dasharray", "5 4");
    const line = g.append("path").datum(days).attr("d", d3.line().x(cx).y(d => y(d.pred)).curve(d3.curveMonotoneX)).style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 2.5).style("stroke-linecap", "round");
    const dots = g.selectAll("circle").data(days).join("circle").attr("cx", cx).attr("cy", d => y(d.pred)).attr("r", d => d.iso === TOMORROW ? 5 : 3.5).style("fill", "var(--accent)").style("stroke", "var(--card)").style("stroke-width", 2);
    g.selectAll("path.fest").data(days.filter(d => d.info.festival)).join("path").attr("class", "fest").attr("d", d3.symbol(d3.symbolTriangle, 60)()).attr("transform", d => `translate(${cx(d)},8) rotate(180)`).style("fill", "var(--amber)");
    if (animate) { drawIn(line); fadeIn(dots, 500, 350); }
    const cross = g.append("line").attr("y1", 0).attr("y2", h).style("stroke", "var(--line2)").style("opacity", 0);
    g.append("rect").attr("width", w).attr("height", h).style("fill", "transparent").on("pointermove", ev => {
      const i = Math.min(days.length - 1, Math.max(0, Math.floor(d3.pointer(ev)[0] / (w / days.length)))), d = days[i], p = d.normal > 0 ? (d.pred - d.normal) / d.normal * 100 : 0;
      cross.attr("x1", cx(d)).attr("x2", cx(d)).style("opacity", 1);
      showTip(ev, `<b>${dFmt(d.iso)}</b><br>${f0(d.pred)} MU nationally<br>${f0(d.normal)} MU in normal weather (${pct1(p)})<br>Average ${Math.round(d.tmean)} °C${d.info.holidayName ? `<br>${esc(d.info.holidayName)}` : ""}`);
    }).on("pointerleave", () => { hideTip(); cross.style("opacity", 0); });
  }
})();
