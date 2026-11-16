"use strict";
/* App shell: routing between pages without reloads, live weather, theme, mobile menu, error handling. */
(function () {
  const A = window.GPApp, $ = id => document.getElementById(id), host = $("pageHost");
  if (!A) {
    host.innerHTML = `<div style="max-width:560px;margin:48px 0"><h1>Model file not found</h1><p class="sub" style="margin-top:12px;color:var(--ink2)">The site needs <code>data/model.js</code> and could not load it. The file must be named exactly <code>model.js</code>. A <code>.joblib</code> file will not work, because browsers cannot read it.</p><p class="sub" style="margin-top:12px;color:var(--ink2)">Run cell <b>13c</b> in the notebook, download the <code>model.js</code> it creates and put it in the <code>data</code> folder.</p></div>`;
    return;
  }
  const { M, G, S, names, esc, TODAY, icon, toast } = A, CFG = window.GP_CONFIG || {};
  const root = document.documentElement;

  /* ---------- routes ---------- */
  const NAV = {}; let currentId = document.body.dataset.page, current = null, leaving = false;
  document.querySelectorAll(".nav-item[data-nav]").forEach(a => { NAV[a.dataset.nav] = new URL(a.getAttribute("href"), location.href).href + (location.protocol === "file:" && a.getAttribute("href").endsWith("/") ? "index.html" : ""); });
  document.querySelectorAll("a[data-nav]").forEach(a => { if (NAV[a.dataset.nav]) a.href = NAV[a.dataset.nav]; }); // freeze absolute URLs before any pushState
  const TITLES = { overview: "GridPulse: electricity demand forecasts for India" };
  const idFromLocation = () => { const clean = u => u.replace(/index\.html$/, "").replace(/\/?$/, "/").split("?")[0].split("#")[0]; return Object.keys(NAV).find(id => clean(NAV[id]) === clean(location.href)) || "overview"; };

  async function go(id, push = true) {
    if (!A.pages[id] || leaving) return;
    if (id === currentId && current) { if (push) host.scrollIntoView({ block: "start" }); return; }
    if (push) { try { history.pushState({ id }, "", NAV[id] + location.search); } catch (e) { location.href = NAV[id]; return; } }
    leaving = true; if (current && current.unmount) current.unmount();
    A.hideTip(); host.classList.add("out"); await new Promise(r => setTimeout(r, A.reduced() ? 0 : 130));
    currentId = id; document.body.dataset.page = id; chrome(); enter(false); leaving = false;
    document.body.classList.remove("nav-open"); $("menuBtn").setAttribute("aria-expanded", "false"); window.scrollTo({ top: 0 }); $("view").focus({ preventScroll: true });
  }
  function chrome() {
    const p = A.pages[currentId]; document.title = TITLES[currentId] || `${p.title} | GridPulse`; $("crumb").textContent = p.title;
    document.querySelectorAll(".nav-item").forEach(a => a.dataset.nav === currentId ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  }
  function enter(first) {
    const page = A.pages[currentId]; current = page; host.classList.remove("out");
    if (!S.weather) { host.innerHTML = A.skeleton(page.skeleton); return; }
    host.innerHTML = page.template(); [...host.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 6)));
    host.classList.add("in"); setTimeout(() => host.classList.remove("in"), 900);
    try { page.mount(); page.render({ animate: true }); } catch (e) { fail(e); }
  }
  function fail(e) { console.error(e); host.innerHTML = `<div class="notice"><span><b>This page could not be drawn.</b> ${esc(e.message || e)}</span><button class="btn" type="button" id="reloadBtn">Reload</button></div>`; $("reloadBtn").onclick = () => location.reload(); }
  A.rerender = (o = {}) => { if (!S.weather || !current || leaving) return; try { current.render(o); } catch (e) { fail(e); } };

  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-nav]"); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || location.protocol === "file:") return;
    e.preventDefault(); go(a.dataset.nav);
  });
  addEventListener("popstate", () => go(idFromLocation(), false));

  /* ---------- state selection ---------- */
  const sel = $("stateSel");
  sel.innerHTML = names.map(s => `<option>${esc(s)}</option>`).join("");
  try { const q = new URLSearchParams(location.search).get("state") || sessionStorage.getItem("gp-state"); if (q && names.includes(q)) S.sel = q; } catch (e) {}
  sel.value = S.sel;
  A.select = (st, opt) => {
    if (!names.includes(st)) return; S.sel = st; sel.value = st;
    try { sessionStorage.setItem("gp-state", st); const u = new URL(location.href); u.searchParams.set("state", st); history.replaceState(history.state, "", u); } catch (e) {}
    A.rerender({ select: true, fly: !!(opt && opt.fly) });
    if (opt === true && currentId === "analytics") $("stTitle").scrollIntoView({ behavior: A.reduced() ? "auto" : "smooth", block: "nearest" });
  };
  sel.onchange = e => A.select(e.target.value);

  /* ---------- weather ---------- */
  const DAILY = "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum";
  async function getJSON(url, ms = 25000) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error("HTTP " + r.status); const js = await r.json(); return Array.isArray(js) ? js : [js]; } finally { clearTimeout(to); }
  }
  async function loadWeather(manual) {
    const hadLive = S.source === "live"; live("pending", true);
    const lat = names.map(s => M.states[s].lat).join(","), lon = names.map(s => M.states[s].lon).join(","), tries = [];
    if (location.protocol.startsWith("http") && CFG.weatherProxy) tries.push(`${CFG.weatherProxy}?latitude=${lat}&longitude=${lon}&forecast_days=16`);
    tries.push(`${CFG.weatherDirect}?latitude=${lat}&longitude=${lon}&daily=${DAILY}&forecast_days=16&timezone=Asia%2FKolkata`);
    let js = null, err = null;
    for (const u of tries) { try { const r = await getJSON(u); if (r.length !== names.length || !r[0].daily) throw new Error("unexpected response"); js = r; break; } catch (e) { err = e; } }
    if (js) {
      S.weather = {}; names.forEach((s, i) => { const d = js[i].daily; S.weather[s] = d.time.map((t, k) => ({ iso: t, tmax: d.temperature_2m_max[k], tmin: d.temperature_2m_min[k], tmean: d.temperature_2m_mean[k], precip: d.precipitation_sum[k] || 0 })).filter(w => w.tmean != null); });
      S.source = "live"; S.fetched = new Date(); S.err = "";
    } else if (hadLive) {
      S.source = "live"; toast("Could not refresh the weather. Showing the last update from " + S.fetched.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) + ".");
    } else {
      console.warn("Live weather failed:", err); S.err = String(err && err.message || err);
      S.weather = {}; names.forEach(s => { S.weather[s] = Array.from({ length: 16 }, (_, k) => { const iso = G.addDays(TODAY, k), c = G.clim(M, s, G.dayInfo(M, iso).month); return { iso, tmax: c.tmax, tmin: c.tmean - (c.tmax - c.tmean), tmean: c.tmean, precip: c.precip }; }); });
      S.source = "fallback";
    }
    A.computeForecasts(); live(S.source, false); notices();
    if (!current || host.querySelector(".sk")) enter(true); else { A.rerender({ refreshed: true }); if (manual && js) toast("Weather updated."); }
  }
  function live(state, busy) {
    const b = $("liveBtn"); b.dataset.state = state; b.dataset.busy = busy ? "1" : "0";
    $("liveLabel").textContent = state === "live" ? "Live weather" : state === "fallback" ? "Offline estimate" : "Connecting";
    $("liveSub").textContent = state === "live" ? "Updated " + S.fetched.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : state === "fallback" ? "Normal-season weather" : "Open-Meteo";
    if (state === "pending" && S.source === "live") { $("liveLabel").textContent = "Live weather"; $("liveSub").textContent = "Refreshing"; }
  }
  function notices() {
    const n = [];
    if (M.meta.demo) n.push(`<div class="notice"><span><b>Demo model.</b> These numbers come from synthetic data so you can try the site. Replace <code>data/model.js</code> with the file exported from your notebook (cell 13c).</span></div>`);
    if (S.source === "fallback") n.push(`<div class="notice"><span><b>Live weather is not reachable</b> (${esc(S.err || "network error")}). Forecasts assume normal weather for the season.</span><button class="btn sm" type="button" id="retry">Try again</button></div>`);
    $("notices").innerHTML = n.join(""); const r = $("retry"); if (r) r.onclick = () => loadWeather(true);
  }
  $("liveBtn").onclick = () => loadWeather(true);
  setInterval(() => { if (!document.hidden) loadWeather(false); }, Math.max(5, CFG.refreshMinutes || 15) * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S.fetched && Date.now() - S.fetched > (CFG.refreshMinutes || 15) * 60000) loadWeather(false); });

  /* ---------- theme, menu, footer ---------- */
  $("themeBtn").onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark"; try { localStorage.setItem("gp-theme", root.dataset.theme); } catch (e) {}
    A.rerender({ theme: true });
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!root.dataset.theme) A.rerender({ theme: true }); });
  const nav = open => { document.body.classList.toggle("nav-open", open); $("menuBtn").setAttribute("aria-expanded", String(open)); };
  $("menuBtn").onclick = () => nav(true); $("sideClose").onclick = () => nav(false); $("scrim").onclick = () => nav(false);
  addEventListener("keydown", e => { if (e.key === "Escape") nav(false); });
  $("modelNote").textContent = `Model trained to ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(G.parseISO(M.meta.trained_until))} · ${names.length} states`;
  $("foot").innerHTML = `Weather by <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0). Demand: POSOCO via Kaggle. Generation: Ember. Map © OpenStreetMap contributors, © CARTO. FODS course project, Vishwakarma Institute of Technology, Pune.`;

  /* re-draw charts when the content column changes width */
  let rt, lastW = 0; new ResizeObserver(() => { const w = host.clientWidth; if (Math.abs(w - lastW) < 2) return; lastW = w; clearTimeout(rt); rt = setTimeout(() => { if (currentId !== "map") A.rerender({}); }, 160); }).observe(host);

  /* ---------- start ---------- */
  chrome(); enter(true); live("pending", true); loadWeather(false);
})();
