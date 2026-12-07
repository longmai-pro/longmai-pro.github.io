/**
 * ============================================================================
 * 龙脉 LongMai v25.0 · 择时量化核心引擎 (Pure Quantitative Timing Engine)
 * · 100% 精确通达信 Wilder 平滑 SMA(X, N, 1)
 * · 浮筹风险系数 (CM=(O+C)/2, N=12 · 80/70/30/20 + 超卖红区)
 * · 区间震荡·多空搏杀 (N=75, M1=20, M2=15 · 100/85/0 + 单边钝化防误用)
 * · 择时均线 (MA5 生命线 / MA10 共振线 / MA20 防守线) + 前低防守
 * · MACD 顶背离专测 + 成交量堆量/极限量/单日倍量
 * · 无未来函数 5 年单股/指数信号历史回测引擎
 * · 大势六阶段定性 × 两市成交额四档 × 双温度计四象限 × 每日复盘生成
 * ============================================================================
 */
(() => {
  "use strict";

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function smaArr(values, n) {
    const out = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= n) sum -= values[i - n];
      if (i >= n - 1) out[i] = +(sum / n).toFixed(4);
    }
    return out;
  }

  // Exact TongDaXin Wilder SMA(X, N, M): Y[i] = (M * X[i] + (N - M) * Y[i-1]) / N
  function tdxSma(values, n, m = 1) {
    const out = new Array(values.length).fill(0);
    if (!values.length) return out;
    let y = values[0];
    out[0] = y;
    const alpha = m / n;
    for (let i = 1; i < values.length; i++) {
      y = alpha * values[i] + (1 - alpha) * y;
      out[i] = y;
    }
    return out;
  }

  function emaArr(values, period) {
    const out = new Array(values.length).fill(0);
    if (!values.length) return out;
    const k = 2 / (period + 1);
    let e = values[0];
    out[0] = e;
    for (let i = 1; i < values.length; i++) {
      e = values[i] * k + e * (1 - k);
      out[i] = e;
    }
    return out;
  }

  // 1. 浮筹风险系数: CM=(O+C)/2, RSINUM=12
  function computeRiskCoeff(bars, n = 12) {
    const len = bars.length;
    const up = new Array(len).fill(0);
    const absD = new Array(len).fill(0);
    let prevCm = len ? (bars[0].o + bars[0].c) / 2 : 0;
    for (let i = 0; i < len; i++) {
      const cm = (bars[i].o + bars[i].c) / 2;
      const diff = i === 0 ? 0 : (cm - prevCm);
      up[i] = Math.max(diff, 0);
      absD[i] = Math.abs(diff);
      prevCm = cm;
    }
    const sUp = tdxSma(up, n, 1);
    const sAbs = tdxSma(absD, n, 1);
    const val = new Array(len).fill(50);
    for (let i = 0; i < len; i++) {
      val[i] = sAbs[i] > 1e-9 ? +clamp((sUp[i] / sAbs[i]) * 100, 0, 100).toFixed(2) : 50;
    }
    return val;
  }

  // 2. 区间震荡 · 多空搏杀: N=75, M1=20, M2=15, J = 3*K - 2*D
  function computeRangeOsc(bars, n = 75, m1 = 20, m2 = 15) {
    const len = bars.length;
    const rsv = new Array(len).fill(100);
    for (let i = 0; i < len; i++) {
      const a = Math.max(0, i - n + 1);
      let hh = -Infinity, ll = Infinity;
      for (let k = a; k <= i; k++) {
        if (bars[k].c > hh) hh = bars[k].c;
        if (bars[k].c < ll) ll = bars[k].c;
      }
      rsv[i] = Math.abs(hh - ll) < 1e-9 ? 100 : ((bars[i].c - ll) / (hh - ll)) * 100;
    }
    const K = tdxSma(rsv, m1, 1);
    const D = tdxSma(K, m2, 1);
    const J = new Array(len).fill(50);
    let highRun = 0, lowRun = 0, maxHighRun = 0, maxLowRun = 0;
    const events = [];
    let armedHigh = false, armedLow = false;

    for (let i = 0; i < len; i++) {
      const j = +(3 * K[i] - 2 * D[i]).toFixed(2);
      J[i] = j;
      if (j >= 100) { highRun++; lowRun = 0; armedHigh = true; }
      else if (j <= 0) { lowRun++; highRun = 0; armedLow = true; }
      else { highRun = 0; lowRun = 0; }
      if (highRun > maxHighRun) maxHighRun = highRun;
      if (lowRun > maxLowRun) maxLowRun = lowRun;

      if (i > 0) {
        if (armedHigh && J[i - 1] >= 85 && j < 85) {
          events.push({ idx: i, kind: "high", val: j, label: "搏杀破85·高点" });
          armedHigh = false;
        }
        if (armedLow && J[i - 1] <= 0 && j > 0) {
          events.push({ idx: i, kind: "low", val: j, label: "搏杀返0·低点" });
          armedLow = false;
        }
      }
    }

    // Check recent saturation (last 20 bars sticking >=100 or <=0 -> one-sided trend warning!)
    let satHigh = 0, satLow = 0;
    for (let i = Math.max(0, len - 20); i < len; i++) {
      if (J[i] >= 98) satHigh++;
      if (J[i] <= 2) satLow++;
    }
    const saturated = satHigh >= 10 || satLow >= 10;
    const satNote = satHigh >= 10
      ? "单边多头钝化（高位贴边≥10根），严禁按85线逆势做空"
      : (satLow >= 10 ? "单边空头钝化（低位贴0≥10根），严禁按0线逆势抄底" : "处于震荡区间有效状态，85/0线拐点参考度高");

    return { K, D, J, events, saturated, satNote };
  }

  // 3. Standard MACD (12, 26, 9) + Top Divergence Detector
  function computeMacdAndTopDiv(bars) {
    const closes = bars.map((b) => b.c);
    const e12 = emaArr(closes, 12);
    const e26 = emaArr(closes, 26);
    const dif = closes.map((_, i) => +(e12[i] - e26[i]).toFixed(4));
    const dea = emaArr(dif, 9).map((v) => +v.toFixed(4));
    const hist = dif.map((v, i) => +((v - dea[i]) * 2).toFixed(4));

    // Detect clean swing peaks for MACD Top Divergence ("MACD 只看顶背离，找顶")
    const topDivs = [];
    const peaks = [];
    for (let i = 3; i < bars.length - 2; i++) {
      if (bars[i].h >= bars[i - 1].h && bars[i].h >= bars[i - 2].h &&
          bars[i].h >= bars[i + 1].h && bars[i].h >= bars[i + 2].h && dif[i] > 0) {
        peaks.push({ idx: i, price: bars[i].h, dif: dif[i], hist: Math.max(hist[i], hist[i - 1] || 0) });
      }
    }
    for (let k = 1; k < peaks.length; k++) {
      const p1 = peaks[k - 1], p2 = peaks[k];
      const gap = p2.idx - p1.idx;
      if (gap >= 6 && gap <= 65 && p2.price >= p1.price * 0.996 && p2.dif < p1.dif * 0.92 && p2.hist < p1.hist * 0.90) {
        topDivs.push({
          idx: p2.idx,
          prevIdx: p1.idx,
          price: p2.price,
          dif1: p1.dif,
          dif2: p2.dif,
          detail: `价格创高 ${p2.price.toFixed(2)}（前峰 ${p1.price.toFixed(2)}），但 DIF 由 ${p1.dif.toFixed(2)} 衰减至 ${p2.dif.toFixed(2)}，触发顶背离警戒`
        });
      }
    }
    return { dif, dea, hist, topDivs };
  }

  // 4. Master Analysis Function
  function analyze(rawBars, opts = {}) {
    const bars = (rawBars || []).filter((b) => b && Number.isFinite(b.c) && b.c > 0);
    const n = bars.length;
    if (n < 15) return null;

    const isMin = !!opts.isMin;
    const isUS = !!opts.isUS;
    const closes = bars.map((b) => b.c);
    const vols = bars.map((b) => b.v || 0);

    const ma5 = smaArr(closes, 5);
    const ma10 = smaArr(closes, 10);
    const ma20 = smaArr(closes, 20);
    const ma50 = smaArr(closes, 50);
    const vol5 = smaArr(vols, 5);
    const vol20 = smaArr(vols, 20);

    const riskCoeff = computeRiskCoeff(bars, 12);
    const rangeOsc = computeRangeOsc(bars, 75, 20, 15);
    const macd = computeMacdAndTopDiv(bars);

    // Compute Volume Patterns & Signals
    const signals = [];
    const seen = new Set();
    const pushSig = (sig) => {
      const key = `${sig.idx}:${sig.code}`;
      if (seen.has(key)) return;
      seen.add(key);
      signals.push(sig);
    };

    let oversoldArmed = -1;
    let hrOscArmed = -1;
    let aboveMa5Streak = 0;
    let heapStreak = 0;

    for (let i = 1; i < n; i++) {
      const b = bars[i], prev = bars[i - 1];
      const m5 = ma5[i], pm5 = ma5[i - 1];
      const m10 = ma10[i], pm10 = ma10[i - 1];
      const v5 = vol5[i - 1] || vol5[i] || 1;
      const v20 = vol20[i - 1] || vol20[i] || 1;
      const rc = riskCoeff[i];
      const pct = prev.c > 0 ? ((b.c - prev.c) / prev.c) * 100 : 0;

      if (rc < 30) oversoldArmed = i;
      if (isMin && rc <= 35) hrOscArmed = i;

      if (m5 != null && b.c >= m5) aboveMa5Streak++;
      else aboveMa5Streak = 0;

      const isHeap = vol5[i] != null && vol20[i] != null && vol5[i] >= vol20[i] * 1.25;
      if (isHeap) heapStreak++;
      else heapStreak = 0;

      // 1) 超跌企稳 (风险系数<30 后 12 根内重站 MA5)
      if (oversoldArmed >= 0 && (i - oversoldArmed) <= 12 && m5 != null && pm5 != null && prev.c <= pm5 && b.c > m5) {
        pushSig({
          idx: i, code: "OVERSOLD_UP", side: "buy", label: "超跌站5日", price: b.l,
          col: "#10B981",
          detail: `浮筹风险系数先探超卖区(${riskCoeff[oversoldArmed].toFixed(1)}<30)，今日放量/企稳重站 MA5(${m5.toFixed(2)})，确认初步止跌`
        });
        oversoldArmed = -1;
      }

      // 2) 放量站上 10 日线 · 共振启动
      if (m10 != null && pm10 != null && prev.c <= pm10 && b.c > m10 && b.v >= v5 * 1.15 && pct > 0.4) {
        pushSig({
          idx: i, code: "RESONANCE_10", side: "buy", label: "放量站10日·共振", price: b.l,
          col: "#F23645",
          detail: `放量(${(b.v / Math.max(1, v5)).toFixed(2)}×5日均量) 站上 MA10(${m10.toFixed(2)})，构成标准右侧共振启动信号`
        });
      }

      // 3) 倍量重新站上 5 日线
      if (m5 != null && pm5 != null && prev.c <= pm5 && b.c > m5 && b.v >= v5 * 1.85 && pct > 1.0) {
        pushSig({
          idx: i, code: "DBL_MA5", side: "buy", label: "倍量站5日", price: b.l,
          col: "#F59E0B",
          detail: `单日放倍量(${(b.v / Math.max(1, v5)).toFixed(2)}×) 收复 5 日生命线(${m5.toFixed(2)})，主力主动转强`
        });
      }

      // 4) 趋势回踩 5 日线低吸 (MA5>MA10 且 MA5 向上，盘中回踩 5 日线不破收阳/企稳，且乖离不大)
      if (i >= 12 && m5 != null && m10 != null && pm5 != null && m5 > m10 && m5 >= pm5 &&
          b.l <= m5 * 1.012 && b.c >= m5 && b.c >= b.o && prev.c > pm5 && aboveMa5Streak >= 4) {
        const recentPull = signals.some((s) => s.code === "PULL_MA5" && (i - s.idx) <= 6);
        if (!recentPull && b.v <= v5 * 1.35) {
          pushSig({
            idx: i, code: "PULL_MA5", side: "buy", label: "回踩5日低吸", price: b.l,
            col: "#06B6D4",
            detail: `上升趋势(MA5>MA10)中良性回踩 5 日生命线(${m5.toFixed(2)})企稳收阳，风险收益比优`
          });
        }
      }

      // 5) 放量突破 20 日新高 + MACD 柱为正 (高频/美股通用强动量突破信号)
      if (i >= 22 && macd.hist[i] > 0 && b.v >= v20 * 1.2) {
        let hi20 = -Infinity;
        for (let k = i - 20; k < i; k++) if (bars[k].h > hi20) hi20 = bars[k].h;
        if (b.c > hi20 && prev.c <= hi20) {
          pushSig({
            idx: i, code: "BRK_20H", side: "buy", label: isUS ? "放量破20日高" : "放量破新高", price: b.l,
            col: "#A855F7",
            detail: `放量(${(b.v / Math.max(1, v20)).toFixed(2)}×20日均量) 突破前 20 根高点 ${hi20.toFixed(2)} 且 MACD 红柱共振`
          });
        }
      }

      // 6) 60分/分钟级超跌 RSI<=35 后等 MACD 柱由负转正 (高胜率次级别择时点)
      if (isMin && hrOscArmed >= 0 && (i - hrOscArmed) <= 18 && macd.hist[i - 1] <= 0 && macd.hist[i] > 0) {
        pushSig({
          idx: i, code: "MIN_RSI_MACD", side: "buy", label: "超跌+MACD翻红", price: b.l,
          col: "#10B981",
          detail: `次级别风险系数先探超跌区(${riskCoeff[hrOscArmed].toFixed(1)}≤35)，随后等待 MACD 柱由绿翻红确认右侧企稳`
        });
        hrOscArmed = -1;
      }

      // 7) 有效跌破 5 日生命线 · 离场信号
      if (m5 != null && pm5 != null && prev.c >= pm5 && b.c < m5 * 0.997) {
        // Require prior run above MA5 for at least 3 bars to avoid noise
        let priorAbove = 0;
        for (let k = Math.max(0, i - 5); k < i; k++) if (ma5[k] != null && bars[k].c >= ma5[k]) priorAbove++;
        if (priorAbove >= 3) {
          pushSig({
            idx: i, code: "BREAK_MA5", side: "sell", label: "破5日·离场", price: b.h,
            col: "#EF4444",
            detail: `收盘有效跌破 5 日生命线(${m5.toFixed(2)})，短线强弱攻守易形，纪律减仓/离场`
          });
        }
      }

      // 8) 走弱次日不反包卖点
      if (i >= 2 && !isMin) {
        const p2 = bars[i - 2];
        const prevPct = p2.c > 0 ? ((prev.c - p2.c) / p2.c) * 100 : 0;
        if (prevPct <= -4.5 && b.c < prev.o && b.c < prev.h * 0.99 && m5 != null && b.c < m5) {
          pushSig({
            idx: i, code: "NO_FANBAO", side: "sell", label: "走弱不反包", price: b.h,
            col: "#F97316",
            detail: `前日大跌 ${prevPct.toFixed(1)}% 走弱，次日未能反包前阴且受压于 5 日线，属于典型兑现离场点`
          });
        }
      }
    }

    // Add MACD Top Divergence sell alerts
    for (const td of macd.topDivs) {
      pushSig({
        idx: td.idx, code: "MACD_TOPDIV", side: "sell", label: "MACD顶背离", price: td.price,
        col: "#FB7185", detail: td.detail
      });
    }

    signals.sort((a, b) => a.idx - b.idx);

    // Current Bar Hard Checklist & Diagnostics
    const last = bars[n - 1], prev = bars[n - 2];
    const lastMa5 = ma5[n - 1], prevMa5 = ma5[n - 2];
    const lastMa10 = ma10[n - 1], lastMa20 = ma20[n - 1];
    const lastRc = riskCoeff[n - 1];
    const lastOsc = rangeOsc.J[n - 1];
    const lastV5 = vol5[n - 1] || 1, lastV20 = vol20[n - 1] || 1;

    const ma5Slope = (lastMa5 != null && prevMa5 != null)
      ? (lastMa5 > prevMa5 * 1.0006 ? "up" : (lastMa5 < prevMa5 * 0.9994 ? "down" : "flat"))
      : "flat";
    const aboveMa5 = lastMa5 != null && last.c >= lastMa5;
    const aboveMa10 = lastMa10 != null && last.c >= lastMa10;
    const bias5 = lastMa5 ? +(((last.c / lastMa5) - 1) * 100).toFixed(2) : 0;

    // Prior low defense line (min low of previous 5 bars)
    let prevLow = Infinity;
    for (let k = Math.max(0, n - 6); k < n - 1; k++) if (bars[k].l < prevLow) prevLow = bars[k].l;
    if (!Number.isFinite(prevLow)) prevLow = prev.l;
    const brokePrevLow = last.c < prevLow;

    // 3-day new high check (vs 15-bar stage high)
    let hi15 = -Infinity, hi3 = -Infinity;
    for (let k = Math.max(0, n - 15); k < n; k++) if (bars[k].h > hi15) hi15 = bars[k].h;
    for (let k = Math.max(0, n - 3); k < n; k++) if (bars[k].h > hi3) hi3 = bars[k].h;
    const newHigh3d = hi3 >= hi15 * 0.997;

    // 100-bar new high & volume heap / extreme volume
    let hi100 = -Infinity, maxV120 = 0;
    for (let k = Math.max(0, n - 100); k < n; k++) if (bars[k].h > hi100) hi100 = bars[k].h;
    for (let k = Math.max(0, n - 120); k < n; k++) if (bars[k].v > maxV120) maxV120 = bars[k].v;
    const near100High = last.h >= hi100 * 0.985;
    const volHeap = lastV5 >= lastV20 * 1.25;
    const volExtreme = last.v >= maxV120 * 0.88 && maxV120 > 0;
    const recentTopDiv = macd.topDivs.some((t) => (n - 1 - t.idx) <= 10);

    // 0-100 Timing Score
    let score = 50;
    if (aboveMa5) score += 16; else score -= 18;
    if (ma5Slope === "up") score += 10; else if (ma5Slope === "down") score -= 12;
    if (aboveMa10) score += 12; else score -= 8;
    if (volHeap) score += 8;
    if (newHigh3d && aboveMa5) score += 8;
    if (lastRc < 30) score -= 5; // Oversold = watch for reclaim, don't blind-catch knife
    if (lastRc >= 78) score -= 6;
    if (recentTopDiv) score -= 16;
    if (brokePrevLow) score -= 10;
    if (bias5 > 9.5) score -= 8;
    score = clamp(Math.round(score), 5, 98);

    // Action Status Verdict
    let stage = "震荡观望", tone = "neutral", action = "等待放量站稳 5/10 日线共振信号再出手，不解难题";
    if (recentTopDiv && !aboveMa5) {
      stage = "尾声转势 · 顶背离防守"; tone = "bear";
      action = "MACD 顶背离叠破 5 日生命线，果断兑现/空仓防守";
    } else if (!aboveMa5 && ma5Slope === "down") {
      stage = lastRc < 30 ? "超跌筑底 · 严禁盲抄底" : "5日线反压 · 空仓防守";
      tone = "bear";
      action = lastRc < 30
        ? "风险系数已入超卖区(<30)，但仍在 5 日线下，等重站 5 日/放量站 10 日线再做右侧"
        : "收盘位于 5 日生命线下方且均线向下反压，严守纪律空仓等待";
    } else if (aboveMa5 && aboveMa10 && ma5Slope === "up" && (volHeap || newHigh3d)) {
      stage = bias5 > 9.5 ? "主升加速 · 防乖离分歧" : "多头共振 · 守5日线持有";
      tone = "bull";
      action = bias5 > 9.5
        ? `短线正乖离偏大(+${bias5}%)，只持股不追高，回踩 5 日线再看承接`
        : `站稳 5/10 日双线且量价配合，遵循「不破 5 日线(${lastMa5?.toFixed(2)}) + 3日刷新高」持有纪律`;
    } else if (aboveMa5 && !aboveMa10) {
      stage = "初站5日 · 观察能否放量站10日"; tone = "neutral";
      action = `已初步站上 5 日线(${lastMa5?.toFixed(2)})，重点看后续能否放量突破 10 日共振线(${lastMa10?.toFixed(2)})`;
    } else if (aboveMa5 && aboveMa10) {
      stage = "双线上方 · 良性整固"; tone = "bull";
      action = `运行于 MA5(${lastMa5?.toFixed(2)}) 与 MA10(${lastMa10?.toFixed(2)}) 上方，守 5 日线与前低(${prevLow.toFixed(2)})`;
    }

    // Hard 8-item Verification Checklist
    const checklist = [
      { label: "5日生命线站位", ok: aboveMa5, val: lastMa5 ? `${aboveMa5 ? "站上" : "跌破"} ${lastMa5.toFixed(2)} (${bias5 >= 0 ? "+" : ""}${bias5}%)` : "--", tip: "收盘跌破5日线即视为有效跌破" },
      { label: "5日线斜率方向", ok: ma5Slope !== "down", val: ma5Slope === "up" ? "向上 ↗" : ma5Slope === "flat" ? "走平 →" : "向下反压 ↘", tip: "5日线向下反压期切忌逆势抄底" },
      { label: "10日共振线站位", ok: aboveMa10, val: lastMa10 ? `${aboveMa10 ? "站上" : "受压"} ${lastMa10.toFixed(2)}` : "--", tip: "放量站上10日线才算趋势共振确认" },
      { label: "前低防守线", ok: !brokePrevLow, val: `${brokePrevLow ? "已破" : "守住"} ${prevLow.toFixed(2)}`, tip: "破前低继续防守，不破前低才看企稳" },
      { label: "浮筹风险系数(12)", ok: lastRc >= 30 && lastRc <= 75, val: `${lastRc.toFixed(1)} ${lastRc < 30 ? "(超卖区)" : lastRc > 70 ? "(高位区)" : "(常态)"}`, tip: "低于30为超跌底部区域，配合重站5日线找底" },
      { label: "区间震荡·多空搏杀", ok: !rangeOsc.saturated && lastOsc < 85, val: `${lastOsc.toFixed(1)}${rangeOsc.saturated ? " · 钝化" : ""}`, tip: "震荡日冲破100回落85看高点，探0拐头看低点" },
      { label: "量能堆量 / 3日新高", ok: volHeap || newHigh3d, val: `${volHeap ? "堆量✓" : "平/缩量"} · ${newHigh3d ? "3日新高✓" : "未创新高"}`, tip: "主升持股铁律：守5日线 + 3日内刷阶段新高 + 量能堆起" },
      { label: "MACD 顶背离预警", ok: !recentTopDiv, val: recentTopDiv ? "⚠ 近10根触发顶背离" : "无顶背离 ✓", tip: "MACD 专司抓顶背离，出现顶背离优先防守" }
    ];

    const backtest = runBacktest(bars, signals, isMin);

    return {
      bars, ma5, ma10, ma20, ma50, vol5, vol20,
      riskCoeff, rangeOsc, macd, signals,
      summary: {
        score, stage, tone, action,
        lastMa5, lastMa10, lastMa20, prevLow, ma5Slope, bias5,
        lastRc, lastOsc, aboveMa5, aboveMa10, brokePrevLow,
        newHigh3d, near100High, volHeap, volExtreme, recentTopDiv,
        checklist
      },
      backtest
    };
  }

  // 5. Real Forward-Return Historical Backtest (Zero Lookahead: enter next bar open/close, measure +5/+10/+20 bars)
  function runBacktest(bars, signals, isMin = false) {
    const groups = [
      { code: "RESONANCE_10", name: "放量站10日·共振" },
      { code: "OVERSOLD_UP",  name: "超跌(<30)+站5日" },
      { code: "DBL_MA5",      name: "倍量站上5日线" },
      { code: "PULL_MA5",     name: "上升趋势回踩5日" },
      { code: "BRK_20H",      name: "放量破20周期新高" },
      ...(isMin ? [{ code: "MIN_RSI_MACD", name: "次级别超跌+MACD翻红" }] : [])
    ];
    const horizons = isMin ? [5, 12, 21] : [5, 10, 20];
    const hLabels = isMin ? ["5根", "12根", "21根"] : ["5日", "10日", "20日"];
    const n = bars.length;

    const rows = groups.map((g) => {
      const evs = signals.filter((s) => s.code === g.code && s.idx + 2 < n);
      // Cooldown dedupe (skip overlapping triggers within 5 bars)
      const trades = [];
      let lastI = -99;
      for (const e of evs) {
        if (e.idx - lastI < 5) continue;
        lastI = e.idx;
        const entryIdx = e.idx + 1;
        const entryPx = bars[entryIdx].o > 0 ? bars[entryIdx].o : bars[e.idx].c;
        const ret = {};
        let maxDd = 0;
        const maxH = Math.min(n - 1, entryIdx + horizons[2]);
        for (let k = entryIdx; k <= maxH; k++) {
          const dd = ((bars[k].l - entryPx) / entryPx) * 100;
          if (dd < maxDd) maxDd = dd;
        }
        horizons.forEach((h, hi) => {
          const ex = entryIdx + h;
          if (ex < n) ret[hi] = ((bars[ex].c - entryPx) / entryPx) * 100;
        });
        trades.push({ ret, maxDd });
      }
      const stat = (hi) => {
        const vals = trades.map((t) => t.ret[hi]).filter((v) => v != null && Number.isFinite(v));
        if (!vals.length) return { cnt: 0, win: null, avg: null };
        const wins = vals.filter((v) => v > 0).length;
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        return { cnt: vals.length, win: Math.round((wins / vals.length) * 100), avg: +avg.toFixed(2) };
      };
      const avgDd = trades.length ? +(trades.reduce((a, t) => a + t.maxDd, 0) / trades.length).toFixed(1) : null;
      return {
        code: g.code, name: g.name, count: trades.length,
        s0: stat(0), s1: stat(1), s2: stat(2), avgDd
      };
    });

    return { horizons, hLabels, rows, totalBars: n };
  }

  // 6. Top-Level A-Share 4-Dimensional Market Timing Regime Evaluator
  function evaluateMarketRegime(mkt) {
    // mkt: { sh, allA, cyb, kc50, kcz, zz500, micro, thsHot, topAmt, turnoverWanYi, zt, dt, shRisk, allARisk }
    const turn = Number(mkt?.turnoverWanYi) || 0;
    let volTier = { label: "待同步", tone: "neutral", advice: "等待实时成交额", idx: 1 };
    if (turn > 0 && turn < 2.0) volTier = { label: `${turn.toFixed(2)}万亿 · 地量休息`, tone: "bear", advice: "<2万亿量化轮动主导，原则休息不开重仓", idx: 0 };
    else if (turn >= 2.0 && turn < 2.5) volTier = { label: `${turn.toFixed(2)}万亿 · 局部机会`, tone: "neutral", advice: "2–2.5万亿轻仓做局部放量方向，容量票不重仓", idx: 1 };
    else if (turn >= 2.5 && turn < 3.0) volTier = { label: `${turn.toFixed(2)}万亿 · 容量进攻`, tone: "bull", advice: "2.5万亿以上主线容量中军具备重仓条件", idx: 2 };
    else if (turn >= 3.0) volTier = { label: `${turn.toFixed(2)}万亿 · 主线主升`, tone: "bull", advice: "近3万亿增量资金充沛，大级别主线可积极参与", idx: 3 };

    const amtStrong = !!mkt?.topAmt?.aboveMa5;
    const hotStrong = !!mkt?.thsHot?.aboveMa5;
    let thermo = { quad: "弱 × 弱", title: "双温度计走弱 · 直接休息", tone: "bear", desc: "容量票与人气热股均在5日线下，严守空仓纪律" };
    if (amtStrong && hotStrong) thermo = { quad: "强 × 强", title: "双温度计同频 · 最高级别", tone: "bull", desc: "昨成交前排与人气热股齐站5日线上，容量中军与核心人气共振" };
    else if (amtStrong && !hotStrong) thermo = { quad: "强 × 弱", title: "容量主线主导", tone: "bull", desc: "大资金聚焦成交前排中军，重容量中军/板块ETF、轻小票" };
    else if (!amtStrong && hotStrong) thermo = { quad: "弱 × 强", title: "小票情绪轮动", tone: "neutral", desc: "大票承压但人气活跃，仅适合轻仓做情绪小票快进快出" };

    const shUp5 = !!mkt?.sh?.aboveMa5;
    const shUp10 = !!mkt?.sh?.aboveMa10;
    const allAUp5 = !!mkt?.allA?.aboveMa5;
    const techUp5 = !!(mkt?.cyb?.aboveMa5 || mkt?.kc50?.aboveMa5);
    const shVsAllA = (mkt?.allA?.pct != null && mkt?.sh?.pct != null)
      ? (mkt.allA.pct >= mkt.sh.pct + 0.15 ? "全A强于上证（普涨真共振）" : (mkt.sh.pct >= mkt.allA.pct + 0.25 ? "上证强于全A（权重护盘 · 谨防假强）" : "上证与全A基本同步"))
      : "同步中";

    const isOversold = (mkt?.shRisk != null && mkt.shRisk < 30) || (mkt?.allARisk != null && mkt.allARisk < 30);

    // 6-Stage Automatic Classification
    let stage = "超跌筑底", tone = "neutral", pos = "0–20%", action = "观察抗跌标的，不抄第一口底";
    if (!shUp5 && !allAUp5) {
      if (isOversold) {
        stage = "② 超跌筑底"; tone = "neutral"; pos = "0–20%";
        action = "风险系数已探<30超卖区，底部常需磨1–2周，等重站5日/放量站10日线再进";
      } else {
        stage = "① 主跌防守"; tone = "bear"; pos = "0% 空仓";
        action = "上证与全A均在5日线下反压，管住手严禁抄底，静待最弱止跌+最强补跌";
      }
    } else if (shUp10 && allAUp5 && turn >= 2.0 && (amtStrong || hotStrong)) {
      if (turn >= 2.5 && amtStrong && hotStrong) {
        stage = "⑤ 主升持有 / 共振强攻"; tone = "bull"; pos = "70–90%";
        action = "指数+量能+双温度计全面共振，聚焦主线中军/ETF，守5日线+3日新高持有";
      } else {
        stage = "③ 共振启动 (爆发日)"; tone = "bull"; pos = "50–70%";
        action = "站稳10日线且两市放量达标，先上车核心中军/ETF，分歧再换座位加仓";
      }
    } else if (shUp5 && !shUp10) {
      stage = "② 超跌反抽 / 筑底检验"; tone = "neutral"; pos = "10–30%";
      action = "初站5日线但尚未放量站上10日共振线，严控仓位防10日线遇阻二次探底";
    } else if ((mkt?.dt || 0) >= 25 || (!amtStrong && !hotStrong)) {
      stage = "⑥ 尾声转势 / 分歧退潮"; tone = "bear"; pos = "0–20%";
      action = "高位滞涨或双温度计转弱/跌停扩散，遇反抽逢高兑现降仓";
    } else {
      stage = "④ 首次分歧 / 局部轮动"; tone = "neutral"; pos = "30–50%";
      action = "去弱留强，观察谁逆势抗跌、谁守住5日线，无增量则不重仓";
    }

    return { stage, tone, pos, action, volTier, thermo, shVsAllA, isOversold, techUp5 };
  }

  // 7. Auto-Populate Daily Review Markdown Table
  function buildReviewMarkdown(mkt, reg, activeSymInfo) {
    const fmtIdx = (it) => !it ? "--" : `${it.px?.toFixed(2) || "--"} (${it.pct >= 0 ? "+" : ""}${(it.pct || 0).toFixed(2)}%) · ${it.aboveMa5 ? "5日线上✓" : "5日线下✗"}`;
    const today = mkt?.dateStr || new Date().toISOString().slice(0, 10);
    return [
      `# ${today} 每日择时复盘表`,
      ``,
      `| 复盘维度 | 当日客观状态 |`,
      `| :--- | :--- |`,
      `| **日期** | ${today} |`,
      `| **上证指数** | ${fmtIdx(mkt?.sh)} |`,
      `| **全A (国证A指)** | ${fmtIdx(mkt?.allA)} · ${reg.shVsAllA} |`,
      `| **科技风向 (创业/科创50/科创综)** | 创业 ${fmtIdx(mkt?.cyb)} / 科创50 ${fmtIdx(mkt?.kc50)} / 科创综 ${fmtIdx(mkt?.kcz)} |`,
      `| **先行与最弱端 (中证500/国证2000)** | 中证500 ${fmtIdx(mkt?.zz500)} / 国证2000 ${fmtIdx(mkt?.micro)} |`,
      `| **浮筹风险系数 (RSI12-CM)** | 上证 ${mkt?.shRisk != null ? mkt.shRisk.toFixed(1) : "--"} / 全A ${mkt?.allARisk != null ? mkt.allARisk.toFixed(1) : "--"}（<30超卖） |`,
      `| **两市绝对成交额** | ${reg.volTier.label}（${reg.volTier.advice}） |`,
      `| **双温度计组合** | **${reg.thermo.quad}** · ${reg.thermo.title}（昨成交 ${fmtIdx(mkt?.topAmt)} / 热股 ${fmtIdx(mkt?.thsHot)}） |`,
      `| **当前阶段定性** | **${reg.stage}** |`,
      `| **明日仓位与动作** | 建议仓位 **${reg.pos}** · ${reg.action} |`,
      activeSymInfo ? `| **当前聚焦标的 (${activeSymInfo.name})** | ${activeSymInfo.stage} · 评分 ${activeSymInfo.score}/100 · ${activeSymInfo.action} |` : ""
    ].filter(Boolean).join("\n");
  }

  // 8. Pure Timing Methodology Encyclopedia (Zero Creator/Source Names!)
  const TIMING_DOCS = {
    ma5_10: {
      title: "择时双均线 (MA5 / MA10)", tag: "主图核心",
      summary: "极简主图只保留 5 日生命线（粗线）与 10 日共振确认线（次线），过滤多余均线干扰。",
      opp: "连续不破前低 + 5 日线由下转平/转上并站稳 MA5 = 攻守易形；放量站上 MA10 = 右侧共振启动。",
      risk: "收盘有效跌破 5 日线且 5 日线向下反压 = 弱势禁区，原则空仓/离场。",
      pitfall: "盘中瞬间刺破不算数，必须以该级别 K 线收盘确认为准。"
    },
    riskCoeff: {
      title: "浮筹风险系数 (RSI12-CM)", tag: "找底专用",
      summary: "采用单根 K 线中值 CM=(开+收)/2 替代收盘价计算的 12 周期 Wilder RSI，参考线 80/70/30/20，低于 30 红色阴影预警。",
      opp: "指数或核心板块日线跌入 <30 超卖区提示底部临近，随后重新站上 MA5 即确认初步企稳。",
      risk: "读数 >70/80 提示短期浮筹获利丰厚、情绪过热，勿在超买区追高接力。",
      pitfall: "超跌只是提示进入底部区域，绝不能刚破 30 就盲目抄第一口底，必须等均线企稳共振。"
    },
    rangeOsc: {
      title: "区间震荡 · 多空搏杀 (75,20,15)", tag: "分钟震荡抓拐点",
      summary: "75 周期慢速随机指标的 J 线（K 20日平滑、D 15日平滑，J=3K-2D），设 100 上线、85 警戒红线与 0 下线。",
      opp: "纯震荡日里，J 探至 0 线下方并重新向上拐头，对应分时/分钟级低吸节点。",
      risk: "J 冲破 100 上线后拐头跌破 85 警戒红线，是典型的震荡日反弹高点预警。",
      pitfall: "仅适用于纯震荡日！一旦进入单边趋势日，指标会长时间钝化贴在 >100 或 <0，逆势操作极易被套。"
    },
    macdDiv: {
      title: "MACD 顶背离专测 (12,26,9)", tag: "逃顶专用",
      summary: "不滥用金叉死叉噪音，专职用于捕捉价格创新高而 DIF/红柱力度衰减的顶背离风险。",
      opp: "次级别（60分/30分）先探超跌区(≤35)后，等待 MACD 柱由绿翻红，可作右侧企稳确认。",
      risk: "日线/60分高位价格创新高但 DIF 与红柱双双走低，提示主升动能枯竭、行情步入尾声。",
      pitfall: "主升初段红柱放大期不要猜顶，等顶背离叠破 5 日生命线再果断离场。"
    },
    volHeap: {
      title: "堆量 / 极限量 / 绝对成交额", tag: "量价核心",
      summary: "一切择时围绕「指数 + 量能」展开：大盘看两市绝对成交额（2万亿/2.5万亿/3万亿四档），个股看持续堆量与单日倍量。",
      opp: "大盘放量站上 2–2.5 万亿以上，叠加个股 5 日均量持续高于 20 日均量 1.25× 以上的堆量或单日倍量站 5 日线。",
      risk: "两市低于 2 万亿属于地量轮动环境，缩量拉升切忌追高，容易一日游冲高回落。",
      pitfall: "区分「低位/突破堆量」与「高位天量滞涨/巨震」，高位放巨量不涨反而是派发预警。"
    }
  };

  window.LongMaiTimingEngine = {
    VERSION: "25.0",
    tdxSma,
    computeRiskCoeff,
    computeRangeOsc,
    computeMacdAndTopDiv,
    analyze,
    runBacktest,
    evaluateMarketRegime,
    buildReviewMarkdown,
    TIMING_DOCS
  };
})();
