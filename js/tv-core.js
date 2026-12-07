/* ==========================================================================
   LongMai v23.0 · Unified TradingView Core Engine (LightweightCharts v4.2.3)
   --------------------------------------------------------------------------
   Replaces heavy DOM-SVG charts across the entire terminal with official
   TradingView hardware-accelerated HTML5 Canvas architecture (60–120fps):
     1. Hero Main K-Line + Synchronized Bottom S-Curve Emotion Wave (Tab 01)
     2. 12 Index Mini Cards Zero-DOM Retina Canvas Renderer (Tab 01)
     3. Stock Detail Drawer & Fullscreen K-Line Engine (All Tabs)
     4. Shared Time Normalization & Pane Synchronization Helpers (Tab 06 Chan)
   ========================================================================== */
(() => {
  "use strict";

  const LWC = () => window.LightweightCharts;

  // Deduplicate & convert bar timestamps into strictly ascending TradingView times
  // Daily/weekly: "YYYY-MM-DD"; Intraday ("YYYYMMDDHHMM"): UTCTimestamp shifted to display exact BJ clock
  function toTvTime(rawT, isMin = false) {
    const s = String(rawT || "").trim();
    if (!isMin) {
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      const d = s.replace(/\D/g, "");
      if (d.length >= 8) return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      return s;
    }
    const d = s.replace(/\D/g, "");
    if (d.length >= 12) {
      return Math.floor(Date.UTC(
        +d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8),
        +d.slice(8, 10), +d.slice(10, 12), 0
      ) / 1000);
    }
    if (d.length >= 8) {
      return Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 1000);
    }
    return 0;
  }

  function normalizeBars(rawBars, isMin = false) {
    const map = new Map();
    for (let i = 0; i < (rawBars || []).length; i++) {
      const b = rawBars[i];
      const tVal = toTvTime(b.full || b.ymd || b.t, isMin);
      if (!tVal) continue;
      map.set(tVal, { ...b, _tvTime: tVal });
    }
    const arr = Array.from(map.values());
    arr.sort((a, b) => (a._tvTime < b._tvTime ? -1 : a._tvTime > b._tvTime ? 1 : 0));
    return arr;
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

  function themePalette(isDark, tvObsidian = false) {
    if (tvObsidian) {
      return {
        bg: "#131722",
        text: "#9598A1",
        grid: "rgba(42, 46, 57, 0.72)",
        border: "#2A2E39",
        cross: "rgba(209, 212, 220, 0.45)",
        labelBg: "#363A45"
      };
    }
    return isDark
      ? {
          bg: "#141720",
          text: "#9CA3AF",
          grid: "rgba(255, 255, 255, 0.06)",
          border: "rgba(255, 255, 255, 0.12)",
          cross: "rgba(226, 232, 240, 0.45)",
          labelBg: "#2A2E39"
        }
      : {
          bg: "#FFFFFF",
          text: "#64748B",
          grid: "rgba(15, 23, 42, 0.06)",
          border: "#E2E8F0",
          cross: "rgba(15, 23, 42, 0.40)",
          labelBg: "#1E293B"
        };
  }

  // Synchronize visible logical range 1:1 between two TradingView charts with re-entrancy guard
  function linkTimeScales(chartA, chartB, onRangeChange) {
    let syncing = false;
    const sync = (src, dst) => (range) => {
      if (syncing || !range) return;
      syncing = true;
      try { dst.timeScale().setVisibleLogicalRange(range); } catch {}
      syncing = false;
      if (onRangeChange) onRangeChange(range);
    };
    chartA.timeScale().subscribeVisibleLogicalRangeChange(sync(chartA, chartB));
    chartB.timeScale().subscribeVisibleLogicalRangeChange(sync(chartB, chartA));
  }

  // =========================================================================
  // 1. TAB 01 HERO: Dual-Pane Official TradingView K-Line + Emotion S-Curve
  // =========================================================================
  const heroInst = {
    el: null,
    wrap: null,
    kChart: null,
    sChart: null,
    kSeries: null,
    maSeries: {},
    sArea: null,
    sHist: null,
    kOverlay: null,
    sOverlay: null,
    ro: null,
    bars: [],
    emoPts: [],
    opts: null,
    lastDataKey: "",
    lastDark: null,
    rafId: 0
  };

  function destroyHero() {
    try { heroInst.ro?.disconnect(); } catch {}
    try { heroInst.kChart?.remove(); } catch {}
    try { heroInst.sChart?.remove(); } catch {}
    heroInst.kChart = null;
    heroInst.sChart = null;
    heroInst.wrap = null;
    heroInst.lastDataKey = "";
  }

  function scheduleHeroOverlay() {
    if (heroInst.rafId) return;
    heroInst.rafId = requestAnimationFrame(() => {
      heroInst.rafId = 0;
      drawHeroOverlays();
    });
  }

  function drawHeroOverlays() {
    const { kChart, sChart, kSeries, sArea, kOverlay, sOverlay, bars, emoPts, opts } = heroInst;
    if (!kChart || !sChart || !kSeries || !sArea || !kOverlay || !sOverlay || !bars.length || !opts) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isDark = document.documentElement.classList.contains("dark");
    const tsK = kChart.timeScale();
    const range = tsK.getVisibleLogicalRange();
    if (!range) return;

    const fromI = Math.max(0, Math.floor(range.from));
    const toI = Math.min(bars.length - 1, Math.ceil(range.to));
    const visN = Math.max(1, toI - fromI + 1);
    const selYmd = opts.selectedYmd;
    const showPct = opts.view?.showPct !== false;

    // --- Top K-Line Canvas Overlay (MA5/10 touch rings, daily % pills, selected day band, 明日双分支) ---
    {
      const W = kOverlay.clientWidth, H = kOverlay.clientHeight;
      if (W > 40 && H > 40) {
        if (kOverlay.width !== Math.round(W * dpr) || kOverlay.height !== Math.round(H * dpr)) {
          kOverlay.width = Math.round(W * dpr);
          kOverlay.height = Math.round(H * dpr);
        }
        const ctx = kOverlay.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const plotW = W - 62; // Exclude right price axis

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, plotW, H);
        ctx.clip();

        // Selected day vertical highlight band
        const selIdx = bars.findIndex((b) => b.ymd === selYmd);
        if (selIdx >= fromI && selIdx <= toI) {
          const sx = tsK.logicalToCoordinate(selIdx);
          if (sx != null) {
            const bw = Math.max(12, Math.min(30, plotW / Math.max(8, visN)));
            ctx.fillStyle = "rgba(225, 29, 72, 0.08)";
            ctx.strokeStyle = "rgba(225, 29, 72, 0.45)";
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 2]);
            ctx.fillRect(sx - bw / 2, 2, bw, H - 4);
            ctx.strokeRect(sx - bw / 2, 2, bw, H - 4);
            ctx.setLineDash([]);
          }
        }

        let lastPctX = -999;
        for (let i = fromI; i <= toI; i++) {
          const b = bars[i];
          const x = tsK.logicalToCoordinate(i);
          if (x == null || x < 8 || x > plotW - 8) continue;

          // MA5/MA10 touch rings when zoomed in (<= 75 bars)
          if (visN <= 75) {
            const t5 = opts.view?.maOn?.ma5 && b.ma5 != null &&
              ((b.l <= b.ma5 * 1.003 && b.h >= b.ma5 * 0.997) || Math.abs((b.c - b.ma5) / b.ma5 * 100) <= 0.45);
            const t10 = opts.view?.maOn?.ma10 && b.ma10 != null &&
              ((b.l <= b.ma10 * 1.003 && b.h >= b.ma10 * 0.997) || Math.abs((b.c - b.ma10) / b.ma10 * 100) <= 0.55);
            if (t5) {
              const y5 = kSeries.priceToCoordinate(b.ma5);
              if (y5 != null) {
                ctx.beginPath();
                ctx.arc(x, y5, 4, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(245, 158, 11, 0.28)";
                ctx.strokeStyle = "#D97706";
                ctx.lineWidth = 1.5;
                ctx.fill();
                ctx.stroke();
              }
            }
            if (t10) {
              const y10 = kSeries.priceToCoordinate(b.ma10);
              if (y10 != null) {
                ctx.beginPath();
                ctx.arc(x, y10, 4, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(37, 99, 235, 0.24)";
                ctx.strokeStyle = "#2563EB";
                ctx.lineWidth = 1.5;
                ctx.fill();
                ctx.stroke();
              }
            }
          }

          // Vivid % callouts on big moves / selected day / latest bar
          const isSel = b.ymd === selYmd;
          const bigMove = Math.abs(b.pct) >= (visN <= 35 ? 0.8 : 1.5);
          if (showPct && (isSel || i === bars.length - 1 || (bigMove && x - lastPctX >= (visN <= 35 ? 40 : 50)))) {
            const yh = kSeries.priceToCoordinate(b.h);
            const yl = kSeries.priceToCoordinate(b.l);
            if (yh != null && yl != null) {
              lastPctX = x;
              const up = b.pct >= 0;
              const pCol = up ? (isDark ? "#FB7185" : "#E11D48") : (isDark ? "#34D399" : "#059669");
              const pBg = isDark
                ? (up ? "rgba(136,19,55,0.88)" : "rgba(6,78,59,0.88)")
                : (up ? "rgba(255,241,242,0.94)" : "rgba(236,253,245,0.94)");
              const pTxt = `${up ? "+" : ""}${b.pct.toFixed(1)}%`;
              ctx.font = "900 9px 'JetBrains Mono', monospace";
              const pw = ctx.measureText(pTxt).width + 8;
              const ph = 13.5;
              const py = up ? Math.max(4, yh - ph - 5) : Math.min(H - ph - 4, yl + 5);
              ctx.fillStyle = pBg;
              ctx.strokeStyle = pCol;
              ctx.lineWidth = 0.7;
              roundRect(ctx, x - pw / 2, py, pw, ph, 3);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = pCol;
              ctx.textAlign = "center";
              ctx.fillText(pTxt, x, py + 10);
            }
          }
        }

        // 明日双分支 (A:续攻 / B:分歧) in right offset margin when latest bar is visible
        const lastX = tsK.logicalToCoordinate(bars.length - 1);
        if (lastX != null && lastX < plotW - 52) {
          const curB = bars[bars.length - 1];
          const divX = Math.min(plotW - 86, lastX + 14);
          const boxW = Math.max(70, plotW - divX - 4);
          ctx.fillStyle = isDark ? "rgba(28,30,40,0.68)" : "rgba(242,238,228,0.62)";
          ctx.strokeStyle = isDark ? "rgba(255,255,255,0.16)" : "#D5CEBF";
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          roundRect(ctx, divX, 4, boxW, H - 8, 6);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          // Header badge
          ctx.fillStyle = "#22517A";
          roundRect(ctx, divX + 5, 8, boxW - 10, 17, 4);
          ctx.fill();
          ctx.fillStyle = "#FAF8F3";
          ctx.font = "800 9.5px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("明日双分支", divX + boxW / 2, 19.5);

          const gA = { o: curB.c * 1.004, h: curB.c * 1.022, l: curB.c * 0.996, c: curB.c * 1.018, col: "#E11D48", s: "A:续攻" };
          const gB = { o: curB.c * 1.006, h: curB.c * 1.010, l: curB.c * 0.984, c: curB.c * 0.988, col: "#22517A", s: "B:分歧" };
          [gA, gB].forEach((g, gi) => {
            const gcx = divX + (gi === 0 ? boxW * 0.30 : boxW * 0.72);
            const yo = kSeries.priceToCoordinate(g.o);
            const yc = kSeries.priceToCoordinate(g.c);
            const yh = kSeries.priceToCoordinate(g.h);
            const yl = kSeries.priceToCoordinate(g.l);
            if (yo == null || yc == null || yh == null || yl == null) return;
            ctx.strokeStyle = g.col;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([3, 2]);
            ctx.beginPath();
            ctx.moveTo(gcx, yh);
            ctx.lineTo(gcx, yl);
            ctx.stroke();
            ctx.fillStyle = gi === 0 ? "rgba(225,29,72,0.20)" : "rgba(34,81,122,0.20)";
            const bt = Math.min(yo, yc), bh = Math.max(4, Math.abs(yc - yo));
            ctx.fillRect(gcx - 6, bt, 12, bh);
            ctx.strokeRect(gcx - 6, bt, 12, bh);
            ctx.setLineDash([]);
            ctx.fillStyle = g.col;
            ctx.font = "800 8.8px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(g.s, gcx, H - 10);
          });
        }
        ctx.restore();
      }
    }

    // --- Bottom S-Curve Canvas Overlay (Zone tints, Dragon pills 6B·金证, 冰点出清 / 情绪高潮) ---
    {
      const W = sOverlay.clientWidth, H = sOverlay.clientHeight;
      if (W > 40 && H > 40) {
        if (sOverlay.width !== Math.round(W * dpr) || sOverlay.height !== Math.round(H * dpr)) {
          sOverlay.width = Math.round(W * dpr);
          sOverlay.height = Math.round(H * dpr);
        }
        const ctx = sOverlay.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const plotW = W - 62;
        const plotH = H - 24; // Exclude bottom time axis
        const tsS = sChart.timeScale();

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, plotW, plotH);
        ctx.clip();

        // High-tide / Ice-point subtle zone bands
        const y68 = sArea.priceToCoordinate(68);
        const y32 = sArea.priceToCoordinate(32);
        if (y68 != null) {
          ctx.fillStyle = "rgba(225, 29, 72, 0.05)";
          ctx.fillRect(0, 0, plotW, Math.max(0, y68));
          ctx.font = "800 9.5px Inter, sans-serif";
          ctx.fillStyle = "rgba(225, 29, 72, 0.85)";
          ctx.textAlign = "left";
          ctx.fillText("左半区 · 条件放松带（主升 / 高潮）", 8, 13);
        }
        if (y32 != null) {
          ctx.fillStyle = "rgba(5, 150, 105, 0.06)";
          ctx.fillRect(0, y32, plotW, Math.max(0, plotH - y32));
          ctx.font = "800 9.5px Inter, sans-serif";
          ctx.fillStyle = "rgba(5, 150, 105, 0.88)";
          ctx.textAlign = "left";
          ctx.fillText("冰点出清 / 节点1重生带（卖盘枯竭）", 8, plotH - 5);
        }

        // Find visible real extremes for 冰点出清 / 情绪高潮
        const visReal = [];
        for (let i = fromI; i <= toI; i++) {
          if (emoPts[i]?.real) visReal.push({ idx: i, pt: emoPts[i] });
        }
        const minReal = visReal.length >= 3 ? visReal.reduce((a, b) => (a.pt.sc < b.pt.sc ? a : b)) : null;
        const maxReal = visReal.length >= 3 ? visReal.reduce((a, b) => (a.pt.sc > b.pt.sc ? a : b)) : null;

        let lastDragX = -999;
        for (let i = fromI; i <= toI; i++) {
          const pt = emoPts[i];
          if (!pt) continue;
          const x = tsS.logicalToCoordinate(i);
          const y = sArea.priceToCoordinate(pt.sc);
          if (x == null || y == null || x < 8 || x > plotW - 8) continue;

          const isSel = bars[i].ymd === selYmd;
          const isIce = minReal && minReal.idx === i;
          const isMax = maxReal && maxReal.idx === i && (!minReal || maxReal.idx !== minReal.idx);
          const nodeCol = pt.sc >= 68 ? "#E11D48" : (pt.sc <= 35 ? "#059669" : "#BC7E1D");

          // Node dot
          if (isSel || pt.real || visN <= 40) {
            ctx.beginPath();
            ctx.arc(x, y, isSel ? 4.8 : (pt.real ? 3.2 : 2.1), 0, Math.PI * 2);
            ctx.fillStyle = isDark ? "#141720" : "#FFFFFF";
            ctx.strokeStyle = nodeCol;
            ctx.lineWidth = isSel ? 2.4 : 1.7;
            ctx.fill();
            ctx.stroke();
          }

          // Dragon label pill (e.g. 6B·金证) with clean anti-overlap spacing
          const isSpecial = isSel || isIce || isMax;
          const isKey = isSpecial || ((pt.maxB >= 5 && x - lastDragX >= 44) || (x - lastDragX >= 62));
          if (pt.maxB > 0 && isKey) {
            lastDragX = x;
            const txt = `${pt.maxB}B·${(pt.topName || "").slice(0, 2)}`;
            ctx.font = "900 8.8px Inter, sans-serif";
            const tw = ctx.measureText(txt).width + 9;
            const th = 13.5;
            let ly = y < 34 ? Math.min(plotH - th - 4, y + 8) : Math.max(16, y - th - 6);
            if (isMax) ly = Math.min(plotH - th - 4, y + 10);
            if (isIce) ly = Math.max(16, y - th - 8);
            const lx = Math.max(4, Math.min(plotW - tw - 4, x - tw / 2));
            ctx.fillStyle = isDark ? "rgba(24,25,32,0.94)" : "rgba(255,254,250,0.95)";
            ctx.strokeStyle = isSel ? "#E11D48" : (isDark ? "rgba(255,255,255,0.22)" : "#D5CEBF");
            ctx.lineWidth = 0.85;
            roundRect(ctx, lx, ly, tw, th, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = isSel ? "#E11D48" : (isDark ? "#E2E8F0" : "#22517A");
            ctx.textAlign = "center";
            ctx.fillText(txt, lx + tw / 2, ly + 10);
          }

          if (isIce) {
            const bw = 64, bx = Math.max(4, Math.min(plotW - bw - 4, x - bw / 2));
            ctx.fillStyle = "#059669";
            roundRect(ctx, bx, plotH - 18, bw, 14, 3.5);
            ctx.fill();
            ctx.fillStyle = "#FFF";
            ctx.font = "900 8.5px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("★ 冰点出清", bx + bw / 2, plotH - 8);
          } else if (isMax) {
            const bw = 64, bx = Math.max(4, Math.min(plotW - bw - 4, x - bw / 2));
            ctx.fillStyle = "#E11D48";
            roundRect(ctx, bx, 3, bw, 14, 3.5);
            ctx.fill();
            ctx.fillStyle = "#FFF";
            ctx.font = "900 8.5px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("🔥 情绪高潮", bx + bw / 2, 13);
          }
        }
        ctx.restore();
      }
    }
  }

  function renderHero(opts) {
    const lwc = LWC();
    const { container, tipEl, allBars, activeName, view, selectedYmd, getDaySummary, maDefs, onUpdateHud, onClickBar, onRangeSync } = opts;
    if (!lwc || !container || !allBars?.length) return false;

    const bars = normalizeBars(allBars, false);
    if (!bars.length) return false;

    const emoPts = bars.map((b) => {
      const sum = getDaySummary ? getDaySummary(b.ymd) : null;
      const sc = sum ? sum.emoScore : Math.max(16, Math.min(84, Math.round(48 + Math.tanh((b.pct || 0) / 1.5) * 28)));
      return {
        sc,
        maxB: sum ? sum.maxB : 0,
        topName: sum ? sum.topName : "",
        topList: sum?.topList || [],
        zt: sum ? sum.ztTotal : null,
        dt: sum ? sum.dtTotal : null,
        blow: sum ? sum.blowRate : null,
        b,
        real: !!sum
      };
    });

    const isDark = document.documentElement.classList.contains("dark");
    const pal = themePalette(isDark, false);

    // Mount persistent TradingView 2-pane workspace ONCE (zero DOM destruction on pan/zoom/switch!)
    if (heroInst.el !== container || !heroInst.kChart || !container.contains(heroInst.wrap)) {
      destroyHero();
      container.querySelectorAll(".lm-skel, svg").forEach((n) => n.remove());
      heroInst.el = container;

      const wrap = document.createElement("div");
      wrap.className = "lm-tv-hero-wrap";
      wrap.style.cssText = "width:100%;display:flex;flex-direction:column;position:relative;user-select:none;";
      wrap.innerHTML = `
        <div class="lm-tv-pane" style="position:relative;width:100%;height:316px;">
          <div class="lm-tv-mount" style="width:100%;height:100%;"></div>
          <canvas class="lm-tv-ov" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
        </div>
        <div class="lm-tv-pane" style="position:relative;width:100%;height:178px;border-top:1px solid var(--tv-sep, rgba(148,163,184,0.22));">
          <div class="lm-tv-mount" style="width:100%;height:100%;"></div>
          <canvas class="lm-tv-ov" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
        </div>
      `;
      if (tipEl && tipEl.parentNode === container) container.insertBefore(wrap, tipEl);
      else container.appendChild(wrap);

      const mounts = wrap.querySelectorAll(".lm-tv-mount");
      const ovs = wrap.querySelectorAll(".lm-tv-ov");
      const W = Math.max(320, container.clientWidth || 1100);

      const commonOpts = {
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10.5 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        crosshair: {
          mode: lwc.CrosshairMode.Normal,
          vertLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg },
          horzLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg }
        },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 62 },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      };

      const kChart = lwc.createChart(mounts[0], {
        ...commonOpts,
        width: W,
        height: 316,
        rightPriceScale: { ...commonOpts.rightPriceScale, scaleMargins: { top: 0.12, bottom: 0.10 } },
        timeScale: { borderColor: pal.border, visible: false, rightOffset: 7, barSpacing: 14, minBarSpacing: 3.5 }
      });

      const sChart = lwc.createChart(mounts[1], {
        ...commonOpts,
        width: W,
        height: 178,
        rightPriceScale: { ...commonOpts.rightPriceScale, scaleMargins: { top: 0.14, bottom: 0.08 } },
        timeScale: { borderColor: pal.border, visible: true, rightOffset: 7, barSpacing: 14, minBarSpacing: 3.5, timeVisible: false }
      });

      const kSeries = kChart.addCandlestickSeries({
        upColor: "#E11D48",
        downColor: "#059669",
        borderVisible: false,
        wickUpColor: "#E11D48",
        wickDownColor: "#059669"
      });

      const maSeries = {};
      (maDefs || []).forEach((m) => {
        const col = m.key === "ma5" ? "#F59E0B" : (m.key === "ma10" ? "#2563EB" : m.color);
        maSeries[m.key] = kChart.addLineSeries({
          color: col,
          lineWidth: m.key === "ma5" ? 2.2 : (m.key === "ma10" ? 1.9 : 1.3),
          lineStyle: m.dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false
        });
      });

      const sHist = sChart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "maxb",
        priceLineVisible: false,
        lastValueVisible: false
      });
      sChart.priceScale("maxb").applyOptions({ scaleMargins: { top: 0.18, bottom: 0 }, visible: false });

      const sArea = sChart.addAreaSeries({
        lineColor: "#D97706",
        topColor: "rgba(225, 29, 72, 0.24)",
        bottomColor: "rgba(5, 150, 105, 0.03)",
        lineWidth: 2.5,
        priceLineVisible: false,
        lastValueVisible: true
      });
      sArea.createPriceLine({ price: 50, color: "rgba(148,163,184,0.55)", lineWidth: 1, lineStyle: lwc.LineStyle.Dashed, axisLabelVisible: false, title: "" });

      // 1:1 Bidirectional Time-Scale Lock + Live Scrub Sync + Overlay Redraw
      linkTimeScales(kChart, sChart, (range) => {
        scheduleHeroOverlay();
        if (!heroInst._programmatic && heroInst.opts?.onRangeSync && heroInst.bars.length) {
          const total = heroInst.bars.length;
          const cnt = Math.max(12, Math.min(total, Math.round(range.to - range.from)));
          const endOff = Math.max(0, Math.round((total - 1) - range.to));
          heroInst.opts.onRangeSync(cnt, endOff, heroInst.bars, range);
        }
      });

      // 1:1 Crosshair Sync + HUD + Frosted Glass Tooltip
      const handleCross = (srcChart, dstChart, dstSeries, isTop) => (param) => {
        const curBars = heroInst.bars;
        const curPts = heroInst.emoPts;
        const curOpts = heroInst.opts;
        if (!curBars.length || !curOpts) return;

        if (!param || param.logical == null || !param.point || param.point.x < 0) {
          try { dstChart.clearCrosshairPosition(); } catch {}
          if (curOpts.tipEl) curOpts.tipEl.style.display = "none";
          const defI = curBars.findIndex((b) => b.ymd === curOpts.selectedYmd);
          curOpts.onUpdateHud?.(defI >= 0 ? defI : curBars.length - 1, curBars, curPts);
          return;
        }
        const idx = Math.max(0, Math.min(curBars.length - 1, Math.round(param.logical)));
        const b = curBars[idx], pt = curPts[idx];
        if (!b || !pt) return;

        try {
          dstChart.setCrosshairPosition(isTop ? pt.sc : b.c, b._tvTime, dstSeries);
        } catch {}

        curOpts.onUpdateHud?.(idx, curBars, curPts);
        if (curOpts.tipEl && param.sourceEvent) {
          const pc = b.pct >= 0 ? "#FF8D85" : "#6EE2C2";
          curOpts.tipEl.innerHTML = `
            <div class="gt-head"><span>${b.full}</span><span style="color:${pc};">${b.pct >= 0 ? "+" : ""}${b.pct.toFixed(2)}%</span></div>
            <div class="gt-row"><span>开 / 收</span><span>${b.o.toFixed(1)} / <b>${b.c.toFixed(1)}</b></span></div>
            <div class="gt-row"><span>高 / 低</span><span>${b.h.toFixed(1)} / ${b.l.toFixed(1)}</span></div>
            <div class="gt-row"><span>${b.amt > 0 ? "指数成交额" : "等权合成样本"}</span><span><b>${b.amt > 0 ? `${b.amt} 亿` : `${b.v || 10} 只核心股`}</b></span></div>
            <div class="gt-row"><span>S型情绪温度</span><span><b style="color:#F2D08A;">${pt.sc}°</b></span></div>
            ${pt.maxB > 0 ? `
              <div class="gt-row"><span>当日最高连板</span><span><b style="color:#FF8D85;">${pt.maxB}板 · ${pt.topName}</b></span></div>
              ${pt.topList?.length > 1 ? `<div class="gt-row"><span>高标梯队前3</span><span style="color:#FAF8F3;">${pt.topList.join(" / ")}</span></div>` : ""}
              <div class="gt-row"><span>涨停 / 跌停 / 炸板</span><span>${pt.zt}涨 / ${pt.dt}跌 / ${pt.blow}%</span></div>
            ` : `<div style="font-size:10px;color:rgba(250,248,243,0.62);margin-top:3px;">点击此日即时拉取历史真实涨停池</div>`}
            <div style="font-size:9.8px;color:#F2D08A;margin-top:4px;border-top:1px solid rgba(255,255,255,0.12);padding-top:3px;">★ TradingView 引擎 · 滚轮缩放/拖拽平移/点击切复盘日</div>
          `;
          curOpts.tipEl.style.display = "block";
          if (typeof curOpts.positionTip === "function") {
            curOpts.positionTip(curOpts.tipEl, container, param.sourceEvent.clientX, param.sourceEvent.clientY);
          }
        }
      };
      kChart.subscribeCrosshairMove(handleCross(kChart, sChart, sArea, true));
      sChart.subscribeCrosshairMove(handleCross(sChart, kChart, kSeries, false));

      // Click any bar -> switch recap date
      const handleClick = (param) => {
        if (!param || param.logical == null || !heroInst.bars.length) return;
        const idx = Math.max(0, Math.min(heroInst.bars.length - 1, Math.round(param.logical)));
        const b = heroInst.bars[idx];
        if (b?.ymd) heroInst.opts?.onClickBar?.(b.ymd);
      };
      kChart.subscribeClick(handleClick);
      sChart.subscribeClick(handleClick);

      const ro = new ResizeObserver(() => {
        const nw = Math.max(300, container.clientWidth);
        kChart.applyOptions({ width: nw });
        sChart.applyOptions({ width: nw });
        scheduleHeroOverlay();
      });
      ro.observe(container);

      heroInst.wrap = wrap;
      heroInst.kChart = kChart;
      heroInst.sChart = sChart;
      heroInst.kSeries = kSeries;
      heroInst.maSeries = maSeries;
      heroInst.sArea = sArea;
      heroInst.sHist = sHist;
      heroInst.kOverlay = ovs[0];
      heroInst.sOverlay = ovs[1];
      heroInst.ro = ro;
      heroInst.lastDark = isDark;
    }

    // Theme sync
    if (heroInst.lastDark !== isDark) {
      heroInst.lastDark = isDark;
      const thOpts = {
        layout: { background: { color: pal.bg }, textColor: pal.text },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        rightPriceScale: { borderColor: pal.border },
        timeScale: { borderColor: pal.border }
      };
      heroInst.kChart.applyOptions(thOpts);
      heroInst.sChart.applyOptions(thOpts);
    }

    heroInst.bars = bars;
    heroInst.emoPts = emoPts;
    heroInst.opts = opts;

    const total = bars.length;
    const targetCnt = Math.max(12, Math.min(total, view?.count || 42));
    const targetEndOff = Math.max(0, Math.min(total - targetCnt, view?.endOffset || 0));

    heroInst._programmatic = true;
    try {
      // Update series data only when dataset or active symbol changes
      const lastB = bars[bars.length - 1];
      const dataKey = `${activeName}|${bars.length}|${lastB.ymd}|${lastB.c}|${selectedYmd}`;
      if (heroInst.lastDataKey !== dataKey) {
        heroInst.lastDataKey = dataKey;
        heroInst.kSeries.setData(bars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
        (maDefs || []).forEach((m) => {
          const ser = heroInst.maSeries[m.key];
          if (!ser) return;
          const pts = [];
          for (const b of bars) {
            if (b[m.key] != null && Number.isFinite(b[m.key])) pts.push({ time: b._tvTime, value: b[m.key] });
          }
          ser.setData(pts);
        });
        heroInst.sArea.setData(emoPts.map((pt, i) => ({ time: bars[i]._tvTime, value: pt.sc })));
        heroInst.sHist.setData(emoPts.map((pt, i) => ({
          time: bars[i]._tvTime,
          value: pt.maxB || 0,
          color: bars[i].ymd === selectedYmd ? "rgba(225, 29, 72, 0.36)" : "rgba(34, 81, 122, 0.18)"
        })));
        try {
          heroInst.kChart.priceScale("right").applyOptions({ autoScale: true });
          heroInst.sChart.priceScale("right").applyOptions({ autoScale: true });
        } catch {}
      }

      // Apply MA visibility toggles instantaneously
      (maDefs || []).forEach((m) => {
        heroInst.maSeries[m.key]?.applyOptions({ visible: !!view?.maOn?.[m.key] });
      });

      // Apply visible logical range from ST.heroView
      const toIdx = total - 1 - targetEndOff + (targetEndOff === 0 ? 5.5 : 0.6);
      const fromIdx = Math.max(-0.5, (total - 1 - targetEndOff) - targetCnt + 1);
      const rng = { from: fromIdx, to: toIdx };
      heroInst.kChart.timeScale().setVisibleLogicalRange(rng);
      heroInst.sChart.timeScale().setVisibleLogicalRange(rng);
      onRangeSync?.(targetCnt, targetEndOff, bars, rng);
    } finally {
      heroInst._programmatic = false;
    }

    const defI = bars.findIndex((b) => b.ymd === selectedYmd);
    onUpdateHud?.(defI >= 0 ? defI : bars.length - 1, bars, emoPts);
    scheduleHeroOverlay();
    return true;
  }

  // =========================================================================
  // 2. STOCK DETAIL DRAWER & FULLSCREEN: Official TradingView K-Line Engine
  // =========================================================================
  const stockInstMap = new Map();

  function renderStockKline(opts) {
    const lwc = LWC();
    const { container, tipEl, allBars, view, height = 310, cd, ztThresh = 9.6, maDefs, onUpdateHud, positionTip, onRangeSync } = opts;
    if (!lwc || !container || !allBars?.length) return false;

    const bars = normalizeBars(allBars, false);
    if (!bars.length) return false;

    const isDark = document.documentElement.classList.contains("dark");
    const pal = themePalette(isDark, false);
    const key = container.id || "stock_tv";

    let inst = stockInstMap.get(key);
    if (!inst || inst.el !== container || !container.contains(inst.wrap)) {
      try { inst?.ro?.disconnect(); } catch {}
      try { inst?.chart?.remove(); } catch {}
      container.querySelectorAll(".lm-skel, svg").forEach((n) => n.remove());

      const wrap = document.createElement("div");
      wrap.style.cssText = `position:relative;width:100%;height:${height}px;user-select:none;`;
      wrap.innerHTML = `
        <div class="lm-tv-mount" style="width:100%;height:100%;"></div>
        <canvas class="lm-tv-ov" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"></canvas>
      `;
      if (tipEl && tipEl.parentNode === container) container.insertBefore(wrap, tipEl);
      else container.appendChild(wrap);

      const mount = wrap.querySelector(".lm-tv-mount");
      const ov = wrap.querySelector(".lm-tv-ov");
      const W = Math.max(300, container.clientWidth || 760);

      const chart = lwc.createChart(mount, {
        width: W,
        height,
        layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: "'JetBrains Mono', Inter, sans-serif", fontSize: 10.2 },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        crosshair: {
          mode: lwc.CrosshairMode.Normal,
          vertLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg },
          horzLine: { color: pal.cross, width: 1, style: lwc.LineStyle.Dashed, labelBackgroundColor: pal.labelBg }
        },
        rightPriceScale: { borderColor: pal.border, minimumWidth: 58, scaleMargins: { top: 0.10, bottom: 0.24 } },
        timeScale: { borderColor: pal.border, rightOffset: 5, barSpacing: 11, minBarSpacing: 3 },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      });

      const candleSeries = chart.addCandlestickSeries({
        upColor: "#E11D48",
        downColor: "#059669",
        borderVisible: false,
        wickUpColor: "#E11D48",
        wickDownColor: "#059669"
      });

      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "",
        priceLineVisible: false,
        lastValueVisible: false
      });
      chart.priceScale("").applyOptions({ scaleMargins: { top: 0.80, bottom: 0 } });

      const maSeries = {};
      (maDefs || []).forEach((m) => {
        const col = m.key === "ma5" ? "#F59E0B" : (m.key === "ma10" ? "#2563EB" : m.color);
        maSeries[m.key] = chart.addLineSeries({
          color: col,
          lineWidth: m.key === "ma5" ? 2.1 : (m.key === "ma10" ? 1.8 : 1.25),
          lineStyle: m.dash ? lwc.LineStyle.Dashed : lwc.LineStyle.Solid,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false
        });
      });

      inst = { el: container, wrap, chart, candleSeries, volSeries, maSeries, ov, priceLines: [], bars: [], opts: null, lastDark: isDark, lastKey: "", ro: null };

      const drawChipOverlay = () => {
        const curOpts = inst.opts;
        const curBars = inst.bars;
        if (!curOpts?.view?.showChip || !curOpts?.cd?.bins?.length || !curBars.length) {
          const ctx = ov.getContext("2d");
          ctx.clearRect(0, 0, ov.width, ov.height);
          return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = ov.clientWidth, ch = ov.clientHeight;
        if (cw < 120 || ch < 80) return;
        if (ov.width !== Math.round(cw * dpr) || ov.height !== Math.round(ch * dpr)) {
          ov.width = Math.round(cw * dpr);
          ov.height = Math.round(ch * dpr);
        }
        const ctx = ov.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);

        const rightEdge = cw - 62;
        const panelW = 78;
        const x0 = rightEdge - panelW;
        const lc = curBars[curBars.length - 1].c;
        const dk = document.documentElement.classList.contains("dark");
        ctx.fillStyle = dk ? "rgba(24,27,36,0.74)" : "rgba(248,250,252,0.76)";
        ctx.strokeStyle = dk ? "rgba(255,255,255,0.12)" : "rgba(148,163,184,0.35)";
        ctx.lineWidth = 1;
        roundRect(ctx, x0, 6, panelW - 2, ch - 38, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = dk ? "#93C5FD" : "#22517A";
        ctx.font = "900 8.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("60日筹码峰", x0 + panelW / 2, 18);

        for (const bin of curOpts.cd.bins) {
          const y = candleSeries.priceToCoordinate(bin.px);
          if (y == null || y < 22 || y > ch - 48) continue;
          const bw = Math.max(2, bin.norm * (panelW - 10));
          const isProf = bin.px <= lc;
          ctx.fillStyle = isProf ? "rgba(225,29,72,0.58)" : "rgba(37,99,235,0.46)";
          ctx.fillRect(rightEdge - 5 - bw, y - 1.8, bw, 3.4);
        }
        const avgY = candleSeries.priceToCoordinate(curOpts.cd.avgCost);
        if (avgY != null && avgY >= 22 && avgY <= ch - 48) {
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x0 + 2, avgY);
          ctx.lineTo(rightEdge - 4, avgY);
          ctx.stroke();
        }
        ctx.fillStyle = "#E11D48";
        ctx.font = "800 8.5px 'JetBrains Mono', monospace";
        ctx.fillText(`获利 ${curOpts.cd.profitPct}%`, x0 + panelW / 2, ch - 38);
      };
      inst.drawChipOverlay = drawChipOverlay;

      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        drawChipOverlay();
        if (range && inst.opts?.onRangeSync && inst.bars.length) {
          const total = inst.bars.length;
          const cnt = Math.max(12, Math.min(total, Math.round(range.to - range.from)));
          const endOff = Math.max(0, Math.round((total - 1) - range.to));
          inst.opts.onRangeSync(cnt, endOff, inst.bars);
        }
      });

      chart.subscribeCrosshairMove((param) => {
        const curBars = inst.bars, curOpts = inst.opts;
        if (!curBars.length || !curOpts) return;
        if (!param || param.logical == null || !param.point || param.point.x < 0) {
          if (curOpts.tipEl) curOpts.tipEl.style.display = "none";
          curOpts.onUpdateHud?.(curBars.length - 1, curBars);
          return;
        }
        const idx = Math.max(0, Math.min(curBars.length - 1, Math.round(param.logical)));
        const b = curBars[idx];
        if (!b) return;
        curOpts.onUpdateHud?.(idx, curBars);
        if (curOpts.tipEl && param.sourceEvent) {
          const pc = b.pct >= 0 ? "#FF8D85" : "#6EE2C2";
          curOpts.tipEl.innerHTML = `
            <div class="gt-head"><span>${b.full || b.d}</span><span style="color:${pc};">${b.pct >= 0 ? "+" : ""}${b.pct.toFixed(2)}%</span></div>
            <div class="gt-row"><span>开 / 收</span><span>${b.o.toFixed(2)} / <b>${b.c.toFixed(2)}</b></span></div>
            <div class="gt-row"><span>高 / 低</span><span>${b.h.toFixed(2)} / ${b.l.toFixed(2)}</span></div>
            ${b.amt > 0 ? `<div class="gt-row"><span>成交额</span><span><b>${b.amt.toFixed(2)} 亿</b></span></div>` : ""}
          `;
          curOpts.tipEl.style.display = "block";
          if (typeof curOpts.positionTip === "function") {
            curOpts.positionTip(curOpts.tipEl, container, param.sourceEvent.clientX, param.sourceEvent.clientY);
          }
        }
      });

      const ro = new ResizeObserver(() => {
        const nw = Math.max(280, container.clientWidth);
        chart.applyOptions({ width: nw });
        drawChipOverlay();
      });
      ro.observe(container);
      inst.ro = ro;
      stockInstMap.set(key, inst);
    }

    if (inst.lastDark !== isDark) {
      inst.lastDark = isDark;
      inst.chart.applyOptions({
        layout: { background: { color: pal.bg }, textColor: pal.text },
        grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
        rightPriceScale: { borderColor: pal.border },
        timeScale: { borderColor: pal.border }
      });
    }

    inst.bars = bars;
    inst.opts = opts;

    const lastB = bars[bars.length - 1];
    const dataKey = `${bars.length}|${bars[0]._tvTime}|${lastB._tvTime}|${lastB.c}|${ztThresh}`;
    if (inst.lastKey !== dataKey) {
      inst.lastKey = dataKey;
      inst.candleSeries.setData(bars.map((b) => ({ time: b._tvTime, open: b.o, high: b.h, low: b.l, close: b.c })));
      inst.volSeries.setData(bars.map((b) => ({
        time: b._tvTime,
        value: b.amt || b.v || 0,
        color: b.c >= b.o ? "rgba(225, 29, 72, 0.45)" : "rgba(5, 150, 105, 0.45)"
      })));
      (maDefs || []).forEach((m) => {
        const ser = inst.maSeries[m.key];
        if (!ser) return;
        const pts = [];
        for (const b of bars) {
          if (b[m.key] != null && Number.isFinite(b[m.key])) pts.push({ time: b._tvTime, value: b[m.key] });
        }
        ser.setData(pts);
      });

      // Native TradingView limit-up '板' markers
      const markers = [];
      for (const b of bars) {
        if ((b.pct || 0) >= ztThresh) {
          markers.push({ time: b._tvTime, position: "aboveBar", color: "#E11D48", shape: "circle", text: "板" });
        }
      }
      inst.candleSeries.setMarkers(markers);
    }

    // MA toggles
    (maDefs || []).forEach((m) => {
      inst.maSeries[m.key]?.applyOptions({ visible: !!view?.maOn?.[m.key] });
    });

    // Support / Resistance price lines
    inst.priceLines.forEach((pl) => { try { inst.candleSeries.removePriceLine(pl); } catch {} });
    inst.priceLines = [];
    if (view?.showSR && cd) {
      const srDefs = [
        { v: cd.r1, col: "#E11D48", title: "强压" },
        { v: cd.s1, col: "#059669", title: "强撑" },
        cd.avgCost ? { v: cd.avgCost, col: "#F59E0B", title: "均本" } : null
      ].filter((x) => x && Number.isFinite(+x.v));
      for (const sr of srDefs) {
        inst.priceLines.push(inst.candleSeries.createPriceLine({
          price: +sr.v,
          color: sr.col,
          lineWidth: 1,
          lineStyle: lwc.LineStyle.Dashed,
          axisLabelVisible: true,
          title: sr.title
        }));
      }
    }

    const total = bars.length;
    const cnt = Math.max(12, Math.min(total, view?.count || 36));
    const endOff = Math.max(0, Math.min(total - cnt, view?.endOffset || 0));
    try { inst.chart.priceScale("right").applyOptions({ autoScale: true }); } catch {}
    inst.chart.timeScale().setVisibleLogicalRange({
      from: Math.max(-0.5, (total - 1 - endOff) - cnt + 1),
      to: total - 1 - endOff + (view?.showChip ? 5 : 1.5)
    });

    onUpdateHud?.(bars.length - 1, bars);
    requestAnimationFrame(() => inst.drawChipOverlay());
    return true;
  }

  // =========================================================================
  // 3. TAB 01 MINI INDEX CARDS: Zero-DOM 2x DPR Canvas Painter (replaces 1,800 SVG nodes!)
  // =========================================================================
  function paintMiniCard(canvas, item, isIntra, minuteData) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(180, canvas.clientWidth || 260);
    const H = Math.max(68, canvas.clientHeight || 88);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const PL = 6, PR = 6, PT = 13, PB = H - 13;

    // Intraday sparkline mode
    if (isIntra && minuteData?.pts?.length) {
      const pts = minuteData.pts, prev = minuteData.prev;
      const vals = pts.map((p) => p.px).concat([prev]);
      let lo = Math.min(...vals), hi = Math.max(...vals);
      const sp = Math.max(prev * 0.004, hi - lo);
      lo -= sp * 0.12; hi += sp * 0.15;
      const totalSlots = Math.max(241, pts.length);
      const gx = (i) => PL + (i / (totalSlots - 1)) * (W - PL - PR);
      const gy = (v) => PB - ((v - lo) / (hi - lo)) * (PB - PT);
      const yPrev = gy(prev);
      const last = pts[pts.length - 1];
      const col = last.px >= prev ? "#E11D48" : "#059669";

      ctx.strokeStyle = "rgba(100,116,139,0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.moveTo(PL, yPrev);
      ctx.lineTo(W - PR, yPrev);
      ctx.stroke();
      ctx.setLineDash([]);

      const grad = ctx.createLinearGradient(0, PT, 0, PB);
      grad.addColorStop(0, last.px >= prev ? "rgba(225,29,72,0.22)" : "rgba(5,150,105,0.22)");
      grad.addColorStop(1, "rgba(225,29,72,0.01)");
      ctx.beginPath();
      ctx.moveTo(gx(0), yPrev);
      pts.forEach((p, i) => ctx.lineTo(gx(i), gy(p.px)));
      ctx.lineTo(gx(pts.length - 1), yPrev);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(gx(i), gy(p.px)) : ctx.lineTo(gx(i), gy(p.px))));
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.75;
      ctx.stroke();

      const lx = gx(pts.length - 1), ly = gy(last.px);
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.strokeStyle = "#FFF";
      ctx.lineWidth = 1.3;
      ctx.fill();
      ctx.stroke();

      const lastPct = prev > 0 ? ((last.px - prev) / prev * 100) : 0;
      const tStr = last.t.length === 4 ? `${last.t.slice(0, 2)}:${last.t.slice(2)}` : last.t;
      ctx.font = "700 8px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#94A3B8";
      ctx.textAlign = "left";
      ctx.fillText("09:30", PL + 2, H - 2);
      ctx.textAlign = "center";
      ctx.fillText("11:30/13:00", W / 2, H - 2);
      ctx.textAlign = "right";
      ctx.fillStyle = col;
      ctx.fillText(`${tStr} (${lastPct >= 0 ? "+" : ""}${lastPct.toFixed(2)}%)`, W - PR - 2, H - 2);
      return;
    }

    // 20-Day Mini K-Line mode
    const bars = (item?.bars || []).slice(-20);
    if (bars.length < 4) return;
    const n = bars.length;
    const step = (W - PL - PR) / n;
    const cw = Math.max(4, Math.min(11, step * 0.72));
    const gx = (i) => PL + (i + 0.5) * step;

    const vals = [];
    for (const b of bars) {
      vals.push(b.l, b.h);
      if (b.ma5 != null) vals.push(b.ma5);
      if (b.ma10 != null) vals.push(b.ma10);
    }
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const sp = Math.max(0.01, hi - lo);
    lo -= sp * 0.08; hi += sp * 0.14;
    const gy = (v) => PB - ((v - lo) / (hi - lo)) * (PB - PT);

    // Midline
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(PL, (PT + PB) / 2);
    ctx.lineTo(W - PR, (PT + PB) / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    let maxUpI = -1, maxDnI = -1;
    bars.forEach((b, i) => {
      if (b.pct >= 1.2 && (maxUpI < 0 || b.pct > bars[maxUpI].pct)) maxUpI = i;
      if (b.pct <= -1.2 && (maxDnI < 0 || b.pct < bars[maxDnI].pct)) maxDnI = i;
    });

    bars.forEach((b, i) => {
      const cx = gx(i);
      const col = b.c >= b.o ? "#E11D48" : "#059669";
      const yo = gy(b.o), yc = gy(b.c), yh = gy(b.h), yl = gy(b.l);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, yh);
      ctx.lineTo(cx, yl);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.fillRect(cx - cw / 2, Math.min(yo, yc), cw, Math.max(2, Math.abs(yc - yo)));

      const isExt = (i === maxUpI || i === maxDnI) && i <= n - 3;
      const isLast = i === n - 1;
      if (isLast || isExt) {
        const up = b.pct >= 0;
        const ty = up ? Math.max(9.5, yh - 3) : Math.min(H - 2, yl + 9.5);
        const txt = `${up ? "+" : ""}${b.pct.toFixed(1)}%`;
        ctx.font = "800 8.2px 'JetBrains Mono', monospace";
        ctx.fillStyle = up ? "#E11D48" : "#059669";
        ctx.textAlign = isLast ? "right" : (i <= 1 ? "left" : "center");
        ctx.fillText(txt, isLast ? W - PR : cx, ty);
      }
    });

    // MA10 & MA5 curves
    const drawMa = (key, col, lw) => {
      ctx.beginPath();
      let started = false;
      bars.forEach((b, i) => {
        if (b[key] == null) return;
        const x = gx(i), y = gy(b[key]);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      });
      if (started) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };
    drawMa("ma10", "#2563EB", 1.55);
    drawMa("ma5", "#F59E0B", 1.85);

    const last = bars[n - 1], lx = gx(n - 1);
    if (item.ma?.touch5 && last.ma5 != null) {
      ctx.beginPath();
      ctx.arc(lx, gy(last.ma5), 3.8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(245,158,11,0.28)";
      ctx.strokeStyle = "#D97706";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
    if (item.ma?.touch10 && last.ma10 != null) {
      ctx.beginPath();
      ctx.arc(lx, gy(last.ma10), 3.8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(37,99,235,0.25)";
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
  }

  // =========================================================================
  // 4. TAB 01 MERGED COMPARISON OVERLAY: Zero-DOM 2x DPR Canvas Painter
  // =========================================================================
  function paintMergedChart(canvas, hud, dates, seriesList, escFn) {
    if (!canvas || !dates?.length) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(360, canvas.clientWidth || 860);
    const H = 300;
    const PL = 52, PR = 20, PT = 16, PB = 268;
    const n = dates.length;
    const allVals = [0];
    seriesList.forEach((s) => s.validPts.forEach((p) => allVals.push(p.pctCum)));
    let lo = Math.min(...allVals), hi = Math.max(...allVals);
    const sp = Math.max(2, hi - lo);
    lo -= sp * 0.12; hi += sp * 0.14;
    const gx = (i) => PL + (i / Math.max(1, n - 1)) * (W - PL - PR);
    const gy = (v) => PB - ((v - lo) / (hi - lo)) * (PB - PT);
    const y0 = gy(0);

    const draw = (hoverIdx = -1) => {
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const isDark = document.documentElement.classList.contains("dark");

      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      for (let k = 0; k <= 4; k++) {
        const v = lo + (hi - lo) * (k / 4), y = gy(v);
        ctx.strokeStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(148,163,184,0.28)";
        ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(W - PR, y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = v >= 0 ? "#E11D48" : "#059669";
        ctx.fillText(`${v >= 0 ? "+" : ""}${v.toFixed(1)}%`, PL - 6, y + 3.5);
      }

      ctx.strokeStyle = isDark ? "rgba(226,232,240,0.45)" : "rgba(71,85,105,0.55)";
      ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(PL, y0); ctx.lineTo(W - PR, y0); ctx.stroke();
      ctx.setLineDash([]);

      const stride = Math.max(1, Math.floor(n / 7));
      ctx.textAlign = "center"; ctx.fillStyle = isDark ? "#9CA3AF" : "#64748B";
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      dates.forEach((ymd, i) => {
        if (i % stride === 0 || i === n - 1) ctx.fillText(`${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`, gx(i), H - 10);
      });

      seriesList.forEach((s) => {
        if (!s.validPts.length) return;
        ctx.save();
        ctx.strokeStyle = s.it.def.color;
        ctx.lineWidth = s.it.def.isBasket ? 2.4 : 2.0;
        if (s.it.def.isBasket) ctx.setLineDash([5, 2.5]);
        ctx.beginPath();
        s.validPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(gx(p.i), gy(p.pctCum)) : ctx.lineTo(gx(p.i), gy(p.pctCum))));
        ctx.stroke();
        ctx.setLineDash([]);
        const lp = s.validPts[s.validPts.length - 1];
        ctx.beginPath(); ctx.arc(gx(lp.i), gy(lp.pctCum), 3.4, 0, Math.PI * 2);
        ctx.fillStyle = s.it.def.color; ctx.strokeStyle = "#FFF"; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke();
        ctx.restore();
      });

      if (hoverIdx >= 0 && hoverIdx < n) {
        const cx = gx(hoverIdx);
        ctx.save();
        ctx.strokeStyle = isDark ? "rgba(226,232,240,0.6)" : "rgba(15,23,42,0.55)";
        ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, PT); ctx.lineTo(cx, PB); ctx.stroke();
        ctx.restore();
      }
    };

    draw(-1);
    let raf = 0, lastIdx = -1;
    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const idx = Math.max(0, Math.min(n - 1, Math.round(((sx - PL) / Math.max(1, W - PL - PR)) * (n - 1))));
      if (idx === lastIdx) return;
      lastIdx = idx;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(lastIdx); });
      if (hud) {
        const ymd = dates[idx], dStr = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
        const snap = seriesList.map((s) => {
          const p = s.pts[idx]; if (!p) return "";
          const c = p.pctCum >= 0 ? "#E11D48" : "#059669";
          return `<span style="display:inline-flex;align-items:center;gap:3px;white-space:nowrap;"><i style="width:7px;height:7px;border-radius:2px;background:${s.it.def.color};display:inline-block;"></i>${escFn(s.it.def.name)} <b style="color:${c};">${p.pctCum >= 0 ? "+" : ""}${p.pctCum.toFixed(1)}%</b></span>`;
        }).filter(Boolean).join(" ");
        hud.innerHTML = `<b style="color:var(--ink-1);margin-right:6px;">${dStr}</b> ${snap}`;
      }
    };
    canvas.onmouseleave = () => { lastIdx = -1; draw(-1); };
  }

  // =========================================================================
  // 5. TAB 01 3-TRACK EMOTION PULSE CHART: Zero-DOM 2x DPR Canvas Engine
  // =========================================================================
  function renderPulseCanvas(svgBox, opts) {
    if (!svgBox || !opts?.pts?.length) return false;
    const { pts, curI, tipEl, selectedYmd, emoStageMeta, updateReadout, positionTip, onClickDate, showZt = true, showDt = true, showBlow = true } = opts;

    svgBox.querySelectorAll(".lm-skel, svg").forEach((n) => n.remove());
    let canvas = svgBox.querySelector("canvas.lm-pulse-cv");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "lm-pulse-cv";
      canvas.style.cssText = "width:100%;height:300px;display:block;cursor:crosshair;";
      if (tipEl && tipEl.parentNode === svgBox) svgBox.insertBefore(canvas, tipEl);
      else svgBox.appendChild(canvas);
    }

    const n = pts.length;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(420, svgBox.clientWidth || 1000);
    const H = 300;
    const PL = 46, PR = 18, plotW = W - PL - PR;
    const T1_TOP = 18, T1_BOT = 104, T1_H = T1_BOT - T1_TOP;
    const T2_TOP = 122, T2_MID = 166, T2_BOT = 208;
    const T3_TOP = 226, T3_BOT = 276, T3_H = T3_BOT - T3_TOP;
    const maxZt = Math.max(45, ...pts.map((p) => p.zt)) * 1.1;
    const maxDt = Math.max(20, ...pts.map((p) => p.dt)) * 1.15;
    const maxBlow = Math.max(55, ...pts.map((p) => p.blow)) * 1.1;
    const xOf = (i) => PL + (plotW / Math.max(1, n)) * (i + 0.5);
    const bw = Math.max(3, Math.min(18, (plotW / Math.max(1, n)) * 0.62));

    const draw = (hoverIdx = -1) => {
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const isDark = document.documentElement.classList.contains("dark");
      const gridCol = isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.06)";
      const axisCol = isDark ? "#9CA3AF" : "#6B7280";
      const cRed = isDark ? "#E55358" : "#D9383E";
      const cGreen = isDark ? "#1EB980" : "#0E9F6E";
      const cGold = isDark ? "#E5A93C" : "#C97A16";

      // Track labels & grid dividers
      ctx.font = "700 9.5px Inter, sans-serif"; ctx.fillStyle = axisCol; ctx.textAlign = "left";
      ctx.fillText("轨1 · 情绪周期温度 (0°–100°)", PL, 12);
      ctx.fillText("轨2 · 涨停(红上) × 跌停(绿下) 多空镜像柱", PL, T2_TOP - 5);
      ctx.fillText("轨3 · 炸板风险率 (%)", PL, T3_TOP - 5);

      ctx.strokeStyle = gridCol; ctx.lineWidth = 1;
      for (const y of [T1_TOP, (T1_TOP + T1_BOT) / 2, T1_BOT, T2_MID, T3_TOP, T3_BOT]) {
        ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(W - PR, y); ctx.stroke();
      }
      ctx.textAlign = "right"; ctx.font = "600 9px 'JetBrains Mono', monospace";
      ctx.fillText("100°", PL - 6, T1_TOP + 6);
      ctx.fillText("50°", PL - 6, (T1_TOP + T1_BOT) / 2 + 3);
      ctx.fillText("0°", PL - 6, T1_BOT);
      ctx.fillText("0", PL - 6, T2_MID + 3);
      ctx.fillText(`${Math.round(maxBlow)}%`, PL - 6, T3_TOP + 6);

      // Selected day vertical highlight
      if (curI >= 0 && curI < n) {
        const sx = xOf(curI);
        ctx.fillStyle = "rgba(225, 29, 72, 0.08)";
        ctx.fillRect(sx - bw * 0.7, T1_TOP, bw * 1.4, T3_BOT - T1_TOP);
      }

      // Track 1: Smooth Emotion Wave Area + Line
      const emoCoords = pts.map((p, i) => [xOf(i), T1_BOT - (Math.max(0, Math.min(100, p.emo)) / 100) * T1_H]);
      const g1 = ctx.createLinearGradient(0, T1_TOP, 0, T1_BOT);
      g1.addColorStop(0, "rgba(217, 56, 62, 0.22)"); g1.addColorStop(1, "rgba(43, 108, 176, 0.02)");
      ctx.beginPath();
      ctx.moveTo(emoCoords[0][0], T1_BOT);
      emoCoords.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.lineTo(emoCoords[n - 1][0], T1_BOT);
      ctx.closePath();
      ctx.fillStyle = g1; ctx.fill();

      ctx.beginPath();
      emoCoords.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = cRed; ctx.lineWidth = 2.2; ctx.stroke();

      // Track 2: Mirror ZT/DT Bars
      pts.forEach((p, i) => {
        const x = xOf(i);
        if (showZt && p.zt > 0) {
          const h = (p.zt / maxZt) * (T2_MID - T2_TOP - 2);
          ctx.fillStyle = p.ymd === selectedYmd ? cRed : "rgba(217, 56, 62, 0.72)";
          ctx.fillRect(x - bw / 2, T2_MID - h, bw, Math.max(1.5, h));
        }
        if (showDt && p.dt > 0) {
          const h = (p.dt / maxDt) * (T2_BOT - T2_MID - 2);
          ctx.fillStyle = p.ymd === selectedYmd ? cGreen : "rgba(14, 159, 110, 0.75)";
          ctx.fillRect(x - bw / 2, T2_MID, bw, Math.max(1.5, h));
        }
      });

      // Track 3: Blow Rate Line + Area + 40% Danger Line
      if (showBlow) {
        const y40 = T3_BOT - (Math.min(maxBlow, 40) / maxBlow) * T3_H;
        ctx.save();
        ctx.strokeStyle = cRed; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(PL, y40); ctx.lineTo(W - PR, y40); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = cRed; ctx.globalAlpha = 0.85; ctx.font = "700 8.5px 'JetBrains Mono', monospace"; ctx.textAlign = "right";
        ctx.fillText("40%警戒", W - PR - 2, y40 - 3);
        ctx.restore();

        const bCoords = pts.map((p, i) => [xOf(i), T3_BOT - (Math.min(maxBlow, p.blow) / maxBlow) * T3_H]);
        const g3 = ctx.createLinearGradient(0, T3_TOP, 0, T3_BOT);
        g3.addColorStop(0, "rgba(217, 56, 62, 0.18)");
        g3.addColorStop(0.5, "rgba(201, 122, 22, 0.10)");
        g3.addColorStop(1, "rgba(201, 122, 22, 0.01)");
        ctx.beginPath();
        ctx.moveTo(bCoords[0][0], T3_BOT);
        bCoords.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(bCoords[n - 1][0], T3_BOT);
        ctx.closePath();
        ctx.fillStyle = g3; ctx.fill();

        ctx.beginPath();
        bCoords.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.strokeStyle = cGold; ctx.lineWidth = 1.95; ctx.stroke();
      }

      // Bottom Date Ticks
      const stride = Math.max(1, Math.floor(n / 8));
      ctx.textAlign = "center"; ctx.fillStyle = axisCol; ctx.font = "600 9px 'JetBrains Mono', monospace";
      pts.forEach((p, i) => {
        if (i % stride === 0 || i === n - 1) ctx.fillText(p.d, xOf(i), H - 6);
      });

      // Crosshair
      if (hoverIdx >= 0 && hoverIdx < n) {
        const cx = xOf(hoverIdx), p = pts[hoverIdx], st = emoStageMeta(p.emo);
        ctx.save();
        ctx.strokeStyle = isDark ? "rgba(226,232,240,0.55)" : "rgba(15,23,42,0.45)";
        ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, T1_TOP); ctx.lineTo(cx, T3_BOT); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(cx, emoCoords[hoverIdx][1], 4, 0, Math.PI * 2);
        ctx.fillStyle = st.col; ctx.strokeStyle = "#FFF"; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    };

    draw(-1);
    updateReadout?.(pts[curI] || pts[n - 1], curI > 0 ? pts[curI - 1] : null);

    let raf = 0, lastIdx = -1;
    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const idx = Math.max(0, Math.min(n - 1, Math.floor(((sx - PL) / Math.max(1, plotW)) * n)));
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(lastIdx); });
        const p = pts[idx], st = emoStageMeta(p.emo);
        updateReadout?.(p, idx > 0 ? pts[idx - 1] : null);
        if (tipEl) {
          tipEl.innerHTML = `
            <div class="gt-head"><span>${p.full}</span><span style="color:${st.col};font-weight:800;">${Math.round(p.emo)}° · ${st.label}</span></div>
            <div class="gt-row"><span>涨停 / 跌停</span><span><b style="color:#FF8D85;">${p.zt}家</b> / <b style="color:#6EE2C2;">${p.dt}家</b></span></div>
            <div class="gt-row"><span>炸板率</span><span><b style="color:#F2D08A;">${p.blow.toFixed(1)}%</b></span></div>
            <div class="gt-row"><span>最高板</span><span><b>${p.maxB}B · ${p.topName}</b></span></div>
          `;
          tipEl.style.display = "block";
        }
      }
      if (tipEl && positionTip) positionTip(tipEl, svgBox, e.clientX, e.clientY);
    };
    canvas.onmouseleave = () => {
      lastIdx = -1; draw(-1);
      if (tipEl) tipEl.style.display = "none";
      updateReadout?.(pts[curI] || pts[n - 1], curI > 0 ? pts[curI - 1] : null);
    };
    canvas.onclick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const idx = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - rect.left - PL) / Math.max(1, plotW)) * n)));
      if (pts[idx]?.ymd) onClickDate?.(pts[idx].ymd);
    };
    return true;
  }

  function resetPriceScale(chart, onAfter) {
    if (!chart) return;
    const apply = () => {
      try {
        const ps = chart.priceScale("right");
        ps.applyOptions({ autoScale: true });
        if (typeof ps.setAutoScale === "function") ps.setAutoScale(true);
      } catch {}
    };
    apply();
    requestAnimationFrame(() => {
      apply();
      if (typeof onAfter === "function") onAfter();
    });
  }

  function bindDblClickAutoScale(container, chart, onAfter) {
    if (!container || !chart || container._lmDblAutoBound) return;
    container._lmDblAutoBound = true;
    container.addEventListener("dblclick", (e) => {
      const rect = container.getBoundingClientRect();
      // Double-clicking near the right price axis (or anywhere on the chart pane) snaps autoScale back on!
      if (e.clientX >= rect.right - 92) {
        resetPriceScale(chart, onAfter);
      }
    });
  }

  // =========================================================================
  // 6. SHARED POSITION COST-BASIS LINE & P&L POPOVER (06 缠论 / 07 择时 / 08 美股)
  // =========================================================================
  const COST_STORE_KEY = "longmai_cost_basis_v26";
  function _readCostMap() {
    try { return JSON.parse(localStorage.getItem(COST_STORE_KEY) || "{}") || {}; } catch { return {}; }
  }
  function _writeCostMap(m) {
    try { localStorage.setItem(COST_STORE_KEY, JSON.stringify(m)); } catch {}
  }
  function _costKey(market, code) {
    return `${String(market || "CN").toUpperCase()}:${String(code || "").trim().toUpperCase()}`;
  }
  const CostStore = {
    get(market, code) {
      const rec = _readCostMap()[_costKey(market, code)];
      return (rec && Number.isFinite(+rec.price) && +rec.price > 0) ? { price: +rec.price, shares: +rec.shares || 0 } : null;
    },
    set(market, code, price, shares = 0) {
      const m = _readCostMap();
      const k = _costKey(market, code);
      if (!Number.isFinite(+price) || +price <= 0) delete m[k];
      else m[k] = { price: +price, shares: Math.max(0, +shares || 0), ts: Date.now() };
      _writeCostMap(m);
    },
    clear(market, code) {
      const m = _readCostMap();
      delete m[_costKey(market, code)];
      _writeCostMap(m);
    },
    calcPnl(costObj, curPx) {
      if (!costObj || !costObj.price || !Number.isFinite(+curPx) || +curPx <= 0) return null;
      const diff = +curPx - costObj.price;
      const pct = (diff / costObj.price) * 100;
      const amt = costObj.shares > 0 ? diff * costObj.shares : null;
      return { diff, pct, amt };
    },
    applyPriceLine(series, lwc, curPx, costObj, currency = "¥", greenUp = false) {
      if (!series || !lwc || !costObj || !costObj.price) return null;
      const pnl = CostStore.calcPnl(costObj, curPx);
      const isProfit = pnl ? pnl.pct >= 0 : true;
      const col = pnl ? (isProfit ? (greenUp ? "#10B981" : "#F23645") : (greenUp ? "#F23645" : "#089981")) : "#F59E0B";
      const pctTxt = pnl ? ` ${pnl.pct >= 0 ? "+" : ""}${pnl.pct.toFixed(2)}%` : "";
      const pxTxt = costObj.price >= 1000 ? costObj.price.toFixed(1) : costObj.price.toFixed(2);
      return series.createPriceLine({
        price: costObj.price,
        color: col,
        lineWidth: 1.5,
        lineStyle: lwc.LineStyle.LargeDashed,
        axisLabelVisible: true,
        title: `持仓成本 ${currency}${pxTxt}${pctTxt}`
      });
    },
    formatBadge(costObj, curPx, currency = "¥", greenUp = false) {
      if (!costObj || !costObj.price) return "";
      const pnl = CostStore.calcPnl(costObj, curPx);
      const pxTxt = costObj.price >= 1000 ? costObj.price.toFixed(1) : costObj.price.toFixed(2);
      if (!pnl) return `<span class="lm-cost-pill">成本 ${currency}${pxTxt}</span>`;
      const isProfit = pnl.pct >= 0;
      const col = isProfit ? (greenUp ? "#10B981" : "#F23645") : (greenUp ? "#F23645" : "#10B981");
      const amtTxt = pnl.amt != null ? ` (${pnl.amt >= 0 ? "+" : ""}${currency}${Math.abs(pnl.amt) >= 10000 ? (pnl.amt / 10000).toFixed(2) + "万" : pnl.amt.toFixed(0)})` : "";
      return `<span class="lm-cost-pill" style="border-color:${col}66;color:${col};">成本 ${currency}${pxTxt} · ${pnl.pct >= 0 ? "+" : ""}${pnl.pct.toFixed(2)}%${amtTxt}</span>`;
    },
    openPopover(anchorEl, { market = "CN", code = "", name = "", curPx = 0, currency = "¥", greenUp = false, onChange } = {}) {
      let pop = document.getElementById("lmCostPop");
      if (!pop) {
        pop = document.createElement("div");
        pop.id = "lmCostPop";
        pop.className = "lm-cost-pop";
        document.body.appendChild(pop);
        document.addEventListener("click", (e) => {
          if (pop.classList.contains("open") && !e.target.closest("#lmCostPop") && !e.target.closest("[data-cost-trigger]")) {
            pop.classList.remove("open");
          }
        });
      }
      const existing = CostStore.get(market, code);
      const esc = (s) => String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
      pop.innerHTML = `
        <div class="lm-cp-head">
          <span>💰 持仓成本线 · ${esc(name || code)}</span>
          <button type="button" id="lmCpClose">✕</button>
        </div>
        <div class="lm-cp-row">
          <label>持仓成本 (${currency})</label>
          <input type="number" step="any" id="lmCpPrice" value="${existing?.price || ""}" placeholder="${curPx > 0 ? curPx.toFixed(2) : "输入均价"}" />
        </div>
        <div class="lm-cp-row">
          <label>持仓股数 (选填)</label>
          <input type="number" step="1" id="lmCpShares" value="${existing?.shares || ""}" placeholder="算实时浮盈亏金额" />
        </div>
        <div class="lm-cp-preview" id="lmCpPreview"></div>
        <div class="lm-cp-acts">
          <button type="button" class="lm-cp-save" id="lmCpSave">画到图上</button>
          <button type="button" class="lm-cp-del" id="lmCpDel">清除成本线</button>
        </div>
      `;
      const pInp = pop.querySelector("#lmCpPrice");
      const sInp = pop.querySelector("#lmCpShares");
      const pre = pop.querySelector("#lmCpPreview");
      const updPreview = () => {
        const p = parseFloat(pInp.value), sh = parseFloat(sInp.value) || 0;
        const pnl = (p > 0 && curPx > 0) ? CostStore.calcPnl({ price: p, shares: sh }, curPx) : null;
        if (!pnl) { pre.textContent = curPx > 0 ? `现价 ${currency}${curPx.toFixed(2)} · 输入成本后自动显示盈亏与成本虚线` : "输入成本价后保存即可"; return; }
        const col = pnl.pct >= 0 ? (greenUp ? "#10B981" : "#F23645") : (greenUp ? "#F23645" : "#10B981");
        pre.innerHTML = `现价 <b>${currency}${curPx.toFixed(2)}</b> · 预计盈亏 <b style="color:${col};">${pnl.pct >= 0 ? "+" : ""}${pnl.pct.toFixed(2)}%${pnl.amt != null ? ` (${pnl.amt >= 0 ? "+" : ""}${currency}${pnl.amt.toFixed(0)})` : ""}</b>`;
      };
      updPreview();
      pInp.oninput = updPreview;
      sInp.oninput = updPreview;
      pop.querySelector("#lmCpClose").onclick = () => pop.classList.remove("open");
      pop.querySelector("#lmCpSave").onclick = () => {
        const p = parseFloat(pInp.value), sh = parseFloat(sInp.value) || 0;
        if (p > 0) CostStore.set(market, code, p, sh);
        else CostStore.clear(market, code);
        pop.classList.remove("open");
        onChange?.();
      };
      pop.querySelector("#lmCpDel").onclick = () => {
        CostStore.clear(market, code);
        pop.classList.remove("open");
        onChange?.();
      };
      pInp.onkeydown = (e) => { if (e.key === "Enter") pop.querySelector("#lmCpSave").click(); };
      sInp.onkeydown = (e) => { if (e.key === "Enter") pop.querySelector("#lmCpSave").click(); };

      pop.classList.add("open");
      const r = anchorEl?.getBoundingClientRect();
      if (r) {
        const left = Math.max(10, Math.min(window.innerWidth - 285, r.left - 80));
        const top = Math.min(window.innerHeight - 230, r.bottom + 6);
        pop.style.left = `${left}px`;
        pop.style.top = `${top}px`;
      }
      setTimeout(() => pInp.focus(), 30);
    }
  };

  window.LongMaiTVCore = {
    toTvTime,
    normalizeBars,
    roundRect,
    themePalette,
    linkTimeScales,
    resetPriceScale,
    bindDblClickAutoScale,
    CostStore,
    renderHero,
    renderStockKline,
    paintMiniCard,
    paintMergedChart,
    renderPulseCanvas
  };
})();
