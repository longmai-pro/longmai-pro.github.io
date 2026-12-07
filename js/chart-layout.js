// Shared phone layout for the A-share and US chart workstations.
window.LongMaiChartLayout = (() => {
  const phone = matchMedia("(max-width: 768px)");

  function attach(shell, redraw) {
    const header = shell.querySelector(".tv-header-stack");
    const quote = shell.querySelector(".tv-cur-badge");
    const settings = shell.querySelector(".chart-settings");
    const labels = shell.querySelector(".chart-labels");

    function setSettings(open) {
      shell.classList.toggle("settings-open", open);
      settings.setAttribute("aria-expanded", String(open));
    }
    settings.addEventListener("click", () => setSettings(!shell.classList.contains("settings-open")));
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
      return phone.matches && !document.getElementById(shellId)?.classList.contains("full-annotations");
    }
  };
})();
