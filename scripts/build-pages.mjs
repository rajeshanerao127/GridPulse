/* Generates one real HTML file per page from a single template, so every page has its own URL,
   title and description, works without a server rewrite, and still navigates like an app.
   Run after editing PAGES or the template:  node scripts/build-pages.mjs */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ICONS = (() => { const w = {}; new Function("window", readFileSync(join(ROOT, "js/icons.js"), "utf8"))(w); return w.GP_ICONS; })();
const icon = n => `<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

export const PAGES = [
  { id: "overview", dir: "", label: "Overview", group: "Monitor", icon: "layout-dashboard", title: "Overview", desc: "National electricity demand for the next 14 days, ranked by state, from your trained model and live weather." },
  { id: "map", dir: "map", label: "Live Map", group: "Monitor", icon: "map", title: "Live Map", desc: "Interactive map of forecast electricity demand, weather effect and temperature for every state." },
  { id: "forecast", dir: "forecast", label: "Demand Forecast", group: "Plan", icon: "chart-line", title: "Demand Forecast", desc: "Day-by-day electricity demand forecast for one Indian state with live weather and an error band." },
  { id: "scenarios", dir: "scenarios", label: "Scenario Planner", group: "Plan", icon: "sliders-horizontal", title: "Scenario Planner", desc: "Change temperature, rain and calendar flags to see how a state's electricity demand responds." },
  { id: "outlook", dir: "outlook", label: "Long-term Outlook", group: "Plan", icon: "calendar-range", title: "Long-term Outlook", desc: "Twelve-month demand outlook per state under normal weather, with an optional growth trend." },
  { id: "analytics", dir: "analytics", label: "State Analytics", group: "Analyze", icon: "chart-column", title: "State Analytics", desc: "Compare what drives electricity demand in each state: heat, weekends, festivals and growth." },
  { id: "model", dir: "model", label: "Model & Data", group: "Reference", icon: "book-open", title: "Model & Data", desc: "How the GridPulse model works, which data it uses and what its limits are." }
];

const SITE = "GridPulse";
const rel = depth => (depth ? "../".repeat(depth) : "./");
const href = (page, depth) => page.dir === "" ? (depth ? "../" : "./") : `${depth ? "../" : "./"}${page.dir}/`;

function nav(current, depth) {
  const groups = [...new Set(PAGES.map(p => p.group))];
  return groups.map(g => `<div class="nav-group"><p class="nav-label">${g}</p>${PAGES.filter(p => p.group === g).map(p =>
    `<a class="nav-item" href="${href(p, depth)}" data-nav="${p.id}"${p.id === current.id ? ' aria-current="page"' : ""} title="${p.label}">${icon(p.icon)}<span>${p.label}</span></a>`).join("")}</div>`).join("");
}

function render(page) {
  const depth = page.dir ? 1 : 0, R = rel(depth), title = page.id === "overview" ? `${SITE}: electricity demand forecasts for India` : `${page.title} | ${SITE}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${page.desc}">
<meta name="theme-color" content="#171717" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)">
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}"><meta property="og:title" content="${title}"><meta property="og:description" content="${page.desc}">
<meta name="twitter:card" content="summary">
<meta name="gp-root" content="${R}">
<link rel="icon" href="${R}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${R}fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${R}vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="${R}css/base.css">
<link rel="stylesheet" href="${R}css/shell.css">
<link rel="stylesheet" href="${R}css/components.css">
<script src="${R}js/theme-init.js"></script>
</head>
<body data-page="${page.id}">
<a class="skip" href="#view">Skip to content</a>
<div class="shell">
  <aside class="side" id="side" aria-label="Main">
    <div class="side-top">
      <a class="brand" href="${href(PAGES[0], depth)}" aria-label="GridPulse home" data-nav="overview">
        <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="var(--ink)"/><path d="M4 18h6l3-9 4 15 3-10 2 4h6" fill="none" stroke="var(--bg)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>GridPulse</span></a>
      <button class="icon-btn side-close" id="sideClose" type="button" aria-label="Close menu">${icon("x")}</button>
    </div>
    <nav class="nav" aria-label="Pages">${nav(page, depth)}</nav>
    <div class="side-foot">
      <button class="live" id="liveBtn" type="button" title="Refresh live weather" data-state="pending">
        <span class="dot" aria-hidden="true"></span><span class="live-text"><b id="liveLabel">Connecting</b><small id="liveSub">Live weather</small></span>${icon("refresh-cw")}
      </button>
      <p class="model-note" id="modelNote"></p>
    </div>
  </aside>
  <div class="scrim" id="scrim"></div>
  <div class="main">
    <header class="top">
      <button class="icon-btn menu-btn" id="menuBtn" type="button" aria-label="Open menu" aria-controls="side" aria-expanded="false">${icon("menu")}</button>
      <p class="crumb"><span>GridPulse</span>${icon("chevron-right")}<b id="crumb">${page.label}</b></p>
      <div class="top-tools">
        <label class="sel-wrap"><span class="sr">State</span><select id="stateSel" aria-label="State"></select></label>
        <button class="icon-btn" id="themeBtn" type="button" aria-label="Switch colour theme" title="Switch colour theme"><span class="i-sun">${icon("sun")}</span><span class="i-moon">${icon("moon")}</span></button>
      </div>
    </header>
    <main id="view" tabindex="-1">
      <div id="notices" aria-live="polite"></div>
      <div id="pageHost"></div>
      <noscript><p class="notice">GridPulse runs its forecasting model in your browser, so it needs JavaScript turned on.</p></noscript>
    </main>
    <footer class="foot" id="foot"></footer>
  </div>
</div>
<div id="tip" role="status"></div>
<div id="toasts" aria-live="polite"></div>
<script src="${R}vendor/d3.min.js"></script>
<script src="${R}vendor/leaflet/leaflet.js"></script>
<script src="${R}js/config.js"></script>
<script src="${R}data/model.js"></script>
<script src="${R}data/geo.js"></script>
<script src="${R}js/icons.js"></script>
<script src="${R}js/core.js"></script>
<script src="${R}js/ui.js"></script>
<script src="${R}js/pages/overview.js"></script>
<script src="${R}js/pages/map.js"></script>
<script src="${R}js/pages/forecast.js"></script>
<script src="${R}js/pages/scenarios.js"></script>
<script src="${R}js/pages/outlook.js"></script>
<script src="${R}js/pages/analytics.js"></script>
<script src="${R}js/pages/model.js"></script>
<script src="${R}js/app.js"></script>
</body>
</html>
`;
}

for (const p of PAGES) {
  const out = join(ROOT, p.dir, "index.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, render(p));
}
console.log("Wrote", PAGES.length, "pages");
