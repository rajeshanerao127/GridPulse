/* Runs before first paint so the saved theme never flashes. */
try { var t = localStorage.getItem("gp-theme"); if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; } catch (e) {}
