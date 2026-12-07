/* ==========================================================================
   LongMai v23.0 · Official TradingView LightweightCharts Chan Theory Studio
   --------------------------------------------------------------------------
   Core Architecture:
     - Official TradingView LightweightCharts v4.2.3 (Hardware-Accelerated Canvas)
     - 2-Pane 1:1 Synchronized Layout: Main Price+Volume Pane + MACD(12,26,9) Pane
     - Native TradingView Kinetic Wheel-Zoom, Momentum Drag-Pan, Draggable Price/Time Axes
     - Zero-DOM 2x DPR Synchronized Chan Theory Overlay (60-120fps):
       包含K / 顶底分型 / 笔(新·老·灵敏) / 线段 / 中枢(ZG·ZD·GG·DD) / 趋势线 /
       中枢趋势箭头 / 拐点价位与波段% / 一二三类买卖点 / 风险与机会战术标注 / 手动画线
     - Default to 上证指数 (sh000001) + Direct Inline Search + 1m-Week Multi-Source Feed
   ========================================================================== */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts;
  const TVC = () => window.LongMaiTVCore;

  const TF_LIST = [
    { id: "m1",   label: "1分" },
    { id: "m5",   label: "5分" },
    { id: "m15",  label: "15分" },
    { id: "m30",  label: "30分" },
    { id: "m60",  label: "60分" },
    { id: "day",  label: "日线" },
    { id: "week", label: "周线" }
  ];

  const DEFAULT_INDICES = [
    { code: "000001", sym: "sh000001", name: "上证指数", short: "上证",   isIdx: true },
    { code: "399001", sym: "sz399001", name: "深证成指", short: "深成",   isIdx: true },
    { code: "399006", sym: "sz399006", name: "创业板指", short: "创业",   isIdx: true },
    { code: "000688", sym: "sh000688", name: "科创50",   short: "科创50", isIdx: true }
  ];

  const LAYERS_META = [
    { id: "fractals", label: "分型",      col: "#F23645" },
    { id: "strokes",  label: "笔",        col: "#F59E0B" },
    { id: "segments", label: "线段",      col: "#C084FC" },
    { id: "hubs",     label: "中枢",      col: "#38BDF8" },
    { id: "signals",  label: "买卖点",    col: "#10B981" },
    { id: "callouts", label: "风险/机会", col: "#F97316" },
    { id: "trends",   label: "趋势/价位", col: "#2DD4BF" },
    { id: "ma",       label: "均线",      col: "#EC4899" },
    { id: "merged",   label: "包含K",     col: "#818CF8" }
  ];

  const ST = {
    mounted: false,
    shellBuilt: false,
    sym: "sh000001",
    code: "000001",
    name: "上证指数",
    isIdx: true,
    tf: "day",
    biMode: "new",       // "new" | "old" | "loose"
    lightCanvas: false,  // Iconic TradingView Obsidian (#131722)
    dockOpen: true,
    dockTab: "diag",     // "diag" | "stocks"
    fullscreen: false,
    tool: "pan",         // "pan" | "trendline" | "hline" | "box" | "measure"
    layers: {
      fractals: true,
      strokes: true,
      segments: true,
      hubs: true,
      signals: true,
      callouts: true,
      trends: true,
      ma: true,
      merged: false
    },
    cache: new Map(),    // `${sym}_${tf}` -> { bars, qt }
    result: null,        // LongMaiChanEngine.analyze() output
    tvBars: [],          // bars with _tvTime
    qt: null,
    hoverIdx: -1,
    drawingsMap: new Map(),
    draft: null,
    loading: false,
    rafId: 0
  };

  // Persistent Official TradingView LightweightCharts instances
  const TV = {
    mainChart: null,
    macdChart: null,
    candleSeries: null,
    volSeries: null,
    maSeries: {},
    macdHist: null,
    difSeries: null,
    deaSeries: null,
    hubLines: [],
    ro: null
  };

  const getLM = () => window.LM;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function fmtPx(p) {
    if (!Number.isFinite(p)) return "--";
    return Math.abs(p) >= 1000 ? p.toFixed(1) : p.toFixed(2);
  }

  function codeToSym(code, isIdx = false) {
    const c = String(code || "").replace(/\D/g, "").slice(-6);
    if (isIdx) {
      if (c === "000001" || c === "000688" || c === "000300" || c === "000852") return "sh" + c;
      return "sz" + c;
    }
    return (/^[659]/.test(c) ? "sh" : "sz") + c;
  }

  function fmtTimeAxis(t, tf) {
    const s = String(t || "");
    if (tf === "day" || tf === "week") return s.slice(2);
    if (s.length >= 12) return `${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
    return s;
  }

  function getDrawings() {
    const key = `${ST.sym}_${ST.tf}`;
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

  // -------------------------------------------------------------------------
  // 1. Multi-Source Zero-CORS K-Line Fetcher (Tencent + Eastmoney Fallback)
  // -------------------------------------------------------------------------
  async function fetchJsonTimeout(url, ms = 7500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
  }

  async function fetchFromEastmoney(sym, tf, count) {
    const secid = (sym.startsWith("sh") ? "1." : "0.") + sym.slice(2);
    const kltMap = { m1: 1, m5: 5, m15: 15, m30: 30, m60: 60, day: 101, week: 102 };
    const klt = kltMap[tf] || 101;
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58&klt=${klt}&fqt=1&end=20500101&lmt=${count}`;
    const d = await fetchJsonTimeout(url, 8000);
    const klines = d?.data?.klines;
    if (!Array.isArray(klines) || !klines.length) throw new Error("em empty");
    const isMin = tf.startsWith("m");
    const bars = klines.map((line) => {
      const p = String(line).split(",");
      const rawT = p[0] || "";
      const normT = isMin ? rawT.replace(/[- :]/g, "").slice(0, 12) : rawT.slice(0, 10);
      return {
        t: normT,
        o: parseFloat(p[1]),
        c: parseFloat(p[2]),
        h: parseFloat(p[3]),
        l: parseFloat(p[4]),
        v: parseFloat(p[5]) || 0
      };
    }).filter((b) => Number.isFinite(b.o) && Number.isFinite(b.c) && Number.isFinite(b.h) && Number.isFinite(b.l) && b.h > 0);

    const last = bars[bars.length - 1];
    const prev = bars.length > 1 ? bars[bars.length - 2].c : (parseFloat(d?.data?.preKPrice) || last?.o || 0);
    const px = last?.c || 0;
    const pct = prev > 0 ? +(((px / prev) - 1) * 100).toFixed(2) : 0;
    const qt = { name: (d?.data?.name || "").trim(), px, prev, pct };
    return { bars, qt };
  }

  async function fetchKlines(sym, tf, force = false) {
    const key = `${sym}_${tf}`;
    if (!force && ST.cache.has(key)) return ST.cache.get(key);

    const isMin = tf.startsWith("m");
    const count = tf === "week" ? 200 : 320;
    const qqUrls = isMin
      ? [`https://ifzq.gtimg.cn/appstock/app/kline/mkline?param=${sym},${tf},,${count}`]
      : [
          `https://ifzq.gtimg.cn/appstock/app/fqkline/get?param=${sym},${tf},,,${count},qfq`,
          `https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=${sym},${tf},,,${count},qfq`
        ];

    for (const url of qqUrls) {
      try {
        const d = await fetchJsonTimeout(url, 7000);
        const sub = d?.data?.[sym];
        if (!sub) continue;
        const raw = sub[`qfq${tf}`] || sub[tf] || sub.qfqday || sub.day || [];
        const bars = raw
          .map((row) => ({
            t: String(row[0] || ""),
            o: parseFloat(row[1]),
            c: parseFloat(row[2]),
            h: parseFloat(row[3]),
            l: parseFloat(row[4]),
            v: parseFloat(row[5]) || 0
          }))
          .filter((b) => Number.isFinite(b.o) && Number.isFinite(b.c) && Number.isFinite(b.h) && Number.isFinite(b.l) && b.h > 0);
        if (!bars.length) continue;

        let qt = null;
        const qtArr = sub.qt?.[sym];
        if (Array.isArray(qtArr) && qtArr.length > 32) {
          const px = parseFloat(qtArr[3]) || 0;
          const prev = parseFloat(qtArr[4]) || 0;
          const pct = Number.isFinite(parseFloat(qtArr[32]))
            ? parseFloat(qtArr[32])
            : (prev > 0 ? +(((px / prev) - 1) * 100).toFixed(2) : 0);
          qt = { name: (qtArr[1] || "").trim(), px, prev, pct };
        }

        const payload = { bars, qt };
        ST.cache.set(key, payload);
        return payload;
      } catch (err) {
        console.warn("[ChanStudio] Tencent K-line attempt failed, trying fallback:", err?.message || err);
      }
    }

    try {
      const payload = await fetchFromEastmoney(sym, tf, count);
      if (payload.bars.length) {
        ST.cache.set(key, payload);
        return payload;
      }
    } catch (err) {
      console.warn("[ChanStudio] Eastmoney fallback failed:", err?.message || err);
    }

    return { bars: [], qt: null };
  }

  // -------------------------------------------------------------------------
  // 2. Official TradingView LightweightCharts Persistent Dual-Pane Engine
  // -------------------------------------------------------------------------
  function getTvPalette() {
    const isLight = ST.lightCanvas;
    return isLight
      ? {
          bg: "#FFFFFF",
          text: "#64748B",
          grid: "rgba(15, 23, 42, 0.06)",
          border: "#E2E8F0",
          cross: "rgba(15, 23, 42, 0.40)",
          labelBg: "#1E293B"
        }
      : {
          bg: "#131722",
          text: "#868D9E",
          grid: "rgba(42, 46, 57, 0.72)",
          border: "#2A2E39",
          cross: "rgba(209, 212, 220, 0.45)",
          labelBg: "#363A45"
        };
  }

  function initTradingViewCharts() {
    const lwc = LWC();
    const mainMount = document.getElementById("tvMainMount");
    const macdMount = document.getElementById("tvMacdMount");
    const stage = document.getElementById("tvChanStage");
    if (!lwc || !mainMount || !macdMount || !stage) return;

    if (TV.mainChart) return; // Already mounted!

    const pal = getTvPalette();
    const W = Math.max(320, mainMount.clientWidth || stage.clientWidth || 800);
    const H1 = Math.max(240, mainMount.clientHeight || 420);
    const H2 = Math.max(100, macdMount.clientHeight || 145);

    const baseOpts = {
      layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10.5 },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      crosshair: {
        mode: lwc.CrosshairMode.Normal,
        vertLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg },
        horzLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg }
      },
      rightPriceScale: { borderColor: pal.border, minimumWidth: 66 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    };

    const mainChart = lwc.createChart(mainMount, {
      ...baseOpts,
      width: W,
      height: H1,
      rightPriceScale: { ...baseOpts.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.18 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 8, barSpacing: 8, minBarSpacing: 2.5 }
    });

    const macdChart = lwc.createChart(macdMount, {
      ...baseOpts,
      width: W,
      height: H2,
      rightPriceScale: { ...baseOpts.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.10 } },
      timeScale: { borderColor: pal.border, visible: true, rightOffset: 8, barSpacing: 8, minBarSpacing: 2.5, timeVisible: true, secondsVisible: false }
    });

    const candleSeries = mainChart.addCandlestickSeries({
      upColor: "#F23645",
      downColor: "#089981",
      borderVisible: false,
      wickUpColor: "#F23645",
      wickDownColor: "#089981"
    });

    const volSeries = mainChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      priceLineVisible: false,
      lastValueVisible: false
    });
    mainChart.priceScale("").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

    const maColors = { ma5: "#F59E0B", ma10: "#38BDF8", ma20: "#A855F7", ma60: "#EC4899" };
    const maSeries = {};
    for (const [k, col] of Object.entries(maColors)) {
      maSeries[k] = mainChart.addLineSeries({
        color: col,
        lineWidth: 1.25,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false
      });
    }

    const macdHist = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
    const difSeries = macdChart.addLineSeries({ color: "#F59E0B", lineWidth: 1.35, priceLineVisible: false, lastValueVisible: false });
    const deaSeries = macdChart.addLineSeries({ color: "#38BDF8", lineWidth: 1.35, priceLineVisible: false, lastValueVisible: false });
    difSeries.createPriceLine({ price: 0, color: "rgba(148,163,184,0.35)", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: false, title: "" });

    // 1:1 Bidirectional Time-Scale Lock + 60fps Chan Overlay Redraw
    if (TVC()?.linkTimeScales) {
      TVC().linkTimeScales(mainChart, macdChart, () => scheduleOverlayDraw());
    } else {
      mainChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (r) try { macdChart.timeScale().setVisibleLogicalRange(r); } catch {}
        scheduleOverlayDraw();
      });
    }

    // 1:1 Crosshair Sync + Live HUD & MACD Readout
    const onCross = (src, dst, dstSer, isMain) => (param) => {
      const bars = ST.tvBars;
      if (!bars.length) return;
      if (!param || param.logical == null || !param.point || param.point.x < 0) {
        ST.hoverIdx = -1;
        try { dst.clearCrosshairPosition(); } catch {}
        updateHud(bars.length - 1);
        updateMacdHud(bars.length - 1);
        return;
      }
      const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
      ST.hoverIdx = idx;
      const b = bars[idx];
      try {
        const val = isMain ? (ST.result?.ind?.dif?.[idx] ?? 0) : b.c;
        dst.setCrosshairPosition(val, b._tvTime, dstSer);
      } catch {}
      updateHud(idx);
      updateMacdHud(idx);
    };
    mainChart.subscribeCrosshairMove(onCross(mainChart, macdChart, difSeries, true));
    macdChart.subscribeCrosshairMove(onCross(macdChart, mainChart, candleSeries, false));

    // Responsive ResizeObserver
    const ro = new ResizeObserver(() => {
      const mw = mainMount.clientWidth;
      const mh = mainMount.clientHeight;
      const dh = macdMount.clientHeight;
      if (mw > 60 && mh > 80) {
        mainChart.applyOptions({ width: mw, height: mh });
        macdChart.applyOptions({ width: mw, height: Math.max(80, dh) });
        scheduleOverlayDraw();
      }
    });
    ro.observe(stage);

    TV.mainChart = mainChart;
    TV.macdChart = macdChart;
    TV.candleSeries = candleSeries;
    TV.volSeries = volSeries;
    TV.maSeries = maSeries;
    TV.macdHist = macdHist;
    TV.difSeries = difSeries;
    TV.deaSeries = deaSeries;
    TV.ro = ro;

    bindOverlayDrawingEvents();
  }

  function applyChartTheme() {
    if (!TV.mainChart || !TV.macdChart) return;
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
    TV.macdChart.applyOptions(opts);
    scheduleOverlayDraw();
  }

  function runAnalysis(keepView = false) {
    const cached = ST.cache.get(`${ST.sym}_${ST.tf}`);
    const rawBars = cached?.bars || [];
    if (!rawBars.length || !window.LongMaiChanEngine) {
      ST.result = null;
      ST.tvBars = [];
      return;
    }

    const isMin = ST.tf.startsWith("m");
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(rawBars, isMin) : rawBars;
    ST.tvBars = tvBars;
    ST.result = window.LongMaiChanEngine.analyze(tvBars, { biMode: ST.biMode });

    initTradingViewCharts();
    if (TV.mainChart && TV.candleSeries) {
      TV.macdChart.applyOptions({
        timeScale: { timeVisible: isMin, secondsVisible: false }
      });

      TV.candleSeries.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      TV.volSeries.setData(tvBars.map((b) => ({
        time: b._tvTime,
        value: b.v || 0,
        color: b.c >= b.o ? "rgba(242, 54, 69, 0.45)" : "rgba(8, 153, 129, 0.45)"
      })));

      const ind = ST.result.ind;
      for (const k of ["ma5", "ma10", "ma20", "ma60"]) {
        const pts = [];
        for (let i = 0; i < tvBars.length; i++) {
          if (ind[k][i] != null && Number.isFinite(ind[k][i])) pts.push({ time: tvBars[i]._tvTime, value: ind[k][i] });
        }
        TV.maSeries[k].setData(pts);
        TV.maSeries[k].applyOptions({ visible: !!ST.layers.ma });
      }

      TV.macdHist.setData(tvBars.map((b, i) => ({
        time: b._tvTime,
        value: ind.hist[i] || 0,
        color: (ind.hist[i] || 0) >= 0 ? "rgba(242, 54, 69, 0.78)" : "rgba(8, 153, 129, 0.78)"
      })));
      TV.difSeries.setData(tvBars.map((b, i) => ({ time: b._tvTime, value: ind.dif[i] || 0 })));
      TV.deaSeries.setData(tvBars.map((b, i) => ({ time: b._tvTime, value: ind.dea[i] || 0 })));

      syncHubPriceLines();

      if (!keepView) {
        const total = tvBars.length;
        const win = Math.min(total, ST.tf === "week" ? 105 : 115);
        const range = { from: Math.max(-0.5, total - win), to: total + 6 };
        TV.mainChart.timeScale().setVisibleLogicalRange(range);
        TV.macdChart.timeScale().setVisibleLogicalRange(range);
      }
    }

    updateHud(tvBars.length - 1);
    updateMacdHud(tvBars.length - 1);
    updateSidebarSub();
    renderDock();
    scheduleOverlayDraw();
  }

  function syncHubPriceLines() {
    if (!TV.candleSeries || !LWC()) return;
    TV.hubLines.forEach((pl) => { try { TV.candleSeries.removePriceLine(pl); } catch {} });
    TV.hubLines = [];
    const hub = ST.result?.diag?.lastHub;
    if (!hub || (!ST.layers.hubs && !ST.layers.trends)) return;
    const lwc = LWC();
    TV.hubLines.push(TV.candleSeries.createPriceLine({
      price: hub.zg,
      color: "#F59E0B",
      lineWidth: 1,
      lineStyle: lwc.LineStyle.Dashed,
      axisLabelVisible: true,
      title: "ZG压力"
    }));
    TV.hubLines.push(TV.candleSeries.createPriceLine({
      price: hub.zd,
      color: "#38BDF8",
      lineWidth: 1,
      lineStyle: lwc.LineStyle.Dashed,
      axisLabelVisible: true,
      title: "ZD支撑"
    }));
  }

  function updateSidebarSub() {
    const sub = document.getElementById("tabSub06");
    if (!sub) return;
    if (ST.result?.diag) {
      const c = ST.result.diag.counts;
      sub.textContent = `${ST.name} · ${c.hubs}中枢/${c.signals}买卖点`;
    } else {
      sub.textContent = "TradingView · 笔/段/中枢/买卖点";
    }
  }

  // -------------------------------------------------------------------------
  // 3. Synchronized 2x DPR Chan Theory Canvas Overlay (60-120fps on top of TV)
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

    const W = mainMount.clientWidth;
    const H = mainMount.clientHeight;
    if (W < 80 || H < 80) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const R = ST.result;
    const bars = ST.tvBars;
    if (!R || !bars.length) return;

    const ts = TV.mainChart.timeScale();
    const range = ts.getVisibleLogicalRange();
    if (!range) return;

    const rightAxisW = 66;
    const padLeft = 2;
    const plotW = Math.max(100, W - rightAxisW - padLeft);
    const priceTop = 44;
    const priceBot = H - 6;

    const start = Math.max(0, Math.floor(range.from) - 2);
    const end = Math.min(bars.length - 1, Math.ceil(range.to) + 2);
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => TV.candleSeries.priceToCoordinate(p);

    const isLight = ST.lightCanvas;
    const C = {
      up: "#F23645",
      dn: "#089981",
      biUp: isLight ? "#D97706" : "#F59E0B",
      biDn: isLight ? "#0284C7" : "#38BDF8",
      segUp: isLight ? "#9333EA" : "#C084FC",
      segDn: isLight ? "#0D9488" : "#2DD4BF",
      hubUpFill: isLight ? "rgba(245, 158, 11, 0.13)" : "rgba(245, 158, 11, 0.14)",
      hubUpStroke: isLight ? "rgba(217, 119, 6, 0.72)" : "rgba(251, 191, 36, 0.78)",
      hubDnFill: isLight ? "rgba(14, 165, 233, 0.12)" : "rgba(56, 189, 248, 0.13)",
      hubDnStroke: isLight ? "rgba(2, 132, 199, 0.72)" : "rgba(56, 189, 248, 0.78)",
      drawBlue: "#2962FF"
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, 0, plotW, H);
    ctx.clip();

    // Estimate candle slot width for merged boxes
    const xA = xOf(Math.max(0, start)), xB = xOf(Math.min(bars.length - 1, start + 1));
    const stepX = (xA != null && xB != null && xB > xA) ? (xB - xA) : 8;
    const candleW = Math.max(2, Math.min(18, stepX * 0.68));

    // --- A. Optional Merged K-Line Inclusion Boxes (包含处理透视) ---
    if (ST.layers.merged) {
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

    // --- B. ZhongShu Shaded Boxes (中枢 ZG/ZD + GG/DD) ---
    if (ST.layers.hubs) {
      for (const hub of R.hubs) {
        if (hub.endRaw < start - 2 || hub.startRaw > end + 2) continue;
        const rx1 = xOf(hub.startRaw), rx2 = xOf(hub.endRaw);
        const yZg = yOf(hub.zg), yZd = yOf(hub.zd);
        if (rx1 == null || rx2 == null || yZg == null || yZd == null) continue;
        const x1 = Math.max(padLeft, rx1);
        const x2 = Math.min(padLeft + plotW, rx2);
        const boxH = Math.max(4, yZd - yZg);
        const isUp = hub.dir >= 0;

        ctx.fillStyle = isUp ? C.hubUpFill : C.hubDnFill;
        ctx.fillRect(x1, yZg, Math.max(8, x2 - x1), boxH);
        ctx.strokeStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x1, yZg, Math.max(8, x2 - x1), boxH);

        ctx.font = "800 10px Inter, sans-serif";
        ctx.fillStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.textAlign = "left";
        const hubLbl = `中枢${hub.id} · ${hub.strokeCount}笔${hub.upgraded ? "★升级" : ""} [${fmtPx(hub.zd)}–${fmtPx(hub.zg)}]`;
        ctx.fillText(hubLbl, x1 + 5, yZg + 12);
      }
    }

    // --- C. Top/Bottom Fractals (顶底分型) ---
    if (ST.layers.fractals) {
      for (const fx of R.fractals) {
        if (fx.rawIdx < start || fx.rawIdx > end) continue;
        const x = xOf(fx.rawIdx), y = yOf(fx.price);
        if (x == null || y == null) continue;
        ctx.fillStyle = fx.type === "top"
          ? (fx.strong ? "#FF4D5A" : "rgba(242, 54, 69, 0.55)")
          : (fx.strong ? "#10B981" : "rgba(16, 185, 129, 0.55)");
        ctx.beginPath();
        if (fx.type === "top") {
          ctx.moveTo(x, y - 5);
          ctx.lineTo(x - 3.5, y - 10);
          ctx.lineTo(x + 3.5, y - 10);
        } else {
          ctx.moveTo(x, y + 5);
          ctx.lineTo(x - 3.5, y + 10);
          ctx.lineTo(x + 3.5, y + 10);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // --- D. Chan Strokes / Bi (笔 + 未完成虚线笔) ---
    if (ST.layers.strokes) {
      ctx.lineWidth = 1.9;
      for (const s of R.strokes) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const x1 = xOf(s.startRaw), y1 = yOf(s.startPrice), x2 = xOf(s.endRaw), y2 = yOf(s.endPrice);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        ctx.strokeStyle = s.dir === 1 ? C.biUp : C.biDn;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      if (R.pendingStroke) {
        const ps = R.pendingStroke;
        const x1 = xOf(ps.startRaw), y1 = yOf(ps.startPrice), x2 = xOf(ps.endRaw), y2 = yOf(ps.endPrice);
        if (x1 != null && y1 != null && x2 != null && y2 != null) {
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = ps.dir === 1 ? C.biUp : C.biDn;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // --- E. Chan Segments / XianDuan (线段) ---
    if (ST.layers.segments) {
      for (const seg of R.segments) {
        if (seg.endRaw < start - 1 || seg.startRaw > end + 1) continue;
        const x1 = xOf(seg.startRaw), y1 = yOf(seg.startPrice), x2 = xOf(seg.endRaw), y2 = yOf(seg.endPrice);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        ctx.save();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = seg.dir === 1 ? C.segUp : C.segDn;
        if (!seg.confirmed) ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- F. Automatic Trendlines & Hub-to-Hub Trend Vectors (趋势通道与中枢趋势) ---
    if (ST.layers.trends) {
      for (const tl of (R.trendLines || [])) {
        if (tl.i2 < start - 4 || tl.i1 > end + 4) continue;
        const slope = (tl.p2 - tl.p1) / Math.max(1, tl.i2 - tl.i1);
        const extIdx = Math.min(bars.length - 1, Math.max(tl.i2, tl.i2 + 18));
        const extPrice = tl.p2 + slope * (extIdx - tl.i2);
        const x1 = xOf(tl.i1), y1 = yOf(tl.p1), x2 = xOf(extIdx), y2 = yOf(extPrice);
        const ax2 = xOf(tl.i2), ay2 = yOf(tl.p2);
        if (x1 == null || y1 == null || x2 == null || y2 == null || ax2 == null || ay2 == null) continue;

        const isRes = tl.kind.endsWith("res");
        const col = isRes
          ? (isLight ? "rgba(220, 38, 38, 0.72)" : "rgba(248, 113, 113, 0.78)")
          : (isLight ? "rgba(5, 150, 105, 0.72)" : "rgba(52, 211, 153, 0.78)");

        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.45;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        const midX = (x1 + ax2) / 2, midY = (y1 + ay2) / 2;
        if (midX >= padLeft + 44 && midX <= padLeft + plotW - 44 && midY >= priceTop + 14 && midY <= priceBot - 14) {
          const lbl = `${isRes ? "↘ " : "↗ "}${tl.label}`;
          ctx.font = "800 9.4px Inter, sans-serif";
          const tw = ctx.measureText(lbl).width + 10;
          const lx = Math.max(padLeft + 4, Math.min(padLeft + plotW - tw - 4, midX - tw / 2));
          const ly = isRes ? Math.max(priceTop + 4, midY - 19) : Math.min(priceBot - 18, midY + 5);
          ctx.fillStyle = isLight ? "rgba(255,255,255,0.90)" : "rgba(19,23,34,0.88)";
          ctx.strokeStyle = col;
          ctx.lineWidth = 1;
          roundRect(ctx, lx, ly, tw, 15, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.textAlign = "center";
          ctx.fillText(lbl, lx + tw / 2, ly + 10.8);
        }
        ctx.restore();
      }

      for (const ha of (R.hubArrows || [])) {
        if (ha.x2 < start - 2 || ha.x1 > end + 2) continue;
        const x1 = xOf(ha.x1), y1 = yOf(ha.y1), x2 = xOf(ha.x2), y2 = yOf(ha.y2);
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        const isUp = ha.type === "up" || ha.type === "up_mild";
        const isDn = ha.type === "down" || ha.type === "down_mild";
        const col = isUp ? "#F23645" : isDn ? "#10B981" : "#F59E0B";

        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 8 * Math.cos(ang - 0.45), y2 - 8 * Math.sin(ang - 0.45));
        ctx.lineTo(x2 - 8 * Math.cos(ang + 0.45), y2 - 8 * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();

        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        if (mx >= padLeft + 24 && mx <= padLeft + plotW - 24) {
          ctx.font = "900 10px Inter, sans-serif";
          const pw = ctx.measureText(ha.label).width + 12, ph = 17;
          const px = Math.max(padLeft + 4, Math.min(padLeft + plotW - pw - 4, mx - pw / 2));
          const py = Math.max(priceTop + 4, Math.min(priceBot - ph - 4, my - ph / 2));
          ctx.fillStyle = isLight ? "rgba(255,255,255,0.94)" : "rgba(19,23,34,0.92)";
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2;
          roundRect(ctx, px, py, pw, ph, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.textAlign = "center";
          ctx.fillText(ha.label, px + pw / 2, py + 12);
        }
        ctx.restore();
      }
    }

    // --- G. Anti-Overlap Buy/Sell Signals + Opportunity/Risk Callouts + Pivot Prices ---
    const placedBoxes = [];
    const occupiedBars = new Set();
    const overlapsBox = (x1, y1, w, h) => placedBoxes.some((b) =>
      x1 < b.x + b.w + 3 && x1 + w + 3 > b.x && y1 < b.y + b.h + 2 && y1 + h + 2 > b.y
    );
    const placePill = (centerX, idealY, pw, ph, preferBelow) => {
      const x = Math.max(padLeft + 2, Math.min(padLeft + plotW - pw - 2, centerX - pw / 2));
      let y = Math.max(priceTop + 2, Math.min(priceBot - ph - 2, idealY));
      const step = preferBelow ? (ph + 4) : -(ph + 4);
      for (let tries = 0; tries < 4; tries++) {
        if (!overlapsBox(x, y, pw, ph)) break;
        const nextY = y + step;
        if (nextY >= priceTop + 2 && nextY <= priceBot - ph - 2) y = nextY;
        else break;
      }
      placedBoxes.push({ x, y, w: pw, h: ph });
      return { x, y, cx: x + pw / 2 };
    };

    if (ST.layers.signals) {
      const sigColor = (code) => ({
        "1B": "#10B981", "2B": "#06B6D4", "L2B": "#0D9488", "3B": "#F59E0B",
        "1S": "#EF4444", "2S": "#F43F5E", "3S": "#EA580C"
      })[code] || "#2962FF";

      ctx.font = "900 10px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const sig of R.signals) {
        if (sig.rawIdx < start || sig.rawIdx > end) continue;
        const x = xOf(sig.rawIdx), y = yOf(sig.price);
        if (x == null || y == null) continue;
        occupiedBars.add(sig.rawIdx);
        const isBuy = sig.side === "buy";
        const col = sigColor(sig.code);
        const pw = Math.max(32, ctx.measureText(sig.label).width + 12), ph = 18;
        const pos = placePill(x, isBuy ? (y + 14) : (y - ph - 14), pw, ph, isBuy);

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, isBuy ? y + 4 : y - 4);
        ctx.lineTo(pos.cx, isBuy ? pos.y : pos.y + ph);
        ctx.stroke();

        ctx.fillStyle = col;
        roundRect(ctx, pos.x, pos.y, pw, ph, 5);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(sig.label, pos.cx, pos.y + 12.5);
      }
    }

    if (ST.layers.callouts && Array.isArray(R.callouts)) {
      ctx.font = "800 9.8px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const co of R.callouts) {
        if (co.rawIdx < start || co.rawIdx > end) continue;
        const x = xOf(co.rawIdx), y = yOf(co.price);
        if (x == null || y == null) continue;
        occupiedBars.add(co.rawIdx);
        const isOpp = co.kind === "opp";
        const isBelow = co.label.includes("ZD") || co.label.includes("支撑");
        const borderCol = isOpp ? "#10B981" : "#F97316";
        const bgCol = isOpp
          ? (isLight ? "rgba(16, 185, 129, 0.14)" : "rgba(6, 78, 59, 0.86)")
          : (isLight ? "rgba(249, 115, 22, 0.14)" : "rgba(124, 45, 18, 0.86)");
        const txtCol = isOpp ? (isLight ? "#047857" : "#6EE7B7") : (isLight ? "#C2410C" : "#FDBA74");
        const text = `${isOpp ? "⚡ " : "⚠ "}${co.label}`;
        const pw = ctx.measureText(text).width + 11, ph = 17;
        const pos = placePill(x, isBelow ? (y + 14) : (y - ph - 14), pw, ph, isBelow);

        ctx.save();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, isBelow ? y + 4 : y - 4);
        ctx.lineTo(pos.cx, isBelow ? pos.y : pos.y + ph);
        ctx.stroke();

        ctx.fillStyle = bgCol;
        roundRect(ctx, pos.x, pos.y, pw, ph, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = txtCol;
        ctx.fillText(text, pos.cx, pos.y + 11.8);
        ctx.restore();
      }
    }

    if (ST.layers.trends && ST.layers.strokes) {
      const minPctShow = ST.tf.startsWith("m") ? 0.9 : 2.2;
      const strokeAll = [...R.strokes, ...(R.pendingStroke ? [R.pendingStroke] : [])];
      const drawnPivotIdx = new Set();

      ctx.save();
      for (const s of strokeAll) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const sx1 = xOf(s.startRaw), sy1 = yOf(s.startPrice), sx2 = xOf(s.endRaw), sy2 = yOf(s.endPrice);
        if (sx1 != null && sy1 != null && sx2 != null && sy2 != null && Math.abs(s.pct || 0) >= minPctShow) {
          const midX = (sx1 + sx2) / 2, midY = (sy1 + sy2) / 2;
          if (Math.hypot(sx2 - sx1, sy2 - sy1) >= 46 && midX >= padLeft + 24 && midX <= padLeft + plotW - 24) {
            const pTxt = `${s.pct >= 0 ? "+" : ""}${s.pct.toFixed(1)}%`;
            ctx.font = "800 9.2px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(pTxt).width + 8, th = 14;
            const bx = midX - tw / 2, by = midY - th / 2;
            if (!overlapsBox(bx, by, tw, th)) {
              placedBoxes.push({ x: bx, y: by, w: tw, h: th });
              ctx.fillStyle = isLight ? "rgba(255,255,255,0.88)" : "rgba(19,23,34,0.82)";
              ctx.strokeStyle = s.dir === 1 ? "rgba(245, 158, 11, 0.5)" : "rgba(56, 189, 248, 0.5)";
              ctx.lineWidth = 0.9;
              roundRect(ctx, bx, by, tw, th, 3.5);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = s.dir === 1 ? (isLight ? "#B45309" : "#FCD34D") : (isLight ? "#0369A1" : "#7DD3FC");
              ctx.textAlign = "center";
              ctx.fillText(pTxt, midX, by + 10.2);
            }
          }
        }

        const ends = [
          { idx: s.startRaw, price: s.startPrice, isTop: s.dir === -1 },
          { idx: s.endRaw,   price: s.endPrice,   isTop: s.dir === 1 }
        ];
        for (const pt of ends) {
          if (pt.idx < start || pt.idx > end || drawnPivotIdx.has(pt.idx)) continue;
          const px = xOf(pt.idx), py = yOf(pt.price);
          if (px == null || py == null) continue;
          drawnPivotIdx.add(pt.idx);
          const pLbl = fmtPx(pt.price);
          ctx.font = "700 9.4px 'JetBrains Mono', monospace";
          const tw = ctx.measureText(pLbl).width + 6, th = 13;
          const offset = occupiedBars.has(pt.idx) ? 2 : 12;
          const bx = Math.max(padLeft + 2, Math.min(padLeft + plotW - tw - 2, px - tw / 2));
          const by = pt.isTop ? Math.max(priceTop + 2, py - offset - th) : Math.min(priceBot - th - 2, py + offset);
          if (!overlapsBox(bx, by, tw, th)) {
            placedBoxes.push({ x: bx, y: by, w: tw, h: th });
            ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.72)" : "rgba(226, 232, 240, 0.85)";
            ctx.textAlign = "center";
            ctx.fillText(pLbl, bx + tw / 2, by + 10);
          }
        }
      }
      ctx.restore();
    }

    // --- H. User Manual Drawings (Trendlines, HLines, Boxes, Measure Ruler) ---
    const allDrawings = [...getDrawings(), ...(ST.draft ? [ST.draft] : [])];
    for (const dr of allDrawings) {
      ctx.save();
      if (dr.type === "hline") {
        const y = yOf(dr.p1);
        if (y != null) {
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(padLeft, y);
          ctx.lineTo(padLeft + plotW, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#F59E0B";
          ctx.font = "800 10px 'JetBrains Mono', monospace";
          ctx.textAlign = "left";
          ctx.fillText(`水平线 ${fmtPx(dr.p1)}`, padLeft + 8, y - 4);
        }
      } else {
        const x1 = xOf(dr.i1), y1 = yOf(dr.p1), x2 = xOf(dr.i2), y2 = yOf(dr.p2);
        if (x1 != null && y1 != null && x2 != null && y2 != null) {
          if (dr.type === "trendline") {
            ctx.strokeStyle = C.drawBlue;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.fillStyle = "#FFFFFF";
            for (const [px, py] of [[x1, y1], [x2, y2]]) {
              ctx.beginPath();
              ctx.arc(px, py, 3.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          } else if (dr.type === "box") {
            ctx.fillStyle = "rgba(41, 98, 255, 0.16)";
            ctx.strokeStyle = "#2962FF";
            ctx.lineWidth = 1.5;
            ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
            ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
          } else if (dr.type === "measure") {
            const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
            const diff = dr.p2 - dr.p1, pct = (diff / Math.max(0.0001, dr.p1)) * 100;
            const bCnt = Math.abs(dr.i2 - dr.i1), up = diff >= 0;
            ctx.fillStyle = up ? "rgba(242, 54, 69, 0.18)" : "rgba(8, 153, 129, 0.18)";
            ctx.strokeStyle = up ? C.up : C.dn;
            ctx.lineWidth = 1.4;
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeRect(rx, ry, rw, rh);
            const lbl = `${up ? "+" : ""}${pct.toFixed(2)}% (${up ? "+" : ""}${diff.toFixed(2)}) · ${bCnt}根K线`;
            ctx.font = "800 10.5px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(lbl).width + 14;
            const tx = Math.max(padLeft + 4, Math.min(padLeft + plotW - tw - 4, (x1 + x2) / 2 - tw / 2));
            const ty = Math.max(priceTop + 4, ry - 24);
            ctx.fillStyle = up ? C.up : C.dn;
            roundRect(ctx, tx, ty, tw, 20, 5);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.textAlign = "center";
            ctx.fillText(lbl, tx + tw / 2, ty + 13.5);
          }
        }
      }
      ctx.restore();
    }

    // --- I. Floating Top-Right Overall Trend Banner (HUD Row 2 Right) ---
    if (R.diag?.regime && plotW > 520) {
      const tone = R.diag.regimeTone;
      const icon = tone === "bull" ? "📈 " : tone === "bear" ? "📉 " : "↔ ";
      const bTxt = `${icon}${R.diag.regime}`;
      ctx.save();
      ctx.font = "800 10.5px Inter, sans-serif";
      const bw = ctx.measureText(bTxt).width + 16, bh = 20;
      const bx = padLeft + plotW - bw - 6, by = 24;
      ctx.fillStyle = tone === "bull"
        ? (isLight ? "rgba(242, 54, 69, 0.12)" : "rgba(242, 54, 69, 0.18)")
        : tone === "bear"
        ? (isLight ? "rgba(8, 153, 129, 0.12)" : "rgba(8, 153, 129, 0.18)")
        : (isLight ? "rgba(245, 158, 11, 0.14)" : "rgba(245, 158, 11, 0.18)");
      ctx.strokeStyle = tone === "bull" ? "rgba(242, 54, 69, 0.55)" : tone === "bear" ? "rgba(16, 185, 129, 0.55)" : "rgba(245, 158, 11, 0.55)";
      ctx.lineWidth = 1.1;
      roundRect(ctx, bx, by, bw, bh, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone === "bull" ? (isLight ? "#DC2626" : "#FF6B78") : tone === "bear" ? (isLight ? "#047857" : "#34D399") : (isLight ? "#B45309" : "#FBBF24");
      ctx.textAlign = "center";
      ctx.fillText(bTxt, bx + bw / 2, by + 13.6);
      ctx.restore();
    }

    ctx.restore();
  }

  function bindOverlayDrawingEvents() {
    const ov = document.getElementById("tvChanOverlay");
    if (!ov || ov._drawBound) return;
    ov._drawBound = true;

    const getCoords = (e) => {
      const rect = ov.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const idxRaw = TV.mainChart?.timeScale()?.coordinateToLogical(x);
      const price = TV.candleSeries?.coordinateToPrice(y);
      const idx = Number.isFinite(idxRaw) ? Math.max(0, Math.min(ST.tvBars.length - 1, Math.round(idxRaw))) : 0;
      return { idx, price };
    };

    ov.addEventListener("pointerdown", (e) => {
      if (ST.tool === "pan") return;
      const { idx, price } = getCoords(e);
      if (!Number.isFinite(price)) return;

      if (ST.tool === "hline") {
        getDrawings().push({ type: "hline", p1: price });
        ST.tool = "pan";
        syncHeaderUI();
        scheduleOverlayDraw();
        showToast(`已添加水平线 ${fmtPx(price)}`);
        return;
      }

      if (!ST.draft) {
        ST.draft = { type: ST.tool, i1: idx, p1: price, i2: idx, p2: price };
        showToast("移动鼠标并再次点击确定终点", 2500);
        scheduleOverlayDraw();
      } else {
        ST.draft.i2 = idx;
        ST.draft.p2 = price;
        getDrawings().push(ST.draft);
        ST.draft = null;
        ST.tool = "pan";
        syncHeaderUI();
        scheduleOverlayDraw();
      }
    });

    ov.addEventListener("pointermove", (e) => {
      if (!ST.draft) return;
      const { idx, price } = getCoords(e);
      if (!Number.isFinite(price)) return;
      ST.draft.i2 = idx;
      ST.draft.p2 = price;
      scheduleOverlayDraw();
    });
  }

  function updateHud(idx) {
    const hud = document.getElementById("tvChanHud");
    const R = ST.result;
    if (!hud || !R || !R.bars.length) return;
    const i = Math.max(0, Math.min(R.bars.length - 1, idx));
    const b = R.bars[i];
    const prev = i > 0 ? R.bars[i - 1].c : b.o;
    const pct = prev > 0 ? ((b.c / prev - 1) * 100) : 0;
    const cls = pct >= 0 ? "tv-hud-up" : "tv-hud-dn";
    const tfLbl = TF_LIST.find((x) => x.id === ST.tf)?.label || ST.tf;
    const ma5 = R.ind.ma5[i], ma10 = R.ind.ma10[i], ma20 = R.ind.ma20[i];
    const cnt = R.diag.counts;

    hud.innerHTML = `
      <div class="tv-hud-row">
        <span class="tv-hud-sym">${esc(ST.name)}</span>
        <span style="color:var(--tv-ink-3);">${ST.code} · ${tfLbl}</span>
        <span class="tv-hud-tag">TV引擎 · ${ST.biMode === "new" ? "新笔" : ST.biMode === "old" ? "老笔" : "灵敏笔"}</span>
        <span>开 <b class="${cls}">${fmtPx(b.o)}</b></span>
        <span>高 <b class="${cls}">${fmtPx(b.h)}</b></span>
        <span>低 <b class="${cls}">${fmtPx(b.l)}</b></span>
        <span>收 <b class="${cls}">${fmtPx(b.c)}</b></span>
        <span class="${cls}">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%</span>
        <span style="color:var(--tv-ink-3);">${fmtTimeAxis(b.t, ST.tf)}</span>
      </div>
      <div class="tv-hud-row" style="font-size:10.5px;">
        <span style="color:#F59E0B;">MA5 ${ma5 != null ? fmtPx(ma5) : "--"}</span>
        <span style="color:#38BDF8;">MA10 ${ma10 != null ? fmtPx(ma10) : "--"}</span>
        <span style="color:#A855F7;">MA20 ${ma20 != null ? fmtPx(ma20) : "--"}</span>
        <span style="color:var(--tv-ink-3);">|</span>
        <span style="color:#F59E0B;">笔 ${cnt.strokes}</span>
        <span style="color:#C084FC;">线段 ${cnt.segments}</span>
        <span style="color:#38BDF8;">中枢 ${cnt.hubs}</span>
        <span style="color:#10B981;">买卖点 ${cnt.signals}</span>
        <span style="color:#F97316;">风险/机会 ${cnt.callouts || 0}</span>
      </div>
    `;
  }

  function updateMacdHud(idx) {
    const el = document.getElementById("tvMacdHud");
    const ind = ST.result?.ind;
    if (!el || !ind || !ind.dif.length) return;
    const i = Math.max(0, Math.min(ind.dif.length - 1, idx));
    const h = ind.hist[i] || 0;
    el.innerHTML = `
      <span style="color:var(--tv-ink-3);">MACD(12,26,9)</span>
      <span style="color:#F59E0B;">DIF ${(ind.dif[i] || 0).toFixed(3)}</span>
      <span style="color:#38BDF8;">DEA ${(ind.dea[i] || 0).toFixed(3)}</span>
      <span style="color:${h >= 0 ? "#F23645" : "#089981"};">柱 ${h.toFixed(3)}</span>
    `;
  }

  // -------------------------------------------------------------------------
  // 4. Right Diagnostics & Quick Stock Switcher Rendering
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

  function renderDock() {
    const body = document.getElementById("tvDockBody");
    if (!body) return;

    if (ST.dockTab === "stocks") {
      const lm = getLM();
      const dragons = (lm?.ST?.unifiedStocks || [])
        .filter((s) => s.isZT && (s.lbc >= 2 || s.isFanbao))
        .sort((a, b) => (b.lbc - a.lbc) || (b.fund - a.fund))
        .slice(0, 8);
      const hotTop = (window.LongMaiHotRadar?.state?.data?.em || []).slice(0, 8);
      const watchList = (() => {
        try {
          const arr = JSON.parse(localStorage.getItem("longmai_watchlist_v8") || "[]");
          return Array.isArray(arr) ? arr.slice(0, 10) : [];
        } catch { return []; }
      })();

      const rowHtml = (code, name, sym, isIdx, pct) => {
        const active = sym === ST.sym ? "active" : "";
        const pctStr = Number.isFinite(pct) ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "";
        const pCol = Number.isFinite(pct) ? (pct >= 0 ? "color:#F23645;" : "color:#089981;") : "color:var(--tv-ink-3);";
        return `
          <div class="tv-q-row ${active}" data-tv-pick="${sym}|${code}|${esc(name)}|${isIdx ? 1 : 0}">
            <div class="tv-q-left">
              <span class="tv-q-name">${esc(name)}</span>
              <span class="tv-q-code">${code}</span>
            </div>
            <span class="tv-q-pct" style="${pCol}">${pctStr}</span>
          </div>
        `;
      };

      body.innerHTML = `
        <div class="tv-q-sec">核心宽基指数</div>
        ${DEFAULT_INDICES.map((x) => rowHtml(x.code, x.name, x.sym, true, null)).join("")}
        ${dragons.length ? `<div class="tv-q-sec" style="margin-top:6px;">今日连板 / 反包高标</div>${dragons.map((s) => rowHtml(s.code, s.name, codeToSym(s.code), false, s.pct)).join("")}` : ""}
        ${hotTop.length ? `<div class="tv-q-sec" style="margin-top:6px;">全网人气前排</div>${hotTop.map((x) => {
          const q = window.LongMaiHotRadar?.state?.quotes?.get(x.code);
          return rowHtml(x.code, q?.name || x.name || x.code, codeToSym(x.code), false, q?.pct ?? x.pct);
        }).join("")}` : ""}
        ${watchList.length ? `<div class="tv-q-sec" style="margin-top:6px;">我的自选盯盘</div>${watchList.map((w) => {
          const c = typeof w === "string" ? w : w.code;
          const live = lm?.ST?.watchLiveMap?.get(c);
          return rowHtml(c, live?.name || w.name || c, codeToSym(c), false, live?.pct);
        }).join("")}` : ""}
      `;
      return;
    }

    const R = ST.result;
    if (!R?.diag) {
      body.innerHTML = `<div style="padding:20px;text-align:center;color:var(--tv-ink-3);font-size:12px;">加载行情后自动生成缠论结构诊断…</div>`;
      return;
    }
    const dg = R.diag;
    const hub = dg.lastHub;
    const dc = dg.divCompare;
    const sigCls = (code) => ({
      "1B": "b1", "2B": "b2", "L2B": "b2", "3B": "b3",
      "1S": "s1", "2S": "s2", "3S": "s3",
      "OPP": "opp", "RISK": "risk"
    })[code] || "b1";

    const divHtml = dc ? (() => {
      const maxF = Math.max(0.0001, dc.entryForce, dc.exitForce);
      const w1 = Math.max(8, Math.round((dc.entryForce / maxF) * 100));
      const w2 = Math.max(8, Math.round((dc.exitForce / maxF) * 100));
      const c2 = dc.weaker ? "#F59E0B" : (dc.dir === 1 ? "#F23645" : "#089981");
      return `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>MACD 动力学背驰对比</span>
            <span style="color:${c2};font-family:var(--font-mono);">${dc.ratioPct}%</span>
          </div>
          <div class="tv-div-row">
            <div class="tv-div-lbl"><span>参考段 (进入段面积)</span><span>${dc.entryForce.toFixed(2)}</span></div>
            <div class="tv-div-track"><div class="tv-div-fill" style="width:${w1}%;background:#2962FF;"></div></div>
          </div>
          <div class="tv-div-row">
            <div class="tv-div-lbl"><span>当前段 (离开段面积)</span><span>${dc.exitForce.toFixed(2)}</span></div>
            <div class="tv-div-track"><div class="tv-div-fill" style="width:${w2}%;background:${c2};"></div></div>
          </div>
          <div style="font-size:10.8px;color:${c2};font-weight:700;line-height:1.4;">${esc(dc.summary)}</div>
        </div>
      `;
    })() : "";

    const nestBtns = getNestingButtons(ST.tf);
    const events = dg.recentEvents || dg.recentSignals || [];

    body.innerHTML = `
      <div class="tv-card">
        <div class="tv-card-t">
          <span>当前走势与自动研判</span>
          <span style="font-family:var(--font-mono);">${TF_LIST.find((x) => x.id === ST.tf)?.label || ST.tf}</span>
        </div>
        <div class="tv-regime-pill ${dg.regimeTone}"><span>${esc(dg.regime)}</span></div>
        <div class="tv-auto-bullets">
          <div><b>趋势结构</b>：${esc(dg.trendDetail || "")}</div>
          <div><b>当前笔态</b>：${esc(dg.strokeDesc || "")}</div>
          <div><b>中枢位置</b>：${esc(dg.hubPos || "")}</div>
        </div>
        <div class="tv-nest-row">
          ${nestBtns.map((nb) => `<button class="tv-nest-btn" data-tv-tf="${nb.id}" type="button">↳ ${nb.label}</button>`).join("")}
        </div>
      </div>

      <div class="tv-card">
        <div class="tv-card-t">
          <span>机会与风险战术提示</span>
          <span style="font-family:var(--font-mono);color:var(--tv-ink-3);">缠论规则推演</span>
        </div>
        <div class="tv-opp-box">
          <div class="tv-or-head"><span>🟢 当前机会提示</span><span>${(dg.opportunities || []).length} 条</span></div>
          <div class="tv-or-list">${(dg.opportunities || []).map((t) => `<div class="tv-or-item"><span class="tv-or-dot"></span><span>${esc(t)}</span></div>`).join("")}</div>
        </div>
        <div class="tv-risk-box">
          <div class="tv-or-head"><span>🔴 当前风险警示</span><span>${(dg.risks || []).length} 条</span></div>
          <div class="tv-or-list">${(dg.risks || []).map((t) => `<div class="tv-or-item"><span class="tv-or-dot"></span><span>${esc(t)}</span></div>`).join("")}</div>
        </div>
      </div>

      ${hub ? `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>最近中枢 #${hub.id}（${hub.strokeCount}笔${hub.upgraded ? "·升级" : ""}）</span>
            <span style="font-family:var(--font-mono);color:var(--tv-gold);">振幅 ${hub.ampPct}%</span>
          </div>
          <div class="tv-kv-grid">
            <div class="tv-kv"><span>ZG 中枢上沿 (压力)</span><b style="color:#F59E0B;">${fmtPx(hub.zg)}</b></div>
            <div class="tv-kv"><span>ZD 中枢下沿 (支撑)</span><b style="color:#38BDF8;">${fmtPx(hub.zd)}</b></div>
            <div class="tv-kv"><span>GG 波动最高</span><b>${fmtPx(hub.gg)}</b></div>
            <div class="tv-kv"><span>DD 波动最低</span><b>${fmtPx(hub.dd)}</b></div>
          </div>
        </div>
      ` : ""}

      ${divHtml}

      <div class="tv-card">
        <div class="tv-card-t">
          <span>买卖点 & 风险/机会标注（点击定位）</span>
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
        }).join("") : `<div style="font-size:11px;color:var(--tv-ink-3);padding:6px 0;">当前窗口暂未触发明显背驰或中枢攻防事件，可点击上方按钮下钻次级别。</div>`}
      </div>

      <div class="tv-card">
        <div class="tv-card-t"><span>缠论核心规则速查</span><span>108课</span></div>
        <div class="tv-rules-list">
          <div><b>① 包含处理</b>：向上取高高，向下取低低，顺序合并至无包含。</div>
          <div><b>② 顶底分型</b>：3根合并K线，中最高为顶(▼)，中最低为底(▲)。</div>
          <div><b>③ 笔与线段</b>：新笔要求顶底不共用K线且至少间隔1根独立K线；线段由特征序列分型破坏确认。</div>
          <div><b>④ 中枢 ZG/ZD</b>：连续3笔重叠区间；突破后回踩不破 ZG 为<b>三买(3B)</b>，跌破反抽不过 ZD 为<b>三卖(3S)</b>。</div>
          <div><b>⑤ 背驰买卖点</b>：离开段 MACD 面积小于进入段且创新高/新低 → <b>一卖(1S)/一买(1B)</b>；首次回调不破前极值 → <b>二买(2B)/二卖(2S)</b>。</div>
          <div><b>⑥ 区间套法则</b>：大级别定趋势与中枢区间，逐级下钻 60分 → 15分 → 5分 → 1分 精准捕捉转折点。</div>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // 5. Persistent Shell Mount + Zero-Flicker Header State Sync
  // -------------------------------------------------------------------------
  function mountShellOnce() {
    const root = document.getElementById("chanStudioRoot");
    if (!root || ST.shellBuilt) return;
    ST.shellBuilt = true;

    root.innerHTML = `
      <div class="tv-shell" id="tvChanShell">
        <div class="tv-header-stack">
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
              ${DEFAULT_INDICES.map((idx) => `
                <button class="tv-idx-pill" data-tv-idx-pill="${idx.sym}" data-tv-pick="${idx.sym}|${idx.code}|${idx.name}|1" type="button">${idx.short}</button>
              `).join("")}
              <span class="tv-sep"></span>
              <div class="tv-tf-group" role="group" aria-label="K线周期切换">
                ${TF_LIST.map((t) => `<button class="tv-tf-btn" data-tv-tf="${t.id}" type="button">${t.label}</button>`).join("")}
              </div>
            </div>

            <div class="tv-tb-grp">
              <span id="tvStarWrap"></span>
              <button class="tv-ico-btn" id="tvThemeBtn" data-tv-act="theme" type="button">☀ 浅色</button>
              <button class="tv-ico-btn on" id="tvDockBtn" data-tv-act="dock" type="button">◫ 诊断</button>
              <button class="tv-ico-btn" id="tvFsBtn" data-tv-act="fullscreen" type="button">⛶ 全屏</button>
            </div>
          </div>

          <div class="tv-subbar">
            <div class="tv-tb-grp">
              <div class="tv-cur-badge" id="tvCurBadge"></div>
              <span class="tv-sep"></span>
              <div class="tv-bi-seg" title="切换缠论成笔严格度">
                <button class="tv-bi-btn" data-tv-bi="new" type="button">新笔</button>
                <button class="tv-bi-btn" data-tv-bi="old" type="button">老笔</button>
                <button class="tv-bi-btn" data-tv-bi="loose" type="button">灵敏</button>
              </div>
              <span class="tv-sep"></span>
              ${LAYERS_META.map((l) => `
                <button class="tv-layer-btn" data-tv-layer="${l.id}" style="--lc:${l.col};" type="button"><i></i>${l.label}</button>
              `).join("")}
            </div>
            <div class="tv-tb-grp">
              <button class="tv-ico-btn" style="height:25px;font-size:10.6px;" data-tv-act="reanalyze" type="button" title="重新拉取最新K线并按缠论规则完整推演">↻ 重新推演</button>
            </div>
          </div>
        </div>

        <div class="tv-body">
          <aside class="tv-rail" aria-label="TradingView 画图工具栏">
            <button class="tv-tool-btn active" data-tv-tool="pan" type="button" title="十字光标与拖拽平移">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/></svg>
            </button>
            <button class="tv-tool-btn" data-tv-tool="trendline" type="button" title="趋势线（依次点击两点连线）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="20" x2="20" y2="4"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg>
            </button>
            <button class="tv-tool-btn" data-tv-tool="hline" type="button" title="水平支撑/压力线（单击价位）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg>
            </button>
            <button class="tv-tool-btn" data-tv-tool="box" type="button" title="手动中枢/箱体框（依次点击对角两点）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>
            </button>
            <button class="tv-tool-btn" data-tv-tool="measure" type="button" title="涨跌幅/K线根数测距尺（点击起点与终点）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 7 7 21l-4-4L17 3z"/><path d="m14 6 2 2m-5 1 2 2m-5 1 2 2"/></svg>
            </button>
            <span class="tv-rail-sep"></span>
            <button class="tv-tool-btn" data-tv-act="undo" type="button" title="撤销最后一笔手绘">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>
            </button>
            <button class="tv-tool-btn" data-tv-act="clear" type="button" title="清空当前手绘画线">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>
            </button>
          </aside>

          <div class="tv-stage tool-pan" id="tvChanStage" style="display:flex;flex-direction:column;">
            <div style="position:relative;flex:1 1 74%;min-height:240px;width:100%;">
              <div class="tv-hud" id="tvChanHud"></div>
              <div id="tvMainMount" style="width:100%;height:100%;"></div>
              <canvas id="tvChanOverlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
            </div>
            <div style="position:relative;flex:0 0 26%;min-height:110px;width:100%;border-top:1px solid var(--tv-border);">
              <div id="tvMacdHud" style="position:absolute;top:4px;left:10px;z-index:4;pointer-events:none;display:flex;gap:10px;font-family:var(--font-mono);font-size:10px;font-weight:700;"></div>
              <div id="tvMacdMount" style="width:100%;height:100%;"></div>
            </div>
            <div class="tv-zoom-float">
              <button class="tv-zf-btn" data-tv-zoom="in" type="button" title="放大 K 线">＋</button>
              <button class="tv-zf-btn" data-tv-zoom="out" type="button" title="缩小 K 线">－</button>
              <button class="tv-zf-btn" data-tv-zoom="reset" type="button" title="重置默认缩放">适应</button>
            </div>
            <div class="tv-status-toast" id="tvStatusToast"></div>
          </div>

          <aside class="tv-dock" id="tvChanDock">
            <div class="tv-dock-tabs">
              <button class="tv-dock-tab active" data-tv-dtab="diag" type="button">📐 缠论诊断</button>
              <button class="tv-dock-tab" data-tv-dtab="stocks" type="button">⚡ 快速选股</button>
            </div>
            <div class="tv-dock-body" id="tvDockBody"></div>
          </aside>
        </div>

        <div class="tv-search-pop" id="tvSearchPop">
          <div class="tv-search-list" id="tvSearchList"></div>
        </div>
      </div>
    `;

    syncHeaderUI();
    initTradingViewCharts();
  }

  function syncHeaderUI() {
    const shell = document.getElementById("tvChanShell");
    if (!shell) return;

    shell.classList.toggle("tv-light", ST.lightCanvas);
    shell.classList.toggle("tv-fullscreen", ST.fullscreen);

    // Index pills
    shell.querySelectorAll("[data-tv-idx-pill]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tvIdxPill === ST.sym);
    });
    // Timeframe buttons
    shell.querySelectorAll(".tv-tf-btn[data-tv-tf]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tvTf === ST.tf);
    });
    // Bi mode
    shell.querySelectorAll("[data-tv-bi]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tvBi === ST.biMode);
    });
    // Layers
    shell.querySelectorAll("[data-tv-layer]").forEach((b) => {
      b.classList.toggle("on", !!ST.layers[b.dataset.tvLayer]);
    });
    // Drawing tools + overlay pointer-events
    shell.querySelectorAll("[data-tv-tool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tvTool === ST.tool);
    });
    const ov = document.getElementById("tvChanOverlay");
    if (ov) {
      ov.style.pointerEvents = ST.tool === "pan" ? "none" : "auto";
      ov.style.cursor = ST.tool === "pan" ? "default" : "crosshair";
    }

    // Active symbol badge
    const badge = document.getElementById("tvCurBadge");
    if (badge) {
      const pct = ST.qt?.pct;
      const livePx = ST.qt?.px || ST.tvBars?.[ST.tvBars.length - 1]?.c;
      const pctStr = Number.isFinite(pct) ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "";
      const pctCls = Number.isFinite(pct) ? (pct >= 0 ? "up" : "dn") : "";
      badge.innerHTML = `
        <span id="tvSymName">${esc(ST.name)}</span>
        <span class="tv-sym-code" id="tvSymCode">${ST.code}</span>
        ${Number.isFinite(livePx) ? `<span style="font-family:var(--font-mono);font-size:11.6px;">${fmtPx(livePx)}</span>` : ""}
        ${pctStr ? `<span class="tv-sym-pct ${pctCls}" id="tvSymPct">${pctStr}</span>` : ""}
      `;
    }

    // Star button
    const starWrap = document.getElementById("tvStarWrap");
    if (starWrap) {
      const starred = !ST.isIdx && !!getLM()?.isWatchlisted?.(ST.code);
      starWrap.innerHTML = !ST.isIdx
        ? `<button class="tv-ico-btn ${starred ? "on" : ""}" data-star-code="${ST.code}" type="button" title="加入/移出自选盯盘">${starred ? "★ 已自选" : "☆ 自选"}</button>`
        : "";
    }

    const themeBtn = document.getElementById("tvThemeBtn");
    if (themeBtn) themeBtn.textContent = ST.lightCanvas ? "🌙 深色" : "☀ 浅色";
    const dockBtn = document.getElementById("tvDockBtn");
    if (dockBtn) dockBtn.classList.toggle("on", ST.dockOpen);
    const fsBtn = document.getElementById("tvFsBtn");
    if (fsBtn) {
      fsBtn.classList.toggle("on", ST.fullscreen);
      fsBtn.textContent = ST.fullscreen ? "✕ 退出" : "⛶ 全屏";
    }
    const dock = document.getElementById("tvChanDock");
    if (dock) dock.classList.toggle("hidden", !ST.dockOpen);

    shell.querySelectorAll("[data-tv-dtab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tvDtab === ST.dockTab);
    });
  }

  function showToast(msg, ms = 1800) {
    const el = document.getElementById("tvStatusToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    if (ms > 0) el._t = setTimeout(() => el.classList.remove("show"), ms);
  }

  // -------------------------------------------------------------------------
  // 6. Inline Symbol Search & Instant Direct Analyze
  // -------------------------------------------------------------------------
  let _searchTimer = 0;
  function openSearchPop(query = "") {
    const pop = document.getElementById("tvSearchPop");
    const box = document.getElementById("tvInlineBox");
    if (!pop || !box) return;
    const rect = box.getBoundingClientRect();
    pop.style.left = `${Math.max(8, rect.left)}px`;
    pop.style.top = `${rect.bottom + 5}px`;
    pop.classList.add("open");
    renderSearchItems(query);
  }

  function closeSearchPop() {
    clearTimeout(_searchTimer);
    document.getElementById("tvSearchPop")?.classList.remove("open");
  }

  function matchLocalIndex(q) {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    if (s === "sz000001") return { code: "000001", sym: "sz000001", name: "平安银行", isIdx: false };
    for (const idx of DEFAULT_INDICES) {
      if (
        s === idx.sym ||
        s === idx.name.toLowerCase() ||
        s === idx.short.toLowerCase() ||
        (s === idx.code && idx.isIdx) ||
        (s.includes("上证") && idx.code === "000001") ||
        (s.includes("大盘") && idx.code === "000001") ||
        (s.includes("深成") && idx.code === "399001") ||
        (s.includes("创业") && idx.code === "399006") ||
        (s.includes("科创") && idx.code === "000688")
      ) {
        return idx;
      }
    }
    return null;
  }

  async function renderSearchItems(query) {
    const listEl = document.getElementById("tvSearchList");
    if (!listEl) return;
    const q = query.trim();

    if (!q) {
      const dragons = (getLM()?.ST?.unifiedStocks || [])
        .filter((s) => s.isZT && (s.lbc >= 2 || s.isFanbao))
        .slice(0, 6);
      const items = [
        ...DEFAULT_INDICES.map((x) => ({ code: x.code, name: x.name, sym: x.sym, isIdx: true, tag: "核心指数" })),
        ...dragons.map((s) => ({ code: s.code, name: s.name, sym: codeToSym(s.code), isIdx: false, tag: s.boardBadge || `${s.lbc}连板` }))
      ];
      listEl.innerHTML = items.map((x) => `
        <div class="tv-search-item" data-tv-pick="${x.sym}|${x.code}|${esc(x.name)}|${x.isIdx ? 1 : 0}">
          <span><b>${esc(x.name)}</b> <small>${x.code}</small></span>
          <small>${esc(x.tag)}</small>
        </div>
      `).join("");
      return;
    }

    const qLow = q.toLowerCase();
    const matchedIdx = DEFAULT_INDICES.filter((x) =>
      x.name.includes(q) || x.short.includes(q) || x.code.includes(q) || x.sym.includes(qLow)
    );

    let res = [];
    try {
      if (getLM()?.apiGlobalSearch) {
        res = await Promise.race([
          getLM().apiGlobalSearch(q),
          new Promise((resolve) => setTimeout(() => resolve([]), 3000))
        ]);
      }
    } catch {}
    if (!res.length && /^\d{6}$/.test(q)) {
      res = [{ Code: q, Name: q, SecurityTypeName: "A股" }];
    }

    const seen = new Set();
    const rows = [];
    for (const idx of matchedIdx) {
      seen.add(idx.sym);
      rows.push(`
        <div class="tv-search-item" data-tv-pick="${idx.sym}|${idx.code}|${esc(idx.name)}|1">
          <span><b>${esc(idx.name)}</b> <small>${idx.code}</small></span>
          <small style="color:#60A5FA;">核心指数</small>
        </div>
      `);
    }
    for (const x of res.slice(0, 12)) {
      const c = String(x.Code || "").slice(-6);
      if (c.length !== 6) continue;
      const nm = x.Name || c;
      const isIdx = String(x.SecurityTypeName || "").includes("指数");
      const sym = codeToSym(c, isIdx);
      if (seen.has(sym)) continue;
      seen.add(sym);
      rows.push(`
        <div class="tv-search-item" data-tv-pick="${sym}|${c}|${esc(nm)}|${isIdx ? 1 : 0}">
          <span><b>${esc(nm)}</b> <small>${c}</small></span>
          <small>${esc(x.SecurityTypeName || "A股")}</small>
        </div>
      `);
    }

    listEl.innerHTML = rows.length
      ? rows.join("")
      : `<div style="padding:14px;text-align:center;font-size:11.5px;color:var(--tv-ink-3);">未找到匹配标的，可直接输入6位代码按回车分析</div>`;
  }

  async function submitInlineSearch() {
    const inp = document.getElementById("tvInlineInp");
    const q = (inp?.value || "").trim();
    closeSearchPop();
    if (!q) {
      await loadStock(ST.code, ST.name, ST.isIdx, ST.tf, true);
      showToast(`已按缠论规则重新推演 ${ST.name}`);
      return;
    }

    const idxHit = matchLocalIndex(q);
    if (idxHit) {
      if (inp) inp.value = "";
      await loadStock(idxHit.code, idxHit.name, idxHit.isIdx);
      return;
    }

    const pref = q.toLowerCase().match(/^(sh|sz)(\d{6})$/);
    if (pref) {
      const sym = pref[1] + pref[2];
      const isIdx = sym === "sh000001" || sym === "sz399001" || sym === "sz399006" || sym === "sh000688";
      if (inp) inp.value = "";
      await loadStock(pref[2], pref[2], isIdx);
      return;
    }

    if (/^\d{6}$/.test(q)) {
      if (inp) inp.value = "";
      await loadStock(q, q, false);
      return;
    }

    const localHit = (getLM()?.ST?.unifiedStocks || []).find((s) => s.name === q || (s.name && s.name.includes(q)));
    if (localHit?.code) {
      if (inp) inp.value = "";
      await loadStock(localHit.code, localHit.name, false);
      return;
    }

    let res = [];
    try {
      if (getLM()?.apiGlobalSearch) {
        res = await Promise.race([
          getLM().apiGlobalSearch(q),
          new Promise((resolve) => setTimeout(() => resolve([]), 3500))
        ]);
      }
    } catch {}

    if (Array.isArray(res) && res.length) {
      const top = res[0];
      const c = String(top.Code || "").slice(-6);
      const nm = top.Name || c;
      const isIdx = String(top.SecurityTypeName || "").includes("指数");
      if (c.length === 6) {
        if (inp) inp.value = "";
        await loadStock(c, nm, isIdx);
        return;
      }
    }

    showToast(`未找到「${q}」，请尝试输入 6 位股票代码`);
  }

  // -------------------------------------------------------------------------
  // 7. Load Stock & Delegated Root Events
  // -------------------------------------------------------------------------
  async function loadStock(code, name = "", isIdx = false, tf = null, force = false) {
    const clean = String(code || "").replace(/\D/g, "").slice(-6);
    if (clean.length !== 6) return;
    mountShellOnce();
    ST.code = clean;
    ST.isIdx = !!isIdx;
    ST.sym = codeToSym(clean, ST.isIdx);
    if (name) ST.name = name;
    if (tf) ST.tf = tf;
    ST.draft = null;
    ST.loading = true;
    syncHeaderUI();

    const { qt } = await fetchKlines(ST.sym, ST.tf, force);
    ST.loading = false;
    ST.qt = qt;
    if (qt?.name && (!name || name === clean)) ST.name = qt.name;
    syncHeaderUI();
    runAnalysis(false);
  }

  function bindRootOnce() {
    const root = document.getElementById("chanStudioRoot");
    if (!root || root._tvBound) return;
    root._tvBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#tvAnalyzeBtn")) {
        e.preventDefault();
        submitInlineSearch();
        return;
      }

      if (e.target.closest("#tvInlineInp")) {
        openSearchPop(e.target.value || "");
        return;
      }

      const pick = e.target.closest("[data-tv-pick]");
      if (pick) {
        const [sym, code, name, idxFlag] = pick.dataset.tvPick.split("|");
        closeSearchPop();
        const inp = document.getElementById("tvInlineInp");
        if (inp) inp.value = "";
        ST.sym = sym;
        loadStock(code, name, idxFlag === "1");
        return;
      }

      const tfBtn = e.target.closest("[data-tv-tf]");
      if (tfBtn) {
        const nextTf = tfBtn.dataset.tvTf;
        if (nextTf !== ST.tf) {
          ST.tf = nextTf;
          ST.draft = null;
          ST.loading = true;
          syncHeaderUI();
          const { qt } = await fetchKlines(ST.sym, ST.tf, false);
          ST.loading = false;
          if (qt) ST.qt = qt;
          syncHeaderUI();
          runAnalysis(false);
        }
        return;
      }

      const biBtn = e.target.closest("[data-tv-bi]");
      if (biBtn) {
        ST.biMode = biBtn.dataset.tvBi;
        syncHeaderUI();
        runAnalysis(true);
        showToast(`已切换「${ST.biMode === "new" ? "新笔" : ST.biMode === "old" ? "老笔" : "灵敏笔"}」规则`);
        return;
      }

      const lBtn = e.target.closest("[data-tv-layer]");
      if (lBtn) {
        const id = lBtn.dataset.tvLayer;
        ST.layers[id] = !ST.layers[id];
        lBtn.classList.toggle("on", ST.layers[id]);
        if (id === "ma") {
          for (const ser of Object.values(TV.maSeries)) ser.applyOptions({ visible: !!ST.layers.ma });
        }
        if (id === "hubs" || id === "trends") syncHubPriceLines();
        scheduleOverlayDraw();
        return;
      }

      const tBtn = e.target.closest("[data-tv-tool]");
      if (tBtn) {
        ST.tool = tBtn.dataset.tvTool;
        ST.draft = null;
        syncHeaderUI();
        if (ST.tool !== "pan") {
          const hints = { trendline: "趋势线：点击起点与终点", hline: "水平线：在图表上单击价位", box: "手动中枢框：点击对角两点", measure: "测距尺：点击起点与终点测算涨跌幅" };
          showToast(hints[ST.tool] || "", 2600);
        }
        return;
      }

      const act = e.target.closest("[data-tv-act]");
      if (act) {
        const a = act.dataset.tvAct;
        if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; syncHeaderUI(); applyChartTheme(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; syncHeaderUI(); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; syncHeaderUI(); }
        else if (a === "reanalyze") {
          await loadStock(ST.code, ST.name, ST.isIdx, ST.tf, true);
          showToast(`已完成 ${ST.name} 最新缠论结构推演`);
        } else if (a === "undo") {
          const arr = getDrawings();
          if (arr.length) { arr.pop(); scheduleOverlayDraw(); showToast("已撤销上一笔手绘"); }
        } else if (a === "clear") {
          getDrawings().length = 0;
          ST.draft = null;
          scheduleOverlayDraw();
          showToast("已清空当前手绘");
        }
        return;
      }

      const zBtn = e.target.closest("[data-tv-zoom]");
      if (zBtn && TV.mainChart) {
        const total = ST.tvBars.length;
        if (!total) return;
        const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
        const span = cur ? Math.max(16, cur.to - cur.from) : 115;
        const z = zBtn.dataset.tvZoom;
        let nextRange;
        if (z === "in") {
          const nextSpan = Math.max(20, span * 0.75);
          nextRange = { from: Math.max(-0.5, (cur?.to ?? total) - nextSpan), to: cur?.to ?? total + 5 };
        } else if (z === "out") {
          const nextSpan = Math.min(total + 10, span * 1.32);
          nextRange = { from: Math.max(-0.5, (cur?.to ?? total) - nextSpan), to: cur?.to ?? total + 5 };
        } else {
          const win = Math.min(total, 115);
          nextRange = { from: Math.max(-0.5, total - win), to: total + 6 };
        }
        TV.mainChart.timeScale().setVisibleLogicalRange(nextRange);
        TV.macdChart?.timeScale()?.setVisibleLogicalRange(nextRange);
        return;
      }

      const dTab = e.target.closest("[data-tv-dtab]");
      if (dTab) {
        ST.dockTab = dTab.dataset.tvDtab;
        syncHeaderUI();
        renderDock();
        return;
      }

      const fIdx = e.target.closest("[data-tv-focus-idx]");
      if (fIdx && TV.mainChart) {
        const targetIdx = parseInt(fIdx.dataset.tvFocusIdx, 10);
        const total = ST.tvBars.length;
        if (Number.isFinite(targetIdx) && total) {
          const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
          const span = cur ? Math.max(40, Math.min(130, cur.to - cur.from)) : 90;
          const nextRange = { from: Math.max(-0.5, targetIdx - span * 0.55), to: Math.min(total + 6, targetIdx + span * 0.45) };
          TV.mainChart.timeScale().setVisibleLogicalRange(nextRange);
          TV.macdChart?.timeScale()?.setVisibleLogicalRange(nextRange);
          updateHud(targetIdx);
          updateMacdHud(targetIdx);
        }
        return;
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target && e.target.id === "tvInlineInp") {
        clearTimeout(_searchTimer);
        const val = e.target.value;
        _searchTimer = setTimeout(() => openSearchPop(val), 160);
      }
    });

    root.addEventListener("keydown", (e) => {
      if (e.target && e.target.id === "tvInlineInp" && e.key === "Enter") {
        e.preventDefault();
        submitInlineSearch();
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#tvSearchPop") && !e.target.closest("#tvInlineBox")) {
        closeSearchPop();
      }
      if (e.target.closest("[data-star-code]") && ST.mounted && getLM()?.ST?.activeTab === "p06") {
        setTimeout(syncHeaderUI, 40);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ST.fullscreen) {
        ST.fullscreen = false;
        syncHeaderUI();
      }
    });
  }

  function openStockInChan(code, name = "", isIdx = false) {
    getLM()?.switchTab?.("p06");
    bindRootOnce();
    ST.mounted = true;
    loadStock(code, name, isIdx);
  }

  function onTabActivated(tabId) {
    if (tabId !== "p06") return;
    bindRootOnce();
    mountShellOnce();
    if (!ST.mounted) {
      ST.mounted = true;
      loadStock("000001", "上证指数", true, "day");
    } else {
      syncHeaderUI();
      scheduleOverlayDraw();
    }
  }

  window.LongMaiChanStudio = {
    onTabActivated,
    openStockInChan,
    loadStock,
    state: ST
  };
})();
