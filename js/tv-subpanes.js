/**
 * ============================================================================
 * 龙脉 LongMai v27.0 · Shared Dynamic Multi-Pane Indicator & Annotation Engine
 * ----------------------------------------------------------------------------
 * TradingView / Futu-Grade Multi-Subpane Architecture shared across:
 *   · 08 美股 (US Stocks)  · 06 缠论 (A-Share Chan)  · 07 择时 (A-Share Timing)
 * Features:
 *   1. Free Add / Remove / Reorder of unlimited simultaneous sub-panes (+ 指标)
 *   2. 9 Institutional & Chan Indicators: VOL / MACD背驰 / OBV资金吸筹 / RS强弱 /
 *      浮筹风险系数(12) / 区间震荡(多空搏杀) / ATR·BBW变盘压缩 / KDJ / RSI
 *   3. Draggable horizontal height splitters between main & every sub-pane (persisted)
 *   4. Smooth vertical scrolling when 3+ sub-panes are stacked (zero squishing)
 *   5. Per-pane Canvas Smart Auto-Annotation Overlay (背驰连线/倍量/吸筹/超卖/金叉)
 *   6. Direct per-canvas ResizeObserver (eliminates dead blank gaps forever!)
 *   7. 100% isolated chart per indicator -> ZERO hidden-series timescale pollution!
 * ============================================================================
 */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts || null;
  const TVC = () => window.LongMaiTVCore || null;

  const INDICATOR_DEFS = [
    { id: "vol",     name: "VOL 成交量",       short: "成交量",   defH: 112, desc: "量能柱 + MV5/MV20 均量线 · 自动标倍量/地量" },
    { id: "macd",    name: "MACD 缠论背驰",    short: "MACD",     defH: 156, desc: "缠论动力学核心 · 自动画底/顶背驰连线 + 面积衰减%" },
    { id: "obv",     name: "OBV 资金吸筹",     short: "OBV吸筹",  defH: 138, desc: "能量潮 + MA20 · 识别中枢下沿暗中吸筹 / 高位派发" },
    { id: "risk",    name: "浮筹风险系数(12)", short: "风险系数", defH: 146, desc: "短线超买(>75) / 超卖(<30) 风险水位与底背离标注" },
    { id: "rs",      name: "RS 相对强弱",      short: "RS强弱",   defH: 136, desc: "个股相对基准指数(QQQ/大盘)强弱 · 领先新高突破" },
    { id: "osc",     name: "区间震荡(多空搏杀)", short: "多空搏杀", defH: 138, desc: "0–100 多空摆动 · 冰点极弱(≤12) / 搏杀超买(≥85)" },
    { id: "atr_bbw", name: "ATR / BBW 变盘",   short: "变盘压缩", defH: 134, desc: "布林带宽压缩 + ATR波动率 · 捕捉中枢变盘爆发点" },
    { id: "kdj",     name: "KDJ 随机指标",     short: "KDJ",      defH: 134, desc: "K/D/J 三线 · 自动标低位金叉 / 高位死叉" },
    { id: "bias", name: "BIAS 乖离率", short: "BIAS", defH: 132, desc: "收盘价与 5、10、20 周期均线的偏离百分比" },
    { id: "rsi",     name: "RSI 强弱指数",     short: "RSI",      defH: 132, desc: "RSI6 / RSI12 · 自动标超卖反弹(30) / 超买回落(70)" }
  ];
  const DEF_MAP = new Map(INDICATOR_DEFS.map((d) => [d.id, d]));

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function fmtVol(v) {
    if (!Number.isFinite(v) || v <= 0) return "0";
    if (v >= 1e8) return (v / 1e8).toFixed(2) + "亿";
    if (v >= 1e4) return (v / 1e4).toFixed(1) + "万";
    return String(Math.round(v));
  }
  function fmtObv(v) {
    if (!Number.isFinite(v)) return "--";
    const s = v < 0 ? "-" : "";
    const a = Math.abs(v);
    if (a >= 1e9) return s + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return s + (a / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return s + (a / 1e3).toFixed(1) + "K";
    return s + Math.round(a);
  }
  function roundRect(ctx, x, y, w, h, r) {
    if (TVC()?.roundRect) { TVC().roundRect(ctx, x, y, w, h, r); return; }
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // --- Shared Math Engines (fallback-safe for ANY bar array) ---
  function calcSma(vals, p) {
    const out = new Array(vals.length).fill(null);
    let sum = 0;
    for (let i = 0; i < vals.length; i++) {
      sum += vals[i];
      if (i >= p) sum -= vals[i - p];
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  }
  function calcEma(vals, p) {
    const out = new Array(vals.length).fill(null);
    if (!vals.length) return out;
    const k = 2 / (p + 1);
    let e = vals[0];
    out[0] = e;
    for (let i = 1; i < vals.length; i++) { e = vals[i] * k + e * (1 - k); out[i] = e; }
    return out;
  }
  function calcMacd(closes) {
    const e12 = calcEma(closes, 12), e26 = calcEma(closes, 26);
    const dif = closes.map((_, i) => e12[i] - e26[i]);
    const dea = calcEma(dif, 9);
    const hist = dif.map((v, i) => (v - dea[i]) * 2);
    return { dif, dea, hist };
  }
  function calcObv(bars) {
    const n = bars.length;
    const obv = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const v = bars[i].v || 0;
      if (bars[i].c > bars[i - 1].c) obv[i] = obv[i - 1] + v;
      else if (bars[i].c < bars[i - 1].c) obv[i] = obv[i - 1] - v;
      else obv[i] = obv[i - 1];
    }
    return { obv, ma20: calcSma(obv, 20) };
  }
  function calcKdj(bars, p = 9) {
    const n = bars.length;
    const k = new Array(n).fill(50), d = new Array(n).fill(50), j = new Array(n).fill(50);
    for (let i = 0; i < n; i++) {
      let hi = -Infinity, lo = Infinity;
      for (let m = Math.max(0, i - p + 1); m <= i; m++) {
        if (bars[m].h > hi) hi = bars[m].h;
        if (bars[m].l < lo) lo = bars[m].l;
      }
      const rsv = hi > lo ? ((bars[i].c - lo) / (hi - lo)) * 100 : 50;
      k[i] = i === 0 ? rsv : (2 / 3) * k[i - 1] + (1 / 3) * rsv;
      d[i] = i === 0 ? k[i] : (2 / 3) * d[i - 1] + (1 / 3) * k[i];
      j[i] = 3 * k[i] - 2 * d[i];
    }
    return { k, d, j };
  }
  function calcRsi(closes, p) {
    const n = closes.length;
    const out = new Array(n).fill(50);
    let ag = 0, al = 0;
    for (let i = 1; i < n; i++) {
      const diff = closes[i] - closes[i - 1];
      const g = diff > 0 ? diff : 0, l = diff < 0 ? -diff : 0;
      if (i <= p) {
        ag += g / p; al += l / p;
        out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      } else {
        ag = (ag * (p - 1) + g) / p;
        al = (al * (p - 1) + l) / p;
        out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      }
    }
    return out;
  }
  function calcRiskCoeffFallback(closes) {
    const raw = calcRsi(closes, 12);
    return raw.map((v, i) => i < 2 ? v : (raw[i] * 0.55 + raw[i - 1] * 0.30 + raw[i - 2] * 0.15));
  }
  function calcOscFallback(bars) {
    const n = bars.length;
    const J = new Array(n).fill(50);
    for (let i = 0; i < n; i++) {
      let hi = -Infinity, lo = Infinity;
      for (let m = Math.max(0, i - 20); m <= i; m++) {
        if (bars[m].h > hi) hi = bars[m].h;
        if (bars[m].l < lo) lo = bars[m].l;
      }
      const rsv = hi > lo ? ((bars[i].c - lo) / (hi - lo)) * 100 : 50;
      J[i] = i === 0 ? rsv : (J[i - 1] * 0.65 + rsv * 0.35);
    }
    return { J };
  }
  function calcAtrBbw(bars) {
    const n = bars.length;
    const tr = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const prevC = i > 0 ? bars[i - 1].c : bars[i].o;
      tr[i] = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - prevC), Math.abs(bars[i].l - prevC));
    }
    const atr = calcSma(tr, 14);
    const atrPct = atr.map((v, i) => (v != null && bars[i].c > 0) ? (v / bars[i].c) * 100 : null);
    const closes = bars.map((b) => b.c);
    const mid = calcSma(closes, 20);
    const bbw = new Array(n).fill(null);
    for (let i = 19; i < n; i++) {
      let sq = 0;
      for (let m = i - 19; m <= i; m++) { const d = closes[m] - mid[i]; sq += d * d; }
      const sd = Math.sqrt(sq / 20);
      bbw[i] = mid[i] > 0 ? ((4 * sd) / mid[i]) * 100 : null;
    }
    return { atrPct, bbw };
  }

  // --- Chan Theory MACD Wave Divergence Detector (底背驰 / 顶背驰 + 柱体面积衰减%) ---
  function detectMacdDivergences(bars, macd) {
    const n = bars.length;
    if (n < 30) return { divs: [], zeroCross: [] };
    const { dif, dea, hist } = macd;
    const waves = [];
    let cur = null;
    for (let i = 1; i < n; i++) {
      const h = hist[i] || 0;
      const sign = h >= 0 ? 1 : -1;
      if (!cur || cur.sign !== sign) {
        if (cur && cur.len >= 3) waves.push(cur);
        cur = {
          sign, start: i, end: i, len: 1, area: Math.abs(h),
          extIdx: i, extDif: dif[i] || 0,
          pxLow: bars[i].l, pxLowIdx: i, pxHigh: bars[i].h, pxHighIdx: i
        };
      } else {
        cur.end = i; cur.len++; cur.area += Math.abs(h);
        if (sign === -1 && (dif[i] || 0) < cur.extDif) { cur.extDif = dif[i]; cur.extIdx = i; }
        if (sign === 1 && (dif[i] || 0) > cur.extDif) { cur.extDif = dif[i]; cur.extIdx = i; }
        if (bars[i].l < cur.pxLow) { cur.pxLow = bars[i].l; cur.pxLowIdx = i; }
        if (bars[i].h > cur.pxHigh) { cur.pxHigh = bars[i].h; cur.pxHighIdx = i; }
      }
    }
    if (cur && cur.len >= 3) waves.push(cur);

    const divs = [];
    const negW = waves.filter((w) => w.sign === -1);
    for (let i = 1; i < negW.length; i++) {
      const w1 = negW[i - 1], w2 = negW[i];
      if (w2.extIdx - w1.extIdx < 6 || w2.extIdx - w1.extIdx > 120) continue;
      const newLow = w2.pxLow <= w1.pxLow * 1.006;
      const difHigher = w2.extDif > w1.extDif * 0.92;
      const areaDrop = w1.area > 0 ? Math.round((1 - w2.area / w1.area) * 100) : 0;
      if (newLow && (difHigher || areaDrop >= 22) && areaDrop >= 12) {
        divs.push({
          type: "bull", i1: w1.extIdx, v1: w1.extDif, i2: w2.extIdx, v2: w2.extDif,
          label: `底背驰 -${Math.min(95, areaDrop)}%`, col: "#10B981"
        });
      }
    }
    const posW = waves.filter((w) => w.sign === 1);
    for (let i = 1; i < posW.length; i++) {
      const w1 = posW[i - 1], w2 = posW[i];
      if (w2.extIdx - w1.extIdx < 6 || w2.extIdx - w1.extIdx > 120) continue;
      const newHigh = w2.pxHigh >= w1.pxHigh * 0.994;
      const difLower = w2.extDif < w1.extDif * 0.94;
      const areaDrop = w1.area > 0 ? Math.round((1 - w2.area / w1.area) * 100) : 0;
      if (newHigh && (difLower || areaDrop >= 22) && areaDrop >= 12) {
        divs.push({
          type: "bear", i1: w1.extIdx, v1: w1.extDif, i2: w2.extIdx, v2: w2.extDif,
          label: `顶背驰 -${Math.min(95, areaDrop)}%`, col: "#EF4444"
        });
      }
    }

    const zeroCross = [];
    const absMax = Math.max(1e-6, ...dif.map((x) => Math.abs(x || 0)));
    for (let i = 2; i < n; i++) {
      const nearZero = Math.abs(dif[i] || 0) <= absMax * 0.25;
      if (!nearZero) continue;
      if (dif[i - 1] <= dea[i - 1] && dif[i] > dea[i]) {
        zeroCross.push({ idx: i, val: dif[i], side: "buy", label: "零轴金叉", col: "#F59E0B" });
      } else if (dif[i - 1] >= dea[i - 1] && dif[i] < dea[i]) {
        zeroCross.push({ idx: i, val: dif[i], side: "sell", label: "零轴死叉", col: "#38BDF8" });
      }
    }
    return { divs, zeroCross };
  }

  function pushLine(ser, bars, arr) {
    if (!ser) return;
    if (!bars?.length || !arr?.length) { ser.setData([]); return; }
    const pts = [];
    for (let i = 0; i < bars.length; i++) {
      const v = arr[i];
      // Keep the logical indices aligned with the price chart, including
      // early warm-up bars and dates missing from a comparison series.
      const time = bars[i]._tvTime;
      if (time) pts.push(Number.isFinite(v) ? {time, value:v} : {time});
    }
    ser.setData(pts);
  }

  // =========================================================================
  // DYNAMIC MULTI-PANE MANAGER FACTORY
  // =========================================================================
  function createManager(opts) {
    const {
      storageKey,
      stageEl,
      mainWrapEl,
      mainMountEl,
      subStackEl,
      mainChart,
      defaultPanes = ["vol", "macd"],
      allowedPanes = INDICATOR_DEFS.map((d) => d.id),
      showRsi24 = false,
      minBarSpacing = 0.06,
      getPalette,
      getColors, // () => ({ up, dn, greenUp, lightCanvas })
      getMainLayers, // optional () => [{ id, name, desc, group, on }]
      onToggleMainLayer, // optional (id) => void
      onMainPreset, // optional (presetKey: "clean"|"chan"|"full") => void
      onMainResize,
      onCrossIdx,
      onPanesChanged
    } = opts;

    const allowedSet = new Set(allowedPanes);
    const loadState = () => {
      try {
        const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
        if (raw && Array.isArray(raw.panes)) {
          return {
            panes: raw.panes.filter((id) => allowedSet.has(id)),
            mainHeight: Number.isFinite(raw.mainHeight) ? raw.mainHeight : null,
            paneHeights: raw.paneHeights && typeof raw.paneHeights === "object" ? raw.paneHeights : {},
            annotations: raw.annotations && typeof raw.annotations === "object" ? raw.annotations : {}
          };
        }
      } catch {}
      return { panes: defaultPanes.filter((id) => allowedSet.has(id)), mainHeight: null, paneHeights: {}, annotations: {} };
    };

    const S = loadState();
    const saveState = () => { try { localStorage.setItem(storageKey, JSON.stringify(S)); } catch {} };
    const isAnnotOn = (id) => S.annotations[id] !== false;

    const paneMap = new Map(); // id -> { id, wrap, header, hudEl, mount, overlay, splitter, chart, series, primaryKey, priceLines, ro }
    let ctxData = { bars: [], chanRes: null, tmRes: null, rsData: null, isMin: false, isIntraday: false, prevClose: 0 };
    let computed = {};
    let syncingRange = false;
    let ovRaf = 0;
    let mainSplitter = null;
    let mainRO = null;
    let stageRO = null;
    let pickerEl = null;

    // Make stage smoothly scrollable when multiple sub-panes are stacked
    stageEl.classList.add("tv-stage-scroll");

    // 1. Insert draggable splitter directly under Main Wrap
    mainSplitter = document.createElement("div");
    mainSplitter.className = "tv-pane-splitter";
    mainSplitter.title = "上下拖动调节主图高度（双击恢复自动铺满）";
    mainSplitter.innerHTML = `<span class="tv-split-grip"></span>`;
    mainWrapEl.insertAdjacentElement("afterend", mainSplitter);

    function bindSplitterDrag(splitterEl, targetEl, minH, maxH, onApplyH, onResetH) {
      let dragging = false, startY = 0, startH = 0;
      splitterEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        dragging = true;
        startY = e.clientY;
        startH = targetEl.getBoundingClientRect().height;
        splitterEl.classList.add("dragging");
        splitterEl.setPointerCapture?.(e.pointerId);
      });
      splitterEl.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const nh = Math.max(minH, Math.min(maxH, Math.round(startH + (e.clientY - startY))));
        onApplyH(nh);
      });
      const finish = (e) => {
        if (!dragging) return;
        dragging = false;
        splitterEl.classList.remove("dragging");
        try { splitterEl.releasePointerCapture?.(e.pointerId); } catch {}
        saveState();
      };
      splitterEl.addEventListener("pointerup", finish);
      splitterEl.addEventListener("pointercancel", finish);
      splitterEl.addEventListener("dblclick", () => { onResetH(); saveState(); });
    }

    bindSplitterDrag(
      mainSplitter, mainWrapEl, 220, 960,
      (nh) => { S.mainHeight = nh; applyLayoutHeights(); },
      () => { S.mainHeight = null; applyLayoutHeights(); }
    );

    // 2. Shift+Wheel anywhere on stage OR normal wheel on headers/splitters scrolls stage vertically!
    stageEl.addEventListener("wheel", (e) => {
      if (stageEl.scrollHeight <= stageEl.clientHeight + 2) return;
      const onChrome = e.target.closest(".tv-dyn-head, .tv-pane-splitter");
      if (e.shiftKey || onChrome) {
        stageEl.scrollTop += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });

    // 3. Direct ResizeObserver on mainMountEl (ROOT-CAUSE FIX for dead black gap!)
    mainRO = new ResizeObserver(() => {
      const w = mainMountEl.clientWidth, h = mainMountEl.clientHeight;
      if (w > 60 && h > 80) {
        try { mainChart.applyOptions({ width: w, height: h }); } catch {}
        if (onMainResize) onMainResize(w, h);
        scheduleOverlays();
      }
    });
    mainRO.observe(mainMountEl);

    // Also re-fit auto heights when the outer stage changes (e.g. Fullscreen toggle!)
    let _lastStageH = 0;
    stageRO = new ResizeObserver(() => {
      const sh = stageEl.clientHeight;
      if (sh > 160 && Math.abs(sh - _lastStageH) > 4) {
        _lastStageH = sh;
        applyLayoutHeights();
      }
    });
    stageRO.observe(stageEl);

    // Sync mainChart logical range -> all dynamic sub-panes
    mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRange || !range) return;
      syncingRange = true;
      paneMap.forEach((p) => {
        try { p.chart.timeScale().setVisibleLogicalRange(range); } catch {}
      });
      syncingRange = false;
      scheduleOverlays();
    });

    function applyLayoutHeights() {
      const stageH = Math.max(460, stageEl.clientHeight || 580);
      const compact = stageEl.closest(".tv-shell")?.classList.contains("simple-mode");
      const visiblePanes = compact ? S.panes.filter(id => id === "vol") : S.panes;
      paneMap.forEach(pane => {
        const visible = visiblePanes.includes(pane.id);
        pane.wrap.hidden = !visible;
        pane.splitter.style.display = visible ? "" : "none";
      });
      const splitterTotal = (visiblePanes.length > 0 ? 6 : 0) + visiblePanes.length * 6;
      let subSum = 0;
      visiblePanes.forEach((id) => {
        const def = DEF_MAP.get(id);
        const h = S.paneHeights[id] || def?.defH || 138;
        subSum += h;
        const p = paneMap.get(id);
        if (p) p.wrap.style.height = `${h}px`;
      });

      let mh;
      if (S.mainHeight != null) {
        mh = S.mainHeight;
      } else if (visiblePanes.length === 0) {
        mh = Math.max(360, stageH);
      } else if (visiblePanes.length <= 2) {
        // Fill exact viewport cleanly with zero dead gap!
        mh = Math.max(280, stageH - subSum - splitterTotal);
      } else {
        // 3+ sub-panes -> keep main chart generously tall and unlock smooth vertical scroll!
        mh = Math.max(350, Math.round(stageH * 0.54));
      }
      mainWrapEl.style.flex = "0 0 auto";
      mainWrapEl.style.height = `${mh}px`;
      mainSplitter.style.display = visiblePanes.length > 0 ? "flex" : "none";

      // Update time-axis visibility: ONLY the bottom-most pane shows X-axis dates/times!
      mainChart.applyOptions({ timeScale: { visible: visiblePanes.length === 0 } });
      visiblePanes.forEach((id, idx) => {
        const p = paneMap.get(id);
        if (!p) return;
        const isLast = idx === visiblePanes.length - 1;
        p.chart.applyOptions({
          timeScale: { visible: isLast, timeVisible: !!(ctxData.isMin || ctxData.isIntraday), secondsVisible: false }
        });
      });

      // Immediately sync TradingView canvas sizes (zero frame delay!)
      requestAnimationFrame(() => {
        const mw = mainMountEl.clientWidth, mht = mainMountEl.clientHeight;
        if (mw > 60 && mht > 80) {
          try { mainChart.applyOptions({ width: mw, height: mht }); } catch {}
          if (onMainResize) onMainResize(mw, mht);
        }
        paneMap.forEach((p) => {
          const pw = p.mount.clientWidth, ph = p.mount.clientHeight;
          if (pw > 60 && ph > 40) { try { p.chart.applyOptions({ width: pw, height: ph }); } catch {} }
        });
        scheduleOverlays();
      });
    }

    function createSubPaneInstance(id) {
      const lwc = LWC();
      const def = DEF_MAP.get(id);
      if (!lwc || !def) return null;
      const pal = getPalette();
      const h = S.paneHeights[id] || def.defH || 138;

      const wrap = document.createElement("div");
      wrap.className = "tv-dyn-pane";
      wrap.dataset.paneId = id;
      wrap.style.height = `${h}px`;

      wrap.innerHTML = `
        <div class="tv-dyn-head">
          <div class="tv-dyn-hl">
            <span class="tv-dyn-title">${esc(def.name)}</span>
            <span class="tv-dyn-hud"></span>
          </div>
          <div class="tv-dyn-acts">
            <button type="button" class="tv-dyn-btn ${isAnnotOn(id) ? "on" : ""}" data-dp-act="annot" title="开关该副图智能标注">标注</button>
            <button type="button" class="tv-dyn-btn" data-dp-act="up" title="上移">↑</button>
            <button type="button" class="tv-dyn-btn" data-dp-act="down" title="下移">↓</button>
            <button type="button" class="tv-dyn-btn tv-dyn-x" data-dp-act="close" title="关闭该副图">✕</button>
          </div>
        </div>
        <div class="tv-dyn-canvas-wrap">
          <div class="tv-dyn-mount"></div>
          <canvas class="tv-dyn-overlay"></canvas>
        </div>
      `;

      const splitter = document.createElement("div");
      splitter.className = "tv-pane-splitter";
      splitter.title = "上下拖动调节副图高度（双击恢复默认）";
      splitter.innerHTML = `<span class="tv-split-grip"></span>`;

      const mount = wrap.querySelector(".tv-dyn-mount");
      const overlay = wrap.querySelector(".tv-dyn-overlay");
      const hudEl = wrap.querySelector(".tv-dyn-hud");

      const W = Math.max(320, mainMountEl.clientWidth || stageEl.clientWidth || 800);
      const chart = lwc.createChart(mount, {
        width: W, height: Math.max(70, h - 24),
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        crosshair: {
          mode: lwc.CrosshairMode.Normal,
          vertLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg },
          horzLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg }
        },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 68, scaleMargins: { top: 0.16, bottom: 0.10 } },
        timeScale: { borderColor: pal.border, visible: false, rightOffset: 14, barSpacing: 7, minBarSpacing, timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      });

      const mkL = (color, lw = 1.4, dash = false) => chart.addLineSeries({
        color, lineWidth: lw, lineStyle: dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
        priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
      });

      const series = {};
      let primaryKey = "";
      if (id === "vol") {
        series.hist = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false });
        series.mv5 = mkL("#F59E0B", 1.25);
        series.mv20 = mkL("#38BDF8", 1.2);
        primaryKey = "hist";
      } else if (id === "macd") {
        series.hist = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
        series.dif = mkL("#F59E0B", 1.45);
        series.dea = mkL("#38BDF8", 1.35);
        primaryKey = "dif";
      } else if (id === "obv") {
        series.obv = mkL("#22D3EE", 1.75);
        series.ma20 = mkL("#F59E0B", 1.25, true);
        primaryKey = "obv";
      } else if (id === "rs") {
        series.rs = mkL("#38BDF8", 1.85);
        series.ma = mkL("#F59E0B", 1.25, true);
        primaryKey = "rs";
      } else if (id === "risk") {
        series.hist = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
        series.risk = mkL("#E879F9", 2.05);
        primaryKey = "risk";
      } else if (id === "osc") {
        series.oscJ = mkL("#E879F9", 2.0);
        primaryKey = "oscJ";
      } else if (id === "atr_bbw") {
        series.bbw = mkL("#A855F7", 1.75);
        series.atr = mkL("#F59E0B", 1.35, true);
        primaryKey = "bbw";
      } else if (id === "kdj") {
        series.k = mkL("#F59E0B", 1.35);
        series.d = mkL("#38BDF8", 1.35);
        series.j = mkL("#E879F9", 1.45);
        primaryKey = "k";
      } else if (id === "rsi") {
        series.r6 = mkL("#F59E0B", 1.45);
        series.r12 = mkL("#38BDF8", 1.3);
        if (showRsi24) series.r24 = mkL("#a89ac7", 1.2);
        primaryKey = "r6";
      } else if (id === "bias") {
        series.b5 = mkL("#c6a365", 1.4);
        series.b10 = mkL("#679ac8", 1.3);
        series.b20 = mkL("#a89ac7", 1.2);
        primaryKey = "b5";
      }

      // Synchronize timescale from this sub-pane -> mainChart + all sibling sub-panes
      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncingRange || !range) return;
        syncingRange = true;
        try { mainChart.timeScale().setVisibleLogicalRange(range); } catch {}
        paneMap.forEach((other) => {
          if (other.chart !== chart) { try { other.chart.timeScale().setVisibleLogicalRange(range); } catch {} }
        });
        syncingRange = false;
        scheduleOverlays();
      });

      // Synchronize crosshair movement
      chart.subscribeCrosshairMove((param) => {
        const bars = ctxData.bars;
        if (!bars.length) return;
        if (!param || param.logical == null || !param.point || param.point.x < 0) {
          if (onCrossIdx) onCrossIdx(-1, chart);
          clearCrosshairFromAll(chart);
          updateAllHuds(bars.length - 1);
          return;
        }
        const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
        if (onCrossIdx) onCrossIdx(idx, chart);
        syncCrosshairToSiblings(idx, chart);
        updateAllHuds(idx);
      });

      TVC()?.bindDblClickAutoScale?.(mount, chart, scheduleOverlays);

      const ro = new ResizeObserver(() => {
        const pw = mount.clientWidth, ph = mount.clientHeight;
        if (pw > 60 && ph > 40) {
          try { chart.applyOptions({ width: pw, height: ph }); } catch {}
          scheduleOverlays();
        }
      });
      ro.observe(mount);

      bindSplitterDrag(
        splitter, wrap, 92, 420,
        (nh) => { S.paneHeights[id] = nh; wrap.style.height = `${nh}px`; },
        () => { delete S.paneHeights[id]; applyLayoutHeights(); }
      );

      wrap.querySelector(".tv-dyn-acts").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-dp-act]");
        if (!btn) return;
        const a = btn.dataset.dpAct;
        if (a === "close") removePane(id);
        else if (a === "up") movePane(id, -1);
        else if (a === "down") movePane(id, 1);
        else if (a === "annot") {
          S.annotations[id] = !isAnnotOn(id);
          btn.classList.toggle("on", isAnnotOn(id));
          saveState();
          scheduleOverlays();
        }
      });

      return { id, wrap, hudEl, mount, overlay, splitter, chart, series, primaryKey, priceLines: [], ro };
    }

    function destroyPaneInstance(p) {
      if (!p) return;
      try { p.ro?.disconnect(); } catch {}
      try { p.chart?.remove(); } catch {}
      try { p.wrap?.remove(); } catch {}
      try { p.splitter?.remove(); } catch {}
    }

    function reconcileDom() {
      // Remove panes no longer in S.panes
      for (const [id, p] of Array.from(paneMap.entries())) {
        if (!S.panes.includes(id)) {
          destroyPaneInstance(p);
          paneMap.delete(id);
        }
      }
      // Create missing panes & ensure exact DOM order
      S.panes.forEach((id) => {
        let p = paneMap.get(id);
        if (!p) {
          p = createSubPaneInstance(id);
          if (p) paneMap.set(id, p);
        }
        if (p) {
          subStackEl.appendChild(p.wrap);
          subStackEl.appendChild(p.splitter);
        }
      });
      applyLayoutHeights();
      if (ctxData.bars.length) populateAllPanes(true);
      if (onPanesChanged) onPanesChanged([...S.panes]);
    }

    function addPane(id) {
      if (!allowedSet.has(id) || S.panes.includes(id)) return;
      S.panes.push(id);
      saveState();
      reconcileDom();
      // Sync newly added pane range immediately to mainChart
      const curRng = mainChart.timeScale().getVisibleLogicalRange();
      if (curRng) {
        const p = paneMap.get(id);
        try { p?.chart.timeScale().setVisibleLogicalRange(curRng); } catch {}
      }
    }

    function removePane(id) {
      S.panes = S.panes.filter((x) => x !== id);
      saveState();
      reconcileDom();
    }

    function movePane(id, dir) {
      const idx = S.panes.indexOf(id);
      const nxt = idx + dir;
      if (idx < 0 || nxt < 0 || nxt >= S.panes.length) return;
      [S.panes[idx], S.panes[nxt]] = [S.panes[nxt], S.panes[idx]];
      saveState();
      reconcileDom();
    }

    function togglePane(id) {
      if (S.panes.includes(id)) removePane(id);
      else addPane(id);
    }

    function setPreset(ids, resetH = false) {
      S.panes = ids.filter((id) => allowedSet.has(id));
      if (resetH) { S.mainHeight = null; S.paneHeights = {}; }
      saveState();
      reconcileDom();
    }

    function clearPanePriceLines(p) {
      const primary = p.series[p.primaryKey];
      (p.priceLines || []).forEach((pl) => { try { primary?.removePriceLine(pl); } catch {} });
      p.priceLines = [];
    }

    // Price-only observations have no intrabar range. Keep their close-based
    // studies, and suppress annotations that require a reliable high, low or flow.
    const missingRange = id => ctxData.sampled && ["kdj","osc","atr_bbw"].includes(id);
    function computeAllIndicators() {
      const bars = ctxData.bars;
      const n = bars.length;
      if (!n) { computed = {}; return; }
      const closes = bars.map((b) => b.c);
      const vols = bars.map((b) => b.v || 0);
      const R = ctxData.chanRes, TR = ctxData.tmRes;

      const mv5 = TR?.vol5 || calcSma(vols, 5);
      const mv20 = TR?.vol20 || calcSma(vols, 20);
      const macd = R?.ind?.hist ? { dif: R.ind.dif, dea: R.ind.dea, hist: R.ind.hist } : calcMacd(closes);
      const macdSig = ctxData.sampled ? null : detectMacdDivergences(bars, macd);
      const obv = calcObv(bars);
      const risk = TR?.riskCoeff || calcRiskCoeffFallback(closes);
      const osc = ctxData.sampled ? null : TR?.rangeOsc || calcOscFallback(bars);
      const atrBbw = ctxData.sampled ? null : calcAtrBbw(bars);
      const kdj = ctxData.sampled ? null : R?.ind?.kdj || calcKdj(bars, 9);
      const rsi = R?.ind?.rsi || { r6: calcRsi(closes, 6), r12: calcRsi(closes, 12), r24: showRsi24 ? calcRsi(closes, 24) : null };

      const bias = R?.ind?.bias;
      computed = { mv5, mv20, macd, macdSig, obv, risk, osc, atrBbw, kdj, rsi, bias };
    }

    function populatePane(p, keepView) {
      const lwc = LWC();
      const bars = ctxData.bars;
      const { up, dn } = getColors ? getColors() : { up: "#F23645", dn: "#089981" };
      clearPanePriceLines(p);

      if (!bars.length || missingRange(p.id)) {
        p.hudEl.textContent = "";
        const cv = p.overlay;
        if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
        Object.values(p.series).forEach((s) => { try { s.setData([]); } catch {} });
        return;
      }

      const id = p.id;
      if (id === "vol") {
        const pc = ctxData.prevClose || bars[0].c;
        p.series.hist.setData(bars.map((b, i) => {
          if (b.v == null) return {time: b._tvTime};
          const isUp = ctxData.isIntraday ? (i === 0 ? b.c >= pc : b.c >= bars[i - 1].c) : (b.c >= b.o);
          return { time: b._tvTime, value: b.v || 0, color: isUp ? `${up}B8` : `${dn}B8` };
        }));
        pushLine(p.series.mv5, bars, computed.mv5);
        pushLine(p.series.mv20, bars, computed.mv20);
      } else if (id === "macd") {
        const m = computed.macd;
        p.series.hist.setData(bars.map((b, i) => ({
          time: b._tvTime, value: m.hist[i] || 0,
          color: (m.hist[i] || 0) >= 0 ? "rgba(242,54,69,0.78)" : "rgba(8,153,129,0.78)"
        })));
        pushLine(p.series.dif, bars, m.dif);
        pushLine(p.series.dea, bars, m.dea);
      } else if (id === "obv") {
        pushLine(p.series.obv, bars, computed.obv.obv);
        pushLine(p.series.ma20, bars, computed.obv.ma20);
      } else if (id === "rs") {
        if (ctxData.rsData?.rs?.length) {
          pushLine(p.series.rs, bars, ctxData.rsData.rs);
          pushLine(p.series.ma, bars, ctxData.rsData.ma);
          if (lwc) {
            p.priceLines.push(p.series.rs.createPriceLine({ price: 100, color: "#94A3B8", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: "基准100" }));
          }
        } else {
          p.series.rs.setData([]); p.series.ma.setData([]);
        }
      } else if (id === "risk") {
        const rc = computed.risk;
        p.series.hist.setData(bars.map((b, i) => ({
          time: b._tvTime, value: rc[i] < 30 ? (30 - rc[i]) : 0,
          color: rc[i] < 30 ? "rgba(242,54,69,0.42)" : "rgba(0,0,0,0)"
        })));
        pushLine(p.series.risk, bars, rc);
        if (lwc) {
          [[80, "#3B82F6", "高位80"], [70, "#EF4444", "超买70"], [30, "#10B981", "超卖30"], [20, "#B45309", "底部20"]].forEach(([val, col, title]) => {
            p.priceLines.push(p.series.risk.createPriceLine({ price: val, color: col, lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title }));
          });
        }
      } else if (id === "osc") {
        pushLine(p.series.oscJ, bars, computed.osc.J);
        if (lwc) {
          [[100, "#10B981", "上线100"], [85, "#EF4444", "警戒85"], [0, "#B45309", "下线0"]].forEach(([val, col, title]) => {
            p.priceLines.push(p.series.oscJ.createPriceLine({ price: val, color: col, lineWidth: val === 85 ? 1.4 : 1, lineStyle: val === 85 ? lwc.LineStyle.Solid : lwc.LineStyle.Dashed, axisLabelVisible: true, title }));
          });
        }
      } else if (id === "atr_bbw") {
        pushLine(p.series.bbw, bars, computed.atrBbw.bbw);
        pushLine(p.series.atr, bars, computed.atrBbw.atrPct);
      } else if (id === "kdj") {
        pushLine(p.series.k, bars, computed.kdj.k);
        pushLine(p.series.d, bars, computed.kdj.d);
        pushLine(p.series.j, bars, computed.kdj.j);
        if (lwc) {
          [[80, "#EF4444", "80"], [20, "#10B981", "20"]].forEach(([val, col, title]) => {
            p.priceLines.push(p.series.k.createPriceLine({ price: val, color: col, lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: false, title }));
          });
        }
      } else if (id === "rsi") {
        pushLine(p.series.r6, bars, computed.rsi.r6);
        pushLine(p.series.r12, bars, computed.rsi.r12);
        pushLine(p.series.r24, bars, computed.rsi.r24);
        if (lwc) {
          [[70, "#EF4444", "70"], [30, "#10B981", "30"]].forEach(([val, col, title]) => {
            p.priceLines.push(p.series.r6.createPriceLine({ price: val, color: col, lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: false, title }));
          });
        }
      } else if (id === "bias") {
        for (const k of ["b5", "b10", "b20"]) pushLine(p.series[k], bars, computed.bias?.[k]);
        if (lwc) p.priceLines.push(p.series.b5.createPriceLine({price:0, color:"#8795a8", lineWidth:1, lineStyle:lwc.LineStyle.Dashed, axisLabelVisible:false}));
      }

      if (!keepView) TVC()?.resetPriceScale?.(p.chart);
    }

    function populateAllPanes(keepView = false) {
      computeAllIndicators();
      paneMap.forEach((p) => populatePane(p, keepView));
      updateAllHuds(Math.max(0, ctxData.bars.length - 1));
      scheduleOverlays();
    }

    function updateAllHuds(idx) {
      const bars = ctxData.bars;
      if (!bars.length) return;
      const i = Math.max(0, Math.min(bars.length - 1, idx));
      paneMap.forEach((p) => {
        if (!p.hudEl) return;
        const id = p.id;
        if (missingRange(id)) {
          p.hudEl.textContent = "采样分时缺少高低价，请切换到 K 线";
          return;
        }
        if (id === "vol") {
          const mv5 = computed.mv5?.[i], mv20 = computed.mv20?.[i];
          p.hudEl.innerHTML = `<span>量 <b>${bars[i].v == null ? "—" : fmtVol(bars[i].v)}</b></span>`
            + (mv5 != null ? `<span style="color:#F59E0B;">MV5 ${fmtVol(mv5)}</span>` : "")
            + (mv20 != null ? `<span style="color:#38BDF8;">MV20 ${fmtVol(mv20)}</span>` : "");
        } else if (id === "macd" && computed.macd) {
          const m = computed.macd;
          const hVal = m.hist[i] || 0;
          p.hudEl.innerHTML = `<span style="color:#F59E0B;">DIF ${(m.dif[i] || 0).toFixed(3)}</span> <span style="color:#38BDF8;">DEA ${(m.dea[i] || 0).toFixed(3)}</span> <span style="color:${hVal >= 0 ? "#F23645" : "#089981"};">柱 ${hVal.toFixed(3)}</span>`;
        } else if (id === "obv" && computed.obv) {
          const ov = computed.obv.obv[i], om = computed.obv.ma20[i];
          p.hudEl.innerHTML = `<span style="color:#22D3EE;">OBV ${fmtObv(ov)}</span>` + (om != null ? ` <span style="color:#F59E0B;">MA20 ${fmtObv(om)}</span>` : "");
        } else if (id === "rs") {
          const v = ctxData.rsData?.rs?.[i];
          p.hudEl.innerHTML = v != null
            ? `<span style="color:#38BDF8;font-weight:800;">RS ${v.toFixed(2)}</span> <span style="color:${v >= 100 ? "#10B981" : "#F59E0B"};">${v >= 100 ? "跑赢基准" : "弱于基准"}</span>`
            : `<span style="color:#94A3B8;">仅K线周期或非基准标的显示</span>`;
        } else if (id === "risk" && computed.risk) {
          const v = computed.risk[i] || 0;
          const tag = v <= 30 ? "超卖区" : v >= 75 ? "高危区" : "中性";
          p.hudEl.innerHTML = `<span style="color:#E879F9;font-weight:800;">${v.toFixed(1)}</span> <span style="color:${v <= 30 ? "#10B981" : v >= 75 ? "#EF4444" : "#94A3B8"};">${tag}</span>`;
        } else if (id === "osc" && computed.osc) {
          const v = computed.osc.J[i] || 0;
          p.hudEl.innerHTML = `<span style="color:#E879F9;font-weight:800;">J ${v.toFixed(1)}</span>`;
        } else if (id === "atr_bbw" && computed.atrBbw) {
          const b = computed.atrBbw.bbw[i], a = computed.atrBbw.atrPct[i];
          p.hudEl.innerHTML = `<span style="color:#A855F7;">BBW ${b != null ? b.toFixed(2) + "%" : "--"}</span> <span style="color:#F59E0B;">ATR ${a != null ? a.toFixed(2) + "%" : "--"}</span>`;
        } else if (id === "kdj" && computed.kdj) {
          p.hudEl.innerHTML = `<span style="color:#F59E0B;">K ${(computed.kdj.k[i] || 0).toFixed(1)}</span> <span style="color:#38BDF8;">D ${(computed.kdj.d[i] || 0).toFixed(1)}</span> <span style="color:#E879F9;">J ${(computed.kdj.j[i] || 0).toFixed(1)}</span>`;
        } else if (id === "rsi" && computed.rsi) {
          const keys = p.series.r24 ? ["r6","r12","r24"] : ["r6","r12"];
          p.hudEl.innerHTML = keys.map((k,j) => {
            const v = computed.rsi[k]?.[i];
            return `<span style="color:${["#F59E0B","#38BDF8","#a89ac7"][j]}">RSI${k.slice(1)} ${Number.isFinite(v) ? v.toFixed(1) : "—"}</span>`;
          }).join(" ");
        } else if (id === "bias") {
          p.hudEl.innerHTML = ["b5","b10","b20"].map((k,j) => {
            const v = computed.bias?.[k]?.[i];
            return `<span style="color:${["#c6a365","#679ac8","#a89ac7"][j]}">BIAS${k.slice(1)} ${Number.isFinite(v) ? v.toFixed(2)+"%" : "—"}</span>`;
          }).join(" ");
        }
      });
    }

    function syncCrosshairToSiblings(idx, skipChart = null) {
      const bars = ctxData.bars;
      if (!bars.length) return;
      const b = bars[idx];
      if (!b) return;
      paneMap.forEach((p) => {
        if (p.chart === skipChart) return;
        const ser = p.series[p.primaryKey];
        if (!ser) return;
        let val;
        if (p.id === "vol") val = b.v;
        else if (p.id === "macd") val = computed.macd?.dif?.[idx];
        else if (p.id === "obv") val = computed.obv?.obv?.[idx];
        else if (p.id === "rs") val = ctxData.rsData?.rs?.[idx];
        else if (p.id === "risk") val = computed.risk?.[idx];
        else if (p.id === "osc") val = computed.osc?.J?.[idx];
        else if (p.id === "atr_bbw") val = computed.atrBbw?.bbw?.[idx];
        else if (p.id === "kdj") val = computed.kdj?.k?.[idx];
        else if (p.id === "rsi") val = computed.rsi?.r6?.[idx];
        else if (p.id === "bias") val = computed.bias?.b5?.[idx];
        try {
          if (Number.isFinite(val)) p.chart.setCrosshairPosition(val, b._tvTime, ser);
          else p.chart.clearCrosshairPosition();
        } catch {}
      });
    }

    function clearCrosshairFromAll(skipChart = null) {
      paneMap.forEach((p) => {
        if (p.chart !== skipChart) { try { p.chart.clearCrosshairPosition(); } catch {} }
      });
    }

    // --- Smart Per-Pane Canvas Auto-Annotation Renderer ---
    function scheduleOverlays() {
      if (ovRaf) return;
      ovRaf = requestAnimationFrame(() => {
        ovRaf = 0;
        paneMap.forEach((p) => drawPaneOverlay(p));
      });
    }

    function drawPaneOverlay(p) {
      const cv = p.overlay;
      const wrap = p.mount;
      if (!cv || !wrap || !ctxData.bars.length) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = wrap.clientWidth, H = wrap.clientHeight;
      if (W < 80 || H < 40) return;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      }
      const ctx = cv.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (ctxData.sampled || !isAnnotOn(p.id)) return;

      const ts = p.chart.timeScale();
      const vr = ts.getVisibleLogicalRange();
      const primary = p.series[p.primaryKey];
      if (!vr || !primary) return;

      const bars = ctxData.bars;
      const start = Math.max(0, Math.floor(vr.from) - 1);
      const end = Math.min(bars.length - 1, Math.ceil(vr.to) + 1);
      const visN = Math.max(1, end - start + 1);
      const plotW = Math.max(80, W - 68);
      const xOf = (idx) => ts.logicalToCoordinate(idx);
      const yOf = (v) => primary.priceToCoordinate(v);

      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, plotW, H); ctx.clip();

      const placed = [];
      const overlaps = (x, y, w, h) => placed.some((b) => x < b.x + b.w + 4 && x + w + 4 > b.x && y < b.y + b.h + 2 && y + h + 2 > b.y);
      const pill = (x, y, txt, col, above = true) => {
        if (x == null || y == null || x < 8 || x > plotW - 10) return;
        ctx.font = "800 8.8px Inter, sans-serif";
        const pw = Math.max(26, ctx.measureText(txt).width + 9), ph = 14;
        const bx = Math.max(3, Math.min(plotW - pw - 3, x - pw / 2));
        const by = above ? Math.max(3, Math.min(H - ph - 3, y - ph - 5)) : Math.max(3, Math.min(H - ph - 3, y + 5));
        if (overlaps(bx, by, pw, ph)) return;
        placed.push({ x: bx, y: by, w: pw, h: ph });
        ctx.fillStyle = col;
        roundRect(ctx, bx, by, pw, ph, 4); ctx.fill();
        ctx.fillStyle = "#FFF"; ctx.textAlign = "center";
        ctx.fillText(txt, bx + pw / 2, by + 10);
      };

      const id = p.id;
      if (id === "macd" && computed.macdSig) {
        const { divs, zeroCross } = computed.macdSig;
        const visDivs = divs.filter((d) => d.i2 >= start && d.i1 <= end).slice(-8);
        for (const d of visDivs) {
          const x1 = xOf(d.i1), y1 = yOf(d.v1), x2 = xOf(d.i2), y2 = yOf(d.v2);
          if ([x1, y1, x2, y2].some((v) => v == null)) continue;
          ctx.strokeStyle = d.col; ctx.lineWidth = 1.7; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = d.col;
          ctx.beginPath(); ctx.arc(x1, y1, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x2, y2, 3.0, 0, Math.PI * 2); ctx.fill();
          pill(x2, y2, d.label, d.col, d.type === "bear");
        }
        if (visN <= 180) {
          zeroCross.filter((z) => z.idx >= start && z.idx <= end).slice(-6).forEach((z) => {
            pill(xOf(z.idx), yOf(z.val), z.label, z.col, z.side === "sell");
          });
        }
      } else if (id === "vol" && computed.mv20) {
        if (visN <= 260) {
          const cands = [];
          for (let i = Math.max(1, start); i <= end; i++) {
            const v = bars[i].v || 0, m20 = computed.mv20[i];
            if (!m20 || m20 <= 0) continue;
            if (v >= m20 * 2.15 && v >= (bars[i - 1].v || 0) * 1.75) {
              cands.push({ i, v, txt: "倍量", col: bars[i].c >= bars[i].o ? "#EF4444" : "#10B981" });
            } else if (visN <= 140 && v > 0 && v <= m20 * 0.42) {
              cands.push({ i, v, txt: "地量", col: "#0284C7" });
            }
          }
          cands.slice(-10).forEach((c) => pill(xOf(c.i), yOf(c.v), c.txt, c.col, true));
        }
      } else if (id === "obv" && computed.obv) {
        const { obv, ma20 } = computed.obv;
        const sigs = [];
        for (let i = Math.max(22, start); i <= end; i += 3) {
          let pLo = Infinity, pHi = -Infinity, oHi = -Infinity, oLo = Infinity;
          for (let k = i - 20; k < i; k++) {
            if (bars[k].l < pLo) pLo = bars[k].l;
            if (bars[k].h > pHi) pHi = bars[k].h;
            if (obv[k] > oHi) oHi = obv[k];
            if (obv[k] < oLo) oLo = obv[k];
          }
          if (bars[i].c <= pLo * 1.03 && obv[i] > oHi && obv[i] > (ma20[i] || 0)) {
            sigs.push({ i, v: obv[i], txt: "暗中吸筹", col: "#10B981", above: false });
          } else if (bars[i].c >= pHi * 0.99 && obv[i] < oHi * 0.96 && obv[i] < (ma20[i] || 0)) {
            sigs.push({ i, v: obv[i], txt: "拉高派发", col: "#EF4444", above: true });
          }
        }
        sigs.slice(-6).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, s.above));
      } else if (id === "rs" && ctxData.rsData?.rs) {
        const rs = ctxData.rsData.rs;
        const sigs = [];
        for (let i = Math.max(40, start); i <= end; i++) {
          if (rs[i] == null || rs[i] < 100) continue;
          let mx = -Infinity;
          for (let k = i - 40; k < i; k++) if (rs[k] != null && rs[k] > mx) mx = rs[k];
          if (rs[i] > mx && (rs[i - 1] == null || rs[i - 1] <= mx)) {
            sigs.push({ i, v: rs[i], txt: "RS领先新高", col: "#2563EB" });
          }
        }
        sigs.slice(-5).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, true));
      } else if (id === "risk" && computed.risk) {
        const rc = computed.risk;
        const sigs = [];
        for (let i = Math.max(2, start); i <= end - 1; i++) {
          if (rc[i] < 28 && rc[i] <= rc[i - 1] && rc[i] < rc[i + 1]) sigs.push({ i, v: rc[i], txt: "超卖底", col: "#10B981", above: false });
          else if (rc[i] > 76 && rc[i] >= rc[i - 1] && rc[i] > rc[i + 1]) sigs.push({ i, v: rc[i], txt: "高危顶", col: "#EF4444", above: true });
        }
        sigs.slice(-8).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, s.above));
      } else if (id === "osc" && computed.osc) {
        const J = computed.osc.J;
        const sigs = [];
        for (let i = Math.max(2, start); i <= end - 1; i++) {
          if (J[i] <= 12 && J[i] <= J[i - 1] && J[i] < J[i + 1]) sigs.push({ i, v: J[i], txt: "冰点极弱", col: "#10B981", above: false });
          else if (J[i] >= 85 && J[i] >= J[i - 1] && J[i] > J[i + 1]) sigs.push({ i, v: J[i], txt: "搏杀超买", col: "#EF4444", above: true });
        }
        sigs.slice(-8).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, s.above));
      } else if (id === "atr_bbw" && computed.atrBbw) {
        const bbw = computed.atrBbw.bbw;
        const sigs = [];
        for (let i = Math.max(60, start); i <= end - 1; i++) {
          if (bbw[i] == null) continue;
          let lo = Infinity, hi = -Infinity;
          for (let k = i - 60; k <= i; k++) {
            if (bbw[k] != null) { if (bbw[k] < lo) lo = bbw[k]; if (bbw[k] > hi) hi = bbw[k]; }
          }
          if (hi > lo && bbw[i] <= lo + (hi - lo) * 0.12 && bbw[i + 1] > bbw[i]) {
            sigs.push({ i, v: bbw[i], txt: "低波变盘", col: "#D97706" });
          }
        }
        sigs.slice(-5).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, false));
      } else if (id === "kdj" && computed.kdj) {
        const { k, d } = computed.kdj;
        const sigs = [];
        for (let i = Math.max(1, start); i <= end; i++) {
          if (k[i - 1] <= d[i - 1] && k[i] > d[i] && d[i] < 35) sigs.push({ i, v: k[i], txt: "低位金叉", col: "#10B981", above: false });
          else if (k[i - 1] >= d[i - 1] && k[i] < d[i] && d[i] > 68) sigs.push({ i, v: k[i], txt: "高位死叉", col: "#EF4444", above: true });
        }
        sigs.slice(-8).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, s.above));
      } else if (id === "rsi" && computed.rsi) {
        const r6 = computed.rsi.r6;
        const sigs = [];
        for (let i = Math.max(1, start); i <= end; i++) {
          if (r6[i - 1] < 30 && r6[i] >= 30) sigs.push({ i, v: r6[i], txt: "超卖反弹", col: "#10B981", above: false });
          else if (r6[i - 1] > 70 && r6[i] <= 70) sigs.push({ i, v: r6[i], txt: "超买回落", col: "#EF4444", above: true });
        }
        sigs.slice(-8).forEach((s) => pill(xOf(s.i), yOf(s.v), s.txt, s.col, s.above));
      }

      ctx.restore();
    }

    // --- Interactive Unified "⚙️ 自由指标配置" Picker (Main Overlays + Sub-Panes) ---
    let pickerTab = "sub"; // "main" | "sub"
    let pickerBackdrop = null;
    function closePicker() {
      pickerEl?.classList.remove("open");
      pickerBackdrop?.classList.remove("open");
    }
    function openPicker(anchorEl, initialTab = "") {
      if (!pickerEl) {
        pickerBackdrop = document.createElement("div");
        pickerBackdrop.className = "tv-ind-backdrop";
        pickerBackdrop.addEventListener("click", closePicker);
        document.body.appendChild(pickerBackdrop);

        pickerEl = document.createElement("div");
        pickerEl.className = "tv-ind-pop";
        document.body.appendChild(pickerEl);
        pickerEl.addEventListener("click", (e) => e.stopPropagation());
        document.addEventListener("keydown", e => {
          if (e.key === "Escape" && pickerEl.classList.contains("open")) {
            e.preventDefault();
            e.stopPropagation();
            closePicker();
          }
        }, true);
        document.addEventListener("click", (e) => {
          if (pickerEl.classList.contains("open") && !pickerEl.contains(e.target) && !e.target.closest("[data-ind-picker-btn]")) {
            closePicker();
          }
        });
      }

      const hasMain = typeof getMainLayers === "function" && typeof onToggleMainLayer === "function";
      if (initialTab === "main" && hasMain) pickerTab = "main";
      else if (initialTab === "sub") pickerTab = "sub";
      else if (!hasMain) pickerTab = "sub";

      const isLight = !!(getColors?.().lightCanvas);
      pickerEl.classList.toggle("is-light", isLight);

      const renderPickerBody = () => {
        const scrollTop = pickerEl.querySelector(".tv-ip-list")?.scrollTop || 0;
        const defs = INDICATOR_DEFS.filter(d => allowedSet.has(d.id)).map(d =>
          d.id === "rsi" && showRsi24 ? {...d, desc:"RSI6 / RSI12 / RSI24 · 相对强弱"} : d
        );
        const mainItems = hasMain ? (getMainLayers() || []) : [];
        const mainOnCnt = mainItems.filter((x) => x.on).length;

        const tabsHtml = hasMain ? `
          <div class="tv-ip-tabs">
            <button type="button" class="tv-ip-tab ${pickerTab === "main" ? "active" : ""}" data-ip-tab="main">主图图层 (${mainOnCnt}/${mainItems.length})</button>
            <button type="button" class="tv-ip-tab ${pickerTab === "sub" ? "active" : ""}" data-ip-tab="sub">副图指标 (${S.panes.length}/${defs.length})</button>
          </div>
        ` : "";

        let presetsHtml = "";
        let listHtml = "";

        if (pickerTab === "main" && hasMain) {
          presetsHtml = typeof onMainPreset === "function" ? `
            <div class="tv-ip-presets">
              <button type="button" data-ip-mpre="clean">纯净 K 线</button>
              <button type="button" data-ip-mpre="chan">缠论精简</button>
              <button type="button" data-ip-mpre="full">全量叠加</button>
            </div>
          ` : "";
          listHtml = mainItems.map((m) => `
            <button type="button" class="tv-ip-row ${m.on ? "on" : ""}" data-ip-main="${esc(m.id)}">
              <span class="tv-ip-chk">${m.on ? "✓" : ""}</span>
              <span class="tv-ip-meta">
                <b>${esc(m.name)}${m.tag ? ` <em class="tv-ip-tag">${esc(m.tag)}</em>` : ""}</b>
                <small>${esc(m.desc || "")}</small>
              </span>
            </button>
          `).join("");
        } else {
          presetsHtml = `
            <div class="tv-ip-presets">
              <button type="button" data-ip-pre="none">清空副图</button>
              <button type="button" data-ip-pre="min">极简(仅量)</button>
              <button type="button" data-ip-pre="chan">经典(量+MACD)</button>
              <button type="button" data-ip-pre="pro">四维共振</button>
              <button type="button" data-ip-pre="resetH">默认高度</button>
            </div>
          `;
          listHtml = defs.map((d) => {
            const on = S.panes.includes(d.id);
            return `
              <button type="button" class="tv-ip-row ${on ? "on" : ""}" data-ip-id="${d.id}">
                <span class="tv-ip-chk">${on ? "✓" : ""}</span>
                <span class="tv-ip-meta">
                  <b>${esc(d.name)}</b>
                  <small>${esc(d.desc)}</small>
                </span>
              </button>
            `;
          }).join("");
        }

        pickerEl.innerHTML = `
          <div class="tv-ip-head">
            <div>
              <b>指标与图层</b>
              <small>自动保存当前配置</small>
            </div>
            <button type="button" class="tv-ip-close">✕</button>
          </div>
          ${tabsHtml}
          ${presetsHtml}
          <div class="tv-ip-list">${listHtml}</div>
        `;

        pickerEl.querySelector(".tv-ip-list").scrollTop = scrollTop;
        pickerEl.querySelector(".tv-ip-close").onclick = closePicker;
        pickerEl.querySelectorAll("[data-ip-tab]").forEach((btn) => {
          btn.onclick = () => { pickerTab = btn.dataset.ipTab; renderPickerBody(); };
        });
        pickerEl.querySelectorAll("[data-ip-main]").forEach((btn) => {
          btn.onclick = () => { onToggleMainLayer(btn.dataset.ipMain); renderPickerBody(); };
        });
        pickerEl.querySelectorAll("[data-ip-mpre]").forEach((btn) => {
          btn.onclick = () => { onMainPreset?.(btn.dataset.ipMpre); renderPickerBody(); };
        });
        pickerEl.querySelectorAll("[data-ip-id]").forEach((btn) => {
          btn.onclick = () => { togglePane(btn.dataset.ipId); renderPickerBody(); };
        });
        pickerEl.querySelectorAll("[data-ip-pre]").forEach((btn) => {
          btn.onclick = () => {
            const p = btn.dataset.ipPre;
            if (p === "none") setPreset([], true);
            else if (p === "min") setPreset(["vol"], true);
            else if (p === "chan") setPreset(["vol", "macd"], true);
            else if (p === "pro") setPreset(["vol", "macd", "obv", "risk"], false);
            else if (p === "resetH") { S.mainHeight = null; S.paneHeights = {}; saveState(); applyLayoutHeights(); }
            renderPickerBody();
          };
        });
      };

      if (pickerEl.classList.contains("open") && !initialTab) { closePicker(); return; }
      renderPickerBody();
      if (window.innerWidth <= 768) {
        pickerEl.style.left = "";
        pickerEl.style.top = "";
        pickerBackdrop.classList.add("open");
      } else {
        const r = anchorEl.getBoundingClientRect();
        const pw = 368;
        const left = Math.max(10, Math.min(window.innerWidth - pw - 12, r.left));
        const top = Math.min(window.innerHeight - 460, r.bottom + 6);
        pickerEl.style.left = `${left}px`;
        pickerEl.style.top = `${Math.max(12, top)}px`;
      }
      pickerEl.classList.add("open");
    }

    // Initial mount of default/saved panes
    reconcileDom();

    return {
      getPanes: () => [...S.panes],
      addPane,
      removePane,
      togglePane,
      setPreset,
      openPicker,
      closePicker,
      setData(nextCtx, keepView = false) {
        ctxData = { ...ctxData, sampled:false, ...nextCtx };
        applyLayoutHeights();
        populateAllPanes(keepView);
      },
      updateRsData(rsData) {
        ctxData.rsData = rsData;
        const p = paneMap.get("rs");
        if (p) { populatePane(p, false); updateAllHuds(Math.max(0, ctxData.bars.length - 1)); scheduleOverlays(); }
      },
      updateLiveTick(bar) {
        if (!bar || !ctxData.bars.length) return;
        const volPane = paneMap.get("vol");
        if (volPane && bar.v == null) {
          try { volPane.series.hist.update({time:bar._tvTime}); } catch {}
          return;
        }
        if (volPane) {
          const { up, dn } = getColors ? getColors() : { up: "#F23645", dn: "#089981" };
          try { volPane.series.hist.update({ time: bar._tvTime, value: bar.v || 0, color: bar.c >= (bar.o ?? ctxData.bars.at(-2)?.c ?? bar.c) ? `${up}B8` : `${dn}B8` }); } catch {}
        }
      },
      syncRange(rng) {
        if (!rng) return;
        syncingRange = true;
        paneMap.forEach((p) => { try { p.chart.timeScale().setVisibleLogicalRange(rng); } catch {} });
        syncingRange = false;
        scheduleOverlays();
      },
      resetPriceScales() {
        paneMap.forEach((p) => TVC()?.resetPriceScale?.(p.chart));
        scheduleOverlays();
      },
      applyTheme(pal) {
        const o = {
          layout: { background: { color: pal.bg }, textColor: pal.text },
          grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
          crosshair: { vertLine: { color: pal.cross, labelBackgroundColor: pal.labelBg }, horzLine: { color: pal.cross, labelBackgroundColor: pal.labelBg } },
          rightPriceScale: { borderColor: pal.border }, timeScale: { borderColor: pal.border }
        };
        paneMap.forEach((p) => { try { p.chart.applyOptions(o); } catch {} });
        if (ctxData.bars.length && paneMap.has("vol")) populatePane(paneMap.get("vol"), true);
        scheduleOverlays();
      },
      onMainCross(idx) {
        if (idx < 0) { clearCrosshairFromAll(null); updateAllHuds(Math.max(0, ctxData.bars.length - 1)); }
        else { syncCrosshairToSiblings(idx, null); updateAllHuds(idx); }
      },
      relayout: applyLayoutHeights,
      redrawOverlays: scheduleOverlays,
      getActivePriceSeriesHint: () => null
    };
  }

  window.LongMaiSubPanes = {
    INDICATOR_DEFS,
    createManager
  };
})();
