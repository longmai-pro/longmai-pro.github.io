// Shared phone layout for the A-share and US chart workstations.
window.LongMaiChartLayout = (() => {
  const phone = matchMedia("(max-width: 768px)");

  function attach(shell, redraw) {
    const header = shell.querySelector(".tv-header-stack");
    const quote = shell.querySelector(".tv-cur-badge");
    const originalParent = quote.parentElement;
    const settings = shell.querySelector(".chart-settings");
    const labels = shell.querySelector(".chart-labels");

    function arrange() {
      (phone.matches ? header : originalParent).prepend(quote);
      redraw();
    }
    settings.addEventListener("click", () => {
      const open = shell.classList.toggle("settings-open");
      settings.setAttribute("aria-expanded", String(open));
    });
    labels.addEventListener("click", () => {
      const full = shell.classList.toggle("full-annotations");
      labels.setAttribute("aria-pressed", String(full));
      redraw();
    });
    phone.addEventListener("change", arrange);
    arrange();
  }

  return {
    attach,
    compact(shellId) {
      return phone.matches && !document.getElementById(shellId)?.classList.contains("full-annotations");
    }
  };
})();
