/**
 * ============================================================================
 * 龙脉 LongMai v26.0 · 08 美股 富途级分时夜盘 × 缠论 108 课 × 美股机构指标工作台
 * · 零配置默认直连：腾讯 UsMinute(pandata) 实时盘前/盘后价 + 当日分时 + 5日分时 + 新浪 1分–60分(1023根) + 日线6年+/周线15年
 * · 富途牛牛风「分时 ▾」：盘前 / 盘中 / 盘后 / 夜盘(24h) / 全天(盘外底纹+🌙标识) + 橙色自动均价线(VWAP) + 双副图(成交量+MACD)
 * · 升级版免费 Cloudflare Worker 网关：一键补全 24h 夜盘全字段(最新/高/低/量/额/夜盘VWAP) + Yahoo 1m 盘前/盘中/盘后全曲线
 * · 双成本体系：分时自动均价线(VWAP) + 全站通用自定义「💰 持仓成本线」(实时浮盈/浮亏)
 * · 美股机构实战指标：一键切换 华尔街三线(EMA20/SMA50/SMA200) vs 短线均线(5/10/20) · 锚定 AVWAP · RS相对强弱(vs QQQ)
 * ============================================================================
 */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts || null;
  const TVC = () => window.LongMaiTVCore || null;
  const CE = () => window.LongMaiChanEngine || null;
  const TE = () => window.LongMaiTimingEngine || null;
  const getLM = () => window.LM || null;

  const PREFS_KEY = "longmai_us_chan_v265_prefs";
  const WATCH_KEY = "longmai_us_watchlist_v25";
  const GW_KEY = "longmai_us_gateway_url_v25";
  const TAPE_KEY = "longmai_us_ext_tape_v265";

  // Optional built-in default Cloudflare Worker URL (leave empty unless user provides their own)
  const DEFAULT_GATEWAY_URL = "";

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
  const EXT_DIRECT_TOP = ["NVDA", "TSLA", "AAPL", "MSFT", "META", "AMZN", "GOOGL", "QQQ", "AVGO", "MU"];

  const TS_SESSIONS = [
    { id: "ts_pre",   label: "盘前", icon: "🌅", desc: "04:00–09:30 美东" },
    { id: "ts_reg",   label: "盘中", icon: "🔔", desc: "09:30–16:00 美东" },
    { id: "ts_post",  label: "盘后", icon: "🌆", desc: "16:00–20:00 美东" },
    { id: "ts_night", label: "夜盘", icon: "🌙", desc: "20:00–04:00 24h" },
    { id: "ts_all",   label: "全天", icon: "🌐", desc: "夜盘+盘前+盘中+盘后" }
  ];

  const TF_LIST = [
    { id: "ts_5d", label: "5日" },
    { id: "m1",    label: "1分" },
    { id: "m5",    label: "5分" },
    { id: "m15",   label: "15分" },
    { id: "m30",   label: "30分" },
    { id: "m60",   label: "60分" },
    { id: "day",   label: "日K" },
    { id: "week",  label: "周K" }
  ];

  const SUB_TABS = [
    { id: "macd", label: "MACD背驰" },
    { id: "risk", label: "浮筹风险系数(12)" },
    { id: "osc",  label: "区间震荡(多空搏杀)" },
    { id: "rs",   label: "RS强弱(vs QQQ)" },
    { id: "kdj",  label: "KDJ" },
    { id: "rsi",  label: "RSI" }
  ];

  function loadJson(key, fb) { try { return JSON.parse(localStorage.getItem(key) || "null") || fb; } catch { return fb; } }
  const savedP = loadJson(PREFS_KEY, loadJson("longmai_us_chan_v26_prefs", {}));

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
    lastTsMode: savedP.lastTsMode || "ts_all",
    biMode: savedP.biMode || "new",
    subTab: savedP.subTab || "macd",
    maPreset: savedP.maPreset || "short", // short (5/10/20/60) | inst (EMA20/SMA50/SMA200)
    greenUp: savedP.greenUp !== undefined ? !!savedP.greenUp : false,
    lightCanvas: !!savedP.lightCanvas,
    extCandles: savedP.extCandles !== undefined ? !!savedP.extCandles : true, // default ON so 5日 & minute K-lines include Pre/Post when gateway is connected!
    intradayStyle: savedP.intradayStyle === "candle" ? "candle" : "area", // area (富途曲线) | candle (1分K)
    intradayClean: !!savedP.intradayClean, // false = full Chan + Indicators overlaid on 分时 & 5日!
    dualSub: savedP.dualSub !== false,
    dockOpen: true,
    dockTab: "diag",
    fullscreen: false,
    dualScreen: false,
    dualTf: "m60",
    gatewayUrl: (localStorage.getItem(GW_KEY) || DEFAULT_GATEWAY_URL || "").trim(),
    layers: {
      fractals: true, strokes: true, segments: true, hubs: true, segHubs: false, quasiHubs: false,
      signals: true, callouts: true, trends: false, futurePaths: false, ma: true, boll: false,
      avwap: false, supertrend: false, chipBar: true, chip: false, gaps: false, timingSigs: false,
      ...(savedP.layers || {})
    },
    watchlist: loadJson(WATCH_KEY, ["NVDA", "QQQ", "TSLA", "MU", "AVGO", "AAPL"]),
    cache: new Map(),
    yahoo1mCache: new Map(), // sym -> { ts, res }
    quotes: new Map(),
    mtfCache: new Map(),
    tvBars: [],
    tsMeta: null,
    rsData: null,
    avwapArr: null,
    instMa: null,
    chanRes: null,
    tmRes: null,
    minProxyLabel: "",
    reviewUntil: "", // hard upper bound when a journal date opens this workspace
    studyAt: "", resumeAt: "",
    hoverIdx: -1,
    hitTargets: [],
    loading: false
  };

  const TV = {
    mainChart: null, volChart: null, subChart: null,
    candle: null, tsArea: null, tsVwap: null, avwapLine: null, volBg: null,
    maLines: {}, bollU: null, bollM: null, bollL: null,
    volHist: null, mv5: null, mv20: null,
    subSeries: {}, priceLines: [], subLines: [], ro: null
  };
  const DUAL = { chart: null, candle: null, ma5: null, ma10: null, ro: null };

  let _ovRaf = 0, _searchTimer = 0, _toastTimer = 0, _pollTimer = 0, _jsonpSeq = 0, _usLoadSeq = 0;
  const _lastCumVol = new Map();

  const isIntraday = (tf = ST.tf) => String(tf || "").startsWith("ts_");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fmtPx = (v) => (v == null || !Number.isFinite(+v)) ? "--" : (+v >= 1000 ? (+v).toFixed(1) : (+v).toFixed(2));
  // Regular and extended quotes arrive independently and can be incomplete.
  const pctText = n => Number.isFinite(n) ? (n >= 0 ? "+" : "") + n.toFixed(2) + "%" : "—";
  const parsePct = value => {
    const number = parseFloat(value);
    return Number.isFinite(number) ? number : null;
  };
  const fmtVol = (v) => {
    if (v == null) return "—";
    const n = +v || 0;
    if (n >= 1e8) return (n / 1e8).toFixed(2) + "亿";
    if (n >= 1e4) return (n / 1e4).toFixed(1) + "万";
    return String(Math.round(n));
  };
  const upCol = () => ST.lightCanvas ? (ST.greenUp ? "#087d69" : "#ca3345") : (ST.greenUp ? "#28cda4" : "#ff606a");
  const dnCol = () => ST.lightCanvas ? (ST.greenUp ? "#ca3345" : "#087d69") : (ST.greenUp ? "#ff606a" : "#28cda4");

  function resolveItem(value) {
    if (typeof value !== "string") return {...value};
    const ticker = value.trim().toUpperCase();
    return {...(CURATED_MAP.get(ticker) || {
      ticker, qq: "us" + ticker + ".OQ", sina: "gb_" + ticker.toLowerCase(),
      yahoo: ticker, name: ticker, isIdx: ticker.startsWith(".")
    })};
  }

  const validOhlc = b => [b.o, b.h, b.l, b.c].every(x => Number.isFinite(x) && x > 0)
    && b.h >= Math.max(b.o,b.c) && b.l <= Math.min(b.o,b.c);
  const volumeOf = v => v != null && v !== "" && Number.isFinite(+v) && +v >= 0 ? +v : null;
  const sampled = () => isIntraday() && !!ST.tsMeta?.sampled;
  const useTsCandles = () => ST.intradayStyle === "candle" && !sampled();

  // Display timestamps are exchange-local strings. Sina minute bars use close
  // labels, Yahoo minute bars use open labels. Align on the completed interval.
  function closeAt(b, tf = ST.tf) {
    if (!b) return "";
    const day = b.t.slice(0,10);
    if (tf === "week") {
      const dt = new Date(day+"T12:00:00Z");
      dt.setUTCDate(dt.getUTCDate() + (5 - dt.getUTCDay() + 7) % 7);
      return dt.toISOString().slice(0,10) + " 16:00";
    }
    if (tf === "day") return day + " 16:00";
    if (!b.openLabel) return b.t.slice(0,16);
    const end = new Date((b._tvTime + Number(tf.slice(1)) * 60) * 1000);
    if (b.etHhmm >= "09:30" && b.etHhmm < "16:00" && end.getUTCHours() >= 16) return day + " 16:00";
    return end.toISOString().slice(0,16).replace("T"," ");
  }
  function replayClock(bar, full, cutoff = "") {
    const close = closeAt(bar);
    const et = full && (cutoff || ST.resumeAt) || close;
    if (!full) return ST.tf.startsWith("m") ? et.slice(5) : et.slice(0,10);
    // Determine the actual offset on this date, including US daylight saving.
    const wall = Date.parse(et.replace(" ","T") + ":00Z");
    const guess = wall + 5 * 3600000;
    const atGuess = getEtParts(new Date(guess));
    const observed = Date.parse(atGuess.ymd+"T"+atGuess.hhmm+":00Z");
    const bj = new Date(guess + wall - observed + 8 * 3600000).toISOString().slice(5,16).replace("T"," ");
    const last = et !== close ? " · 末根 " + close.slice(5) + " ET" : "";
    return "美东 " + et + "　北京 " + bj + last;
  }
  const replayCutoff = () => ST.studyAt || ST.reviewUntil;
  const marketQuote = ticker => replayCutoff() ? null : ST.quotes.get(ticker);
  const scanKey = () => [ST.ticker, ST.biMode, ST.extCandles, replayCutoff()].join("|");
  const atOrBefore = (bars, tf, until) => until ? bars.filter(b => closeAt(b, tf) <= until) : bars;
  function normalized(raw, tf) {
    return TVC()?.normalizeBars ? TVC().normalizeBars(raw, tf.startsWith("m")) : raw;
  }
  async function getKlines(ticker, tf, force = false) {
    if (!TF_LIST.some(t => t.id === tf) || isIntraday(tf)) return [];
    const at = replayCutoff();
    const raw = await fetchUsKlines(resolveItem(ticker), tf, force);
    if (at !== replayCutoff()) return [];
    const out = atOrBefore(normalized(raw, tf), tf, at);
    if (raw._proxyEtf) out._proxyEtf = raw._proxyEtf;
    return out;
  }

  function closedBars(bars, tf) {
    const now = getEtParts();
    const wall = now.ymd + " " + now.hhmm;
    return atOrBefore(bars, tf, ST.reviewUntil && ST.reviewUntil < wall ? ST.reviewUntil : wall);
  }

  function installStudy() {
    const shell = document.getElementById("usShell");
    const trigger = document.getElementById("usStudyReplay");
    if (!window.LongMaiStudyReplay) { trigger.hidden = true; return; }
    TV.study = window.LongMaiStudyReplay.create({
      shell, trigger, formatPrice: fmtPx, formatTime: replayClock, notify: showToast, minBars: 3,
      getBars() {
        if (ST.loading) { showToast("行情读取中"); return null; }
        if (ST.reviewUntil && !ST.tvBars.length) {
          loadTicker(ST.ticker, ST.tf, false, "");
          return null;
        }
        if (isIntraday()) { showToast("请先选择 1 分钟至周 K 的完整 K 线周期"); return null; }
        return closedBars(ST.tvBars, ST.tf);
      },
      onFrame(bars) {
        if (ST.loading) return;
        ST.studyAt = ST.resumeAt || closeAt(bars.at(-1));
        ST.resumeAt = "";
        renderTickerStrip();
        ST.hoverIdx = -1;
        hideHoverCard();
        ST.mtfCache.clear();
        if (ST.minProxyLabel) bars._proxyEtf = ST.minProxyLabel;
        runAnalysis(bars);
        shell.dispatchEvent(new Event("lm-replay-change", {bubbles:true}));
      },
      onExit() {
        ST.studyAt = ST.reviewUntil = ST.resumeAt = "";
        shell.dispatchEvent(new Event("lm-replay-change", {bubbles:true}));
        loadTicker({ticker:ST.ticker,qq:ST.qq,sina:ST.sina,yahoo:ST.yahoo,name:ST.name,isIdx:ST.isIdx}, ST.tf);
      }
    });
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        lastTsMode: ST.lastTsMode, biMode: ST.biMode, subTab: ST.subTab, maPreset: ST.maPreset,
        greenUp: ST.greenUp, lightCanvas: ST.lightCanvas, extCandles: ST.extCandles,
        intradayStyle: ST.intradayStyle, intradayClean: ST.intradayClean,
        dualSub: ST.dualSub, layers: ST.layers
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
      : { bg: "#0e1218", text: "#97a4b6", grid: "rgba(147,163,183,.09)", border: "#262e39", cross: "rgba(223,189,131,.6)", labelBg: "#374151" };
  }

  // --- US Eastern Market Session Clock ---
  function getEtParts(dateObj = new Date()) {
    const parts = etFormatter.formatToParts(dateObj);
    const get = (t) => parts.find((p) => p.type === t)?.value || "";
    const hr = parseInt(get("hour"), 10) % 24;
    const mn = parseInt(get("minute"), 10);
    return {
      ymd: `${get("year")}-${get("month")}-${get("day")}`,
      wd: get("weekday"),
      hr, mn, sec: parseInt(get("second"), 10) || 0,
      hhmm: `${String(hr).padStart(2, "0")}:${String(mn).padStart(2, "0")}`,
      mins: hr * 60 + mn
    };
  }

  const etFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
      weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    });

  function getUsSessionInfo() {
    const now = new Date();
    const et = getEtParts(now);
    const bjStr = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(now);
    const mins = et.mins, wd = et.wd;

    let badge = "夜盘时段", tone = "night", code = "night";
    if (wd === "Sat" || (wd === "Sun" && mins < 20 * 60) || (wd === "Fri" && mins >= 20 * 60)) {
      badge = "周末休市"; tone = "off"; code = "off";
    } else if (mins >= 9 * 60 + 30 && mins < 16 * 60) {
      badge = "常规盘"; tone = "live"; code = "reg";
    } else if (mins >= 4 * 60 && mins < 9 * 60 + 30) {
      badge = "盘前时段"; tone = "ext"; code = "pre";
    } else if (mins >= 16 * 60 && mins < 20 * 60) {
      badge = "盘后时段"; tone = "ext"; code = "post";
    }
    return { etStr: `${et.wd} ${et.hhmm}:${String(et.sec).padStart(2, "0")}`, bjStr, badge, tone, code, et };
  }

  function classifyEtSession(hhmm) {
    if (hhmm >= "09:30" && hhmm < "16:00") return "reg";
    if (hhmm >= "04:00" && hhmm < "09:30") return "pre";
    if (hhmm >= "16:00" && hhmm < "20:00") return "post";
    return "night";
  }

  function etStrToTvSec(ymd, hhmm) {
    const [y, mo, d] = ymd.split("-").map(Number);
    const [h, mi] = hhmm.split(":").map(Number);
    return Math.floor(Date.UTC(y, (mo || 1) - 1, d || 1, h || 0, mi || 0, 0) / 1000);
  }

  // --- Local Live Tape Recorder (Incremental Delta Volume ONLY — prevents VWAP cliff drop!) ---
  function readTapeMap() {
    try { return JSON.parse(localStorage.getItem(TAPE_KEY) || "{}") || {}; } catch { return {}; }
  }
  function recordLiveTape(ticker, sessionCode, ymd, hhmm, px, cumVol = 0) {
    if (!ticker || !px || px <= 0 || !ymd || !hhmm) return;
    if (sessionCode !== "night" && sessionCode !== "pre" && sessionCode !== "post") return;
    try {
      const ck = `${ticker.toUpperCase()}_${ymd}_${sessionCode}`;
      const prevCum = _lastCumVol.get(ck);
      let dVol = 0;
      if (cumVol > 0) {
        if (prevCum != null && cumVol >= prevCum) dVol = cumVol - prevCum;
        _lastCumVol.set(ck, cumVol);
      }
      const m = readTapeMap();
      const key = `${ticker.toUpperCase()}_${ymd}`;
      const arr = Array.isArray(m[key]) ? m[key] : [];
      const tvSec = etStrToTvSec(ymd, hhmm);
      const last = arr[arr.length - 1];
      if (last && last.t === `${ymd} ${hhmm}`) {
        last.c = px; last.h = Math.max(last.h, px); last.l = Math.min(last.l, px);
        if (dVol > 0) last.v = (last.v || 0) + dVol;
      } else {
        arr.push({ t: `${ymd} ${hhmm}`, _tvTime: tvSec, etDate: ymd, etHhmm: hhmm, o: px, h: px, l: px, c: px, v: dVol, session: sessionCode });
      }
      if (arr.length > 720) arr.splice(0, arr.length - 720);
      m[key] = arr;
      const keys = Object.keys(m);
      if (keys.length > 18) keys.slice(0, keys.length - 18).forEach((k) => delete m[k]);
      localStorage.setItem(TAPE_KEY, JSON.stringify(m));
    } catch {}
  }
  function getTapePoints(ticker, ymd, sessionFilter = null) {
    const m = readTapeMap();
    const arr = m[`${ticker.toUpperCase()}_${ymd}`] || [];
    return sessionFilter ? arr.filter((x) => x.session === sessionFilter) : arr;
  }

  // --- Math Helpers: EMA / SMA / Anchored VWAP / Intraday VWAP / MACD ---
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
    let ema = vals[0];
    out[0] = ema;
    for (let i = 1; i < vals.length; i++) {
      ema = vals[i] * k + ema * (1 - k);
      out[i] = ema;
    }
    return out;
  }
  function calcMacd(closes) {
    const e12 = calcEma(closes, 12), e26 = calcEma(closes, 26);
    const dif = closes.map((_, i) => (e12[i] - e26[i]));
    const dea = calcEma(dif, 9);
    const hist = dif.map((v, i) => (v - dea[i]) * 2);
    return { dif, dea, hist };
  }
  function calcAnchoredVwap(bars, chanRes) {
    const n = bars.length;
    const out = new Array(n).fill(null);
    if (n < 10) return {arr: out, anchorIdx: -1};
    // Anchor at last hub start if valid, otherwise lowest low in recent 120 bars
    let anchor = Math.max(0, n - 120);
    const lastHub = chanRes?.hubs?.[chanRes.hubs.length - 1];
    if (lastHub && lastHub.startRaw >= 0 && lastHub.startRaw < n - 3) {
      anchor = lastHub.startRaw;
    } else {
      let minL = Infinity;
      for (let i = anchor; i < n; i++) {
        if (bars[i].l < minL) { minL = bars[i].l; anchor = i; }
      }
    }
    let pv = 0, vv = 0;
    for (let i = anchor; i < n; i++) {
      const tp = (bars[i].h + bars[i].l + bars[i].c) / 3;
      const v = bars[i].v || 0;
      pv += tp * v; vv += v;
      out[i] = vv > 0 ? pv / vv : null;
    }
    return { arr: out, anchorIdx: anchor };
  }

  // --- Data Fetchers ---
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
      t: String(r[0]), o: +r[1], c: +r[2], h: +r[3], l: +r[4], v: volumeOf(r[5])
    })).filter(validOhlc);
  }

  function qqCandidates(qqSym) {
    const out = [qqSym];
    if (!qqSym.includes(".") && qqSym.startsWith("us")) out.push(`${qqSym}.OQ`, `${qqSym}.N`, `${qqSym}.AM`);
    else if (qqSym.endsWith(".OQ")) out.push(qqSym.replace(".OQ", ".N"), qqSym.replace(".OQ", ".AM"));
    else if (qqSym.endsWith(".N")) out.push(qqSym.replace(".N", ".OQ"), qqSym.replace(".N", ".AM"));
    return out;
  }

  async function fetchUsDailyOrWeekly(qqSym, tf, yahooSym = "") {
    const type = tf === "week" ? "week" : "day";
    const trySym = async (sym) => {
      if (type === "day") {
        const [oldJ, newJ] = await Promise.all([
          fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},day,2019-06-01,2024-06-30,1000,qfq`, 9000),
          fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},day,,,800,qfq`, 9000)
        ]);
        const dOld = oldJ?.data?.[sym] || {}, dNew = newJ?.data?.[sym] || {};
        const map = new Map();
        for (const b of parseQqRows(dOld.qfqday || dOld.day || [])) map.set(b.t, b);
        for (const b of parseQqRows(dNew.qfqday || dNew.day || [])) map.set(b.t, b);
        const bars = Array.from(map.values()).sort((a, b) => a.t.localeCompare(b.t));
        return { bars, qtArr: dNew?.qt?.[sym] || null };
      } else {
        const j = await fetchJsonSafe(`https://proxy.finance.qq.com/ifzqgtimg/appstock/app/usfqkline/get?param=${sym},week,,,800,qfq`, 9000);
        const d = j?.data?.[sym] || {};
        return { bars: parseQqRows(d.qfqweek || d.week || []), qtArr: d?.qt?.[sym] || null };
      }
    };
    let best = { bars: [], qtArr: null, resolvedQq: qqSym };
    for (const sym of qqCandidates(qqSym)) {
      const res = await trySym(sym);
      if (res.bars.length > best.bars.length) best = { ...res, resolvedQq: sym };
      if (best.bars.length >= 120) break;
    }
    // Gateway fallback: if Tencent has empty or sparse history (<120 bars), query Yahoo 10y/max!
    if (best.bars.length < 120 && ST.gatewayUrl && yahooSym) {
      const yRes = await fetchYahooExtBars(yahooSym, type === "week" ? "1wk" : "1d", type === "week" ? "max" : "10y");
      if (yRes?.bars?.length > best.bars.length) {
        best = { bars: yRes.bars, qtArr: best.qtArr, resolvedQq: best.resolvedQq };
      }
    }
    return best;
  }

  async function fetchYahooExtBars(yahooSym, interval = "1m", range = "2d") {
    if (!ST.gatewayUrl) return null;
    const base = ST.gatewayUrl.replace(/\/+$/, "");
    const j = await fetchJsonSafe(`${base}/?mode=yahoo&sym=${encodeURIComponent(yahooSym)}&interval=${interval}&range=${range}`, 9000);
    const r0 = j?.chart?.result?.[0];
    const ts = r0?.timestamp || [];
    const q = r0?.indicators?.quote?.[0];
    if (!ts.length || !q) return null;
    const isDayOrWk = interval === "1d" || interval === "1wk";
    const bars = [];
    for (let i = 0; i < ts.length; i++) {
      const c = q.close?.[i];
      if (!Number.isFinite(c) || c <= 0) continue;
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i];
      if (!validOhlc({o,h,l,c})) continue;
      const v = volumeOf(q.volume?.[i]);
      const et = getEtParts(new Date(ts[i] * 1000));
      if (isDayOrWk) {
        bars.push({ t: et.ymd, o, h, l, c, v });
      } else {
        const tvSec = etStrToTvSec(et.ymd, et.hhmm);
        bars.push({
          t: `${et.ymd} ${et.hhmm}`, _tvTime: tvSec, etDate: et.ymd, etHhmm: et.hhmm,
          o, h, l, c, v, openLabel: true, session: classifyEtSession(et.hhmm)
        });
      }
    }
    return { bars, prevClose: r0?.meta?.chartPreviousClose || r0?.meta?.previousClose || 0 };
  }

  async function fetchUsMinute(ticker, tf) {
    if (ST.gatewayUrl && ST.extCandles) {
      const iv = tf === "m1" ? "1m" : tf === "m5" ? "5m" : tf === "m15" ? "15m" : tf === "m30" ? "30m" : "60m";
      const rng = tf === "m1" ? "7d" : tf === "m5" ? "5d" : tf === "m15" ? "1mo" : "3mo";
      const ySym = CURATED_MAP.get(ticker.toUpperCase())?.yahoo || ticker.toUpperCase();
      const yRes = await fetchYahooExtBars(ySym, iv, rng);
      if (yRes?.bars?.length >= 20) return yRes.bars;
    }
    const period = tf === "m1" ? 1 : tf === "m5" ? 5 : tf === "m15" ? 15 : tf === "m30" ? 30 : 60;
    const isIdxProxy = ticker.startsWith(".");
    const cleanSym = isIdxProxy ? (ticker === ".IXIC" ? "qqq" : ticker === ".INX" ? "spy" : "dia") : ticker.toLowerCase();
    const cb = `__lmUsMin_${++_jsonpSeq}_${Date.now()}`;
    try {
      const arr = await loadScriptJsonp(
        `https://stock.finance.sina.com.cn/usstock/api/jsonp_v2.php/${cb}/US_MinKService.getMinK?symbol=${encodeURIComponent(cleanSym)}&type=${period}&___qn=3`,
        cb, 9000
      );
      if (Array.isArray(arr) && arr.length) {
        const out = arr.map((x) => ({
          t: String(x.d || "").slice(0, 16),
          o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: volumeOf(x.v)
        })).filter(validOhlc);
        if (isIdxProxy) out._proxyEtf = cleanSym.toUpperCase();
        return out;
      }
    } catch {}
    return [];
  }

  // --- Zero-Config Tencent UsMinute (Regular 1m + Live Pre/Post pandata) & 5-Day Intraday (dayus) ---
  async function fetchTencentUsMinute(qqSym) {
    for (const sym of qqCandidates(qqSym)) {
      const j = await fetchJsonSafe(`https://web.ifzq.gtimg.cn/appstock/app/UsMinute/query?code=${encodeURIComponent(sym)}`, 7500);
      const sub = j?.data?.[sym];
      if (!sub?.data?.data?.length) continue;
      const rawDate = String(sub.data.date || "");
      const ymd = rawDate.length === 8 ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}` : getEtParts().ymd;
      const qtArr = sub.qt?.[sym] || [];
      const prevClose = parseFloat(qtArr[4]) || 0;
      const bars = [];
      let prevCumVol = 0;
      for (const row of sub.data.data) {
        const parts = String(row).trim().split(/\s+/);
        if (parts.length < 2) continue;
        const hhmm = `${parts[0].slice(0, 2)}:${parts[0].slice(2, 4)}`;
        const c = parseFloat(parts[1]);
        const cumVol = volumeOf(parts[2]);
        if (!Number.isFinite(c) || c <= 0) continue;
        const dVol = cumVol == null || prevCumVol == null || cumVol < prevCumVol ? null : cumVol - prevCumVol;
        prevCumVol = cumVol;
        bars.push({
          t: `${ymd} ${hhmm}`, _tvTime: etStrToTvSec(ymd, hhmm), etDate: ymd, etHhmm: hhmm,
          c, v: dVol, sampled: true, session: "reg"
        });
      }
      return { bars, prevClose, pandata: sub.pandata || null, resolvedQq: sym, ymd };
    }
    return null;
  }

  async function fetchTencentUs5Day(qqSym) {
    for (const sym of qqCandidates(qqSym)) {
      const j = await fetchJsonSafe(`https://web.ifzq.gtimg.cn/appstock/app/dayus/query?code=${encodeURIComponent(sym)}`, 8500);
      const sub = j?.data?.[sym];
      const days = sub?.data;
      if (!Array.isArray(days) || !days.length) continue;
      const qtArr = sub.qt?.[sym] || [];
      const prevClose = parseFloat(qtArr[4]) || 0;
      const ordered = [...days].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const bars = [];
      for (const dayObj of ordered) {
        const rawD = String(dayObj.date || "");
        const ymd = rawD.length === 8 ? `${rawD.slice(0, 4)}-${rawD.slice(4, 6)}-${rawD.slice(6, 8)}` : rawD;
        let prevCum = 0;
        for (const row of (dayObj.data || [])) {
          const p = String(row).trim().split(/\s+/);
          if (p.length < 2) continue;
          const hhmm = `${p[0].slice(0, 2)}:${p[0].slice(2, 4)}`;
          const c = parseFloat(p[1]);
          const cum = volumeOf(p[2]);
          if (!Number.isFinite(c) || c <= 0) continue;
          const dv = cum == null || prevCum == null || cum < prevCum ? null : cum - prevCum;
          prevCum = cum;
          bars.push({
            t: `${ymd} ${hhmm}`, _tvTime: etStrToTvSec(ymd, hhmm), etDate: ymd, etHhmm: hhmm,
            c, v: dv, sampled: true, session: "reg"
          });
        }
      }
      return { bars, prevClose, pandata: sub.pandata || null, resolvedQq: sym };
    }
    return null;
  }

  async function fetchYahoo1m7dCached(yahooSym, force = false) {
    if (!ST.gatewayUrl) return null;
    const k = yahooSym.toUpperCase();
    const hit = ST.yahoo1mCache.get(k);
    if (!force && hit && (Date.now() - hit.ts < 25000)) return hit.res;
    let res = await fetchYahooExtBars(yahooSym, "1m", "7d");
    if (!res?.bars?.length) res = await fetchYahooExtBars(yahooSym, "1m", "5d");
    if (res?.bars?.length) ST.yahoo1mCache.set(k, { ts: Date.now(), res });
    return res;
  }

  // --- Unified Futu-Style Intraday Builder (盘前 / 盘中 / 盘后 / 夜盘 / 全天 / 5日 — ALL retain 5~7 days for smooth zoom-out!) ---
  async function fetchUsIntraday(item, mode, force = false) {
    const etNow = getEtParts();
    const wantExt5d = mode === "ts_5d" && !!ST.extCandles && !!ST.gatewayUrl;
    const wantYahoo = !!ST.gatewayUrl && (mode !== "ts_night") && (mode !== "ts_5d" || wantExt5d);

    const [qqMin, qq5d, yahooRes] = await Promise.all([
      mode === "ts_5d" ? Promise.resolve(null) : fetchTencentUsMinute(item.qq),
      (mode === "ts_5d" && !wantYahoo) ? fetchTencentUs5Day(item.qq) : Promise.resolve(null),
      wantYahoo ? fetchYahoo1m7dCached(item.yahoo || item.ticker, force) : Promise.resolve(null)
    ]);
    if (qqMin?.resolvedQq) item.qq = qqMin.resolvedQq;
    if (qq5d?.resolvedQq) item.qq = qq5d.resolvedQq;

    // Update live pandata into quotes & delta-volume tape
    const pd = qqMin?.pandata || qq5d?.pandata;
    if (pd?.last) {
      const lp = parseFloat(pd.last) || 0;
      const lpct = parsePct(pd.pct);
      const tag = pd.tag || "before";
      const sCode = tag === "after" ? "post" : (tag === "night" ? "night" : "pre");
      const pt = String(pd.time || "");
      const pYmd = pt.slice(0, 10) || etNow.ymd;
      const pHhmm = pt.slice(11, 16) || etNow.hhmm;
      if (lp > 0) recordLiveTape(item.ticker, sCode, pYmd, pHhmm, lp, parseFloat(pd.volume) || 0);
      const curQ = ST.quotes.get(item.ticker.toUpperCase()) || {};
      if (!curQ.extPx || curQ.source !== "实时含盘前/盘后/夜盘") {
        ST.quotes.set(item.ticker.toUpperCase(), {
          ...curQ,
          px: curQ.px || (qqMin?.bars?.at(-1)?.c || qq5d?.bars?.at(-1)?.c || 0),
          regTime: curQ.regTime || qqMin?.bars?.at(-1)?.t || qq5d?.bars?.at(-1)?.t || "",
          extPx: lp, extPct: lpct, extChg: parseFloat(pd.netchange) || 0,
          extVol: parseFloat(pd.volume) || 0, extTime: pt, extTag: sCode,
          source: ST.gatewayUrl ? "实时含盘前/盘后/夜盘" : "免配置盘前/盘后直连"
        });
      }
    }

    const latestQuote = ST.quotes.get(item.ticker.toUpperCase());
    const lastRegBarC = qqMin?.bars?.[qqMin.bars.length - 1]?.c || 0;
    const isNewPreDay = !!(pd?.time && qqMin?.ymd && String(pd.time).slice(0, 10) > qqMin.ymd);
    const prevClose = (isNewPreDay && (mode === "ts_pre" || mode === "ts_night") && lastRegBarC > 0)
      ? lastRegBarC
      : (qqMin?.prevClose || qq5d?.prevClose || latestQuote?.prev || 0);

    const map = new Map();
    const putBar = (b) => { if (b && b._tvTime && b.c > 0) map.set(b._tvTime, b); };

    // 1. Load multi-day full-session bars WITHOUT throwing away earlier days!
    if (mode === "ts_5d") {
      if (yahooRes?.bars?.length) {
        const allDates = Array.from(new Set(yahooRes.bars.map((b) => b.etDate))).sort();
        const keep5 = new Set(allDates.slice(-5));
        yahooRes.bars.forEach((b) => {
          if (!keep5.has(b.etDate)) return;
          if (ST.extCandles || b.session === "reg") putBar(b);
        });
      } else {
        const fb5 = qq5d || (await fetchTencentUs5Day(item.qq));
        (fb5?.bars || []).forEach(putBar);
      }
    } else if (yahooRes?.bars?.length && mode !== "ts_night") {
      // Keep ALL 5~7 days so mouse-wheel zoom-out smoothly reveals earlier days just like Futu!
      yahooRes.bars.forEach(putBar);
    } else if (qqMin?.bars?.length && mode !== "ts_night") {
      qqMin.bars.forEach(putBar);
    }

    // 2. Merge local real-time tape ticks (delta volume only!) for 24h Overnight / Pre / Post
    const tapeMap = readTapeMap();
    const fiveDayDates = mode === "ts_5d"
      ? new Set([...new Set([...map.values()].map(b => b.etDate))].sort().slice(-5)) : null;
    const prefix = `${item.ticker.toUpperCase()}_`;
    Object.keys(tapeMap).filter((k) => k.startsWith(prefix)).sort().forEach((k) => {
      (tapeMap[k] || []).forEach((tp) => {
        if (fiveDayDates && !fiveDayDates.has(tp.etDate)) return;
        const allow = (mode === "ts_all")
          || (mode === "ts_5d" && ST.extCandles)
          || (mode === "ts_pre" && tp.session === "pre")
          || (mode === "ts_post" && tp.session === "post")
          || (mode === "ts_night" && tp.session === "night");
        if (!allow) return;
        // Full candles win over remembered sample quotes at the same minute.
        const ex = map.get(tp._tvTime);
        if (!ex) putBar({...tp, sampled:true});
      });
    });

    // 3. Filter to exact requested session while preserving multi-day history
    let allBars = Array.from(map.values()).sort((a, b) => a._tvTime - b._tvTime);
    if (mode === "ts_pre") {
      const pre = allBars.filter((b) => b.session === "pre");
      allBars = pre;
    } else if (mode === "ts_reg") {
      allBars = allBars.filter((b) => b.session === "reg");
    } else if (mode === "ts_post") {
      const post = allBars.filter((b) => b.session === "post");
      allBars = post;
    } else if (mode === "ts_night") {
      // A single overnight quote is one observation, never a synthetic
      // midnight trade at the preceding regular close.
      allBars = allBars.filter(b => b.session === "night");
      if (!allBars.length && latestQuote?.nightPx > 0 && latestQuote.nightTs > 0) {
        const time = getEtParts(new Date(latestQuote.nightTs * 1000));
        allBars.push({t: time.ymd + " " + time.hhmm, _tvTime: etStrToTvSec(time.ymd,time.hhmm),
          etDate:time.ymd, etHhmm:time.hhmm, c:latestQuote.nightPx,
          v:null, sampled:true, session:"night"});
      }
    }

    // 4. Compute smart initial focus index & exact previous-close anchor
    const dates = Array.from(new Set(allBars.map((b) => b.etDate).filter(Boolean))).sort();
    const lastD = dates[dates.length - 1] || "";
    const prevD = dates.length > 1 ? dates[dates.length - 2] : "";
    let focusStart = 0;
    if (mode !== "ts_5d" && lastD) {
      const lastDayStart = allBars.findIndex((b) => b.etDate === lastD);
      const lastDayCnt = allBars.length - Math.max(0, lastDayStart);
      if (mode === "ts_all" && lastDayCnt < 160 && prevD) {
        // Early pre-market: show yesterday full day + today's pre-market seamlessly
        focusStart = Math.max(0, allBars.findIndex((b) => b.etDate === prevD));
      } else {
        focusStart = Math.max(0, lastDayStart);
      }
    }

    // Accurate Prev Close: if latest bar is Pre/Night on a trading day AFTER the latest Regular bar, use latest Regular close!
    // The Yahoo chartPreviousClose refers to the start of the requested
    // range, not the session currently under the pointer.
    const closes = new Map();
    for (const b of yahooRes?.bars || []) if (b.session === "reg") closes.set(b.etDate,b.c);
    for (const b of allBars) if (b.session === "reg") closes.set(b.etDate,b.c);
    const sessionDates = [...closes.keys()].sort();
    const previous = day => closes.get(sessionDates.findLast(d => d < day));
    let finalPrevClose = prevClose || previous(lastD);
    const lastBar = allBars[allBars.length - 1];
    if (lastBar?.session === "night" && lastBar.etHhmm >= "20:00") {
      finalPrevClose = closes.get(lastD) || lastRegBarC || latestQuote?.px || finalPrevClose;
    } else if (lastBar && (lastBar.session === "pre" || lastBar.session === "night")) {
      // During a regular session a current quote cannot replace the prior close.
      finalPrevClose = previous(lastD) || (lastD > qqMin?.ymd ? lastRegBarC : 0) || finalPrevClose;
    }
    // The source cache is shared with other session views. Store each
    // point's baseline on a copy, never on a cached OHLC bar.
    allBars = allBars.map(b => ({...b, prevClose: b.session === "night" && b.etHhmm >= "20:00"
      ? closes.get(b.etDate) || (b.etDate === lastD ? finalPrevClose : null)
      : previous(b.etDate) || (b.etDate === lastD ? prevClose || finalPrevClose : null)}));

    const vwapArr = computeIntradayVwap(allBars, true);
    const rawNv = latestQuote?.nightVwap || 0;
    const validNv = (rawNv > 0 && latestQuote?.nightLow > 0 && latestQuote?.nightHigh > 0 && rawNv >= latestQuote.nightLow * 0.92 && rawNv <= latestQuote.nightHigh * 1.08) ? rawNv : 0;
    const nightSummary = (latestQuote && (latestQuote.nightPx > 0 || latestQuote.nightHigh > 0)) ? {
      px: latestQuote.nightPx || latestQuote.extPx,
      pct: latestQuote.nightPct ?? latestQuote.extPct,
      high: latestQuote.nightHigh || 0,
      low: latestQuote.nightLow || 0,
      vol: latestQuote.nightVol || 0,
      amt: latestQuote.nightAmt || 0,
      vwap: validNv,
      time: latestQuote.extTime || ""
    } : null;

    return {
      bars: allBars,
      meta: {
        mode,
        sampled: allBars.some(b => b.sampled),
        prevClose: finalPrevClose || 0,
        vwapArr,
        focusStart,
        daysCount: dates.length || 1,
        hasYahoo: !!yahooRes?.bars?.length,
        nightSummary,
        source: yahooRes?.bars?.length
          ? `${dates.length}日连续 1m (${ST.extCandles || mode !== "ts_5d" ? "含盘前/盘中/盘后" : "常规盘"})`
          : (mode === "ts_5d" ? "5日分时直连" : (ST.gatewayUrl ? "盘中分时 + 网关夜盘/盘外流" : "免配置分时 + 实时盘前/盘后"))
      }
    };
  }

  // Never invent volume. A quote-only session without volume has no VWAP.
  function computeIntradayVwap(bars, resetDaily = true) {
    const out = new Array(bars.length).fill(null);
    if (!bars.length) return out;

    // Reset at session boundaries. With samples weight only observed prices.
    let segStart = 0;
    const flushSeg = (s, e) => {
      let pv = 0, vv = 0;
      for (let i = s; i <= e; i++) {
        const tp = bars[i].sampled ? bars[i].c : (bars[i].h + bars[i].l + bars[i].c) / 3;
        const w = bars[i].v || 0;
        pv += tp * w; vv += w;
        out[i] = vv > 0 ? pv / vv : null;
      }
    };
    for (let i = 1; i < bars.length; i++) {
      const prev = bars[i - 1], cur = bars[i];
      const dateChanged = resetDaily && cur.etDate && prev.etDate && cur.etDate !== prev.etDate;
      const sessChanged = cur.session !== prev.session;
      if (dateChanged || sessChanged) {
        flushSeg(segStart, i - 1);
        segStart = i;
      }
    }
    flushSeg(segStart, bars.length - 1);
    return out;
  }

  async function fetchUsKlines(item, tf, force = false) {
    const key = `${item.ticker}_${tf}_${ST.extCandles && ST.gatewayUrl ? "ext" : "reg"}`;
    if (!force && ST.cache.has(key)) return ST.cache.get(key);
    let bars = [];
    if (tf === "day" || tf === "week") {
      const res = await fetchUsDailyOrWeekly(item.qq, tf, item.yahoo || item.ticker);
      bars = res.bars;
      if (res.resolvedQq) item.qq = res.resolvedQq;
    } else {
      bars = await fetchUsMinute(item.ticker, tf);
    }
    if (bars.length) ST.cache.set(key, bars);
    return bars;
  }

  // --- Compute Relative Strength vs QQQ ---
  async function computeRsVsQqq(bars, tf) {
    if (!bars.length || ST.ticker.toUpperCase() === "QQQ" || isIntraday(tf)) return null;
    try {
      const qqqItem = CURATED_MAP.get("QQQ");
      const qBars = await fetchUsKlines({ ...qqqItem }, tf, false);
      if (!qBars.length) return null;
      const qMap = new Map(qBars.map((b) => [b.t.slice(0, 16), b.c]));
      const rs = new Array(bars.length).fill(null);
      let baseRatio = null;
      for (let i = 0; i < bars.length; i++) {
        const qc = qMap.get(bars[i].t.slice(0, 16));
        if (qc > 0 && bars[i].c > 0) {
          const ratio = bars[i].c / qc;
          if (baseRatio == null) baseRatio = ratio;
          rs[i] = (ratio / baseRatio) * 100;
        }
      }
      const cleanVals = rs.map((v) => v ?? 100);
      const ma = calcSma(cleanVals, 20).map((v, i) => rs[i] != null ? v : null);
      return { rs, ma };
    } catch { return null; }
  }

  // --- Batch Real-Time Quote Poller (Gateway Full 24h Overnight OR Zero-Config Tencent Regular + Live Pre/Post pandata!) ---
  async function pollUsQuotes() {
    if (replayCutoff()) return;
    const items = [...ALL_CURATED];
    if (!CURATED_MAP.has(ST.ticker.toUpperCase())) {
      items.push({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, name: ST.name });
    }
    const si = getUsSessionInfo();

    // 1) Gateway mode -> Single batch fetch of ALL 23+ tickers with full 24h Overnight + Pre/Post/Regular!
    if (ST.gatewayUrl) {
      const syms = items.map((x) => x.sina).filter(Boolean).join(",");
      const base = ST.gatewayUrl.replace(/\/+$/, "");
      const j = await fetchJsonSafe(`${base}/?mode=sina&syms=${encodeURIComponent(syms)}`, 6500);
      if (j?.ok && j.data) {
        for (const it of items) {
          const q = j.data[it.sina];
          if (!q || !q.px) continue;
          const tk = it.ticker.toUpperCase();
          const nightPx = q.nightPx || 0;
          const extPx = q.extPx || nightPx;
          const extPct = parsePct(q.extPx ? q.extPct : q.nightPct);
          const extTag = si.code === "night" ? "night" : (si.code === "post" ? "post" : (si.code === "pre" ? "pre" : (nightPx > 0 ? "night" : "pre")));
          const rawNv = q.nightVwap || 0;
          const validNv = (rawNv > 0 && q.nightLow > 0 && q.nightHigh > 0 && rawNv >= q.nightLow * 0.92 && rawNv <= q.nightHigh * 1.08) ? rawNv : 0;
          ST.quotes.set(tk, {
            px: q.px, pct: parsePct(q.pct), chg: q.chg, vol: q.vol, prev: q.prev || 0,
            extPx, extPct, extChg: q.extChg || 0, extTime: q.extTime || "", extVol: q.extVol || 0,
            extTag, regTime: q.regTime || "",
            nightPx, nightPct: parsePct(q.nightPct), nightHigh: q.nightHigh || 0, nightLow: q.nightLow || 0,
            nightVol: q.nightVol || 0, nightAmt: q.nightAmt || 0, nightVwap: validNv, nightTs: q.nightTs || 0,
            source: "实时含盘前/盘后/夜盘"
          });
          if (tk === ST.ticker.toUpperCase() && extPx > 0 && (si.code === "night" || si.code === "pre" || si.code === "post")) {
            recordLiveTape(tk, si.code, si.et.ymd, si.et.hhmm, extPx, q.nightVol || q.extVol || 0);
          }
        }
        renderTickerStrip();
        syncHeaderUI();
        pushLiveTickToChart();
        if (ST.dockTab === "diag" || ST.dockTab === "watch") renderDock();
        return;
      }
    }

    // 2) Zero-Config Direct Browser Mode:
    //    2a) Fast Tencent batch regular quotes (ACAO: *)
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
          const prev = parseFloat(f[4]) || 0;
          const pct = parsePct(f[32]);
          if (px > 0) {
            const old = ST.quotes.get(tk) || {};
            ST.quotes.set(tk, {
              ...old, px, prev, pct, chg: parseFloat(f[31]) || 0, vol: parseFloat(f[6]) || 0,
              regTime: f[30] || "", source: old.extPx ? "免配置盘前/盘后直连" : "常规盘直连"
            });
          }
        }
      }
    } catch {}

    //    2b) Zero-Config Live Pre-Market / After-Hours pandata via Tencent UsMinute/query (ACAO: *) for active ticker + core mega-caps!
    const extBatch = new Set([ST.ticker.toUpperCase(), ...EXT_DIRECT_TOP]);
    const active = ST.ticker.toUpperCase();
    const extTargets = items.filter(x => !x.isIdx && extBatch.has(x.ticker.toUpperCase()))
      .sort((a,b) => Number(b.ticker === active) - Number(a.ticker === active)).slice(0,10);
    await Promise.allSettled(extTargets.map(async (it) => {
      const j = await fetchJsonSafe(`https://web.ifzq.gtimg.cn/appstock/app/UsMinute/query?code=${encodeURIComponent(it.qq)}`, 5000);
      const pd = j?.data?.[it.qq]?.pandata;
      if (!pd || !pd.last) return;
      const tk = it.ticker.toUpperCase();
      const lp = parseFloat(pd.last) || 0;
      const lpct = parsePct(pd.pct);
      if (lp <= 0) return;
      const sCode = pd.tag === "after" ? "post" : (pd.tag === "night" ? "night" : "pre");
      const old = ST.quotes.get(tk) || {};
      ST.quotes.set(tk, {
        ...old,
        extPx: lp, extPct: lpct, extChg: parseFloat(pd.netchange) || 0,
        extVol: parseFloat(pd.volume) || 0, extTime: pd.time || "", extTag: sCode,
        source: "免配置盘前/盘后直连"
      });
      if (tk === ST.ticker.toUpperCase()) {
        const pt = String(pd.time || "");
        recordLiveTape(tk, sCode, pt.slice(0, 10) || si.et.ymd, pt.slice(11, 16) || si.et.hhmm, lp, parseFloat(pd.volume) || 0);
      }
    }));

    renderTickerStrip();
    syncHeaderUI();
    pushLiveTickToChart();
    if (ST.dockTab === "diag" || ST.dockTab === "watch") renderDock();
  }

  // --- Real-Time Tick Extension (Futu-style live breathing curve every 3.5s with ZERO flicker!) ---
  function pushLiveTickToChart() {
    if (TV.study?.active() || !TV.mainChart || !ST.tvBars.length || ST.loading) return;
    const q = marketQuote(ST.ticker.toUpperCase());
    if (!q) return;
    const si = getUsSessionInfo();
    if (si.code === "off") return;
    // Never stamp an old pre-/post-market quote as a fresh trade.
    const livePx = si.code === "reg" ? q.px : q.extTag === si.code ? q.extPx : 0;
    const asOf = si.code === "reg" ? q.regTime : q.extTime;
    const rawTime = String(asOf || "").replace(/\D/g, "");
    if (rawTime.length >= 12 &&
        rawTime.slice(0,12) !== (si.et.ymd + si.et.hhmm).replace(/\D/g, "")) return;
    if (!asOf) return;
    if (!livePx || livePx <= 0) return;

    // Only extend when current live session matches viewed mode
    if (isIntraday()) {
      const m = ST.tf;
      const allow = (m === "ts_all")
        || (m === "ts_5d" && (ST.extCandles || si.code === "reg"))
        || (m === "ts_pre" && si.code === "pre")
        || (m === "ts_reg" && si.code === "reg")
        || (m === "ts_post" && si.code === "post")
        || (m === "ts_night" && si.code === "night");
      if (!allow) return;

      const ymd = si.et.ymd, hhmm = si.et.hhmm;
      const tvSec = etStrToTvSec(ymd, hhmm);
      const last = ST.tvBars[ST.tvBars.length - 1];
      if (!last || tvSec < last._tvTime) return;

      let bar;
      if (tvSec === last._tvTime) {
        if (!last.sampled) return;
        last.c = livePx;
        bar = last;
      } else {
        // Keep complete gateway bars intact until the next source refresh.
        if (!sampled()) return;
        bar = { t: `${ymd} ${hhmm}`, _tvTime: tvSec, etDate: ymd, etHhmm: hhmm, c: livePx, v: null, sampled:true, session: si.code };
        ST.tvBars.push(bar);
        const sameSession = last.session === si.code && last.etDate === ymd;
        ST.tsMeta.vwapArr.push(sameSession ? ST.tsMeta.vwapArr.at(-1) ?? null : null);
      }
      try {
        TV.tsArea?.update({ time: bar._tvTime, value: bar.c });
        const lv = ST.tsMeta?.vwapArr?.[ST.tsMeta.vwapArr.length - 1];
        if (lv != null && Number.isFinite(lv)) TV.tsVwap?.update({ time: bar._tvTime, value: lv });
        TV.subMgr?.updateLiveTick(bar);
      } catch {}
      if (ST.hoverIdx < 0) updateHuds(ST.tvBars.length - 1);
      scheduleOverlay();
    }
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
          const full = f[1].toUpperCase();
          const tk = full.split(".")[0];
          return { ticker: tk, qq: `us${full}`, sina: `gb_${tk.toLowerCase()}`, yahoo: tk, name: f[2] || tk, isIdx: false };
        }));
      };
      s.onerror = () => { clearTimeout(tm); if (s.parentNode) s.parentNode.removeChild(s); resolve([]); };
      s.src = `https://smartbox.gtimg.cn/s3/?v=2&q=${encodeURIComponent(q)}&t=us`;
      document.head.appendChild(s);
    });
  }

  // --- Multi-Pane TradingView Engine (Main + Dynamic Resizable Sub-Panes via LongMaiSubPanes) ---
  function initCharts() {
    const lwc = LWC();
    const mMount = document.getElementById("usMainMount");
    const mWrap = document.getElementById("usMainWrap");
    const subStack = document.getElementById("usSubStack");
    const stage = document.getElementById("usStage");
    if (!lwc || !mMount || !mWrap || !subStack || !stage || TV.mainChart) return;

    const pal = getPalette();
    const W = Math.max(320, mMount.clientWidth || stage.clientWidth || 820);
    const H1 = Math.max(240, mMount.clientHeight || 360);

    const common = {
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

    const mainChart = lwc.createChart(mMount, {
      ...common, width: W, height: H1,
      rightPriceScale: { ...common.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.14 } },
      timeScale: { borderColor: pal.border, visible: false, rightOffset: 16, barSpacing: 6, minBarSpacing: 0.06 }
    });

    const candle = mainChart.addCandlestickSeries({
      upColor: upCol(), downColor: dnCol(), borderVisible: false, wickUpColor: upCol(), wickDownColor: dnCol()
    });
    const tsArea = mainChart.addAreaSeries({
      lineColor: "#10B981", topColor: "rgba(16,185,129,0.22)", bottomColor: "rgba(16,185,129,0.01)",
      lineWidth: 2, priceLineVisible: true, lastValueVisible: true, visible: false
    });
    const tsVwap = mainChart.addLineSeries({
      color: "#F59E0B", lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: false
    });
    const avwapLine = mainChart.addLineSeries({
      color: "#22D3EE", lineWidth: 1.75, lineStyle: lwc.LineStyle.Solid, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });
    const volBg = mainChart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "", priceLineVisible: false, lastValueVisible: false });
    mainChart.priceScale("").applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });

    const mkL = (ch, c, lw = 1.3, dash = false) => ch.addLineSeries({
      color: c, lineWidth: lw, lineStyle: dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });

    TV.maLines = {
      ma1: mkL(mainChart, "#F59E0B", 1.7),
      ma2: mkL(mainChart, "#38BDF8", 1.45),
      ma3: mkL(mainChart, "#A855F7", 1.35),
      ma4: mkL(mainChart, "#EC4899", 1.2)
    };
    TV.bollU = mkL(mainChart, "rgba(244,114,182,0.8)", 1.1, true);
    TV.bollM = mkL(mainChart, "rgba(251,191,36,0.8)", 1.1);
    TV.bollL = mkL(mainChart, "rgba(56,189,248,0.8)", 1.1, true);

    TVC()?.bindDblClickAutoScale?.(mMount, mainChart, scheduleOverlay);

    mainChart.subscribeCrosshairMove((param) => {
      const bars = ST.tvBars;
      if (!bars.length) return;
      if (!param || param.logical == null || !param.point || param.point.x < 0) {
        ST.hoverIdx = -1;
        TV.subMgr?.onMainCross(-1);
        TV.replayHook?.updateHoveredDate(bars[bars.length - 1], ST.tf === "day");
        updateHuds(bars.length - 1);
        hideHoverCard();
        return;
      }
      const idx = Math.max(0, Math.min(bars.length - 1, Math.round(param.logical)));
      ST.hoverIdx = idx;
      TV.subMgr?.onMainCross(idx);
      TV.replayHook?.updateHoveredDate(bars[idx], ST.tf === "day");
      updateHuds(idx);
      checkHover(param.point.x, param.point.y);
    });

    mainChart.timeScale().subscribeVisibleLogicalRangeChange(() => scheduleOverlay());

    TV.mainChart = mainChart;
    TV.candle = candle; TV.tsArea = tsArea; TV.tsVwap = tsVwap; TV.avwapLine = avwapLine; TV.volBg = volBg;

    if (window.LongMaiReplay) {
      TV.replayHook = window.LongMaiReplay.attachDailyChartReplay({
        containerEl: mWrap,
        mountEl: mMount,
        getChart: () => TV.mainChart,
        getContext: () => ({
          market: "us", cutoff: replayCutoff(),
          isDaily: ST.tf === "day",
          sym: ST.ticker,
          code: ST.ticker,
          name: ST.name,
          dailyBars: ST.tvBars,
          lastDate: ST.tvBars[ST.tvBars.length - 1]
        })
      });
    }

    const US_MAIN_DEFS = [
      { id: "ma", name: "MA 均线系统", desc: "短线 5/10/20/60 或机构 EMA20/SMA50/SMA200" },
      { id: "chipBar", name: "🎯 日K筹码信息条", tag: "推荐", desc: "无遮挡展示获利盘%/均本/主峰/90%集中度/套牢盘（随光标动态更新）" },
      { id: "avwap", name: "锚定 AVWAP 机构成本线", desc: "从最近大低点/中枢锚定的成交量加权成本" },
      { id: "fractals", name: "缠论 · 顶底分型", desc: "区分极值 K 线和右侧确认 K 线" },
      { id: "strokes", name: "缠论 · 笔", desc: "顶底分型连线，刻画最小波段结构" },
      { id: "segments", name: "缠论 · 线段", desc: "高一级趋势特征序列线段" },
      { id: "hubs", name: "缠论 · 笔中枢 [ZD/ZG]", desc: "三笔重叠震荡区间与压力支撑线" },
      { id: "quasiHubs", name: "缠论 · 类中枢", desc: "强势趋势中的微型中继平台" },
      { id: "segHubs", name: "缠论 · 大中枢 (线段中枢)", desc: "更大级别趋势中枢箱体" },
      { id: "signals", name: "缠论 · 一二三类买卖点", desc: "自动识别一买/二买/三买及对应卖点" },
      { id: "trends", name: "趋势线", desc: "关键高点/低点自动连接趋势线" },
      { id: "futurePaths", name: "完全分类推演路径 (A/B/C)", desc: "右侧三路径推演（嫌遮挡可随时取消）" },
      { id: "gaps", name: "未补跳空缺口", desc: "标注上方压力缺口与下方支撑缺口" },
      { id: "timingSigs", name: "美股择时买/卖信号", desc: "放量破20日高 / MACD顶背离 / 超跌翻红" },
      { id: "boll", name: "BOLL 布林带", desc: "20周期上中下轨波动通道" },
      { id: "supertrend", name: "SuperTrend 超级趋势", desc: "ATR 动态跟踪止损趋势线" },
      { id: "chip", name: "画布筹码分布柱", tag: "默认关", desc: "在K线右侧叠加筹码柱状图（默认关闭保持洁净）" }
    ];

    if (window.LongMaiSubPanes) {
      TV.subMgr = window.LongMaiSubPanes.createManager({
        storageKey: "longmai_us_subpanes_v27",
        stageEl: stage,
        mainWrapEl: mWrap,
        mainMountEl: mMount,
        subStackEl: subStack,
        mainChart,
        defaultPanes: ["vol", "macd"],
        allowedPanes: ["vol", "macd", "obv", "risk", "rs", "osc", "atr_bbw", "kdj", "rsi"],
        minBarSpacing: 0.06,
        getPalette,
        getColors: () => ({ up: upCol(), dn: dnCol(), greenUp: ST.greenUp, lightCanvas: ST.lightCanvas }),
        getMainLayers: () => US_MAIN_DEFS.map((d) => ({ ...d, on: !!ST.layers[d.id] })),
        onToggleMainLayer: (id) => {
          ST.layers[id] = !ST.layers[id];
          savePrefs();
          if (id === "ma" || id === "boll" || id === "avwap") syncMaLines();
          if (id === "hubs") applyMainPriceLines();
          if (id === "chipBar" || id === "ma" || id === "avwap") updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
          syncHeaderUI();
          scheduleOverlay();
        },
        onMainPreset: (preset) => {
          if (preset === "clean") {
            Object.assign(ST.layers, { ma: true, chipBar: true, avwap: false, fractals: false, strokes: false, segments: false, hubs: false, quasiHubs: false, segHubs: false, signals: false, trends: false, futurePaths: false, gaps: false, timingSigs: false, boll: false, supertrend: false, chip: false });
          } else if (preset === "chan") {
            Object.assign(ST.layers, { ma: true, chipBar: true, avwap: true, fractals: true, strokes: true, segments: false, hubs: true, quasiHubs: false, segHubs: false, signals: true, trends: false, futurePaths: false, gaps: false, timingSigs: false, boll: false, supertrend: false, chip: false });
          } else if (preset === "full") {
            Object.assign(ST.layers, { ma: true, chipBar: true, avwap: true, fractals: true, strokes: true, segments: true, hubs: true, quasiHubs: true, segHubs: false, signals: true, trends: true, futurePaths: true, gaps: true, timingSigs: true, boll: false, supertrend: false, chip: false });
          }
          savePrefs();
          syncMaLines();
          syncHeaderUI();
          updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
          scheduleOverlay();
        },
        onMainResize: () => scheduleOverlay(),
        onCrossIdx: (idx) => {
          const bars = ST.tvBars;
          if (!bars.length) return;
          if (idx < 0) {
            ST.hoverIdx = -1;
            try { mainChart.clearCrosshairPosition(); } catch {}
            updateHuds(bars.length - 1);
            hideHoverCard();
          } else {
            ST.hoverIdx = idx;
            const b = bars[idx];
            try { mainChart.setCrosshairPosition(b.c, b._tvTime, getActivePriceSeries()); } catch {}
            updateHuds(idx);
            hideHoverCard();
          }
        },
        onPanesChanged: (panes) => {
          const hasVol = panes.includes("vol");
          TV.volBg?.applyOptions({ visible: !isIntraday() && !hasVol });
          syncHeaderUI();
        }
      });
    }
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

  function clearMainPriceLines() {
    TV.priceLines.forEach((pl) => {
      try { TV.candle?.removePriceLine(pl); } catch {}
      try { TV.tsArea?.removePriceLine(pl); } catch {}
    });
    TV.priceLines = [];
  }

  function priceForSession(q, fallback = 0) {
    if (q?.extPx > 0) {
      const now = getUsSessionInfo();
      if (q.extTag === now.code && String(q.extTime || "").startsWith(now.et.ymd)) return q.extPx;
    }
    return q?.px || fallback;
  }

  function getCostRefPx() {
    return priceForSession(marketQuote(ST.ticker.toUpperCase()), ST.tvBars.at(-1)?.c);
  }

  function getActivePriceSeries() {
    return (isIntraday() && !useTsCandles()) ? TV.tsArea : TV.candle;
  }

  function applyMainPriceLines() {
    clearMainPriceLines();
    const lwc = LWC();
    if (!lwc || !ST.tvBars.length) return;
    const curPx = getCostRefPx();
    const activeSeries = getActivePriceSeries();
    if (!activeSeries) return;

    if (isIntraday()) {
      const pc = ST.tsMeta?.prevClose;
      if (pc > 0) {
        TV.priceLines.push(activeSeries.createPriceLine({
          price: pc, color: "#94A3B8", lineWidth: 1, lineStyle: lwc.LineStyle.Dotted,
          axisLabelVisible: true, title: "昨收"
        }));
      }
      if (ST.tf === "ts_night" && ST.tsMeta?.nightSummary) {
        const ns = ST.tsMeta.nightSummary;
        if (ns.high > 0) TV.priceLines.push(activeSeries.createPriceLine({ price: ns.high, color: "#F59E0B", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: "夜盘高" }));
        if (ns.low > 0) TV.priceLines.push(activeSeries.createPriceLine({ price: ns.low, color: "#38BDF8", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: true, title: "夜盘低" }));
        if (ns.vwap > 0) TV.priceLines.push(activeSeries.createPriceLine({ price: ns.vwap, color: "#A855F7", lineWidth: 1.2, lineStyle: lwc.LineStyle.Solid, axisLabelVisible: true, title: "夜盘均价" }));
      }
    }

    const showChan = !isIntraday() || !ST.intradayClean;
    const hub = ST.chanRes?.diag?.lastHub;
    if (showChan && hub && ST.layers.hubs) {
      const zone = ST.lightCanvas ? "#95672d" : "#dfbd83";
      for (const [price, title] of [[hub.zg,"ZG 上沿"],[hub.zd,"ZD 下沿"]]) {
        TV.priceLines.push(activeSeries.createPriceLine({
          price:+price.toFixed(2), color:zone, lineWidth:1, lineStyle:lwc.LineStyle.Dashed, axisLabelVisible:true, title
        }));
      }
    }

    // Universal Position Cost-Basis Line (works in BOTH Intraday 分时 & K-line!)
    const costObj = !ST.isIdx && !replayCutoff() ? TVC()?.CostStore?.get?.("US", ST.ticker) : null;
    if (costObj) {
      const cl = TVC().CostStore.applyPriceLine(activeSeries, lwc, curPx, costObj, "$", ST.greenUp);
      if (cl) TV.priceLines.push(cl);
    }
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
    TV.subMgr?.applyTheme(pal);
    TV.candle?.applyOptions({ upColor: upCol(), downColor: dnCol(), wickUpColor: upCol(), wickDownColor: dnCol() });
    if (isIntraday() && ST.tvBars.length) {
      const lastC = ST.tvBars[ST.tvBars.length - 1].c;
      const pc = ST.tsMeta?.prevClose || ST.tvBars[0].c;
      const col = lastC >= pc ? upCol() : dnCol();
      TV.tsArea?.applyOptions({ lineColor: col, topColor: `${col}33`, bottomColor: `${col}04` });
    }
    applyMainPriceLines();
    DUAL.chart?.applyOptions(opts);
    DUAL.candle?.applyOptions({ upColor: upCol(), downColor: dnCol(), wickUpColor: upCol(), wickDownColor: dnCol() });
    scheduleOverlay();
  }

  function syncMaLines() {
    applyMaSeries();
    const on = !isIntraday() || !ST.intradayClean;
    [TV.bollU,TV.bollM,TV.bollL].forEach(s => s?.applyOptions({visible:on && !!ST.layers.boll}));
    TV.avwapLine?.applyOptions({visible:on && !!ST.layers.avwap});
    applyMainPriceLines();
  }

  function applyMaSeries() {
    const bars = ST.tvBars, R = ST.chanRes;
    if (!TV.maLines.ma1) return;
    const clearAllMa = () => Object.values(TV.maLines).forEach((s) => { s.setData([]); s.applyOptions({ visible: false }); });
    if (!bars.length || bars.length < 5) { clearAllMa(); return; }
    const show = (!isIntraday() || !ST.intradayClean) && !!ST.layers.ma;
    if (ST.maPreset === "inst" && ST.instMa) {
      TV.maLines.ma1.applyOptions({ color: "#38BDF8", visible: show }); // EMA20
      TV.maLines.ma2.applyOptions({ color: "#F59E0B", visible: show }); // SMA50
      TV.maLines.ma3.applyOptions({ color: "#EF4444", visible: show }); // SMA200
      TV.maLines.ma4.setData([]);
      TV.maLines.ma4.applyOptions({ visible: false });
      pushLine(TV.maLines.ma1, bars, ST.instMa.ema20);
      pushLine(TV.maLines.ma2, bars, ST.instMa.sma50);
      pushLine(TV.maLines.ma3, bars, ST.instMa.sma200);
    } else if (sampled()) {
      const closes = bars.map(b => b.c);
      [5,10,20,60].forEach((period,i) => {
        const ser = TV.maLines["ma" + (i+1)];
        ser.applyOptions({visible:show, color:["#F59E0B","#38BDF8","#A855F7","#EC4899"][i]});
        pushLine(ser, bars, calcSma(closes,period));
      });
    } else if (R?.ind) {
      TV.maLines.ma1.applyOptions({ color: "#F59E0B", visible: show });
      TV.maLines.ma2.applyOptions({ color: "#38BDF8", visible: show });
      TV.maLines.ma3.applyOptions({ color: "#A855F7", visible: show });
      TV.maLines.ma4.applyOptions({ color: "#EC4899", visible: show });
      pushLine(TV.maLines.ma1, bars, R.ind.ma5);
      pushLine(TV.maLines.ma2, bars, R.ind.ma10);
      pushLine(TV.maLines.ma3, bars, R.ind.ma20);
      pushLine(TV.maLines.ma4, bars, R.ind.ma60);
    } else {
      clearAllMa();
    }
  }

  function getIntradayDefaultRange() {
    const total = ST.tvBars.length;
    if (!total) return { from: -2, to: 40 };
    if (ST.tf === "ts_5d") return { from: -3, to: total + Math.max(12, Math.round(total * 0.03)) };
    const fs = Math.max(0, ST.tsMeta?.focusStart || 0);
    const visibleCnt = Math.max(12, total - fs);
    return { from: Math.max(-1, fs - 1), to: total + Math.max(4, Math.round(visibleCnt * 0.04)) };
  }

  function getKlineDefaultRange(total) {
    if (!total) return { from: -1, to: 40 };
    const isMob = window.innerWidth <= 768;
    const cap = isMob ? 52 : (ST.tf === "week" ? 110 : 125);
    if (total <= cap) {
      // Short-history / recent IPO stocks (e.g. SKHY 104K): stretch edge-to-edge cleanly!
      return { from: -1, to: total + Math.max(6, Math.round(total * 0.12)) };
    }
    return { from: Math.max(-0.5, total - cap), to: total + (isMob ? 6 : 22) };
  }

  // --- Main Render Dispatcher (Intraday 分时 / 5日 Mode with Full 108-Lesson Chan + Technical Indicators!) ---
  function clearPlot() {
    clearMainPriceLines();
    [TV.candle, TV.volBg, TV.tsArea, TV.tsVwap, TV.avwapLine, TV.bollU, TV.bollL, TV.bollM,
      ...Object.values(TV.maLines), DUAL.candle, DUAL.ma5, DUAL.ma10].forEach(s => s?.setData([]));
    TV.subMgr?.setData({bars:[],chanRes:null,tmRes:null,rsData:null});
    const hud = document.getElementById("usMainHud");
    if (hud) hud.textContent = "";
    const chips = document.getElementById("usChipBar");
    if (chips) chips.hidden = true;
    const cv = document.getElementById("usMainOverlay");
    if (cv) cv.getContext("2d").clearRect(0,0,cv.width,cv.height);
    TV.replayHook?.updateHoveredDate(null, false);
  }

  function renderIntradayView(bars, meta, keepView = false) {
    if (!bars.length) clearPlot();
    ST.tvBars = bars;
    ST.tsMeta = meta;
    ST.rsData = null;
    ST.chanRes = (!meta.sampled && bars.length >= 20 && CE())
      ? CE().analyze(bars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf: ST.tf })
      : null;
    ST.tmRes = !meta.sampled && bars.length >= 25 ? (TE()?.analyze(bars, { isMin: true, isUS: true }) || null) : null;

    const closes = bars.map((b) => b.c);
    ST.instMa = bars.length >= 20 ? { ema20: calcEma(closes, 20), sma50: calcSma(closes, 50), sma200: calcSma(closes, 200) } : null;
    ST.avwapArr = ST.chanRes ? calcAnchoredVwap(bars, ST.chanRes) : null;

    initCharts();
    if (TV.mainChart && TV.tsArea && TV.candle && bars.length) {
      clearMainPriceLines();
      const useCandle = useTsCandles();
      const showInd = !ST.intradayClean;
      const lastC = bars[bars.length - 1].c;
      const pc = meta?.prevClose || bars[0].c;
      const col = lastC >= pc ? upCol() : dnCol();

      // CRITICAL: Clear inactive price series so TradingView timescale never mixes timestamps!
      TV.volBg.setData([]);
      TV.volBg.applyOptions({ visible: false });

      if (useCandle) {
        TV.tsArea.setData([]);
        TV.tsArea.applyOptions({ visible: false });
        TV.candle.applyOptions({ visible: true });
        TV.candle.setData(bars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      } else {
        TV.candle.setData([]);
        TV.candle.applyOptions({ visible: false });
        TV.tsArea.applyOptions({ visible: true, lineColor: col, topColor: `${col}35`, bottomColor: `${col}05` });
        TV.tsArea.setData(bars.map((b) => ({ time: b._tvTime, value: b.c })));
      }

      TV.tsVwap.applyOptions({ visible: true });
      pushLine(TV.tsVwap, bars, meta?.vwapArr || []);

      // Technical Overlays (MA / Institutional 20-50-200 / BOLL / Anchored VWAP)
      applyMaSeries();

      if (ST.avwapArr?.arr?.length) {
        pushLine(TV.avwapLine, bars, ST.avwapArr.arr);
        TV.avwapLine.applyOptions({ visible: showInd && !!ST.layers.avwap });
      } else {
        TV.avwapLine.setData([]);
        TV.avwapLine.applyOptions({ visible: false });
      }

      const ind = ST.chanRes?.ind;
      if (ind?.boll) {
        pushLine(TV.bollU, bars, ind.boll.upper);
        pushLine(TV.bollM, bars, ind.boll.mid);
        pushLine(TV.bollL, bars, ind.boll.lower);
        [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.applyOptions({ visible: showInd && !!ST.layers.boll }));
      } else {
        [TV.bollU, TV.bollM, TV.bollL].forEach((s) => { s.setData([]); s.applyOptions({ visible: false }); });
      }

      applyMainPriceLines();

      // Feed ALL active dynamic sub-panes cleanly (100% isolated per indicator, ZERO stale series!)
      TV.subMgr?.setData({
        bars, chanRes: ST.chanRes, tmRes: ST.tmRes, rsData: null,
        isMin: true, isIntraday: true, sampled: meta.sampled, prevClose: pc
      }, keepView);

      if (!keepView) {
        try {
          if (bars.length < 10) {
            TV.mainChart.timeScale().fitContent();
          } else {
            const rng = getIntradayDefaultRange();
            TV.mainChart.timeScale().setVisibleLogicalRange(rng);
            TV.subMgr?.syncRange(rng);
          }
        } catch {}
        TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
        TV.subMgr?.resetPriceScales();
      }
    }
    syncHeaderUI();
    updateHuds(Math.max(0, bars.length - 1));
    renderDock();
    scheduleOverlay();
  }

  async function runAnalysis(rawBars, keepView = false) {
    if (!rawBars?.length || !CE()) {
      ST.tvBars = []; ST.chanRes = null; ST.tmRes = null; ST.minProxyLabel = ""; ST.tsMeta = null;
      clearPlot(); syncHeaderUI(); renderDock(); return;
    }
    const isMin = ST.tf.startsWith("m");
    ST.minProxyLabel = (isMin && rawBars._proxyEtf) ? rawBars._proxyEtf : "";
    const tvBars = normalized(rawBars,ST.tf);
    ST.tvBars = tvBars;
    ST.tsMeta = null;
    ST.rsData = null;
    ST.chanRes = CE().analyze(tvBars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf: ST.tf });
    TV.study?.status(ST.chanRes);
    ST.tmRes = TE()?.analyze(tvBars, { isMin, isUS: true }) || null;

    const closes = tvBars.map((b) => b.c);
    ST.instMa = { ema20: calcEma(closes, 20), sma50: calcSma(closes, 50), sma200: calcSma(closes, 200) };
    ST.avwapArr = calcAnchoredVwap(tvBars, ST.chanRes);

    initCharts();
    if (TV.mainChart && TV.candle && ST.chanRes) {
      clearMainPriceLines();

      // CRITICAL: Clear intraday series data so K-line timescale never mixes with intraday timestamps!
      TV.tsArea.setData([]);
      TV.tsVwap.setData([]);
      TV.tsArea.applyOptions({ visible: false });
      TV.tsVwap.applyOptions({ visible: false });
      TV.candle.applyOptions({ visible: true });
      const hasVolPane = TV.subMgr ? TV.subMgr.getPanes().includes("vol") : true;
      TV.volBg.applyOptions({ visible: !hasVolPane });
      TV.avwapLine.applyOptions({ visible: !!ST.layers.avwap });

      TV.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      const volBars = tvBars.map((b) => ({
        time: b._tvTime, value: b.v || 0,
        color: b.c >= b.o ? (ST.greenUp ? "rgba(16,185,129,0.30)" : "rgba(242,54,69,0.30)") : (ST.greenUp ? "rgba(242,54,69,0.30)" : "rgba(8,153,129,0.30)")
      }));
      TV.volBg.setData(volBars);

      applyMaSeries();
      pushLine(TV.avwapLine, tvBars, ST.avwapArr?.arr || []);

      const ind = ST.chanRes.ind;
      if (ind.boll) {
        pushLine(TV.bollU, tvBars, ind.boll.upper);
        pushLine(TV.bollM, tvBars, ind.boll.mid);
        pushLine(TV.bollL, tvBars, ind.boll.lower);
      } else {
        [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.setData([]));
      }
      [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.applyOptions({ visible: !!ST.layers.boll }));

      applyMainPriceLines();

      // Feed ALL active dynamic sub-panes cleanly (ZERO hidden stale series!)
      TV.subMgr?.setData({
        bars: tvBars, chanRes: ST.chanRes, tmRes: ST.tmRes, rsData: null,
        isMin, isIntraday: false, prevClose: tvBars[0]?.c || 0
      }, keepView);

      if (!keepView) {
        const rng = getKlineDefaultRange(tvBars.length);
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.subMgr?.syncRange(rng);
        TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
        TV.subMgr?.resetPriceScales();
      }
      TV.replayHook?.updateHoveredDate(tvBars[tvBars.length - 1], ST.tf === "day");
    }

    syncHeaderUI();
    updateHuds(tvBars.length - 1);
    renderDock();
    scheduleOverlay();
    if (ST.dualScreen) refreshDualPane();

    // Hydrate RS vs QQQ asynchronously if needed
    const curTk = ST.ticker, curTf = ST.tf;
    computeRsVsQqq(tvBars, curTf).then((rsObj) => {
      if (ST.tvBars === tvBars && ST.ticker === curTk && ST.tf === curTf && !isIntraday()) {
        ST.rsData = rsObj;
        TV.subMgr?.updateRsData(rsObj);
      }
    });
  }

  // --- Overlay Canvas (Futu Extended-Hours Session Shading in 分时 Mode OR Full 108-Lesson Chan in K-Line Mode) ---
  function scheduleOverlay() {
    if (_ovRaf) return;
    _ovRaf = requestAnimationFrame(() => { _ovRaf = 0; drawOverlay(); });
  }

  function drawIntradayOverlay(ctx, W, H, plotW, bars, ts, vr) {
    const start = Math.max(0, Math.floor(vr.from) - 1);
    const end = Math.min(bars.length - 1, Math.ceil(vr.to) + 1);
    const xOf = (idx) => ts.logicalToCoordinate(idx);

    // Paint Futu-style soft background bands for Extended Hours (night / pre / post)
    const segs = [];
    for (let i = start; i <= end; i++) {
      const s = bars[i].session || "reg";
      const prev = segs[segs.length - 1];
      if (prev && prev.s === s && bars[prev.from].etDate === bars[i].etDate) prev.to = i;
      else segs.push({ s, from: i, to: i });
    }
    const labels = { night: "夜盘", pre: "盘前", reg: "盘中", post: "盘后" };
    let lastSessLblRight = 46, lastDateRight = 30;
    for (const seg of segs) {
      const x1 = xOf(seg.from), x2 = xOf(seg.to);
      if (x1 == null || x2 == null) continue;
      const rx = Math.max(0, x1 - 2), rw = Math.max(6, (x2 - x1) + 4);
      if (seg.s !== "reg") {
        ctx.fillStyle = ST.lightCanvas
          ? (seg.s === "night" ? "rgba(99, 102, 241, 0.08)" : "rgba(100, 116, 139, 0.085)")
          : (seg.s === "night" ? "rgba(124, 58, 237, 0.13)" : "rgba(148, 163, 184, 0.09)");
        ctx.fillRect(rx, 0, Math.min(plotW - rx, rw), H);
      }
      // Subtle vertical boundary line (bolder with date label when trading day changes!) & Futu session tag
      if (seg.from > start) {
        const dayChanged = bars[seg.from]?.etDate && bars[seg.from - 1]?.etDate && bars[seg.from].etDate !== bars[seg.from - 1].etDate;
        ctx.strokeStyle = dayChanged
          ? (ST.lightCanvas ? "rgba(79,70,229,0.34)" : "rgba(129,140,248,0.34)")
          : (ST.lightCanvas ? "rgba(100,116,139,0.22)" : "rgba(148,163,184,0.2)");
        ctx.lineWidth = dayChanged ? 1.2 : 1;
        ctx.setLineDash(dayChanged ? [4, 3] : [3, 3]);
        ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx, H); ctx.stroke();
        ctx.setLineDash([]);
        if (dayChanged && rx > lastDateRight + 6 && rx < plotW - 44) {
          ctx.font = "800 9.2px 'JetBrains Mono', Inter, sans-serif";
          ctx.fillStyle = ST.lightCanvas ? "rgba(79,70,229,0.78)" : "rgba(165,180,252,0.82)";
          ctx.textAlign = "left";
          const date = bars[seg.from].etDate.slice(5);
          ctx.fillText(date, rx + 4, 46);
          lastDateRight = rx + 4 + ctx.measureText(date).width;
        }
      }
      if (rw >= 46) {
        ctx.font = "700 9.6px Inter, sans-serif";
        const lbl = labels[seg.s] || "";
        const lw = ctx.measureText(lbl).width;
        const lx = Math.max(rx + 6, lastSessLblRight + 8);
        if (lx + lw < Math.min(plotW - 10, rx + rw - 4)) {
          ctx.fillStyle = ST.lightCanvas ? "rgba(71,85,105,0.75)" : "rgba(148,163,184,0.78)";
          ctx.textAlign = "left";
          ctx.fillText(lbl, lx, H - 10);
          lastSessLblRight = lx + lw;
        }
      }
    }

    // 24h Overnight summary pill on top-right when viewing 夜盘
    if (ST.tf === "ts_night" && ST.tsMeta?.nightSummary) {
      const ns = ST.tsMeta.nightSummary;
      const vwapPart = ns.vwap > 0 ? ` · 均价$${fmtPx(ns.vwap)}` : "";
      const txt = `夜盘 $${fmtPx(ns.px)} (${pctText(ns.pct)}) · 高$${fmtPx(ns.high)} 低$${fmtPx(ns.low)}${vwapPart} · 量${fmtVol(ns.vol)}`;
      ctx.font = "800 10.2px 'JetBrains Mono', Inter, sans-serif";
      const tw = ctx.measureText(txt).width + 18;
      if (tw > plotW - 18) return;
      const bx = Math.max(8, plotW - tw - 10), by = 8;
      const roundRect = TVC()?.roundRect || ((c, x, y, w, h) => c.rect(x, y, w, h));
      ctx.fillStyle = ST.lightCanvas ? "rgba(109,40,217,0.12)" : "rgba(124,58,237,0.24)";
      ctx.strokeStyle = "rgba(167,139,250,0.6)"; ctx.lineWidth = 1;
      roundRect(ctx, bx, by, tw, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ST.lightCanvas ? "#5B21B6" : "#EDE9FE";
      ctx.textAlign = "left";
      ctx.fillText(txt, bx + 9, by + 14.5);
    }
  }

  function drawOverlay() {
    const cv = document.getElementById("usMainOverlay");
    const wrap = document.getElementById("usMainWrap");
    if (!cv || !wrap || !TV.mainChart || !ST.tvBars.length) return;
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
    const plotW = Math.max(100, W - (TV.mainChart.priceScale("right").width() || 68));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, plotW, H); ctx.clip();

    if (isIntraday()) {
      drawIntradayOverlay(ctx, W, H, plotW, ST.tvBars, ts, vr);
      if (ST.intradayClean) {
        ctx.restore();
        return;
      }
    }

    const activeSeries = getActivePriceSeries();
    if (!activeSeries || !ST.chanRes) { ctx.restore(); return; }
    const bars = ST.tvBars, R = ST.chanRes, TR = ST.tmRes;
    const simple = document.getElementById("usShell")?.classList.contains("simple-mode");
    const L = simple ? { signals: ST.layers.signals } : ST.layers;
    const compact = window.LongMaiChartLayout.compact("usShell");
    const penColor = ST.lightCanvas ? "#426b97" : "#7da7cf";
    const segmentColor = ST.lightCanvas ? "#725e96" : "#bbb0da";
    const zoneColor = ST.lightCanvas ? "#95672d" : "#dfbd83";
    const start = Math.max(0, Math.floor(vr.from) - 2);
    const end = Math.min(bars.length - 1, Math.ceil(vr.to) + 2);
    const wideView = (end - start) > 320;
    const xOf = (idx) => ts.logicalToCoordinate(idx);
    const yOf = (p) => activeSeries.priceToCoordinate(p);
    const roundRect = TVC()?.roundRect || ((c, x, y, w, h) => c.rect(x, y, w, h));

    // 1. Unfilled Gaps
    if (L.gaps && R.ind?.gaps?.length && !wideView) {
      const gaps = R.ind.gaps.filter(g => g.idx <= end);
      for (const g of compact ? gaps.slice(-1) : gaps) {
        const x1 = xOf(g.idx), y1 = yOf(g.top), y2 = yOf(g.bot);
        if (x1 == null || y1 == null || y2 == null) continue;
        const rx = Math.max(4, x1 - 4), ry = Math.min(y1, y2), rh = Math.max(3, Math.abs(y2 - y1));
        ctx.fillStyle = g.dir === 1 ? "rgba(242,54,69,0.10)" : "rgba(16,185,129,0.10)";
        ctx.fillRect(rx, ry, plotW - rx, rh);
        if (rh >= 15 && !compact && plotW-rx > 120) {
          ctx.font = "600 10px Inter, sans-serif";
          ctx.fillStyle = g.dir === 1 ? upCol() : dnCol();
          ctx.textAlign = "left";
          ctx.fillText("缺口 " + fmtPx(g.bot) + "–" + fmtPx(g.top), rx + 4, ry+11);
        }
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

    // 3. 3-Tier Chan ZhongShu Boxes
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
        ctx.fillStyle = zoneColor + (ST.lightCanvas ? "16" : "1a");
        ctx.strokeStyle = zoneColor;
        ctx.lineWidth = h.upgraded ? 1.6 : 1;
        ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh);
        if (!compact && !wideView && ry > 18) {
          const label = "中枢 " + h.id + " · " + h.strokeCount + " 笔";
          ctx.font = "600 11px Inter, sans-serif";
          ctx.fillStyle = zoneColor;
          ctx.textAlign = "left";
          const left = Math.max(4, rx + 4);
          if (left + ctx.measureText(label).width < Math.min(rx+rw, plotW)-3) {
            ctx.fillText(label, left, ry - 5);
          }
        }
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
        ST.hitTargets.push({x:rx, y:ry, w:rw, h:rh, title:"类中枢 " + q.span + "K",
          lesson:"区间", body:fmtPx(q.zd) + " – " + fmtPx(q.zg)});
      }
    }

    // The triangle marks the pivot; the tooltip distinguishes its proof bar.
    if (L.fractals && !wideView) {
      for (const fx of R.fractals) {
        if (fx.rawIdx < start || fx.rawIdx > end) continue;
        if (TV.study?.active() && fx === R.fractals.at(-1)) continue;
        const x = xOf(fx.rawIdx), cy = yOf(fx.price);
        if (!Number.isFinite(x) || !Number.isFinite(cy)) continue;
        const side = fx.type === "top" ? -1 : 1, y = cy + side * 5;
        ctx.fillStyle = side < 0 ? dnCol() : upCol();
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3.5,y+side*5);ctx.lineTo(x+3.5,y+side*5);ctx.fill();
        const at = R.merged[fx.mIdx+1]?.rawStart ?? fx.confirmRaw;
        const bar = bars[at];
        if (bar) ST.hitTargets.push({x:x-6,y:y-6,w:12,h:12,
          title:(side < 0 ? "顶分型 " : "底分型 ") + fmtPx(fx.price),
          lesson:"第 62 课 · 含包含关系处理",
          body:"右侧 K 线 " + bar.t + " · 收 " + fmtPx(bar.c)});
      }
    }

    // 4. Strokes & Segments & Trendlines
    if (L.strokes) {
      ctx.lineWidth = 1.85;
      for (const s of (R.strokes || [])) {
        if (s.endRaw < start - 1 || s.startRaw > end + 1) continue;
        const x1 = xOf(s.startRaw), y1 = yOf(s.startPrice), x2 = xOf(s.endRaw), y2 = yOf(s.endPrice);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.strokeStyle = penColor;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      if (R.pendingStroke) {
        const ps = R.pendingStroke;
        const x1 = xOf(ps.startRaw), y1 = yOf(ps.startPrice), x2 = xOf(ps.endRaw), y2 = yOf(ps.endPrice);
        if ([x1, y1, x2, y2].every((v) => v != null)) {
          ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = penColor;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
        }
      }
    }
    if (L.segments) {
      for (const seg of (R.segments || [])) {
        if (seg.endRaw < start - 1 || seg.startRaw > end + 1) continue;
        const x1 = xOf(seg.startRaw), y1 = yOf(seg.startPrice), x2 = xOf(seg.endRaw), y2 = yOf(seg.endPrice);
        if ([x1, y1, x2, y2].some((v) => v == null)) continue;
        ctx.save(); ctx.lineWidth = 2.7; ctx.strokeStyle = segmentColor;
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

    // 5. Anti-Overlap Chan + US Timing Signals
    const placed = [];
    if (TV.study?.active() && R.fractals?.length) {
      const f = R.fractals.at(-1);
      const known = R.merged[f.mIdx + 1]?.rawStart ?? f.confirmRaw;
      for (const [i,price] of [[f.rawIdx,f.price],[known,bars[known]?.c]]) {
        const x = xOf(i), y = yOf(price);
        if (Number.isFinite(x) && Number.isFinite(y)) placed.push({x:x-17,y:y-32,w:34,h:64});
      }
    }
    const overlaps = (x, y, w, h) => placed.some((b) => x < b.x + b.w + 4 && x + w + 4 > b.x && y < b.y + b.h + 3 && y + h + 3 > b.y);
    const drawBadge = (x, y, text, col, isBuy, title, lesson, body) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > plotW || y < 0 || y > H) return;
      ctx.font = "650 10.5px Inter, sans-serif"; ctx.textAlign = "center";
      const pw = Math.max(30, ctx.measureText(text).width + 11), ph = 17;
      const bx = Math.max(4, Math.min(plotW - pw - 4, x - pw / 2));
      let by = isBuy ? y + 12 : y - ph - 12;
      if (by < 3 || by + ph > H - 3) return;
      const step = isBuy ? (ph + 3) : -(ph + 3);
      for (let t = 0; t < 3; t++) {
        if (!overlaps(bx, by, pw, ph)) break;
        const ny = by + step;
        if (ny >= 3 && ny <= H - ph - 3) by = ny; else return;
      }
      if (overlaps(bx, by, pw, ph)) return;
      placed.push({ x: bx, y: by, w: pw, h: ph });
      ctx.strokeStyle = col; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, isBuy ? y + 3 : y - 3); ctx.lineTo(bx + pw / 2, isBuy ? by : by + ph); ctx.stroke();
      ctx.fillStyle = ST.lightCanvas ? "#ffffff" : "#151b24";
      roundRect(ctx, bx, by, pw, ph, 4); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = col; ctx.fillText(text, bx + pw / 2, by + 12);

      ST.hitTargets.push({ x: bx, y: by, w: pw, h: ph, title, lesson, body });
    };

    if (L.signals) {
      const sCol = side => side === "buy" ? (ST.lightCanvas ? "#087964" : "#60d8b7")
        : (ST.lightCanvas ? "#b72743" : "#ff8995");
      const visSpan = end - start;
      const ultraWide = visSpan > 1100;
      const minXGap = ultraWide ? 62 : (wideView ? 45 : 28);
      const visSigs = (R.signals || []).filter((sig) => {
        if (sig.rawIdx < start || sig.rawIdx > end) return false;
        if (wideView && sig.code !== "1B" && sig.code !== "1S" && sig.code !== "3B" && sig.code !== "3S") return false;
        return true;
      });
      // Render from newest to oldest when zoomed wide so the most actionable recent signals always win!
      const ordered = visSigs.reverse();
      const usedX = { buy: [], sell: [] };
      let drawn = 0;
      const maxBadges = compact ? 2 : Math.max(3, Math.floor(plotW / 84));
      for (const sig of ordered) {
        if (drawn >= maxBadges) break;
        const x = xOf(sig.rawIdx), y = yOf(sig.price);
        if (x == null || y == null || x < 0 || x > plotW) continue;
        if (minXGap > 0) {
          const lane = sig.side === "buy" ? usedX.buy : usedX.sell;
          if (lane.some((ux) => Math.abs(ux - x) < minXGap)) continue;
          lane.push(x);
        }
        const count = placed.length;
        drawBadge(x, y, sig.label, sCol(sig.side), sig.side === "buy", `${sig.label} · ${fmtPx(sig.price)}`, sig.lesson || "缠论买卖点", sig.detail);
        if (placed.length > count) drawn++;
      }
    }

    if (L.timingSigs && TR?.signals?.length && !wideView) {
      for (const ts2 of [...TR.signals].reverse()) {
        if (placed.length >= (compact ? 3 : Math.max(4, Math.floor(plotW/72)))) break;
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

    TV.study?.mark(ctx, xOf, yOf, plotW, H);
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
    const vHud = document.getElementById("usVolHud");
    const sHud = document.getElementById("usSubHud");
    if (!bars.length) return;
    const i = Math.max(0, Math.min(bars.length - 1, idx));
    const b = bars[i], prev = i > 0 ? bars[i - 1] : b;

    if (isIntraday()) {
      const pc = "prevClose" in b ? b.prevClose : ST.tsMeta?.prevClose;
      const pct = pc > 0 ? ((b.c - pc) / pc) * 100 : null;
      const col = pct >= 0 ? upCol() : dnCol();
      const tsLbl = ST.tf === "ts_5d" ? "5日分时" : ((TS_SESSIONS.find((x) => x.id === ST.tf) || {}).label + "分时");
      const vwap = ST.tsMeta?.vwapArr?.[i];
      const sessTag = b.session === "night" ? "夜盘" : b.session === "pre" ? "盘前" : b.session === "post" ? "盘后" : "盘中";
      const showChanHud = !ST.intradayClean && R?.diag?.counts;
      const c = showChanHud ? R.diag.counts : null;
      const maHud = (showChanHud && ST.layers.ma)
        ? (ST.maPreset === "inst" && ST.instMa
          ? `<span style="color:#38BDF8;">EMA20 ${fmtPx(ST.instMa.ema20[i])}</span> <span style="color:#F59E0B;">SMA50 ${fmtPx(ST.instMa.sma50[i])}</span>`
          : `<span style="color:#F59E0B;">MA5 ${fmtPx(R.ind?.ma5?.[i])}</span> <span style="color:#38BDF8;">MA10 ${fmtPx(R.ind?.ma10?.[i])}</span> <span style="color:#A855F7;">MA20 ${fmtPx(R.ind?.ma20?.[i])}</span>`)
        : "";
      if (hud) {
        hud.innerHTML = `
          <div class="tv-hud-r1">
            <span class="tv-hud-name">${esc(ST.name)}</span>
            <span class="tv-hud-code">${esc(ST.ticker)} · ${tsLbl} · ${sessTag}${sampled() ? " · 采样价" : useTsCandles() ? " · 1分K" : ""}</span>
            <span class="tv-hud-kv">价 <b style="color:${col};">$${fmtPx(b.c)} (${pctText(pct)})</b></span>
            <span class="tv-hud-kv" style="color:#F59E0B;">${sampled() ? "采样均价" : "VWAP"} <b>${vwap != null ? "$" + fmtPx(vwap) : "—"}</b></span>
            <span class="tv-hud-code">${esc(b.t)}</span>
          </div>
          <div class="tv-hud-r2">
            <span style="color:#94A3B8;">${esc(ST.tsMeta?.source || "")}</span>
            ${ST.tsMeta?.nightSummary ? `<span style="color:#C4B5FD;">| 夜盘 $${fmtPx(ST.tsMeta.nightSummary.px)} (${pctText(ST.tsMeta.nightSummary.pct)})</span>` : ""}
            ${c ? `<span style="color:#94A3B8;">| 笔 ${c.strokes} · 段 ${c.segments} · 中枢 ${c.hubs} · 买卖点 ${c.signals}</span>` : ""}
            ${maHud ? `<span>|</span> ${maHud}` : ""}
          </div>
        `;
      }
      if (vHud) vHud.innerHTML = `<span>分时成交量 <b>${fmtVol(b.v)}</b></span>${(ST.tmRes && !ST.intradayClean) ? `<span style="color:#F59E0B;">MV5</span><span style="color:#38BDF8;">MV20</span>` : ""}`;
    } else if (R) {
      const pct = prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0;
      const col = pct >= 0 ? upCol() : dnCol();
      const tfLbl = (TF_LIST.find((x) => x.id === ST.tf) || {}).label || ST.tf;
      const c = R.diag.counts;
      const maTxt = ST.maPreset === "inst" && ST.instMa
        ? `<span style="color:#38BDF8;">EMA20 ${fmtPx(ST.instMa.ema20[i])}</span> <span style="color:#F59E0B;">SMA50 ${fmtPx(ST.instMa.sma50[i])}</span> <span style="color:#EF4444;">SMA200 ${fmtPx(ST.instMa.sma200[i])}</span>`
        : `<span style="color:#F59E0B;">MA5 ${fmtPx(R.ind.ma5[i])}</span> <span style="color:#38BDF8;">MA10 ${fmtPx(R.ind.ma10[i])}</span> <span style="color:#A855F7;">MA20 ${fmtPx(R.ind.ma20[i])}</span>`;
      const avVal = ST.layers.avwap && ST.avwapArr?.arr?.[i] ? `<span style="color:#22D3EE;">AVWAP ${fmtPx(ST.avwapArr.arr[i])}</span>` : "";
      if (hud) {
        const proxyTag = ST.minProxyLabel ? `<span class="tv-proxy-pill" title="免配置新浪分钟线自动采用核心追踪ETF实时走势，接入夜盘网关后可直连原指数分钟线">${esc(ST.minProxyLabel)}追踪</span>` : "";
        hud.innerHTML = `
          <div class="tv-hud-r1">
            <span class="tv-hud-name">${esc(ST.name)}</span>
            <span class="tv-hud-code">${esc(ST.ticker)} · ${tfLbl} · ${bars.length}K</span>${proxyTag}
            <span class="tv-hud-kv">开 <b>${fmtPx(b.o)}</b></span>
            <span class="tv-hud-kv">高 <b>${fmtPx(b.h)}</b></span>
            <span class="tv-hud-kv">低 <b>${fmtPx(b.l)}</b></span>
            <span class="tv-hud-kv">收 <b style="color:${col};">${fmtPx(b.c)} (${pctText(pct)})</b></span>
            <span class="tv-hud-code">${esc(b.t)}</span>
          </div>
          <div class="tv-hud-r2">
            ${ST.layers.ma ? maTxt : ""} ${avVal}
            <span style="color:#94A3B8;">| 笔 ${c.strokes} · 段 ${c.segments} · 笔中枢 ${c.hubs}${c.quasiHubs ? `/类${c.quasiHubs}` : ""} · 买卖点 ${c.signals}</span>
          </div>
        `;
      }
      if (vHud) vHud.innerHTML = `<span>成交量 <b>${fmtVol(b.v)}</b></span><span style="color:#F59E0B;">MV5</span><span style="color:#38BDF8;">MV20</span>`;
    }

    // Sleek non-intrusive Daily K Quantitative Chip Info Bar (updates dynamically with cursor!)
    const chipBarEl = document.getElementById("usChipBar");
    if (chipBarEl) {
      const showChipBar = !isIntraday() && ST.tf === "day" && !!ST.layers.chipBar && bars.length >= 12 && window.LongMaiChanIndicators?.calcChips60;
      if (showChipBar) {
        const ch = window.LongMaiChanIndicators.calcChips60(bars, i);
        if (ch) {
          chipBarEl.innerHTML = window.LongMaiChanIndicators.renderChipBarHtml(ch, b.c, "$");
          chipBarEl.hidden = false;
        } else {
          chipBarEl.hidden = true;
        }
      } else {
        chipBarEl.hidden = true;
      }
    }

    if (sHud) {
      if (ST.subTab === "macd") {
        const m = R?.ind?.dif ? R.ind : calcMacd(bars.map((x) => x.c));
        sHud.innerHTML = `<span style="color:#F59E0B;">DIF ${(m.dif[i] || 0).toFixed(3)}</span> <span style="color:#38BDF8;">DEA ${(m.dea[i] || 0).toFixed(3)}</span>`;
      } else if (ST.subTab === "risk" && TR) {
        sHud.innerHTML = `<span style="color:#E879F9;">浮筹风险系数(12) ${TR.riskCoeff[i].toFixed(1)}</span>`;
      } else if (ST.subTab === "osc" && TR) {
        sHud.innerHTML = `<span style="color:#E879F9;">多空搏杀 ${TR.rangeOsc.J[i].toFixed(1)}</span>`;
      } else if (ST.subTab === "rs") {
        const v = ST.rsData?.rs?.[i];
        sHud.innerHTML = v != null
          ? `<span style="color:#38BDF8;font-weight:800;">RS(vs QQQ) ${v.toFixed(2)}</span> <span style="color:${v >= 100 ? "#10B981" : "#F59E0B"};">${v >= 100 ? "跑赢纳指100" : "弱于纳指100"}</span>`
          : `<span style="color:#94A3B8;">${ST.ticker === "QQQ" ? "QQQ 自身为基准(100)" : "切入K线模式查看相对QQQ强弱"}</span>`;
      } else if (ST.subTab === "kdj" && R?.ind?.kdj) {
        sHud.innerHTML = `K ${(R.ind.kdj.k[i] || 0).toFixed(1)} · D ${(R.ind.kdj.d[i] || 0).toFixed(1)} · J ${(R.ind.kdj.j[i] || 0).toFixed(1)}`;
      } else if (ST.subTab === "rsi" && R?.ind?.rsi) {
        sHud.innerHTML = `RSI6 ${(R.ind.rsi.r6[i] || 0).toFixed(1)} · RSI12 ${(R.ind.rsi.r12[i] || 0).toFixed(1)}`;
      }
    }
  }

  // --- Top Ticker Matrix (Live Regular + Pre/Post/24h Overnight!) ---
  function renderTickerStrip() {
    const idxRow = document.getElementById("usIdxStrip");
    const techRow = document.getElementById("usTechStrip");
    if (!idxRow || !techRow) return;

    const tagLbl = (t) => t === "night" ? "夜" : t === "post" ? "后" : "前";
    const pill = (it) => {
      const q = marketQuote(it.ticker.toUpperCase());
      const active = ST.ticker.toUpperCase() === it.ticker.toUpperCase();
      const pct = q ? q.pct : null;
      const cls = pct == null ? "" : (pct >= 0 ? (ST.greenUp ? "us-g" : "us-r") : (ST.greenUp ? "us-r" : "us-g"));
      const hasExt = q && q.extPx > 0;
      const extCls = hasExt ? (q.extPct >= 0 ? (ST.greenUp ? "us-g" : "us-r") : (ST.greenUp ? "us-r" : "us-g")) : "";
      return `
        <button type="button" class="us-tick-pill ${active ? "active" : ""}" data-us-pick="${it.ticker}">
          <span class="us-tp-top"><b>${esc(it.short || it.ticker)}</b><small>${esc(it.name)}</small></span>
          <span class="us-tp-px ${cls}">${q?.px > 0 ? `${it.isIdx ? "" : "$"}${fmtPx(q.px)} ${pctText(pct)}` : "--"}</span>
          ${hasExt ? `<span class="us-tp-ext ${extCls}">${tagLbl(q.extTag)} $${fmtPx(q.extPx)} ${pctText(q.extPct)}</span>` : ""}
        </button>
      `;
    };
    idxRow.innerHTML = US_INDICES.map(pill).join("");
    techRow.innerHTML = US_TECH.map(pill).join("");
  }

  // --- 4-Timeframe US Interval-Nesting Resonance Scanner ---
  async function scanUsMtf() {
    const tk = ST.ticker.toUpperCase();
    const key = scanKey();
    ST.mtfCache.set(key, { scanning: true, items: [] });
    renderDock();
    const item = CURATED_MAP.get(tk) || { ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx };
    const tfs = [{ id: "day", label: "日线" }, { id: "m60", label: "60分" }, { id: "m30", label: "30分" }, { id: "m15", label: "15分" }];
    const items = await Promise.all(tfs.map(async (t) => {
      try {
        const bars = await getKlines(item, t.id);
        if (bars.length < 30) return { ...t, tone: "neutral", short: "数据不足", sig: "--" };
        const r = CE().analyze(bars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf: t.id });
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
    if (key !== scanKey()) return;
    ST.mtfCache.set(key, { scanning: false, items });
    renderDock();
  }

  function lastFractalCard(R) {
    const fx = R?.fractals?.at(-1);
    if (!fx) return "";
    const index = R.merged?.[fx.mIdx+1]?.rawStart ?? fx.confirmRaw;
    const pivot = R.bars[fx.rawIdx], proof = R.bars[index];
    if (!pivot || !proof || index <= fx.rawIdx) return "";
    const now = getEtParts();
    const ready = closeAt(proof) <= now.ymd + " " + now.hhmm;
    const title = fx.type === "top" ? "顶分型" : "底分型";
    const edge = fx.type === "top" ? "高点" : "低点";
    const change = (proof.c / fx.price - 1) * 100;
    return `<div class="tv-card tv-proof-card">
      <div class="tv-card-t"><span>${title} · ${ready ? "收盘确认" : "等待收盘"}</span>
        ${ready && TV.study && index >= 3 ? `<button class="tv-nest-btn" type="button" style="flex:none" data-us-study-from="${index-1}">回到确认前</button>` : ""}
      </div>
      <div class="tv-auto-bullets">
        <div><b>${edge} ${fmtPx(fx.price)}</b>　${esc(replayClock(pivot,false))} ET</div>
        <div><b>${ready ? "确认" : "待收"} ${fmtPx(proof.c)}</b>　${esc(closeAt(proof).slice(5))} ET</div>
        ${ready ? `<div>确认收盘价较${edge} ${change >= 0 ? "+" : ""}${change.toFixed(2)}%</div>` : ""}
      </div>
    </div>`;
  }

  // --- Right Dock (3 Tabs: diag | watch | backtest) ---
  function renderDock() {
    const body = document.getElementById("usDockBody");
    if (!body) return;
    const R = ST.chanRes, TR = ST.tmRes;
    const q = marketQuote(ST.ticker.toUpperCase());
    const curPx = getCostRefPx();
    const costObj = !ST.isIdx && !replayCutoff() ? TVC()?.CostStore?.get?.("US", ST.ticker) : null;
    const costPnl = costObj ? TVC().CostStore.calcPnl(costObj, curPx) : null;

    if (ST.dockTab === "diag") {
      const mtf = ST.mtfCache.get(scanKey());
      const extSessionName = q?.extTag === "night" ? "夜盘" : q?.extTag === "post" ? "盘后" : "盘前";
      const extCardHtml = q?.extPx > 0 ? `
        <div class="us-ext-box">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span>${extSessionName}</span>
            <small style="opacity:0.8;">${esc(q.source || "")}</small>
          </div>
          <b>$${fmtPx(q.extPx)} (${pctText(q.extPct)})</b>
          <small>${esc(q.extTime)}${q.extVol ? ` · 量 ${fmtVol(q.extVol)}` : ""}</small>
          ${q.nightPx > 0 ? `<div class="us-night-mini">夜盘 $${fmtPx(q.nightPx)} (${pctText(q.nightPct)}) · 高$${fmtPx(q.nightHigh)} 低$${fmtPx(q.nightLow)}${q.nightVwap > 0 ? ` · 均价$${fmtPx(q.nightVwap)}` : ""}</div>` : ""}
        </div>
      ` : "";

      const costCardHtml = costObj && costPnl ? `
        <div class="us-cost-card">
          <span>💰 我的持仓成本 <b>$${fmtPx(costObj.price)}</b>${costObj.shares ? ` × ${costObj.shares}股` : ""}</span>
          <b style="color:${costPnl.pct >= 0 ? upCol() : dnCol()};">${costPnl.pct >= 0 ? "+" : ""}${costPnl.pct.toFixed(2)}%${costPnl.amt != null ? ` (${costPnl.amt >= 0 ? "+" : ""}$${costPnl.amt.toFixed(0)})` : ""}</b>
        </div>
      ` : "";

      if (isIntraday()) {
        const tsName = ST.tf === "ts_5d" ? "5日分时" : ((TS_SESSIONS.find((x) => x.id === ST.tf) || {}).label + "分时");
        const lastB = ST.tvBars[ST.tvBars.length - 1];
        const vwap = ST.tsMeta?.vwapArr?.[ST.tvBars.length - 1];
        const d = R?.diag;
        body.innerHTML = `
          <div class="tv-card">
            <div class="tv-card-t"><span>${sampled() ? "分时采样" : "分时行情"}</span><span>${tsName} · ${ST.tvBars.length}点</span></div>
            <div class="tv-diag-txt">
              ${sampled() ? '<div>部分时段仅有采样价，已暂停缠论与择时判断。<button class="tv-drill-btn" type="button" data-us-tf="m1">切到 1 分钟 K 线</button></div>' : ""}
              当前价 <b>$${fmtPx(lastB?.c)}</b> · ${sampled() ? "采样均价" : "VWAP"} <b style="color:#F59E0B;">${vwap != null ? "$" + fmtPx(vwap) : "—"}</b>
              ${(lastB?.c && vwap) ? `（${lastB.c >= vwap ? "站上均价线偏强" : "位于均价线下偏弱"}）` : ""}
              ${lastB ? `<div>美东 ${esc(lastB.t)}</div>` : ""}
            </div>
            ${extCardHtml}
            ${costCardHtml}
            <div class="tv-drill-row" style="margin-top:6px;">
              <button type="button" class="tv-drill-btn" data-us-tf="ts_all">全天</button>
              <button type="button" class="tv-drill-btn" data-us-tf="ts_5d">5日</button>
              <button type="button" class="tv-drill-btn" data-us-tf="ts_night">夜盘</button>
              <button type="button" class="tv-drill-btn" data-us-tf="day">日K</button>
            </div>
          </div>
          ${d ? `
            <div class="tv-card">
              <div class="tv-card-t"><span>分时缠论结构 × 美股择时</span><span>${ST.intradayStyle === "candle" ? "1分K" : "曲线"} · ${ST.tvBars.length}点</span></div>
              <div class="tv-regime-pill ${d.regimeTone}">${esc(d.regime)}</div>
              <div class="tv-diag-txt">${esc(d.trendDetail)}</div>
              ${TR?.summary ? `<div class="tv-diag-txt" style="color:#FBBF24;">择时评分 <b>${TR.summary.score}/100</b> · 风险系数 <b>${TR.summary.lastRc.toFixed(1)}</b> · ${esc(TR.summary.stage)}</div>` : ""}
            </div>
            ${R.futurePaths?.length ? `
              <div class="tv-card">
                <div class="tv-card-t"><span>分时当下完全分类 3 路径</span><span>第17/29课</span></div>
                ${R.futurePaths.map((fp) => `
                  <div class="tv-branch-row ${fp.tone}">
                    <b>${esc(fp.short)}：</b>${esc(fp.cond)}
                    <div style="font-family:var(--font-mono);font-size:10px;opacity:0.85;margin-top:2px;">${esc(fp.stop)}</div>
                  </div>
                `).join("")}
              </div>
            ` : ""}
          ` : ""}
          ${!ST.gatewayUrl ? '<button type="button" class="tv-drill-btn" data-us-act="gateway">设置盘外行情源</button>' : "" }
        `;
        return;
      }

      if (!R?.diag) { body.innerHTML = `<div class="tv-card"><div class="tv-diag-txt">${ST.loading ? "正在读取美股历史行情…" : "当前周期暂无完整 K 线，请切换周期或重试。"}</div></div>`; return; }
      const d = R.diag;
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>缠论结构 × 美股择时</span><span>${(TF_LIST.find((x) => x.id === ST.tf) || {}).label || ST.tf} · ${ST.tvBars.length}K</span></div>
          <div class="tv-regime-pill ${d.regimeTone}">${esc(d.regime)}</div>
          <div class="tv-diag-txt">${esc(d.trendDetail)}</div>
          ${TR?.summary ? `<div class="tv-diag-txt" style="color:#FBBF24;">择时评分 <b>${TR.summary.score}/100</b> · 风险系数 <b>${TR.summary.lastRc.toFixed(1)}</b> · ${esc(TR.summary.stage)}</div>` : ""}
          ${extCardHtml}
          ${costCardHtml}
        </div>

        ${lastFractalCard(R)}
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
              <div style="font-family:var(--font-mono);font-size:10px;opacity:0.85;margin-top:2px;">${esc(fp.stop)}</div>
            </div>
          `).join("")}
        </div>
      `;
    } else if (ST.dockTab === "watch") {
      body.innerHTML = `
        <div class="tv-card">
          <div class="tv-card-t"><span>${TV.study?.active() ? "回放中 · 已隐藏实时行情" : "美股自选盯盘"}</span><span>${ST.watchlist.length} 只</span></div>
          <div class="tm-radar-list">
            ${ST.watchlist.map((tk) => {
              const it = CURATED_MAP.get(tk) || { ticker: tk, name: tk };
              const wq = marketQuote(tk);
              const wc = TVC()?.CostStore?.get?.("US", tk);
              const wp = wc && wq?.px ? TVC().CostStore.calcPnl(wc, priceForSession(wq)) : null;
              return `
                <div class="us-w-row">
                  <button type="button" class="us-w-btn" data-us-pick="${tk}">
                    <div style="display:flex;flex-direction:column;gap:1px;text-align:left;">
                      <b>${esc(tk)} <small>${esc(it.name)}</small></b>
                      ${wq?.extPx > 0 ? `<small style="color:#A78BFA;margin:0;">盘外 $${fmtPx(wq.extPx)} (${pctText(wq.extPct)})</small>` : ""}
                      ${wp ? `<small style="color:${wp.pct >= 0 ? upCol() : dnCol()};margin:0;">成本 $${fmtPx(wc.price)} · ${wp.pct >= 0 ? "+" : ""}${wp.pct.toFixed(2)}%</small>` : ""}
                    </div>
                    <span>${wq?.px > 0 ? `$${fmtPx(wq.px)} (${pctText(wq.pct)})` : "--"}</span>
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
          <div class="tv-diag-txt">历史样本内统计，覆盖放量创新高、超跌后 MACD 翻红及放量站上均线。</div>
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
      ` : `<div class="tv-card"><div class="tv-diag-txt">切入 K 线周期后自动运行历史胜率回测...</div></div>`;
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
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 11.5 },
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
    const key = scanKey();
    [DUAL.candle, DUAL.ma5, DUAL.ma10].forEach(ser=>ser.setData([]));
    const tvBars = await getKlines(item, tf);
    if (tf !== ST.dualTf || key !== scanKey() || !ST.dualScreen) return;
    if (!tvBars.length) {
      if (title) title.textContent = TV.study?.active() ? "回放时点无次级数据" : "暂无次级数据";
      return;
    }
    const res = CE()?.analyze(tvBars, { biMode: ST.biMode, allowGapBi: true, code: ST.ticker, isIdx: ST.isIdx, tf });
    DUAL.candle.setData(tvBars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
    if (res?.ind) { pushLine(DUAL.ma5, tvBars, res.ind.ma5); pushLine(DUAL.ma10, tvBars, res.ind.ma10); }
    const total = tvBars.length;
    DUAL.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, total - Math.min(total, 110)), to: total + 10 });
    TVC()?.resetPriceScale?.(DUAL.chart);
    if (title && res?.diag) {
      const at = closeAt(tvBars.at(-1),tf).slice(5);
      title.textContent = [ST.ticker, TF_LIST.find(i=>i.id===tf)?.label || tf, at + " ET"].join(" · ");
      title.title = res.diag.regime;
    }
  }

  // --- Load Symbol & Timeframe (Unified for Intraday 分时 + K-Line!) ---
  async function loadTicker(tickerOrObj, tf = null, force = false, reviewYmd) {
    const item = resolveItem(tickerOrObj);
    let requested = tf || ST.tf;
    // Explicit dates cap every dataset, including the forward end of the slider.
    // Only the explicit exit action may release a journal's historical boundary.
    if (reviewYmd !== undefined) {
      const ymd = String(reviewYmd || "").replaceAll("-","");
      const iso = ymd.slice(0,4) + "-" + ymd.slice(4,6) + "-" + ymd.slice(6,8);
      if (ymd && (!/^\d{8}$/.test(ymd) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0,10) !== iso)) {
        showToast("复盘日期无效");
        return false;
      }
      TV.study?.reset();
      ST.studyAt = ST.resumeAt = "";
      ST.reviewUntil = ymd ? iso + " 16:00" : "";
      if (ST.reviewUntil && isIntraday(requested)) requested = "day";
    }
    const until = replayCutoff();
    if (until && isIntraday(requested)) {
      showToast("分时仅展示实时数据，请先退出回放");
      return;
    }
    const reqId = ++_usLoadSeq;
    if (until && TV.study?.active()) {
      const raw = await fetchUsKlines(item,requested,force);
      const next = normalized(raw,requested);
      if (reqId !== _usLoadSeq || replayCutoff() !== until) return;
      const data = closedBars(next, requested);
      const idx = data.findLastIndex(b => closeAt(b,requested) <= until);
      if (idx < 2) {
        showToast("该时点没有足够的历史 K 线，已保留原回放");
        return;
      }
      Object.assign(ST,{
        ticker:item.ticker.toUpperCase(),name:item.name||item.ticker,tf:requested,qq:item.qq,
        sina:item.sina,yahoo:item.yahoo||item.ticker,isIdx:!!item.isIdx,
        minProxyLabel: raw._proxyEtf || ""
      });
      window.LongMaiWorkspace?.recordInstrument("p08", ST.ticker, ST.tf, ST.isIdx);
      ST.resumeAt = until;
      return TV.study.seek(idx,data);
    }
    ST.ticker = item.ticker.toUpperCase();
    ST.qq = item.qq;
    ST.sina = item.sina;
    ST.yahoo = item.yahoo || ST.ticker;
    ST.name = item.name || ST.ticker;
    ST.isIdx = !!item.isIdx;
    ST.tf = requested;
    if (isIntraday() && ST.tf !== "ts_5d") { ST.lastTsMode = ST.tf; savePrefs(); }
    window.LongMaiWorkspace?.recordInstrument("p08", ST.ticker, ST.tf, ST.isIdx);
    ST.loading = true;
    ST.mtfCache.clear();
    ST.tsMeta = null; ST.chanRes = null; ST.tmRes = null; ST.tvBars = [];
    clearPlot();
    renderDock(); renderTickerStrip();
    ST.hoverIdx = -1;
    hideHoverCard();
    syncHeaderUI();

    if (isIntraday(ST.tf)) {
      const res = await fetchUsIntraday(item, ST.tf, force);
      if (reqId !== _usLoadSeq) return;
      ST.qq = item.qq;
      ST.loading = false;
      renderIntradayView(res.bars, res.meta, false);
      if (ST.dualScreen) refreshDualPane();
    } else {
      const bars = await fetchUsKlines(item, ST.tf, force);
      if (reqId !== _usLoadSeq) return;
      ST.qq = item.qq;
      ST.loading = false;
      if (ST.reviewUntil) {
        const historical = closedBars(normalized(bars,ST.tf), ST.tf);
        ST.minProxyLabel = bars._proxyEtf || "";
        if (historical.length < 3 || !TV.study) {
          syncHeaderUI();
          renderDock();
          showToast("该复盘日期前的历史 K 线不足");
          return false;
        }
        return TV.study.seek(historical.length - 1, historical);
      }
      await runAnalysis(bars, false);
    }
    pollUsQuotes();
    return ST.tvBars.length > 0;
  }

  function closeSearchPop() { clearTimeout(_searchTimer); document.getElementById("usSearchPop")?.classList.remove("open"); }
  function closeTsMenu() { document.getElementById("usTsPop")?.classList.remove("open"); }

  async function openSearchPop(q) {
    const pop = document.getElementById("usSearchPop");
    const list = document.getElementById("usSearchList");
    const box = document.getElementById("usInlineBox");
    if (!pop || !list || !box) return;
    const kw = (q || "").trim();
    let items = [];
    if (!kw) items = ALL_CURATED.slice(0, 12);
    else {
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

  // --- Gateway Configuration Modal (v26.0 Full 24h Overnight + Yahoo 1m PrePost) ---
  function openGatewayModal() {
    let modal = document.getElementById("usGwModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "usGwModal";
      modal.className = "us-gw-modal";
      document.body.appendChild(modal);
    }
    const workerSnippet = `export default {\n  async fetch(req) {\n    const h = {"Access-Control-Allow-Origin":"*","Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8"};\n    if (req.method === "OPTIONS") return new Response(null, {headers: h});\n    const u = new URL(req.url), m = u.searchParams.get("mode") || "ping";\n    if (m === "ping") return new Response(JSON.stringify({ok:true,ver:"28.0"}), {headers: h});\n    if (m === "sina") {\n      const s = (u.searchParams.get("syms")||"gb_nvda").replace(/[^a-zA-Z0-9_.,$-]/g,"");\n      const r = await fetch("https://hq.sinajs.cn/list="+s, {headers:{Referer:"https://finance.sina.com.cn"}});\n      const txt = new TextDecoder("gb18030").decode(await r.arrayBuffer()), out = {};\n      for (const x of txt.matchAll(/hq_str_([a-zA-Z0-9_.$]+)="([^"]*)";/g)) {\n        const f = x[2].split(","); if (f.length < 26) continue;\n        const px=+f[1]||0, nH=+f[31]||0, nL=+f[32]||0, nA=+f[33]||0, nP=+f[34]||0, nPrev=+f[35]||px, nV=+f[36]||0;\n        out[x[1]] = {name:f[0],px,pct:+f[2]||0,chg:+f[4]||0,vol:+f[10]||0,prev:+f[26]||0,extPx:+f[21]||0,extPct:+f[22]||0,extChg:+f[23]||0,extTime:f[24]||"",regTime:f[25]||"",nightPx:nP,nightPct:nP&&nPrev?+(((nP/nPrev)-1)*100).toFixed(2):0,nightHigh:nH,nightLow:nL,nightAmt:nA,nightVol:nV,nightVwap:nA&&nV?+(nA/nV).toFixed(4):0,nightTs:parseInt(f[37],10)||0,extVol:nV||+f[27]||0};\n      }\n      return new Response(JSON.stringify({ok:true,data:out}), {headers: h});\n    }\n    if (m === "yahoo") {\n      const sym = encodeURIComponent(u.searchParams.get("sym")||"NVDA");\n      const iv = u.searchParams.get("interval")||"1m", rg = u.searchParams.get("range")||"2d";\n      const p1 = u.searchParams.get("period1"), p2 = u.searchParams.get("period2");\n      const span = (p1 && p2) ? \`period1=\${encodeURIComponent(p1)}&period2=\${encodeURIComponent(p2)}\` : \`range=\${encodeURIComponent(rg)}\`;\n      const r = await fetch(\`https://query1.finance.yahoo.com/v8/finance/chart/\${sym}?interval=\${iv}&\${span}&includePrePost=true\`,{headers:{"User-Agent":"Mozilla/5.0"}});\n      return new Response(await r.text(), {status:r.status, headers: h});\n    }\n    return new Response('{"ok":false}', {status:400, headers: h});\n  }\n};`;

    modal.innerHTML = `
      <div class="us-gw-card">
        <div class="us-gw-head">
          <div>
            <b>⚡ 美股 24h 夜盘 × 盘前/盘后 × 30日历史分时网关 (v28.0)</b>
            <div style="font-size:11px;color:#94A3B8;margin-top:2px;">免配置已支持实时盘前/盘后价与当日/5日分时；部署下方免费 Worker 后解锁 <b>24h夜盘全字段 + 完整1m盘前/盘后曲线 + A股/美股近30日任意日1分钟历史分时回放</b></div>
          </div>
          <button type="button" class="tv-ico-btn" id="usGwClose">✕</button>
        </div>
        <div class="us-gw-body">
          <div class="us-gw-step"><b>第 1 步：</b>打开免费的 <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener">dash.cloudflare.com</a> → Workers &amp; Pages → Create Worker → Edit Code，粘贴下方代码并点 Deploy（每天 10 万次永久免费）：</div>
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
          <div id="usGwStatus" style="font-size:11px;color:#94A3B8;">${ST.gatewayUrl ? `当前已配置：${esc(ST.gatewayUrl)}` : "未配置时自动使用腾讯免配置直连（支持盘前/盘后实时价 + 盘中/5日分时 + 1分–日周K）"}</div>
        </div>
      </div>
    `;
    modal.classList.add("open");
    modal.querySelector("#usGwClose").onclick = () => modal.classList.remove("open");
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("open"); };
    modal.querySelector("#usGwCopy").onclick = async () => {
      try { await navigator.clipboard.writeText(workerSnippet); showToast("已复制 v26.0 夜盘网关 Worker 代码"); } catch {}
    };
    modal.querySelector("#usGwClear").onclick = () => {
      ST.gatewayUrl = ""; localStorage.removeItem(GW_KEY);
      modal.querySelector("#usGwInput").value = "";
      modal.querySelector("#usGwStatus").textContent = "已清空网关，恢复免配置盘前/盘后直连模式";
      syncHeaderUI(); renderDock();
    };
    modal.querySelector("#usGwTest").onclick = async () => {
      const val = (modal.querySelector("#usGwInput").value || "").trim().replace(/\/+$/, "");
      const stEl = modal.querySelector("#usGwStatus");
      if (!val) return;
      stEl.textContent = "正在测试 24h 夜盘与盘前/盘后数据...";
      const ping = await fetchJsonSafe(`${val}/?mode=sina&syms=gb_nvda`, 7000);
      if (ping?.ok && ping.data?.gb_nvda) {
        ST.gatewayUrl = val;
        localStorage.setItem(GW_KEY, val);
        const nv = ping.data.gb_nvda;
        stEl.innerHTML = `<span style="color:#10B981;font-weight:800;">✓ 连通成功！实测 NVDA 常规 $${nv.px} · 盘外 $${nv.extPx || "--"} · 24h夜盘 $${nv.nightPx || "--"} (高$${nv.nightHigh || "--"} 低$${nv.nightLow || "--"})</span>`;
        startQuotePolling();
        pollUsQuotes();
        syncHeaderUI();
        if (isIntraday()) loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, ST.tf, true);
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
        <div class="tv-shell us-shell" id="usShell">
          <div class="tv-header-stack">
            <div class="tv-cur-badge" id="usCurBadge"></div>
            <div class="chart-view-action">
              <div class="us-quick-picks" role="group" aria-label="半导体快捷切换">
                ${["MU","SNDK","NVDA","AVGO"].map(t=>`<button type="button" data-us-pick="${t}" title="${esc(CURATED_MAP.get(t).name)}" aria-pressed="false">${t}</button>`).join("")}
              </div>
              <button class="tv-ico-btn lm-replay-trigger" type="button" id="usStudyReplay">回放</button>
              <button class="chart-mode" type="button" aria-label="切换简洁图或分析图" aria-pressed="false">简洁图</button></div>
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
                <button class="chart-settings" type="button" aria-expanded="false">图表设置</button>
              <div class="tv-tf-group">
                  <button class="tv-tf-btn us-ts-trigger" id="usTsBtn" data-us-act="ts-menu" type="button" title="富途风分时时段切换：盘前 / 盘中 / 盘后 / 24h夜盘 / 全天（滚轮可缩小回溯近7日）">分时 ▾</button>
                  ${TF_LIST.map((t) => `<button class="tv-tf-btn" data-us-tf="${t.id}" type="button">${t.label}</button>`).join("")}
                </div>
                <span class="tv-sep"></span>
                <div class="tv-bi-seg" id="usBiSeg">
                  <button class="tv-bi-btn" data-us-bi="new" type="button">新笔</button>
                  <button class="tv-bi-btn" data-us-bi="old" type="button">老笔</button>
                  <button class="tv-bi-btn" data-us-bi="loose" type="button">灵敏</button>
                </div>
              </div>
              <div class="tv-tb-grp">
                <button class="tv-ico-btn on tv-ind-sticky-btn" id="usIndBtn" data-us-act="ind-picker" data-ind-picker-btn="1" style="color:#60A5FA;border-color:rgba(59,130,246,0.48);" type="button" title="自由勾选/删减主图叠加图层与多个副图指标">⚙️ 指标</button>
                <button class="tv-ico-btn chart-labels" type="button" aria-pressed="false">完整标注</button>
                <button class="tv-ico-btn" id="usCostBtn" data-us-act="cost" data-cost-trigger="1" style="color:#FBBF24;border-color:rgba(245,158,11,0.38);" type="button" title="设置美股持仓成本线并在分时与K线实时显示浮盈/浮亏">💰 成本</button>
                <button class="tv-ico-btn" id="usWatchBtn" data-us-act="watch" type="button">☆ 自选</button>
                <button class="tv-ico-btn" id="usExtKBtn" data-us-act="extk" type="button" title="在 5日分时 与 1分/5分/15分/30分/60分 K线中叠加盘前/盘后/夜盘时段">🌙 含盘外</button>
                <button class="tv-ico-btn" id="usDualBtn" data-us-act="dual" type="button">⊞ 双屏</button>
                <button class="tv-ico-btn" id="usThemeBtn" data-us-act="theme" type="button">☀ 浅色</button>
                <button class="tv-ico-btn on" id="usDockBtn" data-us-act="dock" type="button">◫ 诊断</button>
                <button class="tv-ico-btn" id="usFsBtn" data-us-act="fullscreen" type="button">⛶ 全屏</button>
              </div>
            </div>

            <details class="us-universe"><summary>市场列表与时段</summary>
        <div class="us-matrix-card" id="usMatrixCard">
          <div class="us-matrix-top">
            <div class="us-mt-left">
              <span class="us-session-pill" id="usSessionPill">美股实时</span>
              <span class="us-clock-txt" id="usClockTxt">--</span>
            </div>
            <div class="us-mt-right">
              <button type="button" class="tv-ico-btn" id="usGwBtn" data-us-act="gateway" style="height:25px;font-size:10.6px;color:#A78BFA;border-color:rgba(167,139,250,0.4);">盘外行情设置</button>
              <button type="button" class="tv-ico-btn" id="usColorBtn" data-us-act="color" style="height:25px;font-size:10.6px;">红涨绿跌</button>
            </div>
          </div>
          <div class="us-strip-row" data-us-row="indices"><span class="us-strip-lbl">核心指数</span><div class="us-strip-list" id="usIdxStrip"></div></div>
          <div class="us-strip-row" data-us-row="leaders"><span class="us-strip-lbl">科技龙头</span><div class="us-strip-list" id="usTechStrip"></div></div>
        </div>
            </details>
            <div class="tv-subbar mob-subbar-closed" id="usSubbar">
              <div class="tv-tb-grp">
                <span class="tv-sep"></span>
                <button class="tm-layer-chip" id="usTsStyleBtn" data-us-act="ts-style" type="button" style="display:none;color:#38BDF8;border-color:rgba(56,189,248,0.45);" title="在分时与5日视图中一键切换 富途平滑曲线 ↔ 1分蜡烛K线">📈 曲线</button>
                <button class="tm-layer-chip" id="usCleanTsBtn" data-us-act="clean-ts" type="button" style="display:none;" title="一键切换纯净富途分时（仅保留曲线/均价/时段背景）↔ 叠加全套缠论与技术指标">✨ 纯净分时</button>
                <button class="tm-layer-chip" id="usMaPresetBtn" data-us-act="mapreset" type="button" title="一键切换 A股短线均线(5/10/20/60) ↔ 华尔街机构三线(EMA20/SMA50/SMA200)">MA 5/10/20</button>
                <button class="tm-layer-chip on" data-us-layer="avwap" type="button" title="锚定机构成本线（从最近中枢/大低点自动锚定成交量加权均价）">锚定VWAP</button>
                <button class="tm-layer-chip on" data-us-layer="fractals" type="button">分型</button>
                <button class="tm-layer-chip on" data-us-layer="strokes" type="button">笔</button>
                <button class="tm-layer-chip on" data-us-layer="segments" type="button">线段</button>
                <button class="tm-layer-chip on" data-us-layer="hubs" type="button">笔中枢</button>
                <button class="tm-layer-chip on" data-us-layer="quasiHubs" type="button">类中枢</button>
                <button class="tm-layer-chip" data-us-layer="segHubs" type="button">大中枢</button>
                <button class="tm-layer-chip on" data-us-layer="signals" type="button">买卖点</button>
                <button class="tm-layer-chip on" data-us-layer="trends" type="button">趋势线</button>
                <button class="tm-layer-chip on" data-us-layer="futurePaths" type="button">完全分类</button>
                <button class="tm-layer-chip" data-us-layer="boll" type="button">BOLL</button>
                <button class="tm-layer-chip" data-us-layer="supertrend" type="button">SuperTrend</button>
                <button class="tm-layer-chip on" data-us-layer="chipBar" type="button">🎯筹码信息</button>
                <button class="tm-layer-chip" data-us-layer="chip" type="button">筹码柱</button>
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
              <div class="plot-state" hidden><span role="status"></span><button data-us-act="reanalyze" type="button">重新读取</button></div>
              <div id="usMainWrap" style="position:relative;flex:0 0 auto;min-height:220px;width:100%;">
                <div class="tv-hud" id="usMainHud"></div>
                <div class="tv-chip-bar" id="usChipBar" hidden></div>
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
              <div class="tv-sub-stack" id="usSubStack"></div>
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
          <div class="us-ts-pop" id="usTsPop">
            ${TS_SESSIONS.map((s) => `
              <button type="button" class="us-ts-opt" data-us-ts="${s.id}">
                <span><b>${s.icon} ${s.label}</b><small>${s.desc}</small></span>
                <span class="us-ts-chk">✓</span>
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    `;
    installStudy();
    window.LongMaiChartLayout.attach(document.getElementById("usShell"), scheduleOverlay);
    document.getElementById("usShell").addEventListener("chartmode", () => {
      TV.subMgr?.relayout();
      applyMainPriceLines();
    });

    renderTickerStrip();
    syncHeaderUI();
    initCharts();
  }

  function syncHeaderUI() {
    const shell = document.getElementById("usShell");
    if (!shell) return;
    window.LongMaiChartLayout.updateStatus(shell, ST.name, ST.loading, ST.tvBars.length);
    if (ST.reviewUntil && !ST.loading && !ST.tvBars.length) {
      const info = shell.querySelector(".plot-state [role=status]");
      if (info) info.textContent = ST.name + " 截至美东 " + ST.reviewUntil.slice(0,10) + " 的历史行情不足，可重试或回到最新。";
    }
    shell.classList.toggle("tv-light", ST.lightCanvas);
    shell.classList.toggle("tv-fullscreen", ST.fullscreen);

    const isReview = !!replayCutoff();
    const replayBtn = document.getElementById("usStudyReplay");
    if (replayBtn) {
      replayBtn.textContent = isReview ? (TV.study?.active() ? "回放中" : "回到最新") : "回放";
      replayBtn.disabled = ST.loading;
      replayBtn.title = isReview ? "退出回放" : "逐根回放已收盘的 K 线";
    }
    document.querySelectorAll("#usChanStudioRoot .us-quick-picks button").forEach(b => {
      b.classList.toggle("active", b.dataset.usPick === ST.ticker);
      b.setAttribute("aria-pressed", String(b.dataset.usPick === ST.ticker));
    });
    const si = getUsSessionInfo();
    const pill = document.getElementById("usSessionPill");
    const clk = document.getElementById("usClockTxt");
    if (pill) { pill.textContent = si.badge; pill.className = `us-session-pill ${si.tone}`; }
    if (clk) clk.textContent = `美东 ${si.etStr} · 北京 ${si.bjStr}${ST.gatewayUrl ? " · 已配置盘外行情" : " · 盘外直连"}`;

    if (isReview) {
      if (pill) { pill.textContent = "历史回放"; pill.className = "us-session-pill"; }
      if (clk) clk.textContent = TV.study?.active() ? replayClock(TV.study.current(), true, ST.studyAt) : "美东 " + ST.reviewUntil;
    }
    const cBtn = document.getElementById("usColorBtn");
    if (cBtn) cBtn.textContent = ST.greenUp ? "🟢 绿涨红跌(美)" : "🔴 红涨绿跌(中)";
    const wBtn = document.getElementById("usWatchBtn");
    const watched = ST.watchlist.includes(ST.ticker.toUpperCase());
    if (wBtn) { wBtn.textContent = watched ? "★ 已自选" : "☆ 自选"; wBtn.classList.toggle("on", watched); }

    const inTs = isIntraday();
    const indBtn = document.getElementById("usIndBtn");
    if (indBtn) {
      const cnt = TV.subMgr ? TV.subMgr.getPanes().length : 2;
      indBtn.textContent = `⚙️ 指标(${cnt})`;
      indBtn.classList.toggle("on", true);
    }
    document.getElementById("usExtKBtn")?.classList.toggle("on", ST.extCandles && !!ST.gatewayUrl);
    document.getElementById("usDualBtn")?.classList.toggle("on", ST.dualScreen);
    document.getElementById("usDock")?.classList.toggle("hidden", !ST.dockOpen);
    document.getElementById("usDockBtn")?.classList.toggle("on", ST.dockOpen);
    const thBtn = document.getElementById("usThemeBtn");
    if (thBtn) thBtn.textContent = ST.lightCanvas ? "☾ 深色" : "☀ 浅色";
    const gwBtn = document.getElementById("usGwBtn");
    if (gwBtn) gwBtn.textContent = ST.gatewayUrl ? "盘外行情设置" : "盘外行情设置";

    const tsStyleBtn = document.getElementById("usTsStyleBtn");
    if (tsStyleBtn) {
      tsStyleBtn.style.display = inTs ? "inline-flex" : "none";
      tsStyleBtn.textContent = sampled() ? "切到 1 分 K" : useTsCandles() ? "1 分 K" : "曲线";
      tsStyleBtn.classList.toggle("on", useTsCandles());
    }
    const cleanBtn = document.getElementById("usCleanTsBtn");
    if (cleanBtn) {
      cleanBtn.style.display = inTs ? "inline-flex" : "none";
      cleanBtn.classList.toggle("on", !!ST.intradayClean);
    }

    const indMuted = inTs && !!ST.intradayClean;
    const maBtn = document.getElementById("usMaPresetBtn");
    if (maBtn) {
      maBtn.textContent = ST.maPreset === "inst" ? "机构 20/50/200" : "短线 5/10/20";
      maBtn.classList.toggle("on", !indMuted && !!ST.layers.ma);
      maBtn.style.opacity = indMuted ? "0.45" : "1";
    }

    const tsBtn = document.getElementById("usTsBtn");
    const inTsDropdown = inTs && ST.tf !== "ts_5d";
    if (tsBtn) {
      const sObj = TS_SESSIONS.find((x) => x.id === (inTsDropdown ? ST.tf : ST.lastTsMode)) || TS_SESSIONS[4];
      tsBtn.textContent = inTsDropdown ? `分时·${sObj.label} ▾` : "分时 ▾";
      tsBtn.classList.toggle("active", inTsDropdown);
    }
    shell.querySelectorAll("[data-us-ts]").forEach((b) => b.classList.toggle("active", b.dataset.usTs === ST.tf));

    const curBadge = document.getElementById("usCurBadge");
    if (curBadge) {
      const q = marketQuote(ST.ticker.toUpperCase());
      const last = !ST.loading && ST.tvBars.at(-1), prev = !ST.loading && ST.tvBars.at(-2);
      const px = q?.px || last?.c;
      const pct = q?.px ? q.pct : inTs
        ? (last && ST.tsMeta?.prevClose > 0 ? (last.c / ST.tsMeta.prevClose - 1) * 100 : null)
        : last && prev?.c ? ((last.c / prev.c) - 1) * 100 : null;
      const quoteLabel = isReview ? "回放 · 较前一根" : q?.px ? ["常规盘", q.regTime].filter(Boolean).join(" · ") :
        sampled() ? "分时采样" : last?.t ? String(last.t).slice(0, 10) + " K 线" : "";
      const col = pct >= 0 ? upCol() : dnCol();
      const extName = q?.extTag === "night" ? "夜盘" : q?.extTag === "post" ? "盘后" : "盘前";
      const extHtml = q?.extPx > 0 ? `<span class="us-hdr-ext">${extName} $${fmtPx(q.extPx)} (${pctText(q.extPct)}) ${esc(q.extTime || "")}</span>` : "";
      const costObj = !ST.isIdx && !replayCutoff() ? TVC()?.CostStore?.get?.("US", ST.ticker) : null;
      const costHtml = costObj ? TVC().CostStore.formatBadge(costObj, getCostRefPx(), "$", ST.greenUp) : "";
      curBadge.innerHTML = `
        <button class="instrument-pick" type="button" title="切换美股标的">
          <strong>${esc(ST.name)} <i class="chevron"></i></strong><span>${esc(ST.ticker)}</span>
        </button>
        <div class="instrument-price"><strong>${px ? (ST.isIdx ? "" : "$") + fmtPx(px) : "—"}</strong>
          <span style="color:${col};">${Number.isFinite(pct) ? (pct > 0 ? "+" : "") + pct.toFixed(2) + "%" : ""}</span><small class="instrument-quote-meta">${esc(quoteLabel)}</small></div>
        ${extHtml} ${costHtml}`;
    }

    shell.querySelectorAll("[data-us-tf]").forEach((b) => b.classList.toggle("active", b.dataset.usTf === ST.tf));
    shell.querySelectorAll("[data-us-bi]").forEach((b) => b.classList.toggle("active", b.dataset.usBi === ST.biMode));
    shell.querySelectorAll("[data-us-dtab]").forEach((b) => b.classList.toggle("active", b.dataset.usDtab === ST.dockTab));
    shell.querySelectorAll("[data-us-layer]").forEach((b) => {
      const muted = indMuted || sampled();
      b.classList.toggle("on", !muted && !!ST.layers[b.dataset.usLayer]);
      b.style.opacity = muted ? "0.45" : "1";
    });
  }

  function refitAfterLayoutChange() {
    TV.subMgr?.relayout();
    setTimeout(() => {
      TV.subMgr?.relayout();
      if (!isIntraday() && ST.tvBars.length > 0 && ST.tvBars.length <= 150 && TV.mainChart) {
        const rng = getKlineDefaultRange(ST.tvBars.length);
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.subMgr?.syncRange(rng);
      }
      scheduleOverlay();
    }, 65);
  }

  function bindOnce() {
    const root = document.getElementById("usChanStudioRoot");
    if (!root || root._usBound) return;
    root._usBound = true;

    root.addEventListener("click", async (e) => {
      if (e.target.closest("#usAnalyzeBtn")) { e.preventDefault(); submitSearch(); return; }
      if (e.target.closest("#usInlineInp")) { openSearchPop(e.target.value || ""); return; }

      const proof = e.target.closest("[data-us-study-from]");
      if (proof) {
        if (ST.loading || isIntraday()) return;
        TV.study?.seek(Number(proof.dataset.usStudyFrom));
        return;
      }
      const tsOpt = e.target.closest("[data-us-ts]");
      if (tsOpt) {
        closeTsMenu();
        const mode = tsOpt.dataset.usTs;
        loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, mode);
        return;
      }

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
        closeTsMenu();
        const next = tfBtn.dataset.usTf;
        if (next !== ST.tf) {
          loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, next);
        }
        return;
      }

      const biBtn = e.target.closest("[data-us-bi]");
      if (biBtn) {
        ST.biMode = biBtn.dataset.usBi; savePrefs();
        if (isIntraday()) renderIntradayView(ST.tvBars, ST.tsMeta, true);
        else runAnalysis(ST.tvBars, true);
        return;
      }

      const lBtn = e.target.closest("[data-us-layer]");
      if (lBtn) {
        const k = lBtn.dataset.usLayer;
        if (sampled() && k !== "ma") { showToast("采样分时只支持价格与均线，请切到完整 K 线"); return; }
        if (isIntraday() && ST.intradayClean) {
          ST.intradayClean = false;
          ST.layers[k] = true;
          savePrefs();
          renderIntradayView(ST.tvBars, ST.tsMeta, true);
          return;
        }
        ST.layers[k] = !ST.layers[k]; savePrefs();
        const showInd = !isIntraday() || !ST.intradayClean;
        if (k === "boll") [TV.bollU, TV.bollM, TV.bollL].forEach((s) => s.applyOptions({ visible: showInd && !!ST.layers.boll }));
        if (k === "avwap") TV.avwapLine?.applyOptions({ visible: showInd && !!ST.layers.avwap });
        if (k === "hubs") applyMainPriceLines();
        if (k === "chipBar" || k === "avwap") updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : ST.tvBars.length - 1);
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
        if (z === "autoy") {
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TV.subMgr?.resetPriceScales();
          showToast("已恢复美股纵轴自适应", 1400);
          return;
        }
        const cur = TV.mainChart.timeScale().getVisibleLogicalRange();
        const span = cur ? Math.max(16, cur.to - cur.from) : 120;
        let rng;
        if (z === "in") rng = { from: Math.max(-0.5, (cur?.to ?? total) - Math.max(20, span * 0.72)), to: cur?.to ?? total + 12 };
        else if (z === "out") rng = { from: Math.max(-2, (cur?.to ?? total) - Math.min(total + 24, span * 1.48)), to: cur?.to ?? total + 12 };
        else if (z === "all") rng = { from: -2, to: total + 20 };
        else rng = isIntraday() ? getIntradayDefaultRange() : getKlineDefaultRange(total);
        TV.mainChart.timeScale().setVisibleLogicalRange(rng);
        TV.subMgr?.syncRange(rng);
        if (z === "reset" || z === "all") { TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay); TV.subMgr?.resetPriceScales(); }
        return;
      }

      const act = e.target.closest("[data-us-act]");
      if (act) {
        const a = act.dataset.usAct;
        if (a === "ts-menu") {
          const pop = document.getElementById("usTsPop");
          if (!pop) return;
          const willOpen = !pop.classList.contains("open");
          if (willOpen) {
            const r = act.getBoundingClientRect(), sh = document.getElementById("usShell").getBoundingClientRect();
            pop.style.left = `${Math.max(8, r.left - sh.left)}px`;
            pop.style.top = `${r.bottom - sh.top + 4}px`;
            pop.classList.add("open");
          } else {
            pop.classList.remove("open");
          }
        }
        else if (a === "ind-picker") {
          TV.subMgr?.openPicker(act);
        }
        else if (a === "ts-style") {
          if (sampled()) { loadTicker(ST.ticker,"m1"); return; }
          ST.intradayStyle = ST.intradayStyle === "candle" ? "area" : "candle";
          savePrefs();
          if (isIntraday()) renderIntradayView(ST.tvBars, ST.tsMeta, true);
          showToast(ST.intradayStyle === "candle" ? "已切换为 1分蜡烛K线 视图（支持全套缠论/技术指标）" : "已切换为 富途平滑分时曲线 视图", 1800);
        }
        else if (a === "clean-ts") {
          ST.intradayClean = !ST.intradayClean;
          savePrefs();
          if (isIntraday()) renderIntradayView(ST.tvBars, ST.tsMeta, true);
          showToast(sampled() ? "分时采样仅展示价格和均线" : ST.intradayClean ? "已开启 ✨ 纯净富途分时（仅保留曲线 + 均价线 + 时段底纹）" : "已恢复叠加全套缠论中枢/笔段/买卖点与技术指标", 1800);
        }
        else if (a === "gateway") openGatewayModal();
        else if (a === "color") { ST.greenUp = !ST.greenUp; savePrefs(); syncHeaderUI(); applyThemeAndColors(); renderTickerStrip(); renderDock(); }
        else if (a === "theme") { ST.lightCanvas = !ST.lightCanvas; savePrefs(); syncHeaderUI(); applyThemeAndColors(); }
        else if (a === "dock") { ST.dockOpen = !ST.dockOpen; syncHeaderUI(); refitAfterLayoutChange(); }
        else if (a === "fullscreen") { ST.fullscreen = !ST.fullscreen; syncHeaderUI(); refitAfterLayoutChange(); }
        else if (a === "mapreset") {
          if (isIntraday() && ST.intradayClean) ST.intradayClean = false;
          ST.maPreset = ST.maPreset === "inst" ? "short" : "inst";
          ST.layers.ma = true;
          savePrefs();
          if (isIntraday()) renderIntradayView(ST.tvBars, ST.tsMeta, true);
          else {
            syncHeaderUI(); applyMaSeries();
            updateHuds(ST.hoverIdx >= 0 ? ST.hoverIdx : Math.max(0, ST.tvBars.length - 1));
          }
          showToast(ST.maPreset === "inst" ? "已切换华尔街机构三线 (EMA20 / SMA50 / SMA200)" : "已切换短线均线 (MA5 / MA10 / MA20 / MA60)", 1800);
        }
        else if (a === "cost") {
          if (replayCutoff()) { showToast("回放中已隐藏实际持仓成本"); return; }
          if (ST.isIdx) { showToast("指数暂不支持持仓成本线，请选个股或 ETF"); return; }
          const curPx = getCostRefPx();
          TVC()?.CostStore?.openPopover?.(act, {
            market: "US", code: ST.ticker, name: `${ST.name} ${ST.ticker}`, curPx, currency: "$", greenUp: ST.greenUp,
            onChange: () => { applyMainPriceLines(); syncHeaderUI(); renderDock(); showToast("已更新美股持仓成本线", 1400); }
          });
        }
        else if (a === "watch") {
          const tk = ST.ticker.toUpperCase();
          if (ST.watchlist.includes(tk)) ST.watchlist = ST.watchlist.filter((x) => x !== tk);
          else ST.watchlist.unshift(tk);
          saveWatch(); syncHeaderUI(); if (ST.dockTab === "watch") renderDock();
        }
        else if (a === "extk") {
          if (!ST.gatewayUrl) { openGatewayModal(); return; }
          ST.extCandles = !ST.extCandles; savePrefs(); syncHeaderUI();
          if (ST.tf === "ts_5d" || ST.tf.startsWith("m")) {
            loadTicker({ ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx }, ST.tf, true);
          } else {
            showToast(ST.extCandles ? "已开启盘前/盘后/夜盘时段，切入 5日 或 1分–60分 立即生效" : "已切换仅常规盘，切入 5日 或 1分–60分 立即生效");
          }
        }
        else if (a === "dual") {
          ST.dualScreen = !ST.dualScreen;
          const pane = document.getElementById("usDualPane");
          if (pane) pane.style.display = ST.dualScreen ? "flex" : "none";
          syncHeaderUI();
          if (ST.dualScreen) refreshDualPane();
          refitAfterLayoutChange();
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
      if (!e.target.closest("#usTsPop") && !e.target.closest("#usTsBtn")) closeTsMenu();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ST.fullscreen) { ST.fullscreen = false; syncHeaderUI(); refitAfterLayoutChange(); }
      else if (e.altKey && (e.key === "r" || e.key === "R") && getLM()?.ST?.activeTab === "p08" && TV.mainChart) {
        e.preventDefault();
        const total = ST.tvBars.length;
        if (total) {
          const rng = isIntraday() ? getIntradayDefaultRange() : getKlineDefaultRange(total);
          TV.mainChart.timeScale().setVisibleLogicalRange(rng);
          TV.subMgr?.syncRange(rng);
          TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
          TV.subMgr?.resetPriceScales();
          showToast("Alt+R · 已自适应重置美股视图", 1400);
        }
      }
    });
    document.addEventListener("click", (e) => {
      const mb = e.target.closest("[data-us-mob]");
      if (mb) {
        const k = mb.dataset.usMob;
        if (k === "layers") {
          const sb = document.getElementById("usSubbar");
          if (sb) {
            const closed = sb.classList.toggle("mob-subbar-closed");
            mb.classList.toggle("on", !closed);
            mb.textContent = closed ? "叠加 ▾" : "叠加 ▲";
          }
        }
        return;
      }
      const hud = e.target.closest("#usMainHud");
      if (hud && window.innerWidth <= 768) hud.classList.toggle("mob-hud-expanded");
    });
  }

  let _intradayResyncTick = 0;
  function startQuotePolling() {
    clearInterval(_pollTimer);
    const intervalMs = ST.gatewayUrl ? 3500 : 10000;
    _pollTimer = setInterval(() => {
      if (getLM()?.ST?.activeTab === "p08" && !document.hidden && !TV.study?.active()) {
        pollUsQuotes();
        _intradayResyncTick++;
        // Full 1m history resync every ~28s while pollUsQuotes()->pushLiveTickToChart() extends the live curve every 3.5s with zero flicker!
        if (isIntraday() && !ST.loading && (_intradayResyncTick % 8 === 0)) {
          const item = { ticker: ST.ticker, qq: ST.qq, sina: ST.sina, yahoo: ST.yahoo, name: ST.name, isIdx: ST.isIdx };
          const loadId = _usLoadSeq;
          fetchUsIntraday(item, ST.tf, true).then((res) => {
            if (loadId === _usLoadSeq && isIntraday() && res.bars.length && ST.ticker === item.ticker) renderIntradayView(res.bars, res.meta, true);
          });
        }
      }
    }, intervalMs);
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
      TV.subMgr?.relayout();
      TVC()?.resetPriceScale?.(TV.mainChart, scheduleOverlay);
      scheduleOverlay();
      pollUsQuotes();
    }
  }

  window.LongMaiUSStudio = {
    onTabActivated,
    resolveItem, getKlines, replayCutoff, closeAt,
    loadTicker,
    openStock: (ticker, reviewYmd) => { bindOnce(); mountShellOnce(); ST.mounted = true; return loadTicker(ticker, "day", false, reviewYmd); },
    getGatewayUrl: () => ST.gatewayUrl,
    pollUsQuotes,
    openGatewayModal,
    state: ST,
    timeframes: TF_LIST.map(item => item.id),
    isIntraday
  };
})();
