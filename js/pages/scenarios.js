"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, $, esc, f0, f1, sgn, MONTHS, dFmt, TODAY, TOMORROW, dayOf, mkSvg, drawIn, showTip, hideTip, countUp } = A;
  let wi = null;

  function defaults() {
    const st = S.sel, d = dayOf(st, TOMORROW) || S.fc[st][1], info = G.dayInfo(M, d.iso), c = G.clim(M, st, info.month);
    wi = { st, iso: d.iso, tmean: Math.round(d.tmean * 2) / 2, range: Math.max(2, d.tmax - d.tmean), precip: Math.round(d.precip), fest: info.festival, hol: info.holiday, lock: 0 };
  }
  const STEPS = [["Temperature"], ["Rain"], ["Festival"], ["Public holiday"], ["Lockdown"]];

  A.pages.scenarios = {
    title: "Scenario Planner", skeleton: "split",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow" id="wiEye"></p><h1>Scenario Planner</h1><p class="sub">Set a day, move the sliders and see what the model expects for the selected state.</p></div></div>
      <div class="cols">
        <form class="card ctl" id="wiForm" onsubmit="return false" aria-label="Scenario inputs">
          <div class="field"><label for="wiDate">Date</label><input type="date" id="wiDate"></div>
          <div class="field"><label for="wiT">Average temperature <span class="val" id="wiTv"></span></label><input type="range" id="wiT" min="5" max="46" step="0.5"></div>
          <div class="field"><label for="wiR">Rain <span class="val" id="wiRv"></span></label><input type="range" id="wiR" min="0" max="100" step="1"></div>
          <div class="checks"><label class="chk"><input type="checkbox" id="wiFest"> Festival day</label><label class="chk"><input type="checkbox" id="wiHol"> Public holiday</label><label class="chk"><input type="checkbox" id="wiLock"> Lockdown</label></div>
          <div class="btn-row"><button class="btn" type="button" id="wiReset">Reset to normal</button><button class="btn" type="button" id="wiHeat">Add a heatwave (+5 °C)</button></div>
        </form>
        <div class="stack">
          <section class="card result" aria-live="polite"><div class="big" id="wiBig"><span id="wiNum">–</span><small id="wiUnit"></small></div><p class="sub" id="wiSub"></p></section>
          <section class="card"><div class="card-h"><h3>What moved the number</h3><p class="fine">Each input is added in turn to a normal day.</p></div><div class="steps" id="wiSteps"></div></section>
          <section class="card"><div class="card-h"><h3>Demand at every temperature</h3><span class="fine" id="wiCurveNote"></span></div><div class="chart" id="wiChart"></div></section>
        </div>
      </div>`,
    mount() {
      wi = null;
      const upd = () => { wi.tmean = +$("wiT").value; wi.precip = +$("wiR").value; wi.fest = $("wiFest").checked ? 1 : 0; wi.hol = $("wiHol").checked ? 1 : 0; wi.lock = $("wiLock").checked ? 1 : 0; this.render({ live: true }); };
      ["wiT", "wiR"].forEach(id => $(id).addEventListener("input", upd)); ["wiFest", "wiHol", "wiLock"].forEach(id => $(id).addEventListener("change", upd));
      $("wiDate").addEventListener("change", e => { if (!e.target.value) return; const st = S.sel, iso = e.target.value, info = G.dayInfo(M, iso), c = G.clim(M, st, info.month); Object.assign(wi, { iso, fest: info.festival, hol: info.holiday, tmean: Math.round(c.tmean * 2) / 2, range: Math.max(2, c.tmax - c.tmean), precip: Math.round(c.precip) }); this.render({ live: true }); });
      $("wiReset").onclick = () => { const info = G.dayInfo(M, wi.iso), c = G.clim(M, S.sel, info.month); Object.assign(wi, { tmean: Math.round(c.tmean * 2) / 2, precip: Math.round(c.precip), fest: info.festival, hol: info.holiday, lock: 0 }); this.render({ live: true }); };
      $("wiHeat").onclick = () => { wi.tmean = Math.min(46, wi.tmean + 5); this.render({ live: true }); };
      $("wiSteps").innerHTML = STEPS.map(([n]) => `<div class="step"><span>${n}</span><span class="bar2"><i></i></span><span class="vv num">0.0 MU</span></div>`).join("");
    },
    render(o = {}) {
      if (!wi || wi.st !== S.sel) { defaults(); }
      const w = wi, st = S.sel;
      $("wiEye").textContent = `${st} · ${M.meta.demo ? "demo model" : "your trained model"}`;
      $("wiDate").value = w.iso; $("wiT").value = w.tmean; $("wiR").value = w.precip; $("wiFest").checked = !!w.fest; $("wiHol").checked = !!w.hol; $("wiLock").checked = !!w.lock;
      $("wiTv").textContent = `${w.tmean.toFixed(1)} °C`; $("wiRv").textContent = `${w.precip} mm`;
      const info = G.dayInfo(M, w.iso), c = G.clim(M, st, info.month);
      const base = { iso: w.iso, tmean: c.tmean, tmax: c.tmax, precip: c.precip, festival: info.festival, holiday: info.holiday, lockdown: 0, extendTrend: S.extend };
      const q = x => G.whatIf(M, st, { ...base, ...x });
      const full = { tmean: w.tmean, tmax: w.tmean + w.range, precip: w.precip, festival: w.fest ? 1 : 0, holiday: w.hol ? 1 : 0, lockdown: w.lock ? 1 : 0 };
      const result = q(full), normal = q({}), dm = result - normal, dp = normal > 0 ? dm / normal * 100 : 0;
      countUp($("wiNum"), result, f0, o.live ? 240 : 700); $("wiUnit").textContent = `MU on ${dFmt(w.iso)}`;
      $("wiSub").textContent = `${st}: ${Math.abs(dp) < 0.5 ? "the same as" : `${Math.abs(dp).toFixed(1)}% ${dm > 0 ? "more" : "less"} than`} a normal ${MONTHS[info.month - 1]} ${info.weekend ? "weekend day" : "weekday"} (${f0(normal)} MU, ${c.tmean.toFixed(0)} °C usual mean). Typical error ±${f1(M.states[st].rmse_B)} MU.`;
      const defs = [{ tmean: w.tmean, tmax: w.tmean + w.range }, { precip: w.precip }, { festival: w.fest ? 1 : 0 }, { holiday: w.hol ? 1 : 0 }, { lockdown: w.lock ? 1 : 0 }];
      let acc = {}, prev = normal; const rows = defs.map(d => { acc = { ...acc, ...d }; const v = q(acc), r = v - prev; prev = v; return r; }), mx = Math.max(1, ...rows.map(Math.abs));
      [...$("wiSteps").children].forEach((el, i) => { const d = rows[i], bar = el.querySelector("i"); bar.style.cssText = d >= 0 ? `left:50%;right:auto;width:${Math.abs(d) / mx * 50}%;background:var(--up)` : `right:50%;left:auto;width:${Math.abs(d) / mx * 50}%;background:var(--down)`; el.querySelector(".vv").textContent = `${Math.abs(d) < 0.05 ? "0.0" : sgn(d)} MU`; });
      curve(w, st, base, result);
    }
  };
  function curve(w, st, base, cur) {
    const c = G.heatCurve(M, st, { ...base, festival: w.fest ? 1 : 0, holiday: w.hol ? 1 : 0, lockdown: w.lock ? 1 : 0, precip: w.precip, range: w.range }, 10, 45, 1);
    $("wiCurveNote").textContent = `${dFmt(w.iso)}, ${w.precip} mm rain`;
    const m = { l: 52, r: 14, t: 10, b: 44 }, { svg, w: cw, h, g } = mkSvg($("wiChart"), 290, m); svg.attr("aria-label", "Demand against temperature");
    const x = d3.scaleLinear().domain([10, 45]).range([0, cw]), y = d3.scaleLinear().domain(d3.extent(c, d => d.mu)).nice().range([h, 0]);
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickSize(-cw)).select(".domain").remove();
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).ticks(8).tickFormat(d => d + "°")).select(".domain").remove();
    g.append("text").attr("x", cw / 2).attr("y", h + 40).attr("text-anchor", "middle").style("fill", "var(--muted)").style("font", "12px var(--font)").text("Mean daily temperature (°C)");
    g.append("path").datum(c).attr("d", d3.line().x(d => x(d.t)).y(d => y(d.mu))).style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 2.5);
    g.append("line").attr("x1", x(w.tmean)).attr("x2", x(w.tmean)).attr("y1", 0).attr("y2", h).style("stroke", "var(--amber)").style("stroke-dasharray", "4 3");
    g.append("circle").attr("cx", x(w.tmean)).attr("cy", y(cur)).attr("r", 6).style("fill", "var(--amber)").style("stroke", "var(--card)").style("stroke-width", 2);
    g.append("rect").attr("width", cw).attr("height", h).style("fill", "transparent").on("pointermove", ev => { const t = Math.round(x.invert(d3.pointer(ev)[0])), p = c.find(k => k.t === t); if (p) showTip(ev, `${t} °C<br><b>${f1(p.mu)} MU</b>`); }).on("pointerleave", hideTip);
  }
})();
