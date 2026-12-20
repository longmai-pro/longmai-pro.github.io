(() => {
  const frame = document.getElementById("sec07");
  let pendingStock;
  let requested = false;

  function showPendingStock() {
    const page = frame.contentWindow;
    if (!pendingStock || !page?.RT?.openDetail) return;
    page.document.getElementById("tab-rt").click();
    const stock = pendingStock;
    pendingStock = null;
    const focus = stock.date ? window.LongMaiCycle.fullDate(stock.date) : null;
    page.RT.openDetail(stock, focus).then(loaded => {
      if (loaded && stock.tf && stock.tf !== "D") page.RT.selectDetailTf(stock.tf);
    });
  }

  function onTabActivated(tab) {
    if (tab === "p07" && !requested) {
      requested = true;
      frame.contentWindow.location.replace(new URL("./timing-review.html?v=400", location.href).href);
    }
  }

  function loadStock(code, name, isIndex, date = "", tf = "D") {
    if (!/^\d{6}$/.test(code)) return;
    const shanghai = isIndex ? /^000/.test(code) : /^(6|900)/.test(code);
    pendingStock = { id: (shanghai ? "1." : "0.") + code, code, name: name || code, date, tf };
    window.LongMaiWorkspace?.recordInstrument("p07", code, tf, isIndex);
    onTabActivated("p07");
    showPendingStock();
  }

  frame.addEventListener("load", showPendingStock);
  window.LongMaiTimingStudio = {
    onTabActivated,
    loadStock,
    openStockInTiming(code, name, isIndex, date) {
      window.LM.switchTab("p07");
      loadStock(code, name, isIndex, date);
    }
  };
  if (frame.parentElement.classList.contains("active")) onTabActivated("p07");
})();
