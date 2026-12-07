/* ==========================================================================
   LongMai v22.0 · TradingView-Style Retina Canvas Chan Theory Workstation
   --------------------------------------------------------------------------
   Features:
     - Direct Zero-CORS Multi-Timeframe K-Lines (5m/15m/30m/60m/日线/周线)
     - 2x DPR Canvas: Candles + Volume + Synchronized MACD(12,26,9) Sub-Pane
     - Automatic Chan Overlays: 包含K / 顶底分型 / 笔(新·老·灵敏) / 线段 / 中枢(ZG·ZD·GG·DD) / 买卖点(1B·2B·3B·1S·2S·3S)
     - TradingView Drawing Rail: 十字平移 / 趋势线 / 水平价位线 / 手动中枢框 / 涨跌幅测距尺 / 撤销 / 清空
     - Right Diagnostics Dock: 走势定性 / 中枢坐标 / MACD背驰力度仪 / 可点击买卖点流水 / 快速选股切换
   ========================================================================== */
(() => {
  "use strict";

  const TF_LIST = [
    { id: "m5",   label: "5分" },
    { id: "m15",  label: "15分" },
    { id: "m30",  label: "30分" },
    { id: "m60",  label: "60分" },
    { id: "day",  label: "日线" },
    { id: "week", label: "周线" }
  ];

  const DEFAULT_INDICES = [
    { code: "000001", sym: "sh000001", name: "上证指数", isIdx: true },
    { code: "399001", sym: "sz399001", name: "深证成指", isIdx: true },
    { code: "399006", sym: "sz399006", name: "创业板指", isIdx: true },
    { code: "000688", sym: "sh000688", name: "科创50",   isIdx: true }
  ];

  const ST = {
    mounted: false,
    sym: "sh600410",
    code: "600410",
    name: "华胜天成",
    isIdx: false,
    tf: "day",
    biMode: "new",       // "new" | "old" | "loose"
    lightCanvas: false,  // Default: Iconic TradingView Dark Obsidian (#131722)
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
      ma: true,
      merged: false
    },
    cache: new Map(),    // `${sym}_${tf}` -> { bars, qt }
    result: null,        // LongMaiChanEngine.analyze() output
    qt: null,            // { px, prev, pct, name }
    // Viewport state (bar index window)
    viewStart: 0,
    viewCount: 115,
    hoverX: -1,
    hoverY: -1,
    hoverIdx: -1,
    // Manual drawings per `${sym}_${tf}`
    drawingsMap: new Map(),
    draft: null,         // active 2-point drawing in progress
    isPanning: false,
    panStartX: 0,
    panStartView: 0,
    loading: false,
    layout: null,
    rafId: 0
  };

  const getLM = () => window.LM;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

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
    if (tf === "day" || tf === "week") return s.slice(2); // YY-MM-DD
    if (s.length >= 12) return `${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
    return s;
  }

  function fmtTimeShort(t, tf) {
    const s = String(t || "");
    if (tf === "day" || tf === "week") return s.slice(5); // MM-DD
    if (s.length >= 12) return `${s.slice(4, 6)}/${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
    return s;
  }

  function getDrawings() {
    const key = `${ST.sym}_${ST.tf}`;
    if (!ST.drawingsMap.has(key)) ST.drawingsMap.set(key, []);
    return ST.drawingsMap.get(key);
  }

  // -------------------------------------------------------------------------
  // 1. Direct Zero-CORS Multi-Timeframe K-Line Fetcher (Tencent ifzq)
  // -------------------------------------------------------------------------
  async function fetchKlines(sym, tf, force = false) {
    const key = `${sym}_${tf}`;
    if (!force && ST.cache.has(key)) return ST.cache.get(key);

    const isMin = tf.startsWith("m");
    const count = tf === "week" ? 200 : 320;
    const url = isMin
      ? `https://ifzq.gtimg.cn/appstock/app/kline/mkline?param=${sym},${tf},,${count}`
      : `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=${sym},${tf},,,${count},qfq`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const sub = d?.data?.[sym];
      if (!sub) throw new Error("empty payload");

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
      clearTimeout(timer);
      console.warn("[ChanStudio] K-line fetch failed:", err);
      return { bars: [], qt: null };
    }
  }

  // -------------------------------------------------------------------------
  // 2. Analyze & Reset View
  // -------------------------------------------------------------------------
  function runAnalysis(keepView = false) {
    const cached = ST.cache.get(`${ST.sym}_${ST.tf}`);
    const bars = cached?.bars || [];
    if (!bars.length || !window.LongMaiChanEngine) {
      ST.result = null;
      return;
    }
    ST.result = window.LongMaiChanEngine.analyze(bars, { biMode: ST.biMode });
    if (!keepView) {
      ST.viewCount = Math.min(bars.length, ST.tf === "week" ? 105 : 115);
      ST.viewStart = Math.max(0, bars.length - ST.viewCount);
    } else {
      ST.viewCount = Math.max(24, Math.min(bars.length, ST.viewCount));
      ST.viewStart = Math.max(0, Math.min(bars.length - ST.viewCount, ST.viewStart));
    }
    updateSidebarSub();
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
  // 3. Retina HTML5 Canvas Renderer (TradingView Pro Engine)
  // -------------------------------------------------------------------------
  function scheduleDraw() {
    if (ST.rafId) return;
    ST.rafId = requestAnimationFrame(() => {
      ST.rafId = 0;
      drawCanvas();
    });
  }

  function drawCanvas() {
    const canvas = document.getElementById("tvChanCanvas");
    const stage = document.getElementById("tvChanStage");
    if (!canvas || !stage) return;

    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (W < 80 || H < 120) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Palette
    const isLight = ST.lightCanvas;
    const C = {
      bg: isLight ? "#FFFFFF" : "#131722",
      grid: isLight ? "rgba(15, 23, 42, 0.06)" : "rgba(42, 46, 57, 0.72)",
      sep: isLight ? "#E2E8F0" : "#2A2E39",
      axisTxt: isLight ? "#64748B" : "#868D9E",
      up: "#F23645",
      dn: "#089981",
      upFill: "#F23645",
      dnFill: "#089981",
      biUp: isLight ? "#D97706" : "#F59E0B",
      biDn: isLight ? "#0284C7" : "#38BDF8",
      segUp: isLight ? "#9333EA" : "#C084FC",
      segDn: isLight ? "#0D9488" : "#2DD4BF",
      hubUpFill: isLight ? "rgba(245, 158, 11, 0.13)" : "rgba(245, 158, 11, 0.14)",
      hubUpStroke: isLight ? "rgba(217, 119, 6, 0.72)" : "rgba(251, 191, 36, 0.78)",
      hubDnFill: isLight ? "rgba(14, 165, 233, 0.12)" : "rgba(56, 189, 248, 0.13)",
      hubDnStroke: isLight ? "rgba(2, 132, 199, 0.72)" : "rgba(56, 189, 248, 0.78)",
      cross: isLight ? "rgba(15, 23, 42, 0.36)" : "rgba(209, 212, 220, 0.42)",
      crossPillBg: isLight ? "#1E293B" : "#363A45",
      crossPillTxt: "#FFFFFF",
      drawBlue: "#2962FF"
    };

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    const R = ST.result;
    if (!R || !R.bars.length) {
      ctx.fillStyle = C.axisTxt;
      ctx.font = "600 13px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ST.loading ? "正在加载实时多周期 K 线并计算缠论结构…" : "暂无 K 线数据，请切换标的或重试", W / 2, H / 2);
      return;
    }

    const bars = R.bars;
    const ind = R.ind;
    const total = bars.length;
    const rightAxisW = 66;
    const timeAxisH = 26;
    const padLeft = 8;
    const plotW = Math.max(120, W - rightAxisW - padLeft);
    const availH = H - timeAxisH;

    // 3 Pane vertical bands: Price (68%), Volume (10%), MACD (22%)
    const priceTop = 44;
    const priceH = Math.max(150, Math.round(availH * 0.66) - priceTop);
    const priceBot = priceTop + priceH;
    const volTop = priceBot + 4;
    const volH = Math.max(36, Math.round(availH * 0.11));
    const volBot = volTop + volH;
    const macdTop = volBot + 16;
    const macdBot = availH - 4;
    const macdH = Math.max(60, macdBot - macdTop);

    const start = Math.max(0, Math.min(total - 1, Math.floor(ST.viewStart)));
    const count = Math.max(16, Math.min(total - start, Math.ceil(ST.viewCount)));
    const end = Math.min(total - 1, start + count - 1);
    const visibleN = Math.max(1, end - start + 1);
    const stepX = plotW / visibleN;
    const candleW = Math.max(2, Math.min(18, stepX * 0.68));

    // Price scale min/max across visible candles (+ visible hubs ZG/ZD)
    let minP = Infinity, maxP = -Infinity, maxV = 0;
    for (let i = start; i <= end; i++) {
      if (bars[i].l < minP) minP = bars[i].l;
      if (bars[i].h > maxP) maxP = bars[i].h;
      if (bars[i].v > maxV) maxV = bars[i].v;
    }
    const padP = (maxP - minP) * 0.11 || maxP * 0.03 || 1;
    minP -= padP;
    maxP += padP;

    const xOf = (idx) => padLeft + (idx - start + 0.5) * stepX;
    const yOf = (p) => priceTop + ((maxP - p) / Math.max(0.0001, maxP - minP)) * priceH;
    const idxOfX = (x) => Math.max(0, Math.min(total - 1, Math.floor((x - padLeft) / stepX + start)));
    const priceOfY = (y) => maxP - ((y - priceTop) / Math.max(1, priceH)) * (maxP - minP);

    ST.layout = { W, H, padLeft, plotW, rightAxisW, priceTop, priceBot, priceH, volTop, volBot, macdTop, macdBot, macdH, start, end, count, stepX, minP, maxP, xOf, yOf, idxOfX, priceOfY };

    // --- A. Gridlines & Right Price Axis ---
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.font = "600 10.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = C.axisTxt;
    ctx.textAlign = "left";

    const pSteps = 6;
    for (let k = 0; k <= pSteps; k++) {
      const p = minP + ((maxP - minP) * k) / pSteps;
      const y = Math.round(yOf(p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(W - rightAxisW, y);
      ctx.stroke();
      ctx.fillText(p >= 1000 ? p.toFixed(1) : p.toFixed(2), W - rightAxisW + 6, y + 3.5);
    }

    // Vertical time gridlines
    const tLabelCount = Math.max(4, Math.min(9, Math.floor(plotW / 108)));
    const tStep = Math.max(1, Math.floor(visibleN / tLabelCount));
    ctx.textAlign = "center";
    for (let i = start; i <= end; i += tStep) {
      const x = Math.round(xOf(i)) + 0.5;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, availH);
      ctx.stroke();
      ctx.fillStyle = C.axisTxt;
      ctx.fillText(fmtTimeShort(bars[i].t, ST.tf), x, H - 8);
    }

    // Pane separators + Right Axis border
    ctx.strokeStyle = C.sep;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W - rightAxisW + 0.5, 0);
    ctx.lineTo(W - rightAxisW + 0.5, availH);
    ctx.moveTo(0, volTop - 2.5);
    ctx.lineTo(W, volTop - 2.5);
    ctx.moveTo(0, macdTop - 14.5);
    ctx.lineTo(W, macdTop - 14.5);
    ctx.moveTo(0, availH + 0.5);
    ctx.lineTo(W, availH + 0.5);
    ctx.stroke();

    // Clip to price pane for overlays & candles
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, 0, plotW, priceBot + 2);
    ctx.clip();

    // --- B. Optional Merged K-Line Inclusion Boxes (包含处理透视) ---
    if (ST.layers.merged) {
      ctx.strokeStyle = isLight ? "rgba(99, 102, 241, 0.45)" : "rgba(129, 140, 248, 0.48)";
      ctx.fillStyle = isLight ? "rgba(99, 102, 241, 0.08)" : "rgba(129, 140, 248, 0.10)";
      ctx.lineWidth = 1;
      for (const m of R.merged) {
        if (m.count < 2 || m.rawEnd < start || m.rawStart > end) continue;
        const x1 = xOf(m.rawStart) - candleW * 0.65;
        const x2 = xOf(m.rawEnd) + candleW * 0.65;
        const y1 = yOf(m.h);
        const y2 = yOf(m.l);
        ctx.fillRect(x1, y1, x2 - x1, Math.max(2, y2 - y1));
        ctx.strokeRect(x1, y1, x2 - x1, Math.max(2, y2 - y1));
      }
    }

    // --- C. ZhongShu Shaded Boxes (中枢 ZG/ZD + GG/DD) ---
    if (ST.layers.hubs) {
      for (const hub of R.hubs) {
        if (hub.endRaw < start - 2 || hub.startRaw > end + 2) continue;
        const x1 = Math.max(padLeft, xOf(hub.startRaw));
        const x2 = Math.min(padLeft + plotW, xOf(hub.endRaw));
        const yZg = yOf(hub.zg);
        const yZd = yOf(hub.zd);
        const boxH = Math.max(4, yZd - yZg);
        const isUp = hub.dir >= 0;

        // Main ZhongShu zone [ZD, ZG]
        ctx.fillStyle = isUp ? C.hubUpFill : C.hubDnFill;
        ctx.fillRect(x1, yZg, Math.max(8, x2 - x1), boxH);

        ctx.strokeStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x1, yZg, Math.max(8, x2 - x1), boxH);

        // Extend ZG & ZD subtly to the right (dashed reference lines for 3B/3S check!)
        const extEnd = Math.min(padLeft + plotW, x2 + Math.min(180, stepX * 14));
        if (extEnd > x2 + 6) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x2, yZg);
          ctx.lineTo(extEnd, yZg);
          ctx.moveTo(x2, yZd);
          ctx.lineTo(extEnd, yZd);
          ctx.stroke();
          ctx.restore();
        }

        // Hub label pill inside top-left of box
        ctx.font = "800 10px Inter, sans-serif";
        ctx.fillStyle = isUp ? C.hubUpStroke : C.hubDnStroke;
        ctx.textAlign = "left";
        const hubLbl = `中枢${hub.id} · ${hub.strokeCount}笔${hub.upgraded ? "★升级" : ""} [${hub.zd.toFixed(2)}–${hub.zg.toFixed(2)}]`;
        ctx.fillText(hubLbl, x1 + 5, yZg + 12);

        // Micro ZG / ZD price tags at right edge of hub
        ctx.font = "700 9.5px 'JetBrains Mono', monospace";
        ctx.fillText(`ZG ${hub.zg.toFixed(2)}`, x2 + 4, yZg + 3);
        ctx.fillText(`ZD ${hub.zd.toFixed(2)}`, x2 + 4, yZd + 3);
      }
    }

    // --- D. Moving Averages (MA5/10/20/60) ---
    if (ST.layers.ma) {
      const maList = [
        { arr: ind.ma5,  col: "#F59E0B" },
        { arr: ind.ma10, col: "#38BDF8" },
        { arr: ind.ma20, col: "#A855F7" },
        { arr: ind.ma60, col: "#EC4899" }
      ];
      ctx.lineWidth = 1.15;
      for (const m of maList) {
        ctx.strokeStyle = m.col;
        ctx.beginPath();
        let started = false;
        for (let i = start; i <= end; i++) {
          const v = m.arr[i];
          if (v == null) continue;
          const x = xOf(i), y = yOf(v);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // --- E. Candlesticks (TradingView Crisp Red-Up / Green-Down) ---
    for (let i = start; i <= end; i++) {
      const b = bars[i];
      const x = xOf(i);
      const isUp = b.c >= b.o;
      const col = isUp ? C.up : C.dn;
      const yH = yOf(b.h), yL = yOf(b.l), yO = yOf(b.o), yC = yOf(b.c);
      const bodyTop = Math.min(yO, yC);
      const bodyH = Math.max(1.2, Math.abs(yC - yO));

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, yH);
      ctx.lineTo(Math.round(x) + 0.5, yL);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
    }

    // --- F. Top/Bottom Fractals (顶底分型) ---
    if (ST.layers.fractals) {
      for (const fx of R.fractals) {
        if (fx.rawIdx < start || fx.rawIdx > end) continue;
        const x = xOf(fx.rawIdx);
        const y = yOf(fx.price);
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

    // --- G. Chan Strokes / Bi (笔 + 未完成虚线笔) ---
    if (ST.layers.strokes) {
      ctx.lineWidth = 1.9;
      for (const s of R.strokes) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        ctx.strokeStyle = s.dir === 1 ? C.biUp : C.biDn;
        ctx.beginPath();
        ctx.moveTo(xOf(s.startRaw), yOf(s.startPrice));
        ctx.lineTo(xOf(s.endRaw), yOf(s.endPrice));
        ctx.stroke();
      }
      if (R.pendingStroke) {
        const ps = R.pendingStroke;
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = ps.dir === 1 ? C.biUp : C.biDn;
        ctx.beginPath();
        ctx.moveTo(xOf(ps.startRaw), yOf(ps.startPrice));
        ctx.lineTo(xOf(ps.endRaw), yOf(ps.endPrice));
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- H. Chan Segments / XianDuan (线段) ---
    if (ST.layers.segments) {
      for (const seg of R.segments) {
        if (seg.endRaw < start - 1 || seg.startRaw > end + 1) continue;
        ctx.save();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = seg.dir === 1 ? C.segUp : C.segDn;
        if (!seg.confirmed) ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(xOf(seg.startRaw), yOf(seg.startPrice));
        ctx.lineTo(xOf(seg.endRaw), yOf(seg.endPrice));
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- I. Buy/Sell Signals (1B/2B/类2B/3B & 1S/2S/3S Callout Pills) ---
    if (ST.layers.signals) {
      const sigColor = (code) => ({
        "1B": "#10B981", "2B": "#06B6D4", "L2B": "#0D9488", "3B": "#F59E0B",
        "1S": "#EF4444", "2S": "#F43F5E", "3S": "#EA580C"
      })[code] || "#2962FF";

      ctx.font = "900 10px Inter, sans-serif";
      ctx.textAlign = "center";
      for (const sig of R.signals) {
        if (sig.rawIdx < start || sig.rawIdx > end) continue;
        const x = xOf(sig.rawIdx);
        const y = yOf(sig.price);
        const isBuy = sig.side === "buy";
        const col = sigColor(sig.code);
        const text = `${sig.label}`;
        const pw = Math.max(30, ctx.measureText(text).width + 10);
        const ph = 17;
        const px = Math.max(padLeft + pw / 2 + 2, Math.min(padLeft + plotW - pw / 2 - 2, x));
        const py = isBuy ? Math.min(priceBot - ph - 3, y + 14) : Math.max(priceTop + 2, y - ph - 14);

        // Pointer stem
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, isBuy ? y + 4 : y - 4);
        ctx.lineTo(px, isBuy ? py : py + ph);
        ctx.stroke();

        // Rounded pill
        ctx.fillStyle = col;
        roundRect(ctx, px - pw / 2, py, pw, ph, 5);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(text, px, py + 12);
      }
    }

    // --- J. User Manual Drawings (Trendlines, HLines, Boxes, Measure Ruler) ---
    const allDrawings = [...getDrawings(), ...(ST.draft ? [ST.draft] : [])];
    for (const dr of allDrawings) {
      ctx.save();
      if (dr.type === "trendline") {
        const x1 = xOf(dr.i1), y1 = yOf(dr.p1), x2 = xOf(dr.i2), y2 = yOf(dr.p2);
        ctx.strokeStyle = C.drawBlue;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = C.drawBlue;
        for (const [px, py] of [[x1, y1], [x2, y2]]) {
          ctx.beginPath();
          ctx.arc(px, py, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (dr.type === "hline") {
        const y = yOf(dr.p1);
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
        ctx.fillText(`水平线 ${dr.p1.toFixed(2)}`, padLeft + 8, y - 4);
      } else if (dr.type === "box") {
        const x1 = xOf(dr.i1), y1 = yOf(dr.p1), x2 = xOf(dr.i2), y2 = yOf(dr.p2);
        const rx = Math.min(x1, x2), ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
        ctx.fillStyle = "rgba(41, 98, 255, 0.16)";
        ctx.strokeStyle = "#2962FF";
        ctx.lineWidth = 1.5;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (dr.type === "measure") {
        const x1 = xOf(dr.i1), y1 = yOf(dr.p1), x2 = xOf(dr.i2), y2 = yOf(dr.p2);
        const rx = Math.min(x1, x2), ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
        const diff = dr.p2 - dr.p1;
        const pct = (diff / Math.max(0.0001, dr.p1)) * 100;
        const bCnt = Math.abs(dr.i2 - dr.i1);
        const up = diff >= 0;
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
      ctx.restore();
    }

    // Live Last Price Dashed Line
    const lastB = bars[total - 1];
    const yLast = yOf(lastB.c);
    if (yLast >= priceTop && yLast <= priceBot) {
      ctx.save();
      ctx.strokeStyle = lastB.c >= lastB.o ? C.up : C.dn;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(padLeft, yLast);
      ctx.lineTo(padLeft + plotW, yLast);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // End price-pane clip

    // Live Last Price Right-Axis Pill
    if (yLast >= priceTop && yLast <= priceBot) {
      const col = lastB.c >= lastB.o ? C.up : C.dn;
      ctx.fillStyle = col;
      roundRect(ctx, W - rightAxisW + 1, yLast - 9, rightAxisW - 3, 18, 3);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 10.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(lastB.c >= 1000 ? lastB.c.toFixed(1) : lastB.c.toFixed(2), W - rightAxisW + 5, yLast + 3.5);
    }

    // --- K. Volume Sub-Strip ---
    if (maxV > 0) {
      for (let i = start; i <= end; i++) {
        const b = bars[i];
        const x = xOf(i);
        const h = (b.v / maxV) * (volH - 4);
        ctx.fillStyle = b.c >= b.o ? "rgba(242, 54, 69, 0.48)" : "rgba(8, 153, 129, 0.48)";
        ctx.fillRect(x - candleW / 2, volBot - h, candleW, Math.max(1, h));
      }
    }

    // --- L. Synchronized MACD(12, 26, 9) Sub-Pane ---
    let macdAbsMax = 0.01;
    for (let i = start; i <= end; i++) {
      macdAbsMax = Math.max(macdAbsMax, Math.abs(ind.dif[i]), Math.abs(ind.dea[i]), Math.abs(ind.hist[i]));
    }
    macdAbsMax *= 1.15;
    const macdMidY = macdTop + macdH / 2;
    const yMacd = (v) => macdMidY - (v / macdAbsMax) * (macdH * 0.46);

    // Zero line
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, Math.round(macdMidY) + 0.5);
    ctx.lineTo(W - rightAxisW, Math.round(macdMidY) + 0.5);
    ctx.stroke();

    // Subtle highlight of latest ZhongShu entry vs exit stroke on MACD pane
    const lastHub = R.diag.lastHub;
    if (lastHub) {
      const sEntry = lastHub.entryStrokeIdx >= 0 ? R.strokes[lastHub.entryStrokeIdx] : null;
      const sExit = lastHub.exitStrokeIdx >= 0 ? R.strokes[lastHub.exitStrokeIdx] : R.pendingStroke;
      const shadeStroke = (s, col) => {
        if (!s || s.endRaw < start || s.startRaw > end) return;
        const x1 = Math.max(padLeft, xOf(s.startRaw));
        const x2 = Math.min(padLeft + plotW, xOf(s.endRaw));
        ctx.fillStyle = col;
        ctx.fillRect(x1, macdTop, Math.max(4, x2 - x1), macdH);
      };
      shadeStroke(sEntry, "rgba(41, 98, 255, 0.11)");
      shadeStroke(sExit, "rgba(245, 158, 11, 0.13)");
    }

    // MACD Histogram
    for (let i = start; i <= end; i++) {
      const h = ind.hist[i];
      const x = xOf(i);
      const y = yMacd(h);
      ctx.fillStyle = h >= 0 ? "rgba(242, 54, 69, 0.78)" : "rgba(8, 153, 129, 0.78)";
      const top = Math.min(y, macdMidY);
      ctx.fillRect(x - Math.max(1, candleW * 0.36), top, Math.max(1.5, candleW * 0.72), Math.max(1, Math.abs(y - macdMidY)));
    }

    // DIF & DEA Lines
    const drawMacdLine = (arr, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = start; i <= end; i++) {
        const x = xOf(i), y = yMacd(arr[i]);
        if (i === start) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    drawMacdLine(ind.dif, "#F59E0B");
    drawMacdLine(ind.dea, "#38BDF8");

    // MACD Header Readout
    const mIdx = ST.hoverIdx >= 0 && ST.hoverIdx < total ? ST.hoverIdx : total - 1;
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = C.axisTxt;
    ctx.fillText("MACD(12,26,9)", padLeft + 4, macdTop - 3.5);
    ctx.fillStyle = "#F59E0B";
    ctx.fillText(`DIF ${ind.dif[mIdx].toFixed(3)}`, padLeft + 92, macdTop - 3.5);
    ctx.fillStyle = "#38BDF8";
    ctx.fillText(`DEA ${ind.dea[mIdx].toFixed(3)}`, padLeft + 178, macdTop - 3.5);
    ctx.fillStyle = ind.hist[mIdx] >= 0 ? C.up : C.dn;
    ctx.fillText(`柱 ${ind.hist[mIdx].toFixed(3)}`, padLeft + 264, macdTop - 3.5);

    // --- M. Magnetic Crosshair + Floating Axis Pills ---
    if (ST.hoverIdx >= start && ST.hoverIdx <= end && ST.hoverY >= 0 && ST.hoverY <= availH) {
      const cx = Math.round(xOf(ST.hoverIdx)) + 0.5;
      const cy = Math.round(ST.hoverY) + 0.5;
      ctx.save();
      ctx.strokeStyle = C.cross;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, availH);
      if (cy >= priceTop && cy <= priceBot) {
        ctx.moveTo(padLeft, cy);
        ctx.lineTo(W - rightAxisW, cy);
      }
      ctx.stroke();
      ctx.restore();

      // Right-axis floating crosshair price pill
      if (cy >= priceTop && cy <= priceBot) {
        const hp = priceOfY(cy);
        ctx.fillStyle = C.crossPillBg;
        roundRect(ctx, W - rightAxisW + 1, cy - 9, rightAxisW - 3, 18, 3);
        ctx.fill();
        ctx.fillStyle = C.crossPillTxt;
        ctx.font = "700 10.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(hp >= 1000 ? hp.toFixed(1) : hp.toFixed(2), W - rightAxisW + 5, cy + 3.5);
      }

      // Bottom-axis floating crosshair date/time pill
      const tTxt = fmtTimeAxis(bars[ST.hoverIdx].t, ST.tf);
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(tTxt).width + 12;
      const tx = Math.max(2, Math.min(W - rightAxisW - tw - 2, cx - tw / 2));
      ctx.fillStyle = C.crossPillBg;
      roundRect(ctx, tx, availH + 3, tw, 19, 3);
      ctx.fill();
      ctx.fillStyle = C.crossPillTxt;
      ctx.textAlign = "center";
      ctx.fillText(tTxt, tx + tw / 2, availH + 15.5);
    }

    updateHud(mIdx);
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
        <span class="tv-hud-tag">${ST.biMode === "new" ? "新笔" : ST.biMode === "old" ? "老笔" : "灵敏笔"}</span>
        <span>开 <b class="${cls}">${b.o.toFixed(2)}</b></span>
        <span>高 <b class="${cls}">${b.h.toFixed(2)}</b></span>
        <span>低 <b class="${cls}">${b.l.toFixed(2)}</b></span>
        <span>收 <b class="${cls}">${b.c.toFixed(2)}</b></span>
        <span class="${cls}">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%</span>
        <span style="color:var(--tv-ink-3);">${fmtTimeAxis(b.t, ST.tf)}</span>
      </div>
      <div class="tv-hud-row" style="font-size:10.5px;">
        <span style="color:#F59E0B;">MA5 ${ma5 != null ? ma5.toFixed(2) : "--"}</span>
        <span style="color:#38BDF8;">MA10 ${ma10 != null ? ma10.toFixed(2) : "--"}</span>
        <span style="color:#A855F7;">MA20 ${ma20 != null ? ma20.toFixed(2) : "--"}</span>
        <span style="color:var(--tv-ink-3);">|</span>
        <span style="color:#F59E0B;">笔 ${cnt.strokes}</span>
        <span style="color:#C084FC;">线段 ${cnt.segments}</span>
        <span style="color:#38BDF8;">中枢 ${cnt.hubs}</span>
        <span style="color:#10B981;">买卖点 ${cnt.signals}</span>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // 4. Right Diagnostics & Quick Stock Switcher Rendering
  // -------------------------------------------------------------------------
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

        ${dragons.length ? `
          <div class="tv-q-sec" style="margin-top:6px;">今日连板 / 反包高标</div>
          ${dragons.map((s) => rowHtml(s.code, s.name, codeToSym(s.code), false, s.pct)).join("")}
        ` : ""}

        ${hotTop.length ? `
          <div class="tv-q-sec" style="margin-top:6px;">全网人气前排</div>
          ${hotTop.map((x) => {
            const q = window.LongMaiHotRadar?.state?.quotes?.get(x.code);
            return rowHtml(x.code, q?.name || x.name || x.code, codeToSym(x.code), false, q?.pct ?? x.pct);
          }).join("")}
        ` : ""}

        ${watchList.length ? `
          <div class="tv-q-sec" style="margin-top:6px;">我的自选盯盘</div>
          ${watchList.map((w) => {
            const c = typeof w === "string" ? w : w.code;
            const live = lm?.ST?.watchLiveMap?.get(c);
            return rowHtml(c, live?.name || w.name || c, codeToSym(c), false, live?.pct);
          }).join("")}
        ` : ""}
      `;
      return;
    }

    // Diagnostics Tab
    const R = ST.result;
    if (!R?.diag) {
      body.innerHTML = `<div style="padding:20px;text-align:center;color:var(--tv-ink-3);font-size:12px;">加载行情后自动生成缠论结构诊断…</div>`;
      return;
    }
    const dg = R.diag;
    const hub = dg.lastHub;
    const dc = dg.divCompare;
    const sigCls = (code) => ({ "1B": "b1", "2B": "b2", "L2B": "b2", "3B": "b3", "1S": "s1", "2S": "s2", "3S": "s3" })[code] || "b1";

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

    body.innerHTML = `
      <div class="tv-card">
        <div class="tv-card-t">
          <span>当前走势结构定性</span>
          <span style="font-family:var(--font-mono);">${TF_LIST.find((x) => x.id === ST.tf)?.label || ST.tf}</span>
        </div>
        <div class="tv-regime-pill ${dg.regimeTone}">
          <span>${esc(dg.regime)}</span>
        </div>
        <div style="font-size:11px;color:var(--tv-ink-2);line-height:1.45;">${esc(dg.hubPos)}</div>
      </div>

      ${hub ? `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>最近中枢 #${hub.id}（${hub.strokeCount}笔${hub.upgraded ? "·升级" : ""}）</span>
            <span style="font-family:var(--font-mono);color:var(--tv-gold);">振幅 ${hub.ampPct}%</span>
          </div>
          <div class="tv-kv-grid">
            <div class="tv-kv"><span>ZG 中枢上沿</span><b style="color:#F59E0B;">${hub.zg.toFixed(2)}</b></div>
            <div class="tv-kv"><span>ZD 中枢下沿</span><b style="color:#38BDF8;">${hub.zd.toFixed(2)}</b></div>
            <div class="tv-kv"><span>GG 波动最高</span><b>${hub.gg.toFixed(2)}</b></div>
            <div class="tv-kv"><span>DD 波动最低</span><b>${hub.dd.toFixed(2)}</b></div>
          </div>
        </div>
      ` : ""}

      ${divHtml}

      <div class="tv-card">
        <div class="tv-card-t">
          <span>自动识别买卖点（点击定位）</span>
          <span style="font-family:var(--font-mono);">${dg.counts.signals} 个</span>
        </div>
        ${dg.recentSignals.length ? dg.recentSignals.map((s) => `
          <div class="tv-sig-item" data-tv-focus-idx="${s.rawIdx}">
            <span class="tv-sig-badge ${sigCls(s.code)}">${esc(s.label)}</span>
            <div class="tv-sig-info">
              <div class="tv-sig-top">
                <b>${s.price.toFixed(2)}</b>
                <span>${fmtTimeAxis(s.time, ST.tf)}</span>
              </div>
              <div class="tv-sig-desc">${esc(s.detail)}</div>
            </div>
          </div>
        `).join("") : `<div style="font-size:11px;color:var(--tv-ink-3);padding:6px 0;">当前窗口暂未触发明显背驰或三类买卖点，可切换 30分 / 15分 区间套观察次级别结构。</div>`}
      </div>

      <div class="tv-card">
        <div class="tv-card-t"><span>缠论核心规则速查</span><span>108课</span></div>
        <div class="tv-rules-list">
          <div><b>① 包含处理</b>：向上取高高，向下取低低，顺序合并至无包含。</div>
          <div><b>② 顶底分型</b>：3根合并K线，中最高为顶(▼)，中最低为底(▲)。</div>
          <div><b>③ 笔与线段</b>：新笔要求顶底不共用K线且至少间隔1根独立K线；线段由特征序列分型破坏确认。</div>
          <div><b>④ 中枢 ZG/ZD</b>：连续3笔重叠区间；突破后回踩不破 ZG 为<b>三买(3B)</b>，跌破反抽不过 ZD 为<b>三卖(3S)</b>。</div>
          <div><b>⑤ 背驰买卖点</b>：离开段 MACD 面积小于进入段且创新高/新低 → <b>一卖(1S)/一买(1B)</b>；首次回调不破前极值 → <b>二买(2B)/二卖(2S)</b>。</div>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // 5. Shell Render & Topbar Sync
  // -------------------------------------------------------------------------
  function renderShell() {
    const root = document.getElementById("chanStudioRoot");
    if (!root) return;

    const pct = ST.qt?.pct;
    const pctStr = Number.isFinite(pct) ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "";
    const pctCls = Number.isFinite(pct) ? (pct >= 0 ? "up" : "dn") : "";
    const starred = !ST.isIdx && !!getLM()?.isWatchlisted?.(ST.code);

    const layersMeta = [
      { id: "fractals", label: "分型", col: "#F23645" },
      { id: "strokes",  label: "笔",   col: "#F59E0B" },
      { id: "segments", label: "线段", col: "#C084FC" },
      { id: "hubs",     label: "中枢", col: "#38BDF8" },
      { id: "signals",  label: "买卖点", col: "#10B981" },
      { id: "ma",       label: "均线", col: "#EC4899" },
      { id: "merged",   label: "包含K", col: "#818CF8" }
    ];

    root.innerHTML = `
      <div class="tv-shell ${ST.lightCanvas ? "tv-light" : ""} ${ST.fullscreen ? "tv-fullscreen" : ""}" id="tvChanShell">
        <div class="tv-topbar">
          <div class="tv-tb-grp">
            <div class="tv-sym-wrap">
              <button class="tv-sym-btn" id="tvSymBtn" type="button" title="搜索并切换任意 A 股或指数">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <span id="tvSymName">${esc(ST.name)}</span>
                <span class="tv-sym-code" id="tvSymCode">${ST.code}</span>
                ${pctStr ? `<span class="tv-sym-pct ${pctCls}" id="tvSymPct">${pctStr}</span>` : `<span class="tv-sym-pct" id="tvSymPct"></span>`}
              </button>
            </div>
            <span class="tv-sep"></span>
            ${TF_LIST.map((t) => `<button class="tv-tf-btn ${ST.tf === t.id ? "active" : ""}" data-tv-tf="${t.id}" type="button">${t.label}</button>`).join("")}
            <span class="tv-sep"></span>
            <div class="tv-bi-seg" title="切换缠论成笔严格度">
              <button class="tv-bi-btn ${ST.biMode === "new" ? "active" : ""}" data-tv-bi="new" type="button">新笔</button>
              <button class="tv-bi-btn ${ST.biMode === "old" ? "active" : ""}" data-tv-bi="old" type="button">老笔</button>
              <button class="tv-bi-btn ${ST.biMode === "loose" ? "active" : ""}" data-tv-bi="loose" type="button">灵敏</button>
            </div>
            <span class="tv-sep"></span>
            ${layersMeta.map((l) => `
              <button class="tv-layer-btn ${ST.layers[l.id] ? "on" : ""}" data-tv-layer="${l.id}" style="--lc:${l.col};" type="button"><i></i>${l.label}</button>
            `).join("")}
          </div>

          <div class="tv-tb-grp">
            ${!ST.isIdx ? `<button class="tv-ico-btn ${starred ? "on" : ""}" data-star-code="${ST.code}" type="button" title="加入/移出自选盯盘">${starred ? "★ 已自选" : "☆ 自选"}</button>` : ""}
            <button class="tv-ico-btn" data-tv-act="theme" type="button" title="切换 TradingView 深色 / 浅色画布">${ST.lightCanvas ? "🌙 深色" : "☀ 浅色"}</button>
            <button class="tv-ico-btn ${ST.dockOpen ? "on" : ""}" data-tv-act="dock" type="button" title="展开/收起右侧缠论诊断栏">◫ 诊断</button>
            <button class="tv-ico-btn ${ST.fullscreen ? "on" : ""}" data-tv-act="fullscreen" type="button" title="全屏沉浸看盘 (Esc 退出)">${ST.fullscreen ? "✕ 退出全屏" : "⛶ 全屏"}</button>
          </div>
        </div>

        <div class="tv-body">
          <aside class="tv-rail" aria-label="TradingView 画图工具栏">
            <button class="tv-tool-btn ${ST.tool === "pan" ? "active" : ""}" data-tv-tool="pan" type="button" title="十字光标与拖拽平移">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/></svg>
            </button>
            <button class="tv-tool-btn ${ST.tool === "trendline" ? "active" : ""}" data-tv-tool="trendline" type="button" title="趋势线（依次点击两点连线）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="20" x2="20" y2="4"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/></svg>
            </button>
            <button class="tv-tool-btn ${ST.tool === "hline" ? "active" : ""}" data-tv-tool="hline" type="button" title="水平支撑/压力线（单击价位）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg>
            </button>
            <button class="tv-tool-btn ${ST.tool === "box" ? "active" : ""}" data-tv-tool="box" type="button" title="手动中枢/箱体框（依次点击对角两点）">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>
            </button>
            <button class="tv-tool-btn ${ST.tool === "measure" ? "active" : ""}" data-tv-tool="measure" type="button" title="涨跌幅/K线根数测距尺（点击起点与终点）">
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

          <div class="tv-stage tool-${ST.tool}" id="tvChanStage">
            <div class="tv-hud" id="tvChanHud"></div>
            <canvas class="tv-canvas" id="tvChanCanvas"></canvas>
            <div class="tv-zoom-float">
              <button class="tv-zf-btn" data-tv-zoom="in" type="button" title="放大 K 线">＋</button>
              <button class="tv-zf-btn" data-tv-zoom="out" type="button" title="缩小 K 线">－</button>
              <button class="tv-zf-btn" data-tv-zoom="reset" type="button" title="重置默认缩放">适应</button>
            </div>
            <div class="tv-status-toast" id="tvStatusToast"></div>
          </div>

          <aside class="tv-dock ${ST.dockOpen ? "" : "hidden"}" id="tvChanDock">
            <div class="tv-dock-tabs">
              <button class="tv-dock-tab ${ST.dockTab === "diag" ? "active" : ""}" data-tv-dtab="diag" type="button">📐 缠论诊断</button>
              <button class="tv-dock-tab ${ST.dockTab === "stocks" ? "active" : ""}" data-tv-dtab="stocks" type="button">⚡ 快速选股</button>
            </div>
            <div class="tv-dock-body" id="tvDockBody"></div>
          </aside>
        </div>

        <div class="tv-search-pop" id="tvSearchPop">
          <div class="tv-search-inp-wrap">
            <input class="tv-search-inp" id="tvSearchInp" type="search" autocomplete="off" placeholder="输入股票名称或6位代码（如 四川长虹 / 600839）..." />
          </div>
          <div class="tv-search-list" id="tvSearchList"></div>
        </div>
      </div>
    `;

    bindCanvasEvents();
    renderDock();
    scheduleDraw();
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
  // 6. Canvas Interaction (Wheel Zoom, Drag Pan, Crosshair, Drawing Tools)
  // -------------------------------------------------------------------------
  function bindCanvasEvents() {
    const canvas = document.getElementById("tvChanCanvas");
    const stage = document.getElementById("tvChanStage");
    if (!canvas || !stage) return;

    if (stage._ro) stage._ro.disconnect();
    const ro = new ResizeObserver(() => scheduleDraw());
    ro.observe(stage);
    stage._ro = ro;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const L = ST.layout;
      const total = ST.result?.bars?.length || 0;
      if (!L || !total) return;
      const pos = getPos(e);
      const anchorRatio = Math.max(0, Math.min(1, (pos.x - L.padLeft) / L.plotW));
      const anchorIdx = ST.viewStart + anchorRatio * ST.viewCount;
      const factor = e.deltaY > 0 ? 1.15 : 0.87;
      const nextCount = Math.max(24, Math.min(total, Math.round(ST.viewCount * factor)));
      ST.viewCount = nextCount;
      ST.viewStart = Math.max(0, Math.min(total - nextCount, anchorIdx - anchorRatio * nextCount));
      scheduleDraw();
    }, { passive: false });

    canvas.addEventListener("pointerdown", (e) => {
      const L = ST.layout;
      if (!L) return;
      const pos = getPos(e);
      const idx = L.idxOfX(pos.x);
      const price = L.priceOfY(pos.y);

      if (ST.tool === "pan") {
        ST.isPanning = true;
        ST.panStartX = pos.x;
        ST.panStartView = ST.viewStart;
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      if (ST.tool === "hline") {
        getDrawings().push({ type: "hline", p1: price });
        ST.tool = "pan";
        renderShell();
        showToast(`已添加水平线 ${price.toFixed(2)}`);
        return;
      }

      // 2-point tools: trendline, box, measure
      if (!ST.draft) {
        ST.draft = { type: ST.tool, i1: idx, p1: price, i2: idx, p2: price };
        showToast("移动鼠标并再次点击确定终点", 2500);
        scheduleDraw();
      } else {
        ST.draft.i2 = idx;
        ST.draft.p2 = price;
        getDrawings().push(ST.draft);
        ST.draft = null;
        ST.tool = "pan";
        renderShell();
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const L = ST.layout;
      if (!L) return;
      const pos = getPos(e);
      ST.hoverX = pos.x;
      ST.hoverY = pos.y;
      ST.hoverIdx = L.idxOfX(pos.x);

      if (ST.isPanning) {
        const dx = pos.x - ST.panStartX;
        const deltaBars = dx / Math.max(1, L.stepX);
        const total = ST.result?.bars?.length || 0;
        ST.viewStart = Math.max(0, Math.min(Math.max(0, total - ST.viewCount), ST.panStartView - deltaBars));
      } else if (ST.draft) {
        ST.draft.i2 = L.idxOfX(pos.x);
        ST.draft.p2 = L.priceOfY(pos.y);
      }
      scheduleDraw();
    });

    const endPan = () => { ST.isPanning = false; };
    canvas.addEventListener("pointerup", endPan);
    canvas.addEventListener("pointercancel", endPan);
    canvas.addEventListener("pointerleave", () => {
      ST.isPanning = false;
      ST.hoverIdx = -1;
      ST.hoverY = -1;
      scheduleDraw();
    });

    canvas.addEventListener("dblclick", () => {
      const total = ST.result?.bars?.length || 0;
      if (!total) return;
      ST.viewCount = Math.min(total, 115);
      ST.viewStart = Math.max(0, total - ST.viewCount);
      scheduleDraw();
    });
  }

  // -------------------------------------------------------------------------
  // 7. Symbol Search Popover
  // -------------------------------------------------------------------------
  let _searchTimer = 0;
  function openSearchPop() {
    const pop = document.getElementById("tvSearchPop");
    const btn = document.getElementById("tvSymBtn");
    const inp = document.getElementById("tvSearchInp");
    if (!pop || !btn || !inp) return;
    const rect = btn.getBoundingClientRect();
    pop.style.left = `${Math.max(8, rect.left)}px`;
    pop.style.top = `${rect.bottom + 6}px`;
    pop.classList.add("open");
    inp.value = "";
    renderSearchItems("");
    setTimeout(() => inp.focus(), 20);
  }

  function closeSearchPop() {
    document.getElementById("tvSearchPop")?.classList.remove("open");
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
        ...DEFAULT_INDICES.map((x) => ({ code: x.code, name: x.name, sym: x.sym, isIdx: true, tag: "指数" })),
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

    // Search via LongMai's Eastmoney global search + local pool
    let res = [];
    try {
      if (getLM()?.apiGlobalSearch) {
        res = await getLM().apiGlobalSearch(q);
      }
    } catch {}
    if (!res.length && /^\d{6}$/.test(q)) {
      res = [{ Code: q, Name: q, SecurityTypeName: "A股" }];
    }
    listEl.innerHTML = res.length
      ? res.slice(0, 12).map((x) => {
          const c = String(x.Code || "").slice(-6);
          const nm = x.Name || c;
          const isIdx = String(x.SecurityTypeName || "").includes("指数");
          return `
            <div class="tv-search-item" data-tv-pick="${codeToSym(c, isIdx)}|${c}|${esc(nm)}|${isIdx ? 1 : 0}">
              <span><b>${esc(nm)}</b> <small>${c}</small></span>
              <small>${esc(x.SecurityTypeName || "A股")}</small>
            </div>
          `;
        }).join("")
      : `<div style="padding:14px;text-align:center;font-size:11.5px;color:var(--tv-ink-3);">未找到匹配标的</div>`;
  }

  // -------------------------------------------------------------------------
  // 8. Load Stock & Delegated Root Events
  // -------------------------------------------------------------------------
  async function loadStock(code, name = "", isIdx = false, tf = null) {
    const clean = String(code || "").replace(/\D/g, "").slice(-6);
    if (clean.length !== 6) return;
    ST.code = clean;
    ST.isIdx = !!isIdx;
    ST.sym = codeToSym(clean, ST.isIdx);
    if (name) ST.name = name;
    if (tf) ST.tf = tf;
    ST.draft = null;
    ST.loading = true;
    renderShell();

    const { bars, qt } = await fetchKlines(ST.sym, ST.tf, false);
    ST.loading = false;
    ST.qt = qt;
    if (qt?.name && (!name || name === clean)) ST.name = qt.name;
    runAnalysis(false);
    renderShell();
  }

  function bindRootOnce() {
    const root = document.getElementById("chanStudioRoot");
    if (!root || root._tvBound) return;
    root._tvBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#tvSymBtn")) {
        e.stopPropagation();
        const pop = document.getElementById("tvSearchPop");
        if (pop?.classList.contains("open")) closeSearchPop();
        else openSearchPop();
        return;
      }

      const pick = e.target.closest("[data-tv-pick]");
      if (pick) {
        const [sym, code, name, idxFlag] = pick.dataset.tvPick.split("|");
        closeSearchPop();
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
          renderShell();
          const { qt } = await fetchKlines(ST.sym, ST.tf, false);
          ST.loading = false;
          if (qt) ST.qt = qt;
          runAnalysis(false);
          renderShell();
        }
        return;
      }

      const biBtn = e.target.closest("[data-tv-bi]");
      if (biBtn) {
        ST.biMode = biBtn.dataset.tvBi;
        runAnalysis(true);
        renderShell();
        showToast(`已切换「${ST.biMode === "new" ? "新笔" : ST.biMode === "old" ? "老笔" : "灵敏笔"}」规则`);
        return;
      }

      const lBtn = e.target.closest("[data-tv-layer]");
      if (lBtn) {
        const id = lBtn.dataset.tvLayer;
        ST.layers[id] = !ST.layers[id];
        lBtn.classList.toggle("on", ST.layers[id]);
        scheduleDraw();
        return;
      }

      const tBtn = e.target.closest("[data-tv-tool]");
      if (tBtn) {
        ST.tool = tBtn.dataset.tvTool;
        ST.draft = null;
        renderShell();
        if (ST.tool !== "pan") {
          const hints = { trendline: "趋势线：点击起点与终点", hline: "水平线：在图表上单击价位", box: "手动中枢框：点击对角两点", measure: "测距尺：点击起点与终点测算涨跌幅" };
          showToast(hints[ST.tool] || "", 2600);
        }
        return;
      }

      const act = e.target.closest("[data-tv-act]");
      if (act) {
        const a = act.dataset.tvAct;
        if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; renderShell(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; renderShell(); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; renderShell(); }
        else if (a === "undo") {
          const arr = getDrawings();
          if (arr.length) { arr.pop(); scheduleDraw(); showToast("已撤销上一笔手绘"); }
        } else if (a === "clear") {
          getDrawings().length = 0;
          ST.draft = null;
          scheduleDraw();
          showToast("已清空当前手绘");
        }
        return;
      }

      const zBtn = e.target.closest("[data-tv-zoom]");
      if (zBtn) {
        const total = ST.result?.bars?.length || 0;
        if (!total) return;
        const z = zBtn.dataset.tvZoom;
        if (z === "in") {
          const next = Math.max(24, Math.round(ST.viewCount * 0.78));
          ST.viewStart = Math.min(total - next, ST.viewStart + (ST.viewCount - next));
          ST.viewCount = next;
        } else if (z === "out") {
          const next = Math.min(total, Math.round(ST.viewCount * 1.28));
          ST.viewStart = Math.max(0, ST.viewStart - (next - ST.viewCount));
          ST.viewCount = next;
        } else {
          ST.viewCount = Math.min(total, 115);
          ST.viewStart = Math.max(0, total - ST.viewCount);
        }
        scheduleDraw();
        return;
      }

      const dTab = e.target.closest("[data-tv-dtab]");
      if (dTab) {
        ST.dockTab = dTab.dataset.tvDtab;
        renderShell();
        return;
      }

      const fIdx = e.target.closest("[data-tv-focus-idx]");
      if (fIdx) {
        const targetIdx = parseInt(fIdx.dataset.tvFocusIdx, 10);
        const total = ST.result?.bars?.length || 0;
        if (Number.isFinite(targetIdx) && total) {
          ST.viewStart = Math.max(0, Math.min(total - ST.viewCount, targetIdx - Math.floor(ST.viewCount * 0.6)));
          ST.hoverIdx = targetIdx;
          scheduleDraw();
        }
        return;
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target && e.target.id === "tvSearchInp") {
        clearTimeout(_searchTimer);
        const val = e.target.value;
        _searchTimer = setTimeout(() => renderSearchItems(val), 180);
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#tvSearchPop") && !e.target.closest("#tvSymBtn")) {
        closeSearchPop();
      }
      if (e.target.closest("[data-star-code]") && ST.mounted && getLM()?.ST?.activeTab === "p06") {
        setTimeout(renderShell, 40);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ST.fullscreen) {
        ST.fullscreen = false;
        renderShell();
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
    if (!ST.mounted) {
      ST.mounted = true;
      // Pick today's #1 dragon if available, else default 600410 华胜天成
      const topDragon = (getLM()?.ST?.unifiedStocks || [])
        .filter((s) => s.isZT)
        .sort((a, b) => (b.lbc - a.lbc) || (b.fund - a.fund))[0];
      if (topDragon?.code) {
        loadStock(topDragon.code, topDragon.name, false);
      } else {
        loadStock("600410", "华胜天成", false);
      }
    } else {
      renderShell();
    }
  }

  window.LongMaiChanStudio = {
    onTabActivated,
    openStockInChan,
    loadStock,
    state: ST
  };
})();
