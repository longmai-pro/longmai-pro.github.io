/* ==========================================================================
   LongMai v24.0 · Authentic 缠中说禅 108-Lesson Mathematical Engine
   --------------------------------------------------------------------------
   Full Axiom Implementation:
     1. Strict Sequential K-Line Inclusion Merging (第62课: 高高/低低 + 等高补判)
     2. 3-Tier Top/Bottom Fractals + 停顿确认法 (第82/83课: 强/标/弱中继 + 第4K停顿)
     3. Authentic 3-Mode Strokes + 跳空缺口成笔 (第65/77课: 新笔mGap>=3 / 老笔mGap>=4 / 灵敏)
     4. Characteristic-Sequence Segments with Type 1 & Type 2 Destruction (第67/71/78课)
     5. Triple-Tier ZhongShu: 笔中枢 + 线段大中枢 + 盘整类中枢 + 延伸/升级/扩展/新生 + 同级别分解(第38/39课)
     6. 4-Dimensional Divergence (MACD面积 × DIF高度 × 斜率 × 量能) + 零轴回抽 + 小转大预警
     7. Full Signals (1B/2B/类2B/准3B/3B/二三买重合/1S/2S/3S) + 风险机会标注
     8. Trend Geometry: 趋势线 / 平行通道 / 水平前高低 / 黄金分割(0.382·0.5·0.618) / 当下完全分类3路径预演
   ========================================================================== */
