(() => {
  const frame = document.getElementById("sec07");
  let pendingStock;
  let requested = false;
  const visible = () => frame.parentElement.classList.contains("active");

  function showPendingStock() {
    const page = frame.contentWindow;
    if (!visible() || !pendingStock || !page?.RT?.openDetail) return;
    page.document.getElementById("tab-rt").click();
    const stock = pendingStock;
    pendingStock = null;
    const focus = stock.date ? window.LongMaiCycle.fullDate(stock.date) : null;
    page.RT.openDetail(stock, focus).then(loaded => {
      if (loaded && !focus && stock.tf && stock.tf !== "D") page.RT.selectDetailTf(stock.tf);
    });
  }

  function ensureFrame() {
    if (requested) return;
    requested = true;
    frame.contentWindow.location.replace(new URL("./timing-review.html?v=503&summary=1", location.href).href);
  }

  function onTabActivated(tab) {
    if (tab === "p07" || tab === "p01") ensureFrame();
    const page = frame.contentWindow;
    if (!page?.LongMaiTiming) return;
    if (tab !== "p07") {
      if (page.RT?.visible) page.RT.onHide();
      return;
    }
    if (page.LongMaiTiming.idle) page.LongMaiTiming.activate();
    else if (!page.RT?.visible && !page.document.getElementById("view-rt")?.hidden) page.RT?.onShow();
    showPendingStock();
  }

  function loadStock(code, name, isIndex, date = "", tf = "D") {
    if (!/^\d{6}$/.test(code)) return;
    const shanghai = isIndex ? /^(000|880)/.test(code) : /^(5|6|900)/.test(code);
    const period = date || !["fs","30","60"].includes(tf) ? "D" : tf;
    pendingStock = { id: (shanghai ? "1." : "0.") + code, code, name: name || code, isIndex: !!isIndex, date, tf: period };
    window.LongMaiWorkspace?.recordInstrument("p07", code, period, isIndex, date);
    onTabActivated("p07");
  }

  frame.addEventListener("load", () => {
    if (!frame.contentWindow.LongMaiTiming) return;
    if (visible()) onTabActivated("p07");
    window.dispatchEvent(new CustomEvent("longmai:timing-ready"));
  });
  window.LongMaiTimingStudio = {
    onTabActivated,
    loadStock,
    openStockInTiming(code, name, isIndex, date) {
      window.LM.switchTab("p07");
      loadStock(code, name, isIndex, date);
    }
  };
  if (visible()) onTabActivated("p07");
  else if (!new URLSearchParams(location.search).has("tab") || new URLSearchParams(location.search).get("tab") === "overview") ensureFrame();
})();
