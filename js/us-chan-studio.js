/**
 * ============================================================================
 * 龙脉 LongMai v25.0 · 08 美股 缠论 × 择时 专业工作台 (TradingView Official Core)
 * · 核心指数/ETF + 核心科技/AI算力/存储/光互联默认看盘矩阵 + 任意美股中英文直搜
 * · 日线 1,600+ 根(~6年) / 周线 800 根(15年) / 5-60分钟各 1,023 根零跨域直连
 * · 完整复用 108 课缠论引擎(笔/段/三层中枢/4维背驰/买卖点/完全分类/4周期共振)
 * · 内置美股高胜率择时信号 + 浮筹风险系数 + 区间震荡 + 5年真实回测
 * · 预置免费 Cloudflare Worker 盘前/盘后/24h夜盘实时网关（1分钟复制即解锁）
 * ============================================================================
 */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts || null;
  const TVC = () => window.LongMaiTVCore || null;
  const CE = () => window.LongMaiChanEngine || null;
  const TE = () => window.LongMaiTimingEngine || null;
  const getLM = () => window.LM || null;

  const PREFS_KEY = "longmai_us_chan_v25_prefs";
  const WATCH_KEY = "longmai_us_watchlist_v25";
  const GW_KEY = "longmai_us_gateway_url_v25";

  const US_INDICES = [
    { ticker: ".IXIC", qq: "us.IXIC", sina: "gb_ixic", yahoo: "^IXIC", name: "纳斯达克", short: "纳指", isIdx: true },
    { ticker: ".INX",  qq: "us.INX",  sina: "gb_inx",  yahoo: "^GSPC", name: "标普500", short: "标普", isIdx: true },
    { ticker: ".DJI",  qq: "us.DJI",  sina: "gb_dji",  yahoo: "^DJI",  name: "道琼斯", short: "道指", isIdx: true },
    { ticker: "QQQ",   qq: "usQQQ.OQ", sina: "gb_qqq", yahoo: "QQQ",   name: "纳指100 ETF", short: "QQQ", isIdx: false },
    { ticker: "SPY",   qq: "usSPY.AM", sina: "gb_spy", yahoo: "SPY",   name: "标普500 ETF", short: "SPY", isIdx: false },
    { ticker: "SOXX",  qq: "usSOXX.OQ", sina: "gb_soxx", yahoo: "SOXX", name: "半导体 ETF", short: "SOXX", isIdx: false },
    { ticker: "IWM",   qq: "usIWM.AM", sina: "gb_iwm", yahoo: "IWM",   name: "罗素2000", short: "IWM", isIdx: false },
    { ticker: "KWEB",  qq: "usKWEB.AM", sina: "gb_kweb", yahoo: "KWEB", name: "中概互联", short: "KWEB", isIdx: false }
  ];

  const US_TECH = [
    { ticker: "NVDA",  qq: "usNVDA.OQ",  sina: "gb_nvda",  yahoo: "NVDA",  name: "英伟达", tag: "AI算力" },
    { ticker: "AAPL",  qq: "usAAPL.OQ",  sina: "gb_aapl",  yahoo: "AAPL",  name: "苹果", tag: "消费电子" },
    { ticker: "MSFT",  qq: "usMSFT.OQ",  sina: "gb_msft",  yahoo: "MSFT",  name: "微软", tag: "云/AI" },
    { ticker: "GOOGL", qq: "usGOOGL.OQ", sina: "gb_googl", yahoo: "GOOGL", name: "谷歌", tag: "AI/搜索" },
    { ticker: "AMZN",  qq: "usAMZN.OQ",  sina: "gb_amzn",  yahoo: "AMZN",  name: "亚马逊", tag: "云/电商" },
    { ticker: "META",  qq: "usMETA.OQ",  sina: "gb_meta",  yahoo: "META",  name: "Meta", tag: "AI社交" },
    { ticker: "TSLA",  qq: "usTSLA.OQ",  sina: "gb_tsla",  yahoo: "TSLA",  name: "特斯拉", tag: "智驾/电车" },
    { ticker: "AVGO",  qq: "usAVGO.OQ",  sina: "gb_avgo",  yahoo: "AVGO",  name: "博通", tag: "ASIC/CPO" },
    { ticker: "TSM",   qq: "usTSM.N",    sina: "gb_tsm",   yahoo: "TSM",   name: "台积电", tag: "晶圆代工" },
    { ticker: "AMD",   qq: "usAMD.OQ",   sina: "gb_amd",   yahoo: "AMD",   name: "AMD", tag: "AI芯片" },
    { ticker: "MU",    qq: "usMU.OQ",    sina: "gb_mu",    yahoo: "MU",    name: "美光", tag: "HBM存储" },
    { ticker: "SNDK",  qq: "usSNDK.OQ",  sina: "gb_sndk",  yahoo: "SNDK",  name: "闪迪", tag: "NAND闪存" },
    { ticker: "COHR",  qq: "usCOHR.N",   sina: "gb_cohr",  yahoo: "COHR",  name: "Coherent", tag: "光模块" },
    { ticker: "LITE",  qq: "usLITE.OQ",  sina: "gb_lite",  yahoo: "LITE",  name: "Lumentum", tag: "光器件" },
    { ticker: "PLTR",  qq: "usPLTR.OQ",  sina: "gb_pltr",  yahoo: "PLTR",  name: "Palantir", tag: "AI软件" }
  ];

  const ALL_CURATED = [...US_INDICES, ...US_TECH];
  const CURATED_MAP = new Map(ALL_CURATED.map((x) => [x.ticker.toUpperCase(), x]));

  const TF_LIST = [
    { id: "m5", label: "5分" },
    { id: "m15", label: "15分" },
    { id: "m30", label: "30分" },
    { id: "m60", label: "60分" },
    { id: "day", label: "日线" },
    { id: "week", label: "周线" }
  ];

  const SUB_TABS = [
    { id: "macd", label: "MACD背驰" },
    { id: "risk", label: "浮筹风险系数(12)" },
    { id: "osc",  label: "区间震荡(多空搏杀)" },
    { id: "vol",  label: "成交量" },
    { id: "kdj",  label: "KDJ" },
    { id: "rsi",  label: "RSI" }
  ];

  function loadJson(key, fb) { try { return JSON.parse(localStorage.getItem(key) || "null") || fb; } catch { return fb; } }
  const savedP = loadJson(PREFS_KEY, {});

  const ST = {
    mounted: false,
    shellBuilt: false,
    ticker: "NVDA",
    qq: "usNVDA.OQ",
    sina: "gb_nvda",
    yahoo: "NVDA",
    name: "英伟达",
    isIdx: false,
    tf: "day",
    biMode: savedP.biMode || "new",
    subTab: savedP.subTab || "macd",
    greenUp: savedP.greenUp !== undefined ? !!savedP.greenUp : false, // default matches A-share red-up; 1-click toggle to green-up!
    lightCanvas: !!savedP.lightCanvas,
    extCandles: !!savedP.extCandles,
    dockOpen: true,
    dockTab: "diag", // diag | watch | backtest
    fullscreen: false,
    dualScreen: false,
    dualTf: "m60",
    gatewayUrl: (localStorage.getItem(GW_KEY) || "").trim(),
    layers: {
      fractals: true, strokes: true, segments: true, hubs: true, segHubs: false, quasiHubs: true,
      signals: true, callouts: true, trends: true, futurePaths: true, ma: true, boll: false,
      supertrend: false, chip: false, gaps: true, timingSigs: true,
      ...(savedP.layers || {})
    },
    watchlist: loadJson(WATCH_KEY, ["NVDA", "QQQ", "TSLA", "MU", "AVGO", "AAPL"]),
    cache: new Map(),
    quotes: new Map(), // ticker -> { px, pct, extPx, extPct, extTime, extVol, regTime, source }
    mtfCache: new Map(),
    tvBars: [],
    chanRes: null,
    tmRes: null,
    hoverIdx: -1,
    hitTargets: [],
    loading: false
  };

  const TV = {
    mainChart: null, subChart: null, candle: null, volBg: null,
    maLines: {}, bollU: null, bollM: null, bollL: null,
    subSeries: {}, priceLines: [], subLines: [], ro: null
  };
  const DUAL = { chart: null, candle: null, ma5: null, ma10: null, ro: null };

  let _ovRaf = 0, _searchTimer = 0, _toastTimer = 0, _pollTimer = 0, _jsonpSeq = 0;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fmtPx = (v) => (v == null || !Number.isFinite(+v)) ? "--" : (+v >= 1000 ? (+v).toFixed(1) : (+v).toFixed(2));
  const upCol = () => ST.greenUp ? "#10B981" : "#F23645";
  const dnCol = () => ST.greenUp ? "#F23645" : "#089981";

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        biMode: ST.biMode, subTab: ST.subTab, greenUp: ST.greenUp,
        lightCanvas: ST.lightCanvas, extCandles: ST.extCandles, layers: ST.layers
      }));
    } catch {}
  }
  function saveWatch() { try { localStorage.setItem(WATCH_KEY, JSON.stringify(ST.watchlist)); } catch {} }

  function showToast(msg, ms = 2200) {
    const el = document.getElementById("usToast");
    if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.remove("show"), ms);
  }

  function getPalette() {
    return ST.lightCanvas
      ? { bg: "#FAFBFC", text: "#475569", grid: "rgba(15, 23, 42, 0.055)", border: "#CBD5E1", cross: "rgba(30, 41, 59, 0.45)", labelBg: "#0F172A" }
      : { bg: "#0D111A", text: "#8B95A7", grid: "rgba(42, 48, 64, 0.65)", border: "#222938", cross: "rgba(209, 212, 220, 0.45)", labelBg: "#2E3548" };
  }

  // --- US Eastern Market Session Clock ---
  function getUsSessionInfo() {
    const now = new Date();
    const etStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    }).format(now);
    const bjStr = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(now);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false
    }).formatToParts(now);
    const wd = parts.find((p) => p.type === "weekday")?.value || "Mon";
    const hr = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
    const mn = parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
    const mins = hr * 60 + mn;

    let badge = "🌙 24h 夜盘时段", tone = "ext";
    if (wd === "Sat" || (wd === "Sun" && mins < 20 * 60) || (wd === "Fri" && mins >= 20 * 60)) {
      badge = "⏸ 周末休市"; tone = "off";
    } else if (mins >= 9 * 60 + 30 && mins < 16 * 60) {
      badge = "🔔 盘中常规交易"; tone = "live";
    } else if (mins >= 4 * 60 && mins < 9 * 60 + 30) {
      badge = "🌅 盘前交易 (Pre)"; tone = "ext";
    } else if (mins >= 16 * 60 && mins < 20 * 60) {
      badge = "🌆 盘后交易 (Post)"; tone = "ext";
    }
    return { etStr, bjStr, badge, tone };
  }

  // --- Data Fetchers: 1) Tencent usfqkline (6+yr daily / 15yr weekly) 2) Sina US_MinKService (1,023 bars!) 3) Tencent/Gateway Quotes ---
  async function fetchJsonSafe(url, ms = 8500) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!r.ok) return null;
      return await r.json();
    } catch { return null; } finally { clearTimeout(t); }
  }

  function loadScriptJsonp(url, cbName, ms = 8500) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      let done = false;
      const cleanup = () => { clearTimeout(tm); if (s.parentNode) s.parentNode.removeChild(s); try { delete window[cbName]; } catch {} };
      const tm = setTimeout(() => { if (!done) { done = true; cleanup(); reject(new Error("timeout")); } }, ms);
      window[cbName] = (data) => { if (!done) { done = true; cleanup(); resolve(data); } };
      s.onerror = () => { if (!done) { done = true; cleanup(); reject(new Error("err")); } };
      s.src = url;
      document.head.appendChild(s);
    });
  }

  function parseQqRows(rows) {
    return (rows || []).map((r) => ({
      t: String(r[0]), o: +r[1], c: +r[2], h: +r[3], l: +r[4], v: +r[5] || 0
    })).filter((b) => Number.isFinite(b.c) && b.c > 0);
  }

  async function fetchUsDailyOrWeekly(qqSym, tf) {
    const type = tf === "week" ? "week" : "day";
    const trySym = async (sym) => {
      if (type === "day") {
        const [oldJ, newJ] = await Promise.all([
          fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},day,2019-06-01,2024-06-30,1000,qfq`, 9000),
          fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},day,,,800,qfq`, 9000)
        ]);
        const dOld = oldJ?.data?.[sym] || {};
        const dNew = newJ?.data?.[sym] || {};
        const rowsOld = dOld.qfqday || dOld.day || [];
        const rowsNew = dNew.qfqday || dNew.day || [];
        const map = new Map();
        for (const b of parseQqRows(rowsOld)) map.set(b.t, b);
        for (const b of parseQqRows(rowsNew)) map.set(b.t, b);
        const bars = Array.from(map.values()).sort((a, b) => a.t.localeCompare(b.t));
        const qtArr = dNew?.qt?.[sym] || null;
        return { bars, qtArr };
      } else {
        const j = await fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},week,,,800,qfq`, 9000);
        const d = j?.data?.[sym] || {};
        const bars = parseQqRows(d.qfqweek || d.week || []);
        return { bars, qtArr: d?.qt?.[sym] || null };
      }
    };

    // Try exact suffix first, then alternate NYSE (.N) / NASDAQ (.OQ) / AMEX (.AM) if needed
    const candidates = [qqSym];
    if (!qqSym.includes(".") && qqSym.startsWith("us")) {
      candidates.push(`${qqSym}.OQ`, `${qqSym}.N`, `${qqSym}.AM`);
    } else if (qqSym.endsWith(".OQ")) {
      candidates.push(qqSym.replace(".OQ", ".N"), qqSym.replace(".OQ", ".AM"));
    } else if (qqSym.endsWith(".N")) {
      candidates.push(qqSym.replace(".N", ".OQ"), qqSym.replace(".N", ".AM"));
    }

    for (const sym of candidates) {
      const res = await trySym(sym);
      if (res.bars.length) return { ...res, resolvedQq: sym };
    }
    return { bars: [], qtArr: null, resolvedQq: qqSym };
  }

  async function fetchUsMinute(ticker, tf) {
    // Optional Yahoo Extended-Hours minute candles via user's free Cloudflare Worker!
    if (ST.gatewayUrl && ST.extCandles) {
      const iv = tf === "m5" ? "5m" : tf === "m15" ? "15m" : tf === "m30" ? "30m" : "60m";
      const rng = tf === "m5" ? "5d" : tf === "m15" ? "1mo" : "3mo";
      const ySym = CURATED_MAP.get(ticker.toUpperCase())?.yahoo || ticker.toUpperCase();
      const base = ST.gatewayUrl.replace(/\/+$/, "");
      const j = await fetchJsonSafe(`${base}/?mode=yahoo&sym=${encodeURIComponent(ySym)}&interval=${iv}&range=${rng}`, 9000);
      const r0 = j?.chart?.result?.[0];
      const ts = r0?.timestamp || [];
      const q = r0?.indicators?.quote?.[0];
      if (ts.length && q) {
        const bars = [];
        for (let i = 0; i < ts.length; i++) {
          const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i], v = q.volume?.[i] || 0;
          if (!Number.isFinite(c) || c <= 0) continue;
          const dt = new Date(ts[i] * 1000);
          const s = dt.toISOString().replace("T", " ").slice(0, 16);
          bars.push({ t: s, _tvTime: ts[i], o: o ?? c, h: h ?? c, l: l ?? c, c, v });
        }
        if (bars.length >= 20) return bars;
      }
    }

    // Default zero-CORS, zero-Referer Sina US_MinKService JSONP -> 1,023 bars per timeframe!
    const period = tf === "m5" ? 5 : tf === "m15" ? 15 : tf === "m30" ? 30 : 60;
    const cleanSym = ticker.startsWith(".") ? (ticker === ".IXIC" ? "qqq" : ticker === ".INX" ? "spy" : "dia") : ticker.toLowerCase();
    const cb = `__lmUsMin_${++_jsonpSeq}_${Date.now()}`;
    try {
      const arr = await loadScriptJsonp(
        `https://stock.finance.sina.com.cn/usstock/api/jsonp_v2.php/${cb}/US_MinKService.getMinK?symbol=${encodeURIComponent(cleanSym)}&type=${period}&___qn=3`,
        cb, 9000
      );
      if (Array.isArray(arr) && arr.length) {
        return arr.map((x) => ({
          t: String(x.d || "").slice(0, 16),
          o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v || 0
        })).filter((b) => Number.isFinite(b.c) && b.c > 0);
      }
    } catch {}
    return [];
  }

  async function fetchUsKlines(item, tf, force = false) {
    const key = `${item.ticker}_${tf}_${ST.extCandles && ST.gatewayUrl ? "ext" : "reg"}`;
    if (!force && ST.cache.has(key)) return ST.cache.get(key);
    let bars = [];
    if (tf === "day" || tf === "week") {
      const res = await fetchUsDailyOrWeekly(item.qq, tf);
      bars = res.bars;
      if (res.resolvedQq) item.qq = res.resolvedQq;
    } else {
      bars = await fetchUsMinute(item.ticker, tf);
    }
    if (bars.length) ST.cache.set(key, bars);
    return bars;
  }

  // --- Batch Real-Time Quote Poller (Tencent Direct + Optional Cloudflare Worker Extended-Hours!) ---
  async function pollUsQuotes() {
    const items = [...ALL_CURATED];
    // Add active custom ticker if not curated
    if (!CURATED_MAP.has(ST.ticker.toUpperCase())) {
      items.push({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, name: ST.name });
    }

    // 1) Gateway mode (Real-time Pre-Market + After-Hours + 24h Overnight!)
    if (ST.gatewayUrl) {
      const syms = items.map((x) => x.sina).filter(Boolean).join(",");
      const base = ST.gatewayUrl.replace(/\/+$/, "");
      const j = await fetchJsonSafe(`${base}/?mode=sina&syms=${encodeURIComponent(syms)}`, 6500);
      if (j?.ok && j.data) {
        for (const it of items) {
          const q = j.data[it.sina];
          if (!q || !q.px) continue;
          ST.quotes.set(it.ticker.toUpperCase(), {
            px: q.px, pct: q.pct, chg: q.chg, vol: q.vol,
            extPx: q.extPx, extPct: q.extPct, extChg: q.extChg,
            extTime: q.extTime, extVol: q.extVol, regTime: q.regTime,
            source: "实时含盘前/盘后/夜盘"
          });
        }
        renderTickerStrip();
        syncHeaderUI();
        return;
      }
    }

    // 2) Zero-Setup Direct Browser Tencent Quote Fallback (ACAO: *)
    try {
      const qSyms = items.map((x) => x.ticker.startsWith(".") ? `us${x.ticker}` : `us${x.ticker.toUpperCase()}`);
      const r = await fetch(`https://web.sqt.gtimg.cn/q=${qSyms.join(",")}`, { cache: "no-store" });
      if (r.ok) {
        const txt = new TextDecoder("gb18030").decode(await r.arrayBuffer());
        for (const m of txt.matchAll(/v_us([^=]+)="([^"]+)";/g)) {
          const rawKey = m[1].toUpperCase();
          const f = m[2].split("~");
          if (f.length < 35) continue;
          const tk = rawKey.startsWith(".") ? rawKey : rawKey.split(".")[0];
          const px = parseFloat(f[3]) || 0;
          const pct = parseFloat(f[32]) || 0;
          if (px > 0) {
            ST.quotes.set(tk, {
              px, pct, chg: parseFloat(f[31]) || 0, vol: parseFloat(f[6]) || 0,
              extPx: 0, extPct: 0, extTime: "", regTime: f[30] || "",
              source: "常规盘直连"
            });
          }
        }
      }
    } catch {}
    renderTickerStrip();
    syncHeaderUI();
  }

  // --- Search Any US Stock (Tencent Smartbox JSONP t=us) ---
  function searchUsSmartbox(q) {
    return new Promise((resolve) => {
      const s = document.createElement("script");
      const tm = setTimeout(() => { if (s.parentNode) s.parentNode.removeChild(s); resolve([]); }, 5000);
      s.onload = () => {
        clearTimeout(tm);
        if (s.parentNode) s.parentNode.removeChild(s);
        const raw = String(window.v_hint || "");
        const rows = raw.split("^").map((line) => line.split("~")).filter((f) => f.length >= 4 && f[0] === "us");
        resolve(rows.map((f) => {
          const full = f[1].toUpperCase(); // e.g. NVDA.OQ
          const tk = full.split(".")[0];
          return { ticker: tk, qq: `us${full}`, sina: `gb_${tk.toLowerCase()}`, yahoo: tk, name: f[2] || tk, isIdx: false };
        }));
      };
      s.onerror = () => { clearTimeout(tm); if (s.parentNode) s.parentNode.removeChild(s); resolve([]); };
      s.src = `https://smartbox.gtimg.cn/s3/?v=2&q=${encodeURIComponent(q)}&t=us`;
      document.head.appendChild(s);
    });
  }

  // --- TradingView Chart Engine ---
  function initCharts() {
    const lwc = LWC();
    const mMount = document.getElementById("usMainMount");
    const sMount = document.getElementById("usSubMount");
    const stage = document.getElementById("usStage");
    if (!lwc || !mMount || !sMount || !stage || TV.mainChart) return;

    const pal = getPalette();
    const W = Math.max(320, mMount.clientWidth || stage.clientWidth || 820);
    const H1 = Math.max(240, mMount.clientHeight || 400);
    const H2 = Math.max(105, sMount.clientHeight || 145);

    const common = {
      layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10.2 },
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

    const mainChart = lwc.createChart(mMount, {
      ...common, width: W, height: H1,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.18 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 22, barSpacing: 8, minBarSpacing: 0.4 }
    });
    const subChart = lwc.createChart(sMount, {
      ...common, width: W, height: H2,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.22, bottom: 0.08 } },
      timeScale: { borderColor: pal.border, visible: true, rightOffset: 22, barSpacing: 8, minBarSpacing: 0.4, timeVisible: true, secondsVisible: false }
    });

    const candle = mainChart.addCandlestickSeries({
      upColor: upCol(), downColor: dnCol(), borderVisible: false, wickUpColor: upCol(), wickDownColor: dnCol()
    });
    const volBg = mainChart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "", priceLineVisible: false, lastValueVisible: false });
    mainChart.priceScale("").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

    const mkL = (ch, c, lw = 1.3, dash = false) => ch.addLineSeries({
      color: c, lineWidth: lw, lineStyle: dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });

    TV.maLines = {
      ma5: mkL(mainChart, "#F59E0B", 1.7),
      ma10: mkL(mainChart, "#38BDF8", 1.4),
      ma20: mkL(mainChart, "#A855F7", 1.25),
      ma60: mkL(mainChart, "#EC4899", 1.15)
    };
    TV.bollU = mkL(mainChart, "rgba(244,114,182,0.8)", 1.1, true);
    TV.bollM = mkL(mainChart, "rgba(251,191,36,0.8)", 1.1);
    TV.bollL = mkL(mainChart, "rgba(56,189,248,0.8)", 1.1, true);

    TV.subSeries = {
      hist: subChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }),
      dif: mkL(subChart, "#F59E0B", 1.35),
      dea: mkL(subChart, "#38BDF8", 1.35),
      risk: mkL(subChart, "#E879F9", 2.1),
      oscJ: mkL(subChart, "#E879F9", 2.0),
      kdjK: mkL(subChart, "#F59E0B", 1.3),
      kdjD: mkL(subChart, "#38BDF8", 1.3),
      kdjJ: mkL(subChart, "#E879F9", 1.4),
      rsi6: mkL(subChart, "#F59E0B", 1.4),
      rsi12: mkL(subChart, "#38BDF8", 1.25)
    };

    TVC()?.linkTimeScales?.(mainChart, subChart, scheduleOverlay);
    TVC()?.bindDblClickAutoScale?.(mMount, mainChart, scheduleOverlay);
    TVC()?.bindDblClickAutoScale?.(sMount, subChart);

    const onCross = (src, dst, isMain) => (param) => {
      const bars = ST.tvBars;
      if (!bars.length) return;
      if (!param || param.logical == null || !param.point || param.point.x < 0) {
        ST.hoverIdx = -1;
        try { dst.clearCrosshairPosition(); } catch {}
        updateHuds(bars.length - 1);
        hideHoverCard();
        return;
      }
      const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
      ST.hoverIdx = idx;
      const b = bars[idx];
      try {
        if (!isMain) dst.setCrosshairPosition(b.c, b._tvTime, candle);
      } catch {}
      updateHuds(idx);
      if (isMain) checkHover(param.point.x, param.point.y);
      else hideHoverCard();
    };
    mainChart.subscribeCrosshairMove(onCross(mainChart, subChart, true));
    subChart.subscribeCrosshairMove(onCross(subChart, mainChart, false));

    const ro = new ResizeObserver(() => {
      const w = mMount.clientWidth, h1 = mMount.clientHeight, h2 = sMount.clientHeight;
      if (w > 60 && h1 > 80) {
        mainChart.applyOptions({ width: w, height: h1 });
        subChart.applyOptions({ width: w, height: Math.max(85, h2) });
        scheduleOverlay();
      }
    });
    ro.observe(stage);

    TV.mainChart = mainChart; TV.subChart = subChart; TV.candle = candle; TV.volBg = volBg; TV.ro = ro;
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

  function applySubVisibility() {
    if (!TV.subChart || !LWC()) return;
    const lwc = LWC(), sp = ST.subTab;
    TV.subLines.forEach((pl) => {
      try { TV.subSeries.risk?.removePriceLine(pl); } catch {}
      try { TV.subSeries.oscJ?.removePriceLine(pl); } catch {}
    });
    TV.subLines = [];

    const vis = {
      hist: sp === "macd" || sp === "vol" || sp === "risk",
      dif: sp === "macd", dea: sp === "macd",
      risk: sp === "risk", oscJ: sp === "osc",
      kdjK: sp === "kdj", kdjD: sp === "kdj", kdjJ: sp === "kdj",
      rsi6: sp === "rsi", rsi12: sp === "rsi"
    };
    Object.entries(vis).forEach(([k, v]) => TV.subSeries[k]?.applyOptions({ visible: v }));

    const bars = ST.tvBars, R = ST.chanRes, TR = ST.tmRes;
    if (bars.length && R && TR) {
      if (sp === "macd") {
        TV.subSeries.hist.setData(bars.map((b, i) => ({
          time: b._tvTime, value: R.ind.hist[i] || 0,
          color: (R.ind.hist[i] || 0) >= 0 ? "rgba(242,54,69,0.78)" : "rgba(8,153,129,0.78)"
        })));
      } else if (sp === "vol") {
        TV.subSeries.hist.setData(bars.map((b) => ({
          time: b._tvTime, value: b.v || 0,
          color: b.c >= b.o ? (ST.greenUp ? "rgba(16,185,129,0.7)" : "rgba(242,54,69,0.7)") : (ST.greenUp ? "rgba(242,54,69,0.7)" : "rgba(8,153,129,0.7)")
        })));
      } else if (sp === "risk") {
        TV.subSeries.hist.setData(bars.map((b, i) => ({
          time: b._tvTime, value: TR.riskCoeff[i] < 30 ? (30 - TR.riskCoeff[i]) : 0,
          color: TR.riskCoeff[i] < 30 ? "rgba(242,54,69,0.4)" : "rgba(0,0,0,0)"
        })));
        [[80, "#3B82F6", "高位80"], [70, "#EF4444", "超买70"], [30, "#10B981", "超卖30"], [20, "#B45309", "底部20"]].forEach(([p, c, t]) => {
          TV.subLines.push(TV.subSeries.risk.createPriceLine({ price: p, color: c, lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: t }));
        });
      } else if (sp === "osc") {
        [[100, "#10B981", "上线100"], [85, "#EF4444", "警戒85"], [0, "#B45309", "下线0"]].forEach(([p, c, t]) => {
          TV.subLines.push(TV.subSeries.oscJ.createPriceLine({ price: p, color: c, lineWidth: p === 85 ? 1.4 : 1, lineStyle: p === 85 ? lwc.LineStyle.Solid : lwc.LineStyle.Dashed, axisLabelVisible: true, title: t }));
        });
      }
    }
    TVC()?.resetPriceScale?.(TV.subChart);
    updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, bars.length - 1));
  }

  function applyThemeAndColors() {
    const pal = getPalette();
    const opts = {
      layout: { background: { color: pal.bg }, textColor: pal.text },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      crosshair: { vertLine: { color: pal.cross, labelBackgroundColor: pal.labelBg }, horzLine: { color: pal.cross, labelBackgroundColor: pal.labelBg } },
      rightPriceScale: { borderColor: pal.border }, timeScale: { borderColor: pal.border }
    };
    TV.mainChart?.applyOptions(opts);
    TV.subChart?.applyOptions(opts);
    TV.candle?.applyOptions({ upColor: upCol(), downColor: dnCol(), wickUpColor: upCol(), wickDownColor: dnCol() });
    DUAL.chart?.applyOptions(opts);
    DUAL.candle?.applyOptions({ upColor: upCol(), downColor: dnCol(), wickUpColor: upCol(), wickDownColor: dnCol() });
    scheduleOverlay();
  }

  function runAnalysis(rawBars, keepView = false) {
    if (!rawBars?.length || !CE()) { ST.tvBars = []; ST.chanRes = null; ST.tmRes = null; renderDock(); return; }
    const isMin = ST.tf.startsWith("m");
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(rawBars, isMin) : rawBars;
    ST.tvBars = tvBars;
    ST.chanRes = CE().analyze(tvBars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf: ST.tf });
    ST.tmRes = TE()?.analyze(tvBars, { isMin, isUS: true }) || null;

    initCharts();
    if (TV.mainChart && TV.candle && ST.chanRes) {
      // Clear stale price lines BEFORE setData() (100% immune to Y-axis lock across 24,000-pt Nasdaq <-> $138 NVDA!)
      TV.priceLines.forEach((pl) => { try { TV.candle.removePriceLine(pl); } catch {} });
      TV.priceLines = [];

      TV.subChart.applyOptions({ timeScale: { timeVisible: isMin, secondsVisible: false } });
      TV.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      TV.volBg.setData(tvBars.map((b) => ({
        time: b._tvTime, value: b.v || 0,
        color: b.c >= b.o ? (ST.greenUp ? "rgba(16,185,129,0.32)" : "rgba(242,54,69,0.32)") : (ST.greenUp ? "rgba(242,54,69,0.32)" : "rgba(8,153,129,0.32)")
      })));

      const ind = ST.chanRes.ind;
      ["ma5", "ma10", "ma20", "ma60"].forEach((k) => {
        pushLine(TV.maLines[k], tvBars, ind[k]);
        TV.maLines[k].applyOptions({ visible: !!ST.layers.ma });
      });
      if (ind.boll) {
        pushLine(TV.bollU, tvBars, ind.boll.upper);
        pushLine(TV.bollM, tvBars, ind.boll.mid);
        pushLine(TV.bollL, tvBars, ind.boll.lower);
      }
      [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.applyOptions({ visible: !!ST.layers.boll }));

      pushLine(TV.subSeries.dif, tvBars, ind.dif);
      pushLine(TV.subSeries.dea, tvBars, ind.dea);
      if (ST.tmRes) {
        pushLine(TV.subSeries.risk, tvBars, ST.tmRes.riskCoeff);
        pushLine(TV.subSeries.oscJ, tvBars, ST.tmRes.rangeOsc.J);
      }
      if (ind.kdj) {
        pushLine(TV.subSeries.kdjK, tvBars, ind.kdj.k);
        pushLine(TV.subSeries.kdjD, tvBars, ind.kdj.d);
        pushLine(TV.subSeries.kdjJ, tvBars, ind.kdj.j);
      }
      if (ind.rsi) {
        pushLine(TV.subSeries.rsi6, tvBars, ind.rsi.r6);
        pushLine(TV.subSeries.rsi12, tvBars, ind.rsi.r12);
      }

      const hub = ST.chanRes.diag?.lastHub;
      if (hub && ST.layers.hubs && LWC()) {
        TV.priceLines.push(TV.candle.createPriceLine({ price: hub.zg, color: "#F59E0B", lineWidth: 1, lineStyle: LWC().LineStyle.Dashed, axisLabelVisible: true, title: "ZG压力" }));
        TV.priceLines.push(TV.candle.createPriceLine({ price: hub.zd, color: "#38BDF8", lineWidth: 1, lineStyle: LWC().LineStyle.Dashed, axisLabelVisible: true, title: "ZD支撑" }));
      }

      applySubVisibility();

      if (!keepView) {
        const total = tvBars.length;
        const win = Math.min(total, ST.tf === "week" ? 110 : 125);
        const rng = { from: Math.max(-0.5, total - win), to: total + 22 };
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.subChart.timeScale().setVisibleLogicalRange(rng);
        TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
        TVC()?.resetPriceScale?.(TV.subChart);
      }
    }

    syncHeaderUI();
    updateHuds(tvBars.length - 1);
    renderDock();
    scheduleOverlay();
    if (ST.dualScreen) refreshDualPane();
  }

  // --- Full 108-Lesson Chan + US Timing Overlay Canvas ---
  function scheduleOverlay() {
    if (_ovRaf) return;
    _ovRaf = requestAnimationFrame(() => { _ovRaf = 0; drawOverlay(); });
  }

  function drawOverlay() {
    const cv = document.getElementById("usMainOverlay");
    const wrap = document.getElementById("usMainWrap");
    if (!cv || !wrap || !TV.mainChart || !TV.candle || !ST.chanRes || !ST.tvBars.length) return;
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
    const bars = ST.tvBars, R = ST.chanRes, TR = ST.tmRes, L = ST.layers;
    const start = Math.max(0, Math.floor(vr.from) - 2);
    const end = Math.min(bars.length - 1, Math.ceil(vr.to) + 2);
    const wideView = (end - start) > 320;
    const plotW = Math.max(100, W - 68);
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => TV.candle.priceToCoordinate(p);
    const roundRect = TVC()?.roundRect || ((c, x, y, w, h) => c.rect(x, y, w, h));

    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, plotW, H); ctx.clip();

    // 1. Unfilled Earnings/Momentum Gaps
    if (L.gaps && R.ind?.gaps?.length && !wideView) {
      for (const g of R.ind.gaps) {
        if (g.idx > end) continue;
        const x1 = xOf(g.idx), y1 = yOf(g.top), y2 = yOf(g.bot);
        if (x1 == null || y1 == null || y2 == null) continue;
        const rx = Math.max(4, x1 - 4), ry = Math.min(y1, y2), rh = Math.max(3, Math.abs(y2 - y1));
        ctx.fillStyle = g.dir === 1 ? "rgba(242,54,69,0.10)" : "rgba(16,185,129,0.10)";
        ctx.fillRect(rx, ry, plotW - rx, rh);
        ctx.font = "800 8.8px Inter, sans-serif";
        ctx.fillStyle = g.dir === 1 ? "#FB7185" : "#34D399";
        ctx.textAlign = "left";
        ctx.fillText(`未补缺口 ${fmtPx(g.bot)}–${fmtPx(g.top)}`, ry > H - 46 ? Math.max(46, rx + 4) : (rx + 4), ry + Math.min(10, rh - 1));
      }
    }

    // 2. SuperTrend
    if (L.supertrend && R.ind?.supertrend?.line) {
      const stL = R.ind.supertrend.line, stD = R.ind.supertrend.dir;
      ctx.lineWidth = 2;
      for (let i = Math.max(1, start); i <= end; i++) {
        if (stL[i] == null || stL[i - 1] == null || stD[i] !== stD[i - 1]) continue;
        const x1 = xOf(i - 1), y1 = yOf(stL[i - 1]), x2 = xOf(i), y2 = yOf(stL[i]);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.strokeStyle = stD[i] === 1 ? upCol() : dnCol();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }

    // 3. 3-Tier Chan ZhongShu Boxes (Segment Hubs + Stroke Hubs + Quasi-Hubs)
    if (L.segHubs) {
      for (const sh of (R.segHubs || [])) {
        if (sh.endRaw < start || sh.startRaw > end) continue;
        const x1 = xOf(sh.startRaw), x2 = xOf(sh.endRaw), y1 = yOf(sh.zg), y2 = yOf(sh.zd);
        if ([x1, x2, y1, y2].some((v) => v == null)) continue;
        ctx.fillStyle = "rgba(168,85,247,0.11)"; ctx.strokeStyle = "rgba(192,132,252,0.72)"; ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 3]);
        ctx.fillRect(x1, Math.min(y1, y2), Math.max(6, x2 - x1), Math.max(4, Math.abs(y2 - y1)));
        ctx.strokeRect(x1, Math.min(y1, y2), Math.max(6, x2 - x1), Math.max(4, Math.abs(y2 - y1)));
        ctx.setLineDash([]);
      }
    }
    if (L.hubs) {
      for (const h of (R.hubs || [])) {
        if (h.endRaw < start || h.startRaw > end) continue;
        const x1 = xOf(h.startRaw), x2 = xOf(h.endRaw), y1 = yOf(h.zg), y2 = yOf(h.zd);
        if ([x1, x2, y1, y2].some((v) => v == null)) continue;
        const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.max(6, Math.abs(x2 - x1)), rh = Math.max(4, Math.abs(y2 - y1));
        ctx.fillStyle = h.upgraded ? "rgba(245,158,11,0.13)" : "rgba(41,98,255,0.13)";
        ctx.strokeStyle = h.upgraded ? "rgba(245,158,11,0.8)" : "rgba(96,165,250,0.78)";
        ctx.lineWidth = 1.3;
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh);
        ctx.font = "800 9.4px Inter, sans-serif";
        ctx.fillStyle = h.upgraded ? "#FBBF24" : "#60A5FA";
        ctx.textAlign = "left";
        ctx.fillText(`中枢#${h.id}·${h.strokeCount}笔 [${fmtPx(h.zd)}–${fmtPx(h.zg)}]`, rx + 4, Math.max(14, ry - 4));
        ST.hitTargets.push({ x: rx, y: ry, w: rw, h: rh, title: `笔中枢 #${h.id} (${h.evolution})`, lesson: h.lesson, body: `ZG=${fmtPx(h.zg)} · ZD=${fmtPx(h.zd)} · 振幅 ${h.ampPct}%` });
      }
    }
    if (L.quasiHubs) {
      for (const q of (R.quasiHubs || [])) {
        if (q.endRaw < start || q.startRaw > end) continue;
        const x1 = xOf(q.startRaw), x2 = xOf(q.endRaw), y1 = yOf(q.zg), y2 = yOf(q.zd);
        if ([x1, x2, y1, y2].some((v) => v == null)) continue;
        const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.max(6, Math.abs(x2 - x1)), rh = Math.max(4, Math.abs(y2 - y1));
        ctx.fillStyle = "rgba(20,184,166,0.12)"; ctx.strokeStyle = "rgba(45,212,191,0.72)"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh); ctx.setLineDash([]);
        ctx.font = "800 8.8px Inter, sans-serif"; ctx.fillStyle = "#2DD4BF"; ctx.textAlign = "left";
        ctx.fillText(`类中枢(${q.span}K) [${fmtPx(q.zd)}–${fmtPx(q.zg)}]`, rx + 3, Math.max(14, ry - 3));
      }
    }

    // 4. Strokes & Segments & Trendlines
    if (L.strokes) {
      ctx.lineWidth = 1.85;
      for (const s of (R.strokes || [])) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const x1 = xOf(s.startRaw), y1 = yOf(s.startPrice), x2 = xOf(s.endRaw), y2 = yOf(s.endPrice);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.strokeStyle = s.dir === 1 ? "#F59E0B" : "#38BDF8";
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      if (R.pendingStroke) {
        const ps = R.pendingStroke;
        const x1 = xOf(ps.startRaw), y1 = yOf(ps.startPrice), x2 = xOf(ps.endRaw), y2 = yOf(ps.endPrice);
        if ([x1, y1, x2, y2].every((v) => v != null)) {
          ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = ps.dir === 1 ? "#F59E0B" : "#38BDF8";
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
        }
      }
    }
    if (L.segments) {
      for (const seg of (R.segments || [])) {
        if (seg.endRaw < start - 1 || seg.startRaw > end + 1) continue;
        const x1 = xOf(seg.startRaw), y1 = yOf(seg.startPrice), x2 = xOf(seg.endRaw), y2 = yOf(seg.endPrice);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.save(); ctx.lineWidth = 2.7; ctx.strokeStyle = seg.dir === 1 ? "#C084FC" : "#EC4899";
        if (!seg.confirmed) ctx.setLineDash([7, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
      }
    }
    if (L.trends) {
      for (const tl of (R.trendLines || [])) {
        if (tl.i2 < start - 4 || tl.i1 > end + 4) continue;
        const slope = (tl.p2 - tl.p1) / Math.max(1, tl.i2 - tl.i1);
        const extIdx = Math.min(bars.length - 1, tl.i2 + 16);
        const x1 = xOf(tl.i1), y1 = yOf(tl.p1), x2 = xOf(extIdx), y2 = yOf(tl.p2 + slope * (extIdx - tl.i2));
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.save(); ctx.strokeStyle = tl.kind.endsWith("res") ? "rgba(248,113,113,0.75)" : "rgba(52,211,153,0.75)";
        ctx.lineWidth = 1.35; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
      }
    }

    // 5. Anti-Overlap Chan Signals + US Timing Signals
    const placed = [];
    const overlaps = (x, y, w, h) => placed.some((b) => x < b.x + b.w + 3 && x + w + 3 > b.x && y < b.y + b.h + 2 && y + h + 2 > b.y);
    const drawBadge = (x, y, text, col, isBuy, title, lesson, body) => {
      ctx.font = "800 9.6px Inter, sans-serif"; ctx.textAlign = "center";
      const pw = Math.max(30, ctx.measureText(text).width + 11), ph = 17;
      const bx = Math.max(4, Math.min(plotW - pw - 4, x - pw / 2));
      let by = isBuy ? Math.min(H - ph - 6, y + 12) : Math.max(32, y - ph - 12);
      const step = isBuy ? (ph + 3) : -(ph + 3);
      for (let t = 0; t < 4; t++) {
        if (!overlaps(bx, by, pw, ph)) break;
        const ny = by + step;
        if (ny >= 30 && ny <= H - ph - 6) by = ny; else { if (wideView) return; break; }
      }
      placed.push({ x: bx, y: by, w: pw, h: ph });
      ctx.strokeStyle = col; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, isBuy ? y + 3 : y - 3); ctx.lineTo(bx + pw / 2, isBuy ? by : by + ph); ctx.stroke();
      ctx.fillStyle = col; roundRect(ctx, bx, by, pw, ph, 5); ctx.fill();
      ctx.fillStyle = "#FFF"; ctx.fillText(text, bx + pw / 2, by + 11.8);
      ST.hitTargets.push({ x: bx, y: by, w: pw, h: ph, title, lesson, body });
    };

    if (L.signals) {
      const sCol = (c) => ({ "1B": "#10B981", "2B": "#06B6D4", "L2B": "#0D9488", "3B": "#F59E0B", "1S": "#EF4444", "2S": "#F43F5E", "3S": "#EA580C" })[c] || "#2962FF";
      for (const sig of (R.signals || [])) {
        if (sig.rawIdx < start || sig.rawIdx > end) continue;
        if (wideView && sig.code !== "1B" && sig.code !== "1S" && sig.code !== "3B" && sig.code !== "3S") continue;
        const x = xOf(sig.rawIdx), y = yOf(sig.price);
        if (x == null || y == null) continue;
        drawBadge(x, y, sig.label, sCol(sig.code), sig.side === "buy", `${sig.label} · ${fmtPx(sig.price)}`, sig.lesson || "缠论买卖点", sig.detail);
      }
    }

    if (L.timingSigs && TR?.signals?.length && !wideView) {
      for (const ts2 of TR.signals) {
        if (ts2.idx < start || ts2.idx > end) continue;
        if (ts2.code !== "BRK_20H" && ts2.code !== "MIN_RSI_MACD" && ts2.code !== "MACD_TOPDIV") continue;
        const x = xOf(ts2.idx), y = yOf(ts2.price);
        if (x == null || y == null) continue;
        drawBadge(x, y, ts2.label, ts2.col, ts2.side === "buy", `${ts2.label} · ${fmtPx(bars[ts2.idx]?.c)}`, "美股择时信号", ts2.detail);
      }
    }

    // 6. Right-Margin 3 Complete Classification Future Ghost Paths
    if (L.futurePaths && R.futurePaths?.length) {
      const lastIdx = bars.length - 1;
      const x0 = xOf(lastIdx), y0 = yOf(bars[lastIdx].c);
      const safeRight = plotW - 58;
      if (x0 != null && y0 != null && x0 < safeRight - 36) {
        const span = Math.max(36, Math.min(94, safeRight - x0));
        const x1 = x0 + span * 0.45, x2 = x0 + span;
        for (const fp of R.futurePaths) {
          const y1 = Math.max(24, Math.min(H - 22, yOf(fp.target1) ?? y0));
          const y2 = Math.max(24, Math.min(H - 22, yOf(fp.target2) ?? y0));
          ctx.strokeStyle = fp.col; ctx.lineWidth = 1.45; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(x0 + 3, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = fp.col; ctx.beginPath(); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fill();
          ctx.font = "800 8.8px Inter, sans-serif";
          const tw = ctx.measureText(fp.short).width + 10, th = 14;
          const px = Math.max(4, Math.min(safeRight - tw, x2 - tw + 4));
          const py = Math.max(6, Math.min(H - th - 6, y2 + (fp.id === "A" ? -18 : fp.id === "C" ? 5 : -7)));
          ctx.fillStyle = ST.lightCanvas ? "rgba(255,255,255,0.92)" : "rgba(13,17,26,0.90)";
          ctx.strokeStyle = fp.col; ctx.lineWidth = 0.9;
          roundRect(ctx, px, py, tw, th, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = fp.col; ctx.textAlign = "center";
          ctx.fillText(fp.short, px + tw / 2, py + 10.2);
        }
      }
    }

    // 7. 60-Day Chip Profile (optional)
    if (L.chip && R.ind?.chip?.bins?.length) {
      const ch = R.ind.chip, panelW = 72, x0 = plotW - panelW - 4, lc = bars[bars.length - 1].c;
      ctx.fillStyle = ST.lightCanvas ? "rgba(248,250,252,0.82)" : "rgba(15,23,42,0.72)";
      roundRect(ctx, x0, 28, panelW, H - 52, 5); ctx.fill();
      for (const bin of ch.bins) {
        const y = yOf(bin.px);
        if (y == null || y < 34 || y > H - 30) continue;
        const bw = Math.max(2, bin.norm * (panelW - 8));
        ctx.fillStyle = bin.px <= lc ? "rgba(242,54,69,0.58)" : "rgba(56,189,248,0.45)";
        ctx.fillRect(plotW - 7 - bw, y - 1.5, bw, 3);
      }
    }

    ctx.restore();
  }

  function checkHover(px, py) {
    const card = document.getElementById("usHoverCard");
    const wrap = document.getElementById("usMainWrap");
    if (!card || !wrap) return;
    const hit = ST.hitTargets.find((t) => px >= t.x - 4 && px <= t.x + t.w + 4 && py >= t.y - 4 && py <= t.y + t.h + 4);
    if (!hit) { hideHoverCard(); return; }
    card.innerHTML = `<div class="tv-hc-head"><span>${esc(hit.title)}</span><span class="tv-hc-les">${esc(hit.lesson || "")}</span></div><div class="tv-hc-body">${esc(hit.body || "")}</div>`;
    card.classList.add("show");
    const cw = card.offsetWidth || 260, ch = card.offsetHeight || 86;
    card.style.left = `${(px + 14 + cw > wrap.clientWidth - 70) ? Math.max(8, px - cw - 12) : (px + 14)}px`;
    card.style.top = `${Math.max(8, Math.min(wrap.clientHeight - ch - 8, py - 10))}px`;
  }
  function hideHoverCard() { document.getElementById("usHoverCard")?.classList.remove("show"); }

  function updateHuds(idx) {
    const bars = ST.tvBars, R = ST.chanRes, TR = ST.tmRes;
    const hud = document.getElementById("usMainHud");
    const sHud = document.getElementById("usSubHud");
    if (!bars.length || !R) return;
    const i = Math.max(0, Math.min(bars.length - 1, idx));
    const b = bars[i], prev = i > 0 ? bars[i - 1] : b;
    const pct = prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0;
    const col = pct >= 0 ? upCol() : dnCol();
    const tfLbl = (TF_LIST.find((x) => x.id === ST.tf) || {}).label || ST.tf;
    const c = R.diag.counts;

    if (hud) {
      hud.innerHTML = `
        <div class="tv-hud-r1">
          <span class="tv-hud-name">${esc(ST.name)}</span>
          <span class="tv-hud-code">${esc(ST.ticker)} · ${tfLbl} · ${bars.length}K</span>
          <span class="tv-hud-kv">开 <b>${fmtPx(b.o)}</b></span>
          <span class="tv-hud-kv">高 <b>${fmtPx(b.h)}</b></span>
          <span class="tv-hud-kv">低 <b>${fmtPx(b.l)}</b></span>
          <span class="tv-hud-kv">收 <b style="color:${col};">${fmtPx(b.c)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)</b></span>
          <span class="tv-hud-code">${esc(b.t)}</span>
        </div>
        <div class="tv-hud-r2">
          <span style="color:#F59E0B;">MA5 ${fmtPx(R.ind.ma5[i])}</span>
          <span style="color:#38BDF8;">MA10 ${fmtPx(R.ind.ma10[i])}</span>
          <span style="color:#A855F7;">MA20 ${fmtPx(R.ind.ma20[i])}</span>
          <span style="color:#94A3B8;">| 笔 ${c.strokes} · 段 ${c.segments} · 笔中枢 ${c.hubs}${c.quasiHubs ? `/类${c.quasiHubs}` : ""} · 买卖点 ${c.signals}</span>
        </div>
      `;
    }
    if (sHud) {
      if (ST.subTab === "macd") sHud.innerHTML = `<span style="color:#F59E0B;">DIF ${(R.ind.dif[i] || 0).toFixed(3)}</span> <span style="color:#38BDF8;">DEA ${(R.ind.dea[i] || 0).toFixed(3)}</span>`;
      else if (ST.subTab === "risk" && TR) sHud.innerHTML = `<span style="color:#E879F9;">浮筹风险系数(12) ${TR.riskCoeff[i].toFixed(1)}</span>`;
      else if (ST.subTab === "osc" && TR) sHud.innerHTML = `<span style="color:#E879F9;">多空搏杀 ${TR.rangeOsc.J[i].toFixed(1)}</span>`;
      else if (ST.subTab === "kdj" && R.ind.kdj) sHud.innerHTML = `K ${(R.ind.kdj.k[i] || 0).toFixed(1)} · D ${(R.ind.kdj.d[i] || 0).toFixed(1)} · J ${(R.ind.kdj.j[i] || 0).toFixed(1)}`;
      else if (ST.subTab === "rsi" && R.ind.rsi) sHud.innerHTML = `RSI6 ${(R.ind.rsi.r6[i] || 0).toFixed(1)} · RSI12 ${(R.ind.rsi.r12[i] || 0).toFixed(1)}`;
      else sHud.innerHTML = `成交量 ${Math.round(b.v).toLocaleString()}`;
    }
  }

  // --- Top Ticker Matrix (Live Regular + Extended-Hours Pre/Post/Overnight!) ---
  function renderTickerStrip() {
    const idxRow = document.getElementById("usIdxStrip");
    const techRow = document.getElementById("usTechStrip");
    if (!idxRow || !techRow) return;

    const pill = (it) => {
      const q = ST.quotes.get(it.ticker.toUpperCase());
      const active = ST.ticker.toUpperCase() === it.ticker.toUpperCase();
      const pct = q ? q.pct : null;
      const cls = pct == null ? "" : (pct >= 0 ? (ST.greenUp ? "us-g" : "us-r") : (ST.greenUp ? "us-r" : "us-g"));
      const hasExt = q && q.extPx > 0;
      const extCls = hasExt ? (q.extPct >= 0 ? (ST.greenUp ? "us-g" : "us-r") : (ST.greenUp ? "us-r" : "us-g")) : "";
      return `
        <button type="button" class="us-tick-pill ${active ? "active" : ""}" data-us-pick="${it.ticker}">
          <span class="us-tp-top"><b>${esc(it.short || it.ticker)}</b><small>${esc(it.name)}</small></span>
          <span class="us-tp-px ${cls}">${q ? `${it.isIdx ? "" : "$"}${fmtPx(q.px)} ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : "--"}</span>
          ${hasExt ? `<span class="us-tp-ext ${extCls}">盘外 $${fmtPx(q.extPx)} ${q.extPct >= 0 ? "+" : ""}${q.extPct.toFixed(2)}%</span>` : ""}
        </button>
      `;
    };
    idxRow.innerHTML = US_INDICES.map(pill).join("");
    techRow.innerHTML = US_TECH.map(pill).join("");
  }

  // --- 4-Timeframe US Interval-Nesting Resonance Scanner (Day × 60m × 30m × 15m) ---
  async function scanUsMtf() {
    const tk = ST.ticker.toUpperCase();
    ST.mtfCache.set(tk, { scanning: true, items: [] });
    renderDock();
    const item = CURATED_MAP.get(tk) || { ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx };
    const tfs = [{ id: "day", label: "日线" }, { id: "m60", label: "60分" }, { id: "m30", label: "30分" }, { id: "m15", label: "15分" }];
    const items = await Promise.all(tfs.map(async (t) => {
      try {
        const bars = await fetchUsKlines(item, t.id, false);
        if (bars.length < 30) return { ...t, tone: "neutral", short: "数据不足", sig: "--" };
        const tvB = TVC()?.normalizeBars ? TVC().normalizeBars(bars, t.id.startsWith("m")) : bars;
        const r = CE().analyze(tvB, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf: t.id });
        const ls = r?.signals?.[r.signals.length - 1];
        return {
          ...t,
          tone: r?.diag?.regimeTone || "neutral",
          short: (r?.diag?.regime || "演化中").split("·")[0].trim(),
          sig: ls ? `${ls.label}@${fmtPx(ls.price)}` : "无新买卖点"
        };
      } catch {
        return { ...t, tone: "neutral", short: "拉取失败", sig: "--" };
      }
    }));
    ST.mtfCache.set(tk, { scanning: false, items });
    renderDock();
  }

  // --- Right Dock (3 Tabs: diag | watch | backtest) ---
  function renderDock() {
    const body = document.getElementById("usDockBody");
    if (!body) return;
    const R = ST.chanRes, TR = ST.tmRes;

    if (ST.dockTab === "diag") {
      if (!R?.diag) { body.innerHTML = `<div class="tv-card"><div class="tv-diag-txt">正在拉取美股历史 K 线并推演缠论 108 课结构...</div></div>`; return; }
      const d = R.diag, mtf = ST.mtfCache.get(ST.ticker.toUpperCase());
      const q = ST.quotes.get(ST.ticker.toUpperCase());
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>缠论结构 × 美股择时</span><span>${ST.tf === "day" ? "日线" : ST.tf} · ${ST.tvBars.length}K</span></div>
          <div class="tv-regime-pill ${d.regimeTone}">${esc(d.regime)}</div>
          <div class="tv-diag-txt">${esc(d.trendDetail)}</div>
          ${TR?.summary ? `<div class="tv-diag-txt" style="color:#FBBF24;">择时评分 <b>${TR.summary.score}/100</b> · 风险系数 <b>${TR.summary.lastRc.toFixed(1)}</b> · ${esc(TR.summary.stage)}</div>` : ""}
          ${q?.extPx > 0 ? `
            <div class="us-ext-box">
              <span>🌙 实时盘前/盘后/夜盘</span>
              <b>$${fmtPx(q.extPx)} (${q.extPct >= 0 ? "+" : ""}${q.extPct.toFixed(2)}%)</b>
              <small>${esc(q.extTime)}${q.extVol ? ` · 量 ${Math.round(q.extVol / 10000)}万股` : ""}</small>
            </div>
          ` : `
            <button type="button" class="us-gw-nudge" data-us-act="gateway">⚡ 接入免费盘前/盘后/24h夜盘实时网关 →</button>
          `}
        </div>

        <div class="tv-card">
          <div class="tv-card-t">
            <span>四周期区间套共振</span>
            <button type="button" class="tm-scan-btn" data-us-scan-mtf="1">${mtf?.scanning ? "扫描中…" : "⚡ 一键扫描"}</button>
          </div>
          ${mtf?.items?.length ? `
            <div class="tv-mtf-grid">
              ${mtf.items.map((it) => `
                <div class="tv-mtf-cell" data-us-tf="${it.id}">
                  <div class="tv-mtf-top"><span>${it.label}</span><span class="tv-mtf-dot ${it.tone}"></span></div>
                  <div class="tv-mtf-desc">${esc(it.short)}</div>
                  <div class="tv-mtf-desc" style="color:#60A5FA;font-family:var(--font-mono);">${esc(it.sig)}</div>
                </div>
              `).join("")}
            </div>
          ` : `<div class="tv-diag-txt">点击「⚡ 一键扫描」同步分析当前美股的 日线 × 60分 × 30分 × 15分 缠论共振。</div>`}
        </div>

        <div class="tv-card">
          <div class="tv-card-t"><span>当下完全分类 3 路径</span><span>第17/29课</span></div>
          ${(R.futurePaths || []).map((fp) => `
            <div class="tv-branch-row ${fp.tone}">
              <b>${esc(fp.short)}：</b>${esc(fp.cond)}
              <div style="font-family:var(--font-mono);font-size:10px;opacity:0.85;margin-top:2px;">🛡 ${esc(fp.stop)}</div>
            </div>
          `).join("")}
        </div>
      `;
    } else if (ST.dockTab === "watch") {
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>美股自选盯盘</span><span>${ST.watchlist.length} 只</span></div>
          <div class="tm-radar-list">
            ${ST.watchlist.map((tk) => {
              const it = CURATED_MAP.get(tk) || { ticker: tk, name: tk };
              const q = ST.quotes.get(tk);
              return `
                <div class="us-w-row">
                  <button type="button" class="us-w-btn" data-us-pick="${tk}">
                    <b>${esc(tk)} <small>${esc(it.name)}</small></b>
                    <span>${q ? `$${fmtPx(q.px)} (${q.pct >= 0 ? "+" : ""}${q.pct.toFixed(2)}%)` : "--"}</span>
                  </button>
                  <button type="button" class="us-w-del" data-us-unwatch="${tk}" title="移出自选">✕</button>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    } else if (ST.dockTab === "backtest") {
      const bt = TR?.backtest;
      body.innerHTML = bt ? `
        <div class="tv-card">
          <div class="tv-card-t"><span>${esc(ST.ticker)} 美股择时历史回测</span><span>${bt.totalBars}K</span></div>
          <div class="tv-diag-txt">含美股专属「放量破20周期新高」「60分超跌+MACD翻红」「放量站10日」等无未来函数实测统计：</div>
        </div>
        ${bt.rows.map((row) => `
          <div class="tv-card tm-bt-card">
            <div class="tv-card-t"><span>${esc(row.name)}</span><span style="color:#60A5FA;font-family:var(--font-mono);">触发 ${row.count} 次</span></div>
            ${row.count ? `
              <div class="tm-bt-grid">
                ${[row.s0, row.s1, row.s2].map((st, idx) => `
                  <div class="tm-bt-cell">
                    <span>后 ${bt.hLabels[idx]}</span>
                    <b style="color:${st.win >= 55 ? "#10B981" : "#F59E0B"};">${st.win != null ? `${st.win}%胜` : "--"}</b>
                    <small style="color:${(st.avg || 0) >= 0 ? upCol() : dnCol()};">${st.avg != null ? `${st.avg >= 0 ? "+" : ""}${st.avg}%` : "--"}</small>
                  </div>
                `).join("")}
              </div>
            ` : `<div class="tv-diag-txt" style="opacity:0.7;">当前样本未触发</div>`}
          </div>
        `).join("")}
      ` : `<div class="tv-card"><div class="tv-diag-txt">等待 K 线加载完成后自动回测...</div></div>`;
    }
  }

  // --- Dual-Screen Sub-Timeframe Pane ---
  async function refreshDualPane() {
    const mount = document.getElementById("usDualMount");
    const title = document.getElementById("usDualTitle");
    if (!mount || !LWC()) return;
    const tf = ST.dualTf || "m60";
    if (title) title.textContent = `${ST.ticker} · 次级别联动 (${tf})`;
    document.querySelectorAll("#usDualPane [data-us-dualtf]").forEach((b) => b.classList.toggle("active", b.dataset.usDualtf === tf));
    if (!DUAL.chart) {
      const lwc = LWC(), pal = getPalette();
      DUAL.chart = lwc.createChart(mount, {
        width: Math.max(240, mount.clientWidth || 360), height: Math.max(220, mount.clientHeight || 480),
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 58 },
        timeScale: { borderColor: pal.border, rightOffset: 10, barSpacing: 7, minBarSpacing: 0.5, timeVisible: true }
      });
      DUAL.candle = DUAL.chart.addCandlestickSeries({ upColor: upCol(), downColor: dnCol(), borderVisible: false, wickUpColor: upCol(), wickDownColor: dnCol() });
      DUAL.ma5 = DUAL.chart.addLineSeries({ color: "#F59E0B", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
      DUAL.ma10 = DUAL.chart.addLineSeries({ color: "#38BDF8", lineWidth: 1.25, priceLineVisible: false, lastValueVisible: false });
      TVC()?.bindDblClickAutoScale?.(mount, DUAL.chart);
      DUAL.ro = new ResizeObserver(() => {
        if (mount.clientWidth > 60 && mount.clientHeight > 60) DUAL.chart.applyOptions({ width: mount.clientWidth, height: mount.clientHeight });
      });
      DUAL.ro.observe(mount);
    }
    const item = { ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx };
    const bars = await fetchUsKlines(item, tf, false);
    if (!bars.length) return;
    const tvBars = TVC()?.normalizeBars ? TVC().normalizeBars(bars, tf.startsWith("m")) : bars;
    const res = CE()?.analyze(tvBars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf });
    DUAL.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
    if (res?.ind) { pushLine(DUAL.ma5, tvBars, res.ind.ma5); pushLine(DUAL.ma10, tvBars, res.ind.ma10); }
    const total = tvBars.length;
    DUAL.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, total - Math.min(total, 110)), to: total + 10 });
    TVC()?.resetPriceScale?.(DUAL.chart);
    if (title && res?.diag) title.textContent = `${ST.ticker} · ${tf} (${res.diag.regime.split("·")[0].trim()})`;
  }

  // --- Load Symbol & Search ---
  let _usLoadSeq = 0;
  async function loadTicker(tickerOrObj, tf = null, force = false) {
    const reqId = ++_usLoadSeq;
    let item;
    if (typeof tickerOrObj === "string") {
      const tk = tickerOrObj.trim().toUpperCase();
      item = CURATED_MAP.get(tk) || { ticker: tk, qq: `us${tk}.OQ`, sina: `gb_${tk.toLowerCase()}`, yahoo: tk, name: tk, isIdx: tk.startsWith(".") };
    } else {
      item = tickerOrObj;
    }
    ST.ticker = item.ticker.toUpperCase();
    ST.qq = item.qq;
    ST.sina = item.sina;
    ST.yahoo = item.yahoo || ST.ticker;
    ST.name = item.name || ST.ticker;
    ST.isIdx = !!item.isIdx;
    if (tf) ST.tf = tf;
    ST.loading = true;
    syncHeaderUI();

    const bars = await fetchUsKlines(item, ST.tf, force);
    if (reqId !== _usLoadSeq) return;
    ST.qq = item.qq;
    ST.loading = false;
    runAnalysis(bars, false);
    pollUsQuotes();
  }

  function closeSearchPop() { clearTimeout(_searchTimer); document.getElementById("usSearchPop")?.classList.remove("open"); }

  async function openSearchPop(q) {
    const pop = document.getElementById("usSearchPop");
    const list = document.getElementById("usSearchList");
    const box = document.getElementById("usInlineBox");
    if (!pop || !list || !box) return;
    const kw = (q || "").trim();
    let items = [];
    if (!kw) {
      items = ALL_CURATED.slice(0, 12);
    } else {
      const low = kw.toLowerCase();
      items = ALL_CURATED.filter((x) => x.ticker.toLowerCase().includes(low) || x.name.toLowerCase().includes(low));
      const remote = await searchUsSmartbox(kw);
      const seen = new Set(items.map((x) => x.ticker.toUpperCase()));
      remote.forEach((r) => { if (!seen.has(r.ticker)) { seen.add(r.ticker); items.push(r); } });
    }
    list.innerHTML = items.length ? items.slice(0, 14).map((it) => `
      <button type="button" class="tv-sr-item" data-us-pick-json="${esc(JSON.stringify({ ticker: it.ticker, qq: it.qq, sina: it.sina, yahoo: it.yahoo || it.ticker, name: it.name, isIdx: !!it.isIdx }))}">
        <span><b>${esc(it.ticker)}</b> <small>${esc(it.name)}</small></span>
        <span class="tv-sr-tag">${it.isIdx ? "美股指数" : (it.tag || "美股")}</span>
      </button>
    `).join("") : `<div style="padding:12px;color:var(--tv-ink-3);font-size:11px;text-align:center;">未匹配到「${esc(kw)}」，直接输入英文代码回车查询</div>`;
    const r = box.getBoundingClientRect(), sh = document.getElementById("usShell").getBoundingClientRect();
    pop.style.left = `${Math.max(8, r.left - sh.left)}px`;
    pop.style.top = `${r.bottom - sh.top + 4}px`;
    pop.classList.add("open");
  }

  async function submitSearch() {
    const inp = document.getElementById("usInlineInp");
    const q = (inp?.value || "").trim();
    if (!q) return;
    closeSearchPop();
    const upper = q.toUpperCase();
    if (CURATED_MAP.has(upper)) { inp.value = ""; loadTicker(upper); return; }
    const res = await searchUsSmartbox(q);
    if (res.length) { inp.value = ""; loadTicker(res[0]); return; }
    if (/^[A-Za-z.]{1,8}$/.test(q)) { inp.value = ""; loadTicker(upper); return; }
    showToast(`未找到美股「${q}」`);
  }

  // --- Gateway Configuration Modal (Free 30-Line Cloudflare Worker Setup) ---
  function openGatewayModal() {
    let modal = document.getElementById("usGwModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "usGwModal";
      modal.className = "us-gw-modal";
      document.body.appendChild(modal);
    }
    const workerSnippet = `export default {\n  async fetch(req) {\n    const h = {"Access-Control-Allow-Origin":"*","Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8"};\n    if (req.method === "OPTIONS") return new Response(null, {headers: h});\n    const u = new URL(req.url), m = u.searchParams.get("mode") || "ping";\n    if (m === "ping") return new Response(JSON.stringify({ok:true}), {headers: h});\n    if (m === "sina") {\n      const s = (u.searchParams.get("syms")||"gb_nvda").replace(/[^a-zA-Z0-9_.,$-]/g,"");\n      const r = await fetch("https://hq.sinajs.cn/list="+s, {headers:{Referer:"https://finance.sina.com.cn"}});\n      const txt = new TextDecoder("gb18030").decode(await r.arrayBuffer()), out = {};\n      for (const x of txt.matchAll(/hq_str_([a-zA-Z0-9_.$]+)="([^"]*)";/g)) {\n        const f = x[2].split(","); if (f.length < 26) continue;\n        out[x[1]] = {name:f[0],px:+f[1]||0,pct:+f[2]||0,chg:+f[4]||0,vol:+f[10]||0,extPx:+f[21]||0,extPct:+f[22]||0,extTime:f[24]||"",regTime:f[25]||"",extVol:+f[36]||0};\n      }\n      return new Response(JSON.stringify({ok:true,data:out}), {headers: h});\n    }\n    if (m === "yahoo") {\n      const sym = encodeURIComponent(u.searchParams.get("sym")||"NVDA");\n      const iv = u.searchParams.get("interval")||"5m", rg = u.searchParams.get("range")||"5d";\n      const r = await fetch(\`https://query1.finance.yahoo.com/v8/finance/chart/\${sym}?interval=\${iv}&range=\${rg}&includePrePost=true\`,{headers:{"User-Agent":"Mozilla/5.0"}});\n      return new Response(await r.text(), {status:r.status, headers: h});\n    }\n    return new Response('{"ok":false}', {status:400, headers: h});\n  }\n};`;

    modal.innerHTML = `
      <div class="us-gw-card">
        <div class="us-gw-head">
          <div>
            <b>⚡ 美股盘前 / 盘后 / 24h 夜盘免费实时网关</b>
            <div style="font-size:11px;color:#94A3B8;margin-top:2px;">利用 Cloudflare Workers 永久免费额度（10万次/天），1分钟解锁富途级四时段实时行情与盘外分钟K</div>
          </div>
          <button type="button" class="tv-ico-btn" id="usGwClose">✕</button>
        </div>
        <div class="us-gw-body">
          <div class="us-gw-step"><b>第 1 步：</b>打开免费的 <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener">dash.cloudflare.com</a> → Workers &amp; Pages → Create Worker → Edit Code，粘贴下方 20 行代码并点 Deploy：</div>
          <div style="position:relative;">
            <pre class="us-gw-code" id="usGwCode">${esc(workerSnippet)}</pre>
            <button type="button" class="tm-scan-btn" id="usGwCopy" style="position:absolute;top:8px;right:8px;">📋 一键复制代码</button>
          </div>
          <div class="us-gw-step"><b>第 2 步：</b>把部署好的 Worker 网址（如 <code>https://us-quote.你的名称.workers.dev</code>）粘贴到下方并保存：</div>
          <div class="us-gw-inp-row">
            <input type="url" id="usGwInput" value="${esc(ST.gatewayUrl)}" placeholder="https://your-worker.workers.dev" />
            <button type="button" class="tv-analyze-btn" id="usGwTest">测试并保存</button>
            <button type="button" class="tv-ico-btn" id="usGwClear">清空</button>
          </div>
          <div id="usGwStatus" style="font-size:11px;color:#94A3B8;">${ST.gatewayUrl ? `当前已配置：${esc(ST.gatewayUrl)}` : "未配置时自动使用免费零部署直连模式（日线6年+分钟1023根+常规盘报价）"}</div>
        </div>
      </div>
    `;
    modal.classList.add("open");
    modal.querySelector("#usGwClose").onclick = () => modal.classList.remove("open");
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("open"); };
    modal.querySelector("#usGwCopy").onclick = async () => {
      try { await navigator.clipboard.writeText(workerSnippet); showToast("已复制 Cloudflare Worker 代码"); } catch {}
    };
    modal.querySelector("#usGwClear").onclick = () => {
      ST.gatewayUrl = ""; localStorage.removeItem(GW_KEY);
      modal.querySelector("#usGwInput").value = "";
      modal.querySelector("#usGwStatus").textContent = "已清空网关，恢复零部署直连模式";
      syncHeaderUI(); renderDock();
    };
    modal.querySelector("#usGwTest").onclick = async () => {
      const val = (modal.querySelector("#usGwInput").value || "").trim().replace(/\/+$/, "");
      const stEl = modal.querySelector("#usGwStatus");
      if (!val) return;
      stEl.textContent = "正在测试网关连通性与夜盘/盘前数据...";
      const ping = await fetchJsonSafe(`${val}/?mode=sina&syms=gb_nvda`, 7000);
      if (ping?.ok && ping.data?.gb_nvda) {
        ST.gatewayUrl = val;
        localStorage.setItem(GW_KEY, val);
        const nv = ping.data.gb_nvda;
        stEl.innerHTML = `<span style="color:#10B981;font-weight:800;">✓ 连通成功！实测 NVDA 常规 $${nv.px} / 盘外 $${nv.extPx || "--"} (${nv.extTime || "已就绪"})</span>`;
        pollUsQuotes();
        syncHeaderUI(); renderDock();
      } else {
        stEl.innerHTML = `<span style="color:#EF4444;">✗ 连接失败，请确认 Worker 已 Deploy 且地址正确</span>`;
      }
    };
  }

  // --- Shell Builder & Header Sync ---
  function mountShellOnce() {
    const root = document.getElementById("usChanStudioRoot");
    if (!root || ST.shellBuilt) return;
    ST.shellBuilt = true;

    root.innerHTML = `
      <div class="us-wrap" id="usWrap">
        <div class="us-matrix-card">
          <div class="us-matrix-top">
            <div class="us-mt-left">
              <span class="us-session-pill" id="usSessionPill">美股实时</span>
              <span class="us-clock-txt" id="usClockTxt">--</span>
            </div>
            <div class="us-mt-right">
              <button type="button" class="tv-ico-btn" id="usGwBtn" data-us-act="gateway" style="height:25px;font-size:10.6px;color:#A78BFA;border-color:rgba(167,139,250,0.4);">⚡ 盘前/盘后/夜盘网关</button>
              <button type="button" class="tv-ico-btn" id="usColorBtn" data-us-act="color" style="height:25px;font-size:10.6px;">红涨绿跌</button>
            </div>
          </div>
          <div class="us-strip-row"><span class="us-strip-lbl">核心指数</span><div class="us-strip-list" id="usIdxStrip"></div></div>
          <div class="us-strip-row"><span class="us-strip-lbl">科技龙头</span><div class="us-strip-list" id="usTechStrip"></div></div>
        </div>

        <div class="tv-shell us-shell" id="usShell">
          <div class="tv-header-stack">
            <div class="tv-topbar">
              <div class="tv-tb-grp">
                <div class="tv-sym-wrap">
                  <div class="tv-inline-box" id="usInlineBox">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818CF8" stroke-width="2.4"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    <input class="tv-inline-inp" id="usInlineInp" type="search" autocomplete="off" placeholder="搜任意美股，如 NVDA / 特斯拉 / PLTR" />
                    <button class="tv-analyze-btn" style="background:linear-gradient(135deg,#4F46E5,#7C3AED);" id="usAnalyzeBtn" type="button">分析</button>
                  </div>
                </div>
                <span class="tv-sep"></span>
                <div class="tv-tf-group">
                  ${TF_LIST.map((t) => `<button class="tv-tf-btn" data-us-tf="${t.id}" type="button">${t.label}</button>`).join("")}
                </div>
                <span class="tv-sep"></span>
                <div class="tv-bi-seg">
                  <button class="tv-bi-btn" data-us-bi="new" type="button">新笔</button>
                  <button class="tv-bi-btn" data-us-bi="old" type="button">老笔</button>
                  <button class="tv-bi-btn" data-us-bi="loose" type="button">灵敏</button>
                </div>
              </div>
              <div class="tv-tb-grp">
                <button class="tv-ico-btn" id="usWatchBtn" data-us-act="watch" type="button">☆ 自选</button>
                <button class="tv-ico-btn" id="usExtKBtn" data-us-act="extk" type="button" title="需配置免费网关：在分钟图叠加盘前/盘后K线">🌙 盘外K</button>
                <button class="tv-ico-btn" id="usDualBtn" data-us-act="dual" type="button">⊞ 双屏</button>
                <button class="tv-ico-btn" id="usThemeBtn" data-us-act="theme" type="button">☀ 浅色</button>
                <button class="tv-ico-btn on" id="usDockBtn" data-us-act="dock" type="button">◫ 诊断</button>
                <button class="tv-ico-btn" id="usFsBtn" data-us-act="fullscreen" type="button">⛶ 全屏</button>
              </div>
            </div>

            <div class="tv-subbar">
              <div class="tv-tb-grp">
                <div class="tv-cur-badge" id="usCurBadge"></div>
                <span class="tv-sep"></span>
                <button class="tm-layer-chip on" data-us-layer="strokes" type="button">笔</button>
                <button class="tm-layer-chip on" data-us-layer="segments" type="button">线段</button>
                <button class="tm-layer-chip on" data-us-layer="hubs" type="button">笔中枢</button>
                <button class="tm-layer-chip on" data-us-layer="quasiHubs" type="button">类中枢</button>
                <button class="tm-layer-chip" data-us-layer="segHubs" type="button">大中枢</button>
                <button class="tm-layer-chip on" data-us-layer="signals" type="button">买卖点</button>
                <button class="tm-layer-chip on" data-us-layer="trends" type="button">趋势线</button>
                <button class="tm-layer-chip on" data-us-layer="futurePaths" type="button">完全分类</button>
                <button class="tm-layer-chip on" data-us-layer="ma" type="button">MA</button>
                <button class="tm-layer-chip" data-us-layer="boll" type="button">BOLL</button>
                <button class="tm-layer-chip" data-us-layer="supertrend" type="button">SuperTrend</button>
                <button class="tm-layer-chip" data-us-layer="chip" type="button">筹码峰</button>
                <button class="tm-layer-chip on" data-us-layer="gaps" type="button">缺口</button>
                <button class="tm-layer-chip on" data-us-layer="timingSigs" type="button">美股择时标</button>
              </div>
              <div class="tv-tb-grp">
                <button class="tv-ico-btn" style="height:24px;font-size:10.5px;" data-us-act="reanalyze" type="button">↻ 刷新</button>
              </div>
            </div>
          </div>

          <div class="tv-body">
            <div class="tv-stage tool-pan" id="usStage" style="display:flex;flex-direction:column;">
              <div id="usMainWrap" style="position:relative;flex:1 1 73%;min-height:240px;width:100%;">
                <div class="tv-hud" id="usMainHud"></div>
                <div id="usMainMount" style="width:100%;height:100%;"></div>
                <canvas id="usMainOverlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
                <div class="tv-hover-card" id="usHoverCard"></div>
                <div class="tv-zoom-float">
                  <button class="tv-zf-btn" data-us-zoom="in" type="button">＋</button>
                  <button class="tv-zf-btn" data-us-zoom="out" type="button">－</button>
                  <button class="tv-zf-btn" data-us-zoom="autoy" type="button">自动Y轴</button>
                  <button class="tv-zf-btn" data-us-zoom="all" type="button">全史</button>
                  <button class="tv-zf-btn" data-us-zoom="reset" type="button">适应</button>
                </div>
              </div>
              <div style="position:relative;flex:0 0 27%;min-height:118px;width:100%;border-top:1px solid var(--tv-border);">
                <div class="tv-subpane-bar">
                  <div class="tv-subpane-tabs">
                    ${SUB_TABS.map((sp) => `<button class="tv-sp-tab" data-us-sub="${sp.id}" type="button">${sp.label}</button>`).join("")}
                  </div>
                  <div class="tv-subpane-hud" id="usSubHud"></div>
                </div>
                <div id="usSubMount" style="width:100%;height:100%;"></div>
              </div>
              <div class="tv-status-toast" id="usToast"></div>
            </div>

            <div class="tv-dual-pane" id="usDualPane" style="display:none;">
              <div class="tv-dual-head">
                <span id="usDualTitle">次级别联动 · 60分</span>
                <div class="tv-dual-tfs">
                  <button type="button" class="tv-dual-tf" data-us-dualtf="m60">60分</button>
                  <button type="button" class="tv-dual-tf" data-us-dualtf="m30">30分</button>
                  <button type="button" class="tv-dual-tf" data-us-dualtf="m15">15分</button>
                  <button type="button" class="tv-dual-tf" data-us-dualtf="m5">5分</button>
                  <button type="button" class="tv-dual-tf" data-us-act="dual">✕</button>
                </div>
              </div>
              <div class="tv-dual-body"><div id="usDualMount" style="width:100%;height:100%;"></div></div>
            </div>

            <aside class="tv-dock" id="usDock">
              <div class="tv-dock-tabs">
                <button class="tv-dock-tab active" data-us-dtab="diag" type="button">📐 诊断</button>
                <button class="tv-dock-tab" data-us-dtab="watch" type="button">⭐ 自选</button>
                <button class="tv-dock-tab" data-us-dtab="backtest" type="button">📊 回测</button>
              </div>
              <div class="tv-dock-body" id="usDockBody"></div>
            </aside>
          </div>

          <div class="tv-search-pop" id="usSearchPop"><div class="tv-search-list" id="usSearchList"></div></div>
        </div>
      </div>
    `;

    renderTickerStrip();
    syncHeaderUI();
    initCharts();
  }

  function syncHeaderUI() {
    const shell = document.getElementById("usShell");
    if (!shell) return;
    shell.classList.toggle("tv-light", ST.lightCanvas);
    shell.classList.toggle("tv-fullscreen", ST.fullscreen);

    const si = getUsSessionInfo();
    const pill = document.getElementById("usSessionPill");
    const clk = document.getElementById("usClockTxt");
    if (pill) { pill.textContent = si.badge; pill.className = `us-session-pill ${si.tone}`; }
    if (clk) clk.textContent = `美东 ${si.etStr} · 北京 ${si.bjStr}${ST.gatewayUrl ? " · ⚡ 实时盘外网关已连" : " · 常规直连"}`;

    const cBtn = document.getElementById("usColorBtn");
    if (cBtn) cBtn.textContent = ST.greenUp ? "🟢 绿涨红跌(美)" : "🔴 红涨绿跌(中)";
    const wBtn = document.getElementById("usWatchBtn");
    const watched = ST.watchlist.includes(ST.ticker.toUpperCase());
    if (wBtn) { wBtn.textContent = watched ? "★ 已自选" : "☆ 自选"; wBtn.classList.toggle("on", watched); }
    document.getElementById("usExtKBtn")?.classList.toggle("on", ST.extCandles && !!ST.gatewayUrl);
    document.getElementById("usDualBtn")?.classList.toggle("on", ST.dualScreen);
    document.getElementById("usDock")?.classList.toggle("hidden", !ST.dockOpen);
    document.getElementById("usDockBtn")?.classList.toggle("on", ST.dockOpen);
    const thBtn = document.getElementById("usThemeBtn");
    if (thBtn) thBtn.textContent = ST.lightCanvas ? "☾ 深色" : "☀ 浅色";
    const gwBtn = document.getElementById("usGwBtn");
    if (gwBtn) gwBtn.textContent = ST.gatewayUrl ? "⚡ 夜盘网关已连 ✓" : "⚡ 盘前/盘后/夜盘网关";

    const curBadge = document.getElementById("usCurBadge");
    if (curBadge) {
      const q = ST.quotes.get(ST.ticker.toUpperCase());
      const last = ST.tvBars[ST.tvBars.length - 1], prev = ST.tvBars[ST.tvBars.length - 2];
      const px = q?.px || last?.c || 0;
      const pct = q ? q.pct : (last && prev?.c ? ((last.c / prev.c) - 1) * 100 : 0);
      const col = pct >= 0 ? upCol() : dnCol();
      const extHtml = q?.extPx > 0 ? `<span class="us-hdr-ext">盘外 $${fmtPx(q.extPx)} (${q.extPct >= 0 ? "+" : ""}${q.extPct.toFixed(2)}%)</span>` : "";
      curBadge.innerHTML = `<b>${esc(ST.name)}</b> <span style="color:#818CF8;">${esc(ST.ticker)}</span> <b>${ST.isIdx ? "" : "$"}${fmtPx(px)}</b> <span style="color:${col};">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%</span> ${extHtml}`;
    }

    shell.querySelectorAll("[data-us-tf]").forEach((b) => b.classList.toggle("active", b.dataset.usTf === ST.tf));
    shell.querySelectorAll("[data-us-bi]").forEach((b) => b.classList.toggle("active", b.dataset.usBi === ST.biMode));
    shell.querySelectorAll("[data-us-sub]").forEach((b) => b.classList.toggle("active", b.dataset.usSub === ST.subTab));
    shell.querySelectorAll("[data-us-dtab]").forEach((b) => b.classList.toggle("active", b.dataset.usDtab === ST.dockTab));
    shell.querySelectorAll("[data-us-layer]").forEach((b) => b.classList.toggle("on", !!ST.layers[b.dataset.usLayer]));
  }

  function bindOnce() {
    const root = document.getElementById("usChanStudioRoot");
    if (!root || root._usBound) return;
    root._usBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#usAnalyzeBtn")) { e.preventDefault(); submitSearch(); return; }
      if (e.target.closest("#usInlineInp")) { openSearchPop(e.target.value || ""); return; }

      const pj = e.target.closest("[data-us-pick-json]");
      if (pj) {
        closeSearchPop();
        const inp = document.getElementById("usInlineInp"); if (inp) inp.value = "";
        try { loadTicker(JSON.parse(pj.dataset.usPickJson)); } catch {}
        return;
      }
      const pk = e.target.closest("[data-us-pick]");
      if (pk) { loadTicker(pk.dataset.usPick); return; }

      const unw = e.target.closest("[data-us-unwatch]");
      if (unw) {
        const tk = unw.dataset.usUnwatch;
        ST.watchlist = ST.watchlist.filter((x) => x !== tk);
        saveWatch(); syncHeaderUI(); renderDock();
        return;
      }

      const tfBtn = e.target.closest("[data-us-tf]");
      if (tfBtn) {
        const next = tfBtn.dataset.usTf;
        if (next !== ST.tf) {
          ST.tf = next;
          loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, next);
        }
        return;
      }

      const biBtn = e.target.closest("[data-us-bi]");
      if (biBtn) { ST.biMode = biBtn.dataset.usBi; savePrefs(); runAnalysis(ST.tvBars, true); return; }

      const spBtn = e.target.closest("[data-us-sub]");
      if (spBtn) { ST.subTab = spBtn.dataset.usSub; savePrefs(); syncHeaderUI(); applySubVisibility(); return; }

      const lBtn = e.target.closest("[data-us-layer]");
      if (lBtn) {
        const k = lBtn.dataset.usLayer;
        ST.layers[k] = !ST.layers[k]; savePrefs();
        if (k === "ma") Object.values(TV.maLines).forEach((s) => s.applyOptions({ visible: !!ST.layers.ma }));
        if (k === "boll") [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.applyOptions({ visible: !!ST.layers.boll }));
        syncHeaderUI(); scheduleOverlay();
        return;
      }

      const dTab = e.target.closest("[data-us-dtab]");
      if (dTab) { ST.dockTab = dTab.dataset.usDtab; syncHeaderUI(); renderDock(); return; }

      if (e.target.closest("[data-us-scan-mtf]")) { scanUsMtf(); return; }

      const dtf = e.target.closest("[data-us-dualtf]");
      if (dtf) { ST.dualTf = dtf.dataset.usDualtf; if (ST.dualScreen) refreshDualPane(); return; }

      const zBtn = e.target.closest("[data-us-zoom]");
      if (zBtn && TV.mainChart) {
        const total = ST.tvBars.length;
        if (!total) return;
        const z = zBtn.dataset.usZoom;
        if (z === "autoy") { TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay); TVC()?.resetPriceScale?.(TV.subChart); showToast("已恢复美股纵轴自适应", 1400); return; }
        const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
        const span = cur ? Math.max(16, cur.to - cur.from) : 120;
        let rng;
        if (z === "in") rng = { from: Math.max(-0.5, (cur?.to ?? total) - Math.max(20, span * 0.72)), to: cur?.to ?? total + 12 };
        else if (z === "out") rng = { from: Math.max(-0.5, (cur?.to ?? total) - Math.min(total + 18, span * 1.38)), to: cur?.to ?? total + 12 };
        else if (z === "all") rng = { from: -2, to: total + 22 };
        else rng = { from: Math.max(-0.5, total - Math.min(total, 125)), to: total + 22 };
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.subChart?.timeScale()?.setVisibleLogicalRange(rng);
        if (z === "reset" || z === "all") { TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay); TVC()?.resetPriceScale?.(TV.subChart); }
        return;
      }

      const act = e.target.closest("[data-us-act]");
      if (act) {
        const a = act.dataset.usAct;
        if (a === "gateway") openGatewayModal();
        else if (a === "color") { ST.greenUp = !ST.greenUp; savePrefs(); syncHeaderUI(); applyThemeAndColors(); renderTickerStrip(); }
        else if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; savePrefs(); syncHeaderUI(); applyThemeAndColors(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; syncHeaderUI(); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; syncHeaderUI(); }
        else if (a === "watch") {
          const tk = ST.ticker.toUpperCase();
          if (ST.watchlist.includes(tk)) ST.watchlist = ST.watchlist.filter((x) => x !== tk);
          else ST.watchlist.unshift(tk);
          saveWatch(); syncHeaderUI(); if (ST.dockTab === "watch") renderDock();
        }
        else if (a === "extk") {
          if (!ST.gatewayUrl) { openGatewayModal(); return; }
          ST.extCandles = !ST.extCandles; savePrefs(); syncHeaderUI();
          if (ST.tf.startsWith("m")) loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, ST.tf, true);
          else showToast("已开启盘外分钟K，切入 5分/15分/30分/60分 生效");
        }
        else if (a === "dual") {
          ST.dualScreen = !ST.dualScreen;
          const pane = document.getElementById("usDualPane");
          if (pane) pane.style.display = ST.dualScreen ? "flex" : "none";
          syncHeaderUI();
          if (ST.dualScreen) refreshDualPane();
          setTimeout(scheduleOverlay, 60);
        }
        else if (a === "reanalyze") { loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, ST.tf, true); }
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target?.id === "usInlineInp") {
        clearTimeout(_searchTimer);
        const val = e.target.value;
        _searchTimer = setTimeout(() => openSearchPop(val), 180);
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.target?.id === "usInlineInp" && e.key === "Enter") { e.preventDefault(); submitSearch(); }
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#usSearchPop") && !e.target.closest("#usInlineBox")) closeSearchPop();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ST.fullscreen) { ST.fullscreen = false; syncHeaderUI(); }
      else if (e.altKey && (e.key === "r" || e.key === "R") && getLM()?.ST?.activeTab === "p08" && TV.mainChart) {
        e.preventDefault();
        const total = ST.tvBars.length;
        if (total) {
          const rng = { from: Math.max(-0.5, total - Math.min(total, 125)), to: total + 22 };
          TV.mainChart.timeScale().setVisibleLogicalRange(rng);
          TV.subChart?.timeScale()?.setVisibleLogicalRange(rng);
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TVC()?.resetPriceScale?.(TV.subChart);
          showToast("Alt+R · 已自适应重置美股视图", 1400);
        }
      }
    });
  }

  function startQuotePolling() {
    clearInterval(_pollTimer);
    _pollTimer = setInterval(() => {
      if (getLM()?.ST?.activeTab === "p08" && !document.hidden) pollUsQuotes();
    }, ST.gatewayUrl ? 6000 : 18000);
  }

  function onTabActivated(tabId) {
    if (tabId !== "p08") return;
    bindOnce();
    mountShellOnce();
    startQuotePolling();
    if (!ST.mounted) {
      ST.mounted = true;
      loadTicker("NVDA", "day");
    } else {
      syncHeaderUI();
      TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
      scheduleOverlay();
      pollUsQuotes();
    }
  }

  window.LongMaiUSStudio = {
    onTabActivated,
    loadTicker,
    pollUsQuotes,
    openGatewayModal,
    state: ST
  };
})();