(() => {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. Indicators Bridge (delegates to LongMaiChanIndicators if loaded)
  // -------------------------------------------------------------------------
  function computeIndicators(bars, ctx = {}) {
    if (window.LongMaiChanIndicators?.computeAll) {
      return window.LongMaiChanIndicators.computeAll(bars, ctx);
    }
    const n = bars.length;
    const closes = bars.map((b) => b.c);
    const ma = (p) => {
      const out = new Array(n).fill(null);
      let s = 0;
      for (let i = 0; i < n; i++) {
        s += closes[i];
        if (i >= p) s -= closes[i - p];
        if (i >= p - 1) out[i] = +(s / p).toFixed(4);
      }
      return out;
    };
    const dif = new Array(n).fill(0), dea = new Array(n).fill(0), hist = new Array(n).fill(0);
    let e12 = closes[0] || 0, e26 = closes[0] || 0, sig = 0;
    for (let i = 1; i < n; i++) {
      e12 = closes[i] * (2 / 13) + e12 * (11 / 13);
      e26 = closes[i] * (2 / 27) + e26 * (25 / 27);
      dif[i] = +(e12 - e26).toFixed(4);
      sig = dif[i] * 0.2 + sig * 0.8;
      dea[i] = +sig.toFixed(4);
      hist[i] = +((dif[i] - dea[i]) * 2).toFixed(4);
    }
    return { ma5: ma(5), ma10: ma(10), ma20: ma(20), ma60: ma(60), dif, dea, hist };
  }

  // -------------------------------------------------------------------------
  // 2. Strict K-Line Inclusion Merging (第62课: 顺序迭代包含处理)
  // -------------------------------------------------------------------------
  function mergeKlines(bars) {
    if (!bars || !bars.length) return [];
    const merged = [];

    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (!merged.length) {
        const initDir = (bars.length > 1 && (bars[1].h > b.h || (bars[1].h === b.h && bars[1].l >= b.l))) ? 1 : -1;
        merged.push({
          idx: 0, h: b.h, l: b.l, c: b.c, o: b.o,
          rawStart: i, rawEnd: i, highRawIdx: i, lowRawIdx: i, count: 1, dir: initDir
        });
        continue;
      }

      const last = merged[merged.length - 1];
      const prev = merged.length >= 2 ? merged[merged.length - 2] : null;
      const isContained =
        (last.h >= b.h && last.l <= b.l) ||
        (b.h >= last.h && b.l <= last.l);

      if (isContained) {
        let dir = last.dir || 1;
        if (prev) {
          if (last.h > prev.h) dir = 1;
          else if (last.h < prev.h) dir = -1;
          else dir = last.l >= prev.l ? 1 : -1; // Equal-high tie-break
        }
        if (dir >= 0) {
          if (b.h >= last.h) { last.h = b.h; last.highRawIdx = i; }
          if (b.l > last.l)  { last.l = b.l; last.lowRawIdx = i; }
        } else {
          if (b.h < last.h)  { last.h = b.h; last.highRawIdx = i; }
          if (b.l <= last.l) { last.l = b.l; last.lowRawIdx = i; }
        }
        last.c = b.c;
        last.rawEnd = i;
        last.count += 1;
        last.dir = dir;
      } else {
        const dir = (b.h > last.h || (b.h === last.h && b.l > last.l)) ? 1 : -1;
        merged.push({
          idx: merged.length, h: b.h, l: b.l, c: b.c, o: b.o,
          rawStart: i, rawEnd: i, highRawIdx: i, lowRawIdx: i, count: 1, dir
        });
      }
    }
    return merged;
  }

  // -------------------------------------------------------------------------
  // 3. 3-Tier Top/Bottom Fractals + 停顿确认法 (第82/83课)
  // -------------------------------------------------------------------------
  function detectFractals(merged, bars, priceDigits) {
    const fractals = [];
    for (let i = 1; i < merged.length - 1; i++) {
      const a = merged[i - 1], m = merged[i], c = merged[i + 1];
      const isTop = m.h > a.h && m.h > c.h && m.l > a.l && m.l > c.l;
      const isBot = m.l < a.l && m.l < c.l && m.h < a.h && m.h < c.h;
      if (!isTop && !isBot) continue;

      const b3 = bars[c.rawEnd];
      const b4 = c.rawEnd + 1 < bars.length ? bars[c.rawEnd + 1] : null;

      if (isTop) {
        const strong = !!(b3 && b3.c < a.l);
        const normal = !!(b3 && (b3.c < m.l || (b3.c < b3.o && b3.c < (a.h + a.l) / 2)));
        const strength = strong ? "strong" : (normal ? "normal" : "weak");
        const pauseConfirmed = !!(b4 && b4.h <= m.h && (b4.c < c.l || (b4.c < b4.o && b4.c <= b3.c)));
        fractals.push({
          type: "top", mIdx: i, rawIdx: m.highRawIdx, confirmRaw: c.rawEnd,
          price: m.h, defensePrice: m.h, strong, strength, pauseConfirmed,
          detail: `${strong ? "强顶分型(击穿第1K低点)" : normal ? "标准顶分型" : "弱中继顶分型"}${pauseConfirmed ? " · 第4K停顿确认" : ""} · 压力位 ${m.h.toFixed(priceDigits)}`
        });
      } else {
        const strong = !!(b3 && b3.c > a.h);
        const normal = !!(b3 && (b3.c > m.h || (b3.c > b3.o && b3.c > (a.h + a.l) / 2)));
        const strength = strong ? "strong" : (normal ? "normal" : "weak");
        const pauseConfirmed = !!(b4 && b4.l >= m.l && (b4.c > c.h || (b4.c > b4.o && b4.c >= b3.c)));
        fractals.push({
          type: "bot", mIdx: i, rawIdx: m.lowRawIdx, confirmRaw: c.rawEnd,
          price: m.l, defensePrice: m.l, strong, strength, pauseConfirmed,
          detail: `${strong ? "强底分型(突破第1K高点)" : normal ? "标准底分型" : "弱中继底分型"}${pauseConfirmed ? " · 第4K停顿确认" : ""} · 止损位 ${m.l.toFixed(priceDigits)}`
        });
      }
    }
    return fractals;
  }

  // -------------------------------------------------------------------------
  // 4. Authentic 3-Mode Strokes + 跳空缺口成笔 (第65/77课)
  //    Fixes the v22 bug where New Bi wrongly enforced Old Bi's mGap >= 4!
  // -------------------------------------------------------------------------
  function hasSignificantGap(bars, iStart, iEnd) {
    const a = Math.max(1, iStart + 1), b = Math.min(bars.length - 1, iEnd);
    for (let i = a; i <= b; i++) {
      const p = bars[i - 1], cur = bars[i];
      if (cur.l > p.h * 1.003 || cur.h < p.l * 0.997) return true;
    }
    return false;
  }

  function buildStrokes(merged, fractals, bars, mode = "new", allowGapBi = true) {
    // Authentic Lesson 77 New Bi: no shared merged K-lines => mIdx diff >= 3 (4 merged bars) & raw diff >= 4 (5 raw bars)
    // Authentic Lesson 65 Old Bi: >= 1 independent merged K-line between fractals => mIdx diff >= 4 & raw diff >= 4
    // Loose / Sub-Bi: mIdx diff >= 2 & raw diff >= 3
    const minMergedGap = mode === "old" ? 4 : (mode === "loose" ? 2 : 3);
    const minRawGap = mode === "loose" ? 3 : 4;

    const pivots = [];

    const checkPair = (prev, cur) => {
      if (prev.type === cur.type) return { ok: false, gapBi: false };
      const mGap = cur.mIdx - prev.mIdx;
      const rGap = cur.rawIdx - prev.rawIdx;
      const gapOk = allowGapBi && mGap >= 2 && rGap >= 2 && hasSignificantGap(bars, prev.rawIdx, cur.rawIdx);
      const normOk = mGap >= minMergedGap && rGap >= minRawGap;
      if (!normOk && !gapOk) return { ok: false, gapBi: false };

      if (prev.type === "bot" && cur.type === "top") {
        if (cur.price <= prev.price) return { ok: false, gapBi: false };
        for (let k = prev.mIdx + 1; k < cur.mIdx; k++) {
          if (merged[k].h > cur.price) return { ok: false, gapBi: false };
        }
      } else if (prev.type === "top" && cur.type === "bot") {
        if (cur.price >= prev.price) return { ok: false, gapBi: false };
        for (let k = prev.mIdx + 1; k < cur.mIdx; k++) {
          if (merged[k].l < cur.price) return { ok: false, gapBi: false };
        }
      }
      return { ok: true, gapBi: !normOk && gapOk };
    };

    for (const fx of fractals) {
      if (!pivots.length) {
        pivots.push({ ...fx, gapBi: false });
        continue;
      }
      const last = pivots[pivots.length - 1];
      if (fx.type === last.type) {
        if (fx.type === "top" && fx.price >= last.price) pivots[pivots.length - 1] = { ...fx, gapBi: last.gapBi };
        else if (fx.type === "bot" && fx.price <= last.price) pivots[pivots.length - 1] = { ...fx, gapBi: last.gapBi };
      } else {
        const res = checkPair(last, fx);
        if (res.ok) {
          pivots.push({ ...fx, gapBi: res.gapBi });
        } else if (pivots.length >= 2) {
          const prev2 = pivots[pivots.length - 2];
          if (fx.type === "bot" && prev2.type === "bot" && fx.price < prev2.price) {
            pivots.pop();
            pivots[pivots.length - 1] = { ...fx, gapBi: false };
          } else if (fx.type === "top" && prev2.type === "top" && fx.price > prev2.price) {
            pivots.pop();
            pivots[pivots.length - 1] = { ...fx, gapBi: false };
          }
        }
      }
    }

    const avgVolOf = (a, b) => {
      let sum = 0, cnt = 0;
      for (let i = Math.max(0, a); i <= Math.min(bars.length - 1, b); i++) { sum += bars[i].v || 0; cnt++; }
      return cnt ? sum / cnt : 0;
    };

    const strokes = [];
    for (let i = 0; i < pivots.length - 1; i++) {
      const a = pivots[i], b = pivots[i + 1];
      const dir = b.type === "top" ? 1 : -1;
      const pct = +(((b.price / Math.max(0.0001, a.price)) - 1) * 100).toFixed(2);
      const barsCount = Math.max(1, b.rawIdx - a.rawIdx + 1);
      strokes.push({
        id: i, dir,
        startRaw: a.rawIdx, endRaw: b.rawIdx, startM: a.mIdx, endM: b.mIdx,
        startPrice: a.price, endPrice: b.price,
        hi: Math.max(a.price, b.price), lo: Math.min(a.price, b.price),
        pct, barsCount,
        slope: +(Math.abs(pct) / barsCount).toFixed(3),
        avgVol: avgVolOf(a.rawIdx, b.rawIdx),
        isGapBi: !!b.gapBi,
        endFractal: b,
        confirmed: true
      });
    }

    // Live unconfirmed preview stroke
    let pendingStroke = null;
    if (pivots.length && bars.length) {
      const last = pivots[pivots.length - 1];
      if (last.rawIdx < bars.length - 1) {
        let bestIdx = last.rawIdx + 1;
        if (last.type === "bot") {
          for (let i = last.rawIdx + 1; i < bars.length; i++) if (bars[i].h >= bars[bestIdx].h) bestIdx = i;
          if (bars[bestIdx].h > last.price) {
            const pct = +(((bars[bestIdx].h / Math.max(0.0001, last.price)) - 1) * 100).toFixed(2);
            const bc = bestIdx - last.rawIdx + 1;
            pendingStroke = {
              id: strokes.length, dir: 1,
              startRaw: last.rawIdx, endRaw: bestIdx, startPrice: last.price, endPrice: bars[bestIdx].h,
              hi: bars[bestIdx].h, lo: last.price, pct, barsCount: bc,
              slope: +(Math.abs(pct) / bc).toFixed(3), avgVol: avgVolOf(last.rawIdx, bestIdx), confirmed: false
            };
          }
        } else {
          for (let i = last.rawIdx + 1; i < bars.length; i++) if (bars[i].l <= bars[bestIdx].l) bestIdx = i;
          if (bars[bestIdx].l < last.price) {
            const pct = +(((bars[bestIdx].l / Math.max(0.0001, last.price)) - 1) * 100).toFixed(2);
            const bc = bestIdx - last.rawIdx + 1;
            pendingStroke = {
              id: strokes.length, dir: -1,
              startRaw: last.rawIdx, endRaw: bestIdx, startPrice: last.price, endPrice: bars[bestIdx].l,
              hi: last.price, lo: bars[bestIdx].l, pct, barsCount: bc,
              slope: +(Math.abs(pct) / bc).toFixed(3), avgVol: avgVolOf(last.rawIdx, bestIdx), confirmed: false
            };
          }
        }
      }
    }

    return { pivots, strokes, pendingStroke };
  }

  // -------------------------------------------------------------------------
  // 5. Segments / XianDuan with Type 1 (No Gap) & Type 2 (Gap) Destruction (第67/71/78课)
  // -------------------------------------------------------------------------
  function buildSegments(strokes) {
    if (strokes.length < 3) return [];

    const mergeCharSeq = (elems, segDir) => {
      const out = [];
      for (const el of elems) {
        if (!out.length) { out.push({ ...el }); continue; }
        const last = out[out.length - 1];
        const contained = (last.hi >= el.hi && last.lo <= el.lo) || (el.hi >= last.hi && el.lo <= last.lo);
        if (contained) {
          if (segDir === 1) {
            last.hi = Math.max(last.hi, el.hi);
            last.lo = Math.max(last.lo, el.lo);
          } else {
            last.hi = Math.min(last.hi, el.hi);
            last.lo = Math.min(last.lo, el.lo);
          }
          last.endStrokeIdx = el.strokeIdx;
        } else {
          out.push({ ...el });
        }
      }
      return out;
    };

    // Helper for Type 2 Destruction: verify reverse characteristic sequence forms opposite fractal
    const hasReverseFractal = (fromStrokeIdx, origDir) => {
      const revRaw = [];
      for (let j = fromStrokeIdx; j < strokes.length; j++) {
        if (strokes[j].dir === origDir) {
          revRaw.push({ strokeIdx: j, hi: strokes[j].hi, lo: strokes[j].lo });
        }
        const mRev = mergeCharSeq(revRaw, -origDir);
        if (mRev.length >= 3) {
          const k = mRev.length;
          const r1 = mRev[k - 3], r2 = mRev[k - 2], r3 = mRev[k - 1];
          if (origDir === 1 && r2.lo < r1.lo && r2.lo < r3.lo && r2.hi < r1.hi && r2.hi < r3.hi) return true;
          if (origDir === -1 && r2.hi > r1.hi && r2.hi > r3.hi && r2.lo > r1.lo && r2.lo > r3.lo) return true;
        }
      }
      return false;
    };

    const segments = [];
    let segStart = 0;

    // The data window can begin mid-segment. A lone first stroke whose
    // extreme is never retested must not lock the direction for the whole
    // chart. Start at the first overlapping triplet that extends in its
    // own direction. Keep original stroke indices for overlays and replay.
    while (segStart <= strokes.length - 3) {
      const a = strokes[segStart], b = strokes[segStart + 1], c = strokes[segStart + 2];
      const overlap = Math.min(a.hi, b.hi, c.hi) > Math.max(a.lo, b.lo, c.lo);
      const extendsFirst = a.dir * (c.endPrice - a.endPrice) >= 0;
      const holdsStart = a.dir * (b.endPrice - a.startPrice) >= 0;
      if (overlap && extendsFirst && holdsStart) break;
      segStart++;
    }

    while (segStart <= strokes.length - 3) {
      const segDir = strokes[segStart].dir;
      let segEnd = -1, breakType = 1;
      const charRaw = [];

      for (let i = segStart + 1; i < strokes.length; i++) {
        if (strokes[i].dir === -segDir) {
          charRaw.push({ strokeIdx: i, hi: strokes[i].hi, lo: strokes[i].lo });
        }
        if (i >= segStart + 2 && charRaw.length >= 3) {
          const mSeq = mergeCharSeq(charRaw, segDir);
          if (mSeq.length >= 3) {
            const m = mSeq.length;
            const e1 = mSeq[m - 3], e2 = mSeq[m - 2], e3 = mSeq[m - 1];
            if (segDir === 1 && e2.hi > e1.hi && e2.hi > e3.hi && e2.lo > e1.lo && e2.lo > e3.lo) {
              const hasGap = e2.lo > e1.hi; // Gap between characteristic element 1 & 2!
              const type2Ok = !hasGap || e3.lo <= e1.hi || hasReverseFractal(e2.strokeIdx, 1);
              if (type2Ok) {
                let bestIdx = segStart;
                for (let k = segStart; k < e2.strokeIdx; k++) {
                  if (strokes[k].dir === 1 && strokes[k].endPrice >= strokes[bestIdx].endPrice) bestIdx = k;
                }
                if (bestIdx - segStart >= 2) { segEnd = bestIdx; breakType = hasGap ? 2 : 1; break; }
              }
            } else if (segDir === -1 && e2.lo < e1.lo && e2.lo < e3.lo && e2.hi < e1.hi && e2.hi < e3.hi) {
              const hasGap = e2.hi < e1.lo;
              const type2Ok = !hasGap || e3.hi >= e1.lo || hasReverseFractal(e2.strokeIdx, -1);
              if (type2Ok) {
                let bestIdx = segStart;
                for (let k = segStart; k < e2.strokeIdx; k++) {
                  if (strokes[k].dir === -1 && strokes[k].endPrice <= strokes[bestIdx].endPrice) bestIdx = k;
                }
                if (bestIdx - segStart >= 2) { segEnd = bestIdx; breakType = hasGap ? 2 : 1; break; }
              }
            }
          }
        }
      }

      if (segEnd === -1) {
        let bestIdx = segStart;
        for (let k = segStart; k < strokes.length; k++) {
          if (strokes[k].dir === segDir) {
            if (segDir === 1 && strokes[k].endPrice >= strokes[bestIdx].endPrice) bestIdx = k;
            if (segDir === -1 && strokes[k].endPrice <= strokes[bestIdx].endPrice) bestIdx = k;
          }
        }
        if (bestIdx - segStart >= 2) {
          const sp = strokes[segStart].startPrice, ep = strokes[bestIdx].endPrice;
          segments.push({
            id: segments.length, dir: segDir, startStroke: segStart, endStroke: bestIdx,
            startRaw: strokes[segStart].startRaw, endRaw: strokes[bestIdx].endRaw,
            startPrice: sp, endPrice: ep, hi: Math.max(sp, ep), lo: Math.min(sp, ep),
            breakType: 0, confirmed: false
          });
        }
        break;
      }

      const sp = strokes[segStart].startPrice, ep = strokes[segEnd].endPrice;
      segments.push({
        id: segments.length, dir: segDir, startStroke: segStart, endStroke: segEnd,
        startRaw: strokes[segStart].startRaw, endRaw: strokes[segEnd].endRaw,
        startPrice: sp, endPrice: ep, hi: Math.max(sp, ep), lo: Math.min(sp, ep),
        breakType, confirmed: true
      });
      segStart = segEnd + 1;
    }

    return segments;
  }

  // -------------------------------------------------------------------------
  // 6. Triple-Tier ZhongShu + 4 Evolution States + 同级别分解 (第17/20/38/39/63课)
  // -------------------------------------------------------------------------
  function buildZhongShuSuite(strokes, segments, bars) {
    // --- Tier 1: 笔中枢 (Stroke ZhongShu) ---
    const hubs = [];
    if (strokes.length >= 4) {
      let i = 1;
      while (i <= strokes.length - 3) {
        const s1 = strokes[i], s2 = strokes[i + 1], s3 = strokes[i + 2];
        const zg = Math.min(s1.hi, s2.hi, s3.hi);
        const zd = Math.max(s1.lo, s2.lo, s3.lo);

        if (zg > zd) {
          const entryIdx = i - 1;
          const entryDir = entryIdx >= 0 ? strokes[entryIdx].dir : s1.dir;
          let gg = Math.max(s1.hi, s2.hi, s3.hi);
          let dd = Math.min(s1.lo, s2.lo, s3.lo);
          let endStroke = i + 2;
          let count = 3;

          let j = i + 3;
          while (j < strokes.length) {
            const sj = strokes[j];
            const next = j + 1 < strokes.length ? strokes[j + 1] : null;
            if (sj.dir === 1 && sj.endPrice > zg && (!next || next.endPrice >= zg)) break;
            if (sj.dir === -1 && sj.endPrice < zd && (!next || next.endPrice <= zd)) break;
            if (sj.lo <= zg && sj.hi >= zd) {
              endStroke = j;
              gg = Math.max(gg, sj.hi);
              dd = Math.min(dd, sj.lo);
              count++;
              j++;
            } else {
              break;
            }
          }

          const exitIdx = endStroke + 1 < strokes.length ? endStroke + 1 : -1;
          const ampPct = +(((zg - zd) / Math.max(0.0001, zd)) * 100).toFixed(2);
          const prevHub = hubs.length ? hubs[hubs.length - 1] : null;
          let evolution = "延伸震荡";
          let expanded = false;
          if (count >= 9) evolution = "升级变盘(≥9笔)";
          else if (prevHub) {
            if (zd > prevHub.zg) {
              if (dd <= prevHub.gg) { evolution = "中枢扩展(GG-DD碰触)"; expanded = true; }
              else evolution = "中枢新生·上涨";
            } else if (zg < prevHub.zd) {
              if (gg >= prevHub.dd) { evolution = "中枢扩展(GG-DD碰触)"; expanded = true; }
              else evolution = "中枢新生·下跌";
            } else {
              evolution = "中枢扩展重叠";
              expanded = true;
            }
          }

          hubs.push({
            id: hubs.length + 1, tier: "stroke", dir: entryDir,
            entryStrokeIdx: entryIdx, startStrokeIdx: i, endStrokeIdx: endStroke, exitStrokeIdx: exitIdx,
            startRaw: strokes[i].startRaw, endRaw: strokes[endStroke].endRaw,
            zg: +zg.toFixed(3), zd: +zd.toFixed(3), gg: +gg.toFixed(3), dd: +dd.toFixed(3),
            ampPct, strokeCount: count, upgraded: count >= 9, expanded, evolution,
            lesson: count >= 9 ? "第20/63课(9笔升级)" : (expanded ? "第20课(中枢扩展)" : "第17课(标准笔中枢)")
          });

          // Advance right after hub exit so back-to-back hubs are never skipped!
          i = exitIdx >= 0 ? Math.max(endStroke + 1, exitIdx + 1) : endStroke + 2;
        } else {
          i += 1;
        }
      }
    }

    // --- Tier 2: 线段大中枢 (Segment Higher-Level ZhongShu) ---
    const segHubs = [];
    if (segments.length >= 4) {
      let i = 1;
      while (i <= segments.length - 3) {
        const a = segments[i], b = segments[i + 1], c = segments[i + 2];
        const zg = Math.min(a.hi, b.hi, c.hi);
        const zd = Math.max(a.lo, b.lo, c.lo);
        if (zg > zd) {
          let endSeg = i + 2, gg = Math.max(a.hi, b.hi, c.hi), dd = Math.min(a.lo, b.lo, c.lo), cnt = 3;
          let j = i + 3;
          while (j < segments.length && segments[j].lo <= zg && segments[j].hi >= zd) {
            endSeg = j; gg = Math.max(gg, segments[j].hi); dd = Math.min(dd, segments[j].lo); cnt++; j++;
          }
          segHubs.push({
            id: segHubs.length + 1, tier: "segment", dir: segments[i - 1]?.dir || 1,
            startRaw: segments[i].startRaw, endRaw: segments[endSeg].endRaw,
            zg: +zg.toFixed(3), zd: +zd.toFixed(3), gg: +gg.toFixed(3), dd: +dd.toFixed(3),
            segCount: cnt, ampPct: +(((zg - zd) / Math.max(0.0001, zd)) * 100).toFixed(2),
            lesson: "第63课(线段大中枢)"
          });
          i = endSeg + 2;
        } else {
          i += 1;
        }
      }
    }

    // --- Tier 3: 强势盘整类中枢 (Sub-Level Bull-Flag / Tight Sideways Platform Detector) ---
    // Catches 8-32 bar consolidation platforms inside long bull/bear strokes (including mid-air flags in +100% rallies!)
    const quasiHubs = [];
    for (const s of strokes) {
      if (s.barsCount < 12) continue;
      const isBigMove = Math.abs(s.pct || 0) >= 60;
      const maxAmp = isBigMove ? 0.28 : 0.22;
      const winLens = isBigMove ? [10, 14, 18] : [Math.min(16, Math.max(9, Math.floor(s.barsCount * 0.45)))];
      let bestWin = null;

      for (const winLen of winLens) {
        if (s.endRaw - s.startRaw < winLen + 3) continue;
        for (let p = s.startRaw + 2; p <= s.endRaw - winLen - 1; p++) {
          let hi = -Infinity, lo = Infinity;
          for (let k = p; k < p + winLen; k++) {
            const bh = Math.max(bars[k].o, bars[k].c), bl = Math.min(bars[k].o, bars[k].c);
            if (bh > hi) hi = bh;
            if (bl < lo) lo = bl;
          }
          const amp = (hi - lo) / Math.max(0.0001, lo);
          if (amp > maxAmp || amp < 0.015 || amp >= Math.abs(s.pct / 100) * 0.45) continue;

          // Skip ONLY if an existing stroke hub overlaps BOTH time AND price box!
          const coveredByHub = hubs.some((h) =>
            h.startRaw <= (p + winLen - 1) && h.endRaw >= p && lo <= h.zg * 1.04 && hi >= h.zd * 0.96
          );
          if (coveredByHub) continue;

          // Extend window rightwards while closes stay near [lo, hi]
          let qEnd = p + winLen - 1;
          while (qEnd + 1 < s.endRaw && bars[qEnd + 1].c <= hi * 1.035 && bars[qEnd + 1].c >= lo * 0.965) {
            qEnd++;
          }
          const span = qEnd - p + 1;
          const score = span - amp * 25;
          if (!bestWin || score > bestWin.score) {
            bestWin = { startRaw: p, endRaw: qEnd, span, score, zg: +hi.toFixed(3), zd: +lo.toFixed(3), ampPct: +(amp * 100).toFixed(1) };
          }
        }
      }
      if (bestWin && bestWin.span >= 9) {
        quasiHubs.push({
          id: quasiHubs.length + 1, tier: "quasi", dir: s.dir,
          startRaw: bestWin.startRaw, endRaw: bestWin.endRaw, span: bestWin.span,
          zg: bestWin.zg, zd: bestWin.zd, ampPct: bestWin.ampPct,
          gg: bestWin.zg, dd: bestWin.zd,
          lesson: "第17/63课(次级别盘整类中枢)"
        });
      }
    }

    // --- 同级别分解线 (Lesson 38/39 Same-Level Decomposition Splits) ---
    const sameLevelSplits = [];
    for (let k = 0; k < segments.length; k++) {
      const seg = segments[k];
      if (!seg.confirmed) continue;
      const pct = ((seg.endPrice / Math.max(0.0001, seg.startPrice)) - 1) * 100;
      sameLevelSplits.push({
        id: k + 1, rawIdx: seg.endRaw, price: seg.endPrice, dir: seg.dir,
        label: seg.dir === 1 ? `同级分解·涨段完(${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)` : `同级分解·跌段完(${pct.toFixed(1)}%)`,
        lesson: "第38/39课(同级别分解)"
      });
    }

    return { hubs, segHubs, quasiHubs, sameLevelSplits };
  }

  // -------------------------------------------------------------------------
  // 7. 4-Dimensional Divergence Engine (MACD面积 × DIF高度 × 斜率 × 量能) + 零轴回抽
  // -------------------------------------------------------------------------
  function computeStrokeMacd(stroke, ind) {
    let posArea = 0, negArea = 0, maxDif = -Infinity, minDif = Infinity;
    const a = Math.max(0, stroke.startRaw);
    const b = Math.min(ind.hist.length - 1, stroke.endRaw);
    for (let i = a; i <= b; i++) {
      const h = ind.hist[i] || 0;
      if (h > 0) posArea += h;
      else negArea += Math.abs(h);
      if (ind.dif[i] > maxDif) maxDif = ind.dif[i];
      if (ind.dif[i] < minDif) minDif = ind.dif[i];
    }
    const force = stroke.dir === 1 ? posArea : negArea;
    return {
      posArea: +posArea.toFixed(3),
      negArea: +negArea.toFixed(3),
      force: +force.toFixed(3),
      peakDif: +(stroke.dir === 1 ? maxDif : minDif).toFixed(4)
    };
  }

  function evaluate4DDivergence(sPrev, sCur, ind) {
    if (!sPrev || !sCur || sPrev.dir !== sCur.dir) return { ok: false, score: 0, ratio: 1 };
    const f1 = Math.max(0.0001, sPrev.macd.force);
    const f2 = sCur.macd.force;
    const areaRatio = +(f2 / f1).toFixed(2);

    const d1 = Math.max(0.0001, Math.abs(sPrev.macd.peakDif));
    const d2 = Math.abs(sCur.macd.peakDif);
    const difRatio = +(d2 / d1).toFixed(2);

    const sl1 = Math.max(0.001, sPrev.slope || 0.1);
    const sl2 = sCur.slope || 0.1;
    const slopeRatio = +(sl2 / sl1).toFixed(2);

    const v1 = Math.max(1, sPrev.avgVol || 1);
    const v2 = sCur.avgVol || 1;
    const volRatio = +(v2 / v1).toFixed(2);

    // Check if DIF returned near zero-axis between sPrev.endRaw and sCur.startRaw (Lesson 24/25!)
    let zeroPullback = false;
    const peakRef = Math.abs(sPrev.macd.peakDif);
    for (let i = Math.max(0, sPrev.endRaw); i <= Math.min(ind.dif.length - 1, sCur.startRaw); i++) {
      if (Math.abs(ind.dif[i]) <= peakRef * 0.35 || (sPrev.dir === 1 && ind.dif[i] <= 0) || (sPrev.dir === -1 && ind.dif[i] >= 0)) {
        zeroPullback = true; break;
      }
    }

    const priceExtreme = sCur.dir === -1
      ? (sCur.endPrice <= sPrev.endPrice * 1.005)
      : (sCur.endPrice >= sPrev.endPrice * 0.995);

    // Weighted 4D Divergence Score (0-100: higher = clearer exhaustion/divergence)
    let score = 0;
    if (areaRatio < 0.92) score += Math.min(42, Math.round((1 - areaRatio) * 70));
    if (difRatio < 0.95)  score += Math.min(25, Math.round((1 - difRatio) * 45));
    if (slopeRatio < 0.90) score += Math.min(18, Math.round((1 - slopeRatio) * 35));
    if (volRatio < 0.92)  score += Math.min(10, Math.round((1 - volRatio) * 20));
    if (zeroPullback) score += 8;
    score = Math.min(99, score);

    const macdWeaker = areaRatio < 0.92 || difRatio < 0.90;
    const ok = priceExtreme && (macdWeaker || score >= 48);

    return {
      ok, score, ratio: areaRatio,
      areaPct: Math.round(areaRatio * 100),
      difPct: Math.round(difRatio * 100),
      slopePct: Math.round(slopeRatio * 100),
      volPct: Math.round(volRatio * 100),
      zeroPullback
    };
  }

  function detectSignals(strokes, hubs, quasiHubs, ind, bars, priceDigits) {
    strokes.forEach((s) => { s.macd = computeStrokeMacd(s, ind); });

    const signals = [];
    const seenKey = new Set();
    const pushSig = (sig) => {
      const key = `${sig.rawIdx}:${sig.code}`;
      if (seenKey.has(key)) return;
      seenKey.add(key);
      signals.push(sig);
    };

    const fmt4D = (div) =>
      `4维背驰分 ${div.score}（面积${div.areaPct}% · DIF${div.difPct}% · 斜率${div.slopePct}% · 量${div.volPct}%${div.zeroPullback ? " · 回抽零轴✓" : ""}）`;

    // 1) ZhongShu-Anchored Signals (1B / 2B / L2B / 3B / 准3B / 二三买重合 / 1S / 2S / 3S)
    for (let hIdx = 0; hIdx < hubs.length; hIdx++) {
      const hub = hubs[hIdx];
      const entry = hub.entryStrokeIdx >= 0 ? strokes[hub.entryStrokeIdx] : null;
      const leaveIdx = hub.endStrokeIdx + 1;
      const leaveStroke = leaveIdx < strokes.length ? strokes[leaveIdx] : null;

      // Downward Exit
      if (leaveStroke && leaveStroke.dir === -1 && leaveStroke.endPrice < hub.zd) {
        let refDown = entry && entry.dir === -1 ? entry : null;
        if (!refDown) {
          for (let k = hub.startStrokeIdx; k <= hub.endStrokeIdx; k++) {
            if (strokes[k].dir === -1 && (!refDown || strokes[k].macd.force > refDown.macd.force)) refDown = strokes[k];
          }
        }
        const div = evaluate4DDivergence(refDown, leaveStroke, ind);
        const isTrendDown = hIdx > 0 && hubs[hIdx - 1].zd > hub.zg;
        if (div.ok) {
          pushSig({
            code: "1B", label: isTrendDown ? "趋势一买" : "一买", side: "buy",
            rawIdx: leaveStroke.endRaw, price: leaveStroke.endPrice, time: bars[leaveStroke.endRaw]?.t || "",
            hubId: hub.id, lesson: isTrendDown ? "第24课(趋势底背驰)" : "第25课(盘整底背驰)",
            defensePrice: leaveStroke.endPrice, div4d: div,
            detail: `${isTrendDown ? "双中枢趋势" : "单中枢盘整"}底背驰 · ${fmt4D(div)}`
          });

          const pullIdx = leaveIdx + 2;
          if (pullIdx < strokes.length) {
            const sUp = strokes[leaveIdx + 1], sPull = strokes[pullIdx];
            if (sUp?.dir === 1 && sPull?.dir === -1 && sPull.endPrice > leaveStroke.endPrice) {
              pushSig({
                code: "2B", label: "二买", side: "buy",
                rawIdx: sPull.endRaw, price: sPull.endPrice, time: bars[sPull.endRaw]?.t || "",
                hubId: hub.id, lesson: "第20/29课(右侧二买)", defensePrice: leaveStroke.endPrice,
                detail: `一买后首次回踩不破前低(${leaveStroke.endPrice.toFixed(priceDigits)}) · 止损位 ${leaveStroke.endPrice.toFixed(priceDigits)}`
              });
              const pull2 = strokes[pullIdx + 2];
              if (pull2?.dir === -1 && pull2.endPrice >= sPull.endPrice * 0.995) {
                pushSig({
                  code: "L2B", label: "类二买", side: "buy",
                  rawIdx: pull2.endRaw, price: pull2.endPrice, time: bars[pull2.endRaw]?.t || "",
                  hubId: hub.id, lesson: "第29课(类二买蓄势)", defensePrice: sPull.endPrice,
                  detail: `二买后二次回踩抬高底(${pull2.endPrice.toFixed(priceDigits)}) · 多头蓄势买点`
                });
              }
            }
          }
        }

        const reb = strokes[leaveIdx + 1];
        if (reb && reb.dir === 1 && reb.endPrice <= hub.zd) {
          pushSig({
            code: "3S", label: "三卖", side: "sell",
            rawIdx: reb.endRaw, price: reb.endPrice, time: bars[reb.endRaw]?.t || "",
            hubId: hub.id, lesson: "第20课(中枢三卖)", defensePrice: hub.zd,
            detail: `跌破中枢#${hub.id}下沿 ZD(${hub.zd.toFixed(priceDigits)}) 后反抽不过，严防加速下杀`
          });
        }
      }

      // Upward Exit
      if (leaveStroke && leaveStroke.dir === 1 && leaveStroke.endPrice > hub.zg) {
        let refUp = entry && entry.dir === 1 ? entry : null;
        if (!refUp) {
          for (let k = hub.startStrokeIdx; k <= hub.endStrokeIdx; k++) {
            if (strokes[k].dir === 1 && (!refUp || strokes[k].macd.force > refUp.macd.force)) refUp = strokes[k];
          }
        }
        const div = evaluate4DDivergence(refUp, leaveStroke, ind);
        const isTrendUp = hIdx > 0 && hubs[hIdx - 1].zg < hub.zd;

        const pull = strokes[leaveIdx + 1];
        if (pull && pull.dir === -1) {
          if (pull.endPrice >= hub.zg) {
            // Check if this 3B also overlaps with a recent 2B!
            const near2B = signals.some((x) => x.code === "2B" && Math.abs(x.rawIdx - pull.endRaw) <= 2);
            pushSig({
              code: "3B", label: near2B ? "二三买重合" : "三买", side: "buy",
              rawIdx: pull.endRaw, price: pull.endPrice, time: bars[pull.endRaw]?.t || "",
              hubId: hub.id, lesson: "第20课(主升三买)", defensePrice: hub.zg,
              detail: `突破中枢#${hub.id}上沿 ZG(${hub.zg.toFixed(priceDigits)}) 后回踩不破 · 止损位 ZG ${hub.zg.toFixed(priceDigits)}`
            });
          } else if (pull.endPrice >= hub.zg * 0.988 && pull.endPrice > (hub.zg + hub.zd) / 2) {
            pushSig({
              code: "3B", label: "准三买", side: "buy",
              rawIdx: pull.endRaw, price: pull.endPrice, time: bars[pull.endRaw]?.t || "",
              hubId: hub.id, lesson: "第20课(强势准三买)", defensePrice: hub.zd,
              detail: `回踩微触中枢#${hub.id}上沿 ZG(${hub.zg.toFixed(priceDigits)}) 随即企稳，构成强势准三买`
            });
          }
        }

        if (div.ok) {
          pushSig({
            code: "1S", label: isTrendUp ? "趋势一卖" : "一卖", side: "sell",
            rawIdx: leaveStroke.endRaw, price: leaveStroke.endPrice, time: bars[leaveStroke.endRaw]?.t || "",
            hubId: hub.id, lesson: isTrendUp ? "第24课(趋势顶背驰)" : "第25课(盘整顶背驰)",
            defensePrice: leaveStroke.endPrice, div4d: div,
            detail: `${isTrendUp ? "双中枢趋势" : "单中枢盘整"}顶背驰 · ${fmt4D(div)}`
          });

          const rebIdx = leaveIdx + 2;
          if (rebIdx < strokes.length) {
            const sDn = strokes[leaveIdx + 1], sReb = strokes[rebIdx];
            if (sDn?.dir === -1 && sReb?.dir === 1 && sReb.endPrice < leaveStroke.endPrice) {
              pushSig({
                code: "2S", label: "二卖", side: "sell",
                rawIdx: sReb.endRaw, price: sReb.endPrice, time: bars[sReb.endRaw]?.t || "",
                hubId: hub.id, lesson: "第20/29课(右侧二卖)", defensePrice: leaveStroke.endPrice,
                detail: `一卖后首次反弹不过前高(${leaveStroke.endPrice.toFixed(priceDigits)}) · 右侧离场卖点`
              });
            }
          }
        }
      }

      // Internal ZhongShu extreme divergence (e.g. sharp washout below ZD inside extended hub!)
      let lowestDown = null, prevDown = null, highestUp = null, prevUp = null;
      for (let k = hub.startStrokeIdx; k <= hub.endStrokeIdx; k++) {
        const s = strokes[k];
        if (s.dir === -1) {
          if (lowestDown && s.endPrice < lowestDown.endPrice) { prevDown = lowestDown; lowestDown = s; }
          else if (!lowestDown) lowestDown = s;
        } else {
          if (highestUp && s.endPrice > highestUp.endPrice) { prevUp = highestUp; highestUp = s; }
          else if (!highestUp) highestUp = s;
        }
      }
      if (lowestDown && lowestDown.endPrice < hub.zd * 0.992) {
        const ref = prevDown || (entry?.dir === -1 ? entry : null);
        const div = evaluate4DDivergence(ref, lowestDown, ind);
        if (div.ok) {
          pushSig({
            code: "1B", label: "一买·背驰底", side: "buy",
            rawIdx: lowestDown.endRaw, price: lowestDown.endPrice, time: bars[lowestDown.endRaw]?.t || "",
            hubId: hub.id, lesson: "第25课(中枢下沿背驰底)", defensePrice: lowestDown.endPrice, div4d: div,
            detail: `下破中枢#${hub.id}下沿创新低(${lowestDown.endPrice.toFixed(priceDigits)}) · ${fmt4D(div)}`
          });
        }
      }
      if (highestUp && highestUp.endPrice > hub.zg * 1.008) {
        const ref = prevUp || (entry?.dir === 1 ? entry : null);
        const div = evaluate4DDivergence(ref, highestUp, ind);
        if (div.ok) {
          pushSig({
            code: "1S", label: "一卖·背驰顶", side: "sell",
            rawIdx: highestUp.endRaw, price: highestUp.endPrice, time: bars[highestUp.endRaw]?.t || "",
            hubId: hub.id, lesson: "第25课(中枢上沿背驰顶)", defensePrice: highestUp.endPrice, div4d: div,
            detail: `上破中枢#${hub.id}上沿创新高(${highestUp.endPrice.toFixed(priceDigits)}) · ${fmt4D(div)}`
          });
        }
      }
    }

    // 2) Classic a-b-c 盘整背驰 + 小转大突袭反转
    for (let k = 2; k < strokes.length; k++) {
      const sPrev = strokes[k - 2], sCur = strokes[k];
      if (!sPrev || !sCur || sPrev.dir !== sCur.dir) continue;
      const div = evaluate4DDivergence(sPrev, sCur, ind);
      if (div.ok) {
        if (sCur.dir === -1 && sCur.endPrice < sPrev.endPrice) {
          pushSig({
            code: "1B", label: "一买", side: "buy",
            rawIdx: sCur.endRaw, price: sCur.endPrice, time: bars[sCur.endRaw]?.t || "",
            hubId: 0, lesson: "第25课(a-b-c盘整底背驰)", defensePrice: sCur.endPrice, div4d: div,
            detail: `盘整底背驰 · ${fmt4D(div)}`
          });
          if (k + 2 < strokes.length && strokes[k + 2].dir === -1 && strokes[k + 2].endPrice > sCur.endPrice) {
            pushSig({
              code: "2B", label: "二买", side: "buy",
              rawIdx: strokes[k + 2].endRaw, price: strokes[k + 2].endPrice, time: bars[strokes[k + 2].endRaw]?.t || "",
              hubId: 0, lesson: "第29课(盘整后二买)", defensePrice: sCur.endPrice,
              detail: `底背驰后回踩不破前低(${sCur.endPrice.toFixed(priceDigits)}) · 右侧二买`
            });
          }
        } else if (sCur.dir === 1 && sCur.endPrice > sPrev.endPrice) {
          pushSig({
            code: "1S", label: "一卖", side: "sell",
            rawIdx: sCur.endRaw, price: sCur.endPrice, time: bars[sCur.endRaw]?.t || "",
            hubId: 0, lesson: "第25课(a-b-c盘整顶背驰)", defensePrice: sCur.endPrice, div4d: div,
            detail: `盘整顶背驰 · ${fmt4D(div)}`
          });
          if (k + 2 < strokes.length && strokes[k + 2].dir === 1 && strokes[k + 2].endPrice < sCur.endPrice) {
            pushSig({
              code: "2S", label: "二卖", side: "sell",
              rawIdx: strokes[k + 2].endRaw, price: strokes[k + 2].endPrice, time: bars[strokes[k + 2].endRaw]?.t || "",
              hubId: 0, lesson: "第29课(盘整后二卖)", defensePrice: sCur.endPrice,
              detail: `顶背驰后反抽不过前高(${sCur.endPrice.toFixed(priceDigits)}) · 右侧二卖`
            });
          }
        }
      } else if (sCur.dir === 1 && k + 1 < strokes.length) {
        // 小转大预警 (No divergence on up-stroke, yet sudden steep high-volume selloff > 8% with strong top fractal)
        const nextDn = strokes[k + 1];
        if (nextDn?.dir === -1 && sCur.endFractal?.strong && Math.abs(nextDn.pct) >= 8.5 && nextDn.slope > sCur.slope * 1.4) {
          pushSig({
            code: "1S", label: "小转大顶", side: "sell",
            rawIdx: sCur.endRaw, price: sCur.endPrice, time: bars[sCur.endRaw]?.t || "",
            hubId: 0, lesson: "第29课(小转大突袭)", defensePrice: sCur.endPrice,
            detail: `未出现本级别背驰却突发强顶分型+陡峭急杀(${nextDn.pct}%)，属次级别背驰引发的「小转大」见顶`
          });
        }
      }
    }

    // 3) Opportunity & Risk Tactical Callouts
    const callouts = [];
    const seenCallout = new Set();
    const pushCallout = (c) => {
      if (seenCallout.has(c.rawIdx)) return;
      if (signals.some((s) => Math.abs(s.rawIdx - c.rawIdx) <= 1)) return;
      seenCallout.add(c.rawIdx);
      callouts.push(c);
    };

    for (const hub of hubs) {
      const band = Math.max(0.01, hub.zg - hub.zd);
      const tol = Math.max(hub.zd * 0.012, band * 0.16);
      for (let k = hub.startStrokeIdx; k <= Math.min(strokes.length - 1, hub.endStrokeIdx + 2); k++) {
        const s = strokes[k];
        if (s.dir === -1) {
          if (Math.abs(s.endPrice - hub.zd) <= tol && k > hub.startStrokeIdx) {
            pushCallout({
              kind: "opp", label: "机会·ZD支撑", rawIdx: s.endRaw, price: s.endPrice, time: bars[s.endRaw]?.t || "",
              lesson: "第17课(中枢下沿低吸)", defensePrice: hub.dd,
              detail: `回踩中枢#${hub.id}下沿 ZD(${hub.zd.toFixed(priceDigits)}) 止跌，具备高盈亏比中枢低吸机会，防守 DD(${hub.dd.toFixed(priceDigits)})`
            });
          } else if (s.endPrice < hub.zd - tol) {
            pushCallout({
              kind: "risk", label: "风险·破位ZD", rawIdx: s.endRaw, price: s.endPrice, time: bars[s.endRaw]?.t || "",
              lesson: "第20课(破位防三卖)", defensePrice: hub.zd,
              detail: `向下击穿中枢#${hub.id}下沿 ZD(${hub.zd.toFixed(priceDigits)})，警惕反抽不过形成三卖加速下杀`
            });
          }
        } else {
          if (Math.abs(s.endPrice - hub.zg) <= tol && k > hub.startStrokeIdx) {
            pushCallout({
              kind: "risk", label: "风险·ZG承压", rawIdx: s.endRaw, price: s.endPrice, time: bars[s.endRaw]?.t || "",
              lesson: "第17课(中枢上沿高抛)", defensePrice: hub.zg,
              detail: `上冲中枢#${hub.id}上沿 ZG(${hub.zg.toFixed(priceDigits)}) 遇顶分型受阻，注意中枢上沿兑现防回落`
            });
          } else if (s.endPrice > hub.zg + tol && k >= hub.endStrokeIdx) {
            pushCallout({
              kind: "opp", label: "机会·突破ZG", rawIdx: s.endRaw, price: s.endPrice, time: bars[s.endRaw]?.t || "",
              lesson: "第20课(突破盯三买)", defensePrice: hub.zg,
              detail: `有效突破中枢#${hub.id}上沿 ZG(${hub.zg.toFixed(priceDigits)})，重点跟踪次笔缩量回踩不破 ZG 的三买机会`
            });
          }
        }
      }
    }

    // Callouts for Quasi-Hub (bull platform breakout)
    for (const qh of quasiHubs) {
      if (qh.endRaw + 1 < bars.length) {
        const bNext = bars[Math.min(bars.length - 1, qh.endRaw + 2)];
        if (bNext.c > qh.zg * 1.015) {
          pushCallout({
            kind: "opp", label: "机会·平台突破", rawIdx: qh.endRaw, price: qh.zg, time: bars[qh.endRaw]?.t || "",
            lesson: "第17/63课(类中枢突破)", defensePrice: qh.zd,
            detail: `突破${qh.span}根K线强势盘整类中枢上沿(${qh.zg.toFixed(priceDigits)})，下方支撑 ${qh.zd.toFixed(priceDigits)}`
          });
        }
      }
    }

    signals.sort((a, b) => a.rawIdx - b.rawIdx);
    callouts.sort((a, b) => a.rawIdx - b.rawIdx);
    return { signals, callouts };
  }

  // -------------------------------------------------------------------------
  // 8. Rich Trend Geometry: 趋势线 / 平行通道 / 水平颈线 / 黄金分割 / 中枢箭头 / 当下完全分类路径
  // -------------------------------------------------------------------------
  function buildGeometryAndPaths(strokes, pendingStroke, hubs, bars, priceDigits) {
    const trendLines = [];
    const tops = strokes.filter((s) => s.dir === 1).map((s) => ({ idx: s.endRaw, price: s.endPrice }));
    const bots = strokes.filter((s) => s.dir === -1).map((s) => ({ idx: s.endRaw, price: s.endPrice }));

    if (tops.length >= 2) {
      const a = tops[tops.length - 2], b = tops[tops.length - 1];
      if (b.idx > a.idx) {
        trendLines.push({
          kind: b.price < a.price ? "down_res" : "up_res",
          label: b.price < a.price ? "下降压力线" : "上沿阻力线",
          i1: a.idx, p1: a.price, i2: b.idx, p2: b.price
        });
      }
    }
    if (bots.length >= 2) {
      const a = bots[bots.length - 2], b = bots[bots.length - 1];
      if (b.idx > a.idx) {
        trendLines.push({
          kind: b.price > a.price ? "up_sup" : "down_sup",
          label: b.price > a.price ? "上升支撑线" : "下沿支撑线",
          i1: a.idx, p1: a.price, i2: b.idx, p2: b.price
        });
      }
    }

    // Parallel Trend Channel from latest 2 same-side pivots + opposite anchor between them
    let channel = null;
    if (bots.length >= 2 && tops.length >= 1) {
      const b1 = bots[bots.length - 2], b2 = bots[bots.length - 1];
      const slope = (b2.price - b1.price) / Math.max(1, b2.idx - b1.idx);
      const tAnchor = tops[tops.length - 1];
      const baseAtT = b1.price + slope * (tAnchor.idx - b1.idx);
      const offset = tAnchor.price - baseAtT;
      if (offset > 0 && b2.idx > b1.idx) {
        channel = {
          i1: Math.min(b1.idx, tAnchor.idx),
          i2: Math.max(bars.length - 1, b2.idx),
          slope,
          baseIdx: b1.idx,
          baseLow: b1.price,
          offset,
          label: slope >= 0 ? "上升平行通道" : "下降平行通道"
        };
      }
    }

    // Key Horizontal Support / Resistance Levels (最近显著前高 / 前低)
    const keyLevels = [];
    const recentSlice = bars.slice(-120);
    if (recentSlice.length >= 20) {
      let hi = -Infinity, lo = Infinity, hiI = 0, loI = 0;
      const baseOff = bars.length - recentSlice.length;
      recentSlice.forEach((b, idx) => {
        if (b.h > hi) { hi = b.h; hiI = baseOff + idx; }
        if (b.l < lo) { lo = b.l; loI = baseOff + idx; }
      });
      keyLevels.push({ kind: "res", price: hi, fromIdx: hiI, label: `近120K前高 ${hi.toFixed(priceDigits)}` });
      keyLevels.push({ kind: "sup", price: lo, fromIdx: loI, label: `近120K前低 ${lo.toFixed(priceDigits)}` });
    }

    // Golden Ratio Fibonacci Retracement on latest major swing (0.382 / 0.500 / 0.618)
    let fibRetrace = null;
    const majorCand = [...strokes].reverse().find((s) => Math.abs(s.pct) >= 5.0) || strokes[strokes.length - 1] || pendingStroke;
    if (majorCand && majorCand.hi > majorCand.lo) {
      const span = majorCand.hi - majorCand.lo;
      const isUp = majorCand.dir === 1;
      fibRetrace = {
        startRaw: majorCand.startRaw,
        endRaw: bars.length - 1,
        dir: majorCand.dir,
        hi: majorCand.hi,
        lo: majorCand.lo,
        levels: [
          { r: 0.382, label: "0.382 强支撑", price: +(isUp ? majorCand.hi - span * 0.382 : majorCand.lo + span * 0.382).toFixed(priceDigits), col: "#10B981" },
          { r: 0.500, label: "0.500 强弱界", price: +(isUp ? majorCand.hi - span * 0.500 : majorCand.lo + span * 0.500).toFixed(priceDigits), col: "#F59E0B" },
          { r: 0.618, label: "0.618 防守线", price: +(isUp ? majorCand.hi - span * 0.618 : majorCand.lo + span * 0.618).toFixed(priceDigits), col: "#38BDF8" }
        ]
      };
    }

    // Hub-to-Hub Trend Direction Arrows
    const hubArrows = [];
    for (let i = 1; i < hubs.length; i++) {
      const h1 = hubs[i - 1], h2 = hubs[i];
      let type = "expand", label = "中枢扩展震荡";
      if (h2.zd > h1.zg) { type = "up"; label = "上涨趋势 ↑"; }
      else if (h2.zg < h1.zd) { type = "down"; label = "下跌趋势 ↓"; }
      else if ((h2.zg + h2.zd) / 2 > (h1.zg + h1.zd) / 2) { type = "up_mild"; label = "重心上移 ↗"; }
      else { type = "down_mild"; label = "重心下移 ↘"; }
      hubArrows.push({
        type, label,
        x1: Math.round((h1.startRaw + h1.endRaw) / 2), y1: (h1.zg + h1.zd) / 2,
        x2: Math.round((h2.startRaw + h2.endRaw) / 2), y2: (h2.zg + h2.zd) / 2
      });
    }

    // 走势必完美 · 当下完全分类 3条右侧未来虚线推演路径
    const futurePaths = [];
    const lastBar = bars[bars.length - 1];
    const lastHub = hubs[hubs.length - 1] || null;
    if (lastBar) {
      const px = lastBar.c;
      const zg = lastHub ? lastHub.zg : +(px * 1.04).toFixed(priceDigits);
      const zd = lastHub ? lastHub.zd : +(px * 0.96).toFixed(priceDigits);
      const band = Math.max(px * 0.025, zg - zd);
      futurePaths.push({
        id: "A", tone: "bull", col: "#F23645",
        short: "A:突破走强",
        target1: Math.max(px * 1.03, zg + band * 0.35),
        target2: Math.max(px * 1.06, zg + band * 0.75),
        cond: `放量站稳 ${zg.toFixed(priceDigits)} 上方且回踩不破 → 触发三买/主升延续`,
        stop: `止损防守 ${zg.toFixed(priceDigits)}`
      });
      futurePaths.push({
        id: "B", tone: "neutral", col: "#F59E0B",
        short: "B:中枢震荡",
        target1: (zg + zd) / 2,
        target2: px >= (zg + zd) / 2 ? zd : zg,
        cond: `在 [${zd.toFixed(priceDigits)} – ${zg.toFixed(priceDigits)}] 区间内延伸震荡 → 下沿低吸、上沿高抛`,
        stop: `区间风控破 ${zd.toFixed(priceDigits)} 减仓`
      });
      futurePaths.push({
        id: "C", tone: "bear", col: "#10B981",
        short: "C:破位防守",
        target1: Math.min(px * 0.97, zd - band * 0.30),
        target2: Math.min(px * 0.93, zd - band * 0.65),
        cond: `有效跌破 ${zd.toFixed(priceDigits)} 且反抽不过 → 构成三卖，空仓等背驰一买`,
        stop: `纪律止损 ${zd.toFixed(priceDigits)}`
      });
    }

    return { trendLines, channel, keyLevels, fibRetrace, hubArrows, futurePaths };
  }

  // -------------------------------------------------------------------------
  // 9. Comprehensive Diagnostics + 4D Divergence + Complete Classification Tree
  // -------------------------------------------------------------------------
  function buildDiagnostics(bars, strokes, pendingStroke, segments, hubs, segHubs, quasiHubs, signals, callouts, futurePaths, ind, priceDigits) {
    const lastBar = bars[bars.length - 1];
    const lastPx = lastBar?.c || 0;
    const lastHub = hubs[hubs.length - 1] || null;
    const prevHub = hubs.length >= 2 ? hubs[hubs.length - 2] : null;
    const lastStroke = strokes[strokes.length - 1] || null;

    let regime = "结构演化中", regimeTone = "neutral", trendDetail = "等待 3 笔重叠形成标准中枢后再定方向";
    if (lastHub) {
      if (lastPx > lastHub.gg) {
        regime = "向上突破离开段 · 主升强攻"; regimeTone = "bull";
        trendDetail = `站上中枢#${lastHub.id}最高点 GG(${lastHub.gg.toFixed(priceDigits)})，强多头离开段（${lastHub.evolution}）`;
      } else if (lastPx > lastHub.zg * 1.12) {
        regime = "中枢上方主升离开段 · 高位回踩"; regimeTone = "bull";
        trendDetail = `现价高于中枢#${lastHub.id}上沿 ZG(${lastHub.zg.toFixed(priceDigits)}) +${(((lastPx / lastHub.zg) - 1) * 100).toFixed(1)}%，处于强多头离开段回踩，重点盯高位类中枢/三买承接`;
      } else if (lastPx < lastHub.dd) {
        regime = "向下破位离开段 · 寻底背驰"; regimeTone = "bear";
        trendDetail = `跌破中枢#${lastHub.id}最低点 DD(${lastHub.dd.toFixed(priceDigits)})，空头主导，紧盯底背驰+停顿确认`;
      } else if (lastPx < lastHub.zd * 0.88) {
        regime = "中枢下方破位离开段 · 严防三卖"; regimeTone = "bear";
        trendDetail = `现价低于中枢#${lastHub.id}下沿 ZD(${lastHub.zd.toFixed(priceDigits)}) ${(((lastPx / lastHub.zd) - 1) * 100).toFixed(1)}%，空头离开段延伸，反抽不过防三卖`;
      } else if (prevHub && lastHub.zd > prevHub.zg) {
        regime = "标准上涨趋势（双中枢抬升）"; regimeTone = "bull";
        trendDetail = `中枢#${lastHub.id}整体高于中枢#${prevHub.id}，主趋势向上，回调以三买/低吸为主`;
      } else if (prevHub && lastHub.zg < prevHub.zd) {
        regime = "标准下跌趋势（双中枢下移）"; regimeTone = "bear";
        trendDetail = `中枢#${lastHub.id}整体低于中枢#${prevHub.id}，大趋势偏空，反弹靠近 ZG 逢高防守`;
      } else if (lastPx > lastHub.zg) {
        regime = "中枢上方强震荡 · 盯三买"; regimeTone = "bull";
        trendDetail = `位于 ZG(${lastHub.zg.toFixed(priceDigits)}) 之上，回踩不破 ZG 出底分型即触发三买确认`;
      } else if (lastPx < lastHub.zd) {
        regime = "中枢下方弱势区 · 防三卖"; regimeTone = "bear";
        trendDetail = `位于 ZD(${lastHub.zd.toFixed(priceDigits)}) 之下，反抽不能重回中枢则构成三卖风险`;
      } else {
        regime = "中枢区间震荡（高抛低吸）"; regimeTone = "neutral";
        trendDetail = `运行于 [${lastHub.zd.toFixed(priceDigits)} – ${lastHub.zg.toFixed(priceDigits)}] 中枢内（${lastHub.evolution}），遵循「下沿低吸、上沿高抛」`;
      }
    }

    let hubPos = "暂无成型笔中枢";
    if (lastHub) {
      const dZg = (((lastPx / lastHub.zg) - 1) * 100).toFixed(1);
      const dZd = (((lastPx / lastHub.zd) - 1) * 100).toFixed(1);
      if (lastPx > lastHub.gg) hubPos = `高于 GG(${lastHub.gg.toFixed(priceDigits)}) · 距 ZG ${dZg >= 0 ? "+" : ""}${dZg}%`;
      else if (lastPx > lastHub.zg) hubPos = `站上 ZG(${lastHub.zg.toFixed(priceDigits)}) (${dZg >= 0 ? "+" : ""}${dZg}%) · 盯三买回踩`;
      else if (lastPx >= lastHub.zd) hubPos = `中枢内震荡 · 距ZG ${dZg}% / 距ZD +${dZd}%`;
      else if (lastPx >= lastHub.dd) hubPos = `跌破 ZD(${lastHub.zd.toFixed(priceDigits)}) (${dZd}%) · 谨防三卖`;
      else hubPos = `跌破 DD(${lastHub.dd.toFixed(priceDigits)}) 新低 · 盯4维底背驰`;
    }

    // 4D Divergence Comparison aligned with active breakout / exit stroke
    let divCompare = null;
    if (lastHub) {
      let sB = null;
      if (pendingStroke && ((pendingStroke.dir === 1 && lastPx > lastHub.zg) || (pendingStroke.dir === -1 && lastPx < lastHub.zd))) {
        sB = { ...pendingStroke, macd: computeStrokeMacd(pendingStroke, ind) };
      } else if (lastHub.exitStrokeIdx >= 0) {
        sB = strokes[lastHub.exitStrokeIdx];
      } else if (pendingStroke) {
        sB = { ...pendingStroke, macd: computeStrokeMacd(pendingStroke, ind) };
      } else {
        sB = lastStroke;
      }
      if (sB && !sB.macd) sB = { ...sB, macd: computeStrokeMacd(sB, ind) };

      let sA = (lastHub.entryStrokeIdx >= 0 && sB && strokes[lastHub.entryStrokeIdx]?.dir === sB.dir)
        ? strokes[lastHub.entryStrokeIdx]
        : null;
      if (!sA && sB) {
        for (let k = lastHub.startStrokeIdx; k <= lastHub.endStrokeIdx; k++) {
          if (strokes[k]?.dir === sB.dir && (!sA || strokes[k].macd.force > sA.macd.force)) sA = strokes[k];
        }
      }
      if (sA && sB && sA.dir === sB.dir) {
        const d4 = evaluate4DDivergence(sA, sB, ind);
        const weaker = d4.areaPct < 88 || d4.score >= 48;
        divCompare = {
          dir: sB.dir,
          entryForce: sA.macd.force,
          exitForce: sB.macd.force,
          ratioPct: d4.areaPct,
          difPct: d4.difPct,
          slopePct: d4.slopePct,
          volPct: d4.volPct,
          zeroPullback: d4.zeroPullback,
          score: d4.score,
          weaker,
          summary: weaker
            ? (sB.dir === 1 ? `4维背驰分 ${d4.score} · 上攻面积 ${d4.areaPct}% / 斜率 ${d4.slopePct}%，警惕顶背驰` : `4维背驰分 ${d4.score} · 下杀面积 ${d4.areaPct}% / 斜率 ${d4.slopePct}%，盯底背驰转折`)
            : (sB.dir === 1 ? `上攻面积 ${d4.areaPct}% / 斜率 ${d4.slopePct}% · 动能充沛未背驰` : `下杀面积 ${d4.areaPct}% / 斜率 ${d4.slopePct}% · 空头宣泄未止`)
        };
      }
    }
    if (!divCompare && strokes.length >= 3) {
      const sB = strokes[strokes.length - 1], sA = strokes[strokes.length - 3];
      const d4 = evaluate4DDivergence(sA, sB, ind);
      divCompare = {
        dir: sB.dir, entryForce: sA.macd.force, exitForce: sB.macd.force,
        ratioPct: d4.areaPct, difPct: d4.difPct, slopePct: d4.slopePct, volPct: d4.volPct,
        zeroPullback: d4.zeroPullback, score: d4.score, weaker: d4.areaPct < 88,
        summary: d4.areaPct < 88 ? `最新同向笔力度衰减至 ${d4.areaPct}%（斜率 ${d4.slopePct}%）` : `最新同向笔力度比 ${d4.areaPct}% · 动能延续`
      };
    }

    const opportunities = [], risks = [];
    if (lastHub) {
      if (lastPx >= lastHub.zg) {
        opportunities.push(`三买跟踪：缩量回踩不破 ZG(${lastHub.zg.toFixed(priceDigits)}) 且出底分型停顿 → 高胜率三买(3B)`);
        risks.push(`高位风控：若远离 ZG 且 BIAS5>+10% 或次级别红柱缩窄，防顶背驰回撤`);
        risks.push(`假突破防线：有效跌回 ZG(${lastHub.zg.toFixed(priceDigits)}) 下方则重回中枢震荡`);
      } else if (lastPx >= lastHub.zd) {
        opportunities.push(`中枢低吸：回踩 ZD(${lastHub.zd.toFixed(priceDigits)}) 附近出地量+底分型可轻仓博弈反弹`);
        opportunities.push(`突破加速：倍量放量站稳 ZG(${lastHub.zg.toFixed(priceDigits)}) 上方切入主升跟踪`);
        risks.push(`上沿承压：反弹靠近 ZG(${lastHub.zg.toFixed(priceDigits)}) 遇强顶分型注意兑现，勿追高`);
        risks.push(`破位警戒：放量跌破 ZD(${lastHub.zd.toFixed(priceDigits)}) 且反抽不过将构成三卖(3S)`);
      } else {
        opportunities.push(`底背驰博弈：在 DD(${lastHub.dd.toFixed(priceDigits)}) 下方出现 4维背驰 + 底分型停顿确认，关注 1B/2B`);
        opportunities.push(`收复化解：放量拉回 ZD(${lastHub.zd.toFixed(priceDigits)}) 上方站稳则化解破位风险`);
        risks.push(`三卖风险：当前位于 ZD(${lastHub.zd.toFixed(priceDigits)}) 下方，反抽不过极易加速下杀`);
        risks.push(`纪律防守：未出底分型停顿与二买确认前，严控仓位不盲接飞刀`);
      }
      if (lastHub.upgraded) risks.push(`中枢升级变盘：中枢#${lastHub.id} 已达 ${lastHub.strokeCount} 笔(≥9笔)，随时触发大级别变盘`);
      if (lastHub.expanded) risks.push(`中枢扩展提示：前后中枢波动区重叠扩展，震荡级别放大，切忌追涨杀跌`);
    } else {
      opportunities.push(`下钻次级别：本级别尚无标准 3 笔中枢，可一键扫描四周期区间套寻找次级别买点`);
      risks.push(`结构未定：严守前低或 MA5/MA10 止损纪律`);
    }

    // Add real-time BIAS & Anomaly regulatory alerts into Opportunity/Risk
    const lastBias5 = ind.bias?.b5?.[bars.length - 1];
    if (lastBias5 != null && lastBias5 >= 9.0) {
      risks.unshift(`短线超买预警：距MA5乖离率达 +${lastBias5.toFixed(1)}%，短线随时向五日线回踩分歧，切忌追高`);
    } else if (lastBias5 != null && lastBias5 <= -6.0) {
      opportunities.unshift(`超跌乖离机会：距MA5负乖离 ${lastBias5.toFixed(1)}%，配合底分型易触发暴力反抽`);
    }
    if (ind.anomaly?.active) {
      risks.unshift(`2026异动红线监测：近10日涨幅 ${ind.anomaly.gain10 >= 0 ? "+" : ""}${ind.anomaly.gain10}% / 近30日 ${ind.anomaly.gain30 >= 0 ? "+" : ""}${ind.anomaly.gain30}%（10日+100%参考价 ${ind.anomaly.trig10}），注意控异动震荡或监管风险`);
    }
    if (divCompare?.weaker && divCompare.dir === 1) {
      risks.unshift(`4维顶背驰预警：背驰分 ${divCompare.score}（面积 ${divCompare.ratioPct}% · 斜率 ${divCompare.slopePct}%），警惕阶段高点`);
    } else if (divCompare?.weaker && divCompare.dir === -1) {
      opportunities.unshift(`4维底背驰信号：背驰分 ${divCompare.score}（面积 ${divCompare.ratioPct}% · 斜率 ${divCompare.slopePct}%），重点盯次级别转折`);
    }

    const activeStroke = pendingStroke || lastStroke;
    const strokeDesc = activeStroke
      ? `${activeStroke.dir === 1 ? "向上" : "向下"}${activeStroke.confirmed ? "已确认笔" : "进行中虚线笔"}（${activeStroke.pct >= 0 ? "+" : ""}${activeStroke.pct}% · ${activeStroke.barsCount}K）`
      : "暂无成型笔";

    const recentEvents = [
      ...signals.map((s) => ({ ...s, kind: s.side === "buy" ? "buy" : "sell", isCore: true })),
      ...callouts.map((c) => ({ code: c.kind === "opp" ? "OPP" : "RISK", label: c.label, side: c.kind === "opp" ? "buy" : "sell", rawIdx: c.rawIdx, price: c.price, time: c.time, detail: c.detail, lesson: c.lesson, defensePrice: c.defensePrice, kind: c.kind, isCore: false }))
    ].sort((a, b) => b.rawIdx - a.rawIdx).slice(0, 14);

    return {
      regime, regimeTone, trendDetail, strokeDesc, hubPos,
      lastHub, lastStroke, pendingStroke, divCompare,
      opportunities, risks, futurePaths,
      recentSignals: [...signals].reverse().slice(0, 10),
      recentEvents,
      counts: {
        bars: bars.length,
        strokes: strokes.length,
        segments: segments.length,
        hubs: hubs.length,
        segHubs: segHubs.length,
        quasiHubs: quasiHubs.length,
        signals: signals.length,
        callouts: callouts.length
      }
    };
  }

  // -------------------------------------------------------------------------
  // Public Entrypoint: analyze(bars, options)
  // -------------------------------------------------------------------------
  function pricePrecision(code, isIdx = false) {
    return !isIdx && /^(?:1[568]\d{4}|5\d{5})$/.test(String(code)) ? 3 : 2;
  }

  function analyze(bars, options = {}) {
    const priceDigits = pricePrecision(options.code, options.isIdx);
    const mode = options.biMode || "new";
    const allowGapBi = options.allowGapBi !== false;
    const ctx = { code: options.code || "", isIdx: !!options.isIdx, tf: options.tf || "day" };
    const ind = computeIndicators(bars, ctx);
    const merged = mergeKlines(bars);
    const fractals = detectFractals(merged, bars, priceDigits);
    const { pivots, strokes, pendingStroke } = buildStrokes(merged, fractals, bars, mode, allowGapBi);
    const segments = buildSegments(strokes);
    const { hubs, segHubs, quasiHubs, sameLevelSplits } = buildZhongShuSuite(strokes, segments, bars);
    const { signals, callouts } = detectSignals(strokes, hubs, quasiHubs, ind, bars, priceDigits);
    const { trendLines, channel, keyLevels, fibRetrace, hubArrows, futurePaths } = buildGeometryAndPaths(strokes, pendingStroke, hubs, bars, priceDigits);
    const diag = buildDiagnostics(bars, strokes, pendingStroke, segments, hubs, segHubs, quasiHubs, signals, callouts, futurePaths, ind, priceDigits);

    return {
      bars, ind, merged, fractals, pivots,
      strokes, pendingStroke, segments,
      hubs, segHubs, quasiHubs, sameLevelSplits,
      signals, callouts,
      trendLines, channel, keyLevels, fibRetrace, hubArrows, futurePaths,
      diag
    };
  }

  window.LongMaiChanEngine = { analyze, computeIndicators, pricePrecision };
})();
