// Keep shareable route state in the URL and return to the originating workspace.
(() => {
  const lm = window.LM;
  const tabs = {
    overview: "p01", plan: "p02", ladder: "p03", radar: "p04", ranks: "p05",
    chan: "p06", timing: "p07", us: "p08"
  };
  const names = Object.fromEntries(Object.entries(tabs).map(([name, tab]) => [tab, name]));
  const instruments = new Map();
  const back = document.getElementById("routeBack");
  let applying = false;
  let version = 0;
  const stockCode = /^\d{6}$/;
  const ticker = /^[A-Z0-9.^-]{1,14}$/;
  const formats = new Set(["day", "week", "m1", "m5", "m15", "m30", "m60", "ts_5d", "ts_reg", "ts_pre", "ts_post", "ts_night", "ts_all", "D", "fs", "30", "60"]);
  const currentDepth = () => Number(history.state?.longmaiDepth) || 0;
  const updateBack = () => { back.hidden = !currentDepth(); };
  const validDate = date => {
    if (!/^\d{8}$/.test(date || "")) return "";
    const iso = window.LongMaiCycle.fullDate(date);
    const n = Date.parse(iso);
    return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === iso ? date : "";
  };

  function route() {
    const q = new URLSearchParams(location.search);
    const tab = tabs[q.get("tab")] || "p01";
    const symbol = q.get("symbol")?.toUpperCase() || "";
    return {
      tab, date: validDate(q.get("date")),
      review: q.get("review") === "latest" ? "" : validDate(q.get("review")) || validDate(q.get("date")),
      symbol: tab === "p08" ? (ticker.test(symbol) ? symbol : "") : ([ "p06", "p07" ].includes(tab) && stockCode.test(symbol) ? symbol : ""),
      tf: formats.has(q.get("tf")) ? q.get("tf") : "",
      index: q.get("index") === "1"
    };
  }

  function write(patch, replace) {
    if (applying) return;
    const state = { ...route(), ...patch };
    const url = new URL(location.href);
    const params = url.searchParams;
    const values = { tab: names[state.tab], date: state.date, symbol: state.symbol, tf: state.symbol ? state.tf : "", index: state.symbol && state.index ? "1" : "" };
    // The journal may use a different trading date from the overview.
    values.review = ["p06","p07","p08"].includes(state.tab) && state.symbol && state.review !== state.date
      ? state.review || "latest" : "";
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (url.href === location.href) return;
    const historyState = { ...history.state, longmaiDepth: currentDepth() + (replace ? 0 : 1) };
    history[replace ? "replaceState" : "pushState"](historyState, "", url);
    updateBack();
  }

  function applyInstrument(next) {
    if (!next.symbol) return;
    instruments.set(next.tab, next);
    if (next.tab === "p06") {
      const chan = window.LongMaiChanStudio;
      const index = next.index ? chan.DEFAULT_INDICES.find(item => item.code === next.symbol) : null;
      const tf = chan.TF_LIST.some(item => item.id === next.tf) ? next.tf : "day";
      chan.loadStock(next.symbol, index?.name || "", next.index, tf, false, next.review);
    } else if (next.tab === "p07") {
      window.LongMaiTimingStudio.loadStock(next.symbol, "", next.index, next.review, next.tf);
    } else if (next.tab === "p08") {
      const us = window.LongMaiUSStudio;
      const tf = us.timeframes.includes(next.tf) || (next.tf.startsWith("ts_") && us.isIntraday(next.tf)) ? next.tf : "day";
      us.loadTicker(next.symbol, tf, false, next.review);
    }
  }

  function apply(initial = false) {
    const token = ++version;
    applying = true;
    const next = route();
    if (!initial) lm.closeDrawer();
    lm.switchTab(next.tab, true);
    applyInstrument(next);
    if (!initial && next.date && (next.date !== lm.ST.selectedYmd || lm.ST.followLatest)) {
      lm.selectReviewDate(next.date, false, false);
    } else if (!initial && !next.date && !lm.ST.followLatest) {
      lm.bootOrRefresh();
    }
    if (token === version) applying = false;
    updateBack();
  }

  window.LongMaiWorkspace = {
    recordTab(tab) {
      const remembered = instruments.get(tab);
      write({ tab, review: remembered?.review ?? (tab === "p08" ? "" : route().date), symbol: remembered?.symbol || "", tf: remembered?.tf || "", index: remembered?.index || false }, false);
    },
    recordDate(date, destination) {
      if (destination) {
        write({ tab: destination, date, symbol: "", tf: "", index: false }, false);
        return;
      }
      write({ date }, false);
    },
    recordInstrument(tab, symbol, tf, index = false, reviewDate = "") {
      if (!symbol || lm.ST.activeTab !== tab) return;
      const review = tab === "p08"
        ? window.LongMaiUSStudio.state.reviewUntil.slice(0,10).replaceAll("-","")
        : tab === "p06" ? window.LongMaiChanStudio.state.reviewYmd : validDate(reviewDate);
      const instrument = { tab, symbol, tf, index, review };
      instruments.set(tab, instrument);
      write(instrument, true);
    }
  };

  back.addEventListener("click", () => history.back());
  window.addEventListener("popstate", () => apply());
  apply(true);
})();
