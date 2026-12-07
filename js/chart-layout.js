// Shared display modes for the A-share and US chart workstations.
window.LongMaiChartLayout = (() => {
  const phone = matchMedia("(max-width: 768px)");

  function attach(shell, redraw) {
    const header = shell.querySelector(".tv-header-stack");
    const quote = shell.querySelector(".tv-cur-badge");
    const settings = shell.querySelector(".chart-settings");
    const labels = shell.querySelector(".chart-labels");
    const button = shell.querySelector(".chart-mode");
    const key = "longmai_chart_display_" + shell.id;
    let analysis = false;
    try { analysis = localStorage.getItem(key) === "analysis"; } catch {}

    function setMode(full, save) {
      analysis = full;
      shell.classList.toggle("simple-mode", !full);
      button.setAttribute("aria-pressed", String(full));
      button.textContent = full ? "分析图" : "简洁图";
      button.title = full ? "切换到简洁图" : "切换到分析图";
      shell.dispatchEvent(new Event("chartmode"));
      if (save) { try { localStorage.setItem(key, full ? "analysis" : "simple"); } catch {} }
      redraw();
    }

    function setSettings(open) {
      shell.classList.toggle("settings-open", open);
      settings.setAttribute("aria-expanded", String(open));
    }
    setMode(analysis, false);
    button.addEventListener("click", () => setMode(!analysis, true));
    settings.addEventListener("click", () => {
      const opening = !shell.classList.contains("settings-open");
      setSettings(opening);
      if (opening && !analysis) setMode(true, true);
    });
    quote.addEventListener("click", event => {
      if (!event.target.closest(".instrument-pick")) return;
      if (phone.matches) setSettings(true);
      header.querySelector(".tv-inline-inp")?.focus();
    });
    labels.addEventListener("click", () => {
      const full = shell.classList.toggle("full-annotations");
      labels.setAttribute("aria-pressed", String(full));
      redraw();
    });
    phone.addEventListener("change", redraw);
  }

  return {
    attach,
    updateStatus(shell, name, loading, barCount) {
      const banner = shell.querySelector(".plot-state");
      const state = loading ? "loading" : barCount ? "ready" : "empty";
      shell.dataset.plotState = state;
      banner.hidden = state === "ready";
      if (banner.hidden) return;
      const message = loading ? `正在读取${name}行情…` : `暂未取得${name}的行情`;
      const status = banner.querySelector("[role=status]");
      if (status.textContent !== message) status.textContent = message;
      banner.querySelector("button").hidden = loading;
    },
    compact(shellId) {
      const shell = document.getElementById(shellId);
      return shell?.classList.contains("simple-mode") ||
        (phone.matches && !shell?.classList.contains("full-annotations"));
    }
  };
})();
