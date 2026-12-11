// Apply the default before the first market or chart render. Respect saved choices.
(() => {
  let night = true;
  try { night = localStorage.getItem("longmai_theme") !== "light"; } catch {}
  const root = document.documentElement;
  root.classList.toggle("dark", night);
  root.dataset.lmTheme = night ? "dark" : "light";
})();

// Shared classification for the cycle dashboard and the daily plan.
window.LongMaiCycle = (() => {
  const finite = Number.isFinite;
  const shortDate = date => date.slice(4, 6) + "/" + date.slice(6);
  const fullDate = date => date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6);
  const signed = (n, digits = 1) => (n > 0 ? "+" : "") + n.toFixed(digits);
  const format = (n, unit = "", digits = 0) => finite(n) ? n.toFixed(digits) + unit : "—";

  function classify(day, previous, sse, growth) {
    if (!day || ![day.emoScore, day.ztTotal, day.dtTotal, day.blowRate].every(finite)) {
      return { label: "阶段待确认", reason: "当日证据暂未齐备", tone: "neutral" };
    }
    if (day.ztTotal >= 150 && day.dtTotal <= 5 && growth?.pct >= 2) {
      return { label: "普涨高潮", reason: `涨停 ${day.ztTotal} 家，跌停 ${day.dtTotal} 家，创业板 ${signed(growth.pct)}%。`, tone: "hot" };
    }
    if (day.blowRate >= 48) {
      return { label: "高炸板分歧", reason: `炸板率 ${day.blowRate}% ，已达到 48% 分歧阈值。`, tone: "split" };
    }
    if (day.dtTotal >= 25 || day.emoScore <= 28 || sse?.pct <= -1.5) {
      const parts = [];
      if (day.dtTotal >= 25) parts.push(`跌停 ${day.dtTotal} 家`);
      if (day.emoScore <= 28) parts.push(`温度 ${day.emoScore}°`);
      if (sse?.pct <= -1.5) parts.push(`上证 ${signed(sse.pct)}%`);
      return { label: "退潮冰点", reason: parts.join("，") + "。", tone: "cold" };
    }
    if (day.dtTotal <= 12 && previous?.dtTotal >= 25) {
      return { label: "冰点修复", reason: `跌停由前一交易日 ${previous.dtTotal} 家收敛至 ${day.dtTotal} 家。`, tone: "recover" };
    }
    if (day.emoScore >= 62 && day.dtTotal <= 8) {
      return { label: "主升共振", reason: `温度 ${day.emoScore}°，跌停仅 ${day.dtTotal} 家。`, tone: "hot" };
    }
    if (![sse?.pct, growth?.pct, previous?.dtTotal].every(finite)) {
      return { label: "阶段待确认", reason: "等待指数或前一交易日数据核对。", tone: "neutral" };
    }
    return { label: "震荡轮动", reason: `涨停 ${day.ztTotal} 家，跌停 ${day.dtTotal} 家，炸板率 ${day.blowRate}%。`, tone: "neutral" };
  }

  function weekStart(date) {
    const day = new Date(fullDate(date) + "T00:00:00Z");
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
    return day.toISOString().slice(0, 10).replaceAll("-", "");
  }

  function mount(root, actions) {
    const get = id => root.querySelector("#" + id);
    const chart = get("briefChart");
    const svg = chart.querySelector("svg");
    const caption = get("cycleReadout");
    const tape = get("cycleTrack");
    const evidence = get("cycleEvidence");
    const review = get("cycleReview");
    const ladder = get("cycleLadder");
    const focus = get("cycleCross");
    const mark = get("cycleMark");
    let rows = [], view = "20", metric = "breadth", anchor = "", inspected = "";
    let currentData, chartWidth = 400, pointerId = null, beforeHover = null;
    const halo = document.createElementNS(svg.namespaceURI, "circle");
    halo.setAttribute("r","8");
    halo.setAttribute("fill","var(--lm-accent)");
    halo.setAttribute("opacity",".16");
    mark.before(halo);
    const padLeft = 34, padRight = 13, top = 12, bottom = 143;
    const x = (index, size = rows.length) => size < 2 ? chartWidth - padRight : padLeft + index * (chartWidth - padLeft - padRight) / (size - 1);
    const y = value => bottom - Math.max(0, Math.min(100, value)) / 100 * (bottom - top);

    function render(next) {
      if (anchor !== next.date) { inspected = next.date; beforeHover = null; }
      anchor = next.date;
      currentData = next;
      const dates = next.dates.filter(date => date <= anchor);
      const visible = view === "week" && anchor ? dates.filter(date => date >= weekStart(anchor)) : dates.slice(-Number(view));
      rows = visible.map(date => ({ date, ...next.read(date) }));
      if (!rows.some(row => row.date === inspected)) inspected = rows.at(-1)?.date || "";
      draw();
    }

    function draw() {
      if (!currentData) return;
      chartWidth = Math.max(240, Math.round(chart.clientWidth || 400));
      svg.setAttribute("viewBox", `0 0 ${chartWidth} 166`);
      const grid = [0, 25, 50, 75, 100].map(value =>
        `<path class="cycle-gridline" d="M${padLeft} ${y(value)}H${chartWidth - padRight}"/><text x="2" y="${y(value) + 4}">${value}°</text>`
      ).join("");
      let previousValid = false;
      let path = "";
      for (const [i, row] of rows.entries()) {
        const valid = finite(row.emoScore);
        if (valid) path += `${previousValid ? "L" : "M"}${x(i)} ${y(row.emoScore)} `;
        previousValid = valid;
      }
      const turning = rows.flatMap((row, i) => {
        const before = rows[i - 1], after = rows[i + 1];
        if (![before?.emoScore, row.emoScore, after?.emoScore].every(finite)) return [];
        if (Math.min(Math.abs(row.emoScore - before.emoScore), Math.abs(row.emoScore - after.emoScore)) < 12) return [];
        if ((row.emoScore - before.emoScore) * (after.emoScore - row.emoScore) >= 0) return [];
        return [`<circle class="cycle-turn" cx="${x(i)}" cy="${y(row.emoScore)}" r="2.5"/>`];
      });
      // Start a separate fill at each break so a missing session stays visibly missing.
      let fill = "", startX = null, lastX;
      rows.forEach((row,i) => {
        if (!finite(row.emoScore)) return;
        const here=x(i);
        fill += (startX === null ? "M"+here+" "+bottom+"L" : "L")+here+" "+y(row.emoScore);
        startX ??= here;
        lastX=here;
        if (!finite(rows[i+1]?.emoScore)) { fill += "L"+lastX+" "+bottom+"Z"; startX=null; }
      });
      svg.querySelector("g").innerHTML = grid + '<defs><linearGradient id="cycleShade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--lm-accent)" stop-opacity=".2"/><stop offset="1" stop-color="var(--lm-accent)" stop-opacity=".01"/></linearGradient></defs><path fill="url(#cycleShade)" d="'+fill+'"/>' + `<path class="cycle-line" d="${path}"/>` + turning.join("") +
        (rows.length ? `<text x="${padLeft}" y="162">${shortDate(rows[0].date)}</text>` : "") +
        (rows.length > 1 ? `<text text-anchor="end" x="${chartWidth - padRight}" y="162">${shortDate(rows.at(-1).date)}</text>` : "");
      chart.setAttribute("aria-valuemax", String(Math.max(0, rows.length - 1)));
      // Add two interior date ticks only if they fit without overlapping.
      if (rows.length > 5 && chartWidth >= 315) {
        const ticks = chartWidth >= 560 ? 4 : 3;
        for(let k=1; k<ticks; k++) {
          const i = Math.round(k * (rows.length-1)/ticks);
          const label = document.createElementNS(svg.namespaceURI,"text");
          label.setAttribute("x", x(i));label.setAttribute("y","162");
          label.setAttribute("text-anchor","middle");
          label.textContent=shortDate(rows[i].date);
          svg.querySelector("g").append(label);
        }
      }
      chart.tabIndex = rows.length ? 0 : -1;
      select(Math.max(0, rows.findIndex(row => row.date === inspected)));
    }

    function select(index) {
      const row = rows[index];
      if (row) inspected = row.date;
      const stage = row?.stage || classify();
      root.dataset.day = row?.date || "";
      root.dataset.anchor = anchor;
      root.dataset.preview = row && row.date !== anchor ? "true" : "false";
      get("cycleStage").textContent = stage.label;
      root.dataset.cycleTone = stage.tone;
      get("cycleReason").textContent = stage.reason;
      get("cycleStage").title = stage.reason;
      get("cycleStage").setAttribute("aria-describedby","cycleReason");
      get("briefScore").textContent = format(row?.emoScore, "°");
      get("briefDate").textContent = row ? fullDate(row.date) + " · " + row.source : "正在读取复盘数据";
      get("cycleChartTitle").textContent = view === "week" ? "本周逐日" : `近 ${rows.length || view} 个交易日`;
      caption.textContent = row ? shortDate(row.date) + (row.date === anchor ? "" : " · 读数预览") : "等待可用交易日";
      for (const [id, key, unit, digits] of [
        ["briefUp", "ztTotal", " 家", 0], ["briefDown", "dtTotal", " 家", 0],
        ["briefBlow", "blowRate", "%", 1], ["briefHeight", "maxB", " 板", 0], ["briefTurn", "turnover", " 万亿", 2]
      ]) get(id).textContent = format(row?.[key], unit, digits);
      const prior = currentData.read(row?.date)?.previous;
      get("briefChange").textContent = finite(row?.emoScore) && finite(prior?.emoScore) ? `较前日 ${signed(row.emoScore - prior.emoScore, 0)}°` : "";
      const leader = get("cycleLeader");
      leader.textContent = row?.topName && row.topName !== "-" ? row.topName : "—";
      review.disabled = !row || row.date === anchor;
      ladder.disabled = !row;
      focus.setAttribute("visibility", row ? "visible" : "hidden");
      focus.setAttribute("d", `M${x(index)} ${top}V${bottom}`);
      mark.setAttribute("visibility", finite(row?.emoScore) ? "visible" : "hidden");
      mark.setAttribute("cx", String(x(index)));
      mark.setAttribute("cy", String(y(row?.emoScore || 0)));
      for(const attr of ["cx","cy","visibility"]) halo.setAttribute(attr,mark.getAttribute(attr));
      chart.setAttribute("aria-valuenow", String(index));
      chart.setAttribute("aria-valuetext", row ? `${fullDate(row.date)}，${stage.label}，${format(row.emoScore, "度")}` : "等待数据");
      if (tape.dataset.key !== [view, metric, chartWidth, ...rows.map(r => [r.date, r.ztTotal, r.dtTotal, r.blowRate, r.turnover].join(":"))].join("/")) drawTape();
      tape.querySelector(".cycle-track-focus")?.setAttribute("x1", String(x(index)));
      tape.querySelector(".cycle-track-focus")?.setAttribute("x2", String(x(index)));
    }

    function drawTape() {
      tape.dataset.key = [view, metric, chartWidth, ...rows.map(r => [r.date, r.ztTotal, r.dtTotal, r.blowRate, r.turnover].join(":"))].join("/");
      const breadth = metric === "breadth", turnover = metric === "turnover";
      const values = rows.flatMap(row => breadth ? [row.ztTotal, row.dtTotal] : [turnover ? row.turnover : row.blowRate]).filter(finite);
      const ceiling = metric === "blow" ? 100 : Math.max(turnover ? 1 : 10, ...values);
      const baseline = breadth ? 27 : 49;
      const width = Math.max(2, Math.min(16, (chartWidth - padLeft - padRight) / Math.max(rows.length, 1) * .55));
      const height = value => value / ceiling * (breadth ? 22 : 40);
      const bar = (value, i, negative, cls) => !finite(value) || value <= 0 ? "" :
        `<rect class="${cls}" x="${x(i) - width / 2}" y="${negative ? baseline : baseline - height(value)}" width="${width}" height="${height(value)}" rx="1"/>`;
      tape.setAttribute("viewBox", `0 0 ${chartWidth} 53`);
      tape.innerHTML = `<path class="cycle-gridline" d="M${padLeft} ${baseline}H${chartWidth - padRight}"/><text x="2" y="13">${turnover ? ceiling.toFixed(1) : ceiling}${turnover ? "" : metric === "blow" ? "%" : ""}</text>` +
        rows.map((r, i) => breadth ? bar(r.ztTotal, i, false, "cycle-up") + bar(r.dtTotal, i, true, "cycle-down") : bar(turnover ? r.turnover : r.blowRate, i, false, "cycle-context")).join("") +
        `<line class="cycle-track-focus cycle-focus" x1="0" x2="0" y1="2" y2="51"/>`;
      evidence.textContent = breadth ? "涨停在上 · 跌停在下（家）" : turnover ? "沪深成交额（万亿）" : "炸板率（%）";
    }

    function selectPointer(event) {
      if (!rows.length) return;
      const rect = chart.getBoundingClientRect();
      const pos = (event.clientX - rect.left) / rect.width * chartWidth;
      select(Math.max(0, Math.min(rows.length - 1, Math.round((pos - padLeft) / (chartWidth - padLeft - padRight) * (rows.length - 1)))));
    }
    let pinned = false;
    chart.addEventListener("pointerdown", event => {
      pinned = true;
      beforeHover = null;
      if (event.button !== 0) return;
      pointerId = event.pointerId;
      chart.setPointerCapture(pointerId);
      selectPointer(event);
    });
    chart.addEventListener("pointermove", event => { if (event.pointerId === pointerId) selectPointer(event); });
    chart.addEventListener("pointermove", event => {
      if (event.pointerType === "mouse" && !event.buttons && pointerId === null && !pinned) {
        beforeHover ??= inspected;
        selectPointer(event);
      }
    });
    chart.addEventListener("pointerleave", () => {
      pinned = false;
      if (beforeHover === null) return;
      const i = rows.findIndex(row => row.date === beforeHover);
      beforeHover = null;
      if (i >= 0) select(i);
    });
    chart.addEventListener("lostpointercapture", () => { pointerId = null; });
    chart.addEventListener("keydown", event => {
      beforeHover = null;
      const index = rows.findIndex(row => row.date === inspected);
      const next = ({ ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: rows.length - 1 })[event.key];
      if (!finite(next) || !rows.length) return;
      event.preventDefault();
      select(Math.max(0, Math.min(rows.length - 1, next)));
    });
    root.addEventListener("click", event => {
      const button = event.target.closest("[data-cycle-view],[data-cycle-metric]");
      if (!button) return;
      if (button.dataset.cycleView) {
        view = button.dataset.cycleView;
        root.querySelectorAll("[data-cycle-view]").forEach(el => el.setAttribute("aria-pressed", String(el === button)));
      } else {
        metric = button.dataset.cycleMetric;
        root.querySelectorAll("[data-cycle-metric]").forEach(el => el.setAttribute("aria-pressed", String(el === button)));
      }
      if (currentData) render(currentData);
    });
    review.addEventListener("click", () => actions.review(inspected));
    ladder.addEventListener("click", () => actions.review(inspected, true));
    new ResizeObserver(draw).observe(chart);
    return { render, preview(date) { const i = rows.findIndex(row => row.date === date); if (i >= 0) select(i); } };
  }
  return { mount, classify, fullDate };
})();
