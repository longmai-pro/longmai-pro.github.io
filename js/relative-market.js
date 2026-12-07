(() => {
  const root = document.getElementById("relativeMarket");
  const lm = window.LM;
  if (!root || !lm) return;

  const board = root.querySelector("#relativeBoard");
  const compare = root.querySelector("#relativeCompare");
  const legend = root.querySelector("#relativeLegend");
  const status = root.querySelector("#relativeStatus");
  const plot = root.querySelector("#relativePlot");
  const leaders = root.querySelector("#relativeLeaders");
  const cache = new Map();
  const color = ["var(--ui-accent)", "var(--ink-3)", "var(--gold)"];
  let directory = [], date = "", loadingDirectory, revision = 0, activeChart, activeData;
  let selectedManually = false;
  const normalize = value => String(value || "").replace(/\s+/g, "").toLowerCase();
  const displayDate = window.LongMaiCycle.fullDate;
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[ch]);

  async function getDirectory(force = false) {
    if (loadingDirectory) return loadingDirectory;
    if (directory.length && !force) return directory;
    loadingDirectory = (async () => {
      const request = await fetch("./data/industry-indices.json?v=400");
      if (!request.ok) throw new Error("Industry directory unavailable");
      const data = await request.json();
      directory = Object.entries(data.indices || {}).filter(([id, name]) => /^881\d{3}$/.test(id) && name)
        .map(([id, name]) => ({ id, name }));
      return directory;
    })().finally(() => { loadingDirectory = null; });
    return loadingDirectory;
  }

  function topCandidates(day) {
    const pool = lm.ST.dayCache.get(day)?.zt?.pool || [];
    const counts = new Map();
    for (const item of pool) counts.set(item.hybk, 1 + (counts.get(item.hybk) || 0));
    return [...counts].sort((a,b) => b[1] - a[1]).map(([name]) => directory.find(item => normalize(item.name) === normalize(name))).filter(Boolean);
  }

  function setOptions(list, preferred) {
    const old = board.value, secondary = compare.value;
    const opts = list.map(item => new Option(item.name, item.id));
    board.replaceChildren(new Option("选择板块", ""), ...opts);
    compare.replaceChildren(new Option("无", ""), ...opts.map(o => o.cloneNode(true)));
    board.value = (selectedManually ? old : preferred) || old || list.find(item => item.name === "半导体")?.id || "";
    if (secondary && secondary !== board.value && list.some(item => item.id === secondary)) compare.value = secondary;
  }

  const boardRequests = new Map();
  function readFile(id, file) {
    const callback = `quotebridge_v4_line_bk_${id}_01_${file}`;
    if (boardRequests.has(callback)) return boardRequests.get(callback);
    const request = new Promise(resolve => {
      const script = document.createElement("script");
      const finish = value => {
        clearTimeout(timer);
        delete window[callback];
        script.remove();
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), 5500);
      window[callback] = finish;
      script.onerror = () => finish(null);
      script.referrerPolicy = "no-referrer";
      script.src = `https://d.10jqka.com.cn/v4/line/bk_${id}/01/${file}.js`;
      document.head.append(script);
    }).finally(() => boardRequests.delete(callback));
    boardRequests.set(callback, request);
    return request;
  }

  async function readBoard(id, asOf, force) {
    const key = id + "/" + asOf;
    if (!force && cache.has(key)) return cache.get(key);
    const year = asOf.slice(0,4);
    const [last, stamp] = await Promise.all([readFile(id, "last"), asOf >= lm.ST.latestYmd ? readFile(id, "today") : null]);
    const parse = payload => String(payload?.data || "").split(";").map(line => {
      const [ymd, , , , close] = line.split(",");
      return { ymd, c: Number(close) };
    }).filter(row => /^\d{8}$/.test(row.ymd) && row.c > 0 && row.ymd <= asOf);
    let rows = parse(last);
    const today = stamp?.["bk_" + id];
    const current = { ymd: String(today?.["1"] || ""), c: Number(today?.["11"]) };
    if (/^\d{8}$/.test(current.ymd) && current.ymd <= asOf && current.c > 0 && current.ymd >= (rows.at(-1)?.ymd || "")) {
      if (rows.at(-1)?.ymd === current.ymd) rows.pop();
      rows.push(current);
    }
    if (rows.length < 20) {
      const history = await readFile(id, year);
      rows = [...new Map([...parse(history), ...rows].map(row => [row.ymd, row])).values()].sort((a,b) => a.ymd.localeCompare(b.ymd));
    }
    if (rows.length) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value);
      cache.set(key, rows);
    }
    return rows;
  }

  function showLeaders(selected, day) {
    leaders.replaceChildren();
    const matches = (lm.ST.dayCache.get(day)?.zt?.pool || []).filter(item => normalize(item.hybk) === normalize(selected?.name)).slice(0, 4);
    if (!matches.length) return;
    const label = document.createElement("small");
    label.textContent = "当日板块涨停代表";
    leaders.append(label);
    for (const stock of matches) {
      if (!/^\d{6}$/.test(stock.c)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.openCode = stock.c;
      button.textContent = stock.n;
      leaders.append(button);
    }
  }

  function drawSelection(index) {
    if (!activeChart) return;
    const { dates, series, x, y } = activeChart;
    const focus = plot.querySelector(".cycle-focus");
    focus.setAttribute("d", `M${x(index)} 9V130`);
    const parts = [`<b>${displayDate(dates[index])}</b>`];
    series.forEach((item, i) => {
      const value = item.values[index];
      parts.push(`<span><i style="--series:${color[i]}"></i>${esc(item.name)} <b>${Number.isFinite(value) ? (value > 0 ? "+" : "") + value.toFixed(2) + "%" : "—"}</b></span>`);
      const point = plot.querySelector(`[data-relative-dot="${i}"]`);
      point.setAttribute("visibility", Number.isFinite(value) ? "visible" : "hidden");
      point.setAttribute("cx", String(x(index)));
      point.setAttribute("cy", String(y(value || 0)));
    });
    legend.innerHTML = parts.join("");
    plot.setAttribute("aria-valuenow", String(index));
    plot.setAttribute("aria-valuetext", legend.textContent);
    activeChart.index = index;
  }

  function draw(data, asOf, selected) {
    const base = lm.ST.sseBars.filter(row => row.ymd <= asOf && row.c > 0);
    const series = [{ name: selected.name, prices: data[0] }, { name: "上证指数", prices: base }];
    if (data[1]?.length) series.push({ name: directory.find(item => item.id === compare.value)?.name || "对照板块", prices: data[1] });
    const prices = series.map(item => new Map(item.prices.map(row => [row.ymd, row.c])));
    const sessions = base.slice(-20).map(row => row.ymd);
    const start = sessions.findIndex(day => prices.every(map => map.has(day)));
    const dates = start < 0 ? [] : sessions.slice(start);
    if (dates.length < 2 || (prices[0].size < 2)) {
      status.textContent = "这一天的板块和基准历史暂不足，无法作同起点比较。";
      return;
    }
    series.forEach((item, i) => {
      const first = prices[i].get(dates[0]);
      item.values = dates.map(day => prices[i].has(day) ? (prices[i].get(day) / first - 1) * 100 : null);
    });
    const values = series.flatMap(item => item.values).filter(Number.isFinite);
    const hi = Math.max(1, ...values), lo = Math.min(-1, ...values);
    const width = Math.max(260, plot.clientWidth);
    const x = i => 43 + i / (dates.length - 1) * (width - 57);
    const y = value => 126 - (value - lo) / (hi - lo) * 112;
    const grid = [hi, 0, lo].map(value =>
      `<path class="cycle-gridline" d="M43 ${y(value)}H${width - 14}"/><text x="1" y="${y(value) + 4}">${value.toFixed(1)}%</text>`
    ).join("");
    const strokes = series.map((item, i) => {
      let prev = false, path = "";
      for (const [j, value] of item.values.entries()) {
        if (Number.isFinite(value)) path += `${prev ? "L" : "M"}${x(j)} ${y(value)} `;
        prev = Number.isFinite(value);
      }
      return `<path class="relative-series ${i === 1 ? "benchmark" : ""}" stroke="${color[i]}" d="${path}"/>`;
    }).join("");
    plot.innerHTML = `<svg viewBox="0 0 ${width} 154" aria-hidden="true">${grid}${strokes}<path class="cycle-focus"/>${series.map((_,i) => `<circle data-relative-dot="${i}" class="relative-point" fill="${color[i]}" r="3"/>`).join("")}<text x="43" y="148">${dates[0].slice(4,6)}/${dates[0].slice(6)}</text><text x="${width - 14}" y="148" text-anchor="end">${dates.at(-1).slice(4,6)}/${dates.at(-1).slice(6)}</text></svg>`;
    activeChart = {dates, series, index: dates.length - 1, x, y, width};
    activeData = { data, asOf, selected };
    status.textContent = `同日起算累计涨跌 · ${displayDate(dates[0])} 至 ${displayDate(dates.at(-1))} · 板块日线来自同花顺` +
      (compare.value && !data[1]?.length ? " · 对照板块暂缺" : "");
    plot.tabIndex = 0;
    plot.setAttribute("role", "slider");
    plot.setAttribute("aria-label", "查看交易日板块表现");
    plot.setAttribute("aria-valuemin", "0");
    plot.setAttribute("aria-valuemax", String(dates.length - 1));
    drawSelection(dates.length - 1);
  }

  async function refresh(asOf, force = false) {
    if (!asOf) return;
    date = asOf;
    const token = ++revision;
    activeChart = null;
    activeData = null;
    plot.replaceChildren();
    plot.tabIndex = -1;
    plot.removeAttribute("role");
    legend.replaceChildren();
    leaders.replaceChildren();
    status.textContent = "正在读取 " + displayDate(asOf) + " 的板块指数";
    try {
      const items = await getDirectory();
      if (token !== revision) return;
      if (!items.length) throw new Error("Missing sector directory");
      const candidates = topCandidates(asOf);
      const others = items.filter(item => !candidates.includes(item)).sort((a,b) => a.name.localeCompare(b.name, "zh"));
      setOptions([...candidates, ...others], candidates[0]?.id);
      const selected = items.find(item => item.id === board.value);
      if (!selected) {
        status.textContent = "选择板块以和上证指数比较。该日暂无能匹配的涨停主线。";
        return;
      }
      showLeaders(selected, asOf);
      if (!candidates.length && !selectedManually) legend.textContent = "默认观察板块 · " + selected.name;
      const data = await Promise.all([readBoard(selected.id, asOf, force), compare.value && compare.value !== selected.id ? readBoard(compare.value, asOf, force) : null]);
      if (token === revision) draw(data, asOf, selected);
    } catch {
      if (token === revision) status.textContent = "板块行情源暂不可用，可点更新重试。";
    }
  }

  // Load the external directory when the comparison panel enters the viewport.
  let visible = false;
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || visible) return;
    visible = true;
    if (lm.ST.selectedYmd) refresh(lm.ST.selectedYmd);
  }, { rootMargin: "60px" }).observe(root);
  window.addEventListener("longmai:recap-date", event => {
    if (visible && date !== event.detail) refresh(event.detail);
  });
  root.querySelector("#relativeRefresh").addEventListener("click", () => refresh(lm.ST.selectedYmd, true));
  board.addEventListener("change", () => { selectedManually = true; refresh(date); });
  compare.addEventListener("change", () => refresh(date));
  new ResizeObserver(() => {
    if (activeData && activeChart?.width !== Math.max(260, plot.clientWidth)) {
      const priorIndex = activeChart.index;
      draw(activeData.data, activeData.asOf, activeData.selected);
      drawSelection(Math.min(priorIndex, activeChart.dates.length - 1));
    }
  }).observe(plot);
  plot.addEventListener("pointerdown", event => {
    if (!activeChart) return;
    const { width, dates } = activeChart;
    const cssX = (event.clientX - plot.getBoundingClientRect().left) * width / plot.clientWidth;
    drawSelection(Math.max(0, Math.min(dates.length - 1, Math.round((cssX - 43) / (width - 57) * (dates.length - 1)))));
  });
  plot.addEventListener("keydown", event => {
    if (!activeChart) return;
    const { dates, index } = activeChart;
    const next = ({ ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: dates.length - 1 })[event.key];
    if (!Number.isFinite(next)) return;
    event.preventDefault();
    drawSelection(Math.min(dates.length - 1, Math.max(0, next)));
  });
})();
