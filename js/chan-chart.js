/* ==========================================================================
   LongMai v24.0 · Official TradingView Pro Chan Theory & 16-Indicator Studio
   --------------------------------------------------------------------------
   - Official TradingView LightweightCharts v4.2.3 Dual-Pane Hardware Canvas
   - Ultra-Long Historical Depth: 1,600+ Daily (~7 yrs) / 800 Weekly (15 yrs) / 800 Min
   - 100% Authentic 缠中说禅 108-Lesson Engine + 16 Main/Sub Quantitative Indicators
   - 4 One-Click Presets + 2 Checkable Popover Panels (Every Item Has ⓘ Guide)
   - Interactive On-Chart Hover Trace Tooltip + 4-TF Interval-Nesting Resonance Scanner
   - 3-Tab Right Dock: 缠论诊断 (完全分类/4维背驰/机会风险) | 快速选股 | 指标与缠论百科
   ========================================================================== */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts;
  const TVC = () => window.LongMaiTVCore;
  const IND_LIB = () => window.LongMaiChanIndicators;
  const PREF_KEY = "longmai_chan_prefs_v24";

  const TF_LIST = [
    { id: "m1",   label: "1分" },
    { id: "m5",   label: "5分" },
    { id: "m15",  label: "15分" },
    { id: "m30",  label: "30分" },
    { id: "m60",  label: "60分" },
    { id: "day",  label: "日线" },
    { id: "week", label: "周线" }
  ];

  const SUBPANE_LIST = [
    { id: "macd", label: "MACD背驰" },
    { id: "vol",  label: "VOL量能" },
    { id: "obv",  label: "OBV能量" },
    { id: "kdj",  label: "KDJ" },
    { id: "rsi",  label: "RSI" },
    { id: "bias", label: "BIAS乖离" }
  ];

  const DEFAULT_INDICES = [
    { code: "000001", sym: "sh000001", name: "上证指数", short: "上证",   isIdx: true },
    { code: "399001", sym: "sz399001", name: "深证成指", short: "深成",   isIdx: true },
    { code: "399006", sym: "sz399006", name: "创业板指", short: "创业",   isIdx: true },
    { code: "000688", sym: "sh000688", name: "科创50",   short: "科创50", isIdx: true }
  ];

  const DEFAULT_LAYERS = {
    // Chan Structure
    merged: false,
    fractals: true,
    strongFxOnly: false,
    pauseConfirm: true,
    strokes: true,
    allowGapBi: true,
    segments: true,
    sameLevel: false,
    // Triple-Tier ZhongShu
    hubs: true,
    segHubs: false,
    quasiHubs: true,
    // Signals & Classification
    signals: true,
    callouts: true,
    futurePaths: true,
    // Trend Geometry
    trends: true,
    channel: false,
    keyLevels: false,
    fib: false,
    // Main Indicators (9)
    ma: true,
    ema: false,
    boll: false,
    supertrend: false,
    bbi: false,
    chipBar: true,
    chips: false,
    ztGaps: true,
    volPatterns: true,
    anomaly: true
  };

  const PRESETS = {
    pure: {
      label: "🎯 缠论纯净",
      subPane: "macd",
      layers: {
        merged: false, fractals: true, strongFxOnly: true, pauseConfirm: false,
        strokes: true, allowGapBi: true, segments: true, sameLevel: false,
        hubs: true, segHubs: false, quasiHubs: false,
        signals: true, callouts: false, futurePaths: false,
        trends: false, channel: false, keyLevels: false, fib: false,
        ma: true, ema: false, boll: false, supertrend: false, bbi: false, chips: false,
        ztGaps: false, volPatterns: false, anomaly: false
      }
    },
    short: {
      label: "🔥 短线龙头",
      subPane: "macd",
      layers: {
        merged: false, fractals: true, strongFxOnly: false, pauseConfirm: true,
        strokes: true, allowGapBi: true, segments: true, sameLevel: false,
        hubs: true, segHubs: false, quasiHubs: true,
        signals: true, callouts: true, futurePaths: true,
        trends: true, channel: false, keyLevels: false, fib: false,
        ma: true, ema: false, boll: false, supertrend: false, bbi: false, chips: false,
        ztGaps: true, volPatterns: true, anomaly: true
      }
    },
    trend: {
      label: "📐 趋势全标",
      subPane: "macd",
      layers: {
        merged: false, fractals: false, strongFxOnly: true, pauseConfirm: false,
        strokes: true, allowGapBi: true, segments: true, sameLevel: false,
        hubs: true, segHubs: true, quasiHubs: true,
        signals: true, callouts: true, futurePaths: true,
        trends: true, channel: true, keyLevels: true, fib: true,
        ma: true, ema: false, boll: true, supertrend: true, bbi: false, chips: true,
        ztGaps: false, volPatterns: false, anomaly: false
      }
    },
    teach: {
      label: "🔬 教学解剖",
      subPane: "macd",
      layers: {
        merged: true, fractals: true, strongFxOnly: false, pauseConfirm: true,
        strokes: true, allowGapBi: true, segments: true, sameLevel: true,
        hubs: true, segHubs: true, quasiHubs: true,
        signals: true, callouts: true, futurePaths: true,
        trends: true, channel: false, keyLevels: false, fib: false,
        ma: true, ema: false, boll: false, supertrend: false, bbi: false, chips: false,
        ztGaps: false, volPatterns: false, anomaly: false
      }
    }
  };

  function loadSavedPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
      if (raw && typeof raw === "object") return raw;
    } catch {}
    return null;
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        preset: ST.preset,
        biMode: ST.biMode,
        subPane: ST.subPane,
        layers: ST.layers
      }));
    } catch {}
  }

  const saved = loadSavedPrefs();

  const ST = {
    mounted: false,
    shellBuilt: false,
    sym: "sh000001",
    code: "000001",
    name: "上证指数",
    isIdx: true,
    tf: "day",
    biMode: saved?.biMode || "new",
    preset: saved?.preset || "short",
    subPane: saved?.subPane || "macd",
    lightCanvas: false,
    dockOpen: true,
    dockTab: "diag",      // "diag" | "stocks" | "wiki"
    wikiQuery: "",
    openMenu: null,       // null | "chan" | "ind"
    activeInfoId: null,   // id shown in inline info card inside dropdown
    fullscreen: false,
    tool: "pan",
    layers: { ...DEFAULT_LAYERS, ...(saved?.layers || {}) },
    cache: new Map(),     // `${sym}_${tf}` -> { bars, qt }
    mtfCache: new Map(),  // `${sym}` -> { scanning, items }
    reviewYmd: "",       // Optional outer date selected in the market workspace.
    studyAt: "",         // Local replay close, YYYYMMDDHHmm in Asia/Shanghai.
    result: null,
    tvBars: [],
    qt: null,
    hoverIdx: -1,
    hitTargets: [],       // interactive hover zones on canvas overlay
    drawingsMap: new Map(),
    draft: null,
    loading: false,
    rafId: 0
  };

  const TV = {
    mainChart: null,
    subChart: null,
    candleSeries: null,
    volBgSeries: null,
    mainLines: {},        // ma5/10/20/60/120/250, ema12/26/50, bollU/M/L, bbi
    subSeries: {},        // macdHist, dif, dea, volHist, mv5, mv10, obv, maObv, k, d, j, r6, r12, r24, b5, b10, b20
    hubLines: [],
    ro: null
  };

  const getLM = () => window.LM;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function fmtPx(p) {
    if (!Number.isFinite(p)) return "--";
    return p.toFixed(pricePrecision());
  }

  function pricePrecision() {
    return window.LongMaiChanEngine?.pricePrecision?.(ST.code, ST.isIdx) ?? 2;
  }

  // All three views (main chart, secondary chart, scan) share this close clock.
  // Minute bars use the Chinese feeds' end-of-interval timestamp; dates close at 15:00.
  function closeKey(bar, tf) {
    const s = String(bar?.t || "").replace(/\D/g, "");
    if (s.length < 8) return "";
    if (tf.startsWith("m")) return s.length >= 12 ? s.slice(0, 12) : "";
    if (tf === "week") {
      // A weekly feed may label a still-open week with the current trading day.
      // Conservatively release that bar only at the end of the week.
      const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6)-1, +s.slice(6, 8)));
      if (!Number.isFinite(d.getTime())) return "";
      d.setUTCDate(d.getUTCDate() + 5 - (d.getUTCDay() || 7));
      return d.toISOString().slice(0, 10).replaceAll("-", "") + "1500";
    }
    return s.slice(0, 8) + "1500";
  }

  const beijingNow = () => new Date(Date.now() + 8 * 3600000).toISOString().replace(/\D/g, "").slice(0, 12);
  function boundary() {
    const limit = ST.studyAt || (ST.reviewYmd ? ST.reviewYmd + "1500" : "");
    if (!limit) return "";
    const now = beijingNow();
    return limit && limit < now ? limit : now;
  }

  function barsUntil(bars, tf, cutoff) {
    if (!cutoff) return bars;
    return bars.filter(bar => {
      const end = closeKey(bar, tf);
      return end && end <= cutoff;
    });
  }

  function barTime(bar, confirm = false, tf = ST.tf) {
    const s = closeKey(bar, tf);
    if (!s) return "—";
    const date = s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
    return tf.startsWith("m") || confirm ? date + " " + s.slice(8, 10) + ":" + s.slice(10, 12) : date;
  }

  function replayBars() {
    const data = ST.cache.get(ST.sym + "_" + ST.tf);
    const cap = ST.reviewYmd ? ST.reviewYmd + "1500" : "";
    const now = beijingNow();
    const bars = barsUntil(data?.bars || [], ST.tf, cap && cap < now ? cap : now);
    return TVC()?.normalizeBars?.(bars, ST.tf.startsWith("m")) || bars;
  }

  function clearScan() {
    ST.mtfCache.clear();
    ST.scanSeq = (ST.scanSeq || 0) + 1;
  }

  function attachStudyReplay(shell) {
    const trigger = shell.querySelector("#tvStudyReplay");
    if (!window.LongMaiStudyReplay) { trigger.hidden = true; return; }
    TV.study = window.LongMaiStudyReplay.create({
      shell, trigger, minBars: 1, getBars: replayBars, notify: showToast,
      formatTime: (bar, full) => full
        ? barTime(ST.resumeAt ? { t: ST.resumeAt } : bar, true, ST.resumeAt ? "m1" : ST.tf) + " 北京"
        : barTime(bar).slice(5),
      formatPrice: fmtPx,
      onFrame(bars) {
        ST.studyAt = ST.resumeAt || closeKey(bars.at(-1), ST.tf);
        ST.resumeAt = "";
        ST.qt = null;
        ST.draft = null;
        clearScan();
        runAnalysis(false, bars);
        syncHeaderUI();
      },
      onExit() {
        ST.studyAt = "";
        ST.draft = null;
        ST.qt = ST.reviewYmd ? null : ST.cache.get(ST.sym + "_" + ST.tf)?.qt;
        clearScan();
        runAnalysis();
        syncHeaderUI();
      }
    });
  }

  function codeToSym(code, isIdx = false) {
    const c = String(code || "").replace(/\D/g, "").slice(-6);
    if (isIdx) {
      return (/^(000|880)/.test(c) ? "sh" : "sz") + c;
    }
    if (/^(?:92|[48])/.test(c)) return "bj" + c;
    return (/^[659]/.test(c) ? "sh" : "sz") + c;
  }

  function fmtTimeAxis(t, tf) {
    const s = String(t || "");
    if (tf === "day" || tf === "week") return s.slice(2);
    if (s.length >= 12) return `${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
    return s;
  }

  function getDrawings() {
    const key = ST.sym + "_" + ST.tf + (boundary() ? "_review" : "");
    if (!ST.drawingsMap.has(key)) ST.drawingsMap.set(key, []);
    return ST.drawingsMap.get(key);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function findEncyclopediaEntry(id) {
    const enc = IND_LIB()?.ENCYCLOPEDIA;
    if (!enc) return null;
    return enc.chan.find((x) => x.id === id) || enc.indicators.find((x) => x.id === id) || null;
  }

  // -------------------------------------------------------------------------
  // 1. Ultra-Long Multi-Source Zero-CORS K-Line Fetcher
  //    Daily: 1,600-1,900 bars (~7 yrs up to LIVE today!)
  //    Weekly: 800 bars (~15.6 yrs) | Minute (m1..m60): 800 bars each!
  // -------------------------------------------------------------------------
  async function fetchJsonTimeout(url, ms = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function parseQqPayload(d, sym, tf) {
    const sub = d?.data?.[sym];
    if (!sub) return { bars: [], qt: null };
    const raw = sub[`qfq${tf}`]?.length ? sub[`qfq${tf}`] : sub[tf] || [];
    const bars = raw
      .map((row) => ({
        t: String(row[0] || ""),
        o: parseFloat(row[1]),
        c: parseFloat(row[2]),
        h: parseFloat(row[3]),
        l: parseFloat(row[4]),
        v: parseFloat(row[5]) || 0
      }))
      .filter(b => validBar(b, tf));

    let qt = null;
    const qtArr = sub.qt?.[sym];
    if (Array.isArray(qtArr) && qtArr.length > 32) {
      const px = parseFloat(qtArr[3]) || 0;
      const prev = parseFloat(qtArr[4]) || 0;
      const pct = Number.isFinite(parseFloat(qtArr[32]))
        ? parseFloat(qtArr[32])
        : (prev > 0 ? +(((px / prev) - 1) * 100).toFixed(2) : 0);
      qt = { name: (qtArr[1] || "").trim(), px, prev, pct, time: String(qtArr[30] || "") };
    }
    return { bars, qt: qt?.px > 0 ? qt : null };
  }

  function validBar(b, tf) {
    return Boolean(closeKey(b, tf)) && [b.o, b.h, b.l, b.c].every(Number.isFinite) &&
      b.l > 0 && b.l <= Math.min(b.o,b.c) && b.h >= Math.max(b.o,b.c);
  }

  async function fetchFromEastmoney(sym, tf, count = 800) {
    const secid = (sym.startsWith("sh") ? "1." : "0.") + sym.slice(2);
    const kltMap = { m1: 1, m5: 5, m15: 15, m30: 30, m60: 60, day: 101, week: 102 };
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=${kltMap[tf] || 101}&fqt=1&end=20500101&lmt=${count}`;
    const d = await fetchJsonTimeout(url, 8000);
    const klines = d?.data?.klines;
    if (!Array.isArray(klines) || !klines.length) throw new Error("em empty");
    const isMin = tf.startsWith("m");
    const bars = klines.map((line) => {
      const p = String(line).split(",");
      const rawT = p[0] || "";
      return {
        t: isMin ? rawT.replace(/[- :]/g, "").slice(0, 12) : rawT.slice(0, 10),
        o: parseFloat(p[1]), c: parseFloat(p[2]), h: parseFloat(p[3]), l: parseFloat(p[4]), v: parseFloat(p[5]) || 0
      };
    }).filter(b => validBar(b, tf));
    const last = bars[bars.length - 1], prev = bars.length > 1 ? bars[bars.length - 2].c : (parseFloat(d?.data?.preKPrice) || last?.o || 0);
    const px = last?.c || 0, pct = prev > 0 ? +(((px / prev) - 1) * 100).toFixed(2) : 0;
    return { bars, qt: { name: (d?.data?.name || "").trim(), px, prev, pct, barOnly: true } };
  }

  async function fetchKlines(sym, tf, force = false) {
    const key = `${sym}_${tf}`;
    if (!force && ST.cache.has(key)) return ST.cache.get(key);

    const isMin = tf.startsWith("m");
    let archive = [];
    const cache = payload => {
      if (archive.length && payload.bars.length) {
        const combined = new Map([...archive, ...payload.bars].map(bar => [bar.t, bar]));
        payload.bars = Array.from(combined.values()).sort((a,b) => a.t.localeCompare(b.t));
      }
      ST.cache.set(key, payload);
      return payload;
    };

    try {
      if (tf === "day") {
        // Stitch 2 parallel windows: 2019-06..2024-06 (old 1000) + latest 800 (incl. LIVE today bar & qt!)
        const uOld = `https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=${sym},day,2019-06-01,2024-06-30,1000,qfq`;
        const uNew = `https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=${sym},day,,,800,qfq`;
        const [rOld, rNew] = await Promise.allSettled([fetchJsonTimeout(uOld, 7500), fetchJsonTimeout(uNew, 7500)]);
        if (rOld.status === "fulfilled") archive = parseQqPayload(rOld.value, sym, "day").bars;
        if (rNew.status === "fulfilled") {
          const p = parseQqPayload(rNew.value, sym, "day");
          if (p.bars.length) return cache(p);
        }
      } else if (tf === "week") {
        const u = `https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=${sym},week,,,800,qfq`;
        const p = parseQqPayload(await fetchJsonTimeout(u, 7500), sym, "week");
        if (p.bars.length) return cache(p);
      } else if (isMin) {
        const u = `https://ifzq.gtimg.cn/appstock/app/kline/mkline?param=${sym},${tf},,800`;
        const p = parseQqPayload(await fetchJsonTimeout(u, 7500), sym, tf);
        if (p.bars.length) return cache(p);
      }
    } catch (err) {
      console.warn("[ChanStudio] Tencent fetch warning, falling back:", err?.message || err);
    }

    // Fallback 1: Tencent standard endpoint
    try {
      const u2 = isMin
        ? `https://ifzq.gtimg.cn/appstock/app/kline/mkline?param=${sym},${tf},,320`
        : `https://ifzq.gtimg.cn/appstock/app/fqkline/get?param=${sym},${tf},,,640,qfq`;
      const p = parseQqPayload(await fetchJsonTimeout(u2, 7000), sym, tf);
      if (p.bars.length) return cache(p);
    } catch {}

    // Fallback 2: Eastmoney
    try {
      const p = await fetchFromEastmoney(sym, tf, 800);
      if (p.bars.length) return cache(p);
    } catch {}

    // A failed refresh cannot remove the reference data used by a live replay.
    if (force && ST.cache.has(key)) return { ...ST.cache.get(key), stale: true };
    return { bars: [], qt: null };
  }

  // -------------------------------------------------------------------------
  // 2. Persistent Dual-Pane TradingView LightweightCharts Engine
  // -------------------------------------------------------------------------
  function getTvPalette() {
    return ST.lightCanvas
      ? { bg: "#FAFBFC", text: "#475569", grid: "rgba(15, 23, 42, 0.055)", border: "#CBD5E1", cross: "rgba(30, 41, 59, 0.45)", labelBg: "#0F172A" }
      : { bg: "#0e1218", text: "#97a4b6", grid: "rgba(147,163,183,.09)", border: "#262e39", cross: "rgba(223,189,131,.6)", labelBg: "#374151" };
  }

  function initTradingViewCharts() {
    const lwc = LWC();
    const mainMount = document.getElementById("tvMainMount");
    const mainWrap = document.getElementById("tvMainPaneWrap");
    const subStack = document.getElementById("tvSubStack");
    const stage = document.getElementById("tvChanStage");
    if (!lwc || !mainMount || !mainWrap || !subStack || !stage || TV.mainChart) return;

    const pal = getTvPalette();
    const W = Math.max(320, mainMount.clientWidth || stage.clientWidth || 800);
    const H1 = Math.max(240, mainMount.clientHeight || 420);

    const baseOpts = {
      layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 11.5 },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      crosshair: {
        mode: lwc.CrosshairMode.Normal,
        vertLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg },
        horzLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg }
      },
      rightPriceScale: { borderColor: pal.border, minimumWidth: 68 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    };

    const mainChart = lwc.createChart(mainMount, {
      ...baseOpts, width: W, height: H1,
      rightPriceScale: { ...baseOpts.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.18 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 22, barSpacing: 8, minBarSpacing: 0.35 }
    });

    const candleSeries = mainChart.addCandlestickSeries({
      upColor: "#F23645", downColor: "#089981", borderVisible: false, wickUpColor: "#F23645", wickDownColor: "#089981"
    });
    const volBgSeries = mainChart.addHistogramSeries({
      priceFormat: { type: "volume" }, priceScaleId: "", priceLineVisible: false, lastValueVisible: false
    });
    mainChart.priceScale("").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

    const mkLine = (chart, color, lw = 1.2, dashed = false) => chart.addLineSeries({
      color, lineWidth: lw, lineStyle: dashed ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });

    TV.mainLines = {
      ma5:   mkLine(mainChart, "#F59E0B", 1.5),
      ma10:  mkLine(mainChart, "#38BDF8", 1.35),
      ma20:  mkLine(mainChart, "#A855F7", 1.25),
      ma60:  mkLine(mainChart, "#EC4899", 1.15),
      ma120: mkLine(mainChart, "#94A3B8", 1.0, true),
      ma250: mkLine(mainChart, "#64748B", 1.0, true),
      ema12: mkLine(mainChart, "#2DD4BF", 1.4),
      ema26: mkLine(mainChart, "#FB923C", 1.4),
      ema50: mkLine(mainChart, "#818CF8", 1.2),
      bollU: mkLine(mainChart, "rgba(244, 114, 182, 0.82)", 1.15, true),
      bollM: mkLine(mainChart, "rgba(251, 191, 36, 0.82)", 1.15),
      bollL: mkLine(mainChart, "rgba(56, 189, 248, 0.82)", 1.15, true),
      bbi:   mkLine(mainChart, "#E879F9", 2.0)
    };

    mainChart.subscribeCrosshairMove((param) => {
      const bars = ST.tvBars;
      if (!bars.length) return;
      if (!param || param.logical == null || !param.point || param.point.x < 0) {
        ST.hoverIdx = -1;
        TV.subMgr?.onMainCross(-1);
        TV.replayHook?.updateHoveredDate(bars[bars.length - 1], ST.tf === "day");
        updateHud(bars.length - 1);
        hideHoverCard();
        return;
      }
      const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
      ST.hoverIdx = idx;
      TV.subMgr?.onMainCross(idx);
      TV.replayHook?.updateHoveredDate(bars[idx], ST.tf === "day");
      updateHud(idx);
      checkHoverTargets(param.point.x, param.point.y);
    });
    mainChart.timeScale().subscribeVisibleLogicalRangeChange(() => scheduleOverlayDraw());

    TV.mainChart = mainChart;
    TV.candleSeries = candleSeries;
    TV.volBgSeries = volBgSeries;

    TVC()?.bindDblClickAutoScale?.(mainMount, mainChart, () => scheduleOverlayDraw());

    const hudEl = document.getElementById("tvChanHud");
    if (hudEl && hudEl.dataset.mobHudBound !== "1") {
      hudEl.dataset.mobHudBound = "1";
      hudEl.addEventListener("click", () => { if (window.innerWidth <= 768) hudEl.classList.toggle("mob-hud-expanded"); });
    }

    if (window.LongMaiReplay) {
      TV.replayHook = window.LongMaiReplay.attachDailyChartReplay({
        containerEl: mainWrap,
        mountEl: mainMount,
        getChart: () => TV.mainChart,
        getContext: () => ({
          market: "cn",
          isDaily: ST.tf === "day" && !ST.loading && ST.tvBars.length > 0,
          cutoff: boundary(),
          isIndex: ST.isIdx,
          sym: ST.sym,
          code: ST.code,
          name: ST.name,
          dailyBars: ST.tvBars,
          lastDate: ST.tvBars[ST.tvBars.length - 1]
        })
      });
    }

    const CHAN_MAIN_DEFS = [
      { id: "ma", name: "MA 均线 (5/10/20/60/120/250)", desc: "经典短线与趋势均线系统" },
      { id: "chipBar", name: "日线筹码", tag: "推荐", desc: "无遮挡显示获利盘%/均本/主峰/90%集中度/套牢盘（随光标动态变化）" },
      { id: "strokes", name: "缠论 · 笔", desc: "顶底分型连线，刻画波段骨架" },
      { id: "segments", name: "缠论 · 线段", desc: "次级别特征序列趋势线段" },
      { id: "hubs", name: "缠论 · 笔中枢 [ZD/ZG]", desc: "三笔重叠震荡区间与压力支撑线" },
      { id: "quasiHubs", name: "缠论 · 类中枢", desc: "连板/强势波段微型中继平台" },
      { id: "segHubs", name: "缠论 · 大中枢", desc: "大级别线段中枢箱体" },
      { id: "signals", name: "缠论 · 一二三类买卖点", desc: "自动标出一买/二买/三买及对应卖点" },
      { id: "callouts", name: "风险/机会标注气泡", desc: "背驰风险与关键转折提示" },
      { id: "futurePaths", name: "完全分类推演路径 (A/B/C)", desc: "右侧三路径推演（可随时取消）" },
      { id: "trends", name: "趋势线", desc: "关键高低点自动连线" },
      { id: "ztGaps", name: "涨停板与未补缺口", desc: "标注涨停/炸板/反包与跳空缺口" },
      { id: "volPatterns", name: "量价形态 (倍量/地量/避雷针)", desc: "主力进攻与派发微观形态" },
      { id: "anomaly", name: "10日100%/30日200% 监管异动线", desc: "龙头空间监管红线参考" },
      { id: "boll", name: "BOLL 布林带", desc: "20周期上中下轨通道" },
      { id: "supertrend", name: "SuperTrend 超级趋势", desc: "ATR 动态止损趋势线" },
      { id: "chips", name: "画布筹码分布柱", tag: "默认关", desc: "在K线右侧叠加筹码柱状图（默认关闭保持洁净）" }
    ];

    if (window.LongMaiSubPanes) {
      TV.subMgr = window.LongMaiSubPanes.createManager({
        storageKey: "longmai_chan_subpanes_v27",
        stageEl: stage,
        mainWrapEl: mainWrap,
        mainMountEl: mainMount,
        subStackEl: subStack,
        mainChart,
        defaultPanes: ["vol", "macd"],
        allowedPanes: ["vol", "macd", "obv", "risk", "osc", "atr_bbw", "kdj", "rsi", "bias"],
        showRsi24: true,
        minBarSpacing: 0.35,
        getPalette: getTvPalette,
        getColors: () => ({ up: "#F23645", dn: "#089981", greenUp: false, lightCanvas: ST.lightCanvas }),
        getMainLayers: () => CHAN_MAIN_DEFS.map((d) => ({ ...d, on: !!ST.layers[d.id] })),
        onToggleMainLayer: (id) => {
          ST.layers[id] = !ST.layers[id];
          savePrefs();
          if (["ma", "ema", "boll", "bbi"].includes(id)) applySeriesVisibility();
          if (["hubs", "trends", "anomaly"].includes(id)) syncHubPriceLines();
          if (id === "chipBar") updateHud(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
          syncHeaderUI();
          scheduleOverlayDraw();
        },
        onMainPreset: (preset) => {
          if (preset === "clean") {
            Object.assign(ST.layers, { ma: true, chipBar: true, strokes: false, segments: false, hubs: false, quasiHubs: false, segHubs: false, signals: false, callouts: false, futurePaths: false, trends: false, ztGaps: false, volPatterns: false, anomaly: false, boll: false, supertrend: false, chips: false });
          } else if (preset === "chan") {
            Object.assign(ST.layers, { ma: true, chipBar: true, strokes: true, segments: false, hubs: true, quasiHubs: false, segHubs: false, signals: true, callouts: false, futurePaths: false, trends: false, ztGaps: false, volPatterns: false, anomaly: true, boll: false, supertrend: false, chips: false });
          } else if (preset === "full") {
            Object.assign(ST.layers, { ma: true, chipBar: true, strokes: true, segments: true, hubs: true, quasiHubs: true, segHubs: false, signals: true, callouts: true, futurePaths: true, trends: true, ztGaps: true, volPatterns: true, anomaly: true, boll: false, supertrend: false, chips: false });
          }
          savePrefs();
          applySeriesVisibility();
          syncHubPriceLines();
          syncHeaderUI();
          updateHud(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
          scheduleOverlayDraw();
        },
        onMainResize: () => scheduleOverlayDraw(),
        onCrossIdx: (idx) => {
          const bars = ST.tvBars;
          if (!bars.length) return;
          if (idx < 0) {
            ST.hoverIdx = -1;
            try { mainChart.clearCrosshairPosition(); } catch {}
            TV.replayHook?.updateHoveredDate(bars.at(-1), ST.tf === "day");
            updateHud(bars.length - 1);
            hideHoverCard();
          } else {
            ST.hoverIdx = idx;
            const b = bars[idx];
            try { mainChart.setCrosshairPosition(b.c, b._tvTime, candleSeries); } catch {}
            TV.replayHook?.updateHoveredDate(b, ST.tf === "day");
            updateHud(idx);
            hideHoverCard();
          }
        },
        onPanesChanged: (panes) => {
          const hasVol = panes.includes("vol");
          TV.volBgSeries?.applyOptions({ visible: !hasVol });
          syncHeaderUI();
        }
      });
    }

    bindOverlayDrawingEvents();
  }

  function applySeriesVisibility() {
    if (!TV.mainChart) return;
    const simple = document.getElementById("tvChanShell")?.classList.contains("simple-mode");
    const L = simple ? { ma: ST.layers.ma, signals: ST.layers.signals } : ST.layers;
    for (const k of ["ma5", "ma10", "ma20", "ma60", "ma120", "ma250"]) TV.mainLines[k]?.applyOptions({ visible: !!L.ma && (!simple || k === "ma5") });
    for (const k of ["ema12", "ema26", "ema50"]) TV.mainLines[k]?.applyOptions({ visible: !!L.ema });
    for (const k of ["bollU", "bollM", "bollL"]) TV.mainLines[k]?.applyOptions({ visible: !!L.boll });
    TV.mainLines.bbi?.applyOptions({ visible: !!L.bbi });
  }

  function applyChartTheme() {
    if (!TV.mainChart) return;
    const pal = getTvPalette();
    const opts = {
      layout: { background: { color: pal.bg }, textColor: pal.text },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      crosshair: {
        vertLine: { color: pal.cross, labelBackgroundColor: pal.labelBg },
        horzLine: { color: pal.cross, labelBackgroundColor: pal.labelBg }
      },
      rightPriceScale: { borderColor: pal.border },
      timeScale: { borderColor: pal.border }
    };
    TV.mainChart.applyOptions(opts);
    TV.subMgr?.applyTheme(pal);
    scheduleOverlayDraw();
  }

  function pushLineData(series, tvBars, values) {
    if (!series || !values) return;
    const pts = [];
    for (let i = 0; i < tvBars.length; i++) {
      const v = values[i];
      if (v != null && Number.isFinite(v)) pts.push({ time: tvBars[i]._tvTime, value: v });
    }
    series.setData(pts);
  }

  function clearPlot() {
    ST.result = null;
    ST.tvBars = [];
    ST.hitTargets = [];
    ST.hoverIdx = -1;
    for (const series of [TV.candleSeries, TV.volBgSeries, ...Object.values(TV.mainLines)]) series?.setData([]);
    TV.hubLines.forEach(pl => TV.candleSeries.removePriceLine(pl));
    TV.hubLines = [];
    TV.subMgr?.setData({bars: [], chanRes: null, tmRes: null, rsData: null});
    TV.replayHook?.updateHoveredDate(null, false);
    for (const id of ["tvChanHud", "tvChanChipBar"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = "";
    }
    clearDual();
    hideHoverCard();
    updateSidebarSub();
    renderDock();
    scheduleOverlayDraw();
  }

  function runAnalysis(keepView = false, frame = null) {
    if (ST.loading) return;
    const cached = ST.cache.get(`${ST.sym}_${ST.tf}`);
    const availableBars = cached?.bars || [];
    const rawBars = frame || barsUntil(availableBars, ST.tf, boundary());
    if (!rawBars.length || !window.LongMaiChanEngine) {
      clearPlot();
      return;
    }

    const isMin = ST.tf.startsWith("m");
    const tvBars = frame || TVC()?.normalizeBars?.(rawBars, isMin) || rawBars;
    if (!tvBars.length) { clearPlot(); return; }
    ST.hoverIdx = -1;
    ST.hitTargets = [];
    hideHoverCard();
    ST.tvBars = tvBars;
    ST.result = window.LongMaiChanEngine.analyze(tvBars, {
      biMode: ST.biMode,
      allowGapBi: !!ST.layers.allowGapBi,
      code: ST.code,
      isIdx: ST.isIdx,
      tf: ST.tf
    });

    TV.study?.status(ST.result);
    initTradingViewCharts();
    if (TV.mainChart && TV.candleSeries) {
      const precision = pricePrecision();
      TV.candleSeries.applyOptions({ priceFormat: { type: "price", precision, minMove: 1 / (10 ** precision) } });
      TV.hubLines.forEach((pl) => { try { TV.candleSeries.removePriceLine(pl); } catch {} });
      TV.hubLines = [];

      TV.candleSeries.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      const hasVolPane = TV.subMgr ? TV.subMgr.getPanes().includes("vol") : false;
      TV.volBgSeries.applyOptions({ visible: !hasVolPane });
      TV.volBgSeries.setData(tvBars.map((b) => ({
        time: b._tvTime, value: b.v || 0,
        color: b.c >= b.o ? "rgba(242, 54, 69, 0.32)" : "rgba(8, 153, 129, 0.32)"
      })));

      const ind = ST.result.ind;
      for (const k of ["ma5", "ma10", "ma20", "ma60", "ma120", "ma250", "ema12", "ema26", "ema50", "bbi"]) {
        pushLineData(TV.mainLines[k], tvBars, ind[k]);
      }
      if (ind.boll) {
        pushLineData(TV.mainLines.bollU, tvBars, ind.boll.upper);
        pushLineData(TV.mainLines.bollM, tvBars, ind.boll.mid);
        pushLineData(TV.mainLines.bollL, tvBars, ind.boll.lower);
      }

      applySeriesVisibility();
      syncHubPriceLines();

      const tmRes = window.LongMaiTimingEngine?.analyze ? window.LongMaiTimingEngine.analyze(tvBars, { isMin, isUS: false }) : null;
      TV.subMgr?.setData({
        bars: tvBars, chanRes: ST.result, tmRes, rsData: null,
        isMin, isIntraday: false, prevClose: tvBars[0]?.c || 0
      }, keepView);

      if (!keepView) {
        const total = tvBars.length;
        const isMob = window.innerWidth <= 768;
        const win = Math.min(total, frame ? (isMob ? 32 : 78) : (isMob ? 52 : (ST.tf === "week" ? 110 : 125)));
        const range = total <= win
          ? { from: -1, to: total + Math.max(6, Math.round(total * 0.12)) }
          : { from: Math.max(-0.5, total - win), to: total + (isMob ? 5 : frame ? 9 : 16) };
        TV.mainChart.timeScale().setVisibleLogicalRange(range);
        TV.subMgr?.syncRange(range);
        TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
        TV.subMgr?.resetPriceScales();
      }
      TV.replayHook?.updateHoveredDate(tvBars[tvBars.length - 1], ST.tf === "day");
    }

    updateHud(tvBars.length - 1);
    updateSidebarSub();
    renderDock();
    scheduleOverlayDraw();
    if (ST.dualMode) refreshDualPane();
  }

  function syncHubPriceLines() {
    if (!TV.candleSeries || !LWC()) return;
    TV.hubLines.forEach((pl) => { try { TV.candleSeries.removePriceLine(pl); } catch {} });
    TV.hubLines = [];
    const lwc = LWC();
    const hub = ST.result?.diag?.lastHub;
    if (hub && (ST.layers.hubs || ST.layers.trends)) {
      TV.hubLines.push(TV.candleSeries.createPriceLine({ price: hub.zg, color: ST.lightCanvas ? "#95672d" : "#dfbd83", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: "ZG 上沿" }));
      TV.hubLines.push(TV.candleSeries.createPriceLine({ price: hub.zd, color: ST.lightCanvas ? "#95672d" : "#dfbd83", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: "ZD 下沿" }));
    }
    const anom = ST.result?.ind?.anomaly;
    if (!document.getElementById("tvChanShell").classList.contains("simple-mode") && ST.layers.anomaly && anom?.active) {
      TV.hubLines.push(TV.candleSeries.createPriceLine({ price: anom.trig10, color: "#EF4444", lineWidth: 1.4, lineStyle: lwc.LineStyle.Dotted, axisLabelVisible: true, title: `10日异动红线(${anom.gain10}%)` }));
    }
    const costObj = boundary() ? null : TVC()?.CostStore?.get?.("CN", ST.code);
    const curPx = ST.qt?.px || ST.tvBars?.[ST.tvBars.length - 1]?.c || 0;
    if (costObj) {
      const cl = TVC().CostStore.applyPriceLine(TV.candleSeries, lwc, curPx, costObj, "¥", false);
      if (cl) TV.hubLines.push(cl);
    }
  }

  function updateSidebarSub() {
    const sub = document.getElementById("tabSub06");
    if (!sub) return;
    if (ST.result?.diag) {
      const c = ST.result.diag.counts;
      sub.textContent = `${ST.name} · ${c.bars}K/${c.hubs}中枢`;
    } else {
      sub.textContent = "TradingView · 缠论×16指标";
    }
  }

  // -------------------------------------------------------------------------
  // 3. 60-120fps Viewport-Clipped Chan & Indicator Canvas Overlay + Hit Targets
  // -------------------------------------------------------------------------
  function scheduleOverlayDraw() {
    if (ST.rafId) return;
    ST.rafId = requestAnimationFrame(() => {
      ST.rafId = 0;
      drawChanOverlay();
    });
  }

  function drawChanOverlay() {
    const canvas = document.getElementById("tvChanOverlay");
    const mainMount = document.getElementById("tvMainMount");
    if (!canvas || !mainMount || !TV.mainChart || !TV.candleSeries) return;

    const W = mainMount.clientWidth, H = mainMount.clientHeight;
    if (W < 80 || H < 80) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ST.hitTargets = [];

    const R = ST.result, bars = ST.tvBars;
    if (!R || !bars.length) return;

    const ts = TV.mainChart.timeScale();
    const range = ts.getVisibleLogicalRange();
    if (!range) return;

    const rightAxisW = TV.mainChart.priceScale("right").width() || 68, padLeft = 2;
    const plotW = Math.max(100, W - rightAxisW - padLeft);
    const priceTop = 4, priceBot = H - 6;

    const start = Math.max(0, Math.floor(range.from) - 2);
    const end = Math.min(bars.length - 1, Math.ceil(range.to) + 2);
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => TV.candleSeries.priceToCoordinate(p);

    const isLight = ST.lightCanvas;
    const simple = document.getElementById("tvChanShell")?.classList.contains("simple-mode");
    const L = simple ? { signals: ST.layers.signals } : ST.layers;
    const C = {
      up: "#F23645", dn: "#089981",
      biUp: isLight ? "#426b97" : "#7da7cf",
      biDn: isLight ? "#426b97" : "#7da7cf",
      segUp: isLight ? "#725e96" : "#bbb0da",
      segDn: isLight ? "#725e96" : "#bbb0da",
      hubUpFill: isLight ? "#95672d16" : "#dfbd831a",
      hubUpStroke: isLight ? "#95672d" : "#dfbd83",
      hubDnFill: isLight ? "#95672d16" : "#dfbd831a",
      hubDnStroke: isLight ? "#95672d" : "#dfbd83",
      drawBlue: "#2962FF"
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, 0, plotW, H);
    ctx.clip();

    const xA = xOf(Math.max(0, start)), xB = xOf(Math.min(bars.length - 1, start + 1));
    const stepX = (xA != null && xB != null && xB > xA) ? (xB - xA) : 8;
    const candleW = Math.max(2, Math.min(18, stepX * 0.68));

    // --- 1. Unclosed Gap Shaded Zones (未补跳空缺口) ---
    if (L.ztGaps && R.ind?.gaps?.length) {
      const compact = window.LongMaiChartLayout.compact("tvChanShell");
      const gaps = R.ind.gaps.filter(g => g.idx <= end);
      for (const g of compact ? gaps.slice(-1) : gaps) {
        const x1 = xOf(g.idx), y1 = yOf(g.top), y2 = yOf(g.bot);
        if (x1 == null || y1 == null || y2 == null) continue;
        const rx = Math.max(padLeft, x1 - candleW * 0.5);
        const rh = Math.max(3, Math.abs(y2 - y1));
        const ry = Math.min(y1, y2);
        ctx.fillStyle = g.dir === 1 ? "rgba(242, 54, 69, 0.11)" : "rgba(16, 185, 129, 0.11)";
        ctx.fillRect(rx, ry, plotW - rx, rh);
        ctx.strokeStyle = g.dir === 1 ? "rgba(242, 54, 69, 0.45)" : "rgba(16, 185, 129, 0.45)";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(rx, ry, plotW - rx, rh);
        ctx.setLineDash([]);
        ctx.font = "800 9px Inter, sans-serif";
        ctx.fillStyle = g.dir === 1 ? "#FB7185" : "#34D399";
        ctx.textAlign = "left";
        const lblX = (ry > H - 48) ? Math.max(padLeft + 46, rx + 4) : (rx + 4);
        ctx.fillText(`${g.label} ${fmtPx(g.bot)}–${fmtPx(g.top)}`, lblX, ry + Math.min(10, rh - 1));
      }
    }

    // --- 2. SuperTrend ATR Dynamic Line ---
    if (L.supertrend && R.ind?.supertrend?.line) {
      const stL = R.ind.supertrend.line, stD = R.ind.supertrend.dir;
      ctx.lineWidth = 2.0;
      for (let i = Math.max(1, start); i <= end; i++) {
        if (stL[i] == null || stL[i - 1] == null || stD[i] !== stD[i - 1]) continue;
        const x1 = xOf(i - 1), y1 = yOf(stL[i - 1]), x2 = xOf(i), y2 = yOf(stL[i]);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        ctx.strokeStyle = stD[i] === 1 ? "#F23645" : "#10B981";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    // --- 3. 60-Day Chip Distribution Histogram on Right Edge ---
    if (L.chips && R.ind?.chips?.bins?.length) {
      const ch = R.ind.chips, panelW = 86, x0 = plotW - panelW - 4;
      const lc = bars[bars.length - 1].c;
      ctx.save();
      ctx.fillStyle = isLight ? "rgba(248,250,252,0.75)" : "rgba(24,28,39,0.72)";
      ctx.strokeStyle = isLight ? "rgba(148,163,184,0.35)" : "rgba(148,163,184,0.18)";
      roundRect(ctx, x0, priceTop + 26, panelW, H - priceTop - 44, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = isLight ? "#1E40AF" : "#93C5FD";
      ctx.font = "800 9px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`60日筹码 · 获利${ch.profitPct}%`, x0 + panelW / 2, priceTop + 38);
      for (const bin of ch.bins) {
        const y = yOf(bin.px);
        if (y == null || y < priceTop + 44 || y > H - 24) continue;
        const bw = Math.max(2, bin.norm * (panelW - 10));
        ctx.fillStyle = bin.px <= lc ? "rgba(242,54,69,0.58)" : "rgba(56,189,248,0.46)";
        ctx.fillRect(x0 + panelW - 4 - bw, y - 1.6, bw, 3.2);
      }
      const ay = yOf(ch.avgCost);
      if (ay != null && ay >= priceTop + 44 && ay <= H - 24) {
        ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x0 + 2, ay); ctx.lineTo(x0 + panelW - 2, ay); ctx.stroke();
        ctx.fillStyle = "#F59E0B"; ctx.textAlign = "left";
        ctx.fillText(`均本 ${fmtPx(ch.avgCost)}`, x0 + 4, ay - 3);
      }
      ctx.restore();
    }

    // --- 4. Merged K-Line Inclusion Boxes ---
    if (L.merged) {
      ctx.strokeStyle = isLight ? "rgba(99, 102, 241, 0.45)" : "rgba(129, 140, 248, 0.48)";
      ctx.fillStyle = isLight ? "rgba(99, 102, 241, 0.08)" : "rgba(129, 140, 248, 0.10)";
      ctx.lineWidth = 1;
      for (const m of R.merged) {
        if (m.count < 2 || m.rawEnd < start || m.rawStart > end) continue;
        const x1 = xOf(m.rawStart), x2 = xOf(m.rawEnd), y1 = yOf(m.h), y2 = yOf(m.l);
        if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
        const rx = x1 - candleW * 0.65, rw = (x2 - x1) + candleW * 1.3;
        ctx.fillRect(rx, y1, rw, Math.max(2, y2 - y1));
        ctx.strokeRect(rx, y1, rw, Math.max(2, y2 - y1));
      }
    }

    // --- 5. Triple-Tier ZhongShu: 线段大中枢 / 笔中枢 / 强势盘整类中枢 ---
    if (L.segHubs && R.segHubs?.length) {
      for (const sh of R.segHubs) {
        if (sh.endRaw < start - 2 || sh.startRaw > end + 2) continue;
        const rx1 = xOf(sh.startRaw), rx2 = xOf(sh.endRaw), yZg = yOf(sh.zg), yZd = yOf(sh.zd);
        if (rx1 == null || rx2 == null || yZg == null || yZd == null) continue;
        const x1 = Math.max(padLeft, rx1), x2 = Math.min(padLeft + plotW, rx2);
        const bh = Math.max(6, yZd - yZg);
        ctx.save();
        ctx.fillStyle = "rgba(168, 85, 247, 0.09)";
        ctx.strokeStyle = "rgba(192, 132, 252, 0.78)";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 4]);
        ctx.fillRect(x1, yZg, Math.max(10, x2 - x1), bh);
        ctx.strokeRect(x1, yZg, Math.max(10, x2 - x1), bh);
        ctx.setLineDash([]);
        ctx.font = "900 10.5px Inter, sans-serif";
        ctx.fillStyle = "#C084FC";
        ctx.textAlign = "left";
        ctx.fillText(`★ 线段大中枢#${sh.id} (${sh.segCount}段) [${fmtPx(sh.zd)}–${fmtPx(sh.zg)}]`, x1 + 6, Math.max(priceTop + 12, yZg - 4));
        ctx.restore();
      }
    }

    if (L.quasiHubs && R.quasiHubs?.length) {
      for (const qh of R.quasiHubs) {
        if (qh.endRaw < start - 2 || qh.startRaw > end + 2) continue;
        const rx1 = xOf(qh.startRaw), rx2 = xOf(qh.endRaw), yZg = yOf(qh.zg), yZd = yOf(qh.zd);
        if (rx1 == null || rx2 == null || yZg == null || yZd == null) continue;
        const x1 = Math.max(padLeft, rx1), x2 = Math.min(padLeft + plotW, rx2);
        const bh = Math.max(5, yZd - yZg);
        ctx.save();
        ctx.fillStyle = "rgba(45, 212, 191, 0.11)";
        ctx.strokeStyle = "rgba(45, 212, 191, 0.72)";
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.fillRect(x1, yZg, Math.max(8, x2 - x1), bh);
        ctx.strokeRect(x1, yZg, Math.max(8, x2 - x1), bh);
        ctx.setLineDash([]);
        ctx.font = "800 9.6px Inter, sans-serif";
        ctx.fillStyle = "#2DD4BF";
        ctx.textAlign = "left";
        if (bh >= 16 && x2 - x1 >= 50) ctx.fillText("类中枢", x1 + 4, yZg + 11);
        ctx.restore();
        ST.hitTargets.push({
          x: x1, y: yZg, w: Math.min(180, Math.max(40, x2 - x1)), h: 16,
          title: `盘整类中枢 #${qh.id}`, lesson: qh.lesson,
          body: `由 ${qh.span} 根 K 线构成的强势横盘蓄势平台，箱体 [${fmtPx(qh.zd)} – ${fmtPx(qh.zg)}]，振幅 ${qh.ampPct}%。`,
          defense: `下沿支撑 ${fmtPx(qh.zd)}`
        });
      }
    }

    if (L.hubs) {
      for (const hub of R.hubs) {
        if (hub.endRaw < start - 2 || hub.startRaw > end + 2) continue;
        const rx1 = xOf(hub.startRaw), rx2 = xOf(hub.endRaw), yZg = yOf(hub.zg), yZd = yOf(hub.zd);
        if (rx1 == null || rx2 == null || yZg == null || yZd == null) continue;
        const x1 = Math.max(padLeft, rx1), x2 = Math.min(padLeft + plotW, rx2);
        const boxH = Math.max(4, yZd - yZg), isUp = hub.dir >= 0;

        ctx.fillStyle = isUp ? C.hubUpFill : C.hubDnFill;
        ctx.fillRect(x1, yZg, Math.max(8, x2 - x1), boxH);
        ctx.strokeStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x1, yZg, Math.max(8, x2 - x1), boxH);

        ctx.font = "800 10px Inter, sans-serif";
        ctx.fillStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.textAlign = "left";
        const tag = hub.upgraded ? "★升级" : (hub.expanded ? "◆扩展" : "");
        const hubLbl = `中枢${hub.id} · ${hub.strokeCount}笔${tag} [${fmtPx(hub.zd)}–${fmtPx(hub.zg)}]`;
        const short = "中枢 " + hub.id;
        const available = x2 - x1 - 10;
        if (boxH >= 16 && available >= ctx.measureText(short).width) {
          ctx.fillText(ctx.measureText(hubLbl).width <= available ? hubLbl : short, x1 + 5, yZg + 12);
        }
        ST.hitTargets.push({
          x: x1, y: yZg, w: Math.min(220, Math.max(60, x2 - x1)), h: 18,
          title: `笔中枢 #${hub.id}（${hub.evolution}）`, lesson: hub.lesson,
          body: `含 ${hub.strokeCount} 笔重叠，核心区间 ZD ${fmtPx(hub.zd)} – ZG ${fmtPx(hub.zg)}（振幅 ${hub.ampPct}%），最大波动 DD ${fmtPx(hub.dd)} – GG ${fmtPx(hub.gg)}。`,
          defense: `ZG压力 ${fmtPx(hub.zg)} / ZD支撑 ${fmtPx(hub.zd)}`
        });
      }
    }

    // --- 6. Same-Level Decomposition Vertical Splits (同级别分解线 第38/39课) ---
    if (L.sameLevel && R.sameLevelSplits?.length) {
      ctx.save();
      for (const sp of R.sameLevelSplits) {
        if (sp.rawIdx < start || sp.rawIdx > end) continue;
        const x = xOf(sp.rawIdx);
        if (x == null) continue;
        ctx.strokeStyle = "rgba(192, 132, 252, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x, priceTop);
        ctx.lineTo(x, priceBot);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "800 9px Inter, sans-serif";
        const tw = ctx.measureText(sp.label).width + 8;
        const bx = Math.max(padLeft + 2, Math.min(plotW - tw - 2, x - tw / 2));
        ctx.fillStyle = "rgba(88, 28, 135, 0.88)";
        roundRect(ctx, bx, priceTop + 2, tw, 15, 4);
        ctx.fill();
        ctx.fillStyle = "#E9D5FF";
        ctx.textAlign = "center";
        ctx.fillText(sp.label, bx + tw / 2, priceTop + 12.5);
      }
      ctx.restore();
    }

    // --- 7. Horizontal Key Levels & Golden Ratio Fibonacci ---
    if (L.keyLevels && R.keyLevels?.length) {
      ctx.save();
      for (const kl of R.keyLevels) {
        const y = yOf(kl.price);
        if (y == null || y < priceTop || y > priceBot) continue;
        const col = kl.kind === "res" ? "rgba(242, 54, 69, 0.72)" : "rgba(16, 185, 129, 0.72)";
        ctx.strokeStyle = col; ctx.lineWidth = 1.15; ctx.setLineDash([8, 5]);
        ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(plotW, y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "800 9.4px 'JetBrains Mono', monospace";
        ctx.fillStyle = col; ctx.textAlign = "left";
        ctx.fillText(kl.label, padLeft + 8, y - 4);
      }
      ctx.restore();
    }

    if (L.fib && R.fibRetrace?.levels?.length) {
      const fib = R.fibRetrace;
      const fx1 = Math.max(padLeft, xOf(fib.startRaw) ?? padLeft);
      ctx.save();
      for (const lv of fib.levels) {
        const y = yOf(lv.price);
        if (y == null || y < priceTop || y > priceBot) continue;
        ctx.strokeStyle = lv.col; ctx.lineWidth = 1.05; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(fx1, y); ctx.lineTo(plotW, y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "800 9.2px 'JetBrains Mono', monospace";
        ctx.fillStyle = lv.col; ctx.textAlign = "right";
        ctx.fillText(`${lv.label} ${fmtPx(lv.price)}`, plotW - 6, y - 3);
      }
      ctx.restore();
    }

    // --- 8. Parallel Trend Channel ---
    if (L.channel && R.channel) {
      const ch = R.channel;
      const cStart = Math.max(start, ch.i1), cEnd = Math.min(bars.length - 1, ch.i2);
      if (cEnd > cStart) {
        const pLo1 = ch.baseLow + ch.slope * (cStart - ch.baseIdx);
        const pLo2 = ch.baseLow + ch.slope * (cEnd - ch.baseIdx);
        const x1 = xOf(cStart), x2 = xOf(cEnd);
        const yL1 = yOf(pLo1), yL2 = yOf(pLo2);
        const yU1 = yOf(pLo1 + ch.offset), yU2 = yOf(pLo2 + ch.offset);
        const yM1 = yOf(pLo1 + ch.offset / 2), yM2 = yOf(pLo2 + ch.offset / 2);
        if ([x1, x2, yL1, yL2, yU1, yU2, yM1, yM2].every((v) => v != null)) {
          ctx.save();
          ctx.fillStyle = ch.slope >= 0 ? "rgba(242, 54, 69, 0.06)" : "rgba(16, 185, 129, 0.06)";
          ctx.beginPath();
          ctx.moveTo(x1, yU1); ctx.lineTo(x2, yU2); ctx.lineTo(x2, yL2); ctx.lineTo(x1, yL1); ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = ch.slope >= 0 ? "rgba(248, 113, 113, 0.65)" : "rgba(52, 211, 153, 0.65)";
          ctx.lineWidth = 1.25;
          ctx.beginPath(); ctx.moveTo(x1, yU1); ctx.lineTo(x2, yU2); ctx.moveTo(x1, yL1); ctx.lineTo(x2, yL2); ctx.stroke();
          ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x1, yM1); ctx.lineTo(x2, yM2); ctx.stroke();
          ctx.restore();
        }
      }
    }

    // --- 9. 3-Tier Fractals + 停顿确认法 ---
    if (L.fractals) {
      for (const fx of R.fractals) {
        if (fx.rawIdx < start || fx.rawIdx > end) continue;
        if (L.strongFxOnly && !fx.strong && !fx.pauseConfirmed) continue;
        const x = xOf(fx.rawIdx), y = yOf(fx.price);
        if (x == null || y == null) continue;
        const isTop = fx.type === "top";
        const sz = fx.strong ? 4.5 : (fx.strength === "normal" ? 3.4 : 2.5);
        ctx.fillStyle = isTop
          ? (fx.strong ? "#FF3B4B" : fx.strength === "normal" ? "rgba(242,54,69,0.70)" : "rgba(242,54,69,0.34)")
          : (fx.strong ? "#10B981" : fx.strength === "normal" ? "rgba(16,185,129,0.70)" : "rgba(16,185,129,0.34)");
        ctx.beginPath();
        if (isTop) {
          ctx.moveTo(x, y - 4); ctx.lineTo(x - sz, y - 4 - sz * 1.4); ctx.lineTo(x + sz, y - 4 - sz * 1.4);
        } else {
          ctx.moveTo(x, y + 4); ctx.lineTo(x - sz, y + 4 + sz * 1.4); ctx.lineTo(x + sz, y + 4 + sz * 1.4);
        }
        ctx.closePath(); ctx.fill();

        // Pause confirmation ring (第82/83课停顿确认)
        if (L.pauseConfirm && fx.pauseConfirmed && fx.strong) {
          ctx.strokeStyle = isTop ? "#FBBF24" : "#34D399";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(x, isTop ? y - 9 : y + 9, 4.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // --- 10. Chan Strokes & Segments ---
    if (L.strokes) {
      ctx.lineWidth = 1.9;
      for (const s of R.strokes) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const x1 = xOf(s.startRaw), y1 = yOf(s.startPrice), x2 = xOf(s.endRaw), y2 = yOf(s.endPrice);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        ctx.strokeStyle = s.dir === 1 ? C.biUp : C.biDn;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      if (R.pendingStroke) {
        const ps = R.pendingStroke;
        const x1 = xOf(ps.startRaw), y1 = yOf(ps.startPrice), x2 = xOf(ps.endRaw), y2 = yOf(ps.endPrice);
        if (x1 != null && y1 != null && x2 != null && y2 != null) {
          ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6;
          ctx.strokeStyle = ps.dir === 1 ? C.biUp : C.biDn;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (L.segments) {
      for (const seg of R.segments) {
        if (seg.endRaw < start - 1 || seg.startRaw > end + 1) continue;
        const x1 = xOf(seg.startRaw), y1 = yOf(seg.startPrice), x2 = xOf(seg.endRaw), y2 = yOf(seg.endPrice);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        ctx.save(); ctx.lineWidth = 2.8;
        ctx.strokeStyle = seg.dir === 1 ? C.segUp : C.segDn;
        if (!seg.confirmed) ctx.setLineDash([7, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
      }
    }

    // --- 11. Trendlines & Hub-to-Hub Direction Arrows ---
    if (L.trends) {
      for (const tl of (R.trendLines || [])) {
        if (tl.i2 < start - 4 || tl.i1 > end + 4) continue;
        const slope = (tl.p2 - tl.p1) / Math.max(1, tl.i2 - tl.i1);
        const extIdx = Math.min(bars.length - 1, Math.max(tl.i2, tl.i2 + 18));
        const extPrice = tl.p2 + slope * (extIdx - tl.i2);
        const x1 = xOf(tl.i1), y1 = yOf(tl.p1), x2 = xOf(extIdx), y2 = yOf(extPrice);
        const ax2 = xOf(tl.i2), ay2 = yOf(tl.p2);
        if ([x1, y1, x2, y2, ax2, ay2].some((v) => v == null)) continue;
        const isRes = tl.kind.endsWith("res");
        const col = isRes ? (isLight ? "rgba(220,38,38,0.72)" : "rgba(248,113,113,0.78)") : (isLight ? "rgba(5,150,105,0.72)" : "rgba(52,211,153,0.78)");
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = 1.45; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
        const midX = (x1 + ax2) / 2, midY = (y1 + ay2) / 2;
        if (midX >= padLeft + 44 && midX <= plotW - 44 && midY >= priceTop + 14 && midY <= priceBot - 14) {
          const lbl = `${isRes ? "↘ " : "↗ "}${tl.label}`;
          ctx.font = "800 9.4px Inter, sans-serif";
          const tw = ctx.measureText(lbl).width + 10;
          const lx = Math.max(padLeft + 4, Math.min(plotW - tw - 4, midX - tw / 2));
          const ly = isRes ? Math.max(priceTop + 4, midY - 19) : Math.min(priceBot - 18, midY + 5);
          ctx.fillStyle = isLight ? "rgba(255,255,255,0.90)" : "rgba(19,23,34,0.88)";
          ctx.strokeStyle = col; ctx.lineWidth = 1;
          roundRect(ctx, lx, ly, tw, 15, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col; ctx.textAlign = "center"; ctx.fillText(lbl, lx + tw / 2, ly + 10.8);
        }
        ctx.restore();
      }

      for (const ha of (R.hubArrows || [])) {
        if (ha.x2 < start - 2 || ha.x1 > end + 2) continue;
        const x1 = xOf(ha.x1), y1 = yOf(ha.y1), x2 = xOf(ha.x2), y2 = yOf(ha.y2);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        const col = ha.type.startsWith("up") ? "#F23645" : ha.type.startsWith("down") ? "#10B981" : "#F59E0B";
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 8 * Math.cos(ang - 0.45), y2 - 8 * Math.sin(ang - 0.45));
        ctx.lineTo(x2 - 8 * Math.cos(ang + 0.45), y2 - 8 * Math.sin(ang + 0.45));
        ctx.closePath(); ctx.fill();
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        if (mx >= padLeft + 24 && mx <= plotW - 24) {
          ctx.font = "900 9.8px Inter, sans-serif";
          const pw = ctx.measureText(ha.label).width + 12, ph = 17;
          const px = Math.max(padLeft + 4, Math.min(plotW - pw - 4, mx - pw / 2));
          const py = Math.max(priceTop + 4, Math.min(priceBot - ph - 4, my - ph / 2));
          ctx.fillStyle = isLight ? "rgba(255,255,255,0.94)" : "rgba(19,23,34,0.92)";
          ctx.strokeStyle = col; ctx.lineWidth = 1.2;
          roundRect(ctx, px, py, pw, ph, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col; ctx.textAlign = "center"; ctx.fillText(ha.label, px + pw / 2, py + 12);
        }
        ctx.restore();
      }
    }

    // --- 12. Anti-Overlap Badges: Signals + Callouts + ZT/Vol Patterns + Pivot Prices ---
    const placedBoxes = [];
    const occupiedBars = new Set();
    const overlapsBox = (x1, y1, w, h) => placedBoxes.some((b) =>
      x1 < b.x + b.w + 3 && x1 + w + 3 > b.x && y1 < b.y + b.h + 2 && y1 + h + 2 > b.y
    );
    const placePill = (centerX, idealY, pw, ph, preferBelow) => {
      const x = Math.max(padLeft + 2, Math.min(plotW - pw - 2, centerX - pw / 2));
      let y = Math.max(priceTop + 2, Math.min(priceBot - ph - 2, idealY));
      const step = preferBelow ? (ph + 4) : -(ph + 4);
      for (let tries = 0; tries < 4; tries++) {
        if (!overlapsBox(x, y, pw, ph)) break;
        const ny = y + step;
        if (ny >= priceTop + 2 && ny <= priceBot - ph - 2) y = ny;
        else break;
      }
      if (centerX < padLeft || centerX > plotW || pw > plotW - 4 || overlapsBox(x, y, pw, ph)) return null;
      placedBoxes.push({ x, y, w: pw, h: ph });
      return { x, y, cx: x + pw / 2 };
    };

    const wideView = (end - start) > 320;
    if (L.signals) {
      const sigColor = side => side === "buy" ? "#087c68" : "#bc414c";
      ctx.font = "900 10px Inter, sans-serif";
      ctx.textAlign = "center";
      const visible = R.signals.filter(sig => sig.rawIdx >= start && sig.rawIdx <= end);
      for (const sig of (window.LongMaiChartLayout.compact("tvChanShell") ? visible.slice(-2) : visible).reverse()) {
        if (wideView && sig.code !== "1B" && sig.code !== "1S" && sig.code !== "3B" && sig.code !== "3S") continue;
        const x = xOf(sig.rawIdx), y = yOf(sig.price);
        if (x == null || y == null) continue;
        const isBuy = sig.side === "buy", col = sigColor(sig.side);
        const pw = Math.max(32, ctx.measureText(sig.label).width + 12), ph = 18;
        if (wideView && overlapsBox(x - pw / 2, isBuy ? (y + 12) : (y - ph - 12), pw + 10, ph + 6)) continue;
        occupiedBars.add(sig.rawIdx);
        const pos = placePill(x, isBuy ? (y + 14) : (y - ph - 14), pw, ph, isBuy);
        if (!pos) continue;

        ctx.strokeStyle = col; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x, isBuy ? y + 4 : y - 4); ctx.lineTo(pos.cx, isBuy ? pos.y : pos.y + ph); ctx.stroke();
        ctx.fillStyle = col; roundRect(ctx, pos.x, pos.y, pw, ph, 5); ctx.fill();
        ctx.fillStyle = "#FFFFFF"; ctx.fillText(sig.label, pos.cx, pos.y + 12.5);

        ST.hitTargets.push({
          x: pos.x, y: pos.y, w: pw, h: ph,
          title: `${sig.label} · ${fmtPx(sig.price)}`,
          lesson: sig.lesson || "缠论核心买卖点",
          body: sig.detail,
          defense: sig.defensePrice ? `参考价 ${fmtPx(sig.defensePrice)}` : ""
        });
      }
    }

    if (L.callouts && R.callouts?.length && !wideView) {
      ctx.font = "800 9.6px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const co of R.callouts) {
        if (co.rawIdx < start || co.rawIdx > end) continue;
        const x = xOf(co.rawIdx), y = yOf(co.price);
        if (x == null || y == null) continue;
        occupiedBars.add(co.rawIdx);
        const isOpp = co.kind === "opp";
        const isBelow = co.label.includes("ZD") || co.label.includes("支撑");
        const borderCol = isOpp ? "#10B981" : "#F97316";
        const bgCol = isOpp ? (isLight ? "rgba(16,185,129,0.14)" : "rgba(6,78,59,0.88)") : (isLight ? "rgba(249,115,22,0.14)" : "rgba(124,45,18,0.88)");
        const txtCol = isOpp ? (isLight ? "#047857" : "#6EE7B7") : (isLight ? "#C2410C" : "#FDBA74");
        const text = `${isOpp ? "⚡ " : "⚠ "}${co.label}`;
        const pw = ctx.measureText(text).width + 11, ph = 17;
        const pos = placePill(x, isBelow ? (y + 14) : (y - ph - 14), pw, ph, isBelow);
        if (!pos) continue;

        ctx.save();
        ctx.strokeStyle = borderCol; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, isBelow ? y + 4 : y - 4); ctx.lineTo(pos.cx, isBelow ? pos.y : pos.y + ph); ctx.stroke();
        ctx.fillStyle = bgCol; roundRect(ctx, pos.x, pos.y, pw, ph, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = txtCol; ctx.fillText(text, pos.cx, pos.y + 11.8);
        ctx.restore();

        ST.hitTargets.push({
          x: pos.x, y: pos.y, w: pw, h: ph,
          title: `${co.label} · ${fmtPx(co.price)}`,
          lesson: co.lesson || "中枢攻防提示",
          body: co.detail,
          defense: co.defensePrice ? `关键防守位 ${fmtPx(co.defensePrice)}` : ""
        });
      }
    }

    // ZT / ZB / FB Short-Term Gene Badges (板 / 炸 / 反)
    if (L.ztGaps && R.ind?.ztMarks?.length) {
      ctx.font = "900 9px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const zm of R.ind.ztMarks) {
        if (zm.idx < start || zm.idx > end) continue;
        const x = xOf(zm.idx), y = yOf(zm.price);
        if (x == null || y == null) continue;
        const isBot = zm.kind === "fb";
        const pw = 16, ph = 14;
        const idealY = isBot ? (y + 5) : (y - ph - 5);
        const bx = x - pw / 2;
        if (overlapsBox(bx, idealY, pw, ph)) continue;
        placedBoxes.push({ x: bx, y: idealY, w: pw, h: ph });
        ctx.fillStyle = zm.kind === "zt" ? "#E11D48" : (zm.kind === "zb" ? "#F59E0B" : "#0EA5E9");
        roundRect(ctx, bx, idealY, pw, ph, 3.5); ctx.fill();
        ctx.fillStyle = "#FFF"; ctx.fillText(zm.label, x, idealY + 10.5);
        ST.hitTargets.push({ x: bx, y: idealY, w: pw, h: ph, title: `短线基因 · ${zm.label}`, lesson: "A股涨停基因", body: zm.detail, defense: "" });
      }
    }

    // Short-Term Volume-Price Micro Badges (倍量 / 地量 / 避雷针)
    if (L.volPatterns && R.ind?.volMarks?.length && (end - start) <= 180) {
      ctx.font = "800 8.5px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const vm of R.ind.volMarks) {
        if (vm.idx < start || vm.idx > end) continue;
        const x = xOf(vm.idx), y = yOf(vm.price);
        if (x == null || y == null) continue;
        const pw = ctx.measureText(vm.label).width + 6, ph = 13;
        const idealY = vm.isTop ? (y - ph - 7) : (y + 7);
        const bx = x - pw / 2;
        if (overlapsBox(bx, idealY, pw, ph)) continue;
        placedBoxes.push({ x: bx, y: idealY, w: pw, h: ph });
        const col = vm.kind === "needle" ? "#F97316" : (vm.kind === "beiliang" ? "#F23645" : "#2DD4BF");
        ctx.fillStyle = isLight ? "rgba(255,255,255,0.88)" : "rgba(19,23,34,0.85)";
        ctx.strokeStyle = col; ctx.lineWidth = 0.85;
        roundRect(ctx, bx, idealY, pw, ph, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col; ctx.fillText(vm.label, x, idealY + 9.6);
        ST.hitTargets.push({ x: bx, y: idealY, w: pw, h: ph, title: `游资量价 · ${vm.label}`, lesson: "量价共振", body: vm.detail, defense: "" });
      }
    }

    // Stroke Pivot Prices & Major Swing %
    if (L.trends && L.strokes) {
      const minPctShow = ST.tf.startsWith("m") ? 0.9 : 2.5;
      const strokeAll = [...R.strokes, ...(R.pendingStroke ? [R.pendingStroke] : [])];
      const drawnPivotIdx = new Set();
      ctx.save();
      for (const s of strokeAll) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const sx1 = xOf(s.startRaw), sy1 = yOf(s.startPrice), sx2 = xOf(s.endRaw), sy2 = yOf(s.endPrice);
        if (sx1 != null && sy1 != null && sx2 != null && sy2 != null && Math.abs(s.pct || 0) >= minPctShow) {
          const midX = (sx1 + sx2) / 2, midY = (sy1 + sy2) / 2;
          if (Math.hypot(sx2 - sx1, sy2 - sy1) >= 48 && midX >= padLeft + 24 && midX <= plotW - 24) {
            const pTxt = `${s.pct >= 0 ? "+" : ""}${s.pct.toFixed(1)}%`;
            ctx.font = "800 9.2px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(pTxt).width + 8, th = 14;
            const bx = midX - tw / 2, by = midY - th / 2;
            if (!overlapsBox(bx, by, tw, th)) {
              placedBoxes.push({ x: bx, y: by, w: tw, h: th });
              ctx.fillStyle = isLight ? "rgba(255,255,255,0.88)" : "rgba(19,23,34,0.82)";
              ctx.strokeStyle = s.dir === 1 ? "rgba(245,158,11,0.5)" : "rgba(56,189,248,0.5)";
              ctx.lineWidth = 0.9; roundRect(ctx, bx, by, tw, th, 3.5); ctx.fill(); ctx.stroke();
              ctx.fillStyle = s.dir === 1 ? (isLight ? "#B45309" : "#FCD34D") : (isLight ? "#0369A1" : "#7DD3FC");
              ctx.textAlign = "center"; ctx.fillText(pTxt, midX, by + 10.2);
            }
          }
        }
        for (const pt of [{ idx: s.startRaw, price: s.startPrice, isTop: s.dir === -1 }, { idx: s.endRaw, price: s.endPrice, isTop: s.dir === 1 }]) {
          if (pt.idx < start || pt.idx > end || drawnPivotIdx.has(pt.idx)) continue;
          const px = xOf(pt.idx), py = yOf(pt.price);
          if (px == null || py == null) continue;
          drawnPivotIdx.add(pt.idx);
          const pLbl = fmtPx(pt.price);
          ctx.font = "700 9.2px 'JetBrains Mono', monospace";
          const tw = ctx.measureText(pLbl).width + 6, th = 13;
          const off = occupiedBars.has(pt.idx) ? 2 : 12;
          const bx = Math.max(padLeft + 2, Math.min(plotW - tw - 2, px - tw / 2));
          const by = pt.isTop ? Math.max(priceTop + 2, py - off - th) : Math.min(priceBot - th - 2, py + off);
          if (!overlapsBox(bx, by, tw, th)) {
            placedBoxes.push({ x: bx, y: by, w: tw, h: th });
            ctx.fillStyle = isLight ? "rgba(15,23,42,0.72)" : "rgba(226,232,240,0.85)";
            ctx.textAlign = "center"; ctx.fillText(pLbl, bx + tw / 2, by + 10);
          }
        }
      }
      ctx.restore();
    }

    // --- 13. 走势推演 3条右侧未来虚线路径预演 ---
    if (L.futurePaths && R.futurePaths?.length) {
      const lastIdx = bars.length - 1;
      const x0 = xOf(lastIdx), y0 = yOf(bars[lastIdx].c);
      const safeRight = plotW - 58; // keep clean margin left of ZG/ZD price-axis title pills
      if (x0 != null && y0 != null && x0 < safeRight - 36) {
        const span = Math.max(36, Math.min(96, safeRight - x0));
        const x1 = x0 + span * 0.45;
        const x2 = x0 + span;
        ctx.save();
        for (const fp of R.futurePaths) {
          const y1 = Math.max(priceTop + 16, Math.min(priceBot - 16, yOf(fp.target1) ?? y0));
          const y2 = Math.max(priceTop + 16, Math.min(priceBot - 16, yOf(fp.target2) ?? y0));
          ctx.strokeStyle = fp.col; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(x0 + 3, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = fp.col;
          ctx.beginPath(); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fill();
          ctx.font = "800 9px Inter, sans-serif";
          const tw = ctx.measureText(fp.short).width + 10, th = 14;
          const px = Math.max(padLeft + 4, Math.min(safeRight - tw, x2 - tw + 4));
          const py = Math.max(priceTop + 4, Math.min(priceBot - th - 4, y2 + (fp.id === "A" ? -18 : fp.id === "C" ? 5 : -7)));
          ctx.fillStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(19,23,34,0.90)";
          ctx.strokeStyle = fp.col; ctx.lineWidth = 0.9;
          roundRect(ctx, px, py, tw, th, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = fp.col; ctx.textAlign = "center";
          ctx.fillText(fp.short, px + tw / 2, py + 10.2);
        }
        ctx.restore();
      }
    }

    // --- 14. User Manual Drawings ---
    const allDrawings = [...getDrawings(), ...(ST.draft ? [ST.draft] : [])];
    for (const dr of allDrawings) {
      if (dr.at && boundary() && dr.at > boundary()) continue;
      ctx.save();
      if (dr.type === "hline") {
        const y = yOf(dr.p1);
        if (y != null) {
          ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(plotW, y); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = "#F59E0B"; ctx.font = "800 10px 'JetBrains Mono', monospace";
          ctx.textAlign = "left"; ctx.fillText(`水平线 ${fmtPx(dr.p1)}`, padLeft + 8, y - 4);
        }
      } else {
        const x1 = xOf(dr.i1), y1 = yOf(dr.p1), x2 = xOf(dr.i2), y2 = yOf(dr.p2);
        if ([x1, y1, x2, y2].every((v) => v != null)) {
          if (dr.type === "trendline") {
            ctx.strokeStyle = C.drawBlue; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            ctx.fillStyle = "#FFFFFF";
            for (const [px, py] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
          } else if (dr.type === "box") {
            ctx.fillStyle = "rgba(41,98,255,0.16)"; ctx.strokeStyle = "#2962FF"; ctx.lineWidth = 1.5;
            ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
            ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
          } else if (dr.type === "measure") {
            const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
            const diff = dr.p2 - dr.p1, pct = (diff / Math.max(0.0001, dr.p1)) * 100, bCnt = Math.abs(dr.i2 - dr.i1), up = diff >= 0;
            ctx.fillStyle = up ? "rgba(242,54,69,0.18)" : "rgba(8,153,129,0.18)";
            ctx.strokeStyle = up ? C.up : C.dn; ctx.lineWidth = 1.4;
            ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh);
            const lbl = `${up ? "+" : ""}${pct.toFixed(2)}% (${up ? "+" : ""}${fmtPx(diff)}) · ${bCnt}K`;
            ctx.font = "800 10.5px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(lbl).width + 14;
            const tx = Math.max(padLeft + 4, Math.min(plotW - tw - 4, (x1 + x2) / 2 - tw / 2));
            const ty = Math.max(priceTop + 4, ry - 24);
            ctx.fillStyle = up ? C.up : C.dn; roundRect(ctx, tx, ty, tw, 20, 5); ctx.fill();
            ctx.fillStyle = "#FFF"; ctx.textAlign = "center"; ctx.fillText(lbl, tx + tw / 2, ty + 13.5);
          }
        }
      }
      ctx.restore();
    }

    // --- 15. Floating Top-Right Overall Trend Banner (HUD Row 2 Right) ---
    if (!simple && !ST.dockOpen && !TV.study?.active() && R.diag?.regime && plotW > 520) {
      const tone = R.diag.regimeTone;
      const bTxt = R.diag.regime;
      ctx.save();
      ctx.font = "800 10.5px Inter, sans-serif";
      const bw = ctx.measureText(bTxt).width + 16, bh = 20;
      const bx = padLeft + plotW - bw - 6, by = 24;
      ctx.fillStyle = tone === "bull" ? "rgba(242,54,69,0.18)" : tone === "bear" ? "rgba(8,153,129,0.18)" : "rgba(245,158,11,0.18)";
      ctx.strokeStyle = tone === "bull" ? "rgba(242,54,69,0.55)" : tone === "bear" ? "rgba(16,185,129,0.55)" : "rgba(245,158,11,0.55)";
      ctx.lineWidth = 1.1; roundRect(ctx, bx, by, bw, bh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = tone === "bull" ? (isLight ? "#DC2626" : "#FF6B78") : tone === "bear" ? (isLight ? "#047857" : "#34D399") : (isLight ? "#B45309" : "#FBBF24");
      ctx.textAlign = "center"; ctx.fillText(bTxt, bx + bw / 2, by + 13.6);
      ctx.restore();
    }

    TV.study?.mark(ctx, xOf, yOf, plotW, H);
    ctx.restore();
  }

  // Interactive Hover Trace Card on Chart Annotations
  function checkHoverTargets(mx, my) {
    const card = document.getElementById("tvChanHoverCard");
    const mainWrap = document.getElementById("tvMainPaneWrap");
    if (!card || !mainWrap) return;
    const hit = ST.hitTargets.find((t) => mx >= t.x - 4 && mx <= t.x + t.w + 4 && my >= t.y - 4 && my <= t.y + t.h + 4);
    if (!hit) { card.classList.remove("show"); return; }
    card.innerHTML = `
      <div class="tv-hc-head">
        <span>${esc(hit.title)}</span>
        <span class="tv-hc-lesson">${esc(hit.lesson)}</span>
      </div>
      <div>${esc(hit.body)}</div>
      ${hit.defense ? `<div style="color:#FBBF24;font-family:var(--font-mono);font-weight:800;">${esc(hit.defense)}</div>` : ""}
    `;
    const mw = mainWrap.clientWidth, mh = mainWrap.clientHeight;
    const left = Math.max(6, Math.min(mw - 292, mx + 14));
    const top = Math.max(6, Math.min(mh - 120, my + 12));
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    card.classList.add("show");
  }

  function hideHoverCard() {
    document.getElementById("tvChanHoverCard")?.classList.remove("show");
  }

  function bindOverlayDrawingEvents() {
    const ov = document.getElementById("tvChanOverlay");
    if (!ov || ov._drawBound) return;
    ov._drawBound = true;

    const getCoords = (e) => {
      const rect = ov.getBoundingClientRect();
      const idxRaw = TV.mainChart?.timeScale()?.coordinateToLogical(e.clientX - rect.left);
      const price = TV.candleSeries?.coordinateToPrice(e.clientY - rect.top);
      return { idx: Number.isFinite(idxRaw) ? Math.max(0, Math.min(ST.tvBars.length - 1, Math.round(idxRaw))) : 0, price };
    };

    ov.addEventListener("pointerdown", (e) => {
      if (ST.tool === "pan") return;
      const { idx, price } = getCoords(e);
      if (!Number.isFinite(price)) return;
      if (ST.tool === "hline") {
        getDrawings().push({ type: "hline", p1: price, at: boundary() });
        ST.tool = "pan"; syncHeaderUI(); scheduleOverlayDraw();
        showToast(`已添加水平线 ${fmtPx(price)}`); return;
      }
      if (!ST.draft) {
        ST.draft = { type: ST.tool, i1: idx, p1: price, i2: idx, p2: price };
        showToast("移动鼠标并再次点击确定终点", 2500); scheduleOverlayDraw();
      } else {
        ST.draft.i2 = idx; ST.draft.p2 = price;
        getDrawings().push({ ...ST.draft, at: boundary() }); ST.draft = null; ST.tool = "pan";
        syncHeaderUI(); scheduleOverlayDraw();
      }
    });

    ov.addEventListener("pointermove", (e) => {
      if (!ST.draft) return;
      const { idx, price } = getCoords(e);
      if (!Number.isFinite(price)) return;
      ST.draft.i2 = idx; ST.draft.p2 = price; scheduleOverlayDraw();
    });
  }

  function updateHud(idx) {
    const hud = document.getElementById("tvChanHud");
    const R = ST.result;
    if (!hud || !R || !R.bars.length) return;
    const i = Math.max(0, Math.min(R.bars.length - 1, idx));
    const b = R.bars[i], prev = i > 0 ? R.bars[i - 1].c : b.o;
    const pct = prev > 0 ? ((b.c / prev - 1) * 100) : 0;
    const cls = pct >= 0 ? "tv-hud-up" : "tv-hud-dn";
    const tfLbl = TF_LIST.find((x) => x.id === ST.tf)?.label || ST.tf;
    const cnt = R.diag.counts;
    const ind = R.ind;

    hud.innerHTML = `
      <div class="tv-hud-row">
        <span class="tv-hud-sym">${ST.name === ST.code ? "" : esc(ST.name)}</span>
        <span style="color:var(--tv-ink-3);">${ST.code} · ${tfLbl} · ${cnt.bars}K</span>
        <span class="tv-hud-tag">${ST.biMode === "new" ? "标准新笔" : ST.biMode === "old" ? "严格老笔" : "灵敏笔"}</span>
        <span>开 <b class="${cls}">${fmtPx(b.o)}</b></span>
        <span>高 <b class="${cls}">${fmtPx(b.h)}</b></span>
        <span>低 <b class="${cls}">${fmtPx(b.l)}</b></span>
        <span>收 <b class="${cls}">${fmtPx(b.c)}</b></span>
        <span class="${cls}">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%</span>
        <span style="color:var(--tv-ink-3);">${fmtTimeAxis(b.t, ST.tf)}</span>
      </div>
      <div class="tv-hud-row" style="font-size:10.3px;">
        <span style="color:#F59E0B;">MA5 ${ind.ma5?.[i] != null ? fmtPx(ind.ma5[i]) : "--"}</span>
        <span style="color:#38BDF8;">MA10 ${ind.ma10?.[i] != null ? fmtPx(ind.ma10[i]) : "--"}</span>
        <span style="color:#A855F7;">MA20 ${ind.ma20?.[i] != null ? fmtPx(ind.ma20[i]) : "--"}</span>
        <span style="color:var(--tv-ink-3);">|</span>
        <span style="color:var(--tv-ink-2);">笔 ${cnt.strokes}</span>
        <span style="color:var(--tv-ink-2);">段 ${cnt.segments}</span>
        <span style="color:var(--tv-ink-2);">笔中枢 ${cnt.hubs}${cnt.segHubs ? `/大${cnt.segHubs}` : ""}${cnt.quasiHubs ? `/类${cnt.quasiHubs}` : ""}</span>
        <span style="color:var(--tv-ink-2);">买卖点 ${cnt.signals}</span>
      </div>
    `;

    const chipBarEl = document.getElementById("tvChanChipBar");
    if (chipBarEl) {
      const showChip = ST.tf === "day" && ST.layers.chipBar !== false && R.bars.length >= 12 && window.LongMaiChanIndicators?.calcChips60;
      if (showChip) {
        const ch = window.LongMaiChanIndicators.calcChips60(R.bars, i);
        if (ch) {
          chipBarEl.innerHTML = window.LongMaiChanIndicators.renderChipBarHtml(ch, b.c, "");
          chipBarEl.hidden = false;
        } else {
          chipBarEl.hidden = true;
        }
      } else {
        chipBarEl.hidden = true;
      }
    }
  }

  function updateSubPaneHud(idx) {
    const el = document.getElementById("tvSubPaneHud");
    const ind = ST.result?.ind;
    if (!el || !ind || !ST.tvBars.length) return;
    const i = Math.max(0, Math.min(ST.tvBars.length - 1, idx));
    const sp = ST.subPane;
    if (sp === "macd") {
      const h = ind.hist?.[i] || 0;
      el.innerHTML = `<span style="color:#F59E0B;">DIF ${(ind.dif?.[i] || 0).toFixed(3)}</span><span style="color:#38BDF8;">DEA ${(ind.dea?.[i] || 0).toFixed(3)}</span><span style="color:${h >= 0 ? "#F23645" : "#089981"};">柱 ${h.toFixed(3)}</span>`;
    } else if (sp === "vol") {
      const v = ST.tvBars[i]?.v || 0, m5 = ind.mv5?.[i] || 0, vr = m5 > 0 ? (v / m5).toFixed(2) : "--";
      el.innerHTML = `<span style="color:var(--tv-ink-1);">VOL ${Math.round(v)}</span><span style="color:#F59E0B;">MV5 ${Math.round(m5)}</span><span style="color:#38BDF8;">量比 ${vr}x</span>`;
    } else if (sp === "obv") {
      el.innerHTML = `<span style="color:#38BDF8;">OBV ${Math.round(ind.obv?.[i] || 0)}</span><span style="color:#F59E0B;">MA10 ${Math.round(ind.maObv?.[i] || 0)}</span>`;
    } else if (sp === "kdj") {
      el.innerHTML = `<span style="color:#F59E0B;">K ${(ind.kdj?.k?.[i] || 0).toFixed(1)}</span><span style="color:#38BDF8;">D ${(ind.kdj?.d?.[i] || 0).toFixed(1)}</span><span style="color:#E879F9;">J ${(ind.kdj?.j?.[i] || 0).toFixed(1)}</span>`;
    } else if (sp === "rsi") {
      el.innerHTML = `<span style="color:#F59E0B;">RSI6 ${ind.rsi?.r6?.[i] ?? "--"}</span><span style="color:#38BDF8;">RSI12 ${ind.rsi?.r12?.[i] ?? "--"}</span><span style="color:#A855F7;">RSI24 ${ind.rsi?.r24?.[i] ?? "--"}</span>`;
    } else if (sp === "bias") {
      const b5 = ind.bias?.b5?.[i];
      el.innerHTML = `<span style="color:${b5 >= 8 ? "#F23645" : b5 <= -6 ? "#10B981" : "#F59E0B"};">BIAS5 ${b5 != null ? (b5 >= 0 ? "+" : "") + b5 + "%" : "--"}</span><span style="color:#F59E0B;">BIAS10 ${ind.bias?.b10?.[i] ?? "--"}%</span><span style="color:#38BDF8;">BIAS20 ${ind.bias?.b20?.[i] ?? "--"}%</span>`;
    }
  }

  // -------------------------------------------------------------------------
  // 4. Dropdown Popover Panels (📐 缠论与趋势 & 📊 指标库 16)
  // -------------------------------------------------------------------------
  function renderPopoverContent(kind) {
    const pop = document.getElementById("tvMenuPop");
    if (!pop) return;
    const L = ST.layers;
    const infoEntry = ST.activeInfoId ? findEncyclopediaEntry(ST.activeInfoId) : null;
    const infoHtml = infoEntry ? `
      <div class="tv-info-card">
        <div class="tv-info-card-h">
          <span>📖 ${esc(infoEntry.name)} ${infoEntry.lesson ? `(${infoEntry.lesson})` : infoEntry.param ? `(${infoEntry.param})` : ""}</span>
          <button type="button" data-tv-close-info="1" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:900;">✕</button>
        </div>
        <div><b>原理：</b>${esc(infoEntry.summary)}</div>
        <div><b>缠论共振：</b>${esc(infoEntry.chanSynergy)}</div>
        <div style="color:#34D399;"><b>🟢 机会：</b>${esc(infoEntry.oppSignal)}</div>
        <div style="color:#FB7185;"><b>🔴 风险：</b>${esc(infoEntry.riskSignal)}</div>
        <div style="color:#FBBF24;"><b>⚠ 避坑：</b>${esc(infoEntry.pitfall)}</div>
      </div>
    ` : "";

    const chkItem = (id, label, col, infoId = id, isSub = false) => {
      const on = isSub ? TV.subMgr?.getPanes().includes(id) : !!L[id];
      const attr = isSub ? `data-tv-subpane="${id}"` : `data-tv-layer="${id}"`;
      const hasInfo = !!findEncyclopediaEntry(infoId);
      return `
        <div class="tv-chk-row ${on ? "on" : ""}" style="--lc:${col};" ${attr}>
          <div class="tv-chk-left">
            <span class="tv-chk-box">${on ? "✓" : ""}</span>
            <span class="tv-chk-lbl">${esc(label)}</span>
          </div>
          ${hasInfo ? `<button type="button" class="tv-info-dot" data-tv-info="${infoId}" title="查看详细实战解释">i</button>` : ""}
        </div>
      `;
    };

    if (kind === "chan") {
      pop.innerHTML = `
        <div class="tv-menu-head">
          <span>缠论图层</span>
          <button type="button" data-tv-close-menu="1" style="border:none;background:transparent;color:var(--tv-ink-2);cursor:pointer;font-size:13px;">✕</button>
        </div>
        <div class="tv-menu-body">
          ${infoHtml}
          <div class="tv-menu-sec">
            <div class="tv-menu-sec-t"><span>① 缠论核心结构（点 ⓘ 看原著详解）</span><span>第62–83课</span></div>
            <div class="tv-menu-grid">
              ${chkItem("merged", "包含K线透视", "#818CF8", "merged")}
              ${chkItem("fractals", "顶底分型", "#F23645", "fractals")}
              ${chkItem("strongFxOnly", "仅显强转折分型", "#EF4444", "fractals")}
              ${chkItem("pauseConfirm", "第4K停顿确认", "#FBBF24", "fractals")}
              ${chkItem("strokes", "标准笔/虚线笔", "#F59E0B", "strokes")}
              ${chkItem("allowGapBi", "允许跳空成笔", "#FB923C", "strokes")}
              ${chkItem("segments", "特征序列线段", "#C084FC", "segments")}
              ${chkItem("sameLevel", "同级别分解线", "#A855F7", "sameLevel")}
            </div>
          </div>
          <div class="tv-menu-sec">
            <div class="tv-menu-sec-t"><span>② 三层级中枢体系</span><span>第17/20/63课</span></div>
            <div class="tv-menu-grid">
              ${chkItem("hubs", "笔中枢 (ZG/ZD)", "#38BDF8", "hubs")}
              ${chkItem("segHubs", "线段大中枢", "#C084FC", "hubs")}
              ${chkItem("quasiHubs", "盘整平台类中枢", "#2DD4BF", "hubs")}
              ${chkItem("futurePaths", "完全分类3路径预演", "#F23645", "futurePaths")}
            </div>
          </div>
          <div class="tv-menu-sec">
            <div class="tv-menu-sec-t"><span>③ 买卖点、风控与自动趋势线</span><span>全可独立开关</span></div>
            <div class="tv-menu-grid">
              ${chkItem("signals", "一二三类买卖点", "#10B981", "signals")}
              ${chkItem("callouts", "风险/机会标注", "#F97316", "hubs")}
              ${chkItem("trends", "趋势线/箭头/价位%", "#2DD4BF", "hubs")}
              ${chkItem("channel", "自动平行趋势通道", "#60A5FA", "hubs")}
              ${chkItem("keyLevels", "自动前高/前低颈线", "#F43F5E", "hubs")}
              ${chkItem("fib", "黄金分割(382/5/618)", "#F59E0B", "hubs")}
            </div>
          </div>
        </div>
      `;
    } else {
      pop.innerHTML = `
        <div class="tv-menu-head">
          <span>📊 16 大短线 & 波段技术指标库（点 ⓘ 看详解）</span>
          <button type="button" data-tv-close-menu="1" style="border:none;background:transparent;color:var(--tv-ink-2);cursor:pointer;font-size:13px;">✕</button>
        </div>
        <div class="tv-menu-body">
          ${infoHtml}
          <div class="tv-menu-sec">
            <div class="tv-menu-sec-t"><span>① 主图叠加指标（可自由多选叠加）</span><span>9 项</span></div>
            <div class="tv-menu-grid">
              ${chkItem("ma", "MA 均线(5~250)", "#F59E0B", "ma")}
              ${chkItem("ema", "EMA/EXPMA(12/26)", "#2DD4BF", "ema")}
              ${chkItem("boll", "BOLL 布林带", "#EC4899", "boll")}
              ${chkItem("supertrend", "SuperTrend 趋势", "#F23645", "supertrend")}
              ${chkItem("bbi", "BBI 多空线", "#E879F9", "bbi")}
              ${chkItem("chips", "60日筹码峰", "#38BDF8", "chips")}
              ${chkItem("ztGaps", "涨停与未补缺口", "#EF4444", "ztGaps")}
              ${chkItem("volPatterns", "游资量价(倍/地/针)", "#FB923C", "volPatterns")}
              ${chkItem("anomaly", "严重异动参考线", "#DC2626", "anomaly")}
            </div>
          </div>
          <div class="tv-menu-sec">
            <div class="tv-menu-sec-t"><span>② 副图指标 · 可多选</span><span>6 项</span></div>
            <div class="tv-menu-grid">
              ${chkItem("macd", "MACD (缠论背驰版)", "#F59E0B", "macd", true)}
              ${chkItem("vol", "VOL 成交量+均量", "#38BDF8", "vol", true)}
              ${chkItem("obv", "OBV 能量潮", "#2DD4BF", "obv", true)}
              ${chkItem("kdj", "KDJ 超买超卖", "#E879F9", "kdj", true)}
              ${chkItem("rsi", "RSI 强弱(6/12/24)", "#A855F7", "rsi", true)}
              ${chkItem("bias", "BIAS 乖离防追高", "#F23645", "bias", true)}
            </div>
          </div>
        </div>
      `;
    }
  }

  function toggleMenuPopover(kind, anchorEl) {
    const pop = document.getElementById("tvMenuPop");
    if (!pop) return;
    if (ST.openMenu === kind) {
      closeMenuPopover();
      return;
    }
    ST.openMenu = kind;
    ST.activeInfoId = null;
    renderPopoverContent(kind);
    const rect = anchorEl.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - 384, rect.left));
    pop.style.left = `${left}px`;
    pop.style.top = `${rect.bottom + 6}px`;
    pop.classList.add("open");
    syncHeaderUI();
  }

  function closeMenuPopover() {
    ST.openMenu = null;
    ST.activeInfoId = null;
    document.getElementById("tvMenuPop")?.classList.remove("open");
    syncHeaderUI();
  }

  // -------------------------------------------------------------------------
  // 5. Four-Timeframe Interval-Nesting Resonance Scanner (日线 × 60 × 15 × 5分)
  // -------------------------------------------------------------------------
  async function scanMultiTimeframeResonance() {
    if (ST.loading || !ST.tvBars.length) return;
    const sym = ST.sym, code = ST.code, isIdx = ST.isIdx;
    const cutoff = boundary();
    clearScan();
    const seq = ST.scanSeq;
    ST.mtfCache.set(sym, { scanning: true, items: [] });
    renderDock();
    const tfs = [
      { id: "day", label: "日线" },
      { id: "m60", label: "60分" },
      { id: "m15", label: "15分" },
      { id: "m5",  label: "5分" }
    ];
    const results = await Promise.all(tfs.map(async (t) => {
      const data = await fetchKlines(sym, t.id, false);
      const bars = barsUntil(data.bars, t.id, cutoff);
      if (!bars.length || seq !== ST.scanSeq) return { ...t, tone: "neutral", short: cutoff ? "该时点无数据" : "暂无数据", sig: "" };
      const res = window.LongMaiChanEngine.analyze(bars, { biMode: ST.biMode, allowGapBi: ST.layers.allowGapBi, code, isIdx, tf: t.id });
      const latestSig = res.signals[res.signals.length - 1];
      return {
        ...t,
        asOf: barTime(bars.at(-1), false, t.id),
        tone: res.diag.regimeTone,
        short: res.diag.regime.split("·")[0].trim(),
        sig: latestSig ? `${latestSig.label}@${fmtPx(latestSig.price)}` : `${res.hubs.length}中枢`
      };
    }));
    if (seq !== ST.scanSeq) return;
    ST.mtfCache.set(sym, { scanning: false, items: results });
    renderDock();
  }

  // -------------------------------------------------------------------------
  // 6. 3-Tab Right Dock: 📐 诊断 | ⚡ 选股 | 📖 百科
  // -------------------------------------------------------------------------
  function getNestingButtons(tf) {
    if (tf === "week") return [{ id: "day", label: "下钻 日线" }, { id: "m60", label: "下钻 60分" }];
    if (tf === "day")  return [{ id: "m60", label: "下钻 60分" }, { id: "m30", label: "下钻 30分" }, { id: "m5", label: "下钻 5分" }];
    if (tf === "m60")  return [{ id: "m15", label: "下钻 15分" }, { id: "m5", label: "下钻 5分" }, { id: "day", label: "回看 日线" }];
    if (tf === "m30")  return [{ id: "m5",  label: "下钻 5分"  }, { id: "m1", label: "下钻 1分" }, { id: "day", label: "回看 日线" }];
    if (tf === "m15")  return [{ id: "m5",  label: "下钻 5分"  }, { id: "m1", label: "下钻 1分" }, { id: "m60", label: "回看 60分" }];
    if (tf === "m5")   return [{ id: "m1",  label: "下钻 1分"  }, { id: "m30", label: "回看 30分" }, { id: "day", label: "回看 日线" }];
    return [{ id: "m5", label: "回看 5分" }, { id: "m30", label: "回看 30分" }, { id: "day", label: "回看 日线" }];
  }

  // With inclusions, the right-hand merged bar can extend after its first
  // distinct close. Keep the original proof price and timestamp in the dock.
  function lastFractalCard(R) {
    const fx = R.fractals?.at(-1);
    if (!fx) return "";
    const i = R.merged?.[fx.mIdx + 1]?.rawStart ?? fx.confirmRaw;
    const pivot = R.bars[fx.rawIdx], proof = R.bars[i];
    if (!pivot || !proof || i <= fx.rawIdx) return "";
    const confirmed = closeKey(proof, ST.tf) <= beijingNow();
    const delta = (proof.c / fx.price - 1) * 100;
    const top = fx.type === "top";
    const title = top ? "顶分型" : "底分型";
    return `
      <div class="tv-card tv-proof-card">
        <div class="tv-card-t">
          <span>${title} · ${confirmed ? "收盘确认" : "等待收盘"}</span>
          ${confirmed && TV.study ? `<button type="button" class="tv-nest-btn" style="flex:none" data-tv-study-from="${i - 1}">回到确认前</button>` : ""}
        </div>
        <div class="tv-auto-bullets">
          <div><b>${top ? "高点" : "低点"} ${fmtPx(fx.price)}</b>　${esc(barTime(pivot))}</div>
          <div><b>${confirmed ? "确认" : "待收"} ${fmtPx(proof.c)}</b>　${esc(barTime(proof, true))}</div>
          ${confirmed ? `<div>确认收盘价较${top ? "高" : "低"}点 ${delta >= 0 ? "+" : ""}${delta.toFixed(2)}%</div>` : ""}
        </div>
      </div>`;
  }

  function renderDock() {
    const body = document.getElementById("tvDockBody");
    if (!body) return;

    // TAB 3: 📖 指标与缠论百科
    if (ST.dockTab === "wiki") {
      const enc = IND_LIB()?.ENCYCLOPEDIA || { chan: [], indicators: [] };
      const q = ST.wikiQuery.trim().toLowerCase();
      const match = (x) => !q || `${x.name} ${x.lesson || ""} ${x.param || ""} ${x.summary} ${x.chanSynergy}`.toLowerCase().includes(q);
      const chanItems = enc.chan.filter(match);
      const indItems = enc.indicators.filter(match);

      const renderCard = (x, idx) => `
        <details class="tv-enc-card" ${idx === 0 && !q ? "open" : ""}>
          <summary>
            <span>${esc(x.name)}</span>
            <span class="tv-enc-tag">${esc(x.lesson || x.group || "")}</span>
          </summary>
          <div class="tv-enc-body">
            ${x.param ? `<div><b>参数：</b><span style="font-family:var(--font-mono);">${esc(x.param)}</span></div>` : ""}
            <div><b>原理：</b>${esc(x.summary)}</div>
            <div><b>缠论共振：</b>${esc(x.chanSynergy)}</div>
            <div style="color:#34D399;"><b>机会信号：</b>${esc(x.oppSignal)}</div>
            <div style="color:#FB7185;"><b>风险信号：</b>${esc(x.riskSignal)}</div>
            <div style="color:#FBBF24;"><b>常见误判：</b>${esc(x.pitfall)}</div>
          </div>
        </details>
      `;

      body.innerHTML = `
        <input class="tv-enc-search" id="tvWikiSearch" type="search" value="${esc(ST.wikiQuery)}" placeholder="搜索规则或指标（如 背驰 / 三买 / BOLL / 乖离）..." />
        <div class="tv-q-sec">一、缠中说禅 108 课核心公理 (${chanItems.length})</div>
        ${chanItems.map((x, i) => renderCard(x, i)).join("")}
        <div class="tv-q-sec" style="margin-top:6px;">二、16 大短线 & 波段指标实战详解 (${indItems.length})</div>
        ${indItems.map((x, i) => renderCard(x, i + 10)).join("")}
      `;
      return;
    }

    // TAB 2: ⚡ 快速选股
    if (ST.dockTab === "stocks") {
      const lm = getLM();
      const dragons = boundary() ? [] : (lm?.ST?.unifiedStocks || []).filter((s) => s.isZT && (s.lbc >= 2 || s.isFanbao)).sort((a, b) => (b.lbc - a.lbc) || (b.fund - a.fund)).slice(0, 8);
      const hotTop = boundary() ? [] : (window.LongMaiHotRadar?.state?.data?.em || []).slice(0, 8);
      const watchList = (() => { try { const a = JSON.parse(localStorage.getItem("longmai_watchlist_v8") || "[]"); return Array.isArray(a) ? a.slice(0, 10) : []; } catch { return []; } })();

      const rowHtml = (code, name, sym, isIdx, pct) => {
        if (boundary()) pct = null;
        const pctStr = Number.isFinite(pct) ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "";
        const pCol = Number.isFinite(pct) ? (pct >= 0 ? "color:#F23645;" : "color:#089981;") : "color:var(--tv-ink-3);";
        return `
          <div class="tv-q-row ${sym === ST.sym ? "active" : ""}" data-tv-pick="${sym}|${code}|${esc(name)}|${isIdx ? 1 : 0}">
            <div class="tv-q-left"><span class="tv-q-name">${esc(name)}</span><span class="tv-q-code">${code}</span></div>
            <span class="tv-q-pct" style="${pCol}">${pctStr}</span>
          </div>
        `;
      };

      body.innerHTML = `
        <div class="tv-q-sec">核心宽基指数</div>
        ${DEFAULT_INDICES.map((x) => rowHtml(x.code, x.name, x.sym, true, null)).join("")}
        ${dragons.length ? `<div class="tv-q-sec" style="margin-top:6px;">连板与反包</div>${dragons.map((s) => rowHtml(s.code, s.name, codeToSym(s.code), false, s.pct)).join("")}` : ""}
        ${hotTop.length ? `<div class="tv-q-sec" style="margin-top:6px;">全网人气前排</div>${hotTop.map((x) => { const q = window.LongMaiHotRadar?.state?.quotes?.get(x.code); return rowHtml(x.code, q?.name || x.name || x.code, codeToSym(x.code), false, q?.pct ?? x.pct); }).join("")}` : ""}
        ${watchList.length ? `<div class="tv-q-sec" style="margin-top:6px;">我的自选盯盘</div>${watchList.map((w) => { const c = typeof w === "string" ? w : w.code; const live = lm?.ST?.watchLiveMap?.get(c); return rowHtml(c, live?.name || w.name || c, codeToSym(c), false, live?.pct); }).join("")}` : ""}
      `;
      return;
    }

    // TAB 1: 📐 缠论诊断
    const R = ST.result;
    if (!R?.diag) {
      body.innerHTML = `<div style="padding:20px;text-align:center;color:var(--tv-ink-3);font-size:12px;">${ST.loading ? "正在读取行情…" : "暂无可分析的 K 线"}</div>`;
      return;
    }
    const dg = R.diag, hub = dg.lastHub, dc = dg.divCompare;
    const sigCls = (code) => ({ "1B": "b1", "2B": "b2", "L2B": "b2", "3B": "b3", "1S": "s1", "2S": "s2", "3S": "s3", "OPP": "opp", "RISK": "risk" })[code] || "b1";
    const nestBtns = getNestingButtons(ST.tf);
    const events = dg.recentEvents || [];
    const mtf = ST.mtfCache.get(ST.sym);

    const divHtml = dc ? (() => {
      const maxF = Math.max(0.0001, dc.entryForce, dc.exitForce);
      const w1 = Math.max(8, Math.round((dc.entryForce / maxF) * 100));
      const w2 = Math.max(8, Math.round((dc.exitForce / maxF) * 100));
      const c2 = dc.weaker ? "#F59E0B" : (dc.dir === 1 ? "#F23645" : "#089981");
      return `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>背驰对比</span>
            <span style="color:${c2};font-family:var(--font-mono);">${dc.score != null ? `背驰分 ${dc.score}` : `${dc.ratioPct}%`}</span>
          </div>
          <div class="tv-div-row">
            <div class="tv-div-lbl"><span>进入段 MACD 面积</span><span>${dc.entryForce.toFixed(2)}</span></div>
            <div class="tv-div-track"><div class="tv-div-fill" style="width:${w1}%;background:#2962FF;"></div></div>
          </div>
          <div class="tv-div-row">
            <div class="tv-div-lbl"><span>离开段 MACD 面积</span><span>${dc.exitForce.toFixed(2)}</span></div>
            <div class="tv-div-track"><div class="tv-div-fill" style="width:${w2}%;background:${c2};"></div></div>
          </div>
          <div class="tv-4d-chips">
            <div class="tv-4d-chip"><span>面积比</span><b>${dc.ratioPct}%</b></div>
            <div class="tv-4d-chip"><span>DIF比</span><b>${dc.difPct ?? "--"}%</b></div>
            <div class="tv-4d-chip"><span>斜率比</span><b>${dc.slopePct ?? "--"}%</b></div>
            <div class="tv-4d-chip"><span>零轴</span><b style="color:${dc.zeroPullback ? "#34D399" : "var(--tv-ink-3)"};">${dc.zeroPullback ? "回抽✓" : "未回"}</b></div>
          </div>
          <div style="font-size:10.5px;color:${c2};font-weight:700;line-height:1.4;">${esc(dc.summary)}</div>
        </div>
      `;
    })() : "";

    body.innerHTML = `
      <div class="tv-card">
        <div class="tv-card-t">
          <span>走势结构</span>
          <span style="font-family:var(--font-mono);">${TF_LIST.find((x) => x.id === ST.tf)?.label || ST.tf} · ${dg.counts.bars}K</span>
        </div>
        <div class="tv-regime-pill ${dg.regimeTone}"><span>${esc(dg.regime)}</span></div>
        <div class="tv-auto-bullets">
          <div><b>趋势结构</b>：${esc(dg.trendDetail)}</div>
          <div><b>当前笔态</b>：${esc(dg.strokeDesc)}</div>
          <div><b>中枢坐标</b>：${esc(dg.hubPos)}</div>
        </div>
        <div class="tv-nest-row">
          ${nestBtns.map((nb) => `<button class="tv-nest-btn" data-tv-tf="${nb.id}" type="button">${nb.label}</button>`).join("")}
        </div>
      </div>

      <div class="tv-card">
        <div class="tv-card-t">
          <span>四周期共振</span>
          <button type="button" class="tv-nest-btn" data-tv-scan-mtf="1" style="flex:none" ${mtf?.scanning ? "disabled" : ""}>${mtf?.scanning ? "扫描中…" : "一键扫描"}</button>
        </div>
        ${mtf?.items?.length ? `
          <div class="tv-mtf-grid">
            ${mtf.items.map((it) => `
            <div class="tv-mtf-cell" data-tv-tf="${it.id}" title="点击切入 ${it.label}">
                <div class="tv-mtf-top"><span>${it.label}</span><span class="tv-mtf-dot ${it.tone}"></span></div>
                <div class="tv-mtf-desc">${esc(it.short)}</div>
                ${it.asOf ? `<div class="tv-mtf-desc">${esc(it.asOf.slice(5))}</div>` : ""}
                <div class="tv-mtf-desc" style="color:#60A5FA;font-family:var(--font-mono);">${esc(it.sig)}</div>
              </div>
            `).join("")}
          </div>
        ` : `<div style="font-size:10.4px;color:var(--tv-ink-3);">日线 · 60 分 · 15 分 · 5 分</div>`}
      </div>

      ${lastFractalCard(R)}
      ${dg.futurePaths?.length ? `
        <div class="tv-card">
          <div class="tv-card-t"><span>走势推演</span><span>第17/29课</span></div>
          <div class="tv-branch-list">
            ${dg.futurePaths.map((fp) => `
              <div class="tv-branch-row" style="--bc:${fp.col};">
                <div><b>${esc(fp.short)}</b>：${esc(fp.cond)}</div>
                <div class="tv-branch-stop">${esc(fp.stop)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="tv-card">
        <div class="tv-card-t"><span>机会与风险</span><span>缠论×短线</span></div>
        <div class="tv-opp-box">
          <div class="tv-or-head"><span>机会</span><span>${dg.opportunities.length} 条</span></div>
          <div class="tv-or-list">${dg.opportunities.map((t) => `<div class="tv-or-item"><span class="tv-or-dot"></span><span>${esc(t)}</span></div>`).join("")}</div>
        </div>
        <div class="tv-risk-box">
          <div class="tv-or-head"><span>风险</span><span>${dg.risks.length} 条</span></div>
          <div class="tv-or-list">${dg.risks.map((t) => `<div class="tv-or-item"><span class="tv-or-dot"></span><span>${esc(t)}</span></div>`).join("")}</div>
        </div>
      </div>

      ${hub ? `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>最近中枢 #${hub.id}（${hub.strokeCount}笔 · ${esc(hub.evolution)}）</span>
            <span style="font-family:var(--font-mono);color:var(--tv-gold);">振幅 ${hub.ampPct}%</span>
          </div>
          <div class="tv-kv-grid">
            <div class="tv-kv"><span>ZG 上沿 (压力)</span><b style="color:#F59E0B;">${fmtPx(hub.zg)}</b></div>
            <div class="tv-kv"><span>ZD 下沿 (支撑)</span><b style="color:#38BDF8;">${fmtPx(hub.zd)}</b></div>
            <div class="tv-kv"><span>GG 波动最高</span><b>${fmtPx(hub.gg)}</b></div>
            <div class="tv-kv"><span>DD 波动最低</span><b>${fmtPx(hub.dd)}</b></div>
          </div>
        </div>
      ` : ""}

      ${divHtml}

      <div class="tv-card">
        <div class="tv-card-t">
          <span>信号记录</span>
          <span style="font-family:var(--font-mono);">${events.length} 条</span>
        </div>
        ${events.length ? events.map((s) => {
          const badgeTxt = s.code === "OPP" ? "机会" : s.code === "RISK" ? "风险" : s.label;
          return `
            <div class="tv-sig-item" data-tv-focus-idx="${s.rawIdx}">
              <span class="tv-sig-badge ${sigCls(s.code)}">${esc(badgeTxt)}</span>
              <div class="tv-sig-info">
                <div class="tv-sig-top"><b>${esc(s.label)} · ${fmtPx(s.price)}</b><span>${fmtTimeAxis(s.time, ST.tf)}</span></div>
                <div class="tv-sig-desc">${esc(s.detail)}</div>
              </div>
            </div>
          `;
        }).join("") : `<div style="font-size:11px;color:var(--tv-ink-3);padding:6px 0;">当前区间暂无信号</div>`}
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // 7. Persistent Shell Mount + Zero-Flicker Header State Sync
  // -------------------------------------------------------------------------
  function mountShellOnce() {
    const root = document.getElementById("chanStudioRoot");
    if (!root || ST.shellBuilt) return;
    ST.shellBuilt = true;

    root.innerHTML = `
      <div class="tv-shell" id="tvChanShell">
        <div class="tv-header-stack">
          <div class="tv-cur-badge" id="tvCurBadge"></div>
          <div class="chart-view-action">
            <button class="tv-ico-btn lm-replay-trigger" type="button" id="tvStudyReplay" title="逐根重算缠论和指标">回放</button>
            <button class="chart-mode" type="button" aria-label="切换简洁图或分析图" aria-pressed="false">简洁图</button>
          </div>
          <div class="tv-topbar">
            <div class="tv-tb-grp">
              <div class="tv-sym-wrap">
                <div class="tv-inline-box" id="tvInlineBox">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2.4"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  <input class="tv-inline-inp" id="tvInlineInp" type="search" autocomplete="off" placeholder="输入代码/简称分析，如 600839/上证" />
                  <button class="tv-analyze-btn" id="tvAnalyzeBtn" type="button">分析</button>
                </div>
              </div>
              <span class="tv-sep"></span>
              ${DEFAULT_INDICES.map((idx) => `<button class="tv-idx-pill" data-tv-idx-pill="${idx.sym}" data-tv-pick="${idx.sym}|${idx.code}|${idx.name}|1" type="button">${idx.short}</button>`).join("")}
              <span class="tv-sep"></span>
              <button class="chart-settings" type="button" aria-expanded="false">图表设置</button>
              <div class="tv-tf-group" role="group" aria-label="K线周期切换">
                ${TF_LIST.map((t) => `<button class="tv-tf-btn" data-tv-tf="${t.id}" type="button">${t.label}</button>`).join("")}
              </div>
            </div>

            <div class="tv-tb-grp">
              <span id="tvStarWrap"></span>
              <button class="tv-ico-btn on tv-ind-sticky-btn" id="tvDynIndBtn" data-tv-act="ind-picker" data-ind-picker-btn="1" style="color:#60A5FA;border-color:rgba(59,130,246,0.48);" type="button" title="自由勾选/删减主图叠加图层与多个副图指标">⚙️ 指标</button>
                <button class="tv-ico-btn chart-labels" type="button" aria-pressed="false">完整标注</button>
              <button class="tv-ico-btn" id="tvDualBtn" data-tv-act="dual" type="button" title="双屏同看：左屏当前周期 × 右屏次级别周期联动">⊞ 双屏</button>
              <button class="tv-ico-btn" data-tv-act="to-timing" type="button" title="携带当前标的直入 07 择时工作台验证时点" style="color:#FBBF24;border-color:rgba(245,158,11,0.35);">⏱ 择时</button>
              <button class="tv-ico-btn" id="tvThemeBtn" data-tv-act="theme" type="button">☀ 浅色</button>
              <button class="tv-ico-btn on" id="tvDockBtn" data-tv-act="dock" type="button">◫ 诊断</button>
              <button class="tv-ico-btn" id="tvFsBtn" data-tv-act="fullscreen" type="button">⛶ 全屏</button>
            </div>
          </div>

          <div class="tv-subbar mob-subbar-closed" id="tvChanSubbar">
            <div class="tv-tb-grp">
              <span class="tv-sep"></span>
              <div class="tv-bi-seg" title="切换缠论成笔规则">
                <button class="tv-bi-btn" data-tv-bi="new" type="button">新笔</button>
                <button class="tv-bi-btn" data-tv-bi="old" type="button">老笔</button>
                <button class="tv-bi-btn" data-tv-bi="loose" type="button">灵敏</button>
              </div>
              <span class="tv-sep"></span>
              <div class="tv-preset-group" title="一键切换场景预设模板">
                ${Object.entries(PRESETS).map(([k, p]) => `<button class="tv-preset-btn" data-tv-preset="${k}" type="button">${p.label}</button>`).join("")}
              </div>
              <span class="tv-sep"></span>
              <button class="tv-menu-trigger" id="tvMenuChanBtn" data-tv-menu="chan" type="button">📐 缠论与趋势 <span class="tv-menu-badge" id="tvChanCntBadge">0</span> ▾</button>
              <button class="tv-menu-trigger" id="tvMenuIndBtn" data-tv-menu="ind" type="button">📊 指标库(16) <span class="tv-menu-badge" id="tvIndCntBadge">0</span> ▾</button>
            </div>
            <div class="tv-tb-grp">
              <button class="tv-ico-btn" id="tvCostBtn" data-tv-act="cost" data-cost-trigger="1" style="height:25px;font-size:10.6px;color:#FBBF24;border-color:rgba(245,158,11,0.35);" type="button" title="设置持仓成本线并在图表实时显示浮盈/浮亏">💰 成本</button>
              <button class="tv-ico-btn" style="height:25px;font-size:10.6px;" data-tv-act="reanalyze" type="button" title="拉取最新全周期历史K线并重新推演">↻ 重新推演</button>
            </div>
          </div>
        </div>

        <div class="tv-body">
          <aside class="tv-rail" aria-label="TradingView 画图工具栏">
            <button class="tv-tool-btn active" data-tv-tool="pan" type="button" title="十字光标与拖拽平移"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/></svg></button>
            <button class="tv-tool-btn" data-tv-tool="trendline" type="button" title="趋势线（点击两点）"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="20" x2="20" y2="4"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg></button>
            <button class="tv-tool-btn" data-tv-tool="hline" type="button" title="水平支撑/压力线"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg></button>
            <button class="tv-tool-btn" data-tv-tool="box" type="button" title="手动中枢框"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg></button>
            <button class="tv-tool-btn" data-tv-tool="measure" type="button" title="涨跌幅测距尺"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 7 7 21l-4-4L17 3z"/><path d="m14 6 2 2m-5 1 2 2m-5 1 2 2"/></svg></button>
            <span class="tv-rail-sep"></span>
            <button class="tv-tool-btn" data-tv-act="undo" type="button" title="撤销上一笔手绘"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg></button>
            <button class="tv-tool-btn" data-tv-act="clear" type="button" title="清空当前手绘"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg></button>
          </aside>

          <div class="tv-stage tool-pan" id="tvChanStage" style="display:flex;flex-direction:column;">
            <div class="plot-state" hidden><span role="status"></span><button data-tv-act="reanalyze" type="button">重新读取</button></div>
              <div id="tvMainPaneWrap" style="position:relative;flex:0 0 auto;min-height:240px;width:100%;">
              <div class="tv-hud" id="tvChanHud"></div>
              <div class="tv-chip-bar" id="tvChanChipBar" hidden></div>
              <div id="tvMainMount" style="width:100%;height:100%;"></div>
              <canvas id="tvChanOverlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
              <div class="tv-hover-card" id="tvChanHoverCard"></div>
              <div class="tv-zoom-float" style="bottom:8px;right:74px;">
                <button class="tv-zf-btn" data-tv-zoom="in" type="button" title="放大 K 线">＋</button>
                <button class="tv-zf-btn" data-tv-zoom="out" type="button" title="缩小 K 线">－</button>
                <button class="tv-zf-btn" data-tv-zoom="autoy" type="button" title="一键恢复价格纵轴自动适应 (双击价格轴 / Alt+R)">自动Y轴</button>
                <button class="tv-zf-btn" data-tv-zoom="all" type="button" title="查看全部历史 K 线">全史</button>
                <button class="tv-zf-btn" data-tv-zoom="reset" type="button" title="重置默认视图 (Alt+R)">适应</button>
              </div>
            </div>
            <div class="tv-sub-stack" id="tvSubStack"></div>
            <div class="tv-status-toast" id="tvStatusToast"></div>
          </div>

          <div class="tv-dual-pane" id="tvDualPane" style="display:none;">
            <div class="tv-dual-head">
              <span id="tvDualTitle">次级别联动 · 60分</span>
              <div class="tv-dual-tfs">
                <button type="button" class="tv-dual-tf" data-tv-dualtf="m60">60分</button>
                <button type="button" class="tv-dual-tf" data-tv-dualtf="m30">30分</button>
                <button type="button" class="tv-dual-tf" data-tv-dualtf="m15">15分</button>
                <button type="button" class="tv-dual-tf" data-tv-dualtf="m5">5分</button>
                <button type="button" class="tv-dual-tf" data-tv-act="dual" title="关闭双屏">✕</button>
              </div>
            </div>
            <div class="tv-dual-body">
              <div id="tvDualMount" style="width:100%;height:100%;"></div>
              <canvas id="tvDualOverlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
            </div>
          </div>

          <aside class="tv-dock" id="tvChanDock">
            <div class="tv-dock-tabs">
              <button class="tv-dock-tab active" data-tv-dtab="diag" type="button">📐 诊断</button>
              <button class="tv-dock-tab" data-tv-dtab="stocks" type="button">⚡ 选股</button>
              <button class="tv-dock-tab" data-tv-dtab="wiki" type="button">📖 百科</button>
            </div>
            <div class="tv-dock-body" id="tvDockBody"></div>
          </aside>
        </div>

        <div class="tv-search-pop" id="tvSearchPop"><div class="tv-search-list" id="tvSearchList"></div></div>
        <div class="tv-menu-pop" id="tvMenuPop"></div>
      </div>
    `;
    attachStudyReplay(document.getElementById("tvChanShell"));
    window.LongMaiChartLayout.attach(document.getElementById("tvChanShell"), scheduleOverlayDraw);
    document.getElementById("tvChanShell").addEventListener("chartmode", () => {
      TV.subMgr?.relayout();
      applySeriesVisibility();
      syncHubPriceLines();
    });

    syncHeaderUI();
    initTradingViewCharts();
  }

  function syncHeaderUI() {
    const shell = document.getElementById("tvChanShell");
    if (!shell) return;

    window.LongMaiChartLayout.updateStatus(shell, ST.pendingName || ST.name, ST.loading, ST.tvBars.length);
    const trigger = document.getElementById("tvStudyReplay");
    if (trigger) {
      trigger.disabled = ST.loading || !ST.tvBars.length;
      let latest = document.getElementById("tvStudyLatest");
      if (!latest) {
        latest = document.createElement("button");
        latest.id = "tvStudyLatest";
        latest.type = "button";
        latest.className = "tv-ico-btn";
        latest.textContent = "回到最新";
        latest.onclick = () => loadStock(ST.code, ST.name, ST.isIdx, ST.tf, false, "");
        trigger.after(latest);
      }
      latest.style.display = ST.reviewYmd && !ST.studyAt ? "" : "none";
      latest.disabled = ST.loading;
    }
    const panel = document.getElementById("tvChanShellStudyPanel");
    if (panel) panel.inert = ST.loading;
    if (!ST.loading && !ST.tvBars.length && boundary()) {
      shell.querySelector(".plot-state [role=status]").textContent = "该时点未取得已收盘 K 线，可切换更大周期";
    }
    shell.classList.toggle("tv-light", ST.lightCanvas);
    shell.classList.toggle("tv-fullscreen", ST.fullscreen);

    shell.querySelectorAll("[data-tv-idx-pill]").forEach((b) => b.classList.toggle("active", b.dataset.tvIdxPill === ST.sym));
    shell.querySelectorAll(".tv-tf-btn[data-tv-tf]").forEach(b => {
      b.classList.toggle("active", b.dataset.tvTf === ST.tf);
      b.title = boundary() ? "只显示截止复盘时点已收盘的 K 线" : "";
    });
    shell.querySelectorAll("[data-tv-bi]").forEach((b) => b.classList.toggle("active", b.dataset.tvBi === ST.biMode));
    shell.querySelectorAll("[data-tv-preset]").forEach((b) => b.classList.toggle("active", b.dataset.tvPreset === ST.preset));
    shell.querySelectorAll(".tv-sp-tab[data-tv-subpane]").forEach((b) => b.classList.toggle("active", b.dataset.tvSubpane === ST.subPane));
    shell.querySelectorAll("[data-tv-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tvTool === ST.tool));
    shell.querySelectorAll("[data-tv-dtab]").forEach((b) => b.classList.toggle("active", b.dataset.tvDtab === ST.dockTab));

    document.getElementById("tvMenuChanBtn")?.classList.toggle("open", ST.openMenu === "chan");
    document.getElementById("tvMenuIndBtn")?.classList.toggle("open", ST.openMenu === "ind");

    const chanKeys = ["merged", "fractals", "strongFxOnly", "pauseConfirm", "strokes", "allowGapBi", "segments", "sameLevel", "hubs", "segHubs", "quasiHubs", "signals", "callouts", "futurePaths", "trends", "channel", "keyLevels", "fib"];
    const indKeys = ["ma", "ema", "boll", "supertrend", "bbi", "chips", "ztGaps", "volPatterns", "anomaly"];
    const cCnt = chanKeys.filter((k) => ST.layers[k]).length;
    const iCnt = indKeys.filter((k) => ST.layers[k]).length + (TV.subMgr?.getPanes().length || 0);
    const cb = document.getElementById("tvChanCntBadge"); if (cb) cb.textContent = String(cCnt);
    const ib = document.getElementById("tvIndCntBadge"); if (ib) ib.textContent = String(iCnt);

    const ov = document.getElementById("tvChanOverlay");
    if (ov) {
      ov.style.pointerEvents = ST.tool === "pan" ? "none" : "auto";
      ov.style.cursor = ST.tool === "pan" ? "default" : "crosshair";
    }

    const badge = document.getElementById("tvCurBadge");
    if (badge) {
      const last = ST.loading ? null : ST.tvBars.at(-1);
      const prev = ST.loading ? null : ST.tvBars.at(-2);
      const pct = ST.loading ? null : ST.qt?.pct ?? (last && prev?.c ? (last.c / prev.c - 1) * 100 : null);
      const livePx = ST.loading ? null : ST.qt?.px || last?.c;
      const quoteLabel = boundary() && last ? (ST.studyAt ? "回放 · " : "复盘 · ") + barTime(last) :
        ST.qt?.px && !ST.qt.barOnly ? "行情快照" + (/^\d{12}/.test(ST.qt.time) ? " · " + ST.qt.time.slice(4,6) + "-" + ST.qt.time.slice(6,8) + " " + ST.qt.time.slice(8,10) + ":" + ST.qt.time.slice(10,12) : "") : last?.t ? barTime(last) + " K 线" : "";
      const pctStr = Number.isFinite(pct) ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "";
      const pctCls = Number.isFinite(pct) ? (pct >= 0 ? "up" : "dn") : "";
      const costObj = boundary() ? null : TVC()?.CostStore?.get?.("CN", ST.code);
      const costHtml = costObj && Number.isFinite(livePx) ? TVC().CostStore.formatBadge(costObj, livePx, "¥", false) : "";
      badge.innerHTML = `
        <button class="instrument-pick" type="button" title="切换 A 股标的">
          <strong id="tvSymName">${esc(ST.name)} <i class="chevron"></i></strong>
          <span id="tvSymCode">${ST.name === ST.code ? (ST.isIdx ? "指数" : "A 股") : esc(String(ST.code))}</span>
        </button>
        <div class="instrument-price"><strong>${Number.isFinite(livePx) ? fmtPx(livePx) : "—"}</strong>
          <span class="tv-sym-pct ${pctCls}" id="tvSymPct">${pctStr}</span><small class="instrument-quote-meta">${esc(quoteLabel)}</small></div>
        ${costHtml}
      `;
    }

    const costButton = document.getElementById("tvCostBtn");
    if (costButton) {
      costButton.disabled = ST.loading || !!boundary();
      costButton.title = boundary() ? "回到最新行情后可查看成本" : "持仓成本线";
    }
    const starWrap = document.getElementById("tvStarWrap");
    if (starWrap) {
      const starred = !ST.isIdx && !!getLM()?.isWatchlisted?.(ST.code);
      starWrap.innerHTML = !ST.isIdx ? `<button class="tv-ico-btn ${starred ? "on" : ""}" data-star-code="${ST.code}" type="button">${starred ? "★ 已自选" : "☆ 自选"}</button>` : "";
    }

    const dynBtn = document.getElementById("tvDynIndBtn");
    if (dynBtn) {
      const cnt = TV.subMgr ? TV.subMgr.getPanes().length : 2;
      dynBtn.textContent = `⚙️ 指标(${cnt})`;
      dynBtn.classList.toggle("on", true);
    }

    const themeBtn = document.getElementById("tvThemeBtn"); if (themeBtn) themeBtn.textContent = ST.lightCanvas ? "🌙 深色" : "☀ 浅色";
    const dockBtn = document.getElementById("tvDockBtn"); if (dockBtn) dockBtn.classList.toggle("on", ST.dockOpen);
    const fsBtn = document.getElementById("tvFsBtn");
    if (fsBtn) { fsBtn.classList.toggle("on", ST.fullscreen); fsBtn.textContent = ST.fullscreen ? "✕ 退出" : "⛶ 全屏"; }
    document.getElementById("tvChanDock")?.classList.toggle("hidden", !ST.dockOpen);
  }

  function showToast(msg, ms = 1800) {
    const el = document.getElementById("tvStatusToast");
    if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(el._t);
    if (ms > 0) el._t = setTimeout(() => el.classList.remove("show"), ms);
  }

  // -------------------------------------------------------------------------
  // 8. Inline Symbol Search & Direct Analyze
  // -------------------------------------------------------------------------
  let _searchTimer = 0, searchSeq = 0;
  function openSearchPop(query = "") {
    const pop = document.getElementById("tvSearchPop"), box = document.getElementById("tvInlineBox");
    if (!pop || !box) return;
    const rect = box.getBoundingClientRect();
    pop.style.left = `${Math.max(8, rect.left)}px`;
    pop.style.top = `${rect.bottom + 5}px`;
    pop.classList.add("open");
    renderSearchItems(query);
  }

  function closeSearchPop() {
    ++searchSeq;
    clearTimeout(_searchTimer);
    document.getElementById("tvSearchPop")?.classList.remove("open");
  }

  function matchLocalIndex(q) {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    if (s === "sz000001") return { code: "000001", sym: "sz000001", name: "平安银行", isIdx: false };
    for (const idx of DEFAULT_INDICES) {
      const aliases = { "000001": ["上证综指", "大盘"], "399001": ["深成指", "深证"], "399006": ["创业板", "创业板指数"], "000688": ["科创", "科创50指数"] };
      if (s === idx.sym || s === idx.name.toLowerCase() || s === idx.short.toLowerCase() || s === idx.code
        || aliases[idx.code]?.includes(s)) return idx;
    }
    return null;
  }

  async function renderSearchItems(query) {
    const revision = ++searchSeq;
    const listEl = document.getElementById("tvSearchList");
    if (!listEl) return;
    const q = query.trim();
    if (!q) {
      const dragons = boundary() ? [] : (getLM()?.ST?.unifiedStocks || []).filter((s) => s.isZT && (s.lbc >= 2 || s.isFanbao)).slice(0, 6);
      const items = [
        ...DEFAULT_INDICES.map((x) => ({ code: x.code, name: x.name, sym: x.sym, isIdx: true, tag: "核心指数" })),
        ...dragons.map((s) => ({ code: s.code, name: s.name, sym: codeToSym(s.code), isIdx: false, tag: s.boardBadge || `${s.lbc}连板` }))
      ];
      listEl.innerHTML = items.map((x) => `<div class="tv-search-item" data-tv-pick="${x.sym}|${x.code}|${esc(x.name)}|${x.isIdx ? 1 : 0}"><span><b>${esc(x.name)}</b> <small>${x.code}</small></span><small>${esc(x.tag)}</small></div>`).join("");
      return;
    }

    const qLow = q.toLowerCase();
    const matchedIdx = DEFAULT_INDICES.filter((x) => x.name.includes(q) || x.short.includes(q) || x.code.includes(q) || x.sym.includes(qLow));
    let res = [];
    try {
      if (getLM()?.apiGlobalSearch) res = await Promise.race([getLM().apiGlobalSearch(q), new Promise((r) => setTimeout(() => r([]), 3000))]);
    } catch {}
    if (revision !== searchSeq) return;
    if (!Array.isArray(res)) res = [];
    if (!res.length && /^\d{6}$/.test(q)) res = [{ Code: q, Name: q, SecurityTypeName: "A股" }];

    const seen = new Set(), rows = [];
    for (const idx of matchedIdx) {
      seen.add(idx.sym);
      rows.push(`<div class="tv-search-item" data-tv-pick="${idx.sym}|${idx.code}|${esc(idx.name)}|1"><span><b>${esc(idx.name)}</b> <small>${idx.code}</small></span><small style="color:#60A5FA;">核心指数</small></div>`);
    }
    for (const x of res.slice(0, 12)) {
      const c = String(x.Code || "").slice(-6);
      if (!/^\d{6}$/.test(c)) continue;
      const nm = x.Name || c, isIdx = String(x.SecurityTypeName || "").includes("指数"), sym = codeToSym(c, isIdx);
      if (seen.has(sym)) continue;
      seen.add(sym);
      rows.push(`<div class="tv-search-item" data-tv-pick="${sym}|${c}|${esc(nm)}|${isIdx ? 1 : 0}"><span><b>${esc(nm)}</b> <small>${c}</small></span><small>${esc(x.SecurityTypeName || "A股")}</small></div>`);
    }
    listEl.innerHTML = rows.length ? rows.join("") : `<div style="padding:14px;text-align:center;font-size:11.5px;color:var(--tv-ink-3);">未找到匹配标的，可直接输入6位代码回车分析</div>`;
  }

  async function submitInlineSearch() {
    const inp = document.getElementById("tvInlineInp");
    const q = (inp?.value || "").trim();
    closeSearchPop();
    if (!q) { if (await loadStock(ST.code, ST.name, ST.isIdx, ST.tf, true)) showToast(`已刷新 ${ST.name}`); return; }
    const idxHit = matchLocalIndex(q);
    if (idxHit) { if (inp) inp.value = ""; await loadStock(idxHit.code, idxHit.name, idxHit.isIdx); return; }
    const pref = q.toLowerCase().match(/^(sh|sz|bj)(\d{6})$/);
    if (pref) {
      const sym = pref[1] + pref[2], isIdx = /^(sh000|sz399)/.test(sym);
      if (inp) inp.value = ""; await loadStock(pref[2], pref[2], isIdx); return;
    }
    if (/^\d{6}$/.test(q)) { if (inp) inp.value = ""; await loadStock(q, q, false); return; }
    const pool = getLM()?.ST?.unifiedStocks || [];
    const localHit = pool.find(s => s.name === q) || pool.find(s => s.name?.includes(q));
    if (localHit?.code) { if (inp) inp.value = ""; await loadStock(localHit.code, localHit.name, false); return; }
    let res = [];
    const revision = ++searchSeq;
    try { if (getLM()?.apiGlobalSearch) res = await Promise.race([getLM().apiGlobalSearch(q), new Promise((r) => setTimeout(() => r([]), 3500))]); } catch {}
    if (revision !== searchSeq) return;
    if (Array.isArray(res) && res.length) {
      const top = res.find(x => x.Name === q) || res[0], c = String(top.Code || "").slice(-6);
      if (/^\d{6}$/.test(c)) { if (inp) inp.value = ""; await loadStock(c, top.Name || c, String(top.SecurityTypeName || "").includes("指数")); return; }
    }
    showToast(`未找到「${q}」，请尝试输入 6 位股票代码`);
  }

  // -------------------------------------------------------------------------
  // 9. Load Stock & Delegated Root Events
  // -------------------------------------------------------------------------
  let _chanLoadSeq = 0;
  let pendingStock = null;
  let workspaceDay = "";
  async function loadStock(code, name = "", isIdx = false, tf = null, force = false, reviewYmd = undefined) {
    const clean = String(code || "").replace(/\D/g, "").slice(-6);
    if (clean.length !== 6) return;
    const reqId = ++_chanLoadSeq;
    ++searchSeq;
    mountShellOnce();
    const symbol = codeToSym(clean, !!isIdx);
    const period = TF_LIST.some(t => t.id === tf) ? tf : ST.tf;
    const outer = reviewYmd === undefined ? ST.reviewYmd : String(reviewYmd || "").replace(/\D/g, "").slice(0,8);
    const anchor = reviewYmd === undefined ? ST.studyAt : "";
    ST.loading = true;
    ST.pendingName = name || clean;
    pendingStock = {code: clean, name, isIdx, reviewYmd};
    clearScan();
    syncHeaderUI();
    const { qt, bars, stale } = await fetchKlines(symbol, period, force);
    if (reqId !== _chanLoadSeq) return;
    pendingStock = null;
    ST.loading = false;
    ST.pendingName = "";
    if (stale) {
      syncHeaderUI();
      renderDock();
      showToast("刷新失败，保留原行情", 2800);
      return false;
    }

    // Refuse to jump forward if the provider's minute history starts later
    // than the playhead. Keep the previous instrument and its replay intact.
    if (anchor && !barsUntil(bars, period, anchor).length) {
      syncHeaderUI();
      renderDock();
      showToast("该时点没有此周期的已收盘数据，保留原图", 2800);
      return;
    }
    TV.study?.reset();
    ST.studyAt = anchor;
    ST.code = clean;
    ST.isIdx = !!isIdx;
    ST.sym = symbol;
    ST.reviewYmd = /^\d{8}$/.test(outer) ? outer : "";
    ST.name = name || clean;
    ST.tf = period;
    window.LongMaiWorkspace?.recordInstrument("p06", clean, ST.tf, ST.isIdx);
    ST.draft = null;
    ST.qt = boundary() ? null : qt;
    if (qt?.name && (!name || name === clean)) ST.name = qt.name;
    if (anchor && TV.study) {
      const data = replayBars();
      const index = barsUntil(data, period, anchor).length - 1;
      if (index >= 0) {
        ST.resumeAt = anchor;
        if (TV.study.seek(index, data)) return true;
        ST.resumeAt = "";
      }
    }
    runAnalysis(false);
    syncHeaderUI();
    return ST.tvBars.length > 0;
  }

  function bindRootOnce() {
    const root = document.getElementById("chanStudioRoot");
    if (!root || root._tvBound) return;
    root._tvBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#tvAnalyzeBtn")) { e.preventDefault(); submitInlineSearch(); return; }
      if (e.target.closest("#tvInlineInp")) { openSearchPop(e.target.value || ""); return; }
      const from = e.target.closest("[data-tv-study-from]");
      if (from && !ST.loading) {
        TV.study?.seek(Number(from.dataset.tvStudyFrom));
        return;
      }

      // ⓘ info button inside popover (stop toggle propagation!)
      const infoBtn = e.target.closest("[data-tv-info]");
      if (infoBtn) {
        e.stopPropagation();
        const id = infoBtn.dataset.tvInfo;
        ST.activeInfoId = ST.activeInfoId === id ? null : id;
        if (ST.openMenu) renderPopoverContent(ST.openMenu);
        return;
      }
      if (e.target.closest("[data-tv-close-info]")) {
        e.stopPropagation();
        ST.activeInfoId = null;
        if (ST.openMenu) renderPopoverContent(ST.openMenu);
        return;
      }
      if (e.target.closest("[data-tv-close-menu]")) { e.stopPropagation(); closeMenuPopover(); return; }

      // Popover triggers (📐 缠论与趋势 / 📊 指标库)
      const menuBtn = e.target.closest("[data-tv-menu]");
      if (menuBtn) {
        e.stopPropagation();
        toggleMenuPopover(menuBtn.dataset.tvMenu, menuBtn);
        return;
      }

      // Preset template click
      const preBtn = e.target.closest("[data-tv-preset]");
      if (preBtn) {
        const key = preBtn.dataset.tvPreset;
        const p = PRESETS[key];
        if (p) {
          ST.preset = key;
          ST.layers = { ...DEFAULT_LAYERS, ...p.layers };
          ST.subPane = p.subPane || "macd";
          savePrefs();
          clearScan();
          runAnalysis(true);
          syncHeaderUI();
          applySeriesVisibility();
          syncHubPriceLines();
          scheduleOverlayDraw();
          if (ST.openMenu) renderPopoverContent(ST.openMenu);
          showToast(`已切换预设：${p.label}`);
        }
        return;
      }

      // Layer checkbox toggle inside popover (stopPropagation keeps popover open for multi-select!)
      const lBtn = e.target.closest("[data-tv-layer]");
      if (lBtn) {
        e.stopPropagation();
        const id = lBtn.dataset.tvLayer;
        ST.layers[id] = !ST.layers[id];
        ST.preset = "custom";
        savePrefs();
        if (id === "allowGapBi") {
          clearScan();
          runAnalysis(true);
        } else {
          applySeriesVisibility();
          if (id === "hubs" || id === "trends" || id === "anomaly") syncHubPriceLines();
          scheduleOverlayDraw();
        }
        syncHeaderUI();
        if (ST.openMenu) renderPopoverContent(ST.openMenu);
        return;
      }

      // Sub-pane indicator toggle (from indicator popover -> toggle dynamic pane!)
      const spBtn = e.target.closest("[data-tv-subpane]");
      if (spBtn) {
        if (spBtn.closest("#tvMenuPop")) e.stopPropagation();
        const id = spBtn.dataset.tvSubpane;
        ST.subPane = id;
        savePrefs();
        TV.subMgr?.togglePane(id);
        syncHeaderUI();
        if (ST.openMenu) renderPopoverContent(ST.openMenu);
        return;
      }

      // Multi-timeframe resonance scan
      if (e.target.closest("[data-tv-scan-mtf]")) {
        scanMultiTimeframeResonance();
        return;
      }

      const pick = e.target.closest("[data-tv-pick]");
      if (pick) {
        const [, code, name, idxFlag] = pick.dataset.tvPick.split("|");
        closeSearchPop();
        const inp = document.getElementById("tvInlineInp"); if (inp) inp.value = "";
        loadStock(code, name, idxFlag === "1");
        return;
      }

      const tfBtn = e.target.closest("[data-tv-tf]");
      if (tfBtn) {
        const nextTf = tfBtn.dataset.tvTf;
        if (nextTf !== ST.tf || ST.loading) {
          const target = pendingStock || ST;
          await loadStock(target.code, target.name, target.isIdx, nextTf, false, pendingStock?.reviewYmd);
        }
        return;
      }

      const biBtn = e.target.closest("[data-tv-bi]");
      if (biBtn) {
        ST.biMode = biBtn.dataset.tvBi;
        clearScan();
        savePrefs(); syncHeaderUI(); runAnalysis(true);
        showToast(`已切换「${ST.biMode === "new" ? "标准新笔" : ST.biMode === "old" ? "严格老笔" : "灵敏笔"}」规则`);
        return;
      }

      const tBtn = e.target.closest("[data-tv-tool]");
      if (tBtn) {
        ST.tool = tBtn.dataset.tvTool; ST.draft = null; syncHeaderUI();
        if (ST.tool !== "pan") {
          const hints = { trendline: "趋势线：点击起点与终点", hline: "水平线：在图表上单击价位", box: "手动中枢框：点击对角两点", measure: "测距尺：点击起点与终点测算涨跌幅" };
          showToast(hints[ST.tool] || "", 2600);
        }
        return;
      }

      const act = e.target.closest("[data-tv-act]");
      if (act) {
        const a = act.dataset.tvAct;
        if (a === "ind-picker") TV.subMgr?.openPicker(act);
        else if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; syncHeaderUI(); applyChartTheme(); if (ST.dualMode) applyDualTheme(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; syncHeaderUI(); setTimeout(() => TV.subMgr?.relayout(), 50); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; syncHeaderUI(); setTimeout(() => TV.subMgr?.relayout(), 50); }
        else if (a === "dual") {
          ST.dualMode = !ST.dualMode;
          const pane = document.getElementById("tvDualPane");
          const btn = document.getElementById("tvDualBtn");
          if (pane) pane.style.display = ST.dualMode ? "flex" : "none";
          if (btn) btn.classList.toggle("on", ST.dualMode);
          if (ST.dualMode) {
            if (!ST.dualTf || ST.dualTf === ST.tf) ST.dualTf = ({day: "m60", week: "m60", m60: "m15", m5: "m15"})[ST.tf] || "m5";
            refreshDualPane();
          }
          setTimeout(() => { TV.subMgr?.relayout(); scheduleOverlayDraw(); }, 60);
        }
        else if (a === "to-timing") {
          const end = boundary();
          if (end && end.slice(8) < "1500") {
            showToast("择时使用日线收盘数据，请先退出盘中回放");
            return;
          }
          window.LongMaiTimingStudio?.openStockInTiming?.(ST.code, ST.name, ST.isIdx, end.slice(0, 8));
        }
        else if (a === "cost") {
          const curPx = ST.qt?.px || ST.tvBars?.[ST.tvBars.length - 1]?.c || 0;
          TVC()?.CostStore?.openPopover?.(act, {
            market: "CN", code: ST.code, name: ST.name, curPx, currency: "¥", greenUp: false,
            onChange: () => { syncHubPriceLines(); syncHeaderUI(); showToast("已更新持仓成本线", 1400); }
          });
        }
        else if (a === "reanalyze") { if (await loadStock(ST.code, ST.name, ST.isIdx, ST.tf, true)) showToast(`已刷新 ${ST.name}`); }
        else if (a === "undo") { const arr = getDrawings(); if (arr.length) { arr.pop(); scheduleOverlayDraw(); showToast("已撤销上一笔手绘"); } }
        else if (a === "clear") { getDrawings().length = 0; ST.draft = null; scheduleOverlayDraw(); showToast("已清空当前手绘"); }
        return;
      }

      const dtfBtn = e.target.closest("[data-tv-dualtf]");
      if (dtfBtn) {
        ST.dualTf = dtfBtn.dataset.tvDualtf;
        if (ST.dualMode) refreshDualPane();
        return;
      }

      const zBtn = e.target.closest("[data-tv-zoom]");
      if (zBtn && TV.mainChart) {
        const total = ST.tvBars.length;
        if (!total) return;
        const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
        const span = cur ? Math.max(16, cur.to - cur.from) : 120;
        const z = zBtn.dataset.tvZoom;
        if (z === "autoy") {
          TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
          TV.subMgr?.resetPriceScales();
          showToast("已恢复价格纵轴自动适应", 1500);
          return;
        }
        let nextRange;
        if (z === "in") nextRange = { from: Math.max(-0.5, (cur?.to ?? total) - Math.max(20, span * 0.72)), to: cur?.to ?? total + 10 };
        else if (z === "out") nextRange = { from: Math.max(-0.5, (cur?.to ?? total) - Math.min(total + 14, span * 1.38)), to: cur?.to ?? total + 10 };
        else if (z === "all") nextRange = { from: -2, to: total + 22 };
        else nextRange = total <= 125 ? { from: -1, to: total + Math.max(8, Math.round(total * 0.12)) } : { from: Math.max(-0.5, total - 125), to: total + 22 };
        TV.mainChart.timeScale().setVisibleLogicalRange(nextRange);
        TV.subMgr?.syncRange(nextRange);
        if (z === "reset" || z === "all") {
          TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
          TV.subMgr?.resetPriceScales();
        }
        return;
      }

      const dTab = e.target.closest("[data-tv-dtab]");
      if (dTab) { ST.dockTab = dTab.dataset.tvDtab; syncHeaderUI(); renderDock(); return; }

      const fIdx = e.target.closest("[data-tv-focus-idx]");
      if (fIdx && TV.mainChart) {
        const targetIdx = parseInt(fIdx.dataset.tvFocusIdx, 10);
        const total = ST.tvBars.length;
        if (Number.isFinite(targetIdx) && total) {
          const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
          const span = cur ? Math.max(40, Math.min(140, cur.to - cur.from)) : 95;
          const nextRange = { from: Math.max(-0.5, targetIdx - span * 0.55), to: Math.min(total + 14, targetIdx + span * 0.45) };
          TV.mainChart.timeScale().setVisibleLogicalRange(nextRange);
          TV.subMgr?.syncRange(nextRange);
          TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
          updateHud(targetIdx);
        }
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target?.id === "tvInlineInp") {
        ++searchSeq;
        clearTimeout(_searchTimer);
        const val = e.target.value;
        _searchTimer = setTimeout(() => openSearchPop(val), 160);
      } else if (e.target?.id === "tvWikiSearch") {
        ST.wikiQuery = e.target.value;
        renderDock();
        const inp = document.getElementById("tvWikiSearch");
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }
    });

    root.addEventListener("keydown", (e) => {
      if (e.target?.id === "tvInlineInp" && e.key === "Enter" && !e.isComposing) { e.preventDefault(); submitInlineSearch(); }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#tvSearchPop") && !e.target.closest("#tvInlineBox")) closeSearchPop();
      if (!e.target.closest("#tvMenuPop") && !e.target.closest("[data-tv-menu]")) closeMenuPopover();
      if (e.target.closest("[data-star-code]") && ST.mounted && getLM()?.ST?.activeTab === "p06") setTimeout(syncHeaderUI, 40);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (ST.openMenu) closeMenuPopover();
        else if (ST.fullscreen) { ST.fullscreen = false; syncHeaderUI(); setTimeout(() => TV.subMgr?.relayout(), 50); }
      } else if (e.altKey && (e.key === "r" || e.key === "R") && getLM()?.ST?.activeTab === "p06" && TV.mainChart) {
        e.preventDefault();
        const total = ST.tvBars.length;
        if (total) {
          const rng = total <= 125 ? { from: -1, to: total + Math.max(8, Math.round(total * 0.12)) } : { from: Math.max(-0.5, total - 125), to: total + 22 };
          TV.mainChart.timeScale().setVisibleLogicalRange(rng);
          TV.subMgr?.syncRange(rng);
          TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
          TV.subMgr?.resetPriceScales();
          showToast("Alt+R · 已自适应重置视图", 1400);
        }
      }
    });
  }

  // --- v25.0 Synced Sub-Timeframe Dual-Screen Engine ---
  const DUAL = { chart: null, candle: null, ma5: null, ma10: null, ro: null, bars: [], res: null };

  function applyDualTheme() {
    if (!DUAL.chart) return;
    const pal = getTvPalette();
    DUAL.chart.applyOptions({
      layout: { background: { color: pal.bg }, textColor: pal.text },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      rightPriceScale: { borderColor: pal.border },
      timeScale: { borderColor: pal.border }
    });
    drawDualOverlay();
  }

  function drawDualOverlay() {
    const cv = document.getElementById("tvDualOverlay");
    const mount = document.getElementById("tvDualMount");
    if (!cv || !mount || !DUAL.chart || !DUAL.candle || !DUAL.res || !DUAL.bars.length) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = mount.clientWidth, H = mount.clientHeight;
    if (W < 80 || H < 80) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const ts = DUAL.chart.timeScale();
    const vr = ts.getVisibleLogicalRange();
    if (!vr) return;
    const start = Math.max(0, Math.floor(vr.from) - 2);
    const end = Math.min(DUAL.bars.length - 1, Math.ceil(vr.to) + 2);
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => DUAL.candle.priceToCoordinate(p);
    const plotW = Math.max(80, W - 64);

    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, plotW, H - 24); ctx.clip();
    // Hubs
    for (const h of (DUAL.res.hubs || [])) {
      if (h.endRaw < start || h.startRaw > end) continue;
      const x1 = xOf(h.startRaw), x2 = xOf(h.endRaw), y1 = yOf(h.zg), y2 = yOf(h.zd);
      if ([x1, x2, y1, y2].some((v) => v == null)) continue;
      ctx.fillStyle = ST.lightCanvas ? "#95672d16" : "#dfbd831a";
      ctx.strokeStyle = ST.lightCanvas ? "#95672d" : "#dfbd83";
      ctx.lineWidth = 1.1;
      ctx.fillRect(x1, Math.min(y1, y2), Math.max(4, x2 - x1), Math.max(3, Math.abs(y2 - y1)));
      ctx.strokeRect(x1, Math.min(y1, y2), Math.max(4, x2 - x1), Math.max(3, Math.abs(y2 - y1)));
    }
    // Strokes
    ctx.lineWidth = 1.6;
    for (const s of (DUAL.res.strokes || [])) {
      if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
      const x1 = xOf(s.startRaw), y1 = yOf(s.startPrice), x2 = xOf(s.endRaw), y2 = yOf(s.endPrice);
      if ([x1, y1, x2, y2].some((v) => v == null)) continue;
      ctx.strokeStyle = ST.lightCanvas ? "#426b97" : "#7da7cf";
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    // Major signals
    ctx.font = "800 9px Inter, sans-serif";
    ctx.textAlign = "center";
    for (const sig of (DUAL.res.signals || [])) {
      if (sig.rawIdx < start || sig.rawIdx > end) continue;
      const x = xOf(sig.rawIdx), y = yOf(sig.price);
      if (x == null || y == null) continue;
      const isBuy = sig.side === "buy";
      ctx.fillStyle = isBuy ? "#10B981" : "#EF4444";
      const pw = Math.max(26, ctx.measureText(sig.label).width + 8);
      const py = isBuy ? Math.min(H - 42, y + 8) : Math.max(6, y - 22);
      ctx.fillRect(x - pw / 2, py, pw, 14);
      ctx.fillStyle = "#FFF";
      ctx.fillText(sig.label, x, py + 10.5);
    }
    ctx.restore();
  }

  let dualSeq = 0;
  function clearDual() {
    ++dualSeq;
    DUAL.bars = [];
    DUAL.res = null;
    for (const series of [DUAL.candle, DUAL.ma5, DUAL.ma10]) series?.setData([]);
    const cv = document.getElementById("tvDualOverlay");
    if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
    const title = document.getElementById("tvDualTitle");
    if (title) title.textContent = "暂无联动数据";
  }

  async function refreshDualPane() {
    const mount = document.getElementById("tvDualMount");
    const title = document.getElementById("tvDualTitle");
    if (!mount || !LWC()) return;
    const tf = ST.dualTf || "m60";
    const cutoff = boundary();
    if (cutoff || DUAL.sym !== ST.sym || DUAL.tf !== tf) clearDual();
    const seq = ++dualSeq;
    DUAL.sym = ST.sym;
    DUAL.tf = tf;
    const tfLbl = (TF_LIST.find((x) => x.id === tf) || {}).label || tf;
    if (title) title.textContent = `${ST.name} · 次级别联动 (${tfLbl})`;
    document.querySelectorAll("#tvDualPane [data-tv-dualtf]").forEach((b) => b.classList.toggle("active", b.dataset.tvDualtf === tf));

    if (!DUAL.chart) {
      const lwc = LWC(), pal = getTvPalette();
      DUAL.chart = lwc.createChart(mount, {
        width: Math.max(260, mount.clientWidth || 380),
        height: Math.max(240, mount.clientHeight || 520),
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 11.5 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 58, scaleMargins: { top: 0.12, bottom: 0.12 } },
        timeScale: { borderColor: pal.border, rightOffset: 10, barSpacing: 7, minBarSpacing: 0.5, timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: true, pressedMouseMove: true },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true }
      });
      DUAL.candle = DUAL.chart.addCandlestickSeries({ upColor: "#F23645", downColor: "#089981", borderVisible: false, wickUpColor: "#F23645", wickDownColor: "#089981" });
      DUAL.ma5 = DUAL.chart.addLineSeries({ color: "#F59E0B", lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false });
      DUAL.ma10 = DUAL.chart.addLineSeries({ color: "#38BDF8", lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
      DUAL.chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(drawDualOverlay));
      TVC()?.bindDblClickAutoScale?.(mount, DUAL.chart, drawDualOverlay);
      DUAL.ro = new ResizeObserver(() => {
        if (mount.clientWidth > 60 && mount.clientHeight > 60) {
          DUAL.chart.applyOptions({ width: mount.clientWidth, height: mount.clientHeight });
          requestAnimationFrame(drawDualOverlay);
        }
      });
      DUAL.ro.observe(mount);
    }

    const data = await fetchKlines(ST.sym, tf, false);
    if (seq !== dualSeq || !ST.dualMode || cutoff !== boundary()) return;
    const bars = barsUntil(data.bars, tf, cutoff);
    if (!bars.length) {
      clearDual();
      if (title) title.textContent = tfLbl + (cutoff ? " · 该时点暂无数据" : " · 暂无数据");
      return;
    }
    const isMin = tf.startsWith("m");
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(bars, isMin) : bars;
    const precision = pricePrecision();
    DUAL.candle.applyOptions({priceFormat: { type: "price", precision, minMove: 1 / (10 ** precision) }});
    DUAL.bars = tvBars;
    DUAL.res = window.LongMaiChanEngine?.analyze(tvBars, { biMode: ST.biMode, allowGapBi: !!ST.layers.allowGapBi, code: ST.code, isIdx: ST.isIdx, tf }) || null;
    DUAL.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
    if (DUAL.res?.ind) {
      pushLineData(DUAL.ma5, tvBars, DUAL.res.ind.ma5);
      pushLineData(DUAL.ma10, tvBars, DUAL.res.ind.ma10);
    }
    const total = tvBars.length;
    DUAL.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, total - Math.min(total, 110)), to: total + 10 });
    TVC()?.resetPriceScale?.(DUAL.chart, drawDualOverlay);
    if (title && DUAL.res?.diag) {
      title.textContent = `${ST.name} · ${tfLbl} · ${barTime(tvBars.at(-1), false, tf).slice(5)}`;
      title.title = `${total}K · ${DUAL.res.diag.regime}`;
    }
  }

  function openStockInChan(code, name = "", isIdx = false, reviewYmd = "") {
    getLM()?.switchTab?.("p06");
    bindRootOnce();
    ST.mounted = true;
    loadStock(code, name, isIdx, reviewYmd ? "day" : null, false, reviewYmd);
  }

  function onTabActivated(tabId) {
    if (tabId !== "p06") return;
    bindRootOnce();
    mountShellOnce();
    const lm = getLM()?.ST;
    const date = lm?.followLatest === false ? (lm.selectedYmd || "") : "";
    // A journal entry may have a different date from the overview. Switching
    // tabs alone must not move its boundary or reset an active playhead.
    const changedDay = workspaceDay !== date;
    workspaceDay = date;
    if (!ST.mounted) {
      ST.mounted = true;
      loadStock("000001", "上证指数", true, "day", false, date);
    } else if (changedDay && date !== ST.reviewYmd && !ST.loading && !ST.studyAt) {
      loadStock(ST.code, ST.name, ST.isIdx, ST.tf, false, date);
    } else {
      if (!ST.loading) window.LongMaiWorkspace?.recordInstrument("p06", ST.code, ST.tf, ST.isIdx);
      syncHeaderUI();
      TV.subMgr?.relayout();
      TVC()?.resetPriceScale?.(TV.mainChart, () => scheduleOverlayDraw());
      TV.subMgr?.resetPriceScales();
      scheduleOverlayDraw();
    }
  }

  window.LongMaiChanStudio = {
    onTabActivated,
    openStockInChan,
    loadStock,
    fetchKlines,
    boundary,
    barsUntil,
    barTime,
    codeToSym,
    DEFAULT_INDICES,
    TF_LIST,
    state: ST
  };
})();
