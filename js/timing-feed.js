/* ============================================================================
 * 龙脉 LongMai v28.0 · A股每日择时时间轴 (Scroll-Tracked Daily Timing Feed)
 * · 「滑到哪儿就在哪儿」：顶部吸顶日期定位锚点 + 迷你日期条随滚动实时同步
 * · 100% 真实历史日K计算最近 30 个交易日：
 *   1. 三大核心指数（上证 / 全A / 创业板 + 科创50）× MA5/MA10/前低/RSI12(CM)
 *   2. 三大核心择时指标（两市绝对成交额四档 / 双温度计四象限·昨成交前十×热股前十 / RSI12超跌与强弱转换）
 *   3. 六大阶段定性 + 超醒目「是否共振」大印章 + 「是否反包」判定 + 建议仓位
 *   4. 点击任意一天展开「昨成交前十逐股明细」，再点个股/指数直开「当日历史分时回放」
 * ============================================================================ */
(function () {
  "use strict";

  const ARCHIVE_KEY = "lm_timing_top10_archive_v1";

  // Fallback high-liquidity A-share heavyweight roster (only used if live EM top-turnover JSONP is blocked)
  const FALLBACK_HEAVIES = [
    ["sz300308", "中际旭创"], ["sz300502", "新易盛"], ["sz300750", "宁德时代"], ["sh688256", "寒武纪"],
    ["sz300059", "东方财富"], ["sh600519", "贵州茅台"], ["sh601138", "工业富联"], ["sh688981", "中芯国际"],
    ["sh688041", "海光信息"], ["sz002594", "比亚迪"], ["sh600030", "中信证券"], ["sz000063", "中兴通讯"],
    ["sz300394", "天孚通信"], ["sz002463", "沪电股份"], ["sz002371", "北方华创"], ["sh601899", "紫金矿业"],
    ["sh688008", "澜起科技"], ["sh603986", "兆易创新"], ["sz002475", "立讯精密"], ["sz002384", "东山精密"],
    ["sh601318", "中国平安"], ["sz000333", "美的集团"], ["sh603259", "药明康德"], ["sz000977", "浪潮信息"],
    ["sz002230", "科大讯飞"], ["sh600111", "北方稀土"], ["sh600418", "江淮汽车"], ["sz000158", "常山北明"]
  ];

  const ST = {
    mounted: false,
    host: null,
    loading: false,
    days: [],         // newest first (30 trading days)
    expanded: new Set(),
    filter: "all",    // "all" | "resonance" | "oversold" | "fanbao"
    layout: "list",   // "list" (high-density scannable default!) | "card"
    activeYmd: "",
    observer: null,
    scrollBound: false,
    indexBarsMap: {}  // sym -> full daily bars for Replay day-stepping
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  async function fetchJsonSafe(url, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  function jsonpOnce(url, timeoutMs = 4500) {
    return new Promise((resolve, reject) => {
      const cb = `_lmTfCb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
      const s = document.createElement("script");
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        try { delete window[cb]; } catch (_) { window[cb] = undefined; }
        s.remove();
      };
      const timer = setTimeout(() => { cleanup(); reject(new Error("timeout")); }, timeoutMs);
      window[cb] = (data) => { clearTimeout(timer); cleanup(); resolve(data); };
      s.onerror = () => { clearTimeout(timer); cleanup(); reject(new Error("jsonp err")); };
      s.src = `${url}${url.includes("?") ? "&" : "?"}cb=${cb}`;
      document.head.appendChild(s);
    });
  }

  async function fetchQqDaily(sym, count = 110) {
    const url = `https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=${encodeURIComponent(sym)},day,,,${count},qfq`;
    const j = await fetchJsonSafe(url, 8000);
    const d = j?.data?.[sym] || {};
    const arr = d.qfqday || d.day || [];
    const out = [];
    for (const r of arr) {
      if (!Array.isArray(r) || r.length < 6) continue;
      const date = String(r[0] || "").slice(0, 10);
      const o = parseFloat(r[1]), c = parseFloat(r[2]), h = parseFloat(r[3]), l = parseFloat(r[4]);
      const v = parseFloat(r[5]) || 0;
      const amtWan = parseFloat(r[8]) || 0; // Tencent field[8] is turnover in 万元 (10,000 yuan)
      if (!date || !Number.isFinite(c) || c <= 0) continue;
      out.push({
        date, time: date, o, h, l, c, v,
        amtYi: amtWan > 0 ? amtWan / 1e4 : (v * c * 100) / 1e8 // fallback estimate in 亿元
      });
    }
    return out;
  }

  // Exact CM=(O+C)/2 Wilder RSI(12)
  function calcRsi12CM(bars) {
    const N = 12;
    const out = new Array(bars.length).fill(null);
    if (bars.length < 3) return out;
    const cm = bars.map((b) => (b.o + b.c) / 2);
    let avgU = 0, avgD = 0;
    for (let i = 1; i < bars.length; i++) {
      const diff = cm[i] - cm[i - 1];
      const u = diff > 0 ? diff : 0;
      const d = diff < 0 ? -diff : 0;
      if (i === 1) { avgU = u; avgD = d; }
      else {
        avgU = (avgU * (N - 1) + u) / N;
        avgD = (avgD * (N - 1) + d) / N;
      }
      if (i >= N) {
        const tot = avgU + avgD;
        out[i] = tot > 1e-12 ? (avgU / tot) * 100 : 50;
      }
    }
    return out;
  }

  function calcMA(bars, p) {
    const out = new Array(bars.length).fill(null);
    let sum = 0;
    for (let i = 0; i < bars.length; i++) {
      sum += bars[i].c;
      if (i >= p) sum -= bars[i - p].c;
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  }

  function weekdayCn(ymd) {
    const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12, 0, 0));
    return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][dt.getUTCDay()] || "";
  }

  function loadTop10Archive() {
    try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "{}"); } catch { return {}; }
  }
  function saveTop10Archive(ymd, list) {
    if (!ymd || !Array.isArray(list) || list.length < 5) return;
    try {
      const map = loadTop10Archive();
      map[ymd] = list.slice(0, 10).map((x) => ({
        sym: x.sym, code: x.code, name: x.name, prevAmtYi: +x.prevAmtYi.toFixed(1), pct: +x.pct.toFixed(2), close: +x.close.toFixed(2)
      }));
      const keys = Object.keys(map).sort().slice(-45);
      const trimmed = {};
      keys.forEach((k) => { trimmed[k] = map[k]; });
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(trimmed));
    } catch (_) {}
  }

  // Gather candidate Top-28 A-share turnover heavyweights for true daily Top-10 back-calculation
  async function getTurnoverCandidates() {
    const seen = new Map();
    const add = (sym, name) => {
      if (!sym || seen.has(sym)) return;
      seen.set(sym, { sym, code: sym.slice(2), name: name || sym.slice(2) });
    };

    // 1. First reuse LM18 live constituents if available
    try {
      const lm18 = window.LM18;
      const amtItems = [
        ...(lm18?.amtVariants?.today?.constituents || []),
        ...(lm18?.amtVariants?.yesterday?.constituents || []),
        ...(lm18?.items?.find?.((x) => x.def?.id === "syn_top_amt")?.constituents || [])
      ];
      amtItems.forEach((c) => {
        if (c?.sym) add(c.sym, c.name);
        else if (c?.code) {
          const d = String(c.code).replace(/\D/g, "");
          if (d.length === 6) add((d.startsWith("6") ? "sh" : "sz") + d, c.name);
        }
      });
    } catch (_) {}

    // 2. Try live Eastmoney top-30 A-share turnover ranking (JSONP)
    if (seen.size < 22) {
      try {
        const j = await jsonpOnce("https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=32&po=1&np=1&ut=bd1d9ddb04089700cf9c27f6f7426281&fltt=2&invt=2&fid=f6&fs=m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23&fields=f12,f13,f14,f6", 4000);
        const diff = j?.data?.diff || [];
        diff.forEach((row) => {
          const code = String(row.f12 || "");
          if (code.length !== 6) return;
          const pref = String(row.f13) === "1" ? "sh" : "sz";
          add(pref + code, row.f14);
        });
      } catch (_) {}
    }

    // 3. Top up with fallback heavyweights up to 28 symbols
    for (const [sym, name] of FALLBACK_HEAVIES) {
      if (seen.size >= 28) break;
      add(sym, name);
    }
    return Array.from(seen.values()).slice(0, 28);
  }

  function buildIndexStatsMap(bars) {
    const ma5 = calcMA(bars, 5);
    const ma10 = calcMA(bars, 10);
    const rsi12 = calcRsi12CM(bars);
    const map = new Map();
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const prev = i > 0 ? bars[i - 1] : null;
      const pct = prev && prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0;
      const m5 = ma5[i], m5Prev = i > 0 ? ma5[i - 1] : null;
      const m10 = ma10[i];
      const slope = (m5 != null && m5Prev != null) ? (m5 > m5Prev * 1.0002 ? "↑" : (m5 < m5Prev * 0.9998 ? "↓" : "→")) : "→";
      const aboveMa5 = m5 != null ? b.c >= m5 : false;
      const aboveMa10 = m10 != null ? b.c >= m10 : false;
      const heldPrevLow = prev ? b.l >= prev.l * 0.9995 : true;
      // Fanbao check: prev day was down (< -0.35% or red-to-green bearish body) and today closes above prev open/high-mid
      const prevWeak = prev ? (prev.c < prev.o || (i > 1 && prev.c < bars[i - 2].c * 0.996)) : false;
      const isFanbao = prevWeak && b.c > b.o && prev && b.c >= Math.max(prev.o, prev.c * 1.004);
      map.set(b.date, {
        date: b.date, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, amtYi: b.amtYi,
        pct, ma5: m5, ma10: m10, slope, aboveMa5, aboveMa10, heldPrevLow, isFanbao,
        rsi12: rsi12[i], prevClose: prev?.c || b.o
      });
    }
    return map;
  }

  async function loadAllData() {
    if (ST.loading) return;
    ST.loading = true;
    renderLoading();

    try {
      // 1. Fetch core indices in parallel (110 trading days for accurate RSI12/MA10)
      const [shBars, szBars, allABars, cybBars, kcBars, zz500Bars] = await Promise.all([
        fetchQqDaily("sh000001", 110),
        fetchQqDaily("sz399001", 110),
        fetchQqDaily("sz399317", 110), // 国证A指 (全A)
        fetchQqDaily("sz399006", 110), // 创业板指
        fetchQqDaily("sh000688", 110), // 科创50
        fetchQqDaily("sh000905", 110)  // 中证500
      ]);

      ST.indexBarsMap = {
        sh000001: shBars, sz399317: allABars, sz399006: cybBars, sh000688: kcBars, sh000905: zz500Bars
      };

      const shMap = buildIndexStatsMap(shBars);
      const szMap = buildIndexStatsMap(szBars);
      const allAMap = buildIndexStatsMap(allABars);
      const cybMap = buildIndexStatsMap(cybBars);
      const kcMap = buildIndexStatsMap(kcBars);
      const zz500Map = buildIndexStatsMap(zz500Bars);

      // 2. Hydrate Top-28 turnover heavyweights in parallel (65D daily) for true daily 昨成交前十
      const candidates = await getTurnoverCandidates();
      const stockSeries = await Promise.all(candidates.map(async (c) => {
        try {
          const bars = await fetchQqDaily(c.sym, 65);
          const ma5 = calcMA(bars, 5);
          const byDate = new Map();
          bars.forEach((b, idx) => {
            const prev = idx > 0 ? bars[idx - 1] : null;
            byDate.set(b.date, {
              ...b,
              ma5: ma5[idx],
              aboveMa5: ma5[idx] != null ? b.c >= ma5[idx] : false,
              prevClose: prev?.c || b.o,
              pct: prev && prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0
            });
          });
          return { ...c, bars, byDate };
        } catch {
          return { ...c, bars: [], byDate: new Map() };
        }
      }));

      // 3. Also grab 同花顺热股前十 synthetic daily bars from LM18 if hydrated
      const hotBars = window.LM18?.items?.find?.((x) => x.def?.id === "syn_ths_hot")?.bars || [];
      const hotMap = hotBars.length ? buildIndexStatsMap(hotBars.map((b) => ({
        date: String(b.date || b.time || "").slice(0, 10),
        o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0, amtYi: 0
      }))) : new Map();

      // 4. Compute synthetic 昨成交前十 index curve over last 45 trading days so we know its MA5 & new-low!
      const allDates = shBars.map((b) => b.date);
      const windowDates = allDates.slice(-45);
      const ydayTopMap = new Map();
      const archive = loadTop10Archive();
      let synIdxVal = 1000;
      const synSeries = [];

      for (let i = 1; i < windowDates.length; i++) {
        const d = windowDates[i];
        const prevD = windowDates[i - 1];
        const ranked = [];
        for (const s of stockSeries) {
          const cur = s.byDate.get(d);
          const prv = s.byDate.get(prevD);
          if (!cur || !prv) continue;
          ranked.push({
            sym: s.sym, code: s.code, name: s.name,
            prevAmtYi: prv.amtYi,
            curAmtYi: cur.amtYi,
            pct: cur.pct,
            close: cur.c,
            aboveMa5: cur.aboveMa5,
            bars: s.bars
          });
        }
        ranked.sort((a, b) => b.prevAmtYi - a.prevAmtYi);
        let top10 = ranked.slice(0, 10);
        // Prefer archived exact market-wide top10 if saved for that day (merge live bars if present)
        if (archive[d]?.length >= 8 && i < windowDates.length - 1) {
          const byCode = new Map(ranked.map((x) => [x.code, x]));
          top10 = archive[d].map((a) => byCode.get(a.code) || { ...a, curAmtYi: a.prevAmtYi, aboveMa5: false, bars: [] });
        }
        const avgPct = top10.length ? top10.reduce((s, x) => s + x.pct, 0) / top10.length : 0;
        const redCnt = top10.filter((x) => x.pct > 0.01).length;
        const greenCnt = top10.filter((x) => x.pct < -0.01).length;
        const above5Cnt = top10.filter((x) => x.aboveMa5).length;
        synIdxVal = synIdxVal * (1 + avgPct / 100);
        synSeries.push({ date: d, c: synIdxVal, avgPct, redCnt, greenCnt, above5Cnt, top10 });
      }
      // Archive latest trading day's Top-10 automatically
      if (synSeries.length) {
        const latest = synSeries[synSeries.length - 1];
        saveTop10Archive(latest.date, latest.top10);
      }
      const synMa5 = calcMA(synSeries, 5);
      synSeries.forEach((row, idx) => {
        const m5 = synMa5[idx];
        const recentMin = idx >= 5 ? Math.min(...synSeries.slice(Math.max(0, idx - 10), idx).map((x) => x.c)) : row.c;
        ydayTopMap.set(row.date, {
          ...row,
          ma5: m5,
          aboveMa5: m5 != null ? row.c >= m5 : row.above5Cnt >= 6,
          isNewLow: row.c < recentMin
        });
      });

      // 5. Assemble Last 30 Trading Days (newest first!) with FULL 3-Index × 3-Indicator × Resonance × 6-Stage Logic
      const targetDates = allDates.slice(-30);
      const dayRecords = [];

      // Pre-compute consecutive days below 2万亿 across full shBars/szBars
      const below2StreakByDate = new Map();
      let streak = 0;
      for (const d of allDates) {
        const shAmt = shMap.get(d)?.amtYi || 0;
        const szAmt = szMap.get(d)?.amtYi || 0;
        const totWanYi = (shAmt + szAmt) / 1e4;
        if (totWanYi > 0 && totWanYi < 2.0) streak += 1;
        else if (totWanYi >= 2.0) streak = 0;
        below2StreakByDate.set(d, streak);
      }

      for (let idx = 0; idx < targetDates.length; idx++) {
        const d = targetDates[idx];
        const prevD = idx > 0 ? targetDates[idx - 1] : allDates[allDates.indexOf(d) - 1];
        const sh = shMap.get(d);
        if (!sh) continue;
        const sz = szMap.get(d);
        const allA = allAMap.get(d) || sh;
        const cyb = cybMap.get(d) || sh;
        const kc = kcMap.get(d) || cyb;
        const zz500 = zz500Map.get(d) || allA;

        // Exact two-market turnover (万亿)
        const shAmtYi = sh.amtYi || 0;
        const szAmtYi = sz?.amtYi || 0;
        const totYi = shAmtYi + szAmtYi;
        const totWanYi = totYi / 1e4;
        const prevTotYi = (shMap.get(prevD)?.amtYi || 0) + (szMap.get(prevD)?.amtYi || 0);
        const deltaYi = prevTotYi > 0 ? (totYi - prevTotYi) : 0;
        const streakBelow2 = below2StreakByDate.get(d) || 0;

        // Volume tier (exact 4-tier discipline)
        let volTier = { level: 0, label: "2万亿以下 · 休息", short: "地量休息", tone: "bad", pctBar: Math.min(100, (totWanYi / 3.2) * 100) };
        if (totWanYi >= 2.95) volTier = { level: 3, label: "近3万亿 · 大主线级别", short: "大主线量能", tone: "bull", pctBar: 100 };
        else if (totWanYi >= 2.5) volTier = { level: 2, label: "2.5万亿+ · 容量重仓", short: "容量重仓", tone: "bull", pctBar: Math.min(96, (totWanYi / 3.2) * 100) };
        else if (totWanYi >= 2.0) volTier = { level: 1, label: "2–2.5万亿 · 局部机会", short: "局部轻仓", tone: "warn", pctBar: Math.min(78, (totWanYi / 3.2) * 100) };

        // Dual Thermometers (昨成交前十 × 热股前十)
        const ydayTop = ydayTopMap.get(d) || { avgPct: 0, redCnt: 5, greenCnt: 5, aboveMa5: false, isNewLow: false, top10: [] };
        const hot = hotMap.get(d) || null;
        const amtStrong = !!ydayTop.aboveMa5;
        // If hot synthetic history not yet loaded for older dates, proxy short-term sentiment using 全A/创业板 relative strength + MA5
        const hotStrong = hot ? !!hot.aboveMa5 : (allA.aboveMa5 && allA.pct >= sh.pct);
        const hotPct = hot ? hot.pct : allA.pct;
        const hotRsi = hot?.rsi12 ?? allA.rsi12;

        let thermo = { quad: "弱 × 弱", title: "双弱阴跌 · 直接休息", tone: "bad", desc: "容量大票与人气热股均在5日线下，空仓休息为主" };
        if (amtStrong && hotStrong) thermo = { quad: "强 × 强", title: "双温度计同频 · 最高级别", tone: "bull", desc: "昨成交前十与人气热股齐站5日线上，容量与人气全面共振" };
        else if (amtStrong && !hotStrong) thermo = { quad: "强 × 弱", title: "容量主导 · 做中军", tone: "info", desc: "大成交中军在5日线上走强，短线情绪偏弱，聚焦核心容量票" };
        else if (!amtStrong && hotStrong) thermo = { quad: "弱 × 强", title: "小票活跃 · 轻仓情绪", tone: "warn", desc: "大票承压、题材情绪回暖，轻仓参与高辨识度方向" };

        // AllA vs SH comparison (普涨真强 vs 权重护盘)
        const breadDiff = allA.pct - sh.pct;
        const weightGuard = sh.pct >= allA.pct + 0.35 && allA.pct < 0.3;
        const breadLabel = breadDiff >= 0.25 ? "全A强于上证 · 普涨真强" : (weightGuard ? "上证强于全A · 谨防权重护盘" : "上证与全A基本同步");

        // Oversold check (RSI12 < 30)
        const minRsi = Math.min(sh.rsi12 ?? 50, allA.rsi12 ?? 50, cyb.rsi12 ?? 50, kc.rsi12 ?? 50);
        const isOversold = (sh.rsi12 != null && sh.rsi12 < 30) || (allA.rsi12 != null && allA.rsi12 < 30) || (cyb.rsi12 != null && cyb.rsi12 < 28);
        const isVolExpand = totWanYi >= 2.0 && deltaYi > 800;

        // Resonance verdict (核心「是否共振」判定：指数放量站上10日线 + 两市≥2万亿 + 温度计配合 + 非纯护盘)
        const idxAbove10 = (sh.aboveMa10 && allA.aboveMa10) || (allA.aboveMa10 && cyb.aboveMa10);
        const idxAbove5 = sh.aboveMa5 || allA.aboveMa5;
        const fullResonance = idxAbove10 && totWanYi >= 2.0 && (amtStrong || hotStrong) && !weightGuard;
        const partialResonance = !fullResonance && idxAbove5 && (totWanYi >= 2.0 || amtStrong || hotStrong);

        // Fanbao verdict
        const marketFanbao = sh.isFanbao || allA.isFanbao || cyb.isFanbao;
        const prevDayRec = dayRecords[dayRecords.length - 1];

        // 6-Stage Classification (严格对应手册六阶段)
        let stage = { num: "①", name: "主跌防守", tone: "bad", pos: "0% 空仓", color: "#EF4444" };
        let verdict = "指数位于 5 日线下方且量能不足，严格空仓休息，不解难题。";

        if (fullResonance) {
          const prevRes = prevDayRec?.resonance?.code === "YES";
          if (!prevRes) {
            stage = { num: "③", name: "共振启动 · 爆发日", tone: "bull", pos: totWanYi >= 2.5 ? "70–100%" : "50–70%", color: "#10B981" };
            verdict = `放量站稳 10 日共振线（${totWanYi.toFixed(2)}万亿）+ 温度计「${thermo.quad}」，属于标准共振爆发日，聚焦主线中军/ETF上仓。`;
          } else if (sh.pct < 0 || allA.pct < -0.3) {
            stage = { num: "④", name: "首次分歧 · 去弱留强", tone: "info", pos: "50–70%", color: "#3B82F6" };
            verdict = `共振后出现健康分歧换手（${totWanYi.toFixed(2)}万亿），是调仓与去弱留强窗口，看前排谁抗跌。`;
          } else {
            stage = { num: "⑤", name: "主升持有 · 守5日线", tone: "bull", pos: "70–90%", color: "#10B981" };
            verdict = `指数与量能全面共振（${totWanYi.toFixed(2)}万亿 · ${thermo.quad}），主升阶段不盯分时杂波，守 5 日线 + 3日新高持有。`;
          }
        } else if (prevDayRec && ["③", "④", "⑤"].includes(prevDayRec.stage.num) && (!sh.aboveMa5 || !allA.aboveMa5) && (sh.rsi12 > 58 || totWanYi >= 2.2)) {
          stage = { num: "⑥", name: "尾声转势 · 控仓兑现", tone: "warn", pos: "0–20%", color: "#F59E0B" };
          verdict = `高位放量滞涨或跌破 5 日生命线且未能反包，注意中位股亏钱效应扩散，逢高减仓防守。`;
        } else if (isOversold || (partialResonance && totWanYi < 2.0)) {
          stage = { num: "②", name: "超跌筑底 · 磨底观察", tone: "warn", pos: "0–20%", color: "#F59E0B" };
          verdict = isOversold
            ? `RSI12 已探超跌区（最低 ${minRsi.toFixed(1)}<30），底部通常需磨 1–2 周，不抄第一口底，等放量站上 5/10 日线共振。`
            : `初站 5 日线但两市仅 ${totWanYi.toFixed(2)} 万亿（缩量反弹不追），观察能否放量突破 10 日共振线。`;
        } else if (partialResonance) {
          stage = { num: "②", name: "局部修复 · 待10日共振", tone: "info", pos: "20–40%", color: "#38BDF8" };
          verdict = `指数初站 5 日线且量能达 ${totWanYi.toFixed(2)} 万亿，但尚未全面站稳 10 日共振线，轻仓试错主线抗跌方向。`;
        } else {
          stage = { num: "①", name: "主跌 / 弱势防守", tone: "bad", pos: "0% 空仓", color: "#EF4444" };
          verdict = `指数受压 5 日线（${sh.slope}）+ 两市 ${totWanYi.toFixed(2)} 万亿${streakBelow2 >= 3 ? `（已连续 ${streakBelow2} 日低于 2 万亿）` : ""} + 双温度计「${thermo.quad}」，严格空仓休息。`;
        }

        const resonance = fullResonance
          ? { code: "YES", label: "⚡ 满足共振", sub: "指数×量能×温度计同频", cls: "is-yes" }
          : (partialResonance
            ? { code: "PART", label: "🟡 局部试错", sub: "未全面共振·控仓", cls: "is-part" }
            : { code: "NO", label: "🛑 未共振", sub: "空仓防守·不解难题", cls: "is-no" });

        // Key signal pills
        const signals = [];
        if (isOversold) signals.push({ txt: `RSI12超跌 (${minRsi.toFixed(1)})`, cls: "sig-red" });
        if (marketFanbao) signals.push({ txt: "✔ 阳线反包", cls: "sig-bull" });
        if (sh.aboveMa10 && allA.aboveMa10) signals.push({ txt: "站稳10日共振线", cls: "sig-bull" });
        else if (sh.aboveMa5 || allA.aboveMa5) signals.push({ txt: "初站5日生命线", cls: "sig-info" });
        else signals.push({ txt: "受压5日线下", cls: "sig-bad" });
        if (sh.heldPrevLow) signals.push({ txt: "守住前低", cls: "sig-muted" });
        else signals.push({ txt: "跌破前低", cls: "sig-bad" });
        if (weightGuard) signals.push({ txt: "⚠ 权重护盘警惕", cls: "sig-warn" });
        if (isVolExpand) signals.push({ txt: "放量进攻", cls: "sig-bull" });

        dayRecords.push({
          date: d,
          weekday: weekdayCn(d),
          sh, allA, cyb, kc, zz500,
          totWanYi, shAmtYi, szAmtYi, deltaYi, streakBelow2, volTier,
          ydayTop, hotPct, hotRsi, hotStrong, amtStrong, thermo,
          breadLabel, weightGuard, isOversold, minRsi,
          marketFanbao, resonance, stage, verdict, signals
        });
      }

      ST.days = dayRecords.reverse(); // Newest trading day at top!
      if (ST.days.length) {
        ST.activeYmd = ST.days[0].date;
        ST.expanded.clear();
        if (ST.layout === "card") ST.expanded.add(ST.days[0].date);
      }
    } catch (err) {
      if (ST.host) {
        ST.host.innerHTML = `<div class="tmf-err">每日择时流数据加载异常：${esc(err?.message || "网络超时")} <button type="button" class="tv-ico-btn" data-tmf-reload="1">↻ 重试</button></div>`;
      }
    } finally {
      ST.loading = false;
      if (ST.days.length) renderFeed();
    }
  }

  function renderLoading() {
    if (!ST.host) return;
    ST.host.innerHTML = `
      <div class="tmf-loading-card">
        <div class="tmf-spin"></div>
        <div><b>正在实时计算近 30 个交易日大势择时时间轴...</b></div>
        <div class="tmf-loading-sub">同步上证 / 全A / 创业板 / 科创50 · 沪深两市精确成交额 · 昨成交前十每日动态重排 · RSI12 与共振判定</div>
      </div>
    `;
  }

  function getFilteredDays() {
    if (ST.filter === "resonance") return ST.days.filter((d) => d.resonance.code === "YES" || d.resonance.code === "PART");
    if (ST.filter === "oversold") return ST.days.filter((d) => d.isOversold);
    if (ST.filter === "fanbao") return ST.days.filter((d) => d.marketFanbao);
    return ST.days;
  }

  function fmtPct(v) {
    if (!Number.isFinite(v)) return "--";
    return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
  }

  function renderIndexMiniCard(label, sym, st) {
    const up = st.pct >= 0;
    const rsi = st.rsi12;
    const rsiLow = rsi != null && rsi < 30;
    const rsiHigh = rsi != null && rsi > 70;
    return `
      <div class="tmf-idx-card ${up ? "is-up" : "is-dn"}" data-tmf-idx-replay="${sym}" title="点击查看 ${label} 当日历史分时图">
        <div class="tmf-idx-top">
          <span class="tmf-idx-name">${label}</span>
          <span class="tmf-idx-ma ${st.aboveMa5 ? "ok" : "bad"}">${st.aboveMa5 ? "5日上" : "5日下"}${st.slope}</span>
        </div>
        <div class="tmf-idx-val-row">
          <b class="tmf-idx-pct">${fmtPct(st.pct)}</b>
          <span class="tmf-idx-px">${st.c.toFixed(st.c >= 1000 ? 1 : 2)}</span>
        </div>
        <div class="tmf-idx-bot">
          <span class="tmf-idx-tag ${st.aboveMa10 ? "ok" : ""}">10日${st.aboveMa10 ? "上" : "下"}</span>
          <span class="tmf-idx-rsi ${rsiLow ? "is-low" : (rsiHigh ? "is-hi" : "")}">RSI ${rsi != null ? rsi.toFixed(1) : "--"}${rsiLow ? "超跌" : ""}</span>
        </div>
      </div>
    `;
  }

  function renderDayCard(rec, idx) {
    const isExp = ST.expanded.has(rec.date);
    const deltaSign = rec.deltaYi >= 0 ? "+" : "";
    const deltaCls = rec.deltaYi >= 0 ? "is-up" : "is-dn";
    const yTop = rec.ydayTop;
    const topRows = (yTop.top10 || []).map((s, i) => `
      <tr class="tmf-t10-row" data-tmf-stock-replay="${esc(s.sym)}" data-tmf-stock-name="${esc(s.name)}" data-tmf-date="${esc(rec.date)}">
        <td class="c-rk">${i + 1}</td>
        <td class="c-nm"><b>${esc(s.name)}</b><small>${esc(s.code)}</small></td>
        <td class="c-amt">${s.prevAmtYi.toFixed(1)}亿</td>
        <td class="c-pct ${s.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(s.pct)}</td>
        <td class="c-ma"><span class="tmf-mini-pill ${s.aboveMa5 ? "ok" : "bad"}">${s.aboveMa5 ? "5日上" : "5日下"}</span></td>
        <td class="c-act"><span class="tmf-rp-chip">📈 分时</span></td>
      </tr>
    `).join("");

    return `
      <article class="tmf-card tone-${rec.stage.tone} ${isExp ? "is-expanded" : ""}" data-tmf-day="${rec.date}" id="tmf-day-${rec.date}">
        <div class="tmf-card-head" data-tmf-toggle="${rec.date}">
          <div class="tmf-ch-left">
            <div class="tmf-date-big">${rec.date.slice(5)} <span class="tmf-wk">${rec.weekday}</span>${idx === 0 ? `<span class="tmf-latest-tag">最新</span>` : ""}</div>
            <div class="tmf-stage-row">
              <span class="tmf-stage-pill tone-${rec.stage.tone}">${rec.stage.num} ${rec.stage.name}</span>
              <span class="tmf-pos-pill">仓位 ${rec.stage.pos}</span>
              ${rec.marketFanbao ? `<span class="tmf-fb-pill">✔ 阳线反包</span>` : ""}
            </div>
          </div>
          <div class="tmf-ch-right">
            <div class="tmf-res-stamp ${rec.resonance.cls}">
              <b>${rec.resonance.label}</b>
              <span>${rec.resonance.sub}</span>
            </div>
          </div>
        </div>

        <!-- 三大核心指数 + 科创50副标 -->
        <div class="tmf-sec-lbl">
          <span>三大核心指数 · 5/10日线与RSI12</span>
          <span class="tmf-bread-tag ${rec.weightGuard ? "is-warn" : ""}">${rec.breadLabel}</span>
        </div>
        <div class="tmf-idx-grid">
          ${renderIndexMiniCard("上证指数", "sh000001", rec.sh)}
          ${renderIndexMiniCard("全A指数", "sz399317", rec.allA)}
          ${renderIndexMiniCard("创业板指", "sz399006", rec.cyb)}
        </div>
        <div class="tmf-sub-idx-row">
          <button type="button" class="tmf-sub-chip" data-tmf-idx-replay="sh000688" data-tmf-date="${rec.date}">科创50 <b class="${rec.kc.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.kc.pct)}</b> · 5日${rec.kc.aboveMa5 ? "上" : "下"} · RSI ${rec.kc.rsi12 != null ? rec.kc.rsi12.toFixed(0) : "--"}</button>
          <button type="button" class="tmf-sub-chip" data-tmf-idx-replay="sh000905" data-tmf-date="${rec.date}">中证500 <b class="${rec.zz500.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.zz500.pct)}</b> · 先行锚</button>
        </div>

        <!-- 三大核心择时指标 -->
        <div class="tmf-sec-lbl"><span>三大核心择时指标</span><span>点指数或展开明细可看当日分时</span></div>
        <div class="tmf-ind-grid">
          <!-- 指标1：两市成交额四档 -->
          <div class="tmf-ind-box">
            <div class="tmf-ib-head">
              <span class="tmf-ib-k">① 两市成交额</span>
              <span class="tmf-ib-badge tone-${rec.volTier.tone}">${rec.volTier.short}</span>
            </div>
            <div class="tmf-ib-main">
              <b>${rec.totWanYi.toFixed(2)}万亿</b>
              <span class="${deltaCls}">${deltaSign}${Math.round(rec.deltaYi)}亿</span>
            </div>
            <div class="tmf-vol-meter">
              <div class="tmf-vol-fill tone-${rec.volTier.tone}" style="width:${rec.volTier.pctBar.toFixed(0)}%;"></div>
              <i class="tmf-vol-mark" style="left:62.5%;" title="2万亿门槛"></i>
              <i class="tmf-vol-mark" style="left:78.1%;" title="2.5万亿重仓线"></i>
            </div>
            <div class="tmf-ib-foot">
              <span>沪${Math.round(rec.shAmtYi)}亿 / 深${Math.round(rec.szAmtYi)}亿</span>
              ${rec.streakBelow2 >= 2 ? `<b class="is-warn-txt">连续${rec.streakBelow2}日&lt;2万亿</b>` : `<span>${rec.volTier.label}</span>`}
            </div>
          </div>

          <!-- 指标2：双温度计四象限 (昨成交前十 × 热股前十) -->
          <div class="tmf-ind-box">
            <div class="tmf-ib-head">
              <span class="tmf-ib-k">② 双温度计</span>
              <span class="tmf-ib-badge tone-${rec.thermo.tone}">${rec.thermo.quad}</span>
            </div>
            <div class="tmf-thermo-rows">
              <div class="tmf-th-line">
                <span>昨成交前十</span>
                <b class="${yTop.avgPct >= 0 ? "is-up" : "is-dn"}">${fmtPct(yTop.avgPct)}</b>
                <small>${yTop.redCnt}红/${yTop.greenCnt}绿 · ${rec.amtStrong ? "5日上" : "5日下"}</small>
              </div>
              <div class="tmf-th-line">
                <span>热股温度锚</span>
                <b class="${rec.hotPct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.hotPct)}</b>
                <small>${rec.hotStrong ? "5日上" : "5日下"} · RSI ${rec.hotRsi != null ? rec.hotRsi.toFixed(0) : "--"}</small>
              </div>
            </div>
            <div class="tmf-ib-foot"><span>${rec.thermo.title}</span></div>
          </div>

          <!-- 指标3：浮筹风险系数 RSI12 & 关键信号灯 -->
          <div class="tmf-ind-box">
            <div class="tmf-ib-head">
              <span class="tmf-ib-k">③ 风险系数(RSI12) &amp; 信号</span>
              <span class="tmf-ib-badge ${rec.isOversold ? "tone-bad" : "tone-info"}">${rec.isOversold ? "超跌红区" : "常态"}</span>
            </div>
            <div class="tmf-sig-pills">
              ${rec.signals.map((s) => `<span class="tmf-sig-pill ${s.cls}">${s.txt}</span>`).join("")}
            </div>
            <div class="tmf-ib-foot">
              <span>上证 ${rec.sh.rsi12 != null ? rec.sh.rsi12.toFixed(1) : "--"} · 全A ${rec.allA.rsi12 != null ? rec.allA.rsi12.toFixed(1) : "--"} · 创 ${rec.cyb.rsi12 != null ? rec.cyb.rsi12.toFixed(1) : "--"}</span>
            </div>
          </div>
        </div>

        <!-- 一句话纪律结论 + 展开/收起按钮 -->
        <div class="tmf-verdict-bar" data-tmf-toggle="${rec.date}">
          <span class="tmf-verdict-txt"><b>纪律结论：</b>${esc(rec.verdict)}</span>
          <span class="tmf-exp-btn">${isExp ? "收起明细 ▲" : "昨成交前十 &amp; 分时明细 ▼"}</span>
        </div>

        <!-- 可展开：昨成交前十逐股明细 + 当日历史分时直达 + 复制复盘表 -->
        <div class="tmf-drawer" ${isExp ? "" : "hidden"}>
          <div class="tmf-dr-tools">
            <span class="tmf-dr-title">⏳ ${rec.date} 昨日成交前十 · 当日实时溢价明细（点行直接看当日历史分时）</span>
            <div class="tmf-dr-btns">
              <button type="button" class="tmf-act-btn" data-tmf-idx-replay="sh000001" data-tmf-date="${rec.date}">📈 上证当日分时</button>
              <button type="button" class="tmf-act-btn" data-tmf-idx-replay="sz399006" data-tmf-date="${rec.date}">📈 创业板分时</button>
              <button type="button" class="tmf-act-btn" data-tmf-copy="${rec.date}">📋 复制当日复盘</button>
            </div>
          </div>
          <div class="tmf-t10-wrap">
            <table class="tmf-t10-tbl">
              <thead>
                <tr><th>#</th><th>标的</th><th>昨成交额</th><th>当日涨跌</th><th>5日线</th><th>历史分时</th></tr>
              </thead>
              <tbody>${topRows || `<tr><td colspan="6" style="text-align:center;color:var(--ink-3);padding:12px;">暂无成分股明细</td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </article>
    `;
  }

  function buildDayMarkdown(rec) {
    const topStr = (rec.ydayTop.top10 || []).slice(0, 10).map((s, i) => `${i + 1}. ${s.name}(${s.code}) 昨${s.prevAmtYi.toFixed(1)}亿 今日${fmtPct(s.pct)}`).join("\n");
    return [
      `# ${rec.date} (${rec.weekday}) A股每日择时复盘`,
      `- **大势阶段**：${rec.stage.num} ${rec.stage.name} ｜ **是否共振**：${rec.resonance.label} ｜ **建议仓位**：${rec.stage.pos}`,
      `- **三大指数**：上证 ${rec.sh.c.toFixed(2)} (${fmtPct(rec.sh.pct)}, 5日${rec.sh.aboveMa5 ? "上" : "下"}${rec.sh.slope}, RSI12 ${rec.sh.rsi12?.toFixed(1) ?? "--"}) ｜ 全A ${fmtPct(rec.allA.pct)} (${rec.breadLabel}) ｜ 创业板 ${fmtPct(rec.cyb.pct)} (RSI12 ${rec.cyb.rsi12?.toFixed(1) ?? "--"})`,
      `- **两市成交额**：${rec.totWanYi.toFixed(2)}万亿（${rec.deltaYi >= 0 ? "+" : ""}${Math.round(rec.deltaYi)}亿 · ${rec.volTier.label}${rec.streakBelow2 >= 2 ? ` · 连续${rec.streakBelow2}日<2万亿` : ""}）`,
      `- **双温度计 (${rec.thermo.quad})**：昨成交前十 ${fmtPct(rec.ydayTop.avgPct)}（${rec.ydayTop.redCnt}红/${rec.ydayTop.greenCnt}绿 · ${rec.amtStrong ? "5日上" : "5日下"}）｜ 热股锚 ${fmtPct(rec.hotPct)}（${rec.hotStrong ? "5日上" : "5日下"}）`,
      `- **纪律结论**：${rec.verdict}`,
      `## 昨成交前十当日表现`,
      topStr
    ].join("\n");
  }

  function updateStickyBar(ymd) {
    if (!ST.host || !ymd) return;
    const rec = ST.days.find((d) => d.date === ymd);
    if (!rec) return;
    ST.activeYmd = ymd;

    const dtEl = ST.host.querySelector("#tmfStickyDate");
    const stEl = ST.host.querySelector("#tmfStickyStage");
    const rsEl = ST.host.querySelector("#tmfStickyRes");
    const vlEl = ST.host.querySelector("#tmfStickyVol");
    if (dtEl) dtEl.textContent = `${rec.date} ${rec.weekday}`;
    if (stEl) {
      stEl.textContent = `${rec.stage.num} ${rec.stage.name} · ${rec.stage.pos}`;
      stEl.className = `tmf-st-stage tone-${rec.stage.tone}`;
    }
    if (rsEl) {
      rsEl.textContent = rec.resonance.label;
      rsEl.className = `tmf-st-res ${rec.resonance.cls}`;
    }
    if (vlEl) vlEl.textContent = `${rec.totWanYi.toFixed(2)}万亿 · ${rec.thermo.quad}`;

    // Highlight and auto-center active pill in Mini Date Strip ("滑到哪儿就在哪儿")
    const strip = ST.host.querySelector("#tmfDateStrip");
    if (strip) {
      strip.querySelectorAll(".tmf-dchip").forEach((chip) => {
        const on = chip.dataset.tmfJump === ymd;
        chip.classList.toggle("active", on);
        if (on) {
          const targetLeft = chip.offsetLeft - (strip.clientWidth - chip.clientWidth) / 2;
          strip.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
        }
      });
    }
  }

  function renderDayListRow(rec, idx) {
    const isExp = ST.expanded.has(rec.date);
    const yTop = rec.ydayTop;
    const resShort = rec.resonance.code === "YES" ? "⚡共振" : (rec.resonance.code === "PART" ? "🟡试错" : "🛑未振");
    const stShort = rec.stage.name.split("·")[0].trim();
    const dSign = rec.deltaYi >= 0 ? "+" : "";
    const minRsiLow = rec.isOversold;

    const topChips = (yTop.top10 || []).map((s, i) => `
      <button type="button" class="tmfl-stk-chip" data-tmf-stock-replay="${esc(s.sym)}" data-tmf-stock-name="${esc(s.name)}" data-tmf-date="${esc(rec.date)}">
        <span class="rk">${i + 1}</span>
        <span class="nm">${esc(s.name)}</span>
        <span class="amt">${s.prevAmtYi.toFixed(0)}亿</span>
        <b class="pct ${s.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(s.pct)}</b>
      </button>
    `).join("");

    return `
      <article class="tmfl-row tone-${rec.stage.tone} ${isExp ? "is-expanded" : ""}" data-tmf-day="${rec.date}" id="tmf-day-${rec.date}">
        <div class="tmfl-main" data-tmf-toggle="${rec.date}">
          <!-- Row Line 1: Date + Stage + Resonance Stamp + Volume + Thermometer -->
          <div class="tmfl-top">
            <div class="tmfl-t-left">
              <i class="tmf-dot tone-${rec.stage.tone}"></i>
              <b class="tmfl-date">${rec.date.slice(5)}</b>
              <span class="tmfl-wk">${rec.weekday}</span>
              <span class="tmfl-stg tone-${rec.stage.tone}">${rec.stage.num}${stShort}</span>
              ${rec.marketFanbao ? `<span class="tmfl-fb">反包</span>` : ""}
              ${minRsiLow ? `<span class="tmfl-ov">超跌${rec.minRsi.toFixed(0)}</span>` : ""}
            </div>
            <div class="tmfl-t-right">
              <span class="tmfl-res ${rec.resonance.cls}">${resShort}</span>
              <span class="tmfl-chev">${isExp ? "▴" : "▾"}</span>
            </div>
          </div>

          <!-- Row Line 2: Compact 4-Column Financial Data Grid (上证 / 全A / 创业 / 量能×温度计) -->
          <div class="tmfl-metrics">
            <span class="tmfl-m"><em>上证</em><b class="${rec.sh.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.sh.pct)}</b><i class="tmfl-ma ${rec.sh.aboveMa5 ? "ok" : "bad"}">5${rec.sh.aboveMa5 ? "上" : "下"}</i></span>
            <span class="tmfl-m"><em>全A</em><b class="${rec.allA.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.allA.pct)}</b><i class="tmfl-ma ${rec.allA.aboveMa5 ? "ok" : "bad"}">5${rec.allA.aboveMa5 ? "上" : "下"}</i></span>
            <span class="tmfl-m"><em>创业</em><b class="${rec.cyb.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.cyb.pct)}</b></span>
            <span class="tmfl-m tmfl-m-vol"><em>量</em><b class="tone-${rec.volTier.tone}">${rec.totWanYi.toFixed(2)}万亿</b><small class="${rec.deltaYi >= 0 ? "is-up" : "is-dn"}">${dSign}${Math.round(rec.deltaYi)}亿</small></span>
            <span class="tmfl-m tmfl-m-th"><em>昨前十</em><b class="${yTop.avgPct >= 0 ? "is-up" : "is-dn"}">${fmtPct(yTop.avgPct)}</b><small>${yTop.redCnt}红/${yTop.greenCnt}绿</small></span>
            <span class="tmfl-m tmfl-m-hot"><em>热股</em><b class="${rec.hotPct >= 0 ? "is-up" : "is-dn"}">${fmtPct(rec.hotPct)}</b><i class="tmfl-quad tone-${rec.thermo.tone}">${rec.thermo.quad.replace(/\s+/g, "")}</i></span>
          </div>
        </div>

        <!-- Smooth Inline Detail Expansion -->
        <div class="tmf-drawer tmfl-drawer" ${isExp ? "" : "hidden"}>
          <div class="tmfl-exp-verdict">
            <span><b>${rec.stage.num} ${rec.stage.name}（仓位 ${rec.stage.pos}）·</b> ${esc(rec.verdict)}</span>
          </div>

          <div class="tmfl-exp-idxs">
            ${[
              ["上证", "sh000001", rec.sh],
              ["全A", "sz399317", rec.allA],
              ["创业板", "sz399006", rec.cyb],
              ["科创50", "sh000688", rec.kc],
              ["中证500", "sh000905", rec.zz500]
            ].map(([lbl, sym, st]) => `
              <button type="button" class="tmfl-idx-pill" data-tmf-idx-replay="${sym}" data-tmf-date="${rec.date}">
                <span>${lbl}</span>
                <b class="${st.pct >= 0 ? "is-up" : "is-dn"}">${fmtPct(st.pct)}</b>
                <small>5${st.aboveMa5 ? "上" : "下"}·R${st.rsi12 != null ? st.rsi12.toFixed(0) : "-"}</small>
              </button>
            `).join("")}
          </div>

          <div class="tmfl-exp-head">
            <span>⏳ 昨日成交前十 · 当日真实溢价（点个股直看当日历史分时）</span>
            <button type="button" class="tmf-act-btn" data-tmf-copy="${rec.date}">📋 复制复盘</button>
          </div>
          <div class="tmfl-stk-grid">${topChips}</div>
        </div>
      </article>
    `;
  }

  function setupScrollTracker() {
    try { ST.observer?.disconnect(); } catch (_) {}
    ST.observer = null;
    if (!ST.host) return;
    const cards = Array.from(ST.host.querySelectorAll("[data-tmf-day]"));
    if (!cards.length) return;

    const pickFocusedCard = () => {
      const sticky = ST.host.querySelector(".tmf-sticky");
      const anchorY = (sticky?.getBoundingClientRect().bottom || 110) + 18;
      let best = cards[0], bestDist = Infinity;
      for (const c of cards) {
        const r = c.getBoundingClientRect();
        if (r.bottom < anchorY - 24) continue;
        const dist = Math.abs(r.top - anchorY);
        if (dist < bestDist) { bestDist = dist; best = c; }
      }
      if (best && best.dataset.tmfDay !== ST.activeYmd) {
        updateStickyBar(best.dataset.tmfDay);
      }
    };

    if (typeof IntersectionObserver === "function") {
      ST.observer = new IntersectionObserver(() => pickFocusedCard(), {
        rootMargin: "-14% 0px -72% 0px",
        threshold: [0, 0.2]
      });
      cards.forEach((c) => ST.observer.observe(c));
    }

    if (!ST.scrollBound) {
      ST.scrollBound = true;
      let raf = 0;
      const onScroll = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (ST.host && ST.host.offsetParent !== null) pickFocusedCard();
        });
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      const appMain = document.getElementById("appContent") || document.querySelector(".app-main");
      if (appMain) appMain.addEventListener("scroll", onScroll, { passive: true });
    }
  }

  function renderFeed() {
    if (!ST.host) return;
    const list = getFilteredDays();
    const curRec = list.find((d) => d.date === ST.activeYmd) || list[0] || ST.days[0];
    if (curRec) ST.activeYmd = curRec.date;

    const resCount = ST.days.filter((d) => d.resonance.code === "YES" || d.resonance.code === "PART").length;
    const ovCount = ST.days.filter((d) => d.isOversold).length;
    const fbCount = ST.days.filter((d) => d.marketFanbao).length;

    ST.host.innerHTML = `
      <div class="tmf-wrap">
        <!-- 超紧凑毛玻璃吸顶锚定条 (滑到哪儿就在哪儿) -->
        <div class="tmf-sticky tmf-sticky-slim" id="tmfSticky">
          <div class="tmf-st-top">
            <div class="tmf-st-cur">
              <span class="tmf-st-pin">📍</span>
              <b class="tmf-st-date" id="tmfStickyDate">${curRec ? `${curRec.date} ${curRec.weekday}` : "--"}</b>
              <span class="tmf-st-stage tone-${curRec?.stage.tone || "bad"}" id="tmfStickyStage">${curRec ? `${curRec.stage.num}${curRec.stage.name.split("·")[0].trim()} · ${curRec.stage.pos}` : "--"}</span>
            </div>
            <div class="tmf-st-right">
              <span class="tmf-st-res ${curRec?.resonance.cls || "is-no"}" id="tmfStickyRes">${curRec?.resonance.label || "--"}</span>
              <span class="tmf-st-vol" id="tmfStickyVol">${curRec ? `${curRec.totWanYi.toFixed(2)}万亿 · ${curRec.thermo.quad}` : "--"}</span>
              <div class="tmf-lay-seg">
                <button type="button" class="tmf-lay-btn ${ST.layout === "list" ? "active" : ""}" data-tmf-layout="list" title="高密度一眼看尽列表">📋 列表</button>
                <button type="button" class="tmf-lay-btn ${ST.layout === "card" ? "active" : ""}" data-tmf-layout="card" title="大卡详情模式">🃏 卡片</button>
              </div>
              <button type="button" class="tmf-st-ref" data-tmf-reload="1" title="刷新近30日择时数据">↻</button>
            </div>
          </div>

          <div class="tmf-bar-row2">
            <div class="tmf-filters">
              <button type="button" class="tmf-fbtn ${ST.filter === "all" ? "active" : ""}" data-tmf-filter="all">全部(${ST.days.length})</button>
              <button type="button" class="tmf-fbtn ${ST.filter === "resonance" ? "active" : ""}" data-tmf-filter="resonance">⚡共振(${resCount})</button>
              <button type="button" class="tmf-fbtn ${ST.filter === "oversold" ? "active" : ""}" data-tmf-filter="oversold">🔴超跌(${ovCount})</button>
              <button type="button" class="tmf-fbtn ${ST.filter === "fanbao" ? "active" : ""}" data-tmf-filter="fanbao">✔反包(${fbCount})</button>
            </div>
            <div class="tmf-dstrip" id="tmfDateStrip">
              ${list.map((d) => `
                <button type="button" class="tmf-dchip ${d.date === ST.activeYmd ? "active" : ""}" data-tmf-jump="${d.date}">
                  <i class="tmf-dot tone-${d.stage.tone}"></i>
                  <span>${d.date.slice(5)}</span>
                </button>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- 每日高密度列表 / 详情卡片流 -->
        <div class="${ST.layout === "list" ? "tmfl-table-wrap" : "tmf-list"}" id="tmfList">
          ${list.length
            ? list.map((d, i) => (ST.layout === "list" ? renderDayListRow(d, i) : renderDayCard(d, i))).join("")
            : `<div class="tmf-empty">当前筛选条件下暂无交易日，点击「全部」查看近 30 日完整轨迹。</div>`}
        </div>
      </div>
    `;

    setupScrollTracker();
  }

  function bindHostEvents(host) {
    if (host.dataset.tmfBound === "1") return;
    host.dataset.tmfBound = "1";

    host.addEventListener("click", (e) => {
      const reloadBtn = e.target.closest("[data-tmf-reload]");
      if (reloadBtn) { loadAllData(); return; }

      const layBtn = e.target.closest("[data-tmf-layout]");
      if (layBtn) {
        ST.layout = layBtn.dataset.tmfLayout === "card" ? "card" : "list";
        renderFeed();
        return;
      }

      const fBtn = e.target.closest("[data-tmf-filter]");
      if (fBtn) {
        ST.filter = fBtn.dataset.tmfFilter;
        renderFeed();
        return;
      }

      const jumpBtn = e.target.closest("[data-tmf-jump]");
      if (jumpBtn) {
        const ymd = jumpBtn.dataset.tmfJump;
        const card = host.querySelector(`#tmf-day-${ymd}`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "start" });
          updateStickyBar(ymd);
        }
        return;
      }

      const copyBtn = e.target.closest("[data-tmf-copy]");
      if (copyBtn) {
        e.stopPropagation();
        const rec = ST.days.find((d) => d.date === copyBtn.dataset.tmfCopy);
        if (rec) {
          const md = buildDayMarkdown(rec);
          navigator.clipboard?.writeText(md).then(() => {
            const orig = copyBtn.textContent;
            copyBtn.textContent = "✓ 已复制";
            setTimeout(() => { copyBtn.textContent = orig; }, 1400);
          }).catch(() => {});
        }
        return;
      }

      const stkRow = e.target.closest("[data-tmf-stock-replay]");
      if (stkRow) {
        e.stopPropagation();
        const sym = stkRow.dataset.tmfStockReplay;
        const name = stkRow.dataset.tmfStockName;
        const ymd = stkRow.dataset.tmfDate;
        const rec = ST.days.find((d) => d.date === ymd);
        const item = rec?.ydayTop?.top10?.find((x) => x.sym === sym);
        window.LongMaiReplay?.open({
          market: "cn",
          sym, code: sym.slice(2), name,
          date: ymd,
          dailyBars: item?.bars || []
        });
        return;
      }

      const idxBtn = e.target.closest("[data-tmf-idx-replay]");
      if (idxBtn) {
        e.stopPropagation();
        const sym = idxBtn.dataset.tmfIdxReplay;
        const card = idxBtn.closest("[data-tmf-day]");
        const ymd = idxBtn.dataset.tmfDate || card?.dataset.tmfDay || ST.activeYmd;
        const nameMap = { sh000001: "上证指数", sz399317: "全A指数", sz399006: "创业板指", sh000688: "科创50", sh000905: "中证500" };
        window.LongMaiReplay?.open({
          market: "cn",
          sym, code: sym.slice(2), name: nameMap[sym] || sym,
          date: ymd,
          dailyBars: ST.indexBarsMap[sym] || []
        });
        return;
      }

      const tog = e.target.closest("[data-tmf-toggle]");
      if (tog) {
        const ymd = tog.dataset.tmfToggle;
        if (ST.expanded.has(ymd)) ST.expanded.delete(ymd);
        else ST.expanded.add(ymd);
        const card = host.querySelector(`#tmf-day-${ymd}`);
        const dr = card?.querySelector(".tmf-drawer");
        const expLbl = card?.querySelector(".tmf-exp-btn");
        const chev = card?.querySelector(".tmfl-chev");
        if (card && dr) {
          const open = ST.expanded.has(ymd);
          card.classList.toggle("is-expanded", open);
          dr.hidden = !open;
          if (expLbl) expLbl.textContent = open ? "收起明细 ▲" : "昨成交前十 & 分时明细 ▼";
          if (chev) chev.textContent = open ? "▴" : "▾";
        }
      }
    });
  }

  function mount(hostEl) {
    if (!hostEl) return;
    ST.host = hostEl;
    bindHostEvents(hostEl);
    if (!ST.days.length) {
      loadAllData();
    } else {
      renderFeed();
    }
  }

  window.LongMaiTimingFeed = {
    mount,
    refresh: () => loadAllData(),
    VERSION: "29.0"
  };
})();
