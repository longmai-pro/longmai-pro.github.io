/**
 * ============================================================================
 * 龙脉 LongMai v25.0 · 07 择时 独立专业工作台 (TradingView LightweightCharts Core)
 * · 顶部可折叠「大势择时指挥舱」：六阶段定性 × 成交额四档 × 双温度计四象限 × 强弱对照
 * · 100% 官方 TradingView 60-120fps 引擎 × 锁死免疫自动Y轴 × ⊞ 双屏联动 × 双副图同显
 * · 原版三大公式：择时双均线(MA5/MA10) · 浮筹风险系数(RSI12-CM) · 区间震荡(多空搏杀 75/20/15)
 * · 右侧决策舱：⏱ 8项硬核诊断 | 📡 全池择时雷达 | 📊 5年真实回测 | 📋 每日复盘一键复制
 * ============================================================================
 */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts || null;
  const TVC = () => window.LongMaiTVCore || null;
  const TE = () => window.LongMaiTimingEngine || null;
  const CS = () => window.LongMaiChanStudio || null;
  const getLM = () => window.LM || null;

  const PREFS_KEY = "longmai_timing_v25_prefs";

  const BENCHMARKS = [
    { sym: "sh000001", code: "000001", name: "上证指数", short: "上证", isIdx: true },
    { sym: "sz399317", code: "399317", name: "国证A指(全A)", short: "全A", isIdx: true },
    { sym: "sz399006", code: "399006", name: "创业板指", short: "创业", isIdx: true },
    { sym: "sh000688", code: "000688", name: "科创50", short: "科创50", isIdx: true },
    { sym: "sh000680", code: "000680", name: "科创综指", short: "科创综", isIdx: true },
    { sym: "sh000905", code: "000905", name: "中证500", short: "中证500", isIdx: true },
    { sym: "sz399303", code: "399303", name: "国证2000", short: "微盘2000", isIdx: true },
    { sym: "syn_ths_hot", code: "syn_ths_hot", name: "同花顺热股前十", short: "热股前十", isIdx: true, isSyn: true },
    { sym: "syn_top_amt", code: "syn_top_amt", name: "昨/今成交前十", short: "成交前十", isIdx: true, isSyn: true }
  ];

  const TF_LIST = [
    { id: "m1", label: "1分" },
    { id: "m5", label: "5分" },
    { id: "m15", label: "15分" },
    { id: "m30", label: "30分", core: true },
    { id: "m60", label: "60分", core: true },
    { id: "day", label: "日线", core: true },
    { id: "week", label: "周线" }
  ];

  const SUB_TABS = [
    { id: "risk", label: "浮筹风险系数(12)", doc: "riskCoeff" },
    { id: "osc",  label: "区间震荡·多空搏杀", doc: "rangeOsc" },
    { id: "macd", label: "MACD顶背离", doc: "macdDiv" },
    { id: "vol",  label: "成交量·堆量", doc: "volHeap" }
  ];

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}; } catch { return {}; }
  }
  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        subTab: ST.subTab,
        dualSub: ST.dualSub,
        layers: ST.layers,
        lightCanvas: ST.lightCanvas,
        dashCollapsed: ST.dashCollapsed
      }));
    } catch {}
  }

  const saved = loadPrefs();
  const ST = {
    mounted: false,
    shellBuilt: false,
    sym: "sh000001",
    code: "000001",
    name: "上证指数",
    isIdx: true,
    isSyn: false,
    tf: "day",
    subTab: saved.subTab || "risk",
    dualSub: saved.dualSub !== false, // Default ON: Volume + Timing Factor dual sub-panes!
    dualScreen: false,
    dualTf: "m60",
    lightCanvas: !!saved.lightCanvas,
    dockOpen: true,
    dockTab: "diag", // diag | radar | backtest | review
    fullscreen: false,
    dashCollapsed: !!saved.dashCollapsed,
    activeDoc: null,
    layers: {
      ma5: true, ma10: true, ma20: false, prevLow: true, signals: true,
      ...(saved.layers || {})
    },
    loading: false,
    tvBars: [],
    qt: null,
    result: null,
    hoverIdx: -1,
    hitTargets: [],
    mktSnap: null,
    mktRegime: null,
    radarLoading: false,
    radarRows: []
  };

  const TV = {
    mainChart: null, volChart: null, facChart: null,
    candle: null, ma5: null, ma10: null, ma20: null,
    volHist: null, mv5: null, mv20: null,
    facLines: {}, facHist: null, priceLines: [], facPriceLines: [],
    ro: null
  };
  const DUAL = { chart: null, candle: null, ma5: null, ma10: null, ro: null, bars: [], res: null };

  let _ovRaf = 0, _searchTimer = 0, _toastTimer = 0;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fmtPx = (v) => (v == null || !Number.isFinite(+v)) ? "--" : (+v >= 1000 ? (+v).toFixed(1) : (+v).toFixed(2));

  function showToast(msg, ms = 2000) {
    const el = document.getElementById("tmToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.remove("show"), ms);
  }

  function getPalette() {
    return ST.lightCanvas
      ? { bg: "#FAFBFC", text: "#475569", grid: "rgba(15, 23, 42, 0.055)", border: "#CBD5E1", cross: "rgba(30, 41, 59, 0.45)", labelBg: "#0F172A" }
      : { bg: "#0E121B", text: "#8B95A7", grid: "rgba(42, 48, 64, 0.65)", border: "#232938", cross: "rgba(209, 212, 220, 0.45)", labelBg: "#2E3548" };
  }

  // --- Shared A-share Data Loader (reuses Chan Studio 7-year cache + synthetic baskets from LM18) ---
  async function loadKlines(sym, tf, force = false) {
    if (sym === "syn_ths_hot" || sym === "syn_top_amt") {
      const dm = window.LM18?.state?.dataMap;
      const item = dm?.get(sym);
      if (item?.bars?.length) {
        const bars = item.bars.map((b) => ({
          t: b.full || b.d, o: +b.o, c: +b.c, h: +b.h, l: +b.l, v: +(b.v || 1000), amt: +(b.amt || 0)
        }));
        return { bars, qt: { name: item.def?.name || ST.name, px: item.livePx || bars[bars.length - 1].c, pct: item.livePct || 0 } };
      }
      return { bars: [], qt: null };
    }
    if (CS()?.fetchKlines) return CS().fetchKlines(sym, tf, force);
    return { bars: [], qt: null };
  }

  // --- Top 4D Market Timing Snapshot Aggregator ---
  async function refreshMarketDashboard() {
    const lm = getLM();
    const dm = window.LM18?.state?.dataMap;
    const snapIdx = (id) => {
      const it = dm?.get(id);
      if (!it?.bars?.length) return null;
      const bars = it.bars;
      const last = bars[bars.length - 1];
      const px = it.livePx || last.c;
      const ma5 = last.ma5, ma10 = last.ma10;
      const rcArr = TE()?.computeRiskCoeff?.(bars.map((b) => ({ o: +b.o, c: +b.c })), 12);
      return {
        id, name: it.def?.name || id, px, pct: Number.isFinite(it.livePct) ? it.livePct : (last.pct || 0),
        aboveMa5: ma5 != null ? px >= ma5 : false,
        aboveMa10: ma10 != null ? px >= ma10 : false,
        risk: rcArr?.length ? rcArr[rcArr.length - 1] : null
      };
    };

    const sh = snapIdx("sh000001");
    const allA = snapIdx("sz399317");
    const cyb = snapIdx("sz399006");
    const kc50 = snapIdx("sh000688");
    const kcz = snapIdx("sh000680");
    const micro = snapIdx("sz399303");
    const thsHot = snapIdx("syn_ths_hot");
    const topAmt = snapIdx("syn_top_amt");

    // Fetch 中证500 quickly if not in LM18
    let zz500 = null;
    try {
      const r500 = await loadKlines("sh000905", "day", false);
      if (r500.bars.length >= 10) {
        const b = r500.bars;
        const last = b[b.length - 1], prev = b[b.length - 2];
        const m5 = b.slice(-5).reduce((s, x) => s + x.c, 0) / 5;
        const m10 = b.slice(-10).reduce((s, x) => s + x.c, 0) / 10;
        zz500 = {
          id: "sh000905", name: "中证500", px: last.c,
          pct: prev?.c ? +(((last.c / prev.c) - 1) * 100).toFixed(2) : 0,
          aboveMa5: last.c >= m5, aboveMa10: last.c >= m10
        };
      }
    } catch {}

    // Live market total turnover in 万亿 from LM.ST (sseBars + szaBars amt are in 亿元)
    const st = lm?.ST || {};
    const daySum = lm?.getDaySummary?.(st.selectedYmd || st.latestYmd);
    const ymd = st.selectedYmd || st.latestYmd;
    const sseBars = st.sseBars || [];
    const szaBars = st.szaBars || [];
    const sseB = (ymd && sseBars.find((b) => b.ymd === ymd)) || sseBars[sseBars.length - 1];
    const szaB = (ymd && szaBars.find((b) => b.ymd === ymd)) || szaBars[szaBars.length - 1];
    let turnoverWanYi = 0;
    if (sseB?.amt > 0 && szaB?.amt > 0) turnoverWanYi = (sseB.amt + szaB.amt) / 10000;
    else if (st.totalAmtYi > 0) turnoverWanYi = st.totalAmtYi / 10000;

    // Fallback: parse live KPI / compact ticker text if present
    if (!turnoverWanYi) {
      const kpiTxt = (document.getElementById("compactTicker")?.innerText || document.getElementById("kpiRow")?.innerText || "").match(/([\d.]+)\s*万亿/);
      if (kpiTxt) turnoverWanYi = parseFloat(kpiTxt[1]) || 0;
    }

    const mkt = {
      dateStr: st.selectedYmd ? `${st.selectedYmd.slice(0, 4)}-${st.selectedYmd.slice(4, 6)}-${st.selectedYmd.slice(6, 8)}` : new Date().toISOString().slice(0, 10),
      sh, allA, cyb, kc50, kcz, zz500, micro, thsHot, topAmt,
      turnoverWanYi: +turnoverWanYi.toFixed(2),
      zt: daySum?.ztTotal ?? 0,
      dt: daySum?.dtTotal ?? 0,
      shRisk: sh?.risk ?? null,
      allARisk: allA?.risk ?? null
    };
    ST.mktSnap = mkt;
    ST.mktRegime = TE()?.evaluateMarketRegime?.(mkt) || null;
    renderMarketDashboard();
    if (ST.dockTab === "review") renderDock();
    // Auto-retry cleanly if LM18 synthetic thermometers (热股前十 / 成交前十) are still hydrating
    if ((!mkt.thsHot || !mkt.topAmt || !mkt.turnoverWanYi) && (ST._dashRetry || 0) < 3) {
      ST._dashRetry = (ST._dashRetry || 0) + 1;
      clearTimeout(ST._dashRetryTimer);
      ST._dashRetryTimer = setTimeout(() => {
        if (getLM()?.ST?.activeTab === "p07") refreshMarketDashboard();
      }, 2600);
    } else if (mkt.thsHot && mkt.topAmt) {
      ST._dashRetry = 0;
    }
  }

  function renderMarketDashboard() {
    const host = document.getElementById("tmDashGrid");
    if (!host) return;
    const mkt = ST.mktSnap, reg = ST.mktRegime;
    if (!mkt || !reg) {
      host.innerHTML = `<div class="tm-dash-loading">正在同步大势四维择时数据（指数方向 · 两市量能 · 双温度计 · 浮筹风险系数）...</div>`;
      return;
    }

    const chip = (it, code, sym, short) => {
      const pct = it?.pct ?? null;
      const cls = pct == null ? "" : (pct >= 0 ? "up" : "dn");
      const m5 = it ? (it.aboveMa5 ? "5线↑" : "5线↓") : "--";
      return `
        <button type="button" class="tm-idx-chip ${ST.sym === sym ? "active" : ""}" data-tm-pick="${sym}|${code}|${it?.name || short}|1|0">
          <span class="tm-ic-name">${short}</span>
          <span class="tm-ic-pct ${cls}">${pct != null ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "--"}</span>
          <span class="tm-ic-ma ${it?.aboveMa5 ? "ok" : "bad"}">${m5}</span>
        </button>
      `;
    };

    const tiers = ["<2万亿 休息", "2-2.5万 局部", "2.5-3万 容量", "≥3万 主升"];
    host.innerHTML = `
      <div class="tm-bento-card tm-bento-stage ${reg.tone}">
        <div class="tm-bc-top">
          <span class="tm-bc-k">大势阶段定性</span>
          <span class="tm-pos-pill ${reg.tone}">建议仓位 ${esc(reg.pos)}</span>
        </div>
        <div class="tm-stage-title">${esc(reg.stage)}</div>
        <div class="tm-stage-desc">${esc(reg.action)}</div>
      </div>

      <div class="tm-bento-card">
        <div class="tm-bc-top">
          <span class="tm-bc-k">两市绝对成交额四档</span>
          <span class="tm-bc-val ${reg.volTier.tone}">${mkt.turnoverWanYi > 0 ? `${mkt.turnoverWanYi.toFixed(2)} 万亿` : "同步中"}</span>
        </div>
        <div class="tm-vol-bar">
          ${tiers.map((t, i) => `<div class="tm-vb-seg ${i === reg.volTier.idx ? `on ${reg.volTier.tone}` : ""}">${t}</div>`).join("")}
        </div>
        <div class="tm-stage-desc">${esc(reg.volTier.advice)}</div>
      </div>

      <div class="tm-bento-card">
        <div class="tm-bc-top">
          <span class="tm-bc-k">双温度计四象限</span>
          <span class="tm-pos-pill ${reg.thermo.tone}">${esc(reg.thermo.quad)}</span>
        </div>
        <div class="tm-thermo-row">
          <button type="button" class="tm-th-pill ${mkt.topAmt?.aboveMa5 ? "ok" : "bad"}" data-tm-pick="syn_top_amt|syn_top_amt|成交额前十中军|1|1">
            <span>昨/今成交前十</span>
            <b>${mkt.topAmt ? `${mkt.topAmt.pct >= 0 ? "+" : ""}${mkt.topAmt.pct.toFixed(2)}% · ${mkt.topAmt.aboveMa5 ? "5线上" : "5线下"}` : "待合成"}</b>
          </button>
          <button type="button" class="tm-th-pill ${mkt.thsHot?.aboveMa5 ? "ok" : "bad"}" data-tm-pick="syn_ths_hot|syn_ths_hot|同花顺热股前十|1|1">
            <span>人气热股前十</span>
            <b>${mkt.thsHot ? `${mkt.thsHot.pct >= 0 ? "+" : ""}${mkt.thsHot.pct.toFixed(2)}% · ${mkt.thsHot.aboveMa5 ? "5线上" : "5线下"}` : "待合成"}</b>
          </button>
        </div>
        <div class="tm-stage-desc">${esc(reg.thermo.title)} · ${esc(reg.thermo.desc)}</div>
      </div>

      <div class="tm-bento-card">
        <div class="tm-bc-top">
          <span class="tm-bc-k">强弱对照 · 风险系数</span>
          <span class="tm-bc-sub">${esc(reg.shVsAllA)}</span>
        </div>
        <div class="tm-idx-grid">
          ${chip(mkt.sh, "000001", "sh000001", "上证")}
          ${chip(mkt.allA, "399317", "sz399317", "全A")}
          ${chip(mkt.cyb, "399006", "sz399006", "创业")}
          ${chip(mkt.kc50, "000688", "sh000688", "科创50")}
          ${chip(mkt.zz500, "000905", "sh000905", "中证500")}
          ${chip(mkt.micro, "399303", "sz399303", "微盘")}
        </div>
      </div>
    `;
  }

  // --- TradingView Multi-Pane Initialization ---
  function initCharts() {
    const lwc = LWC();
    const mMount = document.getElementById("tmMainMount");
    const vMount = document.getElementById("tmVolMount");
    const fMount = document.getElementById("tmFacMount");
    const stage = document.getElementById("tmStage");
    if (!lwc || !mMount || !vMount || !fMount || !stage || TV.mainChart) return;

    const pal = getPalette();
    const W = Math.max(320, mMount.clientWidth || stage.clientWidth || 840);
    const H1 = Math.max(220, mMount.clientHeight || 360);
    const H2 = Math.max(70, vMount.clientHeight || 96);
    const H3 = Math.max(105, fMount.clientHeight || 138);

    const common = {
      layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10.2 },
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

    const mainChart = lwc.createChart(mMount, {
      ...common, width: W, height: H1,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.14 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 16, barSpacing: 8, minBarSpacing: 0.45 }
    });
    const volChart = lwc.createChart(vMount, {
      ...common, width: W, height: H2,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.24, bottom: 0.04 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 16, barSpacing: 8, minBarSpacing: 0.45 }
    });
    const facChart = lwc.createChart(fMount, {
      ...common, width: W, height: H3,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.16, bottom: 0.10 } },
      timeScale: { borderColor: pal.border, visible: true, rightOffset: 16, barSpacing: 8, minBarSpacing: 0.45, timeVisible: true, secondsVisible: false }
    });

    const candle = mainChart.addCandlestickSeries({ upColor: "#F23645", downColor: "#089981", borderVisible: false, wickUpColor: "#F23645", wickDownColor: "#089981" });
    const mkLine = (ch, color, lw = 1.6, dash = false) => ch.addLineSeries({
      color, lineWidth: lw, lineStyle: dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });

    // Authentic Timing Dual Moving Averages (MA5 thick lifeline + MA10 resonance + optional MA20)
    const ma5 = mkLine(mainChart, ST.lightCanvas ? "#111827" : "#F8FAFC", 2.3);
    const ma10 = mkLine(mainChart, "#F59E0B", 1.75);
    const ma20 = mkLine(mainChart, "#38BDF8", 1.35, true);

    // Middle Volume Pane
    const volHist = volChart.addHistogramSeries({ priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false });
    const mv5 = mkLine(volChart, "#F59E0B", 1.3);
    const mv20 = mkLine(volChart, "#38BDF8", 1.25);

    // Bottom Factor Pane (switches seamlessly across RiskCoeff / RangeOsc / MACD / Vol)
    const facHist = facChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
    const facLines = {
      risk: mkLine(facChart, "#E879F9", 2.2),
      oscJ: mkLine(facChart, "#E879F9", 2.1),
      dif:  mkLine(facChart, "#F59E0B", 1.45),
      dea:  mkLine(facChart, "#38BDF8", 1.4),
      volL: mkLine(facChart, "#F59E0B", 1.35),
      vol20: mkLine(facChart, "#38BDF8", 1.25)
    };

    // 3-Way Synchronized Time Scale!
    let syncing = false;
    const syncRangeFrom = (src) => (range) => {
      if (syncing || !range) return;
      syncing = true;
      try {
        [mainChart, volChart, facChart].forEach((c) => {
          if (c !== src) c.timeScale().setVisibleLogicalRange(range);
        });
      } catch {}
      syncing = false;
      scheduleOverlay();
    };
    mainChart.timeScale().subscribeVisibleLogicalRangeChange(syncRangeFrom(mainChart));
    volChart.timeScale().subscribeVisibleLogicalRangeChange(syncRangeFrom(volChart));
    facChart.timeScale().subscribeVisibleLogicalRangeChange(syncRangeFrom(facChart));

    // Crosshair Sync + HUD + Hover Card
    const onCross = (src, isMain) => (param) => {
      const bars = ST.tvBars;
      if (!bars.length) return;
      if (!param || param.logical == null || !param.point || param.point.x < 0) {
        ST.hoverIdx = -1;
        [mainChart, volChart, facChart].forEach((c) => { if (c !== src) try { c.clearCrosshairPosition(); } catch {} });
        updateHuds(bars.length - 1);
        hideHoverCard();
        return;
      }
      const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
      ST.hoverIdx = idx;
      const b = bars[idx];
      try {
        if (src !== mainChart) mainChart.setCrosshairPosition(b.c, b._tvTime, candle);
        if (src !== volChart) volChart.setCrosshairPosition(b.v || 0, b._tvTime, volHist);
        if (src !== facChart) facChart.setCrosshairPosition(getFacVal(idx), b._tvTime, getPrimaryFacSeries());
      } catch {}
      updateHuds(idx);
      if (isMain) checkHover(param.point.x, param.point.y);
      else hideHoverCard();
    };
    mainChart.subscribeCrosshairMove(onCross(mainChart, true));
    volChart.subscribeCrosshairMove(onCross(volChart, false));
    facChart.subscribeCrosshairMove(onCross(facChart, false));

    // Double-click right axis to snap autoScale back on!
    TVC()?.bindDblClickAutoScale?.(mMount, mainChart, scheduleOverlay);
    TVC()?.bindDblClickAutoScale?.(vMount, volChart);
    TVC()?.bindDblClickAutoScale?.(fMount, facChart, scheduleOverlay);

    const ro = new ResizeObserver(() => {
      const w = mMount.clientWidth;
      if (w > 60) {
        mainChart.applyOptions({ width: w, height: Math.max(180, mMount.clientHeight) });
        if (vMount.clientHeight > 30) volChart.applyOptions({ width: w, height: vMount.clientHeight });
        if (fMount.clientHeight > 60) facChart.applyOptions({ width: w, height: fMount.clientHeight });
        scheduleOverlay();
      }
    });
    ro.observe(stage);

    TV.mainChart = mainChart; TV.volChart = volChart; TV.facChart = facChart;
    TV.candle = candle; TV.ma5 = ma5; TV.ma10 = ma10; TV.ma20 = ma20;
    TV.volHist = volHist; TV.mv5 = mv5; TV.mv20 = mv20;
    TV.facHist = facHist; TV.facLines = facLines; TV.ro = ro;
  }

  function getPrimaryFacSeries() {
    if (ST.subTab === "risk") return TV.facLines.risk;
    if (ST.subTab === "osc") return TV.facLines.oscJ;
    if (ST.subTab === "macd") return TV.facLines.dif;
    return TV.facHist;
  }
  function getFacVal(idx) {
    const r = ST.result;
    if (!r) return 0;
    if (ST.subTab === "risk") return r.riskCoeff[idx] ?? 50;
    if (ST.subTab === "osc") return r.rangeOsc.J[idx] ?? 50;
    if (ST.subTab === "macd") return r.macd.dif[idx] ?? 0;
    return ST.tvBars[idx]?.v || 0;
  }

  function pushLine(ser, bars, arr) {
    if (!ser || !arr) return;
    const pts = [];
    for (let i = 0; i < bars.length; i++) {
      const v = arr[i];
      if (v != null && Number.isFinite(v)) pts.push({ time: bars[i]._tvTime, value: v });
    }
    ser.setData(pts);
  }

  function applyFactorMode() {
    if (!TV.facChart || !LWC()) return;
    const lwc = LWC();
    const sp = ST.subTab;

    // Clear old factor reference lines
    TV.facPriceLines.forEach((pl) => {
      try { TV.facLines.risk?.removePriceLine(pl); } catch {}
      try { TV.facLines.oscJ?.removePriceLine(pl); } catch {}
      try { TV.facLines.dif?.removePriceLine(pl); } catch {}
    });
    TV.facPriceLines = [];

    TV.facLines.risk.applyOptions({ visible: sp === "risk" });
    TV.facLines.oscJ.applyOptions({ visible: sp === "osc" });
    TV.facLines.dif.applyOptions({ visible: sp === "macd" });
    TV.facLines.dea.applyOptions({ visible: sp === "macd" });
    TV.facLines.volL.applyOptions({ visible: sp === "vol" });
    TV.facLines.vol20.applyOptions({ visible: sp === "vol" });
    TV.facHist.applyOptions({ visible: sp === "macd" || sp === "vol" || sp === "risk" });

    if (ST.result && ST.tvBars.length) {
      const bars = ST.tvBars, r = ST.result;
      if (sp === "risk") {
        // Exact oversold red fill when riskCoeff < 30!
        TV.facHist.setData(bars.map((b, i) => ({
          time: b._tvTime,
          value: r.riskCoeff[i] < 30 ? (30 - r.riskCoeff[i]) : 0,
          color: r.riskCoeff[i] < 30 ? "rgba(242, 54, 69, 0.42)" : "rgba(0,0,0,0)"
        })));
        const addPL = (p, col, title, dash = false) => TV.facPriceLines.push(TV.facLines.risk.createPriceLine({
          price: p, color: col, lineWidth: p === 30 || p === 70 ? 1.2 : 1,
          lineStyle: dash ? lwc.LineStyle.Dotted : lwc.LineStyle.Dashed, axisLabelVisible: true, title
        }));
        addPL(80, "#3B82F6", "高位80", true);
        addPL(70, "#EF4444", "超买70");
        addPL(30, "#10B981", "超卖30");
        addPL(20, "#B45309", "底部20", true);
      } else if (sp === "osc") {
        const addPL = (p, col, title) => TV.facPriceLines.push(TV.facLines.oscJ.createPriceLine({
          price: p, color: col, lineWidth: p === 85 ? 1.4 : 1.1,
          lineStyle: p === 85 ? lwc.LineStyle.Solid : lwc.LineStyle.Dashed, axisLabelVisible: true, title
        }));
        addPL(100, "#10B981", "上线100");
        addPL(85, "#EF4444", "警戒85");
        addPL(0, "#B45309", "下线0");
      } else if (sp === "macd") {
        TV.facHist.setData(bars.map((b, i) => ({
          time: b._tvTime, value: r.macd.hist[i] || 0,
          color: (r.macd.hist[i] || 0) >= 0 ? "rgba(242, 54, 69, 0.78)" : "rgba(8, 153, 129, 0.78)"
        })));
      } else if (sp === "vol") {
        TV.facHist.setData(bars.map((b) => ({
          time: b._tvTime, value: b.v || 0,
          color: b.c >= b.o ? "rgba(242, 54, 69, 0.72)" : "rgba(8, 153, 129, 0.72)"
        })));
      }
    }

    TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
    updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
    scheduleOverlay();
  }

  function applyTheme() {
    const pal = getPalette();
    const opts = {
      layout: { background: { color: pal.bg }, textColor: pal.text },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      crosshair: { vertLine: { color: pal.cross, labelBackgroundColor: pal.labelBg }, horzLine: { color: pal.cross, labelBackgroundColor: pal.labelBg } },
      rightPriceScale: { borderColor: pal.border },
      timeScale: { borderColor: pal.border }
    };
    TV.mainChart?.applyOptions(opts);
    TV.volChart?.applyOptions(opts);
    TV.facChart?.applyOptions(opts);
    DUAL.chart?.applyOptions(opts);
    const ma5Col = ST.lightCanvas ? "#111827" : "#F8FAFC";
    TV.ma5?.applyOptions({ color: ma5Col });
    DUAL.ma5?.applyOptions({ color: ma5Col });
    scheduleOverlay();
  }

  function runTimingAnalysis(rawBars, keepView = false) {
    if (!rawBars?.length || !TE()) {
      ST.tvBars = []; ST.result = null; renderDock(); return;
    }
    const isMin = ST.tf.startsWith("m");
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(rawBars, isMin) : rawBars;
    ST.tvBars = tvBars;
    ST.result = TE().analyze(tvBars, { isMin, isUS: false });

    initCharts();
    if (TV.mainChart && TV.candle && ST.result) {
      // Clear stale price lines BEFORE setData() so price scale NEVER freezes across stocks!
      TV.priceLines.forEach((pl) => { try { TV.candle.removePriceLine(pl); } catch {} });
      TV.priceLines = [];

      TV.facChart.applyOptions({ timeScale: { timeVisible: isMin, secondsVisible: false } });
      TV.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      pushLine(TV.ma5, tvBars, ST.result.ma5);
      pushLine(TV.ma10, tvBars, ST.result.ma10);
      pushLine(TV.ma20, tvBars, ST.result.ma20);
      TV.ma5.applyOptions({ visible: !!ST.layers.ma5 });
      TV.ma10.applyOptions({ visible: !!ST.layers.ma10 });
      TV.ma20.applyOptions({ visible: !!ST.layers.ma20 });

      // Volume middle pane
      TV.volHist.setData(tvBars.map((b) => ({
        time: b._tvTime, value: b.v || 0,
        color: b.c >= b.o ? "rgba(242, 54, 69, 0.72)" : "rgba(8, 153, 129, 0.72)"
      })));
      pushLine(TV.mv5, tvBars, ST.result.vol5);
      pushLine(TV.mv20, tvBars, ST.result.vol20);

      // Factor bottom pane series
      pushLine(TV.facLines.risk, tvBars, ST.result.riskCoeff);
      pushLine(TV.facLines.oscJ, tvBars, ST.result.rangeOsc.J);
      pushLine(TV.facLines.dif, tvBars, ST.result.macd.dif);
      pushLine(TV.facLines.dea, tvBars, ST.result.macd.dea);
      pushLine(TV.facLines.volL, tvBars, ST.result.vol5);
      pushLine(TV.facLines.vol20, tvBars, ST.result.vol20);

      // Prior Low Defense Price Line
      if (ST.layers.prevLow && ST.result.summary?.prevLow && LWC()) {
        TV.priceLines.push(TV.candle.createPriceLine({
          price: ST.result.summary.prevLow, color: "#38BDF8", lineWidth: 1.2,
          lineStyle: LWC().LineStyle.Dashed, axisLabelVisible: true, title: "前低防守"
        }));
      }
      const costObj = !ST.isSyn ? TVC()?.CostStore?.get?.("CN", ST.code) : null;
      const curPx = ST.qt?.px || tvBars[tvBars.length - 1]?.c || 0;
      if (costObj && LWC()) {
        const cl = TVC().CostStore.applyPriceLine(TV.candle, LWC(), curPx, costObj, "¥", false);
        if (cl) TV.priceLines.push(cl);
      }

      applyFactorMode();

      if (!keepView) {
        const total = tvBars.length;
        const win = Math.min(total, ST.tf === "week" ? 110 : 120);
        const rng = { from: Math.max(-0.5, total - win), to: total + 16 };
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.volChart.timeScale().setVisibleLogicalRange(rng);
        TV.facChart.timeScale().setVisibleLogicalRange(rng);
        // Force lock-free autoScale on ALL 3 charts!
        TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
        TVC()?.resetPriceScale?.(TV.volChart);
        TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
      }
    }

    syncHeaderUI();
    updateHuds(tvBars.length - 1);
    renderDock();
    scheduleOverlay();
    if (ST.dualScreen) refreshDualPane();
  }

  // --- Signal Overlay Canvas (60fps zero-DOM badges + hover trace) ---
  function scheduleOverlay() {
    if (_ovRaf) return;
    _ovRaf = requestAnimationFrame(() => { _ovRaf = 0; drawOverlay(); });
  }

  function drawOverlay() {
    const cv = document.getElementById("tmMainOverlay");
    const wrap = document.getElementById("tmMainWrap");
    if (!cv || !wrap || !TV.mainChart || !TV.candle || !ST.result || !ST.tvBars.length) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = wrap.clientWidth, H = wrap.clientHeight;
    if (W < 100 || H < 100) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ST.hitTargets = [];

    const ts = TV.mainChart.timeScale();
    const vr = ts.getVisibleLogicalRange();
    if (!vr) return;
    const bars = ST.tvBars, R = ST.result;
    const start = Math.max(0, Math.floor(vr.from) - 2);
    const end = Math.min(bars.length - 1, Math.ceil(vr.to) + 2);
    const wideView = (end - start) > 280;
    const plotW = Math.max(100, W - 68);
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => TV.candle.priceToCoordinate(p);
    const roundRect = TVC()?.roundRect || ((c, x, y, w, h) => c.rect(x, y, w, h));

    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, plotW, H); ctx.clip();

    if (ST.layers.signals) {
      const placed = [];
      const overlaps = (x, y, w, h) => placed.some((b) => x < b.x + b.w + 6 && x + w + 6 > b.x && y < b.y + b.h + 4 && y + h + 4 > b.y);
      ctx.font = "800 9.6px Inter, sans-serif";
      ctx.textAlign = "center";
      const TOP_SAFE = 50;
      const denseView = (end - start) > 150;
      const highPri = new Set(["RESONANCE_10", "OVERSOLD_UP", "MACD_TOPDIV", "BREAK_5_EXIT"]);

      for (const sig of R.signals) {
        if (sig.idx < start || sig.idx > end) continue;
        if (wideView && !highPri.has(sig.code)) continue;
        if (denseView && !highPri.has(sig.code) && sig.code === "PULLBACK_5") continue;
        const x = xOf(sig.idx), y = yOf(sig.price);
        if (x == null || y == null) continue;
        const isBuy = sig.side === "buy";
        const pw = Math.max(36, ctx.measureText(sig.label).width + 12), ph = 17;
        const bx = Math.max(4, Math.min(plotW - pw - 4, x - pw / 2));
        let by = isBuy ? Math.min(H - ph - 32, Math.max(TOP_SAFE, y + 12)) : Math.max(TOP_SAFE, y - ph - 12);
        const step = isBuy ? (ph + 4) : -(ph + 4);
        let skip = false;
        for (let t = 0; t < 3; t++) {
          if (!overlaps(bx, by, pw, ph)) break;
          const ny = by + step;
          if (ny >= TOP_SAFE && ny <= H - ph - 32) by = ny;
          else { skip = true; break; }
        }
        if (skip || overlaps(bx, by, pw, ph)) continue;
        placed.push({ x: bx, y: by, w: pw, h: ph });

        ctx.strokeStyle = sig.col; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, isBuy ? y + 3 : y - 3);
        ctx.lineTo(bx + pw / 2, isBuy ? by : by + ph);
        ctx.stroke();

        ctx.fillStyle = sig.col;
        roundRect(ctx, bx, by, pw, ph, 5);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(sig.label, bx + pw / 2, by + 11.8);

        ST.hitTargets.push({
          x: bx, y: by, w: pw, h: ph,
          title: `${sig.label} · ${fmtPx(bars[sig.idx]?.c)}`,
          time: bars[sig.idx]?.t || "",
          body: sig.detail
        });
      }
    }

    // Floating Top-Right Regime Pill
    if (R.summary?.stage && plotW > 420) {
      const s = R.summary;
      const txt = `${s.tone === "bull" ? "🟢 " : s.tone === "bear" ? "🔴 " : "🟡 "}${s.stage} · ${s.score}分`;
      ctx.font = "800 10.5px Inter, sans-serif";
      const bw = ctx.measureText(txt).width + 18, bh = 21;
      const bx = plotW - bw - 8, by = 8;
      ctx.fillStyle = s.tone === "bull" ? "rgba(242,54,69,0.16)" : s.tone === "bear" ? "rgba(16,185,129,0.16)" : "rgba(245,158,11,0.16)";
      ctx.strokeStyle = s.tone === "bull" ? "rgba(242,54,69,0.55)" : s.tone === "bear" ? "rgba(16,185,129,0.55)" : "rgba(245,158,11,0.55)";
      ctx.lineWidth = 1.1;
      roundRect(ctx, bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = s.tone === "bull" ? (ST.lightCanvas ? "#DC2626" : "#FF6B78") : s.tone === "bear" ? (ST.lightCanvas ? "#047857" : "#34D399") : (ST.lightCanvas ? "#B45309" : "#FBBF24");
      ctx.textAlign = "center";
      ctx.fillText(txt, bx + bw / 2, by + 14);
    }
    ctx.restore();
  }

  function checkHover(px, py) {
    const card = document.getElementById("tmHoverCard");
    const wrap = document.getElementById("tmMainWrap");
    if (!card || !wrap) return;
    const hit = ST.hitTargets.find((t) => px >= t.x - 4 && px <= t.x + t.w + 4 && py >= t.y - 4 && py <= t.y + t.h + 4);
    if (!hit) { hideHoverCard(); return; }
    card.innerHTML = `
      <div class="tv-hc-head"><span>${esc(hit.title)}</span><span class="tv-hc-les">${esc(hit.time)}</span></div>
      <div class="tv-hc-body">${esc(hit.body)}</div>
    `;
    card.classList.add("show");
    const cw = card.offsetWidth || 260, ch = card.offsetHeight || 90;
    const left = (px + 14 + cw > wrap.clientWidth - 70) ? Math.max(8, px - cw - 12) : (px + 14);
    const top = Math.max(8, Math.min(wrap.clientHeight - ch - 8, py - 10));
    card.style.left = `${left}px`; card.style.top = `${top}px`;
  }
  function hideHoverCard() { document.getElementById("tmHoverCard")?.classList.remove("show"); }

  function updateHuds(idx) {
    const bars = ST.tvBars, R = ST.result;
    const hud = document.getElementById("tmMainHud");
    const vHud = document.getElementById("tmVolHud");
    const fHud = document.getElementById("tmFacHud");
    if (!bars.length || !R) return;
    const i = Math.max(0, Math.min(bars.length - 1, idx));
    const b = bars[i], prev = i > 0 ? bars[i - 1] : b;
    const pct = prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0;
    const col = pct >= 0 ? "#F23645" : "#10B981";
    const tfLbl = (TF_LIST.find((x) => x.id === ST.tf) || {}).label || ST.tf;

    if (hud) {
      hud.innerHTML = `
        <div class="tv-hud-r1">
          <span class="tv-hud-name">${esc(ST.name)}</span>
          <span class="tv-hud-code">${esc(ST.isSyn ? "合成指数" : ST.code)} · ${tfLbl} · ${bars.length}K</span>
          <span class="tv-hud-kv">开 <b>${fmtPx(b.o)}</b></span>
          <span class="tv-hud-kv">高 <b style="color:#F23645;">${fmtPx(b.h)}</b></span>
          <span class="tv-hud-kv">低 <b style="color:#10B981;">${fmtPx(b.l)}</b></span>
          <span class="tv-hud-kv">收 <b style="color:${col};">${fmtPx(b.c)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)</b></span>
          <span class="tv-hud-code">${esc(b.t)}</span>
        </div>
        <div class="tv-hud-r2">
          <span style="color:${ST.lightCanvas ? "#111827" : "#F8FAFC"};font-weight:800;">MA5 ${fmtPx(R.ma5[i])}</span>
          <span style="color:#F59E0B;">MA10 ${fmtPx(R.ma10[i])}</span>
          ${ST.layers.ma20 ? `<span style="color:#38BDF8;">MA20 ${fmtPx(R.ma20[i])}</span>` : ""}
          <span style="color:#E879F9;">风险系数 ${R.riskCoeff[i].toFixed(1)}</span>
          <span style="color:#A78BFA;">多空搏杀 ${R.rangeOsc.J[i].toFixed(1)}</span>
        </div>
      `;
    }
    if (vHud) {
      const vRatio = R.vol5[i] ? (b.v / R.vol5[i]).toFixed(2) : "--";
      vHud.innerHTML = `<span>成交量 <b>${b.v >= 1e6 ? (b.v / 1e4).toFixed(0) + "万" : Math.round(b.v)}</b></span><span style="color:#F59E0B;">MV5</span><span style="color:#38BDF8;">MV20</span><span>量比5日 <b>${vRatio}×</b></span>`;
    }
    if (fHud) {
      if (ST.subTab === "risk") {
        const v = R.riskCoeff[i];
        const tag = v < 30 ? `<b style="color:#F23645;">超卖区(&lt;30)</b>` : (v > 70 ? `<b style="color:#F59E0B;">高位区(&gt;70)</b>` : `<span>常态区间</span>`);
        fHud.innerHTML = `<span style="color:#E879F9;font-weight:800;">风险系数(12) ${v.toFixed(2)}</span> ${tag}`;
      } else if (ST.subTab === "osc") {
        const j = R.rangeOsc.J[i];
        fHud.innerHTML = `<span style="color:#E879F9;font-weight:800;">多空搏杀(75,20,15) ${j.toFixed(2)}</span> <span style="color:${R.rangeOsc.saturated ? "#F59E0B" : "#94A3B8"};">${R.rangeOsc.saturated ? "⚠ 单边钝化防误用" : "85红线警戒 / 0线低点"}</span>`;
      } else if (ST.subTab === "macd") {
        const h = R.macd.hist[i] || 0;
        fHud.innerHTML = `<span style="color:#F59E0B;">DIF ${R.macd.dif[i].toFixed(3)}</span> <span style="color:#38BDF8;">DEA ${R.macd.dea[i].toFixed(3)}</span> <span style="color:${h >= 0 ? "#F23645" : "#10B981"};">柱 ${h.toFixed(3)}</span>`;
      } else {
        fHud.innerHTML = `<span>量能堆量监测</span><span style="color:${R.summary.volHeap ? "#F23645" : "#94A3B8"};">${R.summary.volHeap ? "✓ 持续堆量" : "常规量能"}</span>`;
      }
    }
  }

  // --- Right Decision Dock (4 Tabs: diag | radar | backtest | review) ---
  function renderDock() {
    const body = document.getElementById("tmDockBody");
    if (!body) return;
    const R = ST.result;

    if (ST.dockTab === "diag") {
      if (!R?.summary) {
        body.innerHTML = `<div class="tv-card"><div class="tv-diag-txt">正在加载历史 K 线并计算择时因子...</div></div>`;
        return;
      }
      const s = R.summary;
      const recentSigs = R.signals.slice(-8).reverse();
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>当下择时总评</span><span style="font-family:var(--font-mono);color:var(--tv-ink-1);">${s.score} / 100</span></div>
          <div class="tv-regime-pill ${s.tone}"><span>${esc(s.stage)}</span></div>
          <div class="tm-score-bar"><div class="tm-score-fill ${s.tone}" style="width:${s.score}%;"></div></div>
          <div class="tv-diag-txt">${esc(s.action)}</div>
          <div class="tv-drill-row">
            <button type="button" class="tv-drill-btn" data-tm-tf="day">日线定方向</button>
            <button type="button" class="tv-drill-btn" data-tm-tf="m60">↳ 下钻60分</button>
            <button type="button" class="tv-drill-btn" data-tm-tf="m30">↳ 30分买点</button>
          </div>
        </div>

        <div class="tv-card">
          <div class="tv-card-t"><span>8 项硬核择时核验清单</span><span>${s.checklist.filter((c) => c.ok).length}/8 达标</span></div>
          <div class="tm-chk-list">
            ${s.checklist.map((c) => `
              <div class="tm-chk-item ${c.ok ? "ok" : "bad"}" title="${esc(c.tip)}">
                <span class="tm-ci-dot">${c.ok ? "✓" : "✕"}</span>
                <span class="tm-ci-lbl">${esc(c.label)}</span>
                <span class="tm-ci-val">${esc(c.val)}</span>
              </div>
            `).join("")}
          </div>
        </div>

        ${ST.subTab === "osc" ? `
          <div class="tv-card" style="border-color:rgba(245,158,11,0.35);">
            <div class="tv-card-t"><span>区间震荡边界提示</span><span>75·20·15</span></div>
            <div class="tv-diag-txt">${esc(R.rangeOsc.satNote)}</div>
          </div>
        ` : ""}

        <div class="tv-card">
          <div class="tv-card-t"><span>近期择时信号定位</span><span>${R.signals.length} 个</span></div>
          <div class="tv-sig-list">
            ${recentSigs.length ? recentSigs.map((sig) => `
              <button type="button" class="tv-sig-item" data-tm-focus="${sig.idx}">
                <span class="tv-sig-tag" style="background:${sig.col};color:#FFF;">${esc(sig.label)}</span>
                <span class="tv-sig-meta"><b>${fmtPx(R.bars[sig.idx]?.c)}</b><span>${esc((R.bars[sig.idx]?.t || "").slice(0, 10))}</span></span>
              </button>
            `).join("") : `<div class="tv-diag-txt">当前周期暂无近期信号</div>`}
          </div>
        </div>
      `;
    } else if (ST.dockTab === "radar") {
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>全池择时共振雷达</span>
            <button type="button" class="tm-scan-btn" data-tm-scan-radar="1">${ST.radarLoading ? "扫描中..." : "⚡ 一键扫描"}</button>
          </div>
          <div class="tv-diag-txt">批量扫描【核心宽基 + 自选盯盘 + 成交前排 + 热门股】最新日K，实时筛选站稳5/10日线放量共振或风险系数&lt;30超跌标的。</div>
        </div>
        <div class="tm-radar-list">
          ${ST.radarRows.length ? ST.radarRows.map((r) => `
            <button type="button" class="tm-radar-row" data-tm-pick="${r.sym}|${r.code}|${r.name}|${r.isIdx ? 1 : 0}|0">
              <div class="tm-rr-top">
                <b>${esc(r.name)} <small>${esc(r.code)}</small></b>
                <span class="tm-rr-sc ${r.tone}">${r.score}分</span>
              </div>
              <div class="tm-rr-sub">
                <span>${esc(r.stage)}</span>
                <span style="color:#E879F9;">风 ${r.risk.toFixed(0)}</span>
              </div>
              ${r.lastSig ? `<div class="tm-rr-sig">最新信号：${esc(r.lastSig)}</div>` : ""}
            </button>
          `).join("") : `<div class="tv-card"><div class="tv-diag-txt">点击上方「⚡ 一键扫描」立即排出全池择时强弱榜。</div></div>`}
        </div>
      `;
    } else if (ST.dockTab === "backtest") {
      const bt = R?.backtest;
      if (!bt) {
        body.innerHTML = `<div class="tv-card"><div class="tv-diag-txt">等待 K 线加载完成后自动运行历史回测...</div></div>`;
        return;
      }
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>单股/指数 真实历史信号体检</span><span>${bt.totalBars}K 样本</span></div>
          <div class="tv-diag-txt">严格无未来函数（信号收盘确认 → 次根开盘入场），真实检验各择时信号在 <b>${esc(ST.name)}</b> 上的历史胜率与盈亏表现：</div>
        </div>
        ${bt.rows.map((row) => `
          <div class="tv-card tm-bt-card">
            <div class="tv-card-t"><span>${esc(row.name)}</span><span style="font-family:var(--font-mono);color:#60A5FA;">触发 ${row.count} 次</span></div>
            ${row.count ? `
              <div class="tm-bt-grid">
                ${[row.s0, row.s1, row.s2].map((st, idx) => `
                  <div class="tm-bt-cell">
                    <span>后 ${bt.hLabels[idx]}</span>
                    <b style="color:${st.win >= 55 ? "#10B981" : (st.win != null && st.win < 45 ? "#EF4444" : "#F59E0B")};">${st.win != null ? `${st.win}%胜` : "--"}</b>
                    <small style="color:${(st.avg || 0) >= 0 ? "#F23645" : "#10B981"};">${st.avg != null ? `${st.avg >= 0 ? "+" : ""}${st.avg}%` : "--"}</small>
                  </div>
                `).join("")}
              </div>
              <div class="tm-bt-dd">平均区间最大回撤：<b>${row.avgDd != null ? `${row.avgDd}%` : "--"}</b></div>
            ` : `<div class="tv-diag-txt" style="opacity:0.7;">当前样本区间内未触发此条件</div>`}
          </div>
        `).join("")}
      `;
    } else if (ST.dockTab === "review") {
      const mkt = ST.mktSnap, reg = ST.mktRegime;
      const md = (mkt && reg) ? TE().buildReviewMarkdown(mkt, reg, R?.summary ? { name: ST.name, ...R.summary } : null) : "正在汇总当日复盘数据...";
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t">
            <span>每日择时复盘表</span>
            <button type="button" class="tm-scan-btn" data-tm-copy-review="1">📋 一键复制 (.md)</button>
          </div>
          <div class="tv-diag-txt">自动填入今日指数位置、成交额档位、双温度计组合、浮筹风险系数与明日仓位纪律，可直接粘贴进你的复盘文档。</div>
          <pre class="tm-rev-pre" id="tmRevPre">${esc(md)}</pre>
        </div>
      `;
    }
  }

  // --- Batch Pool Timing Radar Scanner ---
  async function scanPoolRadar() {
    if (ST.radarLoading) return;
    ST.radarLoading = true;
    renderDock();

    const lm = getLM();
    const candidates = [
      { sym: "sh000001", code: "000001", name: "上证指数", isIdx: true },
      { sym: "sz399317", code: "399317", name: "国证A指", isIdx: true },
      { sym: "sz399006", code: "399006", name: "创业板指", isIdx: true },
      { sym: "sh000688", code: "000688", name: "科创50", isIdx: true }
    ];
    const seen = new Set(candidates.map((c) => c.sym));
    const addStock = (code, name) => {
      const clean = String(code || "").replace(/\D/g, "");
      if (clean.length !== 6) return;
      const sym = CS()?.codeToSym ? CS().codeToSym(clean, false) : (`${clean.startsWith("6") ? "sh" : "sz"}${clean}`);
      if (seen.has(sym)) return;
      seen.add(sym);
      candidates.push({ sym, code: clean, name: name || clean, isIdx: false });
    };

    // Add watchlist + top turnover + hot stocks + unified 2B+ leaders
    (lm?.ST?.watchlist || []).forEach((w) => addStock(w.code, w.name));
    const dm = window.LM18?.state?.dataMap;
    (dm?.get("syn_top_amt")?.members || []).slice(0, 6).forEach((m) => addStock(m.code, m.name));
    (dm?.get("syn_ths_hot")?.members || []).slice(0, 6).forEach((m) => addStock(m.code, m.name));
    (lm?.ST?.unifiedStocks || []).slice(0, 6).forEach((s) => addStock(s.code, s.name));

    const batch = candidates.slice(0, 16);
    const out = [];
    await Promise.all(batch.map(async (c) => {
      try {
        const { bars } = await loadKlines(c.sym, "day", false);
        if (bars.length < 30) return;
        const tvB = TVC()?.normalizeBars ? TVC().normalizeBars(bars, false) : bars;
        const res = TE()?.analyze(tvB, { isMin: false });
        if (!res?.summary) return;
        const ls = res.signals[res.signals.length - 1];
        const recentSig = (ls && tvB.length - 1 - ls.idx <= 5) ? `${ls.label} (${(tvB[ls.idx]?.t || "").slice(5, 10)})` : "";
        out.push({
          ...c, score: res.summary.score, stage: res.summary.stage,
          tone: res.summary.tone, risk: res.summary.lastRc, lastSig: recentSig
        });
      } catch {}
    }));
    out.sort((a, b) => b.score - a.score);
    ST.radarRows = out;
    ST.radarLoading = false;
    renderDock();
    showToast(`已完成 ${out.length} 只核心标的择时雷达扫描`);
  }

  // --- Synced Dual-Screen Sub-Timeframe Pane ---
  async function refreshDualPane() {
    const mount = document.getElementById("tmDualMount");
    const title = document.getElementById("tmDualTitle");
    if (!mount || !LWC()) return;
    const tf = ST.dualTf || "m60";
    const tfLbl = (TF_LIST.find((x) => x.id === tf) || {}).label || tf;
    if (title) title.textContent = `${ST.name} · 择时次级别 (${tfLbl})`;
    document.querySelectorAll("#tmDualPane [data-tm-dualtf]").forEach((b) => b.classList.toggle("active", b.dataset.tmDualtf === tf));

    if (!DUAL.chart) {
      const lwc = LWC(), pal = getPalette();
      DUAL.chart = lwc.createChart(mount, {
        width: Math.max(240, mount.clientWidth || 360), height: Math.max(220, mount.clientHeight || 480),
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 58, scaleMargins: { top: 0.12, bottom: 0.12 } },
        timeScale: { borderColor: pal.border, rightOffset: 10, barSpacing: 7, minBarSpacing: 0.5, timeVisible: true, secondsVisible: false }
      });
      DUAL.candle = DUAL.chart.addCandlestickSeries({ upColor: "#F23645", downColor: "#089981", borderVisible: false, wickUpColor: "#F23645", wickDownColor: "#089981" });
      DUAL.ma5 = DUAL.chart.addLineSeries({ color: ST.lightCanvas ? "#111827" : "#F8FAFC", lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
      DUAL.ma10 = DUAL.chart.addLineSeries({ color: "#F59E0B", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
      TVC()?.bindDblClickAutoScale?.(mount, DUAL.chart);
      DUAL.ro = new ResizeObserver(() => {
        if (mount.clientWidth > 60 && mount.clientHeight > 60) DUAL.chart.applyOptions({ width: mount.clientWidth, height: mount.clientHeight });
      });
      DUAL.ro.observe(mount);
    }

    const { bars } = await loadKlines(ST.sym, tf, false);
    if (!bars.length) return;
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(bars, tf.startsWith("m")) : bars;
    const res = TE()?.analyze(tvBars, { isMin: tf.startsWith("m") });
    DUAL.bars = tvBars; DUAL.res = res;
    DUAL.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
    if (res) {
      pushLine(DUAL.ma5, tvBars, res.ma5);
      pushLine(DUAL.ma10, tvBars, res.ma10);
    }
    const total = tvBars.length;
    DUAL.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, total - Math.min(total, 100)), to: total + 10 });
    TVC()?.resetPriceScale?.(DUAL.chart);
    if (title && res?.summary) title.textContent = `${ST.name} · ${tfLbl} (${res.summary.stage.split("·")[0].trim()} · ${res.summary.score}分)`;
  }

  // --- Search & Stock Loading ---
  let _tmLoadSeq = 0;
  async function loadStock(code, name = "", isIdx = false, tf = null, force = false, isSyn = false) {
    const reqId = ++_tmLoadSeq;
    ST.isSyn = !!isSyn || String(code).startsWith("syn_");
    ST.code = ST.isSyn ? String(code) : String(code || "000001").replace(/\D/g, "").padStart(6, "0");
    ST.isIdx = !!isIdx || ST.isSyn;
    ST.sym = ST.isSyn ? ST.code : (CS()?.codeToSym ? CS().codeToSym(ST.code, ST.isIdx) : `${ST.code.startsWith("6") ? "sh" : "sz"}${ST.code}`);
    if (name) ST.name = name;
    if (tf) ST.tf = tf;
    if (ST.isSyn && ST.tf !== "day") ST.tf = "day";
    ST.loading = true;
    syncHeaderUI();

    const { bars, qt } = await loadKlines(ST.sym, ST.tf, force);
    if (reqId !== _tmLoadSeq) return;
    ST.loading = false;
    ST.qt = qt;
    if (qt?.name && (!name || name === ST.code)) ST.name = qt.name;
    runTimingAnalysis(bars, false);
  }

  function closeSearchPop() {
    clearTimeout(_searchTimer);
    document.getElementById("tmSearchPop")?.classList.remove("open");
  }

  async function openSearchPop(q) {
    const pop = document.getElementById("tmSearchPop");
    const list = document.getElementById("tmSearchList");
    const box = document.getElementById("tmInlineBox");
    if (!pop || !list || !box) return;
    const kw = (q || "").trim();
    const items = [];
    if (!kw) {
      BENCHMARKS.forEach((b) => items.push({ sym: b.sym, code: b.code, name: b.name, isIdx: 1, isSyn: b.isSyn ? 1 : 0, tag: "基准" }));
    } else {
      const low = kw.toLowerCase();
      BENCHMARKS.forEach((b) => {
        if (b.name.includes(kw) || b.short.includes(kw) || b.code.includes(low)) items.push({ sym: b.sym, code: b.code, name: b.name, isIdx: 1, isSyn: b.isSyn ? 1 : 0, tag: "指数" });
      });
      try {
        const res = await getLM()?.apiGlobalSearch?.(kw);
        (res || []).slice(0, 10).forEach((s) => {
          const code = String(s.Code || s.code || "").replace(/\D/g, "").slice(-6);
          if (code.length !== 6) return;
          const name = s.Name || s.name || code;
          const isIdx = String(s.SecurityTypeName || "").includes("指数") ? 1 : 0;
          const sym = CS()?.codeToSym ? CS().codeToSym(code, !!isIdx) : `${code.startsWith("6") ? "sh" : "sz"}${code}`;
          items.push({ sym, code, name, isIdx, isSyn: 0, tag: isIdx ? "指数" : "A股" });
        });
      } catch {}
    }
    list.innerHTML = items.length ? items.map((it) => `
      <button type="button" class="tv-sr-item" data-tm-pick="${it.sym}|${it.code}|${esc(it.name)}|${it.isIdx}|${it.isSyn}">
        <span><b>${esc(it.name)}</b> <small>${esc(it.isSyn ? "合成" : it.code)}</small></span>
        <span class="tv-sr-tag">${esc(it.tag)}</span>
      </button>
    `).join("") : `<div style="padding:12px;color:var(--tv-ink-3);font-size:11px;text-align:center;">未找到「${esc(kw)}」，可输入 6 位代码回车直查</div>`;
    const r = box.getBoundingClientRect();
    const sh = document.getElementById("tmShell").getBoundingClientRect();
    pop.style.left = `${Math.max(8, r.left - sh.left)}px`;
    pop.style.top = `${r.bottom - sh.top + 4}px`;
    pop.classList.add("open");
  }

  async function submitSearch() {
    const inp = document.getElementById("tmInlineInp");
    const q = (inp?.value || "").trim();
    if (!q) return;
    closeSearchPop();
    const mIdx = BENCHMARKS.find((b) => b.name.includes(q) || b.short === q || b.code === q);
    if (mIdx) { inp.value = ""; loadStock(mIdx.code, mIdx.name, true, null, false, mIdx.isSyn); return; }
    const digits = q.replace(/\D/g, "");
    if (digits.length === 6) { inp.value = ""; loadStock(digits, digits, false); return; }
    try {
      const res = await getLM()?.apiGlobalSearch?.(q);
      if (res?.[0]) {
        const top = res[0];
        const code = String(top.Code || top.code || "").replace(/\D/g, "").slice(-6);
        const name = top.Name || top.name || code;
        const isIdx = String(top.SecurityTypeName || "").includes("指数");
        if (code.length === 6) { inp.value = ""; loadStock(code, name, isIdx); return; }
      }
    } catch {}
    showToast(`未识别标的「${q}」`);
  }

  // --- Shell Builder & Header Sync ---
  function mountShellOnce() {
    const root = document.getElementById("timingStudioRoot");
    if (!root || ST.shellBuilt) return;
    ST.shellBuilt = true;

    root.innerHTML = `
      <div class="tm-wrap" id="tmWrap">
        <div class="tm-dash-shell" id="tmDashShell">
          <div class="tm-dash-bar">
            <div class="tm-dash-bar-l">
              <span class="tm-dot-live"></span>
              <b>大势择时指挥舱</b>
              <span class="tm-dash-sub">先择时 · 后选股 · 指数 × 量能 × 双温度计四维共振</span>
            </div>
            <div class="tm-dash-bar-r">
              <button type="button" class="tv-ico-btn" style="height:24px;font-size:10.5px;" data-tm-act="refresh-dash">↻ 刷新大势</button>
              <button type="button" class="tv-ico-btn" style="height:24px;font-size:10.5px;" id="tmDashToggle" data-tm-act="toggle-dash">收起看板 ▲</button>
            </div>
          </div>
          <div class="tm-dash-grid" id="tmDashGrid"></div>
        </div>

        <div class="tv-shell tm-shell" id="tmShell">
          <div class="tv-header-stack">
            <div class="tv-topbar">
              <div class="tv-tb-grp">
                <div class="tv-sym-wrap">
                  <div class="tv-inline-box" id="tmInlineBox">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.4"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    <input class="tv-inline-inp" id="tmInlineInp" type="search" autocomplete="off" placeholder="搜任意A股/指数择时，如 300308/上证" />
                    <button class="tv-analyze-btn" style="background:linear-gradient(135deg,#D97706,#EA580C);" id="tmAnalyzeBtn" type="button">择时</button>
                  </div>
                </div>
                <span class="tv-sep"></span>
                ${BENCHMARKS.slice(0, 7).map((b) => `<button class="tv-idx-pill" data-tm-pill="${b.sym}" data-tm-pick="${b.sym}|${b.code}|${b.name}|1|0" type="button">${b.short}</button>`).join("")}
                <span class="tv-sep"></span>
                <div class="tv-tf-group">
                  ${TF_LIST.map((t) => `<button class="tv-tf-btn ${t.core ? "tm-tf-core" : ""}" data-tm-tf="${t.id}" type="button">${t.label}</button>`).join("")}
                </div>
              </div>
              <div class="tv-tb-grp">
                <button class="tv-ico-btn" id="tmDualBtn" data-tm-act="dual" type="button" title="双屏联动：日线定方向 × 60分/30分找买卖点">⊞ 双屏</button>
                <button class="tv-ico-btn on" id="tmDualSubBtn" data-tm-act="dualsub" type="button" title="开启/关闭中间成交量副图（双副图同显）">▤ 双副图</button>
                <button class="tv-ico-btn" data-tm-act="to-chan" type="button" style="color:#60A5FA;border-color:rgba(96,165,250,0.35);" title="携带当前标的直入 06 缠论看中枢与买卖点">📐 缠论</button>
                <button class="tv-ico-btn" id="tmThemeBtn" data-tm-act="theme" type="button">☀ 浅色</button>
                <button class="tv-ico-btn on" id="tmDockBtn" data-tm-act="dock" type="button">◫ 决策舱</button>
                <button class="tv-ico-btn" id="tmFsBtn" data-tm-act="fullscreen" type="button">⛶ 全屏</button>
              </div>
            </div>

            <div class="tv-subbar">
              <div class="tv-tb-grp">
                <div class="tv-cur-badge" id="tmCurBadge"></div>
                <span class="tv-sep"></span>
                <button class="tm-layer-chip on" data-tm-layer="ma5" type="button">MA5生命线</button>
                <button class="tm-layer-chip on" data-tm-layer="ma10" type="button">MA10共振线</button>
                <button class="tm-layer-chip" data-tm-layer="ma20" type="button">MA20防守线</button>
                <button class="tm-layer-chip on" data-tm-layer="prevLow" type="button">前低防守</button>
                <button class="tm-layer-chip on" data-tm-layer="signals" type="button">自动择时标</button>
              </div>
              <div class="tv-tb-grp">
                <button class="tv-ico-btn" id="tmCostBtn" data-tm-act="cost" data-cost-trigger="1" style="height:24px;font-size:10.5px;color:#FBBF24;border-color:rgba(245,158,11,0.35);" type="button" title="设置持仓成本线并在图表实时显示浮盈/浮亏">💰 成本</button>
                <button class="tv-ico-btn" style="height:24px;font-size:10.5px;" data-tm-doc="ma5_10" type="button">ⓘ 规则说明</button>
                <button class="tv-ico-btn" style="height:24px;font-size:10.5px;" data-tm-act="reanalyze" type="button">↻ 刷新数据</button>
              </div>
            </div>
          </div>

          <div class="tv-body">
            <div class="tv-stage tool-pan" id="tmStage" style="display:flex;flex-direction:column;">
              <div id="tmMainWrap" style="position:relative;flex:1 1 56%;min-height:210px;width:100%;">
                <div class="tv-hud" id="tmMainHud"></div>
                <div id="tmMainMount" style="width:100%;height:100%;"></div>
                <canvas id="tmMainOverlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
                <div class="tv-hover-card" id="tmHoverCard"></div>
                <div class="tm-doc-pop" id="tmDocPop"></div>
                <div class="tv-zoom-float">
                  <button class="tv-zf-btn" data-tm-zoom="in" type="button">＋</button>
                  <button class="tv-zf-btn" data-tm-zoom="out" type="button">－</button>
                  <button class="tv-zf-btn" data-tm-zoom="autoy" type="button" title="恢复价格纵轴自动适应 (双击价格轴 / Alt+R)">自动Y轴</button>
                  <button class="tv-zf-btn" data-tm-zoom="all" type="button">全史</button>
                  <button class="tv-zf-btn" data-tm-zoom="reset" type="button">适应</button>
                </div>
              </div>

              <div id="tmVolWrap" style="position:relative;flex:0 0 17%;min-height:76px;width:100%;border-top:1px solid var(--tv-border);">
                <div class="tm-mini-hud" id="tmVolHud"></div>
                <div id="tmVolMount" style="width:100%;height:100%;"></div>
              </div>

              <div style="position:relative;flex:0 0 27%;min-height:118px;width:100%;border-top:1px solid var(--tv-border);">
                <div class="tv-subpane-bar">
                  <div class="tv-subpane-tabs">
                    ${SUB_TABS.map((sp) => `<button class="tv-sp-tab" data-tm-sub="${sp.id}" type="button">${sp.label}</button>`).join("")}
                    <button class="tv-info-dot" style="margin-left:4px;" id="tmSubDocBtn" data-tm-doc="riskCoeff" type="button" title="查看当前择时指标详解">i</button>
                  </div>
                  <div class="tv-subpane-hud" id="tmFacHud"></div>
                </div>
                <div id="tmFacMount" style="width:100%;height:100%;"></div>
              </div>
              <div class="tv-status-toast" id="tmToast"></div>
            </div>

            <div class="tv-dual-pane" id="tmDualPane" style="display:none;">
              <div class="tv-dual-head">
                <span id="tmDualTitle">择时次级别 · 60分</span>
                <div class="tv-dual-tfs">
                  <button type="button" class="tv-dual-tf" data-tm-dualtf="m60">60分</button>
                  <button type="button" class="tv-dual-tf" data-tm-dualtf="m30">30分</button>
                  <button type="button" class="tv-dual-tf" data-tm-dualtf="m15">15分</button>
                  <button type="button" class="tv-dual-tf" data-tm-act="dual">✕</button>
                </div>
              </div>
              <div class="tv-dual-body"><div id="tmDualMount" style="width:100%;height:100%;"></div></div>
            </div>

            <aside class="tv-dock" id="tmDock">
              <div class="tv-dock-tabs tm-dock-4">
                <button class="tv-dock-tab active" data-tm-dtab="diag" type="button">⏱ 诊断</button>
                <button class="tv-dock-tab" data-tm-dtab="radar" type="button">📡 雷达</button>
                <button class="tv-dock-tab" data-tm-dtab="backtest" type="button">📊 回测</button>
                <button class="tv-dock-tab" data-tm-dtab="review" type="button">📋 复盘</button>
              </div>
              <div class="tv-dock-body" id="tmDockBody"></div>
            </aside>
          </div>

          <div class="tv-search-pop" id="tmSearchPop"><div class="tv-search-list" id="tmSearchList"></div></div>
        </div>
      </div>
    `;

    syncHeaderUI();
    initCharts();
  }

  function syncHeaderUI() {
    const shell = document.getElementById("tmShell");
    if (!shell) return;
    shell.classList.toggle("tv-light", ST.lightCanvas);
    shell.classList.toggle("tv-fullscreen", ST.fullscreen);

    const dash = document.getElementById("tmDashShell");
    const dtBtn = document.getElementById("tmDashToggle");
    if (dash) dash.classList.toggle("collapsed", ST.dashCollapsed);
    if (dtBtn) dtBtn.textContent = ST.dashCollapsed ? "展开大势看板 ▼" : "收起看板 ▲";

    const vWrap = document.getElementById("tmVolWrap");
    if (vWrap) vWrap.style.display = ST.dualSub ? "block" : "none";
    document.getElementById("tmDualSubBtn")?.classList.toggle("on", ST.dualSub);
    document.getElementById("tmDualBtn")?.classList.toggle("on", ST.dualScreen);
    document.getElementById("tmDock")?.classList.toggle("hidden", !ST.dockOpen);
    document.getElementById("tmDockBtn")?.classList.toggle("on", ST.dockOpen);
    const thBtn = document.getElementById("tmThemeBtn");
    if (thBtn) thBtn.textContent = ST.lightCanvas ? "☾ 深色" : "☀ 浅色";

    const curBadge = document.getElementById("tmCurBadge");
    if (curBadge) {
      const last = ST.tvBars[ST.tvBars.length - 1], prev = ST.tvBars[ST.tvBars.length - 2];
      const px = ST.qt?.px || last?.c || 0;
      const pct = Number.isFinite(ST.qt?.pct) ? ST.qt.pct : (last && prev?.c ? ((last.c / prev.c) - 1) * 100 : 0);
      const col = pct >= 0 ? "#F23645" : "#10B981";
      const costObj = !ST.isSyn ? TVC()?.CostStore?.get?.("CN", ST.code) : null;
      const costHtml = costObj ? TVC().CostStore.formatBadge(costObj, px, "¥", false) : "";
      curBadge.innerHTML = `<b>${esc(ST.name)}</b> <span style="color:#60A5FA;">${esc(ST.isSyn ? "合成" : ST.code)}</span> <b>${fmtPx(px)}</b> <span style="color:${col};">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%</span> ${costHtml}`;
    }

    shell.querySelectorAll("[data-tm-pill]").forEach((b) => b.classList.toggle("active", b.dataset.tmPill === ST.sym));
    shell.querySelectorAll("[data-tm-tf]").forEach((b) => b.classList.toggle("active", b.dataset.tmTf === ST.tf));
    shell.querySelectorAll("[data-tm-sub]").forEach((b) => b.classList.toggle("active", b.dataset.tmSub === ST.subTab));
    shell.querySelectorAll("[data-tm-dtab]").forEach((b) => b.classList.toggle("active", b.dataset.tmDtab === ST.dockTab));
    shell.querySelectorAll("[data-tm-layer]").forEach((b) => b.classList.toggle("on", !!ST.layers[b.dataset.tmLayer]));

    const subDoc = document.getElementById("tmSubDocBtn");
    if (subDoc) subDoc.dataset.tmDoc = (SUB_TABS.find((x) => x.id === ST.subTab) || SUB_TABS[0]).doc;

    const sub = document.getElementById("tabSub07");
    if (sub && ST.mktRegime) {
      sub.textContent = `${ST.mktRegime.stage.replace(/^[①-⑥]\s*/, "")} · ${ST.mktRegime.pos}`;
    }
  }

  function showDocCard(docKey) {
    const pop = document.getElementById("tmDocPop");
    if (!pop) return;
    if (!docKey || ST.activeDoc === docKey) {
      ST.activeDoc = null;
      pop.classList.remove("show");
      return;
    }
    const d = TE()?.TIMING_DOCS?.[docKey];
    if (!d) return;
    ST.activeDoc = docKey;
    pop.innerHTML = `
      <div class="tv-info-head"><span>📖 ${esc(d.title)} <small>(${esc(d.tag)})</small></span><button type="button" data-tm-close-doc="1">✕</button></div>
      <div><b>原理：</b>${esc(d.summary)}</div>
      <div style="color:#34D399;"><b>🟢 机会：</b>${esc(d.opp)}</div>
      <div style="color:#FB7185;"><b>🔴 风险：</b>${esc(d.risk)}</div>
      <div style="color:#FBBF24;"><b>⚠ 边界避坑：</b>${esc(d.pitfall)}</div>
    `;
    pop.classList.add("show");
  }

  function bindOnce() {
    const root = document.getElementById("timingStudioRoot");
    if (!root || root._tmBound) return;
    root._tmBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#tmAnalyzeBtn")) { e.preventDefault(); submitSearch(); return; }
      if (e.target.closest("#tmInlineInp")) { openSearchPop(e.target.value || ""); return; }
      if (e.target.closest("[data-tm-close-doc]")) { showDocCard(null); return; }

      const docBtn = e.target.closest("[data-tm-doc]");
      if (docBtn) { e.stopPropagation(); showDocCard(docBtn.dataset.tmDoc); return; }

      const pick = e.target.closest("[data-tm-pick]");
      if (pick) {
        const [sym, code, name, isIdx, isSyn] = pick.dataset.tmPick.split("|");
        closeSearchPop();
        const inp = document.getElementById("tmInlineInp"); if (inp) inp.value = "";
        loadStock(code, name, isIdx === "1", null, false, isSyn === "1");
        return;
      }

      const tfBtn = e.target.closest("[data-tm-tf]");
      if (tfBtn) {
        const nextTf = tfBtn.dataset.tmTf;
        if (nextTf !== ST.tf) {
          ST.tf = nextTf;
          // Auto-switch sub-pane to 区间震荡 on 1m/5m/15m if user hasn't explicitly changed? Keep gentle hint only!
          const { bars, qt } = await loadKlines(ST.sym, ST.tf, false);
          if (qt) ST.qt = qt;
          runTimingAnalysis(bars, false);
        }
        return;
      }

      const subBtn = e.target.closest("[data-tm-sub]");
      if (subBtn) {
        ST.subTab = subBtn.dataset.tmSub;
        savePrefs(); syncHeaderUI(); applyFactorMode();
        return;
      }

      const lBtn = e.target.closest("[data-tm-layer]");
      if (lBtn) {
        const k = lBtn.dataset.tmLayer;
        ST.layers[k] = !ST.layers[k];
        savePrefs();
        TV.ma5?.applyOptions({ visible: !!ST.layers.ma5 });
        TV.ma10?.applyOptions({ visible: !!ST.layers.ma10 });
        TV.ma20?.applyOptions({ visible: !!ST.layers.ma20 });
        if (k === "prevLow") runTimingAnalysis(ST.tvBars, true);
        else { syncHeaderUI(); scheduleOverlay(); }
        return;
      }

      const dTab = e.target.closest("[data-tm-dtab]");
      if (dTab) { ST.dockTab = dTab.dataset.tmDtab; syncHeaderUI(); renderDock(); return; }

      if (e.target.closest("[data-tm-scan-radar]")) { scanPoolRadar(); return; }

      if (e.target.closest("[data-tm-copy-review]")) {
        const pre = document.getElementById("tmRevPre");
        if (pre) {
          try { await navigator.clipboard.writeText(pre.textContent); showToast("已复制每日择时复盘表 (.md)"); }
          catch { showToast("请手动选中下方复盘表复制"); }
        }
        return;
      }

      const fBtn = e.target.closest("[data-tm-focus]");
      if (fBtn && TV.mainChart) {
        const idx = parseInt(fBtn.dataset.tmFocus, 10);
        const total = ST.tvBars.length;
        if (Number.isFinite(idx) && total) {
          const rng = { from: Math.max(-0.5, idx - 45), to: Math.min(total + 16, idx + 45) };
          TV.mainChart.timeScale().setVisibleLogicalRange(rng);
          TV.volChart?.timeScale()?.setVisibleLogicalRange(rng);
          TV.facChart?.timeScale()?.setVisibleLogicalRange(rng);
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          updateHuds(idx);
        }
        return;
      }

      const dtf = e.target.closest("[data-tm-dualtf]");
      if (dtf) { ST.dualTf = dtf.dataset.tmDualtf; if (ST.dualScreen) refreshDualPane(); return; }

      const zBtn = e.target.closest("[data-tm-zoom]");
      if (zBtn && TV.mainChart) {
        const total = ST.tvBars.length;
        if (!total) return;
        const z = zBtn.dataset.tmZoom;
        if (z === "autoy") {
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TVC()?.resetPriceScale?.(TV.volChart);
          TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
          showToast("已恢复价格纵轴自动适应", 1400);
          return;
        }
        const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
        const span = cur ? Math.max(16, cur.to - cur.from) : 120;
        let rng;
        if (z === "in") rng = { from: Math.max(-0.5, (cur?.to ?? total) - Math.max(20, span * 0.72)), to: cur?.to ?? total + 12 };
        else if (z === "out") rng = { from: Math.max(-0.5, (cur?.to ?? total) - Math.min(total + 16, span * 1.38)), to: cur?.to ?? total + 12 };
        else if (z === "all") rng = { from: -2, to: total + 16 };
        else rng = { from: Math.max(-0.5, total - Math.min(total, 120)), to: total + 16 };
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.volChart?.timeScale()?.setVisibleLogicalRange(rng);
        TV.facChart?.timeScale()?.setVisibleLogicalRange(rng);
        if (z === "reset" || z === "all") {
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
        }
        return;
      }

      const act = e.target.closest("[data-tm-act]");
      if (act) {
        const a = act.dataset.tmAct;
        if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; savePrefs(); syncHeaderUI(); applyTheme(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; syncHeaderUI(); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; syncHeaderUI(); }
        else if (a === "toggle-dash") { ST.dashCollapsed = !ST.dashCollapsed; savePrefs(); syncHeaderUI(); }
        else if (a === "refresh-dash") { refreshMarketDashboard(); showToast("已刷新大势择时数据"); }
        else if (a === "dualsub") { ST.dualSub = !ST.dualSub; savePrefs(); syncHeaderUI(); setTimeout(scheduleOverlay, 60); }
        else if (a === "dual") {
          ST.dualScreen = !ST.dualScreen;
          const pane = document.getElementById("tmDualPane");
          if (pane) pane.style.display = ST.dualScreen ? "flex" : "none";
          syncHeaderUI();
          if (ST.dualScreen) refreshDualPane();
          setTimeout(scheduleOverlay, 60);
        }
        else if (a === "to-chan") {
          if (ST.isSyn) { showToast("合成指数请选个股或标准指数切入缠论"); return; }
          CS()?.openStockInChan?.(ST.code, ST.name, ST.isIdx);
        }
        else if (a === "cost") {
          if (ST.isSyn) { showToast("合成指数暂不支持持仓成本线"); return; }
          const curPx = ST.qt?.px || ST.tvBars?.[ST.tvBars.length - 1]?.c || 0;
          TVC()?.CostStore?.openPopover?.(act, {
            market: "CN", code: ST.code, name: ST.name, curPx, currency: "¥", greenUp: false,
            onChange: () => { runTimingAnalysis(ST.tvBars, true); showToast("已更新持仓成本线", 1400); }
          });
        }
        else if (a === "reanalyze") { loadStock(ST.code, ST.name, ST.isIdx, ST.tf, true, ST.isSyn); showToast("已重新拉取最新数据"); }
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target?.id === "tmInlineInp") {
        clearTimeout(_searchTimer);
        const val = e.target.value;
        _searchTimer = setTimeout(() => openSearchPop(val), 160);
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.target?.id === "tmInlineInp" && e.key === "Enter") { e.preventDefault(); submitSearch(); }
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#tmSearchPop") && !e.target.closest("#tmInlineBox")) closeSearchPop();
      if (!e.target.closest("#tmDocPop") && !e.target.closest("[data-tm-doc]")) showDocCard(null);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ST.fullscreen) { ST.fullscreen = false; syncHeaderUI(); }
      else if (e.altKey && (e.key === "r" || e.key === "R") && getLM()?.ST?.activeTab === "p07" && TV.mainChart) {
        e.preventDefault();
        const total = ST.tvBars.length;
        if (total) {
          const rng = { from: Math.max(-0.5, total - Math.min(total, 120)), to: total + 16 };
          TV.mainChart.timeScale().setVisibleLogicalRange(rng);
          TV.volChart?.timeScale()?.setVisibleLogicalRange(rng);
          TV.facChart?.timeScale()?.setVisibleLogicalRange(rng);
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
          showToast("Alt+R · 已自适应重置择时视图", 1400);
        }
      }
    });
  }

  function openStockInTiming(code, name = "", isIdx = false) {
    getLM()?.switchTab?.("p07");
    bindOnce();
    mountShellOnce();
    ST.mounted = true;
    loadStock(code, name, isIdx, "day");
    refreshMarketDashboard();
  }

  function onTabActivated(tabId) {
    if (tabId !== "p07") return;
    bindOnce();
    mountShellOnce();
    refreshMarketDashboard();
    if (!ST.mounted) {
      ST.mounted = true;
      loadStock("000001", "上证指数", true, "day");
    } else {
      syncHeaderUI();
      TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
      TVC()?.resetPriceScale?.(TV.facChart, scheduleOverlay);
      scheduleOverlay();
    }
  }

  window.LongMaiTimingStudio = {
    onTabActivated,
    openStockInTiming,
    loadStock,
    refreshMarketDashboard,
    state: ST
  };
})();
