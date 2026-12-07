(() => {
  const frame = document.getElementById("sec07");
  let pendingStock;

  function showPendingStock() {
    const page = frame.contentWindow;
    if (!pendingStock || !page?.RT?.openDetail) return;
    page.document.getElementById("tab-rt").click();
    page.RT.openDetail(pendingStock);
    pendingStock = null;
  }

  function onTabActivated(tab) {
    if (tab === "p07" && !frame.hasAttribute("src")) {
      frame.src = "./timing-review.html";
    }
  }

  function loadStock(code, name, isIndex) {
    if (!/^\d{6}$/.test(code)) return;
    const shanghai = isIndex ? /^000/.test(code) : /^(6|900)/.test(code);
    pendingStock = { id: (shanghai ? "1." : "0.") + code, code, name: name || code };
    onTabActivated("p07");
    showPendingStock();
  }

  frame.addEventListener("load", showPendingStock);
  window.LongMaiTimingStudio = {
    onTabActivated,
    loadStock,
    openStockInTiming(code, name, isIndex) {
      window.LM.switchTab("p07");
      loadStock(code, name, isIndex);
    }
  };
  if (frame.parentElement.classList.contains("active")) onTabActivated("p07");
})();
