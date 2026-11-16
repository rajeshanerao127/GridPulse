"use strict";
(function () {
  const A = window.GPApp; if (!A) return;
  const { M, G, S, names, archColor, $, esc, f0, f1, pct1, dFmt, dShort, cssVar, isDark, heatScale, icon, TODAY, TOMORROW, countUp, reduced } = A;
  const CFG = window.GP_CONFIG || {};
  let map, tiles, outline, mk = {}, day = 1, layer = "demand", playing = false, timer, raf, tileOk = 0, tileErr = 0, vmax = 1, ro, cur = {};

  const nDays = () => Math.min(14, (S.fc[names[0]] || []).length);
  const scaleR = () => ($("map") && $("map").clientWidth < 520 ? 0.7 : 1);
  const radius = v => (4 + 22 * Math.sqrt(Math.max(0, v) / vmax)) * scaleR();
  function palette() { const dark = isDark(); return { accent: cssVar("--accent"), down: cssVar("--down"), up: cssVar("--up"), neutral: dark ? "#6b6b70" : "#c9c9ce", ring: cssVar("--card"), ink: cssVar("--ink"), hs: heatScale() }; }
  function look(st, k, P) {
    const d = S.fc[st][k], pct = d.normal > 0 ? d.weatherEffect / d.normal * 100 : 0; let c;
    if (layer === "demand") c = P.accent; else if (layer === "effect") c = d3.scaleLinear().domain([-8, 0, 8]).range([P.down, P.neutral, P.up]).clamp(true)(pct); else c = P.hs(d.tmean);
    return { r: radius(d.pred), c: d3.color(c).formatHex() };
  }
  const tt = st => { const d = S.fc[st][day], pct = d.normal > 0 ? d.weatherEffect / d.normal * 100 : 0; return `<b>${esc(st)}</b><br>${f0(d.pred)} MU · ${dFmt(d.iso)}<br>${pct1(pct)} vs normal weather<br>${Math.round(d.tmean)} °C${d.precip >= 1 ? `, ${Math.round(d.precip)} mm rain` : ""}`; };

  A.pages.map = {
    title: "Live Map", skeleton: "map",
    template: () => `
      <div class="page-head"><div class="txt"><p class="eyebrow" id="mpEye"></p><h1>Live Map</h1><p class="sub">Circle size is each state's forecast demand. Colour shows demand, the weather effect or temperature. Scrub or play through the next two weeks.</p></div></div>
      <div class="maplayout">
        <div class="mapwrap" id="mapWrap"><div id="map" role="region" aria-label="Map of forecast demand by state"></div>
          <div class="mapbar"><div class="seg" id="mapLayer" role="group" aria-label="Map layer"><button type="button" data-l="demand">Demand</button><button type="button" data-l="effect">Weather effect</button><button type="button" data-l="temp">Temperature</button></div></div>
          <div class="maplive"><span class="chip" id="mapChip"><i class="dot"></i><span></span></span></div>
          <div class="mapnote" id="mapNote" hidden>Basemap tiles are unavailable. States are shown on the India outline.</div>
          <div class="maplegend" id="mapLegend"></div>
          <div class="scrub"><button class="icon-btn" id="mapPlay" type="button" aria-label="Play through the forecast">${icon("play")}</button><span class="when" id="mapWhen"></span><input type="range" id="mapDay" min="0" max="13" step="1" aria-label="Forecast day"></div>
        </div>
        <div class="stack">
          <section class="card panel" id="mapPanel" aria-live="polite"></section>
          <section class="card"><div class="card-h"><h3>All states</h3><p class="fine">Select to fly to a state</p></div><input type="search" id="mpSearch" placeholder="Search" aria-label="Search states" autocomplete="off"><div class="rank-total" id="mpTotal"></div><div class="rank" id="mpRank" style="max-height:320px"></div></section>
        </div>
      </div>
      <p class="fine" id="mapFoot" style="margin-top:16px">Boundaries are indicative and not an authority on India's borders. Demand is each state's total forecast for the day in million units (MU).</p>`,
    mount() {
      tileOk = 0; tileErr = 0; cur = {}; mk = {}; day = Math.min(1, nDays() - 1);
      $("mapDay").max = nDays() - 1; $("mapDay").value = day;
      $("mapLayer").querySelectorAll("button").forEach(b => b.onclick = () => { layer = b.dataset.l; syncLayer(); restyle(true); legend(); });
      $("mapDay").oninput = e => { day = +e.target.value; stop(); restyle(true); panel(); when(); };
      $("mapPlay").onclick = () => playing ? stop() : play();
      $("mpSearch").oninput = e => A.rank($("mpRank"), $("mpTotal"), e.target.value, false);
      vmax = Math.max(1, ...names.flatMap(s => S.fc[s].slice(0, nDays()).map(d => d.pred)));
      buildMap();
      ro = new ResizeObserver(() => map && map.invalidateSize()); ro.observe($("mapWrap"));
    },
    unmount() { stop(); cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (map) { map.remove(); map = null; } mk = {}; },
    render(o = {}) {
      $("mpEye").textContent = `${names.length} states · ${S.source === "live" ? "live weather" : "normal-season weather"}`;
      vmax = Math.max(1, ...names.flatMap(s => S.fc[s].slice(0, nDays()).map(d => d.pred)));
      if (o.theme && map) { setTiles(); outline && outline.setStyle(outlineStyle()); }
      syncLayer(); chip(); when(); legend(); panel();
      A.rank($("mpRank"), $("mpTotal"), $("mpSearch").value, o.animate);
      restyle(!o.animate && !o.theme);
      if (o.fly && map && mk[S.sel]) map.flyTo(mk[S.sel].getLatLng(), Math.max(map.getZoom(), 5.5), { duration: reduced() ? 0 : 0.8 });
    }
  };

  function outlineStyle() { return { color: cssVar("--map-edge"), weight: 1, fillColor: cssVar("--map-land"), fillOpacity: tileOk > 0 || tileErr < 3 ? 0 : 1, interactive: false }; }
  function setTiles() {
    if (tiles) { map.removeLayer(tiles); tiles = null; }
    const T = CFG.tiles; if (!T) return;
    tiles = L.tileLayer(isDark() ? T.dark : T.light, { subdomains: T.subdomains || "abc", attribution: T.attribution || "", maxZoom: 8, minZoom: 4, crossOrigin: false });
    tiles.on("tileload", () => { tileOk++; $("mapNote") && ($("mapNote").hidden = true); outline && outline.setStyle(outlineStyle()); });
    tiles.on("tileerror", () => { tileErr++; if (tileErr >= 3 && tileOk === 0) { $("mapNote") && ($("mapNote").hidden = false); outline && outline.setStyle(outlineStyle()); } });
    tiles.addTo(map); tiles.bringToBack();
  }
  function buildMap() {
    map = L.map("map", { zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 4, maxZoom: 8, worldCopyJump: false, attributionControl: true, zoomControl: false });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    map.fitBounds([[6, 67.5], [36.5, 98.5]], { padding: [16, 16] }); map.setMaxBounds([[-4, 55], [46, 110]]);
    map.attributionControl.setPrefix(false);
    setTiles();
    if (window.GP_GEO) outline = L.geoJSON(window.GP_GEO, { style: outlineStyle }).addTo(map);
    const P = palette();
    names.forEach(st => { const s = M.states[st], l = look(st, day, P);
      mk[st] = L.circleMarker([s.lat, s.lon], { radius: l.r, weight: 1.5, color: P.ring, fillColor: l.c, fillOpacity: 0.72, bubblingMouseEvents: false })
        .bindTooltip(() => tt(st), { className: "gp-tt", direction: "top", offset: [0, -4], opacity: 1 }).on("click", () => A.select(st)).addTo(map); cur[st] = l; });
    syncLayer();
  }
  function syncLayer() { $("mapLayer").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.l === layer)); }

  /* tween every marker to the values for the current day and layer */
  function restyle(animate) {
    if (!map) return; const P = palette(), t0 = performance.now(), dur = 380, from = {}, to = {};
    names.forEach(st => { from[st] = cur[st] || look(st, day, P); to[st] = look(st, day, P); });
    const apply = (st, r, c) => { mk[st].setRadius(r); mk[st].setStyle({ fillColor: c, color: st === S.sel ? P.ink : P.ring, weight: st === S.sel ? 3 : 1.5 }); };
    cancelAnimationFrame(raf);
    if (!animate || reduced()) { names.forEach(st => { apply(st, to[st].r, to[st].c); cur[st] = to[st]; }); sel(); return; }
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      names.forEach(st => { apply(st, from[st].r + (to[st].r - from[st].r) * e, d3.interpolateRgb(from[st].c, to[st].c)(e)); });
      if (k < 1) raf = requestAnimationFrame(step); else { names.forEach(st => cur[st] = to[st]); sel(); } };
    raf = requestAnimationFrame(step);
  }
  function sel() { if (mk[S.sel]) mk[S.sel].bringToFront(); }

  function when() {
    const d = S.fc[names[0]][day], tag = d.iso === TODAY ? "Today" : d.iso === TOMORROW ? "Tomorrow" : new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(G.parseISO(d.iso));
    $("mapWhen").textContent = `${tag} · ${dShort(d.iso)}`; $("mapDay").value = day;
  }
  function chip() {
    const c = $("mapChip"), t = c.querySelector("span"); c.dataset.state = S.source;
    t.textContent = S.source === "live" ? `Live weather · updated ${S.fetched.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : S.source === "fallback" ? "Normal-season estimate" : "Loading weather";
  }
  function play() {
    if (!map) return; playing = true; $("mapPlay").innerHTML = icon("pause"); $("mapPlay").setAttribute("aria-label", "Pause");
    timer = setInterval(() => { day = (day + 1) % nDays(); restyle(true); panel(); when(); }, 1100);
  }
  function stop() { playing = false; clearInterval(timer); const b = $("mapPlay"); if (b) { b.innerHTML = icon("play"); b.setAttribute("aria-label", "Play through the forecast"); } }

  function legend() {
    const P = palette(), sizes = [0.25, 0.5, 1].map(f => ({ f, r: radius(vmax * f) })), box = $("mapLegend");
    let head = "";
    if (layer === "demand") head = `<span>Circle size: demand per day</span>`;
    if (layer === "effect") head = `<span>Colour: weather effect vs normal</span><div class="ramp" style="background:linear-gradient(90deg,${P.down},${P.neutral},${P.up})"></div><div class="ends"><span>−8%</span><span>0</span><span>+8%</span></div>`;
    if (layer === "temp") head = `<span>Colour: mean temperature</span><div class="ramp" style="background:linear-gradient(90deg,${[12, 20, 28, 36, 40].map(t => P.hs(t)).join(",")})"></div><div class="ends"><span>12 °C</span><span>26</span><span>40 °C</span></div>`;
    box.innerHTML = `${head}<div class="sizes">${sizes.map(s => `<span><i style="width:${s.r * 2}px;height:${s.r * 2}px"></i>${f0(vmax * s.f)}</span>`).join("")}<small style="align-self:center;color:var(--muted)">MU</small></div>`;
  }
  function panel() {
    const st = S.sel, s = M.states[st], d = S.fc[st][day], pct = d.normal > 0 ? d.weatherEffect / d.normal * 100 : 0, el = $("mapPanel");
    const link = id => document.querySelector(`.nav [data-nav="${id}"]`).getAttribute("href");
    el.innerHTML = `<div><p class="eyebrow">${dShort(d.iso)} · selected state</p><h2 style="margin-top:4px">${esc(st)}</h2><span class="group-chip fine" style="margin-top:4px"><i style="background:${archColor(s.archetype)}"></i>${esc(s.archetype)}</span></div>
      <div class="stat-row"><div class="stat"><p class="l">Demand</p><p class="v" id="mpMU">${f0(d.pred)}<small class="fine"> MU</small></p></div><div class="stat"><p class="l">Vs normal weather</p><p class="v ${pct > 0.5 ? "pos" : pct < -0.5 ? "neg" : ""}">${pct1(pct)}</p></div>
      <div class="stat"><p class="l">Mean temperature</p><p class="v">${Math.round(d.tmean)} °C</p></div><div class="stat"><p class="l">Rain</p><p class="v">${Math.round(d.precip)} mm</p></div></div>
      <p class="fine">Typical error ±${f1(s.rmse_B)} MU${d.info.holidayName ? ` · ${esc(d.info.holidayName)}` : ""}${d.info.weekend ? " · Weekend" : ""}</p>
      <div class="btn-row"><a class="btn primary" href="${link("forecast")}" data-nav="forecast">Open forecast</a><a class="btn" href="${link("scenarios")}" data-nav="scenarios">Plan a scenario</a></div>`;
  }
})();
