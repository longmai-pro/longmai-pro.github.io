/* ============================================================================
 * 龙脉 LongMai v28.0 · 全市场历史分时回放引擎 (A股 + 美股通用)
 * · 支持：长按(手机) / 双击(PC) 任意历史日K线，或点击每日择时流/龙头天梯个股
 * · 100% 真实多级历史分钟源自动回溯（绝不伪造模拟曲线）：
 *   - A股：近5日腾讯1分真分时 → 网关近30日Yahoo 1分 → 腾讯近17日5分 → 网关60日5分 → 腾讯15分/60分
 *   - 美股：近5日腾讯1分真分时 / 网关近30日Yahoo 1分(含盘前盘后) → 网关60日5分 → 网关2年60分
 * · 内置：当日分时曲线 + 实时均价线(VWAP) + 成交量柱 + 涨跌停/昨收参考线 + 当日1分K切换 + ◀前一日/后一日▶连翻
 * ============================================================================ */
(function () {
  "use strict";

  const GW_KEY = "lm_us_gateway_url_v1";
  let requestId = 0;
  const CACHE = new Map(); // key -> { ts, data }
  const CACHE_TTL = 5 * 60 * 1000;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function getGatewayUrl() {
    let u = "";
    try { u = (localStorage.getItem(GW_KEY) || "").trim(); } catch {}
    if (!u) u = window.LongMaiUSStudio?.getGatewayUrl?.() || "";
    return u.replace(/\/+$/, "");
  }

  async function fetchJsonSafe(url, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function normCnSym(codeOrSym) {
    const raw = String(codeOrSym || "").trim().toLowerCase();
    if (/^(sh|sz|bj)\d{6}$/.test(raw)) return raw;
    const d = raw.replace(/\D/g, "").slice(0, 6);
    if (d.length !== 6) return raw;
    if (/^(6|5|9|000001|000300|000905|000852|000688|000985)/.test(d) && !/^000(?!001|300|905|852|688|985)/.test(d)) {
      if (d.startsWith("6") || d.startsWith("5") || d.startsWith("9")) return `sh${d}`;
      if (["000001", "000300", "000905", "000852", "000688", "000985", "000680"].includes(d)) return `sh${d}`;
    }
    if (d.startsWith("8") || d.startsWith("4") || d.startsWith("92")) return `bj${d}`;
    return `sz${d}`;
  }

  function cnToYahoo(sym) {
    const s = normCnSym(sym);
    const code = s.slice(2);
    if (s.startsWith("sh")) return `${code}.SS`;
    if (s.startsWith("sz")) return `${code}.SZ`;
    return `${code}.BJ`;
  }

  function usToQq(ticker) {
    const t = String(ticker || "").trim().replace(/^us(?=[A-Z.])/, "").toUpperCase();
    if (t === "^IXIC" || t === "IXIC") return "us.IXIC";
    if (t === "^GSPC" || t === "INX" || t === "SPX") return "us.INX";
    if (t === "^DJI" || t === "DJI") return "us.DJI";
    if (t === "^SOX" || t === "SOX") return "us.SOX";
    return window.LongMaiUSStudio?.resolveItem?.(t)?.qq || `us${t.replace(/-/g, ".")}`;
  }

  function usToYahoo(ticker) {
    const t = String(ticker || "").trim().replace(/^us(?=[A-Z.])/, "").toUpperCase();
    if (t === ".IXIC" || t === "IXIC") return "^IXIC";
    if (t === ".INX" || t === "INX" || t === "SPX") return "^GSPC";
    if (t === ".DJI" || t === "DJI") return "^DJI";
    if (t === ".SOX" || t === "SOX") return "^SOX";
    return t.replace(/\./g, "-");
  }

  function normalizeYmd(d) {
    if (!d) return "";
    if (typeof d === "object") {
      if (d.year && d.month && d.day) {
        return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
      }
      d = d.date || d.d || d._tvTime || d.time || d.t || "";
      if (!d) return "";
    }
    if (typeof d === "number") {
      const dt = new Date(d > 1e11 ? d : d * 1000);
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    }
    const s = String(d).trim();
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    const m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return s.slice(0, 10);
  }

  function getWeekdayCn(ymd) {
    const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12, 0, 0));
    return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][dt.getUTCDay()] || "";
  }

  function diffDaysFromToday(ymd) {
    const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return 9999;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Math.round((Date.now() - t) / 86400000);
  }

  // Convert local market clock (CN UTC+8 or US ET) into display-aligned UTC unix seconds
  function makeClockSec(ymd, hh, mm) {
    const m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return 0;
    return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm, 0) / 1000);
  }

  function epochToTzParts(sec, timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(new Date(sec * 1000));
      const g = (t) => parts.find((p) => p.type === t)?.value || "00";
      const hh = parseInt(g("hour"), 10) % 24;
      const mm = parseInt(g("minute"), 10);
      return { ymd: `${g("year")}-${g("month")}-${g("day")}`, hh, mm, mins: hh * 60 + mm };
    } catch {
      const dt = new Date(sec * 1000);
      return {
        ymd: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`,
        hh: dt.getUTCHours(), mm: dt.getUTCMinutes(), mins: dt.getUTCHours() * 60 + dt.getUTCMinutes()
      };
    }
  }

  function computeVwap(bars, market) {
    let cumV = 0, cumPV = 0;
    let lastSess = null;
    for (const b of bars) {
      if (market === "us" && b.session && b.session !== lastSess) {
        if (b.session === "reg") { cumV = 0; cumPV = 0; }
        lastSess = b.session;
      }
      const tp = b.h && b.l ? (b.h + b.l + b.c) / 3 : b.c;
      const vol = Math.max(0, b.v || 0);
      if (vol > 0) {
        cumV += vol;
        cumPV += tp * vol;
        b.vwap = cumPV / cumV;
      } else {
        b.vwap = cumV > 0 ? cumPV / cumV : null;
      }
    }
    return bars;
  }

  // Parse Yahoo chart JSON into bars filtered to exact targetYmd
  function parseYahooDayBars(json, targetYmd, market) {
    const r = json?.chart?.result?.[0];
    if (!r || !Array.isArray(r.timestamp) || !r.timestamp.length) return null;
    const tz = market === "us" ? "America/New_York" : "Asia/Shanghai";
    const q = r.indicators?.quote?.[0] || {};
    const opens = q.open || [], highs = q.high || [], lows = q.low || [], closes = q.close || [], vols = q.volume || [];
    const bars = [];
    const seen = new Set();
    let prevDayClose = null;
    let lastBeforeTarget = null;

    for (let i = 0; i < r.timestamp.length; i++) {
      const c = Number(closes[i]);
      if (!Number.isFinite(c) || c <= 0) continue;
      const p = epochToTzParts(r.timestamp[i], tz);
      if (p.ymd < targetYmd) {
        lastBeforeTarget = c;
        continue;
      }
      if (p.ymd !== targetYmd) continue;
      const tSec = makeClockSec(p.ymd, p.hh, p.mm);
      if (seen.has(tSec)) continue;
      seen.add(tSec);
      const o = Number(opens[i]), h = Number(highs[i]), l = Number(lows[i]);
      if (!(o > 0 && l > 0 && h >= Math.max(o,c) && l <= Math.min(o,c))) continue;
      const v = Math.max(0, Number(vols[i]) || 0);
      let session = "reg";
      if (market === "us") {
        if (p.mins < 570) session = "pre";
        else if (p.mins >= 960) session = "post";
      }
      bars.push({
        time: tSec, openLabel: true,
        hm: `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`,
        o, h, l, c, v, session
      });
    }
    if (!bars.length) return null;
    prevDayClose = lastBeforeTarget || Number(r.meta?.chartPreviousClose) || Number(r.meta?.previousClose) || 0;
    bars.sort((a, b) => a.time - b.time);
    computeVwap(bars, market);
    return { bars, prevClose: prevDayClose };
  }

  // Fetch A-Share historical intraday bars for targetYmd
  async function loadCnDayIntraday(sym, targetYmd, hintPrevClose, candlesOnly) {
    const s = normCnSym(sym);
    const compactDate = targetYmd.replace(/-/g, "");
    const ageDays = diffDaysFromToday(targetYmd);

    // Tier 1: Tencent 5-day true 1m intraday (zero-config!)
    if (!candlesOnly && ageDays <= 10) {
      try {
        const j = await fetchJsonSafe(`https://web.ifzq.gtimg.cn/appstock/app/day/query?code=${encodeURIComponent(s)}`, 6500);
        const days = j?.data?.[s]?.data;
        if (Array.isArray(days)) {
          const hit = days.find((d) => String(d.date || "") === compactDate);
          if (hit && Array.isArray(hit.data) && hit.data.length >= 20) {
            const prevClose = Number(hit.prec) || hintPrevClose || 0;
            const bars = [];
            let prevCumVol = 0;
            for (const row of hit.data) {
              const parts = String(row).trim().split(/\s+/);
              if (parts.length < 3) continue;
              const hmStr = parts[0];
              const hh = parseInt(hmStr.slice(0, 2), 10);
              const mm = parseInt(hmStr.slice(2, 4), 10);
              const px = parseFloat(parts[1]);
              const cumV = parseFloat(parts[2]) || 0;
              const cumAmt = parseFloat(parts[3]) || 0;
              if (!Number.isFinite(px) || px <= 0) continue;
              const vol = Math.max(0, cumV - prevCumVol);
              prevCumVol = Math.max(prevCumVol, cumV);
              const tSec = makeClockSec(targetYmd, hh, mm);
              let vwap = 0;
              if (cumAmt > 0 && cumV > 0) {
                const rawAvg = cumAmt / (cumV * 100);
                vwap = (rawAvg > px * 0.6 && rawAvg < px * 1.4) ? rawAvg : 0;
              }
              bars.push({
                time: tSec,
                hm: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
                c: px,
                v: vol, vwap: vwap || 0, session: "reg"
              });
            }
            if (bars.length >= 10) {
              if (!bars[0].vwap) computeVwap(bars, "cn");
              else {
                // Smooth any missing vwap slots
                let lastVw = bars[0].vwap || bars[0].c;
                for (const b of bars) { if (b.vwap > 0) lastVw = b.vwap; else b.vwap = lastVw; }
              }
              return { bars, prevClose, sampled: true, granularity: "1m", sourceLabel: "1 分钟分时 · 腾讯" };
            }
          }
        }
      } catch (_) {}
    }

    const gw = getGatewayUrl();

    // Tier 2: Yahoo via Worker exact 1m for <= 29 days
    if (gw && ageDays <= 29) {
      try {
        const ySym = cnToYahoo(s);
        const m = targetYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const p1 = Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3] - 1, 0, 0, 0) / 1000);
        const p2 = Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1, 23, 59, 0) / 1000);
        const j = await fetchJsonSafe(`${gw}/?mode=yahoo&sym=${encodeURIComponent(ySym)}&interval=1m&period1=${p1}&period2=${p2}`, 8500);
        const parsed = parseYahooDayBars(j, targetYmd, "cn");
        if (parsed && parsed.bars.length >= 20) {
          return { bars: parsed.bars, prevClose: hintPrevClose || parsed.prevClose, granularity: "1m", sourceLabel: "1 分钟 · Yahoo" };
        }
      } catch (_) {}
    }

    // Tier 3: Zero-config Tencent mkline cascade (m5 -> m15 -> m30 -> m60, 800 bars max!)
    const qqTries = ageDays <= 25 ? ["m5", "m15", "m30", "m60"] : (ageDays <= 80 ? ["m15", "m30", "m60"] : ["m60"]);
    for (const tf of qqTries) {
      try {
        const j = await fetchJsonSafe(`https://ifzq.gtimg.cn/appstock/app/kline/mkline?param=${encodeURIComponent(s)},${tf},,800`, 7000);
        const arr = j?.data?.[s]?.[tf];
        if (!Array.isArray(arr) || !arr.length) continue;
        const bars = [];
        let lastBefore = null;
        for (const r of arr) {
          const ts = String(r[0] || "");
          if (ts.length < 12) continue;
          const dStr = `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
          const c = parseFloat(r[2]);
          if (!Number.isFinite(c) || c <= 0) continue;
          if (dStr < targetYmd) { lastBefore = c; continue; }
          if (dStr !== targetYmd) continue;
          const hh = parseInt(ts.slice(8, 10), 10);
          const mm = parseInt(ts.slice(10, 12), 10);
          const o = Number(r[1]), h = Number(r[3]), l = Number(r[4]);
          if (!(o > 0 && l > 0 && h >= Math.max(o,c) && l <= Math.min(o,c))) continue;
          const v = Math.max(0, parseFloat(r[5]) || 0);
          bars.push({
            time: makeClockSec(targetYmd, hh, mm),
            hm: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
            o, h, l, c, v, session: "reg"
          });
        }
        if (bars.length >= 2) {
          bars.sort((a, b) => a.time - b.time);
          computeVwap(bars, "cn");
          const labelMap = { m5: "5分精细分时", m15: "15分日内走势", m30: "30分日内轮廓", m60: "60分日内轮廓" };
          return {
            bars,
            prevClose: hintPrevClose || lastBefore || 0,
            granularity: tf.replace("m", "") + "m",
            sourceLabel: `${labelMap[tf]} · 腾讯原生`
          };
        }
      } catch (_) {}
    }

    // Tier 4: Yahoo via Worker 5m (60d) or 60m (2y)
    if (gw && ageDays <= 720) {
      const yTries = ageDays <= 59 ? [["5m", "60d", "5分精细分时"], ["60m", "2y", "60分日内轮廓"]] : [["60m", "2y", "60分日内轮廓"]];
      for (const [iv, rg, lbl] of yTries) {
        try {
          const j = await fetchJsonSafe(`${gw}/?mode=yahoo&sym=${encodeURIComponent(cnToYahoo(s))}&interval=${iv}&range=${rg}`, 8500);
          const parsed = parseYahooDayBars(j, targetYmd, "cn");
          if (parsed && parsed.bars.length >= 2) {
            return { bars: parsed.bars, prevClose: hintPrevClose || parsed.prevClose, granularity: iv, sourceLabel: `${lbl} · 历史回溯` };
          }
        } catch (_) {}
      }
    }

    return { bars: [], prevClose: hintPrevClose || 0, granularity: "none", sourceLabel: "暂无该日分钟数据" };
  }

  // Fetch US Stock historical intraday bars for targetYmd
  async function loadUsDayIntraday(ticker, targetYmd, hintPrevClose, candlesOnly) {
    const qq = usToQq(ticker);
    const ySym = usToYahoo(ticker);
    const compactDate = targetYmd.replace(/-/g, "");
    const ageDays = diffDaysFromToday(targetYmd);
    const gw = getGatewayUrl();

    // Tier 1 (if gateway connected & <= 29d): Yahoo 1m with Pre/Post!
    if (gw && ageDays <= 29) {
      try {
        const m = targetYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const p1 = Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3] - 1, 0, 0, 0) / 1000);
        const p2 = Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1, 23, 59, 0) / 1000);
        let j = null;
        if (ageDays <= 7) {
          // Works with BOTH v26 and v28 Worker!
          j = await fetchJsonSafe(`${gw}/?mode=yahoo&sym=${encodeURIComponent(ySym)}&interval=1m&range=7d`, 8500);
        } else {
          j = await fetchJsonSafe(`${gw}/?mode=yahoo&sym=${encodeURIComponent(ySym)}&interval=1m&period1=${p1}&period2=${p2}`, 8500);
        }
        const parsed = parseYahooDayBars(j, targetYmd, "us");
        if (parsed && parsed.bars.length >= 20) {
          return { bars: parsed.bars, prevClose: hintPrevClose || parsed.prevClose, granularity: "1m", hasExt: parsed.bars.some((b) => b.session !== "reg"), sourceLabel: "1 分钟 · Yahoo" };
        }
      } catch (_) {}
    }

    // Tier 2: Zero-config Tencent US 5-day 1m intraday
    if (!candlesOnly && ageDays <= 10) {
      try {
        const j = await fetchJsonSafe(`https://web.ifzq.gtimg.cn/appstock/app/dayus/query?code=${encodeURIComponent(qq)}`, 7500);
        const days = j?.data?.[qq]?.data;
        if (Array.isArray(days)) {
          const hit = days.find((d) => String(d.date || "") === compactDate);
          if (hit && Array.isArray(hit.data) && hit.data.length >= 15) {
            const prevClose = Number(hit.prec) || hintPrevClose || 0;
            const bars = [];
            let prevCumV = 0;
            for (const row of hit.data) {
              const parts = String(row).trim().split(/\s+/);
              if (parts.length < 3) continue;
              const hmStr = parts[0];
              const hh = parseInt(hmStr.slice(0, 2), 10);
              const mm = parseInt(hmStr.slice(2, 4), 10);
              const px = parseFloat(parts[1]);
              const cumV = parseFloat(parts[2]) || 0;
              if (!Number.isFinite(px) || px <= 0) continue;
              const vol = Math.max(0, cumV - prevCumV);
              prevCumV = Math.max(prevCumV, cumV);
              bars.push({
                time: makeClockSec(targetYmd, hh, mm),
                hm: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
                c: px,
                v: vol, session: "reg"
              });
            }
            if (bars.length >= 10) {
              computeVwap(bars, "us");
              return { bars, prevClose, sampled: true, granularity: "1m", hasExt: false, sourceLabel: "1 分钟分时 · 腾讯" };
            }
          }
        }
      } catch (_) {}
    }

    // Tier 3: Yahoo via Worker 5m (60d) or 60m (2y)
    if (gw && ageDays <= 720) {
      const yTries = ageDays <= 59 ? [["5m", "60d", "5分精细分时"], ["60m", "2y", "60分日内轮廓"]] : [["60m", "2y", "60分日内轮廓"]];
      for (const [iv, rg, lbl] of yTries) {
        try {
          const j = await fetchJsonSafe(`${gw}/?mode=yahoo&sym=${encodeURIComponent(ySym)}&interval=${iv}&range=${rg}`, 8500);
          const parsed = parseYahooDayBars(j, targetYmd, "us");
          if (parsed && parsed.bars.length >= 2) {
            return { bars: parsed.bars, prevClose: hintPrevClose || parsed.prevClose, granularity: iv, hasExt: parsed.bars.some((b) => b.session !== "reg"), sourceLabel: `${lbl} · 历史回溯` };
          }
        } catch (_) {}
      }
    }

    return { bars: [], prevClose: hintPrevClose || 0, granularity: "none", hasExt: false, sourceLabel: gw ? "暂无该日分钟数据" : "可在美股页连接分时网关" };
  }

  // =========================================================================
  // MODAL STATE & RENDERER
  // =========================================================================
  const ST = {
    open: false,
    cutoff: "",
    isIndex: false,
    market: "cn",
    sym: "",
    name: "",
    code: "",
    date: "",
    dailyBars: [], // optional [{ time/date, o, h, l, c, v, prevClose }]
    dayIdx: -1,
    style: "line", // "line" | "candle"
    showExt: true,
    onOpenKline: null,
    payload: null,
    mainChart: null,
    volChart: null,
    priceSeries: null,
    vwapSeries: null,
    volSeries: null,
    ro: null
  };

  const priceDigits = () => ST.market === "cn"
    ? window.LongMaiChanEngine?.pricePrecision?.(ST.code.replace(/\D/g, "").slice(-6), ST.isIndex) ?? 2
    : 2;

  function ensureModalDom() {
    let el = document.getElementById("lmReplayModal");
    if (el) return el;
    el = document.createElement("div");
    el.id = "lmReplayModal";
    el.className = "lm-replay-backdrop";
    el.innerHTML = `
      <div class="lm-replay-sheet" role="dialog" aria-modal="true" aria-label="历史分时回放">
        <div class="lm-rp-head">
          <div class="lm-rp-title-wrap">
            <div class="lm-rp-title-row">
              <span class="lm-rp-mkt" id="lmRpMkt">A股</span>
              <b class="lm-rp-name" id="lmRpName">--</b>
              <span class="lm-rp-code" id="lmRpCode">--</span>
              <span class="lm-rp-badge" id="lmRpGran">--</span>
            </div>
            <div class="lm-rp-date-row">
              <span class="lm-rp-date" id="lmRpDate">----</span>
              <span class="lm-rp-ohlc" id="lmRpOhlc">--</span>
            </div>
          </div>
          <button type="button" class="lm-rp-close" id="lmRpClose" aria-label="关闭">✕</button>
        </div>

        <div class="lm-rp-bar">
          <div class="lm-rp-seg">
            <button type="button" class="lm-rp-seg-btn active" data-rp-style="line">分时曲线</button>
            <button type="button" class="lm-rp-seg-btn" data-rp-style="candle">分钟K线</button>
          </div>
          <button type="button" class="lm-rp-ext-btn on" id="lmRpExtBtn" hidden>盘前/盘后</button>
          <span class="lm-rp-hud" id="lmRpHud">滑动查看逐分钟价格、均价与量能</span>
        </div>

        <div class="lm-rp-stage" id="lmRpStage">
          <div class="lm-rp-loading" id="lmRpLoading" hidden>正在拉取历史分时数据...</div>
          <div class="lm-rp-empty" id="lmRpEmpty" hidden></div>
          <div class="lm-rp-main" id="lmRpMain"></div>
          <div class="lm-rp-vol" id="lmRpVol"></div>
        </div>

        <div class="lm-rp-foot">
          <button type="button" class="lm-rp-nav" id="lmRpPrev">◀ 前一交易日</button>
          <button type="button" class="lm-rp-kline-btn" id="lmRpOpenKline">主图看日K</button>
          <button type="button" class="lm-rp-nav" id="lmRpNext">后一交易日 ▶</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);

    el.addEventListener("click", (e) => {
      if (e.target === el) close();
    });
    el.querySelector("#lmRpClose").addEventListener("click", close);
    el.querySelectorAll("[data-rp-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!ST.payload || ST.style === btn.dataset.rpStyle) return;
        ST.style = btn.dataset.rpStyle;
        if (ST.payload.sampled || ST.payload.candlesOnly) {
          loadAndRender();
          return;
        }
        el.querySelectorAll("[data-rp-style]").forEach((b) => b.classList.toggle("active", b.dataset.rpStyle === ST.style));
        renderCharts();
      });
    });
    el.querySelector("#lmRpExtBtn").addEventListener("click", () => {
      ST.showExt = !ST.showExt;
      el.querySelector("#lmRpExtBtn").classList.toggle("on", ST.showExt);
      renderCharts();
    });
    el.querySelector("#lmRpPrev").addEventListener("click", () => stepDay(-1));
    el.querySelector("#lmRpNext").addEventListener("click", () => stepDay(1));
    el.querySelector("#lmRpOpenKline").addEventListener("click", () => {
      const cb = ST.onOpenKline;
      const sym = ST.sym, code = ST.code, name = ST.name, mkt = ST.market;
      const date = ST.date.replaceAll("-", "");
      close();
      if (typeof cb === "function") cb({ market: mkt, sym, code, name, date });
      else if (mkt === "us") {
        window.LM?.switchTab?.("p08");
        window.LongMaiUSStudio?.openStock?.(code || sym, date);
      } else {
        window.LongMaiChanStudio?.openStockInChan?.(code || sym, name, ST.isIndex, date);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (!ST.open) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") stepDay(-1);
      else if (e.key === "ArrowRight") stepDay(1);
    });
    return el;
  }

  function destroyCharts() {
    try { ST.ro?.disconnect(); } catch (_) {}
    ST.ro = null;
    try { ST.mainChart?.remove(); } catch (_) {}
    try { ST.volChart?.remove(); } catch (_) {}
    ST.mainChart = null;
    ST.volChart = null;
    ST.priceSeries = null;
    ST.vwapSeries = null;
    ST.volSeries = null;
  }

  function close() {
    requestId++;
    ST.open = false;
    const el = document.getElementById("lmReplayModal");
    if (el) el.classList.remove("open");
    destroyCharts();
  }

  function getDayBarInfo(idx) {
    if (idx >= 0 && idx < ST.dailyBars.length) {
      const b = ST.dailyBars[idx];
      const prev = idx > 0 ? ST.dailyBars[idx - 1] : null;
      return {
        date: normalizeYmd(b),
        o: Number(b.o ?? b.open),
        h: Number(b.h ?? b.high),
        l: Number(b.l ?? b.low),
        c: Number(b.c ?? b.close),
        v: Number(b.v ?? b.vol ?? 0),
        prevClose: Number(b.prevClose ?? prev?.c ?? prev?.close ?? 0)
      };
    }
    return null;
  }

  function stepDay(delta) {
    if (!ST.open) return;
    if (ST.dailyBars.length && ST.dayIdx >= 0) {
      const nextIdx = ST.dayIdx + delta;
      if (nextIdx < 0 || nextIdx >= ST.dailyBars.length) return;
      ST.dayIdx = nextIdx;
      const info = getDayBarInfo(nextIdx);
      if (info?.date) {
        ST.date = info.date;
        loadAndRender();
      }
      return;
    }
    // Calendar step skipping Sat/Sun when dailyBars array not provided
    const m = ST.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12, 0, 0));
    do {
      dt.setUTCDate(dt.getUTCDate() + delta);
    } while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6);
    const nextYmd = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    if (nextYmd > normalizeYmd(Date.now()) || (ST.cutoff && nextYmd > normalizeYmd(ST.cutoff.slice(0,8)))) return;
    ST.date = nextYmd;
    loadAndRender();
  }

  function updateHeader() {
    const el = ensureModalDom();
    el.querySelector("#lmRpMkt").textContent = ST.market === "us" ? "美股" : "A股";
    el.querySelector("#lmRpMkt").className = `lm-rp-mkt ${ST.market === "us" ? "is-us" : "is-cn"}`;
    el.querySelector("#lmRpName").textContent = ST.name || ST.code || ST.sym;
    el.querySelector("#lmRpCode").textContent = ST.code || ST.sym;
    el.querySelector("#lmRpDate").textContent = `${ST.date} ${getWeekdayCn(ST.date)}`;

    const dayInfo = getDayBarInfo(ST.dayIdx);
    const payload = ST.payload;
    const bars = payload?.bars || [];
    const prevClose = dayInfo?.prevClose || payload?.prevClose || 0;
    const o = dayInfo?.o || bars[0]?.o || 0;
    const h = dayInfo?.h || (bars.length ? Math.max(...bars.map((x) => x.h)) : 0);
    const l = dayInfo?.l || (bars.length ? Math.min(...bars.map((x) => x.l)) : 0);
    const c = dayInfo?.c || bars[bars.length - 1]?.c || 0;
    const pct = prevClose > 0 && c > 0 ? ((c - prevClose) / prevClose * 100) : null;
    const color = pct == null ? "#97a4b6" : pct >= 0 ? "#EF4444" : "#10B981";
    const ohlcEl = el.querySelector("#lmRpOhlc");
    if (c > 0) {
      const detail = o && h && l ? ` · 开 ${o.toFixed(priceDigits())} 高 ${h.toFixed(priceDigits())} 低 ${l.toFixed(priceDigits())}` : "";
      ohlcEl.innerHTML = `<b style="color:${color};">${c.toFixed(priceDigits())} ${pct != null ? `(${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)` : ""}</b>${detail}`;
    } else {
      ohlcEl.textContent = payload ? "暂无报价" : "加载中…";
    }

    const granEl = el.querySelector("#lmRpGran");
    granEl.textContent = payload?.sourceLabel || "加载中...";

    const extBtn = el.querySelector("#lmRpExtBtn");
    extBtn.hidden = !(ST.market === "us" && payload?.hasExt);
    extBtn.classList.toggle("on", ST.showExt);

    const prevBtn = el.querySelector("#lmRpPrev");
    const nextBtn = el.querySelector("#lmRpNext");
    if (ST.dailyBars.length && ST.dayIdx >= 0) {
      prevBtn.disabled = ST.dayIdx <= 0;
      nextBtn.disabled = ST.dayIdx >= ST.dailyBars.length - 1;
    } else {
      prevBtn.disabled = false;
      nextBtn.disabled = ST.date >= normalizeYmd(Date.now()) || !!ST.cutoff && ST.date >= normalizeYmd(ST.cutoff.slice(0,8));
    }
  }

  function renderCharts() {
    const el = ensureModalDom();
    const mainWrap = el.querySelector("#lmRpMain");
    const volWrap = el.querySelector("#lmRpVol");
    const emptyEl = el.querySelector("#lmRpEmpty");
    const hudEl = el.querySelector("#lmRpHud");
    destroyCharts();

    const payload = ST.payload;
    let bars = payload?.bars || [];
    if (ST.market === "us" && !ST.showExt) {
      bars = bars.filter((b) => b.session === "reg");
    }

    if (!bars.length || !window.LightweightCharts) {
      mainWrap.style.display = "none";
      volWrap.style.display = "none";
      emptyEl.hidden = false;
      const dayInfo = getDayBarInfo(ST.dayIdx);
      const summary = dayInfo && dayInfo.o && dayInfo.h && dayInfo.l && dayInfo.c
        ? `<div class="lm-rp-empty-kpi">日 K · 开 <b>${dayInfo.o.toFixed(priceDigits())}</b> · 高 <b>${dayInfo.h.toFixed(priceDigits())}</b> · 低 <b>${dayInfo.l.toFixed(priceDigits())}</b> · 收 <b>${dayInfo.c.toFixed(priceDigits())}</b></div>`
        : "";
      emptyEl.innerHTML = `
        <div class="lm-rp-empty-t">${esc(ST.date)} 暂无分时数据</div>
        <div class="lm-rp-empty-d">${esc(payload?.bars.length ? "当前时段无数据" : payload?.sourceLabel)}</div>
        ${summary}
      `;
      hudEl.textContent = "可点下方按钮切换更近的交易日";
      return;
    }

    emptyEl.hidden = true;
    mainWrap.style.display = "block";
    volWrap.style.display = "block";

    const bg = "#0e1218";
    const grid = "rgba(148,163,184,0.08)";
    const textCol = "#97a4b6";
    const borderCol = "rgba(148,163,184,0.16)";
    const LWC = window.LightweightCharts;

    const commonOpts = {
      layout: { background: { type: "solid", color: bg }, textColor: textCol, fontSize: 11 },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      crosshair: { mode: LWC.CrosshairMode.Normal },
      rightPriceScale: { minimumWidth: 66, borderColor: borderCol, scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: {
        borderColor: borderCol,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 2,
        tickMarkFormatter: (t) => {
          const dt = new Date(t * 1000);
          return `${String(dt.getUTCHours()).padStart(2, "0")}:${String(dt.getUTCMinutes()).padStart(2, "0")}`;
        }
      },
      localization: {
        timeFormatter: (t) => {
          const dt = new Date(t * 1000);
          return `${String(dt.getUTCHours()).padStart(2, "0")}:${String(dt.getUTCMinutes()).padStart(2, "0")}`;
        }
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    };

    const mW = Math.max(280, mainWrap.clientWidth || 360);
    const mH = Math.max(200, mainWrap.clientHeight || 240);
    const vH = Math.max(76, volWrap.clientHeight || 88);

    const mc = LWC.createChart(mainWrap, { ...commonOpts, width: mW, height: mH, timeScale: { ...commonOpts.timeScale, visible: false } });
    const vc = LWC.createChart(volWrap, {
      ...commonOpts,
      width: mW, height: vH,
      rightPriceScale: { minimumWidth: 66, borderColor: borderCol, scaleMargins: { top: 0.12, bottom: 0.02 } }
    });
    ST.mainChart = mc;
    ST.volChart = vc;

    const prevClose = getDayBarInfo(ST.dayIdx)?.prevClose || payload.prevClose || 0;
    const lastBar = bars[bars.length - 1];
    const isUp = lastBar.c >= prevClose;

    const precision = priceDigits();
    const priceFormat = {type: "price", precision, minMove: 1 / (10 ** precision)};
    if (ST.style === "candle") {
      const cs = mc.addCandlestickSeries({ priceFormat,
        upColor: "#EF4444", downColor: "#10B981", borderUpColor: "#EF4444", borderDownColor: "#10B981",
        wickUpColor: "#EF4444", wickDownColor: "#10B981", priceLineVisible: false
      });
      cs.setData(bars.map((b) => ({ time: b.time, open: b.o, high: b.h, low: b.l, close: b.c })));
      ST.priceSeries = cs;
    } else {
      const lineCol = isUp ? "#8ab6d8" : "#7da7cf";
      const as = mc.addAreaSeries({ priceFormat,
        lineColor: lineCol,
        topColor: "rgba(56,189,248,0.24)",
        bottomColor: "rgba(56,189,248,0.01)",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true
      });
      as.setData(bars.map((b) => ({ time: b.time, value: b.c })));
      ST.priceSeries = as;
    }

    // Yellow VWAP line
    const vwapS = mc.addLineSeries({ priceFormat,
      color: "#dfbd83",
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false
    });
    vwapS.setData(bars.map((b) => b.vwap ? { time: b.time, value: b.vwap } : { time: b.time }));
    ST.vwapSeries = vwapS;

    // PrevClose reference line
    if (prevClose > 0 && ST.priceSeries) {
      ST.priceSeries.createPriceLine({
        price: prevClose,
        color: "rgba(148,163,184,0.65)",
        lineWidth: 1,
        lineStyle: LWC.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "昨收"
      });
      // A-share limit-up / limit-down guides for non-index stocks
      if (ST.market === "cn" && precision === 2 && !ST.isIndex) {
        const d6 = normCnSym(ST.sym).slice(2);
        const lim = (d6.startsWith("30") || d6.startsWith("68")) ? 0.20 : (d6.startsWith("8") || d6.startsWith("4") || d6.startsWith("92")) ? 0.30 : 0.10;
        const maxH = Math.max(...bars.map((b) => b.h ?? b.c));
        const minL = Math.min(...bars.map((b) => b.l ?? b.c));
        const limUp = +(prevClose * (1 + lim)).toFixed(2);
        const limDn = +(prevClose * (1 - lim)).toFixed(2);
        if (maxH >= limUp * 0.965) {
          ST.priceSeries.createPriceLine({ price: limUp, color: "rgba(239,68,68,0.5)", lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, axisLabelVisible: true, title: "涨停" });
        }
        if (minL <= limDn * 1.035) {
          ST.priceSeries.createPriceLine({ price: limDn, color: "rgba(16,185,129,0.5)", lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, axisLabelVisible: true, title: "跌停" });
        }
      }
    }

    // Volume histogram
    const vs = vc.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false
    });
    vs.setData(bars.map((b, idx) => {
      const prevC = idx > 0 ? bars[idx - 1].c : prevClose;
      const up = b.c >= prevC;
      return {
        time: b.time,
        value: b.v,
        color: up ? "rgba(239,68,68,0.72)" : "rgba(16,185,129,0.72)"
      };
    }));
    ST.volSeries = vs;

    // Fit full day nicely
    mc.timeScale().fitContent();
    vc.timeScale().fitContent();

    // Sync timeScale between main & vol
    let syncing = false;
    const syncRange = (src, dst) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((r) => {
        if (syncing || !r) return;
        syncing = true;
        try { dst.timeScale().setVisibleLogicalRange(r); } catch (_) {}
        syncing = false;
      });
    };
    syncRange(mc, vc);
    syncRange(vc, mc);

    // Crosshair HUD
    const byTime = new Map(bars.map((b) => [b.time, b]));
    const showHudFor = (b) => {
      if (!b || ST.mainChart !== mc) return;
      const p = prevClose > 0 ? ((b.c - prevClose) / prevClose * 100) : null;
      const sessTag = ST.market === "us" ? (b.session === "pre" ? "[盘前] " : b.session === "post" ? "[盘后] " : "[盘中] ") : "";
      const volTxt = b.v >= 1e6 ? `${(b.v / 1e4).toFixed(1)}万` : (b.v >= 1e4 ? `${(b.v / 1e4).toFixed(2)}万` : `${Math.round(b.v)}`);
      hudEl.innerHTML = `${sessTag}<b>${b.hm}</b> · 价 <b style="color:${p == null ? "#97a4b6" : p >= 0 ? "#F87171" : "#34D399"};">${b.c.toFixed(priceDigits())}${p == null ? "" : ` (${p >= 0 ? "+" : ""}${p.toFixed(2)}%)`}</b> · 均 <b style="color:#dfbd83;">${b.vwap ? b.vwap.toFixed(priceDigits()) : "—"}</b> · 量 ${volTxt}`;
    };
    showHudFor(lastBar);
    mc.subscribeCrosshairMove((param) => {
      if (!param?.time) { showHudFor(lastBar); return; }
      const b = byTime.get(param.time);
      if (b) showHudFor(b);
    });

    if (typeof ResizeObserver === "function") {
      ST.ro = new ResizeObserver(() => {
        if (!ST.open || !ST.mainChart) return;
        const w = mainWrap.clientWidth;
        const h1 = mainWrap.clientHeight;
        const h2 = volWrap.clientHeight;
        if (w > 120 && h1 > 80) ST.mainChart.resize(w, h1);
        if (w > 120 && h2 > 40) ST.volChart.resize(w, h2);
      });
      ST.ro.observe(mainWrap);
      ST.ro.observe(volWrap);
    }
  }

  // Yahoo timestamps mark interval starts. Tencent minute prices and bars
  // already carry the time at which the point becomes available.
  function untilCutoff(data) {
    if (!ST.cutoff || ST.date.replaceAll("-", "") !== ST.cutoff.slice(0,8)) return data;
    const limit = +ST.cutoff.slice(8,10) * 60 + +ST.cutoff.slice(10);
    const bars = data.bars.filter(b => {
      const start = +b.hm.slice(0,2) * 60 + +b.hm.slice(3);
      const end = start + (b.openLabel ? parseInt(data.granularity,10) : 0);
      const close = ST.market === "us" && b.session === "reg" ? Math.min(end,960) : end;
      return close <= limit;
    });
    return {...data, bars, hasExt: bars.some(b => b.session !== "reg")};
  }

  async function loadAndRender() {
    const token = ++requestId;
    const candlesOnly = ST.style === "candle";
    destroyCharts();
    const el = ensureModalDom();
    const loadingEl = el.querySelector("#lmRpLoading");
    const emptyEl = el.querySelector("#lmRpEmpty");
    ST.payload = null;
    el.querySelector("#lmRpHud").textContent = "";
    el.querySelectorAll("[data-rp-style]").forEach(b => b.disabled = true);
    updateHeader();
    loadingEl.hidden = false;
    emptyEl.hidden = true;

    const hintPrev = getDayBarInfo(ST.dayIdx)?.prevClose || 0;
    const getData = async candles => {
      const key = `${ST.market}:${ST.sym}:${ST.date}:${getGatewayUrl()}:${candles}`;
      const cached = CACHE.get(key);
      if (cached && (Date.now() - cached.ts) < CACHE_TTL) return cached.data;
      const data = ST.market === "us"
        ? await loadUsDayIntraday(ST.code || ST.sym, ST.date, hintPrev, candles)
        : await loadCnDayIntraday(ST.sym || ST.code, ST.date, hintPrev, candles);
      if (data.bars.length && token === requestId) CACHE.set(key, { ts: Date.now(), data });
      return data;
    };

    let res;
    try {
      res = await getData(candlesOnly);
      // A quote sampled once a minute has no intraminute OHLC. If no real
      // candle series exists for this date, retain access to the price line.
      if (candlesOnly && !res.bars.length && token === requestId) res = await getData(false);
    } catch (err) {
      res = { bars: [], prevClose: hintPrev, granularity: "none", sourceLabel: `加载失败 · ${err?.message || "网络异常"}` };
    }
    if (!ST.open || token !== requestId) return;
    loadingEl.hidden = true;
    const lineOnly = candlesOnly && res.sampled;
    if (lineOnly) ST.style = "line";
    ST.payload = {...untilCutoff(res), candlesOnly};
    if (lineOnly) ST.payload.sourceLabel = "仅分时价格 · 腾讯";
    el.querySelectorAll("[data-rp-style]").forEach(b => {
      b.classList.toggle("active", b.dataset.rpStyle === ST.style);
      const unavailable = lineOnly && b.dataset.rpStyle === "candle";
      b.disabled = !ST.payload.bars.length || unavailable;
      b.title = unavailable ? "当日仅有分时价格，缺少完整的分钟 K 线" : "";
    });
    updateHeader();
    renderCharts();
  }

  function open(opts = {}) {
    const market = opts.market === "us" ? "us" : "cn";
    const sym = opts.sym || opts.code || "";
    const code = String(opts.code || sym);
    const name = opts.name || code;
    const digits = String(opts.cutoff || "").replace(/\D/g, "").slice(0,12);
    const cutoff = digits.length === 12 ? digits : "";
    const bars = Array.isArray(opts.dailyBars) ? opts.dailyBars : [];
    const dailyBars = cutoff ? bars.filter(b => normalizeYmd(b).replaceAll("-", "") + (market === "us" ? "1600" : "1500") <= cutoff) : bars;
    if (bars.length && !dailyBars.length) return;
    let date = normalizeYmd(opts.date);
    let dayIdx = -1;

    if (dailyBars.length) {
      if (date) {
        dayIdx = dailyBars.findIndex((b) => normalizeYmd(b) === date);
      }
      if (dayIdx < 0) {
        dayIdx = dailyBars.length - 1;
        date = normalizeYmd(dailyBars[dayIdx]);
      }
    }
    if (!date) date = normalizeYmd(Date.now());

    if (cutoff && date > normalizeYmd(cutoff.slice(0,8))) return;
    ST.open = true;
    ST.cutoff = cutoff;
    ST.isIndex = opts.isIndex ?? /^(sh000|sz399)/.test(sym);
    ST.market = market;
    ST.sym = sym;
    ST.code = code;
    ST.name = name;
    ST.date = date;
    ST.dailyBars = dailyBars;
    ST.dayIdx = dayIdx;
    ST.style = opts.style || "line";
    ST.onOpenKline = opts.onOpenKline || null;

    const el = ensureModalDom();
    el.querySelectorAll("[data-rp-style]").forEach((b) => b.classList.toggle("active", b.dataset.rpStyle === ST.style));
    el.classList.add("open");
    loadAndRender();
  }

  // =========================================================================
  // ATTACH TO ANY LIGHTWEIGHT-CHARTS DAILY WORKSTATION (06 / 07 / 08)
  // · Double-click on desktop
  // · Long-press (430ms) on mobile touch
  // · Auto-floating quick capsule button "看 MM-DD 分时" synced with crosshair!
  // =========================================================================
  function attachDailyChartReplay({ containerEl, mountEl, getChart, getContext }) {
    if (!containerEl || containerEl.dataset.replayBound === "1") return;
    containerEl.dataset.replayBound = "1";

    const targetEl = mountEl || containerEl.querySelector("#tvMainMount, #tmMainMount, #usMainMount") || containerEl;
    if (getComputedStyle(targetEl).position === "static") targetEl.style.position = "relative";

    let hoveredDate = "";
    let pillBtn = targetEl.querySelector(".lm-replay-pill") || containerEl.querySelector(".lm-replay-pill");
    if (!pillBtn) {
      pillBtn = document.createElement("button");
      pillBtn.type = "button";
      pillBtn.className = "lm-replay-pill";
      pillBtn.hidden = true;
      targetEl.appendChild(pillBtn);
    }

    let holdBadge = targetEl.querySelector(".lm-hold-hint");
    if (!holdBadge) {
      holdBadge = document.createElement("div");
      holdBadge.className = "lm-hold-hint";
      holdBadge.hidden = true;
      targetEl.appendChild(holdBadge);
    }

    const triggerOpen = (dateStr) => {
      const ctx = getContext?.();
      if (!ctx || !ctx.isDaily) return;
      const d = normalizeYmd(dateStr || hoveredDate || ctx.lastDate);
      if (!d) return;
      open({
        market: ctx.market,
        sym: ctx.sym,
        code: ctx.code,
        name: ctx.name,
        date: d,
        dailyBars: ctx.dailyBars,
        cutoff: ctx.cutoff,
        isIndex: ctx.isIndex,
        onOpenKline: ctx.onOpenKline
      });
    };

    pillBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      triggerOpen(hoveredDate);
    });

    const resolveDateAtX = (clientX) => {
      const chart = getChart?.();
      const ctx = getContext?.();
      if (!chart || !ctx || !ctx.isDaily || !ctx.dailyBars?.length) return "";
      const rect = targetEl.getBoundingClientRect();
      const x = clientX - rect.left;
      try {
        const logical = chart.timeScale().coordinateToLogical(x);
        if (logical != null && Number.isFinite(logical)) {
          const idx = Math.max(0, Math.min(ctx.dailyBars.length - 1, Math.round(logical)));
          return normalizeYmd(ctx.dailyBars[idx]);
        }
      } catch (_) {}
      return "";
    };

    // Desktop double-click on daily bar
    targetEl.addEventListener("dblclick", (e) => {
      if (e.target.closest("button, input, .tv-hud, .tv-zoom-float")) return;
      const ctx = getContext?.();
      if (!ctx?.isDaily) return;
      const d = resolveDateAtX(e.clientX) || hoveredDate;
      if (d) triggerOpen(d);
    });

    // Prevent native long-press browser context menu on daily chart canvas
    targetEl.addEventListener("contextmenu", (e) => {
      const ctx = getContext?.();
      if (ctx?.isDaily) e.preventDefault();
    });

    // Rock-solid Long-Press (Mobile Touch + Desktop Mouse) in CAPTURE phase
    let pressTimer = null, hintTimer = null, startX = 0, startY = 0, holdDate = "";
    const cancelPress = () => {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
      holdBadge.hidden = true;
    };

    const beginHold = (clientX, clientY, isTouch) => {
      const ctx = getContext?.();
      if (!ctx?.isDaily) return;
      startX = clientX;
      startY = clientY;
      holdDate = resolveDateAtX(clientX) || hoveredDate;
      if (!holdDate) return;
      cancelPress();
      hintTimer = setTimeout(() => {
        hintTimer = null;
        holdBadge.textContent = `长按查看 ${holdDate.slice(5)} 当日分时...`;
        holdBadge.hidden = false;
      }, 150);
      pressTimer = setTimeout(() => {
        pressTimer = null;
        holdBadge.hidden = true;
        const d = resolveDateAtX(startX) || holdDate || hoveredDate;
        if (d) {
          try { navigator.vibrate?.(20); } catch (_) {}
          triggerOpen(d);
        }
      }, isTouch ? 420 : 520);
    };

    targetEl.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { cancelPress(); return; }
      if (e.target.closest("button, input, .tv-hud, .tv-zoom-float")) return;
      beginHold(e.touches[0].clientX, e.touches[0].clientY, true);
    }, { capture: true, passive: true });
    targetEl.addEventListener("touchmove", (e) => {
      if ((!pressTimer && !hintTimer) || !e.touches.length) return;
      const dx = Math.abs(e.touches[0].clientX - startX);
      const dy = Math.abs(e.touches[0].clientY - startY);
      if (dx > 22 || dy > 22) cancelPress();
    }, { capture: true, passive: true });
    targetEl.addEventListener("touchend", cancelPress, { capture: true, passive: true });
    targetEl.addEventListener("touchcancel", cancelPress, { capture: true, passive: true });

    // Also allow desktop mouse long-press without drag (> 8px cancels so panning works seamlessly)
    targetEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || e.target.closest("button, input, .tv-hud, .tv-zoom-float")) return;
      beginHold(e.clientX, e.clientY, false);
    }, { capture: true });
    targetEl.addEventListener("mousemove", (e) => {
      if (!pressTimer && !hintTimer) return;
      if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) cancelPress();
    }, { capture: true });
    window.addEventListener("mouseup", cancelPress, { capture: true });

    // Expose crosshair sync callback so workstation can update the pill cleanly
    return {
      updateHoveredDate(ymd, isDaily) {
        hoveredDate = isDaily ? normalizeYmd(ymd) : "";
        if (hoveredDate) {
          pillBtn.hidden = false;
          pillBtn.textContent = `${hoveredDate.slice(5)} 分时`;
          pillBtn.title = `查看 ${hoveredDate} 当日历史分时回放（长按或双击任意日K均可触发）`;
        } else {
          pillBtn.hidden = true;
        }
      }
    };
  }

  window.LongMaiReplay = {
    open,
    close,
    attachDailyChartReplay,
    VERSION: "28.0"
  };
})();
