"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, names, archColor, $, esc, f0, f1, dLong, kpi, countUp } = A;
  const FEAT = { tmean: "Mean temperature", tmax: "Maximum temperature", cdd: "Cooling degree days (heat above 24 °C)", precip: "Rain", is_weekend: "Weekend", is_holiday: "Public holiday", is_festival: "Festival", lockdown: "Lockdown", t_years: "Yearly trend" };
  const featName = f => FEAT[f] || (f.startsWith("season_") ? "Season: " + f.slice(7).replace("_", " ") : f.startsWith("dow_") ? "Day of week" : f);

  A.pages.model = {
    title: "Model & Data", skeleton: "split",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow">Methodology</p><h1>How GridPulse works</h1><p class="sub">Three public datasets and a live weather forecast become daily electricity-demand estimates for ${M.meta.n_states} Indian states and union territories.</p></div></div>
      <div class="grid-kpi">${kpi("mdK1", "States modelled")}${kpi("mdK2", "State-days of history")}${kpi("mdK3", "Median accuracy (R²)")}${kpi("mdK4", "Model inputs")}</div>
      <div class="grid-main">
        <div class="prose" id="methodBody"></div>
        <aside class="card"><div class="card-h"><h3>Accuracy by state</h3><p class="fine">R² on unseen days</p></div><div class="rank" id="mdRank" style="max-height:none"></div></aside>
      </div>`,
    mount() { },
    render() {
      const mt = M.meta, r2 = names.map(s => M.states[s].r2_B).filter(v => v != null).sort((a, b) => a - b), med = r2.length ? d3.median(r2) : null, feats = [...new Set(mt.feats.map(featName))];
      countUp($("mdK1"), names.length, f0); $("mdK1d").textContent = "from the model file";
      countUp($("mdK2"), mt.n_rows || 0, f0); $("mdK2d").textContent = "rows used for training and testing";
      if (med != null) countUp($("mdK3"), med, v => v.toFixed(2)); else $("mdK3").textContent = "n/a"; $("mdK3d").textContent = "weather and calendar only";
      countUp($("mdK4"), feats.length, f0); $("mdK4d").textContent = `${mt.feats.length} columns after encoding`;
      $("methodBody").innerHTML = `
        <h2>The model behind this site</h2>
        <p>Each state has its own Linear Regression${mt.n_rows ? ` trained on ${f0(mt.n_rows)} state-days` : ""}. Inputs are only things known ahead of time: ${feats.map(f => f.toLowerCase()).join(", ")}. Your browser multiplies the saved coefficients, so no server is involved.</p>
        <h2>Data</h2>
        <ul><li>Daily energy by state: POSOCO daily reports as published on Kaggle.</li><li>Weather history and forecast: Open-Meteo (CC BY 4.0, non-commercial use).</li><li>Generation mix by state: Ember India electricity data (CC BY 4.0). It informs the state groups, not the forecast.</li></ul>
        <h2>What the numbers mean</h2>
        <ul><li>Energy is in million units (MU, one MU is one gigawatt-hour) per day, not peak megawatts.</li><li>The band on the forecast chart is one typical test-set error for that state.</li><li>“Normal weather” is that state's historical average for the month.</li><li>The groups come from K-means on behaviour such as weekend drop, summer rise and growth.</li></ul>
        <h2>Limits to keep in mind</h2>
        <ul><li>The model was trained on data up to ${dLong(mt.trained_until)}. Demand growth after that date is not included, so levels can run low or high.</li><li>One city's weather stands for the whole state.</li><li>Only national holidays are in the calendar. Regional festivals are missing.</li><li>A linear model cannot predict outages, strikes or policy changes.</li><li>Long-range outlooks are scenarios under average weather, not forecasts.</li></ul>
        <h2>Update the model</h2>
        <p>Re-run the notebook, run cell 13c to export <code>model.js</code>, and replace <code>data/model.js</code> in this project. Nothing else changes.</p>
        <p class="fine">Model file generated ${esc(mt.generated)}. ${mt.demo ? "This copy contains a demo model built from synthetic data." : ""}</p>`;
      const rows = names.map(s => ({ s, v: M.states[s].r2_B })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
      $("mdRank").innerHTML = rows.map(r => `<button class="rrow" type="button" data-s="${esc(r.s)}" aria-pressed="${r.s === A.S.sel}"><span class="n">${esc(r.s)}</span><span class="v">${r.v != null ? r.v.toFixed(2) : "n/a"}</span><span class="b"><i style="width:${Math.max(0, (r.v || 0) * 100)}%;background:${archColor(M.states[r.s].archetype)}"></i></span></button>`).join("");
      $("mdRank").querySelectorAll(".rrow").forEach(b => b.onclick = () => A.select(b.dataset.s));
    }
  };
})();
