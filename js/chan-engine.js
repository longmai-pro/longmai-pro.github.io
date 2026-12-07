/* ==========================================================================
   LongMai v22.0 · Authentic Chan Theory (缠论) Mathematical Engine
   --------------------------------------------------------------------------
   Implements core rules of 缠中说禅 108 课:
     1. K-Line Inclusion Merging (包含处理: 向上高高 / 向下低低, 顺序迭代)
     2. Top / Bottom Fractals (顶分型 / 底分型 + 强弱判定)
     3. Strokes / Bi (成笔: 支持「新笔」/「老笔」/「严格」切换 + 未完成虚线笔)
     4. Segments / XianDuan (线段: 特征序列包含处理 + 第一/二类破坏确认)
     5. Pivot / ZhongShu (中枢: 3笔重叠 ZG/ZD/GG/DD + 动态延伸 + 升级提示)
     6. MACD(12,26,9) Dynamics & Divergence (进入段 vs 离开段 红绿柱面积与黄白线背驰)
     7. Buy/Sell Signals (一买1B / 二买2B / 类二买 / 三买3B / 一卖1S / 二卖2S / 三卖3S)
   ========================================================================== */
(() => {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. Moving Averages & Standard MACD(12, 26, 9)
  // -------------------------------------------------------------------------
  function computeIndicators(bars) {
    const n = bars.length;
    const closes = bars.map((b) => b.c);
    const ma = (period) => {
      const out = new Array(n).fill(null);
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += closes[i];
        if (i >= period) sum -= closes[i - period];
        if (i >= period - 1) out[i] = +(sum / period).toFixed(4);
      }
      return out;
    };

    const dif = new Array(n).fill(0);
    const dea = new Array(n).fill(0);
    const hist = new Array(n).fill(0);
    let ema12 = closes[0] || 0;
    let ema26 = closes[0] || 0;
    let sig = 0;
    const k12 = 2 / 13, k26 = 2 / 27, k9 = 2 / 10;
    for (let i = 0; i < n; i++) {
      const c = closes[i];
      if (i === 0) {
        ema12 = c;
        ema26 = c;
        dif[i] = 0;
        dea[i] = 0;
        hist[i] = 0;
      } else {
        ema12 = c * k12 + ema12 * (1 - k12);
        ema26 = c * k26 + ema26 * (1 - k26);
        dif[i] = +(ema12 - ema26).toFixed(4);
        sig = dif[i] * k9 + sig * (1 - k9);
        dea[i] = +sig.toFixed(4);
        hist[i] = +((dif[i] - dea[i]) * 2).toFixed(4);
      }
    }

    return {
      ma5: ma(5),
      ma10: ma(10),
      ma20: ma(20),
      ma60: ma(60),
      dif,
      dea,
      hist
    };
  }

  // -------------------------------------------------------------------------
  // 2. K-Line Inclusion Merging (缠论包含处理: 向上高高, 向下低低)
  // -------------------------------------------------------------------------
  function mergeKlines(bars) {
    if (!bars || !bars.length) return [];
    const merged = [];

    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (!merged.length) {
        merged.push({
          idx: 0,
          h: b.h,
          l: b.l,
          rawStart: i,
          rawEnd: i,
          highRawIdx: i,
          lowRawIdx: i,
          count: 1,
          dir: 1
        });
        continue;
      }

      const last = merged[merged.length - 1];
      const prev = merged.length >= 2 ? merged[merged.length - 2] : null;
      const isContained =
        (last.h >= b.h && last.l <= b.l) ||
        (b.h >= last.h && b.l <= last.l);

      if (isContained) {
        // Direction determined by relationship of last merged bar to the bar before it
        let dir = last.dir || 1;
        if (prev) {
          if (last.h > prev.h) dir = 1;
          else if (last.h < prev.h) dir = -1;
        }
        if (dir >= 0) {
          // Upward inclusion: take higher high, higher low (高高)
          if (b.h >= last.h) {
            last.h = b.h;
            last.highRawIdx = i;
          }
          if (b.l > last.l) {
            last.l = b.l;
            last.lowRawIdx = i;
          }
        } else {
          // Downward inclusion: take lower high, lower low (低低)
          if (b.h < last.h) {
            last.h = b.h;
            last.highRawIdx = i;
          }
          if (b.l <= last.l) {
            last.l = b.l;
            last.lowRawIdx = i;
          }
        }
        last.rawEnd = i;
        last.count += 1;
        last.dir = dir;
      } else {
        const dir = b.h > last.h ? 1 : -1;
        merged.push({
          idx: merged.length,
          h: b.h,
          l: b.l,
          rawStart: i,
          rawEnd: i,
          highRawIdx: i,
          lowRawIdx: i,
          count: 1,
          dir
        });
      }
    }

    return merged;
  }

  // -------------------------------------------------------------------------
  // 3. Top & Bottom Fractals (顶分型 / 底分型)
  // -------------------------------------------------------------------------
  function detectFractals(merged, bars) {
    const fractals = [];
    for (let i = 1; i < merged.length - 1; i++) {
      const a = merged[i - 1], m = merged[i], c = merged[i + 1];
      if (m.h > a.h && m.h > c.h && m.l > a.l && m.l > c.l) {
        const b3 = bars[c.rawEnd];
        const strong = b3 ? (b3.c < a.l || b3.c < b3.o) : false;
        fractals.push({
          type: "top",
          mIdx: i,
          rawIdx: m.highRawIdx,
          price: m.h,
          strong
        });
      } else if (m.l < a.l && m.l < c.l && m.h < a.h && m.h < c.h) {
        const b3 = bars[c.rawEnd];
        const strong = b3 ? (b3.c > a.h || b3.c > b3.o) : false;
        fractals.push({
          type: "bot",
          mIdx: i,
          rawIdx: m.lowRawIdx,
          price: m.l,
          strong
        });
      }
    }
    return fractals;
  }

  // -------------------------------------------------------------------------
  // 4. Strokes / Bi (成笔: 新笔 / 老笔 / 宽松笔)
  // -------------------------------------------------------------------------
  function buildStrokes(merged, fractals, bars, mode = "new") {
    // New Bi (新笔): merged gap >= 4 (no shared K-line between top & bottom fractal, >=1 independent merged bar between)
    // Old Bi (老笔): merged gap >= 4 AND raw gap >= 4 (classic strict 5-bar rule)
    // Loose (灵敏笔): merged gap >= 3
    const minMergedGap = mode === "loose" ? 3 : 4;
    const minRawGap = mode === "old" ? 4 : (mode === "loose" ? 3 : 4);

    const pivots = [];

    const isValidPair = (prev, cur) => {
      if (prev.type === cur.type) return false;
      const mGap = cur.mIdx - prev.mIdx;
      const rGap = cur.rawIdx - prev.rawIdx;
      if (mGap < minMergedGap) return false;
      if (mode === "old" && rGap < minRawGap) return false;
      // Top fractal high must be strictly above bottom fractal low
      if (prev.type === "bot" && cur.type === "top") {
        if (cur.price <= prev.price) return false;
        // Also ensure top's peak is highest in segment [prev.mIdx..cur.mIdx]
        for (let k = prev.mIdx + 1; k < cur.mIdx; k++) {
          if (merged[k].h > cur.price) return false;
        }
      } else if (prev.type === "top" && cur.type === "bot") {
        if (cur.price >= prev.price) return false;
        for (let k = prev.mIdx + 1; k < cur.mIdx; k++) {
          if (merged[k].l < cur.price) return false;
        }
      }
      return true;
    };

    for (const fx of fractals) {
      if (!pivots.length) {
        pivots.push(fx);
        continue;
      }
      const last = pivots[pivots.length - 1];
      if (fx.type === last.type) {
        // Same-side extension: keep higher top or lower bottom
        if (fx.type === "top" && fx.price >= last.price) {
          pivots[pivots.length - 1] = fx;
        } else if (fx.type === "bot" && fx.price <= last.price) {
          pivots[pivots.length - 1] = fx;
        }
      } else {
        if (isValidPair(last, fx)) {
          pivots.push(fx);
        } else {
          // Check if opposite fractal broke previous pivot before last (extreme invalidation)
          if (pivots.length >= 2) {
            const prev2 = pivots[pivots.length - 2];
            if (fx.type === "bot" && prev2.type === "bot" && fx.price < prev2.price) {
              // Replace previous bot & drop invalid intermediate top
              pivots.pop();
              pivots[pivots.length - 1] = fx;
            } else if (fx.type === "top" && prev2.type === "top" && fx.price > prev2.price) {
              pivots.pop();
              pivots[pivots.length - 1] = fx;
            }
          }
        }
      }
    }

    // Build confirmed strokes list
    const strokes = [];
    for (let i = 0; i < pivots.length - 1; i++) {
      const a = pivots[i], b = pivots[i + 1];
      const dir = b.type === "top" ? 1 : -1;
      strokes.push({
        id: i,
        dir, // 1 = up, -1 = down
        startRaw: a.rawIdx,
        endRaw: b.rawIdx,
        startM: a.mIdx,
        endM: b.mIdx,
        startPrice: a.price,
        endPrice: b.price,
        hi: Math.max(a.price, b.price),
        lo: Math.min(a.price, b.price),
        pct: +(((b.price / Math.max(0.0001, a.price)) - 1) * 100).toFixed(2),
        barsCount: Math.max(1, b.rawIdx - a.rawIdx + 1),
        confirmed: true
      });
    }

    // Build live unconfirmed preview stroke from last pivot to the extreme bar after it
    let pendingStroke = null;
    if (pivots.length && bars.length) {
      const last = pivots[pivots.length - 1];
      if (last.rawIdx < bars.length - 1) {
        let bestIdx = last.rawIdx + 1;
        if (last.type === "bot") {
          for (let i = last.rawIdx + 1; i < bars.length; i++) {
            if (bars[i].h >= bars[bestIdx].h) bestIdx = i;
          }
          if (bars[bestIdx].h > last.price) {
            pendingStroke = {
              id: strokes.length,
              dir: 1,
              startRaw: last.rawIdx,
              endRaw: bestIdx,
              startPrice: last.price,
              endPrice: bars[bestIdx].h,
              hi: bars[bestIdx].h,
              lo: last.price,
              pct: +(((bars[bestIdx].h / Math.max(0.0001, last.price)) - 1) * 100).toFixed(2),
              barsCount: bestIdx - last.rawIdx + 1,
              confirmed: false
            };
          }
        } else {
          for (let i = last.rawIdx + 1; i < bars.length; i++) {
            if (bars[i].l <= bars[bestIdx].l) bestIdx = i;
          }
          if (bars[bestIdx].l < last.price) {
            pendingStroke = {
              id: strokes.length,
              dir: -1,
              startRaw: last.rawIdx,
              endRaw: bestIdx,
              startPrice: last.price,
              endPrice: bars[bestIdx].l,
              hi: last.price,
              lo: bars[bestIdx].l,
              pct: +(((bars[bestIdx].l / Math.max(0.0001, last.price)) - 1) * 100).toFixed(2),
              barsCount: bestIdx - last.rawIdx + 1,
              confirmed: false
            };
          }
        }
      }
    }

    return { pivots, strokes, pendingStroke };
  }

  // -------------------------------------------------------------------------
  // 5. Segments / XianDuan (线段: 特征序列分型破坏)
  // -------------------------------------------------------------------------
  function buildSegments(strokes) {
    if (strokes.length < 3) return [];

    // Helper: merge characteristic sequence (opposite-direction strokes inside a segment)
    const mergeCharSeq = (elems, segDir) => {
      const out = [];
      for (const el of elems) {
        if (!out.length) {
          out.push({ ...el });
          continue;
        }
        const last = out[out.length - 1];
        const contained =
          (last.hi >= el.hi && last.lo <= el.lo) ||
          (el.hi >= last.hi && el.lo <= last.lo);
        if (contained) {
          if (segDir === 1) {
            // Upward segment: characteristic sequence is downward strokes; merge upwards (高高)
            last.hi = Math.max(last.hi, el.hi);
            last.lo = Math.max(last.lo, el.lo);
          } else {
            // Downward segment: merge downwards (低低)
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

    const segments = [];
    let segStart = 0;

    while (segStart <= strokes.length - 3) {
      const segDir = strokes[segStart].dir;
      let segEnd = -1;

      // Scan forward for characteristic sequence fractal break
      const charRaw = [];
      for (let i = segStart + 1; i < strokes.length; i++) {
        if (strokes[i].dir === -segDir) {
          charRaw.push({
            strokeIdx: i,
            hi: strokes[i].hi,
            lo: strokes[i].lo,
            startRaw: strokes[i].startRaw,
            endRaw: strokes[i].endRaw
          });
        }
        if (i >= segStart + 2 && charRaw.length >= 2) {
          // Check direct break of segment start extreme first (early invalidation)
          const mergedSeq = mergeCharSeq(charRaw, segDir);
          if (mergedSeq.length >= 3) {
            const m = mergedSeq.length;
            const e1 = mergedSeq[m - 3], e2 = mergedSeq[m - 2], e3 = mergedSeq[m - 1];
            if (segDir === 1) {
              // Top fractal in characteristic sequence ends upward segment
              if (e2.hi > e1.hi && e2.hi > e3.hi && e2.lo > e1.lo && e2.lo > e3.lo) {
                // Segment ends at the peak stroke right before e2
                segEnd = Math.max(segStart + 2, e2.strokeIdx - 1);
                // Snap to highest up-stroke between segStart and e2.strokeIdx
                let bestIdx = segStart;
                for (let k = segStart; k < e2.strokeIdx; k++) {
                  if (strokes[k].dir === 1 && strokes[k].endPrice >= strokes[bestIdx].endPrice) bestIdx = k;
                }
                if (bestIdx - segStart >= 2) {
                  segEnd = bestIdx;
                  break;
                }
              }
            } else {
              // Bottom fractal in characteristic sequence ends downward segment
              if (e2.lo < e1.lo && e2.lo < e3.lo && e2.hi < e1.hi && e2.hi < e3.hi) {
                let bestIdx = segStart;
                for (let k = segStart; k < e2.strokeIdx; k++) {
                  if (strokes[k].dir === -1 && strokes[k].endPrice <= strokes[bestIdx].endPrice) bestIdx = k;
                }
                if (bestIdx - segStart >= 2) {
                  segEnd = bestIdx;
                  break;
                }
              }
            }
          }
        }
      }

      if (segEnd === -1) {
        // Tail segment extending to the extreme matching stroke
        let bestIdx = segStart;
        for (let k = segStart; k < strokes.length; k++) {
          if (strokes[k].dir === segDir) {
            if (segDir === 1 && strokes[k].endPrice >= strokes[bestIdx].endPrice) bestIdx = k;
            if (segDir === -1 && strokes[k].endPrice <= strokes[bestIdx].endPrice) bestIdx = k;
          }
        }
        if (bestIdx - segStart >= 2) {
          segments.push({
            id: segments.length,
            dir: segDir,
            startStroke: segStart,
            endStroke: bestIdx,
            startRaw: strokes[segStart].startRaw,
            endRaw: strokes[bestIdx].endRaw,
            startPrice: strokes[segStart].startPrice,
            endPrice: strokes[bestIdx].endPrice,
            confirmed: false
          });
        }
        break;
      }

      segments.push({
        id: segments.length,
        dir: segDir,
        startStroke: segStart,
        endStroke: segEnd,
        startRaw: strokes[segStart].startRaw,
        endRaw: strokes[segEnd].endRaw,
        startPrice: strokes[segStart].startPrice,
        endPrice: strokes[segEnd].endPrice,
        confirmed: true
      });
      segStart = segEnd + 1;
    }

    return segments;
  }

  // -------------------------------------------------------------------------
  // 6. ZhongShu / Pivot Hub Detection (笔中枢: ZG / ZD / GG / DD + 离开段严格分离)
  // -------------------------------------------------------------------------
  function buildZhongShu(strokes) {
    const hubs = [];
    if (strokes.length < 4) return hubs;

    let i = 1; // stroke[0] is the entry stroke; [1,2,3] form the first potential hub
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

        // Extend ZhongShu ONLY while strokes remain oscillating inside/returning into [zd, zg].
        // A stroke that breaks outside [zd, zg] and is NOT pulled back into [zd, zg] by the next stroke
        // is the true EXIT STROKE (离开段), NOT part of the hub body!
        let j = i + 3;
        while (j < strokes.length) {
          const sj = strokes[j];
          const next = j + 1 < strokes.length ? strokes[j + 1] : null;
          // Upward breakout check
          if (sj.dir === 1 && sj.endPrice > zg) {
            // If no next stroke yet (live breakout) OR next pullback stays >= zg (3B!) -> sj is EXIT stroke!
            if (!next || next.endPrice >= zg) break;
          }
          // Downward breakdown check
          if (sj.dir === -1 && sj.endPrice < zd) {
            // If no next stroke yet (live breakdown) OR next rebound stays <= zd (3S!) -> sj is EXIT stroke!
            if (!next || next.endPrice <= zd) break;
          }
          // Otherwise sj stays inside or immediately returns to [zd, zg] -> extends the hub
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
        hubs.push({
          id: hubs.length + 1,
          dir: entryDir, // 1 = 上涨中枢, -1 = 下跌中枢
          entryStrokeIdx: entryIdx,
          startStrokeIdx: i,
          endStrokeIdx: endStroke,
          exitStrokeIdx: exitIdx,
          startRaw: strokes[i].startRaw,
          endRaw: strokes[endStroke].endRaw,
          zg: +zg.toFixed(3),
          zd: +zd.toFixed(3),
          gg: +gg.toFixed(3),
          dd: +dd.toFixed(3),
          ampPct,
          strokeCount: count,
          upgraded: count >= 9
        });

        // Next candidate hub starts at exitStroke + 1 (or endStroke + 2)
        i = endStroke + 2;
      } else {
        i += 1;
      }
    }

    return hubs;
  }

  // -------------------------------------------------------------------------
  // 7. Stroke MACD Force & Divergence / 1B·2B·3B·1S·2S·3S Signal Engine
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

  function detectSignals(strokes, hubs, ind, bars) {
    const sMacd = strokes.map((s) => computeStrokeMacd(s, ind));
    strokes.forEach((s, idx) => { s.macd = sMacd[idx]; });

    const signals = [];
    const seenKey = new Set();
    const pushSig = (sig) => {
      const key = `${sig.rawIdx}:${sig.code}`;
      if (seenKey.has(key)) return;
      seenKey.add(key);
      signals.push(sig);
    };

    const isDivergent = (sPrev, sCur) => {
      if (!sPrev || !sCur || sPrev.dir !== sCur.dir) return { ok: false, ratio: 1 };
      const f1 = Math.max(0.0001, sPrev.macd.force);
      const f2 = sCur.macd.force;
      const ratio = +(f2 / f1).toFixed(2);
      if (sCur.dir === -1) {
        const priceLower = sCur.endPrice <= sPrev.endPrice * 1.005;
        const macdWeaker = f2 < f1 * 0.92 || sCur.macd.peakDif > sPrev.macd.peakDif;
        return { ok: priceLower && macdWeaker, ratio };
      } else {
        const priceHigher = sCur.endPrice >= sPrev.endPrice * 0.995;
        const macdWeaker = f2 < f1 * 0.92 || sCur.macd.peakDif < sPrev.macd.peakDif;
        return { ok: priceHigher && macdWeaker, ratio };
      }
    };

    // Analyze every ZhongShu for 1B/2B/L2B/3B & 1S/2S/3S
    for (let hIdx = 0; hIdx < hubs.length; hIdx++) {
      const hub = hubs[hIdx];
      const entry = hub.entryStrokeIdx >= 0 ? strokes[hub.entryStrokeIdx] : null;
      const leaveIdx = hub.endStrokeIdx + 1;
      const leaveStroke = leaveIdx < strokes.length ? strokes[leaveIdx] : null;

      // Also check internal hub extremes that broke ZD/ZG for classic panzheng divergence
      if (leaveStroke && leaveStroke.dir === -1 && leaveStroke.endPrice < hub.zd) {
        let refDown = entry && entry.dir === -1 ? entry : null;
        if (!refDown) {
          for (let k = hub.startStrokeIdx; k <= hub.endStrokeIdx; k++) {
            if (strokes[k].dir === -1 && (!refDown || strokes[k].macd.force > refDown.macd.force)) {
              refDown = strokes[k];
            }
          }
        }
        const div = isDivergent(refDown, leaveStroke);
        const isTrendDown = hIdx > 0 && hubs[hIdx - 1].zd > hub.zg;
        if (div.ok) {
          pushSig({
            code: "1B",
            label: "一买",
            side: "buy",
            rawIdx: leaveStroke.endRaw,
            price: leaveStroke.endPrice,
            time: bars[leaveStroke.endRaw]?.t || "",
            hubId: hub.id,
            detail: `${isTrendDown ? "趋势" : "盘整"}底背驰 · 离开段MACD面积仅为参考段 ${Math.round(div.ratio * 100)}%`
          });

          const pullIdx = leaveIdx + 2;
          if (pullIdx < strokes.length) {
            const sUp = strokes[leaveIdx + 1];
            const sPull = strokes[pullIdx];
            if (sUp?.dir === 1 && sPull?.dir === -1 && sPull.endPrice > leaveStroke.endPrice) {
              pushSig({
                code: "2B",
                label: "二买",
                side: "buy",
                rawIdx: sPull.endRaw,
                price: sPull.endPrice,
                time: bars[sPull.endRaw]?.t || "",
                hubId: hub.id,
                detail: `一买后首次回踩不破前低 (${leaveStroke.endPrice.toFixed(2)}) · 右侧确认买点`
              });
              const pull2 = strokes[pullIdx + 2];
              if (pull2?.dir === -1 && pull2.endPrice >= sPull.endPrice * 0.995) {
                pushSig({
                  code: "L2B",
                  label: "类二买",
                  side: "buy",
                  rawIdx: pull2.endRaw,
                  price: pull2.endPrice,
                  time: bars[pull2.endRaw]?.t || "",
                  hubId: hub.id,
                  detail: `二买后二次回踩抬高底 (${pull2.endPrice.toFixed(2)}) · 蓄势买点`
                });
              }
            }
          }
        }

        const reb = strokes[leaveIdx + 1];
        if (reb && reb.dir === 1 && reb.endPrice <= hub.zd) {
          pushSig({
            code: "3S",
            label: "三卖",
            side: "sell",
            rawIdx: reb.endRaw,
            price: reb.endPrice,
            time: bars[reb.endRaw]?.t || "",
            hubId: hub.id,
            detail: `跌破中枢${hub.id}下沿 ZD(${hub.zd.toFixed(2)}) 后反抽不过，防加速下杀`
          });
        }
      }

      if (leaveStroke && leaveStroke.dir === 1 && leaveStroke.endPrice > hub.zg) {
        let refUp = entry && entry.dir === 1 ? entry : null;
        if (!refUp) {
          for (let k = hub.startStrokeIdx; k <= hub.endStrokeIdx; k++) {
            if (strokes[k].dir === 1 && (!refUp || strokes[k].macd.force > refUp.macd.force)) {
              refUp = strokes[k];
            }
          }
        }
        const div = isDivergent(refUp, leaveStroke);
        const isTrendUp = hIdx > 0 && hubs[hIdx - 1].zg < hub.zd;

        const pull = strokes[leaveIdx + 1];
        if (pull && pull.dir === -1 && pull.endPrice >= hub.zg) {
          pushSig({
            code: "3B",
            label: "三买",
            side: "buy",
            rawIdx: pull.endRaw,
            price: pull.endPrice,
            time: bars[pull.endRaw]?.t || "",
            hubId: hub.id,
            detail: `突破中枢${hub.id}上沿 ZG(${hub.zg.toFixed(2)}) 后回踩不破 · 主升确认三买`
          });
        }

        if (div.ok) {
          pushSig({
            code: "1S",
            label: "一卖",
            side: "sell",
            rawIdx: leaveStroke.endRaw,
            price: leaveStroke.endPrice,
            time: bars[leaveStroke.endRaw]?.t || "",
            hubId: hub.id,
            detail: `${isTrendUp ? "趋势" : "盘整"}顶背驰 · 上攻段MACD面积仅为参考段 ${Math.round(div.ratio * 100)}%`
          });

          const rebIdx = leaveIdx + 2;
          if (rebIdx < strokes.length) {
            const sDn = strokes[leaveIdx + 1];
            const sReb = strokes[rebIdx];
            if (sDn?.dir === -1 && sReb?.dir === 1 && sReb.endPrice < leaveStroke.endPrice) {
              pushSig({
                code: "2S",
                label: "二卖",
                side: "sell",
                rawIdx: sReb.endRaw,
                price: sReb.endPrice,
                time: bars[sReb.endRaw]?.t || "",
                hubId: hub.id,
                detail: `一卖后首次反弹不过前高 (${leaveStroke.endPrice.toFixed(2)}) · 右侧卖点`
              });
            }
          }
        }
      }
    }

    // Scan classic a-b-c 盘整背驰 across all stroke triplets + follow-up 2B/2S
    for (let k = 2; k < strokes.length; k++) {
      const sPrev = strokes[k - 2], sMid = strokes[k - 1], sCur = strokes[k];
      if (!sPrev || !sCur || sPrev.dir !== sCur.dir) continue;
      // Require meaningful middle pullback overlap
      const div = isDivergent(sPrev, sCur);
      if (div.ok) {
        if (sCur.dir === -1 && sCur.endPrice < sPrev.endPrice) {
          pushSig({
            code: "1B",
            label: "一买",
            side: "buy",
            rawIdx: sCur.endRaw,
            price: sCur.endPrice,
            time: bars[sCur.endRaw]?.t || "",
            hubId: 0,
            detail: `盘整底背驰 · 下杀力度仅为前下笔 ${Math.round(div.ratio * 100)}%`
          });
          if (k + 2 < strokes.length && strokes[k + 2].dir === -1 && strokes[k + 2].endPrice > sCur.endPrice) {
            pushSig({
              code: "2B",
              label: "二买",
              side: "buy",
              rawIdx: strokes[k + 2].endRaw,
              price: strokes[k + 2].endRaw ? strokes[k + 2].endPrice : 0,
              time: bars[strokes[k + 2].endRaw]?.t || "",
              hubId: 0,
              detail: `底背驰后回踩不破前低 (${sCur.endPrice.toFixed(2)}) · 二买确认`
            });
          }
        } else if (sCur.dir === 1 && sCur.endPrice > sPrev.endPrice) {
          pushSig({
            code: "1S",
            label: "一卖",
            side: "sell",
            rawIdx: sCur.endRaw,
            price: sCur.endPrice,
            time: bars[sCur.endRaw]?.t || "",
            hubId: 0,
            detail: `盘整顶背驰 · 上攻力度仅为前上笔 ${Math.round(div.ratio * 100)}%`
          });
          if (k + 2 < strokes.length && strokes[k + 2].dir === 1 && strokes[k + 2].endPrice < sCur.endPrice) {
            pushSig({
              code: "2S",
              label: "二卖",
              side: "sell",
              rawIdx: strokes[k + 2].endRaw,
              price: strokes[k + 2].endPrice,
              time: bars[strokes[k + 2].endRaw]?.t || "",
              hubId: 0,
              detail: `顶背驰后反抽不过前高 (${sCur.endPrice.toFixed(2)}) · 二卖提示`
            });
          }
        }
      }
    }

    signals.sort((a, b) => a.rawIdx - b.rawIdx);
    return signals;
  }

  // -------------------------------------------------------------------------
  // 8. Comprehensive Diagnostics Summary (走势定性 + 动力学背驰面板数据)
  // -------------------------------------------------------------------------
  function buildDiagnostics(bars, strokes, pendingStroke, segments, hubs, signals, ind) {
    const lastBar = bars[bars.length - 1];
    const lastPx = lastBar?.c || 0;
    const lastHub = hubs[hubs.length - 1] || null;
    const prevHub = hubs.length >= 2 ? hubs[hubs.length - 2] : null;
    const lastStroke = strokes[strokes.length - 1] || null;

    let regime = "结构演化中";
    let regimeTone = "neutral";
    if (lastHub) {
      if (lastPx > lastHub.gg) {
        regime = "向上突破离开段 · 主升强攻";
        regimeTone = "bull";
      } else if (lastPx < lastHub.dd) {
        regime = "向下破位离开段 · 寻底背驰";
        regimeTone = "bear";
      } else if (prevHub && lastHub.zd > prevHub.zg) {
        regime = "上涨趋势（双中枢抬升）";
        regimeTone = "bull";
      } else if (prevHub && lastHub.zg < prevHub.zd) {
        regime = "下跌趋势（双中枢下移）";
        regimeTone = "bear";
      } else if (lastPx > lastHub.zg) {
        regime = "中枢上方强震荡 · 盯三买";
        regimeTone = "bull";
      } else if (lastPx < lastHub.zd) {
        regime = "中枢下方弱势区 · 防三卖";
        regimeTone = "bear";
      } else {
        regime = "中枢区间震荡";
        regimeTone = "neutral";
      }
    }

    // Position relative to latest ZhongShu
    let hubPos = "暂无成型中枢";
    if (lastHub) {
      if (lastPx > lastHub.gg) hubPos = `突破 GG(${lastHub.gg.toFixed(2)}) 之上 · 强攻`;
      else if (lastPx > lastHub.zg) hubPos = `位于 ZG(${lastHub.zg.toFixed(2)}) 上方 · 盯三买`;
      else if (lastPx >= lastHub.zd) hubPos = `中枢 [${lastHub.zd.toFixed(2)}–${lastHub.zg.toFixed(2)}] 内部震荡`;
      else if (lastPx >= lastHub.dd) hubPos = `跌破 ZD(${lastHub.zd.toFixed(2)}) 下方 · 防三卖`;
      else hubPos = `跌破 DD(${lastHub.dd.toFixed(2)}) 新低 · 盯底背驰`;
    }

    // MACD Force Comparison (latest hub entry vs exit, or last two same-dir strokes)
    let divCompare = null;
    if (lastHub) {
      const sA = lastHub.entryStrokeIdx >= 0 ? strokes[lastHub.entryStrokeIdx] : strokes[lastHub.startStrokeIdx];
      let sB = lastHub.exitStrokeIdx >= 0 ? strokes[lastHub.exitStrokeIdx] : (pendingStroke || lastStroke);
      if (sB && !sB.macd) sB = { ...sB, macd: computeStrokeMacd(sB, ind) };
      if (sA && sB && sA.dir === sB.dir) {
        const f1 = Math.max(0.0001, sA.macd.force);
        const f2 = sB.macd.force;
        const pct = Math.round((f2 / f1) * 100);
        const weaker = pct < 88;
        divCompare = {
          dir: sB.dir,
          entryForce: sA.macd.force,
          exitForce: sB.macd.force,
          ratioPct: pct,
          weaker,
          summary: weaker
            ? (sB.dir === 1 ? `上攻力度衰减至 ${pct}% · 警惕顶背驰` : `下杀力度衰减至 ${pct}% · 关注底背驰`)
            : (sB.dir === 1 ? `上攻力度达 ${pct}% · 动能充沛未背驰` : `下杀力度达 ${pct}% · 空头宣泄未止`)
        };
      }
    }
    if (!divCompare && strokes.length >= 3) {
      const sB = strokes[strokes.length - 1];
      const sA = strokes[strokes.length - 3];
      const f1 = Math.max(0.0001, sA.macd.force);
      const pct = Math.round((sB.macd.force / f1) * 100);
      divCompare = {
        dir: sB.dir,
        entryForce: sA.macd.force,
        exitForce: sB.macd.force,
        ratioPct: pct,
        weaker: pct < 88,
        summary: pct < 88
          ? (sB.dir === 1 ? `最新上笔面积为前上笔 ${pct}% · 力度转弱` : `最新下笔面积为前下笔 ${pct}% · 抛压减弱`)
          : `最新同向笔力度比 ${pct}% · 动能延续`
      };
    }

    return {
      regime,
      regimeTone,
      hubPos,
      lastHub,
      lastStroke,
      pendingStroke,
      divCompare,
      recentSignals: [...signals].reverse().slice(0, 8),
      counts: {
        bars: bars.length,
        strokes: strokes.length,
        segments: segments.length,
        hubs: hubs.length,
        signals: signals.length
      }
    };
  }

  // -------------------------------------------------------------------------
  // Public Entrypoint: analyze(bars, options)
  // -------------------------------------------------------------------------
  function analyze(bars, options = {}) {
    const mode = options.biMode || "new"; // "new" | "old" | "loose"
    const ind = computeIndicators(bars);
    const merged = mergeKlines(bars);
    const fractals = detectFractals(merged, bars);
    const { pivots, strokes, pendingStroke } = buildStrokes(merged, fractals, bars, mode);
    const segments = buildSegments(strokes);
    const hubs = buildZhongShu(strokes);
    const signals = detectSignals(strokes, hubs, ind, bars);
    const diag = buildDiagnostics(bars, strokes, pendingStroke, segments, hubs, signals, ind);
    return {
      bars,
      ind,
      merged,
      fractals,
      pivots,
      strokes,
      pendingStroke,
      segments,
      hubs,
      signals,
      diag
    };
  }

  window.LongMaiChanEngine = { analyze, computeIndicators };
})();
